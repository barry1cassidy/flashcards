import { fetchIrishClip, isIrish } from './hostedSpeech'

const DB_NAME = 'zipconvo-offline'
const STORE = 'conversations'

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function finish(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function listOfflinePacks() {
  const db = await openDb()
  try {
    const packs = await requestResult(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())
    return packs.sort((a, b) => String(b.downloadedAt || '').localeCompare(String(a.downloadedAt || '')))
  } finally {
    db.close()
  }
}

export async function getOfflinePack(id) {
  const db = await openDb()
  try {
    return (await requestResult(db.transaction(STORE, 'readonly').objectStore(STORE).get(id))) || null
  } finally {
    db.close()
  }
}

function bytesToBase64(bytes) {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index])
  }
  return btoa(binary)
}

async function irishClips(conversation, turns) {
  const clips = {}
  const texts = new Set()
  if (isIrish(conversation.nativeLanguage)) {
    for (const turn of turns) {
      if (turn.nativeText) {
        texts.add(turn.nativeText)
      }
    }
  }
  if (isIrish(conversation.targetLanguage)) {
    for (const turn of turns) {
      if (turn.targetText) {
        texts.add(turn.targetText)
      }
    }
  }
  await Promise.all([...texts].map(async (text) => {
    const clip = await fetchIrishClip(text).catch(() => null)
    if (!clip) {
      return
    }
    clips[text] = bytesToBase64(new Uint8Array(await clip.arrayBuffer()))
  }))
  return clips
}

export async function saveOfflineConversation(conversation) {
  const turns = (conversation?.turns || [])
    .map((turn) => ({
      speaker: turn.speaker || '',
      role: turn.role || '',
      nativeText: String(turn.nativeText || '').trim(),
      targetText: String(turn.targetText || '').trim(),
    }))
    .filter((turn) => turn.nativeText || turn.targetText)
  if (!conversation?.id || turns.length === 0) {
    return null
  }
  const pack = {
    id: conversation.id,
    title: conversation.title || '',
    scenario: conversation.scenario || '',
    level: conversation.level || '',
    nativeLanguage: conversation.nativeLanguage || 'en-US',
    targetLanguage: conversation.targetLanguage || 'es-ES',
    yourRole: conversation.yourRole || '',
    theirRole: conversation.theirRole || '',
    downloadedAt: new Date().toISOString(),
    turns,
    clips: await irishClips(conversation, turns),
  }
  const db = await openDb()
  try {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(pack)
    await finish(tx)
    return pack
  } finally {
    db.close()
  }
}

export async function removeOfflinePack(id) {
  const db = await openDb()
  try {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    await finish(tx)
  } finally {
    db.close()
  }
}

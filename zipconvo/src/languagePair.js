import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { api } from './api'
import { LANGUAGES } from './languages'

const STORAGE_KEY = 'zipconvo.languagePair'

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1']

export function pairKeyOf(pair) {
  return `${pair.nativeLanguage}::${pair.targetLanguage}`
}

export function isBeginnerLevel(level) {
  return level === 'A1' || level === 'A2'
}

export function fluencyLevel(saved, nativeLanguage, targetLanguage, serverLevel) {
  const local = saved?.levels?.[pairKeyOf({ nativeLanguage, targetLanguage })]
  if (LEVELS.includes(local)) {
    return local
  }
  if (LEVELS.includes(serverLevel)) {
    return serverLevel
  }
  return 'A2'
}

export function starterIsOpen(saved, nativeLanguage, targetLanguage) {
  return Boolean(saved?.starterOpen?.[pairKeyOf({ nativeLanguage, targetLanguage })])
}

export function playlistsAreOpen(saved, nativeLanguage, targetLanguage) {
  return Boolean(saved?.playlistsOpen?.[pairKeyOf({ nativeLanguage, targetLanguage })])
}

export function showsAllLevels(saved) {
  return Boolean(saved?.showAllLevels)
}

function readRaw() {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function writeRaw(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // localStorage can be unavailable in some WebViews
  }
}

function store(value) {
  writeRaw(value)
  if (Capacitor.isNativePlatform()) {
    Preferences.set({ key: STORAGE_KEY, value }).catch(() => {})
  }
}

function accountPair(saved) {
  const { nativeLanguage, targetLanguage, levels, starterOpen, pinyin, showAllLevels } = saved
  return { nativeLanguage, targetLanguage, levels, starterOpen, pinyin, showAllLevels: Boolean(showAllLevels) }
}

let uploadTimer = null

function uploadSoon(userId) {
  window.clearTimeout(uploadTimer)
  uploadTimer = window.setTimeout(() => {
    uploadTimer = null
    uploadPair(userId)
  }, 800)
}

function uploadPair(userId) {
  const saved = parsePair(readRaw(), userId)
  if (!saved) {
    return
  }
  const sent = JSON.stringify(accountPair(saved))
  api('/api/auth/me', { method: 'PATCH', body: JSON.stringify({ zipconvoPair: accountPair(saved) }) })
    .then(() => {
      const current = parsePair(readRaw(), userId)
      if (current && JSON.stringify(accountPair(current)) === sent) {
        store(JSON.stringify({ ...current, pendingSync: false }))
      }
    })
    .catch(() => {})
}

// The account copy follows the user across web, Android and iOS. A change
// this device has not uploaded yet wins over it.
export function adoptAccountPair(user) {
  if (!user?.id) {
    return
  }
  const local = parsePair(readRaw(), user.id)
  const remote = user.zipconvoPair
  if (local && (local.pendingSync || !remote)) {
    uploadSoon(user.id)
    return
  }
  if (!remote?.nativeLanguage || !remote?.targetLanguage) {
    return
  }
  store(JSON.stringify({ ...accountPair(remote), playlistsOpen: local?.playlistsOpen || {}, userId: user.id, pendingSync: false }))
}

function parsePair(raw, userId) {
  if (!userId || !raw) {
    return null
  }
  try {
    const saved = JSON.parse(raw)
    if (saved?.userId !== userId || !saved.nativeLanguage || !saved.targetLanguage) {
      return null
    }
    return saved
  } catch {
    return null
  }
}

export function readLanguagePair(userId) {
  return parsePair(readRaw(), userId)
}

export function saveLanguagePair(userId, nativeLanguage, targetLanguage, patch = {}) {
  if (!userId || !nativeLanguage || !targetLanguage || nativeLanguage === targetLanguage) {
    return null
  }
  const current = parsePair(readRaw(), userId) || {}
  const key = pairKeyOf({ nativeLanguage, targetLanguage })
  const levels = { ...(current.levels || {}) }
  if (LEVELS.includes(patch.level)) {
    levels[key] = patch.level
  }
  const starterOpen = { ...(current.starterOpen || {}) }
  if (typeof patch.starterOpen === 'boolean') {
    starterOpen[key] = patch.starterOpen
  }
  const pinyin = { ...(current.pinyin || {}) }
  if (typeof patch.pinyin === 'boolean') {
    pinyin[key] = patch.pinyin
  }
  const playlistsOpen = { ...(current.playlistsOpen || {}) }
  if (typeof patch.playlistsOpen === 'boolean') {
    playlistsOpen[key] = patch.playlistsOpen
  }
  const next = {
    userId,
    nativeLanguage,
    targetLanguage,
    levels,
    starterOpen,
    pinyin,
    playlistsOpen,
    showAllLevels: typeof patch.showAllLevels === 'boolean' ? patch.showAllLevels : Boolean(current.showAllLevels),
    pendingSync: true,
  }
  store(JSON.stringify(next))
  uploadSoon(userId)
  return next
}

// iOS can drop WebView localStorage. Preferences uses UserDefaults there and
// SharedPreferences on Android, so a relaunch still finds the last pair.
export function restoreLanguagePair() {
  if (!Capacitor.isNativePlatform()) {
    return Promise.resolve()
  }
  const restore = Preferences.get({ key: STORAGE_KEY })
    .then(({ value }) => {
      if (value) {
        writeRaw(value)
        return
      }
      const existing = readRaw()
      if (existing) {
        return Preferences.set({ key: STORAGE_KEY, value: existing })
      }
      return undefined
    })
    .catch(() => {})
  const timeout = new Promise((resolve) => {
    window.setTimeout(resolve, 1500)
  })
  return Promise.race([restore, timeout])
}

export function defaultLanguagePair(locale) {
  const code = String(locale || 'en').slice(0, 2).toLowerCase()
  const native = LANGUAGES.find((language) => language.code.toLowerCase().startsWith(code))?.code || 'en-US'
  const target = native === 'en-US' ? 'es-ES' : 'en-US'
  return { nativeLanguage: native, targetLanguage: target }
}

// The saved pair stays first choice before it has any scenes, so a new pick
// is not replaced by the pair of the newest scenes.
export function withSavedPair(pairs, saved) {
  if (!pairs?.length || !saved?.nativeLanguage || !saved?.targetLanguage) {
    return pairs || []
  }
  const key = pairKeyOf(saved)
  if (pairs.some((pair) => pairKeyOf(pair) === key)) {
    return pairs
  }
  return [
    { nativeLanguage: saved.nativeLanguage, targetLanguage: saved.targetLanguage, level: null, conversationCount: 0, learnedCount: 0 },
    ...pairs,
  ]
}

export function pickLanguagePair(pairs, saved) {
  if (!pairs?.length) {
    return null
  }
  const match = saved
    ? pairs.find(
        (pair) => pair.nativeLanguage === saved.nativeLanguage && pair.targetLanguage === saved.targetLanguage,
      )
    : null
  return match || pairs[0]
}

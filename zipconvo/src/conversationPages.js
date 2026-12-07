import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'

export const PAGE_SIZE = 20
export const COMPACT_AFTER = 6
export const PLAY_ALL_MAX = 40

let pagedEndpoint = null
const legacyLists = new Map()

function pairQuery(nativeLanguage, targetLanguage) {
  return `nativeLanguage=${encodeURIComponent(nativeLanguage)}&targetLanguage=${encodeURIComponent(targetLanguage)}`
}

function missingEndpoint(err) {
  return err?.status === 400 || err?.status === 404 || err?.status === 405
}

export function newestFirst(rows) {
  return [...rows].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
}

async function legacyList(nativeLanguage, targetLanguage, fresh) {
  const key = `${nativeLanguage}|${targetLanguage}`
  if (fresh || !legacyLists.has(key)) {
    legacyLists.set(key, api(`/api/language-studio/conversations?${pairQuery(nativeLanguage, targetLanguage)}`).then((rows) => newestFirst(rows || [])))
  }
  try {
    return await legacyLists.get(key)
  } catch (err) {
    legacyLists.delete(key)
    throw err
  }
}

async function legacyPage({ nativeLanguage, targetLanguage, status, level, q, cursor, limit }) {
  const all = await legacyList(nativeLanguage, targetLanguage, !cursor)
  const text = String(q || '').trim().toLowerCase()
  const matching = all.filter((item) => (!level || item.level === level) && (!text || String(item.title || '').toLowerCase().includes(text)))
  const learned = matching.filter((item) => item.status === 'LEARNED')
  const practicing = matching.filter((item) => item.status !== 'LEARNED')
  const rows = status === 'learned' ? learned : status === 'practicing' ? practicing : matching
  const start = Number(String(cursor || '').replace(/^o:/, '')) || 0
  const end = start + limit
  return {
    items: rows.slice(start, end),
    nextCursor: end < rows.length ? `o:${end}` : null,
    practicing: practicing.length,
    learned: learned.length,
    pairTotal: all.length,
  }
}

export async function fetchConversationPage({ nativeLanguage, targetLanguage, status = 'all', level = '', q = '', cursor = '', limit = PAGE_SIZE }) {
  const request = { nativeLanguage, targetLanguage, status, level, q, cursor, limit }
  if (pagedEndpoint === false || String(cursor).startsWith('o:')) {
    return legacyPage(request)
  }
  const params = new URLSearchParams({ nativeLanguage, targetLanguage, status, limit: String(limit) })
  if (level) {
    params.set('level', level)
  }
  if (q.trim()) {
    params.set('q', q.trim())
  }
  if (cursor) {
    params.set('cursor', cursor)
  }
  try {
    const page = await api(`/api/language-studio/conversations/page?${params}`)
    pagedEndpoint = true
    return page
  } catch (err) {
    if (pagedEndpoint === null && !cursor && missingEndpoint(err)) {
      pagedEndpoint = false
      return legacyPage(request)
    }
    throw err
  }
}

export async function fetchConversations(ids) {
  const list = [...new Set(ids)].slice(0, PLAY_ALL_MAX)
  if (list.length === 0) {
    return []
  }
  try {
    return await api(`/api/language-studio/conversations/batch?ids=${list.map(encodeURIComponent).join(',')}`)
  } catch (err) {
    if (!missingEndpoint(err)) {
      throw err
    }
    return Promise.all(list.map((id) => api(`/api/language-studio/conversations/${encodeURIComponent(id)}`)))
  }
}

export function useConversationPages({ nativeLanguage, targetLanguage, status, level, q, enabled = true, limit = PAGE_SIZE }) {
  const [state, setState] = useState({ items: [], nextCursor: null, practicing: 0, learned: 0, pairTotal: 0 })
  const [loading, setLoading] = useState(Boolean(enabled))
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const runRef = useRef(0)
  const moreRef = useRef(false)

  useEffect(() => {
    if (!enabled || !nativeLanguage || !targetLanguage) {
      setLoading(false)
      return undefined
    }
    const run = runRef.current + 1
    runRef.current = run
    moreRef.current = false
    setLoading(true)
    setLoadingMore(false)
    fetchConversationPage({ nativeLanguage, targetLanguage, status, level, q, limit })
      .then((page) => {
        if (runRef.current === run) {
          setState(page)
          setError('')
        }
      })
      .catch((err) => {
        if (runRef.current === run) {
          setError(err.message === 'Pro license required' ? '' : err.message)
          setState({ items: [], nextCursor: null, practicing: 0, learned: 0, pairTotal: 0 })
        }
      })
      .finally(() => {
        if (runRef.current === run) {
          setLoading(false)
        }
      })
    return undefined
  }, [enabled, nativeLanguage, targetLanguage, status, level, q, limit, version])

  const loadMore = useCallback(() => {
    if (moreRef.current || !state.nextCursor || loading) {
      return
    }
    const run = runRef.current
    moreRef.current = true
    setLoadingMore(true)
    fetchConversationPage({ nativeLanguage, targetLanguage, status, level, q, cursor: state.nextCursor, limit })
      .then((page) => {
        if (runRef.current === run) {
          setState((current) => ({ ...page, items: [...current.items, ...page.items.filter((item) => !current.items.some((row) => row.id === item.id))] }))
        }
      })
      .catch((err) => {
        if (runRef.current === run) {
          setError(err.message)
        }
      })
      .finally(() => {
        if (runRef.current === run) {
          moreRef.current = false
          setLoadingMore(false)
        }
      })
  }, [state.nextCursor, loading, nativeLanguage, targetLanguage, status, level, q, limit])

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  return { ...state, loading, loadingMore, error, loadMore, reload }
}

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay)
    return () => window.clearTimeout(timer)
  }, [value, delay])
  return debounced
}

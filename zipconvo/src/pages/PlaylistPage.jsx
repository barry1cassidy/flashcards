import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { api } from '../api'
import { useAuth } from '../auth'
import { LoadMore, SearchField } from '../ConversationList'
import { COMPACT_AFTER, useConversationPages, useDebounced } from '../conversationPages'
import { translateError } from '../i18n/errors'
import { languageName } from '../languages'
import { isProLicensed } from '../pro'

const MAX_CONVERSATIONS = 40

export default function PlaylistPage() {
  const { t } = useTranslation()
  const { playlistId } = useParams()
  const isNew = !playlistId
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const pro = isProLicensed(user)
  const nameRef = useRef(null)
  const [name, setName] = useState('')
  const [nameMissing, setNameMissing] = useState(false)
  const [includeAll, setIncludeAll] = useState(false)
  const [order, setOrder] = useState([])
  const [pair, setPair] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const query = useDebounced(search)
  const nativeQuery = params.get('native') || ''
  const targetQuery = params.get('target') || ''
  const back = location.state?.back || '/listen'
  const list = useConversationPages({
    nativeLanguage: pair?.nativeLanguage,
    targetLanguage: pair?.targetLanguage,
    status: 'all',
    q: query,
    enabled: Boolean(pair) && !includeAll,
  })

  useEffect(() => {
    if (!pro) {
      return undefined
    }
    let cancelled = false
    const load = async () => {
      let nextPair = { nativeLanguage: nativeQuery, targetLanguage: targetQuery }
      let nextOrder = []
      if (!isNew) {
        const playlist = await api(`/api/language-studio/playlists/${encodeURIComponent(playlistId)}`)
        if (cancelled) {
          return
        }
        nextPair = { nativeLanguage: playlist.nativeLanguage, targetLanguage: playlist.targetLanguage }
        setName(playlist.name || '')
        setIncludeAll(Boolean(playlist.includeAll))
        nextOrder = (playlist.conversationIds || []).map(String)
      }
      if (!nextPair.nativeLanguage || !nextPair.targetLanguage) {
        throw new Error('Choose two different languages')
      }
      setPair(nextPair)
      setOrder(nextOrder)
    }
    load()
      .catch((err) => {
        if (!cancelled) {
          setError(err.message)
        }
      })
      .finally(() => {
        if (!cancelled) {
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [isNew, playlistId, pro, nativeQuery, targetQuery])

  if (!pro) {
    return <Navigate to="/listen" replace />
  }

  function toggle(id) {
    const key = String(id)
    setOrder((current) => {
      if (current.includes(key)) {
        return current.filter((item) => item !== key)
      }
      return current.length >= MAX_CONVERSATIONS ? current : [...current, key]
    })
  }

  async function save(event) {
    event.preventDefault()
    if (!pair || busy) {
      return
    }
    if (!name.trim()) {
      setNameMissing(true)
      nameRef.current?.focus()
      return
    }
    setBusy(true)
    setError('')
    try {
      const body = JSON.stringify({
        name: name.trim(),
        nativeLanguage: pair.nativeLanguage,
        targetLanguage: pair.targetLanguage,
        includeAll,
        conversationIds: includeAll ? [] : order,
      })
      if (isNew) {
        await api('/api/language-studio/playlists', { method: 'POST', body })
      } else {
        await api(`/api/language-studio/playlists/${encodeURIComponent(playlistId)}`, { method: 'PUT', body })
      }
      leave()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  function leave() {
    if (location.state?.returnToPlayer) {
      navigate(`/listen/playlist/${playlistId}`, {
        replace: true,
        state: { back: location.state.playerBack || '/listen', backState: location.state.playerBackState },
      })
      return
    }
    navigate(back, { replace: true })
  }

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await api(`/api/language-studio/playlists/${encodeURIComponent(playlistId)}`, { method: 'DELETE' })
      if (location.state?.returnToPlayer) {
        navigate(location.state.afterDelete || '/listen', { replace: true, state: location.state.afterDeleteState })
        return
      }
      navigate(back, { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  const canSave = Boolean(pair) && (includeAll || order.length > 0)
  const full = order.length >= MAX_CONVERSATIONS

  return (
    <main className="screen playlist-page">
      <button className="back" type="button" onClick={leave}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{isNew ? t('listen.newPlaylist') : t('listen.editPlaylist')}</h1>
        {pair ? (
          <p>
            {languageName(pair.nativeLanguage)} → {languageName(pair.targetLanguage)}
          </p>
        ) : null}
      </div>
      {error ? <p className="error">{translateError(error)}</p> : null}
      {!ready ? <p className="empty">{t('loading')}</p> : null}
      {ready && pair ? (
        <form className="card-form" onSubmit={save}>
          <label className="field">
            <span>{t('listen.playlistName')}</span>
            <input
              ref={nameRef}
              value={name}
              maxLength={80}
              autoComplete="off"
              disabled={busy}
              aria-invalid={nameMissing}
              aria-describedby={nameMissing ? 'playlist-name-missing' : undefined}
              onChange={(event) => {
                setName(event.target.value)
                if (event.target.value.trim()) {
                  setNameMissing(false)
                }
              }}
            />
            {nameMissing ? (
              <small id="playlist-name-missing" className="field-error">
                {t('listen.playlistNameMissing')}
              </small>
            ) : null}
          </label>

          <div className="settings-card playlist-every">
            <div className="settings-row">
              <span>
                {t('listen.playlistEvery')}
                <small>{t('listen.playlistEveryHint')}</small>
              </span>
              <button
                className={`switch${includeAll ? ' is-on' : ''}`}
                type="button"
                role="switch"
                aria-checked={includeAll}
                aria-label={t('listen.playlistEvery')}
                disabled={busy}
                onClick={() => setIncludeAll((value) => !value)}
              >
                <span />
              </button>
            </div>
          </div>

          {includeAll ? null : (
            <section className="playlist-picks">
              <h2>{t('listen.playlistChoose')}</h2>
              <p className="settings-hint">
                {full ? t('listen.playlistFull', { max: MAX_CONVERSATIONS }) : t('listen.playlistOrderHint')}{' '}
                {t('listen.playlistPicked', { count: order.length, max: MAX_CONVERSATIONS })}
              </p>
              {list.pairTotal > COMPACT_AFTER || search ? (
                <SearchField
                  value={search}
                  onChange={setSearch}
                  count={list.pairTotal}
                  matches={list.practicing + list.learned}
                  loading={list.loading}
                />
              ) : null}
              {list.loading && list.items.length === 0 ? <p className="empty">{t('loading')}</p> : null}
              {list.error ? <p className="error">{translateError(list.error)}</p> : null}
              {!list.loading && list.items.length === 0 ? (
                <p className="empty">{query.trim() ? t('conversations.searchEmpty', { query: query.trim() }) : t('listen.empty')}</p>
              ) : null}
              {list.items.map((item) => {
                const position = order.indexOf(String(item.id))
                const on = position >= 0
                return (
                  <button
                    key={item.id}
                    className={`playlist-pick${on ? ' is-on' : ''}`}
                    type="button"
                    aria-pressed={on}
                    disabled={busy || (!on && full)}
                    onClick={() => toggle(item.id)}
                  >
                    <span className="playlist-pick-mark" aria-hidden="true">
                      {on ? position + 1 : null}
                    </span>
                    <span className="playlist-pick-copy">
                      <strong>{item.title}</strong>
                      <span>
                        {item.level} · {t(item.status === 'LEARNED' ? 'conversations.fullyLearned' : 'conversations.toPractice')}
                      </span>
                    </span>
                  </button>
                )
              })}
              <LoadMore hasMore={Boolean(list.nextCursor)} loading={list.loadingMore} onMore={list.loadMore} />
            </section>
          )}

          <button className="btn email" type="submit" disabled={busy || !canSave}>
            <ActionIcon name="check" />
            {t('listen.savePlaylist')}
          </button>
          {isNew ? null : confirmDelete ? (
            <div className="cards-confirm">
              <button className="danger-btn" type="button" disabled={busy} onClick={remove}>
                {t('listen.deletePlaylistConfirm')}
              </button>
              <button className="back" type="button" onClick={() => setConfirmDelete(false)}>
                {t('cards.cancel')}
              </button>
            </div>
          ) : (
            <button className="danger-btn" type="button" disabled={busy} onClick={() => setConfirmDelete(true)}>
              {t('listen.deletePlaylist')}
            </button>
          )}
        </form>
      ) : null}
    </main>
  )
}

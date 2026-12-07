import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { api } from '../api'
import { useAuth } from '../auth'
import { translateError } from '../i18n/errors'
import { languageName } from '../languages'
import { isProLicensed } from '../pro'

export default function PlaylistsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const nativeLanguage = params.get('native') || ''
  const targetLanguage = params.get('target') || ''
  const [playlists, setPlaylists] = useState(null)
  const [error, setError] = useState('')
  const pro = isProLicensed(user)
  const here = `${location.pathname}${location.search}`
  const back = { back: here }

  useEffect(() => {
    if (!pro || !nativeLanguage || !targetLanguage) {
      return undefined
    }
    let cancelled = false
    api(`/api/language-studio/playlists?nativeLanguage=${encodeURIComponent(nativeLanguage)}&targetLanguage=${encodeURIComponent(targetLanguage)}`)
      .then((rows) => {
        if (!cancelled) {
          setPlaylists(rows || [])
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message)
          setPlaylists([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [pro, nativeLanguage, targetLanguage])

  if (!pro || !nativeLanguage || !targetLanguage) {
    return <Navigate to="/listen" replace />
  }

  const pairParams = `native=${encodeURIComponent(nativeLanguage)}&target=${encodeURIComponent(targetLanguage)}`

  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate('/listen')}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{t('listen.playlists')}</h1>
        <p>
          {languageName(nativeLanguage)} → {languageName(targetLanguage)}
        </p>
      </div>
      {error ? <p className="error">{translateError(error)}</p> : null}
      {playlists === null ? <p className="empty">{t('loading')}</p> : null}
      <section className="playlist-list">
        {playlists?.length === 0 ? <p className="empty">{t('listen.playlistsEmpty')}</p> : null}
        {(playlists || []).map((playlist) => (
          <div key={playlist.id} className="playlist-row">
            <Link className="playlist-play" to={`/listen/playlist/${playlist.id}`} state={back}>
              <span className="playlist-icon" aria-hidden="true">
                <ActionIcon name="headphones" />
              </span>
              <span className="playlist-copy">
                <strong>{playlist.name}</strong>
                <span>
                  {playlist.includeAll
                    ? t('listen.playlistEvery')
                    : t('listen.selected', { count: playlist.conversationCount })}
                </span>
              </span>
            </Link>
            <Link
              className="playlist-edit"
              to={`/listen/playlists/${playlist.id}`}
              state={back}
              aria-label={t('listen.editPlaylistNamed', { name: playlist.name })}
            >
              <ActionIcon name="pencil" />
            </Link>
          </div>
        ))}
        {playlists === null ? null : (
          <Link className="btn google" to={`/listen/playlists/new?${pairParams}`} state={back}>
            <ActionIcon name="plus" />
            {t('listen.newPlaylist')}
          </Link>
        )}
      </section>
    </main>
  )
}

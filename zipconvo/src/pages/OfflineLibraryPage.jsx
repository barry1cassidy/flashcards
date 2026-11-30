import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { languageName } from '../languages'
import { listOfflinePacks, removeOfflinePack } from '../offlinePacks'

export default function OfflineLibraryPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [packs, setPacks] = useState(null)
  const [selected, setSelected] = useState([])
  const [pendingRemove, setPendingRemove] = useState(null)

  useEffect(() => {
    let cancelled = false
    listOfflinePacks()
      .then((found) => {
        if (!cancelled) {
          setPacks(found)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPacks([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  function toggle(id) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]))
  }

  async function remove(id) {
    await removeOfflinePack(id)
    setPacks((current) => current.filter((pack) => pack.id !== id))
    setSelected((current) => current.filter((item) => item !== id))
    setPendingRemove(null)
  }

  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate('/')}>
        {t('offline.back')}
      </button>
      <div className="screen-copy">
        <h1>{t('offline.onPhone')}</h1>
        <p>{t('offline.lead')}</p>
      </div>
      {packs === null ? <p className="empty">{t('loading')}</p> : null}
      {packs && packs.length === 0 ? <p className="empty">{t('offline.empty')}</p> : null}
      {packs && packs.length > 0 ? (
        <ul className="offline-library">
          {packs.map((pack) => {
            const on = selected.includes(pack.id)
            return (
            <li key={pack.id} className={on ? 'is-on' : ''}>
              <div className="offline-title">
                <button
                  className="listen-check"
                  type="button"
                  aria-pressed={on}
                  aria-label={t('listen.select', { title: pack.title })}
                  onClick={() => toggle(pack.id)}
                >
                  <span className="listen-check-mark" aria-hidden="true">
                    {on ? (
                      <svg viewBox="0 0 24 24">
                        <path d="M5 12.5l4.2 4.2L19 7.5" />
                      </svg>
                    ) : null}
                  </span>
                </button>
                <div className="offline-heading">
                  <h2>{pack.title}</h2>
                  <p className="offline-langs">
                    {languageName(pack.nativeLanguage)} → {languageName(pack.targetLanguage)}
                  </p>
                </div>
              </div>
              {pendingRemove === pack.id ? (
                <div className="offline-confirm">
                  <p>{t('offline.removeAsk')}</p>
                  <button className="btn email" type="button" onClick={() => remove(pack.id)}>
                    {t('offline.remove')}
                  </button>
                  <button className="btn google" type="button" onClick={() => setPendingRemove(null)}>
                    {t('offline.cancel')}
                  </button>
                </div>
              ) : (
                <div className="offline-actions">
                  <button className="btn google" type="button" onClick={() => navigate(`/offline/practice/${pack.id}`)}>
                    <ActionIcon name="chat" />
                    {t('offline.practice')}
                  </button>
                  <button className="btn email" type="button" onClick={() => navigate(`/offline/listen?ids=${pack.id}`)}>
                    <ActionIcon name="headphones" />
                    {t('offline.listen')}
                  </button>
                  <button className="btn google" type="button" onClick={() => setPendingRemove(pack.id)}>
                    {t('offline.delete')}
                  </button>
                </div>
              )}
            </li>
            )
          })}
        </ul>
      ) : null}
      {selected.length > 1 ? (
        <div className="listen-group-bar">
          <button className="btn email" type="button" onClick={() => navigate(`/offline/listen?ids=${selected.join(',')}`)}>
            <ActionIcon name="headphones" />
            {t('listen.playCount', { count: selected.length })}
          </button>
        </div>
      ) : null}
    </main>
  )
}

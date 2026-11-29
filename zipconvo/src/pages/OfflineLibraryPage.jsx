import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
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
        if (cancelled) {
          return
        }
        setPacks(found)
        setSelected(found.map((pack) => pack.id))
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
        <section className="offline-library">
          <ul>
            {packs.map((pack) => (
              <li key={pack.id}>
                <label>
                  <input type="checkbox" checked={selected.includes(pack.id)} onChange={() => toggle(pack.id)} />
                  <span>{pack.title}</span>
                </label>
                <button className="btn google" type="button" onClick={() => navigate(`/offline/practice/${pack.id}`)}>
                  <ActionIcon name="chat" />
                  {t('offline.practice')}
                </button>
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
                  <button className="text-button" type="button" onClick={() => setPendingRemove(pack.id)}>
                    {t('offline.remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button
            className="btn email"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/offline/listen?ids=${selected.join(',')}`)}
          >
            <ActionIcon name="headphones" />
            {t('offline.listen')}
          </button>
        </section>
      ) : null}
    </main>
  )
}

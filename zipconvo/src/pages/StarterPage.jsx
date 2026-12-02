import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { readLanguagePair } from '../languagePair'
import { starterDecks, starterWords } from '../starterCatalog'

export default function StarterPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const pair = readLanguagePair(user?.id)
  if (!pair) {
    return <Navigate to="/onboarding" replace />
  }
  const decks = starterDecks().filter(
    (deck) => starterWords(deck.id, pair.nativeLanguage, pair.targetLanguage).length > 0,
  )
  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate('/conversations')}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{t('start.starterCards')}</h1>
        <p>{t('start.starterLede')}</p>
      </div>
      {decks.length === 0 ? <p className="empty">{t('start.empty')}</p> : null}
      <div className="starter-shelf">
        {decks.map((deck) => (
          <Link key={deck.id} className="start-choice" to={`/starter/${deck.id}`}>
            <strong>{t(deck.titleKey)}</strong>
            <span>{t(deck.hintKey)}</span>
          </Link>
        ))}
      </div>
      <p className="start-note">{t('start.zipdeck')}</p>
    </main>
  )
}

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
      <div className="starter-decks">
        {decks.map((deck) => (
          <Link key={deck.id} className={`starter-deck is-${deck.id}`} to={`/starter/${deck.id}`}>
            <span className="starter-deck-icon" aria-hidden="true">
              <DeckIcon id={deck.id} />
            </span>
            <span className="starter-deck-copy">
              <strong>{t(deck.titleKey)}</strong>
              <span>{t(deck.hintKey)}</span>
            </span>
          </Link>
        ))}
      </div>
      <p className="start-note">{t('start.zipdeck')}</p>
    </main>
  )
}

function DeckIcon({ id }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }
  if (id === 'numbers') {
    return <span className="starter-deck-digits">123</span>
  }
  if (id === 'around') {
    return (
      <svg {...common}>
        <path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z" />
        <circle cx="12" cy="11" r="2.2" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M5 6.5h10.5A1.5 1.5 0 0 1 17 8v5.2a1.5 1.5 0 0 1-1.5 1.5H8.2L5 17.5v-11z" />
      <path d="M9 10.2h4.5" />
    </svg>
  )
}

import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { readLanguagePair } from '../languagePair'
import { languageName } from '../languages'
import PinyinText from '../PinyinText'
import { pairShowsPinyin, pinyinOf } from '../pinyinReading'
import SpeakButton from './SpeakButton'
import { starterDecks, starterWords } from '../starterCatalog'

export default function StarterStudyPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { deck } = useParams()
  const { user } = useAuth()
  const pair = readLanguagePair(user?.id)
  const deckId = deck || 'words'
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  if (!pair) {
    return <Navigate to="/onboarding" replace />
  }
  const words = starterWords(deckId, pair.nativeLanguage, pair.targetLanguage)
  const pinyinOn = pairShowsPinyin(user?.id, pair.nativeLanguage, pair.targetLanguage)
  const known = starterDecks().some((item) => item.id === deckId) || deckId === 'words'
  if (!known) {
    return <Navigate to="/starter" replace />
  }
  const word = words[index]
  const frontReading = pinyinOf(word?.front, pair.targetLanguage, pinyinOn)
  const title = deckId === 'words'
    ? t('start.firstWords')
    : t(starterDecks().find((item) => item.id === deckId)?.titleKey || 'start.starterCards')

  function next() {
    if (!word) {
      return
    }
    if (index + 1 >= words.length) {
      setIndex(0)
    } else {
      setIndex(index + 1)
    }
    setFlipped(false)
  }

  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate(deckId === 'words' ? '/words' : '/starter')}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{title}</h1>
        {word ? <p>{t('cards.cardOf', { current: index + 1, total: words.length })}</p> : null}
      </div>
      {!word ? <p className="empty">{t('start.empty')}</p> : null}
      {word ? (
        <div className="study-session">
          <div className="flip-stage">
            <div className="flip-toolbar">
              <div className="card-heading">
                <p className="flip-kicker">
                  {flipped ? languageName(pair.nativeLanguage) : languageName(pair.targetLanguage)}
                </p>
                <SpeakButton
                  text={flipped ? word.back : word.front}
                  lang={flipped ? pair.nativeLanguage : pair.targetLanguage}
                />
              </div>
            </div>
            <div className="flip-card">
              <div className={`flip-inner${flipped ? ' is-flipped' : ''}`}>
                <div
                  className="flip-face flip-face-front"
                  role="button"
                  tabIndex={flipped ? -1 : 0}
                  aria-hidden={flipped}
                  onClick={() => setFlipped(true)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setFlipped(true)
                    }
                  }}
                >
                  <strong>
                    <PinyinText text={word.front} reading={frontReading} />
                  </strong>
                  <span className="flip-cue">{t('cards.tap')}</span>
                </div>
                <div
                  className="flip-face flip-face-back"
                  role="button"
                  tabIndex={flipped ? 0 : -1}
                  aria-hidden={!flipped}
                  onClick={() => setFlipped(false)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setFlipped(false)
                    }
                  }}
                >
                  <p className="flip-prompt">
                    <PinyinText text={word.front} reading={frontReading} />
                  </p>
                  <strong>{word.back}</strong>
                </div>
              </div>
            </div>
          </div>
          <button className="btn email" type="button" onClick={next}>
            {index + 1 >= words.length ? t('start.again') : t('start.next')}
          </button>
        </div>
      ) : null}
      <p className="start-note">{t('start.zipdeck')}</p>
    </main>
  )
}

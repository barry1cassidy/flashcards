import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { readLanguagePair } from '../languagePair'
import { languageName } from '../languages'
import PinyinText from '../PinyinText'
import { pairShowsPinyin, pinyinOf } from '../pinyinReading'
import SpeakButton from './SpeakButton'
import { starterWords } from '../starterCatalog'

export default function FirstWordsPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const pair = readLanguagePair(user?.id)
  if (!pair) {
    return <Navigate to="/onboarding" replace />
  }
  const words = starterWords('words', pair.nativeLanguage, pair.targetLanguage)
  const pinyinOn = pairShowsPinyin(user?.id, pair.nativeLanguage, pair.targetLanguage)
  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate('/conversations')}>
        {t('back')}
      </button>
      <div className="screen-copy">
        <h1>{t('start.firstWords')}</h1>
        <p>
          {t('start.sheetLede', {
            target: languageName(pair.targetLanguage),
            native: languageName(pair.nativeLanguage),
          })}
        </p>
      </div>
      {words.length === 0 ? <p className="empty">{t('start.empty')}</p> : null}
      <ul className="word-list">
        {words.map((word) => (
          <li key={word.id} className="word-row">
            <span className="word-side">
              <SpeakButton text={word.front} lang={pair.targetLanguage} />
              <strong>
                <PinyinText text={word.front} reading={pinyinOf(word.front, pair.targetLanguage, pinyinOn)} />
              </strong>
            </span>
            <span className="word-side">
              <span>{word.back}</span>
              <SpeakButton text={word.back} lang={pair.nativeLanguage} />
            </span>
          </li>
        ))}
      </ul>
      {words.length > 0 ? (
        <Link className="btn email" to="/words/study">
          {t('start.flipThese')}
        </Link>
      ) : null}
    </main>
  )
}

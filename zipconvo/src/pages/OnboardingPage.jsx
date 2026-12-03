import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { applyLocale, localeForSpeech } from '../i18n'
import LanguagePairFields from '../LanguagePairFields'
import LevelChoices from '../LevelChoices'
import { defaultLanguagePair, readLanguagePair, saveLanguagePair } from '../languagePair'
import { languageName } from '../languages'
import { samplePairOk } from '../studio'

export default function OnboardingPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, patchMe } = useAuth()
  const saved = readLanguagePair(user?.id)
  const [step, setStep] = useState(saved ? 'done' : 'languages')
  const initial = saved || defaultLanguagePair(i18n.language)
  const [native, setNative] = useState(initial.nativeLanguage)
  const [target, setTarget] = useState(initial.targetLanguage)
  const [level, setLevel] = useState('A2')
  const [error, setError] = useState(false)

  if (step === 'done') {
    return <Navigate to="/conversations" replace />
  }

  function continueLanguages() {
    if (native === target) {
      setError(true)
      return
    }
    setError(false)
    setStep('level')
  }

  function continueLevel() {
    saveLanguagePair(user.id, native, target, { level })
    const locale = localeForSpeech(native)
    if (locale) {
      applyLocale(locale)
      patchMe({ locale }).catch(() => {})
    }
    setStep('start')
  }

  if (step === 'level') {
    return (
      <main className="screen">
        <button className="back" type="button" onClick={() => setStep('languages')}>
          {t('back')}
        </button>
        <div className="screen-copy">
          <h1>{t('start.levelTitle', { target: languageName(target) })}</h1>
          <p>{t('start.levelLede')}</p>
        </div>
        <LevelChoices level={level} onChange={setLevel} />
        <button className="btn email" type="button" onClick={continueLevel}>
          {t('start.continue')}
        </button>
      </main>
    )
  }

  if (step === 'start') {
    const sampleOk = samplePairOk(native, target)
    const sample = `/samples/cafe?native=${encodeURIComponent(native)}&target=${encodeURIComponent(target)}`
    return (
      <main className="screen">
        <button className="back" type="button" onClick={() => setStep('level')}>
          {t('back')}
        </button>
        <div className="screen-copy">
          <h1>{t('start.whereTitle')}</h1>
          <p>
            {t('start.whereLede', {
              native: languageName(native),
              target: languageName(target),
            })}
          </p>
        </div>
        <div className="starter-shelf is-start">
          {sampleOk ? (
            <Link className="start-choice is-hear" to={sample}>
              <strong>{t('start.hear')}</strong>
              <span>{t('start.hearHint')}</span>
            </Link>
          ) : null}
          <Link className="start-choice is-words" to="/words">
            <strong>{t('start.firstWords')}</strong>
            <span>{t('start.firstWordsHint')}</span>
          </Link>
          <Link className="start-choice is-cards" to="/starter">
            <strong>{t('start.starterCards')}</strong>
            <span>{t('start.starterHint')}</span>
          </Link>
        </div>
        <button className="btn google onboard-skip" type="button" onClick={() => navigate('/conversations')}>
          {t('start.skip')}
        </button>
      </main>
    )
  }

  return (
    <main className="screen">
      <div className="screen-copy">
        <h1>{t('start.languagesTitle')}</h1>
        <p>{t('start.languagesLede')}</p>
      </div>
      <LanguagePairFields
        native={native}
        target={target}
        onNative={(value) => {
          setNative(value)
          setError(false)
        }}
        onTarget={(value) => {
          setTarget(value)
          setError(false)
        }}
      />
      {error ? <p className="error">{t('start.sameLanguage')}</p> : null}
      <button className="btn email" type="button" onClick={continueLanguages}>
        {t('start.continue')}
      </button>
    </main>
  )
}

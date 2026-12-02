import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { applyLocale, localeForSpeech } from '../i18n'
import LanguagePairFields from '../LanguagePairFields'
import { defaultLanguagePair, readLanguagePair, saveLanguagePair } from '../languagePair'

export default function LanguagesPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, patchMe } = useAuth()
  const saved = readLanguagePair(user?.id) || defaultLanguagePair(i18n.language)
  const [native, setNative] = useState(saved.nativeLanguage)
  const [target, setTarget] = useState(saved.targetLanguage)
  const [error, setError] = useState(false)

  function save() {
    if (native === target) {
      setError(true)
      return
    }
    saveLanguagePair(user.id, native, target)
    const locale = localeForSpeech(native)
    if (locale) {
      applyLocale(locale)
      patchMe({ locale }).catch(() => {})
    }
    navigate('/conversations')
  }

  return (
    <main className="screen">
      <button className="back" type="button" onClick={() => navigate('/conversations')}>
        {t('back')}
      </button>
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
      <button className="btn email" type="button" onClick={save}>
        {t('start.save')}
      </button>
    </main>
  )
}

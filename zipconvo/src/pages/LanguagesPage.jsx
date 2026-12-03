import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import { applyLocale, localeForSpeech } from '../i18n'
import LanguagePairFields from '../LanguagePairFields'
import LevelChoices from '../LevelChoices'
import { defaultLanguagePair, fluencyLevel, isBeginnerLevel, pairKeyOf, readLanguagePair, saveLanguagePair } from '../languagePair'
import { isMandarin, showsPinyin } from '../pinyinReading'

export default function LanguagesPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, patchMe } = useAuth()
  const saved = readLanguagePair(user?.id) || defaultLanguagePair(i18n.language)
  const [native, setNative] = useState(saved.nativeLanguage)
  const [target, setTarget] = useState(saved.targetLanguage)
  const [level, setLevel] = useState(fluencyLevel(saved, saved.nativeLanguage, saved.targetLanguage))
  const [pinyin, setPinyin] = useState(() =>
    showsPinyin(saved, saved.nativeLanguage, saved.targetLanguage, fluencyLevel(saved, saved.nativeLanguage, saved.targetLanguage)),
  )
  const [error, setError] = useState(false)
  const [pairs, setPairs] = useState([])
  const appliedServerLevel = useRef(false)
  const untouchedLevel = useRef(true)
  const pinyinTouched = useRef(false)

  useEffect(() => {
    let cancelled = false
    api('/api/language-studio/pairs')
      .then((rows) => {
        if (!cancelled) {
          setPairs(rows || [])
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (appliedServerLevel.current || pairs.length === 0) {
      return
    }
    appliedServerLevel.current = true
    if (!untouchedLevel.current) {
      return
    }
    const match = pairs.find((pair) => pair.nativeLanguage === native && pair.targetLanguage === target)
    setLevel(fluencyLevel(readLanguagePair(user?.id), native, target, match?.level))
  }, [pairs, native, target, user?.id])

  useEffect(() => {
    if (pinyinTouched.current) {
      return
    }
    const savedNow = readLanguagePair(user?.id)
    const explicit = savedNow?.pinyin?.[pairKeyOf({ nativeLanguage: native, targetLanguage: target })]
    setPinyin(typeof explicit === 'boolean' ? explicit : isBeginnerLevel(level))
  }, [level, native, target, user?.id])

  function levelFor(nativeLanguage, targetLanguage) {
    const match = pairs.find(
      (pair) => pair.nativeLanguage === nativeLanguage && pair.targetLanguage === targetLanguage,
    )
    return fluencyLevel(readLanguagePair(user?.id), nativeLanguage, targetLanguage, match?.level)
  }

  function chooseNative(value) {
    pinyinTouched.current = false
    setNative(value)
    setLevel(levelFor(value, target))
    setError(false)
  }

  function chooseTarget(value) {
    pinyinTouched.current = false
    setTarget(value)
    setLevel(levelFor(native, value))
    setError(false)
  }

  function save() {
    if (native === target) {
      setError(true)
      return
    }
    saveLanguagePair(user.id, native, target, {
      level,
      ...(isMandarin(target) && pinyinTouched.current ? { pinyin } : {}),
    })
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
        onNative={chooseNative}
        onTarget={chooseTarget}
      />
      <LevelChoices
        level={level}
        onChange={(next) => {
          untouchedLevel.current = false
          setLevel(next)
        }}
      />
      {isMandarin(target) ? (
        <button
          className={`pinyin-choice${pinyin ? ' is-on' : ''}`}
          type="button"
          aria-pressed={pinyin}
          onClick={() => {
            pinyinTouched.current = true
            setPinyin((on) => !on)
          }}
        >
          {t('start.pinyin')}
          <span>{t('start.pinyinHint')}</span>
        </button>
      ) : null}
      {error ? <p className="error">{t('start.sameLanguage')}</p> : null}
      <button className="btn email" type="button" onClick={save}>
        {t('start.save')}
      </button>
    </main>
  )
}

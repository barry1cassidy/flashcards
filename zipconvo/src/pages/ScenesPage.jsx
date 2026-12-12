import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, getCachedUser } from '../api'
import { useAuth } from '../auth'
import ChoiceMenu from '../ChoiceMenu'
import { LANGUAGES } from '../languages'
import { isProLicensed } from '../pro'
import { pickLanguagePair, readLanguagePair, withSavedPair } from '../languagePair'
import { SAMPLE_LANGUAGES, SCENES, samplePairOk } from '../studio'
import ProStrip from '../ProStrip'
import SceneWizard from '../SceneWizard'

const sampleLanguages = LANGUAGES.filter((language) => SAMPLE_LANGUAGES.includes(language.code))

export default function ScenesPage({ listen = false }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const pro = isProLicensed(user)
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [scene, setScene] = useState(() => (pro && !listen ? sceneFromParam(params.get('scene')) : null))
  const rememberedSample = readLanguagePair(user?.id || getCachedUser()?.id)
  const sampleStart = samplePairOk(rememberedSample?.nativeLanguage, rememberedSample?.targetLanguage)
    ? rememberedSample
    : { nativeLanguage: 'en-US', targetLanguage: 'es-ES' }
  const [sampleNative, setSampleNative] = useState(sampleStart.nativeLanguage)
  const [sampleTarget, setSampleTarget] = useState(sampleStart.targetLanguage)
  const [samples, setSamples] = useState([])
  const [pairs, setPairs] = useState([])
  const remembered = readLanguagePair(user?.id || getCachedUser()?.id)
  const [nativeLanguage, setNativeLanguage] = useState(remembered?.nativeLanguage || 'en-US')
  const [targetLanguage, setTargetLanguage] = useState(remembered?.targetLanguage || 'es-ES')

  const samplesReady = samplePairOk(sampleNative, sampleTarget)

  useEffect(() => {
    if (!samplesReady) {
      setSamples([])
      return undefined
    }
    let cancelled = false
    const query = `nativeLanguage=${encodeURIComponent(sampleNative)}&targetLanguage=${encodeURIComponent(sampleTarget)}`
    api(`/api/zipconvo/samples?${query}`)
      .then((rows) => {
        if (!cancelled) {
          setSamples(rows || [])
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSamples([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [sampleNative, sampleTarget, samplesReady])

  useEffect(() => {
    if (!pro) {
      return undefined
    }
    let cancelled = false
    api('/api/language-studio/pairs')
      .then((rows) => {
        if (cancelled) {
          return
        }
        const saved = readLanguagePair(user?.id)
        const list = withSavedPair(rows || [], saved)
        setPairs(list)
        const picked = pickLanguagePair(list, saved)
        if (picked) {
          setNativeLanguage(picked.nativeLanguage)
          setTargetLanguage(picked.targetLanguage)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [pro, user?.id])

  function openCreate(item) {
    if (!pro) {
      navigate('/pro')
      return
    }
    setScene(item)
  }

  const showSamples = listen || !pro || params.get('view') === 'samples'
  const samplesBack = listen ? '/listen/samples' : '/scenes?view=samples'

  function showSampleList() {
    setParams({ view: 'samples' }, { replace: true })
  }

  function showCreateList() {
    setParams({}, { replace: true })
  }

  if (!scene) {
    const sampleQuery = `native=${encodeURIComponent(sampleNative)}&target=${encodeURIComponent(sampleTarget)}`
    const sampleCards = samples.length
      ? samples.map((item) => ({
          id: item.slug,
          image: SCENES.find((sceneItem) => sceneItem.id === item.scenario)?.image || '',
          title: item.title,
        }))
      : SCENES.map((item) => ({ id: item.id, image: item.image, title: t(`scenes.${item.id}Title`) }))
    return (
      <main className="screen is-fit">
        {listen ? (
          <button className="back" type="button" onClick={() => navigate('/listen')}>
            {t('back')}
          </button>
        ) : null}
        {pro && !listen ? (
          <div className={`scene-mode${showSamples ? ' is-samples' : ''}`} role="tablist" aria-label={t('scenes.title')}>
            <button type="button" role="tab" aria-selected={!showSamples} onClick={showCreateList}>
              {t('scenes.createLink')}
            </button>
            <button type="button" role="tab" aria-selected={showSamples} onClick={showSampleList}>
              {t('scenes.sampleLink')}
            </button>
          </div>
        ) : null}
        <div className="screen-copy">
          <h1 className="start-title">
            {listen ? t('listen.samplesTitle') : showSamples ? t('scenes.samplesTitle') : t('scenes.createTitle')}
          </h1>
          <p>{showSamples ? t('scenes.samplesLede') : t('scenes.createLede')}</p>
        </div>
        {showSamples ? (
          <div className="scene-langs">
            <ChoiceMenu
              id="sample-native"
              accent
              label={t('scenes.iSpeak')}
              value={sampleNative}
              options={sampleLanguages.map((language) => ({ value: language.code, label: language.name }))}
              onChange={setSampleNative}
            />
            <ChoiceMenu
              id="sample-target"
              accent
              label={t('scenes.learning')}
              value={sampleTarget}
              options={sampleLanguages.map((language) => ({ value: language.code, label: language.name }))}
              onChange={setSampleTarget}
            />
          </div>
        ) : null}
        {showSamples && !samplesReady ? <p className="card-meta">{t('scenes.samplesEnglish')}</p> : null}
        <div className="scene-list is-fit">
          {showSamples
            ? sampleCards.map((item) =>
                samplesReady ? (
                  <Link
                    key={item.id}
                    className="scene-card"
                    to={`${listen ? '/listen/sample' : '/samples'}/${item.id}?${sampleQuery}`}
                    state={{ back: samplesBack }}
                  >
                    {item.image ? <img src={item.image} alt="" /> : null}
                    <span>
                      <h2>{item.title}</h2>
                    </span>
                  </Link>
                ) : (
                  <div key={item.id} className="scene-card is-quiet">
                    {item.image ? <img src={item.image} alt="" /> : null}
                    <span>
                      <h2>{item.title}</h2>
                    </span>
                  </div>
                ),
              )
            : SCENES.map((item) => (
                <button key={item.id} className="scene-card" type="button" onClick={() => openCreate(item)}>
                  <img src={item.image} alt="" />
                  <span>
                    <h2>{t(`scenes.${item.id}Title`)}</h2>
                  </span>
                </button>
              ))}
        </div>
        {showSamples ? (
          pro ? null : (
            <div className="scene-foot is-stack">
              <ProStrip />
            </div>
          )
        ) : (
          <div className="scene-foot is-stack">
            <button className="scene-own" type="button" onClick={() => openCreate({ id: 'custom' })}>
              {t('scenes.describeOwn')}
            </button>
          </div>
        )}
      </main>
    )
  }

  return (
    <SceneWizard
      scene={scene}
      user={user}
      pairs={pairs}
      nativeLanguage={nativeLanguage}
      targetLanguage={targetLanguage}
      onLanguages={(native, target) => {
        setNativeLanguage(native)
        setTargetLanguage(target)
      }}
      onExit={() => {
        const saved = readLanguagePair(user?.id)
        if (saved?.nativeLanguage && saved?.targetLanguage) {
          setNativeLanguage(saved.nativeLanguage)
          setTargetLanguage(saved.targetLanguage)
        }
        if (params.has('scene')) {
          if (location.state?.back) {
            navigate(location.state.back, { replace: true })
            return
          }
          setParams({}, { replace: true })
        }
        setScene(null)
      }}
    />
  )
}

function sceneFromParam(id) {
  if (id === 'custom') {
    return { id: 'custom' }
  }
  return SCENES.find((item) => item.id === id) || null
}

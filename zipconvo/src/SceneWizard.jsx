import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api } from './api'
import { translateError } from './i18n/errors'
import LanguagePairFields from './LanguagePairFields'
import { languageName } from './languages'
import { fluencyLevel, readLanguagePair, saveLanguagePair } from './languagePair'
import PinyinText from './PinyinText'
import { pairShowsPinyin, pinyinOf } from './pinyinReading'
import { LEVELS, generateConversation, sceneImage } from './studio'

const RECENT = 5
const PICK_MAX = 3

export default function SceneWizard({ scene, user, pairs, nativeLanguage, targetLanguage, onLanguages, onExit }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const custom = scene.id === 'custom'
  const [level, setLevel] = useState(() => {
    const match = pairs.find((pair) => pair.nativeLanguage === nativeLanguage && pair.targetLanguage === targetLanguage)
    return fluencyLevel(readLanguagePair(user?.id), nativeLanguage, targetLanguage, match?.level)
  })
  const [prompt, setPrompt] = useState('')
  const [build, setBuild] = useState('recent')
  const [sourceIds, setSourceIds] = useState([])
  const [learnedScenes, setLearnedScenes] = useState(null)
  const [length, setLength] = useState('QUICK')
  const [terms, setTerms] = useState([])
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [stepId, setStepId] = useState('pair')
  const [dir, setDir] = useState('next')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLearnedScenes(null)
    setSourceIds([])
    setTerms([])
    const query = `nativeLanguage=${encodeURIComponent(nativeLanguage)}&targetLanguage=${encodeURIComponent(targetLanguage)}`
    api(`/api/language-studio/conversations?${query}`)
      .then((rows) => {
        if (!cancelled) {
          setLearnedScenes(
            (rows || [])
              .filter((row) => row.status === 'LEARNED')
              .sort((a, b) => String(b.ratedAt || b.updatedAt).localeCompare(String(a.ratedAt || a.updatedAt))),
          )
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLearnedScenes([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [nativeLanguage, targetLanguage])

  const pairLearned =
    pairs.find((pair) => pair.nativeLanguage === nativeLanguage && pair.targetLanguage === targetLanguage)?.learnedCount || 0
  const learnedCount = learnedScenes ? learnedScenes.length : pairLearned
  const hasLearned = learnedCount > 0
  const single = learnedCount === 1
  const onlyScene = single ? learnedScenes?.[0] : null
  const steps = ['pair', 'what', ...(hasLearned ? ['build'] : []), 'length', 'words', 'review']
  const at = Math.max(0, steps.indexOf(stepId))
  const current = steps[at]
  const last = current === 'review'
  const promptMissing = custom && !prompt.trim()
  const sameLanguage = nativeLanguage === targetLanguage
  const cap = length === 'FULL' ? 4 : 2
  const recentCount = Math.min(RECENT, learnedCount)
  const recent = (learnedScenes || []).slice(0, RECENT)
  const pinyinOn = pairShowsPinyin(user?.id, nativeLanguage, targetLanguage)
  const ideas = custom ? [] : t(`scenes.ideas.${scene.id}`, { returnObjects: true, defaultValue: [] })
  const untouched = {
    pair: true,
    what: !prompt.trim(),
    build: build === 'recent',
    length: length === 'QUICK',
    words: terms.length === 0,
  }[current]

  useEffect(() => {
    if (stepId === 'build' && !hasLearned) {
      setStepId('what')
    }
  }, [hasLearned, stepId])

  function go(id) {
    const next = steps.indexOf(id)
    if (build === 'pick' && (single || sourceIds.length === 0)) {
      setBuild('recent')
    }
    setDir(next < at ? 'back' : 'next')
    setStepId(id)
    setError('')
  }

  function forward() {
    if (current === 'pair' && sameLanguage) {
      setError(t('scenes.differentLanguages'))
      return
    }
    if (current === 'what' && promptMissing) {
      setError(t('scenes.describeRequired'))
      return
    }
    if (last) {
      submit()
      return
    }
    go(steps[at + 1])
  }

  function backward() {
    if (at === 0) {
      onExit()
      return
    }
    go(steps[at - 1])
  }

  function changeLanguages(native, target) {
    onLanguages(native, target)
    saveLanguagePair(user?.id, native, target, { level })
    setError('')
  }

  function chooseLevel(next) {
    setLevel(next)
    saveLanguagePair(user?.id, nativeLanguage, targetLanguage, { level: next })
  }

  function chooseLength(next) {
    setLength(next)
    setTerms((list) => list.slice(0, next === 'FULL' ? 4 : 2))
  }

  function toggleSource(id) {
    if (sourceIds.includes(id)) {
      const rest = sourceIds.filter((item) => item !== id)
      setSourceIds(rest)
      if (rest.length === 0) {
        setBuild('recent')
      }
      return
    }
    if (sourceIds.length < PICK_MAX) {
      setSourceIds([...sourceIds, id])
    }
  }

  async function addWord() {
    const nativeText = draft.trim()
    if (!nativeText || adding || terms.length >= cap) {
      return
    }
    setAdding(true)
    setError('')
    try {
      const result = await api('/api/translate', {
        method: 'POST',
        body: JSON.stringify({ text: nativeText, source: nativeLanguage, target: targetLanguage }),
      })
      const targetText = (result.text || '').trim()
      if (targetText) {
        setTerms((list) => [...list, { nativeText, targetText }])
        setDraft('')
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setAdding(false)
    }
  }

  async function submit() {
    if (busy) {
      return
    }
    if (sameLanguage) {
      go('pair')
      setError(t('scenes.differentLanguages'))
      return
    }
    if (promptMissing) {
      go('what')
      setError(t('scenes.describeRequired'))
      return
    }
    setBusy(true)
    setError('')
    const reviewing = hasLearned && build !== 'fresh'
    try {
      const conversation = await generateConversation({
        nativeLanguage,
        targetLanguage,
        scenario: scene.id,
        customPrompt: prompt.trim(),
        level,
        useLearned: reviewing,
        length,
        sourceIds: !reviewing ? [] : onlyScene ? [onlyScene.id] : build === 'pick' ? sourceIds : [],
        terms,
      })
      saveLanguagePair(user?.id, nativeLanguage, targetLanguage, { level })
      navigate(`/conversations/${conversation.id}`)
    } catch (err) {
      if (err.message === 'Pro license required' || err.message === 'Out of AI credits') {
        navigate('/pro')
        return
      }
      setError(err.message)
      setBusy(false)
    }
  }

  function buildSummary() {
    if (build === 'fresh') {
      return t('wizard.freshTitle')
    }
    if (onlyScene) {
      return onlyScene.title
    }
    if (build === 'pick' && sourceIds.length) {
      return (learnedScenes || [])
        .filter((item) => sourceIds.includes(item.id))
        .map((item) => item.title)
        .join(', ')
    }
    return t('wizard.recentTitle', { count: recentCount })
  }

  const image = custom ? '' : sceneImage(scene.id)

  return (
    <main className="screen is-fit wiz">
      <div className="wiz-top">
        <button className="back" type="button" onClick={backward} disabled={busy}>
          {t('back')}
        </button>
        <div className="wiz-dots" role="img" aria-label={t('wizard.stepOf', { step: at + 1, total: steps.length })}>
          {steps.map((id, index) => (
            <span key={id} className={index === at ? 'is-on' : index < at ? 'is-done' : ''} />
          ))}
        </div>
        <button
          className="wiz-skipall"
          type="button"
          onClick={() => go('review')}
          disabled={busy || promptMissing || sameLanguage}
          hidden={last}
        >
          {t('wizard.skipToCreate')}
        </button>
      </div>

      <div className="wiz-scene">
        <span className="wiz-thumb">{image ? <img src={image} alt="" /> : <span aria-hidden="true">+</span>}</span>
        <span className="wiz-scene-copy">
          <strong>{custom ? t('scenes.ownTitle') : t(`scenes.${scene.id}Title`)}</strong>
          {current === 'pair' ? (
            <span className="wiz-pair is-static">
              {languageName(nativeLanguage)} → {languageName(targetLanguage)}
            </span>
          ) : (
            <button type="button" className="wiz-pair" onClick={() => go('pair')} disabled={busy}>
              {languageName(nativeLanguage)} → {languageName(targetLanguage)}
              <span>{t('wizard.change')}</span>
            </button>
          )}
        </span>
      </div>

      <div className="wiz-stage">
        {busy ? (
          <div className="wiz-writing" role="status">
            <span className="wiz-typing" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <p>{t('scenes.writing')}</p>
          </div>
        ) : (
          <section key={current} className={`wiz-step is-${dir}${current === 'pair' ? ' is-pair' : ''}`}>
            {current === 'pair' ? (
              <>
                <h2>{t('wizard.pairTitle')}</h2>
                <p className="wiz-lede">{t('wizard.pairLede')}</p>
                <LanguagePairFields
                  native={nativeLanguage}
                  target={targetLanguage}
                  onNative={(code) => changeLanguages(code, targetLanguage)}
                  onTarget={(code) => changeLanguages(nativeLanguage, code)}
                />
                <p className="wiz-label">{t('scenes.level')}</p>
                <div className="wiz-levels">
                  {LEVELS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={level === item ? 'is-on' : ''}
                      aria-pressed={level === item}
                      onClick={() => chooseLevel(item)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <p className="wiz-level-note">
                  <strong>{level}</strong>
                  {' · '}
                  {t(`start.level${level}`)}
                </p>
              </>
            ) : null}

            {current === 'what' ? (
              <>
                <h2>{custom ? t('scenes.describe') : t('scenes.what')}</h2>
                <p className="wiz-lede">{custom ? t('wizard.describeLede') : t('wizard.whatLede')}</p>
                {ideas.length ? (
                  <div className="wiz-chips">
                    {ideas.map((idea) => (
                      <button
                        key={idea}
                        type="button"
                        className={prompt === idea ? 'is-on' : ''}
                        aria-pressed={prompt === idea}
                        onClick={() => setPrompt((value) => (value === idea ? '' : idea))}
                      >
                        {idea}
                      </button>
                    ))}
                  </div>
                ) : null}
                <textarea
                  className="wiz-input"
                  rows={3}
                  maxLength={240}
                  aria-label={custom ? t('scenes.describe') : t('scenes.what')}
                  placeholder={custom ? t('scenes.customPlaceholder') : t(`scenes.${scene.id}Line`)}
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                />
              </>
            ) : null}

            {current === 'build' ? (
              <>
                <h2>{t('wizard.buildTitle')}</h2>
                <div className="wiz-how">
                  <strong>{t('wizard.buildKnown', { count: learnedCount })}</strong>
                  <span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
                    </svg>
                    {t('wizard.buildReuse', { count: learnedCount })}
                  </span>
                  <span>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 12h15M13 6l6 6-6 6" />
                    </svg>
                    {t('wizard.buildNext', { count: learnedCount })}
                  </span>
                </div>
                <button
                  type="button"
                  className={`wiz-opt${build === 'recent' ? ' is-on' : ''}`}
                  aria-pressed={build === 'recent'}
                  onClick={() => setBuild('recent')}
                >
                  <span className="wiz-ico">{recentCount}</span>
                  <span>
                    <strong>
                      {onlyScene ? t('wizard.buildOnOne', { title: onlyScene.title }) : t('wizard.recentTitle', { count: recentCount })}
                    </strong>
                    <small>{single ? t('wizard.recentHintOne') : t('wizard.recentHint')}</small>
                    {recent.length ? (
                      <span className="wiz-stack" aria-hidden="true">
                        {recent.map((item) => (
                          <SceneThumb key={item.id} scenario={item.scenario} />
                        ))}
                      </span>
                    ) : null}
                  </span>
                </button>
                {single ? null : (
                  <button
                    type="button"
                    className={`wiz-opt${build === 'pick' ? ' is-on' : ''}`}
                    aria-pressed={build === 'pick'}
                    onClick={() => setBuild('pick')}
                  >
                    <span className="wiz-ico" aria-hidden="true">
                      <svg viewBox="0 0 24 24">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                    </span>
                    <span>
                      <strong>{t('wizard.pickTitle')}</strong>
                      <small>{t('wizard.pickHint')}</small>
                    </span>
                  </button>
                )}
                {build === 'pick' && !single ? (
                  <div className="wiz-pick">
                    <p className="wiz-note">{t('wizard.picked', { count: sourceIds.length })}</p>
                    {learnedScenes === null ? null : learnedScenes.length === 0 ? (
                      <p className="wiz-note">{t('scenes.noLearned')}</p>
                    ) : (
                      learnedScenes.map((item) => {
                        const on = sourceIds.includes(item.id)
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={on ? 'is-on' : ''}
                            aria-pressed={on}
                            disabled={!on && sourceIds.length >= PICK_MAX}
                            onClick={() => toggleSource(item.id)}
                          >
                            <SceneThumb scenario={item.scenario} />
                            <span className="wiz-pick-title">{item.title}</span>
                            <span className="wiz-tick" aria-hidden="true">
                              <svg viewBox="0 0 24 24">
                                <path d="M5 12.5l4.5 4.5L19 7.5" />
                              </svg>
                            </span>
                          </button>
                        )
                      })
                    )}
                  </div>
                ) : null}
                <button
                  type="button"
                  className={`wiz-opt${build === 'fresh' ? ' is-on' : ''}`}
                  aria-pressed={build === 'fresh'}
                  onClick={() => setBuild('fresh')}
                >
                  <span className="wiz-ico" aria-hidden="true">
                    +
                  </span>
                  <span>
                    <strong>{t('wizard.freshTitle')}</strong>
                    <small>{t('wizard.freshHint')}</small>
                  </span>
                </button>
              </>
            ) : null}

            {current === 'length' ? (
              <>
                <h2>{t('wizard.lengthTitle')}</h2>
                <p className="wiz-lede">{t('wizard.lengthLede')}</p>
                <div className="wiz-len">
                  {[
                    ['QUICK', t('scenes.quick'), t('scenes.quickHint'), 4],
                    ['FULL', t('scenes.full'), t('scenes.fullHint'), 6],
                  ].map(([value, label, hint, bubbles]) => (
                    <button
                      key={value}
                      type="button"
                      className={length === value ? 'is-on' : ''}
                      aria-pressed={length === value}
                      onClick={() => chooseLength(value)}
                    >
                      <strong>{label}</strong>
                      <small>{hint}</small>
                      <span className="wiz-bubbles" aria-hidden="true">
                        {Array.from({ length: bubbles }, (_, index) => (
                          <i key={index} style={{ '--i': index }} />
                        ))}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            {current === 'words' ? (
              <>
                <h2>{t('wizard.wordsTitle')}</h2>
                <p className="wiz-lede">
                  {t('wizard.wordsLede', { native: languageName(nativeLanguage), target: languageName(targetLanguage) })}
                </p>
                <div className="wiz-wordrow">
                  <input
                    className="wiz-input"
                    value={draft}
                    maxLength={80}
                    aria-label={t('wizard.wordIn', { language: languageName(nativeLanguage) })}
                    placeholder={t('wizard.wordIn', { language: languageName(nativeLanguage) })}
                    disabled={terms.length >= cap}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        addWord()
                      }
                    }}
                  />
                  <button type="button" disabled={adding || !draft.trim() || terms.length >= cap} onClick={addWord}>
                    {adding ? t('scenes.translating') : t('wizard.add')}
                  </button>
                </div>
                <p className="wiz-note">{t('wizard.wordsLeft', { left: cap - terms.length, cap })}</p>
                {terms.length ? (
                  <div className="wiz-words">
                    {terms.map((term) => (
                      <span className="wiz-word" key={`${term.nativeText}-${term.targetText}`}>
                        <span>
                          {term.nativeText}
                          <small>
                            <PinyinText text={term.targetText} reading={pinyinOf(term.targetText, targetLanguage, pinyinOn)} />
                          </small>
                        </span>
                        <button
                          type="button"
                          aria-label={`${t('scenes.removeWord')} ${term.nativeText}`}
                          onClick={() => setTerms((list) => list.filter((item) => item !== term))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}

            {current === 'review' ? (
              <>
                <h2>{t('wizard.reviewTitle')}</h2>
                <p className="wiz-lede">{t('wizard.reviewLede')}</p>
                <div className="wiz-sum">
                  <SummaryRow
                    label={t('wizard.sumLanguages')}
                    value={`${languageName(nativeLanguage)} → ${languageName(targetLanguage)}`}
                    onClick={() => go('pair')}
                    t={t}
                  />
                  <SummaryRow label={t('scenes.level')} value={level} onClick={() => go('pair')} t={t} />
                  <SummaryRow label={t('wizard.sumHappens')} value={prompt.trim() || t('wizard.weChoose')} onClick={() => go('what')} t={t} />
                  {hasLearned ? (
                    <SummaryRow label={t('wizard.sumBuild')} value={buildSummary()} onClick={() => go('build')} t={t} />
                  ) : null}
                  <SummaryRow
                    label={t('wizard.sumLength')}
                    value={`${length === 'FULL' ? t('scenes.full') : t('scenes.quick')} · ${length === 'FULL' ? t('scenes.fullHint') : t('scenes.quickHint')}`}
                    onClick={() => go('length')}
                    t={t}
                  />
                  <SummaryRow
                    label={t('wizard.sumWords')}
                    value={terms.length ? terms.map((term) => term.targetText).join(', ') : t('wizard.none')}
                    onClick={() => go('words')}
                    t={t}
                  />
                </div>
              </>
            ) : null}
          </section>
        )}
      </div>

      {error ? <p className="error">{translateError(error)}</p> : null}
      <div className="wiz-foot">
        {!last && untouched && !(current === 'what' && custom) ? (
          <button className="wiz-skip" type="button" onClick={forward} disabled={busy || (current === 'pair' && sameLanguage)}>
            {t('wizard.skip')}
          </button>
        ) : null}
        <button
          className={`btn email wiz-next${last ? ' is-write' : ''}`}
          type="button"
          onClick={forward}
          disabled={busy || (current === 'what' && promptMissing) || (current === 'pair' && sameLanguage)}
        >
          {busy ? t('scenes.writing') : last ? t('wizard.write') : t('wizard.next')}
        </button>
      </div>
    </main>
  )
}

function SceneThumb({ scenario }) {
  const image = sceneImage(scenario)
  return <span className="wiz-thumb is-small">{image ? <img src={image} alt="" /> : <span aria-hidden="true">+</span>}</span>
}

function SummaryRow({ label, value, onClick, t }) {
  return (
    <button type="button" onClick={onClick}>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
      <em>{t('wizard.change')}</em>
    </button>
  )
}

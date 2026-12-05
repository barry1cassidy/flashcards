import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { api } from '../api'
import { useAuth } from '../auth'
import ChoiceMenu from '../ChoiceMenu'
import LevelFilter from '../LevelFilter'
import { translateError } from '../i18n/errors'
import { languageName } from '../languages'
import ConversationCover from '../ConversationCover'
import { customCover } from '../covers'
import { isProLicensed } from '../pro'
import { MoreScenes, StartPro } from '../ProStrip'
import { fluencyLevel, isBeginnerLevel, pairKeyOf, pickLanguagePair, readLanguagePair, saveLanguagePair, showsAllLevels, starterIsOpen, withSavedPair } from '../languagePair'
import { listOfflinePacks } from '../offlinePacks'
import { gradeClass, gradeLabel, placeLabel, samplePairOk, sceneImage } from '../studio'

export default function ConversationsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const pro = isProLicensed(user)
  const [pairs, setPairs] = useState([])
  const [pairKey, setPairKey] = useState('')
  const [items, setItems] = useState([])
  const [group, setGroup] = useState('practicing')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [savedIds, setSavedIds] = useState(() => new Set())
  const [prefs, setPrefs] = useState(() => readLanguagePair(user?.id))

  useEffect(() => {
    let cancelled = false
    listOfflinePacks()
      .then((packs) => {
        if (!cancelled) {
          setSavedIds(new Set(packs.map((pack) => pack.id)))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedIds(new Set())
        }
      })
    return () => {
      cancelled = true
    }
  }, [items])

  useEffect(() => {
    if (!pro) {
      setPairs([])
      setItems([])
      setLoading(false)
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
          setPairKey(pairKeyOf(picked))
        } else {
          setLoading(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message === 'Pro license required' ? '' : err.message)
          setPairs([])
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [pro, user?.id])

  useEffect(() => {
    const pair = pairs.find((item) => pairKeyOf(item) === pairKey)
    if (!pair) {
      return undefined
    }
    let cancelled = false
    setLoading(true)
    const query = `nativeLanguage=${encodeURIComponent(pair.nativeLanguage)}&targetLanguage=${encodeURIComponent(pair.targetLanguage)}`
    api(`/api/language-studio/conversations?${query}`)
      .then((rows) => {
        if (!cancelled) {
          setItems(rows || [])
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message === 'Pro license required' ? '' : err.message)
          setItems([])
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [pairKey, pairs])

  const selected = pairs.find((item) => pairKeyOf(item) === pairKey)
  const savedPair = prefs || readLanguagePair(user?.id)
  const activePair = selected || savedPair
  const level = fluencyLevel(savedPair, activePair?.nativeLanguage, activePair?.targetLanguage, selected?.level)
  const showAll = showsAllLevels(savedPair)
  const starterOpen = starterIsOpen(savedPair, activePair?.nativeLanguage, activePair?.targetLanguage)
  const leveled = showAll || !activePair ? items : items.filter((item) => item.level === level)
  const practicing = leveled.filter((item) => item.status !== 'LEARNED')
  const learned = leveled.filter((item) => item.status === 'LEARNED')
  const showGroups = practicing.length > 0 && learned.length > 0
  const visible = showGroups ? (group === 'learned' ? learned : practicing) : leveled
  const hideStarter = pro && !isBeginnerLevel(level)
  const showTiles = !hideStarter || starterOpen

  function remember(patch) {
    if (!activePair) {
      return
    }
    setPrefs(saveLanguagePair(user?.id, activePair.nativeLanguage, activePair.targetLanguage, patch))
  }

  function choosePair(next) {
    setPairKey(next)
    const pair = pairs.find((item) => pairKeyOf(item) === next)
    if (pair) {
      setPrefs(saveLanguagePair(user?.id, pair.nativeLanguage, pair.targetLanguage))
    }
  }

  if (!savedPair) {
    return <Navigate to="/onboarding" replace />
  }

  if (!loading && !error && items.length === 0 && pairs.length === 0) {
    return <StartHome pro={pro} pair={savedPair} level={level} showTiles={showTiles} hideStarter={hideStarter} onToggleStarter={() => remember({ starterOpen: !starterOpen })} />
  }

  return (
    <main className="screen conversation-home">
      <div className="screen-copy">
        <h1>{t('conversations.title')}</h1>
        {selected &&
        (selected.nativeLanguage !== savedPair.nativeLanguage ||
          selected.targetLanguage !== savedPair.targetLanguage) ? (
          <p>
            {t('conversations.pair', {
              native: languageName(selected.nativeLanguage),
              target: languageName(selected.targetLanguage),
            })}
          </p>
        ) : null}
        {!selected ? <p>{t('conversations.start')}</p> : null}
      </div>

      {pairs.length < 2 || showTiles ? (
        <section className="home-band home-band-study">
          <StarterShelf pair={savedPair} showPair={pairs.length < 2} showTiles={showTiles} level={level} />
        </section>
      ) : null}

      {pairs.length > 1 ? (
        <ChoiceMenu
          id="conversation-pair"
          className="field"
          accent
          badge={level}
          label={t('conversations.languagePair')}
          value={pairKey}
          options={pairs.map((pair) => ({
            value: pairKeyOf(pair),
            label: `${languageName(pair.nativeLanguage)} → ${languageName(pair.targetLanguage)}`,
          }))}
          onChange={choosePair}
        />
      ) : null}
      {hideStarter ? (
        <button className="starter-toggle" type="button" onClick={() => remember({ starterOpen: !starterOpen })}>
          {showTiles ? t('conversations.hideStarter') : t('conversations.showStarter')}
        </button>
      ) : null}
      {items.length > 0 ? (
        <LevelFilter level={level} showAll={showAll} onChange={(next) => remember({ showAllLevels: next })} />
      ) : null}

      {showGroups ? (
        <div
          className="list-tabs"
          role="tablist"
          aria-label={t('conversations.filters')}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
              return
            }
            event.preventDefault()
            const next = group === 'practicing' ? 'learned' : 'practicing'
            setGroup(next)
            const target = event.currentTarget.querySelector(`[data-group="${next}"]`)
            if (target instanceof HTMLElement) {
              target.focus()
            }
          }}
        >
          <Filter status="practicing" label={t('conversations.toPractice')} count={practicing.length} group={group} setGroup={setGroup} />
          <Filter status="learned" label={t('conversations.fullyLearned')} count={learned.length} group={group} setGroup={setGroup} />
        </div>
      ) : null}

      {error ? <p className="error">{translateError(error)}</p> : null}
      {loading ? <p className="empty">{t('loading')}</p> : null}
      {!loading && !error && visible.length === 0 ? (
        <p className="empty">
          {items.length > 0 && leveled.length === 0
            ? t('conversations.levelEmpty', { level })
            : (
              <>
                {items.length === 0 ? t('conversations.empty') : t('conversations.filterEmpty')}{' '}
                <Link to="/scenes">{t('conversations.chooseScene')}</Link>
              </>
            )}
        </p>
      ) : null}

      <div className="conversation-list">
        {visible.map((item) => {
          const image = sceneImage(item.scenario)
          const cover = image ? null : customCover(item.id)
          return (
            <Link key={item.id} className="conversation-card has-scene" to={`/conversations/${item.id}`}>
              {image ? <img className="conversation-scene" src={image} alt="" /> : (
                <ConversationCover motif={cover.motif} palette={cover.palette} />
              )}
              <div className="card-copy">
                <div className="card-title">
                  <h2>{item.title}</h2>
                  <span className="pill">{item.level}</span>
                </div>
                <p className={`grade grade-${gradeClass(item.status, item.ratedAt)}`}>
                  {gradeLabel(item.status, item.ratedAt)}
                </p>
                <p className="card-meta">
                  {placeLabel(item.scenario)} · {t('conversations.turns', { count: item.turnCount })}
                  {savedIds.has(item.id) ? ` · ${t('offline.onPhone')}` : ''}
                </p>
                <span className="card-action"><ActionIcon name="chat" />{t('conversations.practice')}</span>
              </div>
            </Link>
          )
        })}
      </div>
    </main>
  )
}

function Filter({ status, label, count, group, setGroup }) {
  const selected = group === status
  return (
    <button
      type="button"
      role="tab"
      data-group={status}
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={() => setGroup(status)}
    >
      {label} <span className="count">({count})</span>
    </button>
  )
}

function StartHome({ pro, pair, level, showTiles = true, hideStarter = false, onToggleStarter }) {
  const { t } = useTranslation()
  const sampleOk = samplePairOk(pair.nativeLanguage, pair.targetLanguage)
  const query = `native=${encodeURIComponent(pair.nativeLanguage)}&target=${encodeURIComponent(pair.targetLanguage)}`
  if (pro) {
    return (
      <main className="screen is-fit start-home">
        <div className="screen-copy">
          <h1 className="start-title">{t('conversations.proEmptyTitle')}</h1>
          <p>{t('conversations.proEmptyLede')}</p>
        </div>
        <StarterShelf pair={pair} showTiles={showTiles} level={level} />
        {hideStarter ? (
          <button className="starter-toggle" type="button" onClick={onToggleStarter}>
            {showTiles ? t('conversations.hideStarter') : t('conversations.showStarter')}
          </button>
        ) : null}
        <div className="start-actions">
          <Link className="btn email" to="/scenes">
            <ActionIcon name="plus" />
            {t('conversations.createScene')}
          </Link>
        </div>
        <MoreScenes to="/scenes?view=samples" />
      </main>
    )
  }
  return (
    <main className="screen is-fit start-home">
      <div className="screen-copy">
        <h1 className="start-title">{t('conversations.startTitle')}</h1>
      </div>
      <section className="home-band home-band-study">
        <StarterShelf pair={pair} />
      </section>
      <section className="home-band home-band-try">
        <ol className="start-steps">
          <li>
            <StepIcon name="hear" />
            <strong>{t('conversations.stepHear')}</strong>
            <span>{t('conversations.stepHearHint')}</span>
          </li>
          <li>
            <StepIcon name="say" />
            <strong>{t('conversations.stepSay')}</strong>
            <span>{t('conversations.stepSayHint')}</span>
          </li>
          <li>
            <StepIcon name="see" />
            <strong>{t('conversations.stepSee')}</strong>
            <span>{t('conversations.stepSeeHint')}</span>
          </li>
        </ol>
        {sampleOk ? (
          <section className="start-sample">
            <img src="/scenes/scene-cafe.jpg" alt="" />
            <div>
              <p className="start-kicker">{t('conversations.sampleKicker')}</p>
              <h2>{t('scenes.cafeTitle')}</h2>
              <p>
                {t('conversations.sampleBody', {
                  native: languageName(pair.nativeLanguage),
                  target: languageName(pair.targetLanguage),
                })}
              </p>
            </div>
            <Link className="btn email" to={`/samples/cafe?${query}`}>
              <ActionIcon name="chat" />
              {t('conversations.startSample')}
            </Link>
          </section>
        ) : null}
        <Link className="start-more" to="/scenes">
          <span className="start-more-photos">
            <img src="/scenes/scene-airport.jpg" alt="" />
            <img src="/scenes/scene-restaurant.jpg" alt="" />
            <img src="/scenes/scene-taxi.jpg" alt="" />
            <img src="/scenes/scene-hotel.jpg" alt="" />
          </span>
          <span className="start-more-copy">
            <strong>{t('conversations.moreScenes')}</strong>
            <span>{t('conversations.moreScenesHint')}</span>
          </span>
        </Link>
      </section>
      <StartPro />
    </main>
  )
}

function StarterShelf({ pair, showPair = true, showTiles = true, level }) {
  const { t } = useTranslation()
  return (
    <div className="starter-shelf is-home">
      {showPair ? (
        <Link className="start-choice is-pair" to="/languages">
          <strong>
            {languageName(pair.nativeLanguage)} → {languageName(pair.targetLanguage)}
            {level ? <span className="pill">{level}</span> : null}
          </strong>
          <span>{t('start.changeLanguages')}</span>
        </Link>
      ) : null}
      {showTiles ? (
        <div className="starter-actions">
          <Link className="start-choice is-words" to="/words">
            <strong>{t('start.firstWords')}</strong>
          </Link>
          <Link className="start-choice is-cards" to="/starter">
            <strong>{t('start.starterCards')}</strong>
          </Link>
        </div>
      ) : null}
    </div>
  )
}

function StepIcon({ name }) {
  const common = {
    viewBox: '0 0 24 24',
    'aria-hidden': true,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }
  if (name === 'hear') {
    return (
      <svg {...common}>
        <path d="M4 13a8 8 0 0 1 16 0" />
        <path d="M6 16.5v.5a2 2 0 0 0 2 2h1v-5H8a2 2 0 0 0-2 2.5z" />
        <path d="M18 16.5v.5a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 2.5z" />
      </svg>
    )
  }
  if (name === 'say') {
    return (
      <svg {...common}>
        <path d="M12 4v10" />
        <path d="M8.5 8.5a3.5 3.5 0 1 0 7 0" />
        <path d="M7 14a5 5 0 0 0 10 0" />
        <path d="M12 19v2" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M5 6.5h14" />
      <path d="M5 12h14" />
      <path d="M5 17.5h9" />
    </svg>
  )
}


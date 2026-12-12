import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { api } from '../api'
import { useAuth } from '../auth'
import ChoiceMenu from '../ChoiceMenu'
import { ConversationCard, ConversationRow, ListTabs, LoadMore, NewShelf, SearchButton, SearchField } from '../ConversationList'
import { COMPACT_AFTER, useConversationPages, useDebounced } from '../conversationPages'
import LevelFilter from '../LevelFilter'
import { translateError } from '../i18n/errors'
import { languageName } from '../languages'
import { isProLicensed } from '../pro'
import { MoreScenes, StartPro } from '../ProStrip'
import { fluencyLevel, isBeginnerLevel, pairKeyOf, pickLanguagePair, readLanguagePair, saveLanguagePair, showsAllLevels, starterIsOpen, withSavedPair } from '../languagePair'
import { listOfflinePacks } from '../offlinePacks'
import { SCENES, samplePairOk } from '../studio'

const NEW_SHELF_SIZE = 5
const FIRST_SCENES = ['cafe', 'airport', 'restaurant']

export default function ConversationsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const pro = isProLicensed(user)
  const [pairs, setPairs] = useState([])
  const [pairsReady, setPairsReady] = useState(false)
  const [pairKey, setPairKey] = useState('')
  const group = location.state?.group === 'learned' ? 'learned' : 'practicing'
  const [pairsError, setPairsError] = useState('')
  const [savedIds, setSavedIds] = useState(() => new Set())
  const [prefs, setPrefs] = useState(() => readLanguagePair(user?.id))
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const query = useDebounced(searchOpen ? search : '')

  useEffect(() => {
    if (!pro) {
      setPairs([])
      setPairsReady(true)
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
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPairsError(err.message === 'Pro license required' ? '' : err.message)
          setPairs([])
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPairsReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [pro, user?.id])

  const selected = pairs.find((item) => pairKeyOf(item) === pairKey)
  const savedPair = prefs || readLanguagePair(user?.id)
  const activePair = selected || savedPair
  const level = fluencyLevel(savedPair, activePair?.nativeLanguage, activePair?.targetLanguage, selected?.level)
  const showAll = showsAllLevels(savedPair)
  const starterOpen = starterIsOpen(savedPair, activePair?.nativeLanguage, activePair?.targetLanguage)
  const hideStarter = pro && !isBeginnerLevel(level)
  const showTiles = !hideStarter || starterOpen
  const pageLevel = showAll ? '' : level || ''
  const searching = Boolean(query.trim())
  const overview = useConversationPages({
    nativeLanguage: selected?.nativeLanguage,
    targetLanguage: selected?.targetLanguage,
    status: 'practicing',
    level: pageLevel,
    limit: NEW_SHELF_SIZE,
    enabled: Boolean(selected) && !searchOpen,
  })
  const list = useConversationPages({
    nativeLanguage: selected?.nativeLanguage,
    targetLanguage: selected?.targetLanguage,
    status: searchOpen ? 'all' : group,
    level: searchOpen ? '' : pageLevel,
    q: query,
    enabled: Boolean(selected),
  })
  const practicingCount = list.loading ? overview.practicing : list.practicing
  const learnedCount = list.loading ? overview.learned : list.learned
  const pairTotal = list.pairTotal || overview.pairTotal
  const levelTotal = practicingCount + learnedCount
  const compact = searchOpen || levelTotal > COMPACT_AFTER
  const matches = list.practicing + list.learned
  const showShelf = !searchOpen && practicingCount >= NEW_SHELF_SIZE + 1
  const shelf = showShelf ? overview.items.slice(0, NEW_SHELF_SIZE) : []
  const shelfIds = new Set(shelf.map((item) => item.id))
  const moreToPracticeCount = Math.max(0, practicingCount - shelf.length)
  const visible = list.items.filter((item) => !shelfIds.has(item.id))
  const loading = !pairsReady || (Boolean(selected) && ((searchOpen ? list.loading : overview.loading || list.loading) && list.items.length === 0))
  const error = pairsError || (!searchOpen && overview.error) || list.error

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
  }, [list.items.length])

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

  function removeEmptyPair() {
    if (!selected || selected.conversationCount) {
      return
    }
    const rest = pairs.filter((pair) => pair.conversationCount > 0 && pairKeyOf(pair) !== pairKeyOf(selected))
    const next = rest[0]
    if (!next) {
      return
    }
    setPrefs(saveLanguagePair(user?.id, next.nativeLanguage, next.targetLanguage))
    setPairs(rest)
    setPairKey(pairKeyOf(next))
  }

  function setGroup(next) {
    navigate('.', { replace: true, state: { ...location.state, group: next } })
  }

  function toggleSearch() {
    setSearchOpen((open) => !open)
    setSearch('')
  }

  if (!savedPair) {
    return <Navigate to="/onboarding" replace />
  }

  if (pairsReady && !pairsError && pairs.length === 0) {
    return <StartHome pro={pro} pair={savedPair} level={level} showTiles={showTiles} hideStarter={hideStarter} onToggleStarter={() => remember({ starterOpen: !starterOpen })} />
  }

  const onPhone = (item) => (savedIds.has(item.id) ? ` · ${t('offline.onPhone')}` : '')

  return (
    <main className="screen conversation-home">
      <div className="screen-copy screen-head">
        <div>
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
        {pairTotal > COMPACT_AFTER ? <SearchButton open={searchOpen} onToggle={toggleSearch} /> : null}
      </div>
      {searchOpen ? (
        <SearchField
          value={search}
          onChange={setSearch}
          count={pairTotal}
          matches={matches}
          loading={list.loading}
          autoFocus
        />
      ) : null}

      {searchOpen ? null : (
        <>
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
          {selected && !selected.conversationCount && pairs.some((pair) => pair.conversationCount > 0) ? (
            <button className="starter-toggle" type="button" onClick={removeEmptyPair}>
              {t('conversations.removePair')}
            </button>
          ) : null}
          {hideStarter ? (
            <button className="starter-toggle" type="button" onClick={() => remember({ starterOpen: !starterOpen })}>
              {showTiles ? t('conversations.hideStarter') : t('conversations.showStarter')}
            </button>
          ) : null}

          <NewShelf items={shelf} count={shelf.length} linkFor={(item) => `/conversations/${item.id}`} />

          {pairTotal > 0 ? (
            <LevelFilter level={level} showAll={showAll} onChange={(next) => remember({ showAllLevels: next })} />
          ) : null}
          {levelTotal > 0 ? (
            <ListTabs
              value={group}
              onChange={setGroup}
              tabs={[
                {
                  value: 'practicing',
                  label: t(showShelf ? 'conversations.moreToPractice' : 'conversations.toPractice'),
                  count: showShelf ? moreToPracticeCount : practicingCount,
                },
                { value: 'learned', label: t('conversations.fullyLearned'), count: learnedCount },
              ]}
            />
          ) : null}
        </>
      )}

      {error ? <p className="error">{translateError(error)}</p> : null}
      {loading ? <p className="empty">{t('loading')}</p> : null}
      {!loading && !error && list.items.length === 0 ? (
        <p className="empty">
          {searching ? (
            t('conversations.searchEmpty', { query: query.trim() })
          ) : pairTotal > 0 && levelTotal === 0 ? (
            t('conversations.levelEmpty', { level })
          ) : pairTotal === 0 ? (
            <>
              {t('conversations.empty')} <Link to="/scenes">{t('conversations.startNew')}</Link>
            </>
          ) : group === 'learned' ? (
            t('conversations.learnedEmpty')
          ) : (
            t('conversations.practicingEmpty')
          )}
        </p>
      ) : null}

      <div className={compact || searchOpen ? 'convo-rows' : 'conversation-list'}>
        {visible.map((item) =>
          compact || searchOpen ? (
            <ConversationRow key={item.id} item={item} to={`/conversations/${item.id}`} extra={onPhone(item)} showLearned={searching} />
          ) : (
            <ConversationCard
              key={item.id}
              item={item}
              to={`/conversations/${item.id}`}
              grade
              extra={onPhone(item)}
              action={{ icon: 'chat', label: t('conversations.practice') }}
            />
          ),
        )}
      </div>
      <LoadMore hasMore={Boolean(list.nextCursor)} loading={list.loadingMore} onMore={list.loadMore} />
    </main>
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
        <div className="scene-list start-scenes">
          {FIRST_SCENES.map((id) => {
            const item = SCENES.find((scene) => scene.id === id)
            return (
              <Link key={id} className="scene-card" to={`/scenes?scene=${id}`} state={{ back: '/conversations' }}>
                <img src={item.image} alt="" />
                <span>
                  <h2>{t(`scenes.${id}Title`)}</h2>
                </span>
              </Link>
            )
          })}
          <Link className="scene-card is-own" to="/scenes?scene=custom" state={{ back: '/conversations' }}>
            <ActionIcon name="plus" />
            <h2>{t('scenes.describeOwn')}</h2>
          </Link>
        </div>
        <Link className="start-all-places" to="/scenes">
          {t('conversations.allPlaces')}
        </Link>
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
      <StartPro skip="cafe" />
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


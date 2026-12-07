import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import AudioTrack from '../AudioTrack'
import BusyMark from '../BusyMark'
import { api } from '../api'
import { useAuth } from '../auth'
import ChoiceMenu from '../ChoiceMenu'
import LevelFilter from '../LevelFilter'
import { translateError } from '../i18n/errors'
import { fluencyLevel, pairKeyOf, pickLanguagePair, playlistsAreOpen, readLanguagePair, saveLanguagePair, showsAllLevels, withSavedPair } from '../languagePair'
import { languageName } from '../languages'
import { clampListenPause, clampListenRate, clampListenSleep, formatSleepLeft, listenPrefsFromUser, listenPrefsToApi } from '../listenPrefs'
import ListenOptions, { ListenOptionsToggle, listenPrefsSummary } from './ListenOptions'
import { createListenSession } from '../listenSession'
import { canListenSpeak } from '../listenSpeech'
import { ConversationCard, ConversationRow, ListTabs, LoadMore, SearchButton, SearchField } from '../ConversationList'
import { COMPACT_AFTER, fetchConversationPage, fetchConversations, PLAY_ALL_MAX, useConversationPages, useDebounced } from '../conversationPages'
import { SAMPLE_LANGUAGES, samplePairOk } from '../studio'
import { isProLicensed } from '../pro'
import { MoreScenes, StartPro } from '../ProStrip'
import PinyinText from '../PinyinText'
import { pairShowsPinyin, pinyinOf } from '../pinyinReading'

export default function ListenPage() {
  const { id, slug, playlistId } = useParams()
  const [searchParams] = useSearchParams()
  const group = searchParams.get('ids')
  if (slug) {
    return <ListenPlayer sampleSlug={slug} />
  }
  if (playlistId) {
    return <ListenPlayer playlistId={playlistId} />
  }
  if (id) {
    return <ListenPlayer id={id} />
  }
  if (group) {
    return <ListenPlayer group={group} />
  }
  return <ListenList />
}

function ListenList() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const pro = isProLicensed(user)
  const [pairs, setPairs] = useState([])
  const [pairsReady, setPairsReady] = useState(false)
  const [pairKey, setPairKey] = useState('')
  const [playlists, setPlaylists] = useState(null)
  const [pairsError, setPairsError] = useState('')
  const [prefs, setPrefs] = useState(() => readLanguagePair(user?.id))
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [starting, setStarting] = useState(false)
  const [playError, setPlayError] = useState('')
  const query = useDebounced(searchOpen ? search : '')
  const tab = location.state?.group === 'learned' ? 'learned' : 'practicing'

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

  const selectedPair = pairs.find((item) => pairKeyOf(item) === pairKey)

  useEffect(() => {
    setPlaylists(null)
    if (!selectedPair) {
      return undefined
    }
    let cancelled = false
    const pairParams = `nativeLanguage=${encodeURIComponent(selectedPair.nativeLanguage)}&targetLanguage=${encodeURIComponent(selectedPair.targetLanguage)}`
    api(`/api/language-studio/playlists?${pairParams}`)
      .then((rows) => {
        if (!cancelled) {
          setPlaylists(rows || [])
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPlaylists([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [selectedPair])

  const savedPair = prefs || readLanguagePair(user?.id)
  const activePair = selectedPair || savedPair
  const level = fluencyLevel(savedPair, activePair?.nativeLanguage, activePair?.targetLanguage, selectedPair?.level)
  const showAll = showsAllLevels(savedPair)
  const pageLevel = showAll ? '' : level || ''
  const searching = Boolean(query.trim())
  const list = useConversationPages({
    nativeLanguage: selectedPair?.nativeLanguage,
    targetLanguage: selectedPair?.targetLanguage,
    status: searchOpen ? 'all' : tab,
    level: searchOpen ? '' : pageLevel,
    q: query,
    enabled: Boolean(selectedPair),
  })
  const tabCount = tab === 'learned' ? list.learned : list.practicing
  const levelTotal = list.practicing + list.learned
  const matches = list.practicing + list.learned
  const compact = searchOpen || list.pairTotal > COMPACT_AFTER
  const loading = !pairsReady || (Boolean(selectedPair) && list.loading && list.items.length === 0)
  const error = pairsError || list.error || playError
  const back = { back: '/listen', backState: { group: tab } }

  function choosePair(next) {
    setPairKey(next)
    const pair = pairs.find((item) => pairKeyOf(item) === next)
    if (pair) {
      setPrefs(saveLanguagePair(user?.id, pair.nativeLanguage, pair.targetLanguage))
    }
  }

  function chooseTab(next) {
    navigate('.', { replace: true, state: { ...location.state, group: next } })
  }

  function setShowAll(next) {
    if (!activePair) {
      return
    }
    setPrefs(saveLanguagePair(user?.id, activePair.nativeLanguage, activePair.targetLanguage, { showAllLevels: next }))
  }

  function toggleSearch() {
    setSearchOpen((open) => !open)
    setSearch('')
  }

  async function playAll() {
    if (!selectedPair || starting || tabCount < 2) {
      return
    }
    setStarting(true)
    setPlayError('')
    try {
      const rows = tabCount <= list.items.length
        ? list.items
        : (await fetchConversationPage({
            nativeLanguage: selectedPair.nativeLanguage,
            targetLanguage: selectedPair.targetLanguage,
            status: tab,
            level: pageLevel,
            q: query,
            limit: PLAY_ALL_MAX,
          })).items
      const ids = rows.slice(0, PLAY_ALL_MAX).map((item) => encodeURIComponent(item.id))
      navigate(`/listen?ids=${ids.join(',')}`, { state: back })
    } catch (err) {
      setPlayError(err.message)
    } finally {
      setStarting(false)
    }
  }

  if (pairsReady && !pairsError && pairs.length === 0) {
    const saved = readLanguagePair(user?.id)
    const sample = samplePairOk(saved?.nativeLanguage, saved?.targetLanguage)
      ? saved
      : { nativeLanguage: 'en-US', targetLanguage: sampleTargetFor(i18n.language) }
    const sampleQuery = `native=${encodeURIComponent(sample.nativeLanguage)}&target=${encodeURIComponent(sample.targetLanguage)}`
    return (
      <main className="screen start-home">
        <div className="screen-copy">
          <h1 className="start-title">{t('listen.emptyTitle')}</h1>
          <p>{t('listen.lede')}</p>
        </div>
        <section className="start-sample">
          <img src="/scenes/scene-cafe.jpg" alt="" />
          <div>
            <p className="start-kicker">{t('listen.sampleKicker')}</p>
            <h2>{t('scenes.cafeTitle')}</h2>
            <p>{t('listen.sampleBody')}</p>
          </div>
          <Link className="btn email" to={`/listen/sample/cafe?${sampleQuery}`}>
            <ActionIcon name="headphones" />
            {t('listen.startSample')}
          </Link>
        </section>
        <MoreScenes to="/listen/samples" />
        {pro ? null : <StartPro skip="cafe" />}
      </main>
    )
  }

  return (
    <main className="screen">
      <div className="screen-copy screen-head">
        <div>
          <h1 className="start-title">{t('listen.title')}</h1>
          <p>{t('listen.lede')}</p>
        </div>
        {list.pairTotal > COMPACT_AFTER ? <SearchButton open={searchOpen} onToggle={toggleSearch} /> : null}
      </div>
      {searchOpen ? (
        <SearchField
          value={search}
          onChange={setSearch}
          count={list.pairTotal}
          matches={matches}
          loading={list.loading}
          autoFocus
        />
      ) : null}
      {searchOpen ? null : (
        <>
          {pairs.length > 1 ? (
            <ChoiceMenu
              id="listen-pair"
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
          {selectedPair && list.pairTotal > 0 ? (
            <PlaylistShelf
              playlists={playlists}
              pair={selectedPair}
              back={back}
              open={playlistsAreOpen(savedPair, selectedPair.nativeLanguage, selectedPair.targetLanguage)}
              onToggle={(next) => setPrefs(saveLanguagePair(user?.id, selectedPair.nativeLanguage, selectedPair.targetLanguage, { playlistsOpen: next }))}
            />
          ) : null}
          {list.pairTotal > 0 ? <LevelFilter level={level} showAll={showAll} onChange={setShowAll} /> : null}
          {levelTotal > 0 || list.loading ? (
            <ListTabs
              value={tab}
              onChange={chooseTab}
              tabs={[
                { value: 'practicing', label: t('conversations.toPractice'), count: list.practicing },
                { value: 'learned', label: t('conversations.fullyLearned'), count: list.learned },
              ]}
            />
          ) : null}
        </>
      )}
      {error ? <p className="error">{translateError(error)}</p> : null}
      {loading ? <p className="empty">{t('loading')}</p> : null}
      {!loading && !error && list.items.length === 0 ? (
        <p className="empty">
          {searching
            ? t('conversations.searchEmpty', { query: query.trim() })
            : list.pairTotal > 0 && levelTotal === 0
              ? t('conversations.levelEmpty', { level })
              : list.pairTotal > 0
                ? t(tab === 'learned' ? 'listen.learnedEmpty' : 'listen.practicingEmpty')
                : (
                  <>
                    {t('listen.empty')} <Link to="/scenes">{t('listen.chooseScene')}</Link>
                  </>
                )}
        </p>
      ) : null}
      {!searchOpen && !loading && tabCount > 1 ? (
        <button className="btn email listen-play-all" type="button" disabled={starting} onClick={playAll}>
          <ActionIcon name="headphones" />
          {tabCount > PLAY_ALL_MAX ? t('listen.playNewest', { max: PLAY_ALL_MAX }) : t('listen.playAll', { count: tabCount })}
        </button>
      ) : null}
      <div className={compact || searchOpen ? 'convo-rows' : 'conversation-list'}>
        {list.items.map((item) =>
          compact || searchOpen ? (
            <ConversationRow key={item.id} item={item} to={`/listen/${item.id}`} state={back} listen showLearned={searching} />
          ) : (
            <ConversationCard key={item.id} item={item} to={`/listen/${item.id}`} state={back} action={{ icon: 'headphones', label: t('listen.action') }} />
          ),
        )}
      </div>
      <LoadMore hasMore={Boolean(list.nextCursor)} loading={list.loadingMore} onMore={list.loadMore} />
    </main>
  )
}

const SHELF_TONES = ['is-blue', 'is-mint', 'is-violet', 'is-amber']

function PlaylistShelf({ playlists, pair, back, open, onToggle }) {
  const { t } = useTranslation()
  const pairParams = `native=${encodeURIComponent(pair.nativeLanguage)}&target=${encodeURIComponent(pair.targetLanguage)}`
  if (playlists?.length === 0) {
    return (
      <section className="shelf playlist-shelf">
        <Link className="playlist-bar is-empty" to={`/listen/playlists/new?${pairParams}`} state={back}>
          <span className="playlist-bar-plus" aria-hidden="true">
            <ActionIcon name="plus" />
          </span>
          <span className="playlist-bar-copy">
            <strong>{t('listen.makePlaylist')}</strong>
            <span>{t('listen.playlistsHint')}</span>
          </span>
        </Link>
      </section>
    )
  }
  const list = playlists || []
  return (
    <section className="shelf playlist-shelf">
      <button
        className="playlist-bar"
        type="button"
        aria-expanded={open}
        aria-controls="playlist-shelf-track"
        disabled={!playlists}
        onClick={() => onToggle(!open)}
      >
        <span className="playlist-bar-swatches" aria-hidden="true">
          {list.slice(0, 3).map((playlist, index) => (
            <span key={playlist.id} className={`playlist-tile-art ${SHELF_TONES[index % SHELF_TONES.length]}`}>
              <ActionIcon name="headphones" />
            </span>
          ))}
        </span>
        <span className="playlist-bar-copy">
          <strong>{t('listen.yourPlaylists')}</strong>
          <span>{playlists ? t('listen.playlistCount', { count: list.length }) : t('loading')}</span>
        </span>
        <span className="playlist-bar-toggle">
          {open ? t('listen.hide') : t('listen.show')}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && playlists ? (
        <>
          <div className="shelf-track" id="playlist-shelf-track">
            {list.map((playlist, index) => (
          <Link key={playlist.id} className="playlist-tile" to={`/listen/playlist/${playlist.id}`} state={back}>
            <span className={`playlist-tile-art ${SHELF_TONES[index % SHELF_TONES.length]}`} aria-hidden="true">
              <ActionIcon name="headphones" />
            </span>
            <strong>{playlist.name}</strong>
            <span>
              {playlist.includeAll ? t('listen.playlistEvery') : t('listen.selected', { count: playlist.conversationCount })}
            </span>
          </Link>
        ))}
            <Link className="playlist-tile is-new" to={`/listen/playlists/new?${pairParams}`} state={back}>
              <span className="playlist-tile-art" aria-hidden="true">
                <ActionIcon name="plus" />
              </span>
              <strong>{t('listen.newPlaylist')}</strong>
            </Link>
          </div>
          <Link className="shelf-more" to={`/listen/playlists?${pairParams}`}>
            {t('listen.seeAll')}
          </Link>
        </>
      ) : null}
    </section>
  )
}

function sampleTargetFor(language) {
  const code = String(language || 'en').slice(0, 2).toLowerCase()
  if (code === 'en') {
    return 'es-ES'
  }
  return SAMPLE_LANGUAGES.find((item) => item.toLowerCase().startsWith(code)) || 'es-ES'
}

function ListenPlayer({ id, sampleSlug, group, playlistId }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { t } = useTranslation()
  const { user, patchMe } = useAuth()
  const [conversations, setConversations] = useState([])
  const [playlistName, setPlaylistName] = useState('')
  const [error, setError] = useState('')
  const [playback, setPlayback] = useState(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [grades, setGrades] = useState({})
  const [gradingId, setGradingId] = useState('')
  const [prefs, setPrefs] = useState(() => listenPrefsFromUser(user))
  const prefsRef = useRef(prefs)
  const sessionRef = useRef(null)
  prefsRef.current = prefs

  useEffect(() => {
    let cancelled = false
    const nativeLanguage = searchParams.get('native') || 'en-US'
    const targetLanguage = searchParams.get('target') || 'es-ES'
    const ids = group ? groupIds(group) : null
    if (!sampleSlug && !id && !ids && !playlistId) {
      setError('Choose conversations to listen to')
      setConversations([])
      return () => {
        cancelled = true
      }
    }
    const request = sampleSlug
      ? api(
          `/api/zipconvo/samples/${encodeURIComponent(sampleSlug)}?nativeLanguage=${encodeURIComponent(nativeLanguage)}&targetLanguage=${encodeURIComponent(targetLanguage)}`,
        ).then((found) => [{ ...found, id: found.slug }])
      : playlistId
        ? api(`/api/language-studio/playlists/${encodeURIComponent(playlistId)}/listen`).then((found) => {
            if (!cancelled) {
              setPlaylistName(found?.name || '')
            }
            return found?.conversations || []
          })
      : ids
        ? fetchConversations(ids)
        : api(`/api/language-studio/conversations/${id}`).then((found) => [found])
    request
      .then((found) => {
        if (!cancelled) {
          setConversations(found || [])
          if (!found?.length) {
            setError(t('listen.playlistNothing'))
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message)
        }
      })
    return () => {
      cancelled = true
      sessionRef.current?.stop()
      sessionRef.current = null
    }
  }, [id, sampleSlug, group, playlistId, searchParams])

  useEffect(() => {
    const next = listenPrefsFromUser(user)
    prefsRef.current = next
    setPrefs(next)
  }, [user])

  function changePrefs(partial) {
    const current = prefsRef.current
    const next = {
      pauseSeconds: clampListenPause(partial.pauseSeconds ?? current.pauseSeconds),
      side: (partial.side ?? current.side) === 'back' ? 'back' : 'front',
      loop: partial.loop ?? current.loop,
      sleepMinutes: clampListenSleep(partial.sleepMinutes ?? current.sleepMinutes),
      rate: clampListenRate(partial.rate ?? current.rate),
      questionTwice: partial.questionTwice ?? current.questionTwice,
      answerTwice: partial.answerTwice ?? current.answerTwice,
    }
    prefsRef.current = next
    setPrefs(next)
    const session = sessionRef.current
    session?.setWaitMs(next.pauseSeconds * 1000)
    session?.setLoop(next.loop)
    session?.setRate(next.rate)
    session?.setQuestionTwice(next.questionTwice)
    session?.setAnswerTwice(next.answerTwice)
    patchMe(listenPrefsToApi(next)).catch((err) => setError(err.message))
  }

  const phase = playback?.phase || ''
  const active = Boolean(playback) && phase !== 'done' && phase !== 'slept' && phase !== 'error'
  const finished = phase === 'done' || phase === 'slept'
  const paused = phase === 'paused' || phase === 'blocked'
  const speaking = Boolean(playback) && !playback.voiceUnsupported && (phase === 'announce' || phase === 'question' || phase === 'answer')
  const waiting = phase === 'preparing' || Boolean(playback?.waiting)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!playback?.sleepDeadline || finished) {
      return undefined
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [playback?.sleepDeadline, finished])

  const sleepLeft = playback?.sleepDeadline > now ? playback.sleepDeadline - now : 0
  const conversation = conversations.find((item) => item.id === playback?.card?.deckId) || conversations[0] || null
  const nativeName = languageName(conversation?.nativeLanguage || 'en-US')
  const targetName = languageName(conversation?.targetLanguage || 'es-ES')
  const firstIsLine = prefs.side === 'back'
  const firstName = firstIsLine ? targetName : nativeName
  const secondName = firstIsLine ? nativeName : targetName
  const phaseLabel = !active
    ? ''
    : paused
      ? t('listen.paused')
      : phase === 'gap'
        ? t('listen.gap')
        : phase === 'announce'
          ? t('listen.heading')
          : phase === 'answer'
            ? secondName
            : firstName

  function play() {
    if (conversations.length === 0 || active) {
      return
    }
    if (!canListenSpeak()) {
      setError(t('listen.cannotSpeak'))
      return
    }
    const cards = conversations.flatMap(conversationCards)
    if (cards.length === 0) {
      return
    }
    sessionRef.current?.stop()
    const chosen = prefsRef.current
    const session = createListenSession({
      cards,
      options: {
        waitMs: chosen.pauseSeconds * 1000,
        side: chosen.side,
        loop: chosen.loop,
        announce: new Set(cards.map((card) => card.deckId)).size > 1,
        sleepMs: chosen.sleepMinutes * 60 * 1000,
        rate: chosen.rate,
        questionTwice: chosen.questionTwice,
        answerTwice: chosen.answerTwice,
      },
      onChange: setPlayback,
    })
    sessionRef.current = session
    setOptionsOpen(false)
    setError('')
    session.start()
  }

  async function grade(id, status) {
    if (gradingId) {
      return
    }
    setGradingId(id)
    setError('')
    try {
      await api(`/api/language-studio/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setGrades((current) => ({ ...current, [id]: status }))
    } catch (err) {
      setError(err.message)
    } finally {
      setGradingId('')
    }
  }

  function stop() {
    sessionRef.current?.stop()
    sessionRef.current = null
    setPlayback(null)
  }

  const line = playback?.line || ''
  const showPrompt = phase === 'answer' && playback?.prompt && playback.prompt !== line
  const pinyinOn = pairShowsPinyin(user?.id, conversation?.nativeLanguage, conversation?.targetLanguage)
  const lineReading = pinyinOf(line, playback?.lineLang, pinyinOn)
  const promptReading = pinyinOf(playback?.prompt, playback?.promptLang, pinyinOn)

  return (
    <main className="screen listen-player">
      <div className="player-top">
        <button className="back" type="button" onClick={() => { stop(); navigate(location.state?.back || '/listen', { state: location.state?.backState }) }}>
          {t('back')}
        </button>
        {playlistId && playlistName ? (
          <Link
            className="edit-pill"
            replace
            to={`/listen/playlists/${playlistId}`}
            state={{
              returnToPlayer: true,
              playerBack: location.state?.back || '/listen',
              playerBackState: location.state?.backState,
              afterDelete: location.state?.back || '/listen',
              afterDeleteState: location.state?.backState,
            }}
            onClick={stop}
          >
            <ActionIcon name="pencil" />
            {t('listen.editPlaylist')}
          </Link>
        ) : null}
      </div>
      {conversations.length === 0 && !error ? <p className="empty">{t('loading')}</p> : null}
      {error ? <p className="error">{translateError(error)}</p> : null}
      {phase === 'error' && playback?.error ? <p className="error">{translateError(playback.error)}</p> : null}
      {conversation ? (
        <>
          <div className="screen-copy">
            <h1>
              {playlistName && !playback?.card
                ? playlistName
                : conversations.length > 1 && !playback?.card
                  ? t('listen.selected', { count: conversations.length })
                  : conversation.title}
            </h1>
            <p>
              {playback?.total
                ? t('listen.progress', { current: Math.min(playback.total, playback.index + 1), total: playback.total })
                : t('listen.plays', { first: firstName, second: secondName })}
              {prefs.loop && active ? ` · ${t('settings.repeat')}` : ''}
              {sleepLeft > 0 ? ` · ${t('listen.sleepLeft', { time: formatSleepLeft(sleepLeft) })}` : ''}
            </p>
          </div>
          {finished ? (
            <section className="listen-stage">
              <h2>{t(phase === 'slept' ? 'listen.sleptTitle' : 'listen.doneTitle')}</h2>
              <p className="listen-prompt">{t('listen.end')}</p>
              <button className="listen-restart" type="button" onClick={play}>
                <ActionIcon name="headphones" />
                {t('listen.again')}
              </button>
              {sampleSlug ? null : (
                <div className="listen-grades">
                  {conversations.map((item) => (
                    <div key={item.id}>
                      {conversations.length > 1 ? <h3>{item.title}</h3> : <p>{t('practice.how')}</p>}
                      {grades[item.id] ? (
                        <p className="listen-prompt">
                          {grades[item.id] === 'LEARNED' ? t('grades.learned') : t('grades.practicing')}
                        </p>
                      ) : (
                        <div className="rate-list">
                          {[
                            { status: 'LEARNING', label: t('grades.practicing'), hint: t('grades.practicingHint') },
                            { status: 'LEARNED', label: t('grades.learned'), hint: t('grades.learnedHint') },
                          ].map((option) => (
                            <button
                              key={option.status}
                              className={`rate-choice grade-${option.status.toLowerCase()}`}
                              type="button"
                              disabled={Boolean(gradingId)}
                              onClick={() => grade(item.id, option.status)}
                            >
                              <span>{option.label}</span>
                              <small>{option.hint}</small>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : active ? (
            <section className="listen-stage" aria-live="polite">
              {waiting ? <BusyMark label={t('loading')} /> : (
                <>
                  <p className="listen-phase">{phaseLabel}</p>
                  <AudioTrack text={line || conversation.title} progress={playback?.progress || 0} active={speaking} />
                </>
              )}
              {showPrompt ? (
                <p className="listen-prompt">
                  <PinyinText text={playback.prompt} reading={promptReading} />
                </p>
              ) : null}
              {line ? (
                <h2>
                  <PinyinText text={line} reading={lineReading} />
                </h2>
              ) : null}
              {phase === 'blocked' ? <p className="listen-prompt">{t('listen.blocked')}</p> : null}
              {playback?.voiceUnsupported ? <p className="speak-voice-note">{t('practice.voiceUnsupported')}</p> : null}
            </section>
          ) : null}
          {active ? (
            <div className="listen-controls">
              <div className="listen-transport">
                <button type="button" onClick={() => sessionRef.current?.previous()}>
                  <TransportIcon name="previous" />
                  <span>{t('listen.previous')}</span>
                </button>
                <button type="button" onClick={() => sessionRef.current?.replay()}>
                  <TransportIcon name="replay" />
                  <span>{t('listen.replay')}</span>
                </button>
                <button
                  className="is-primary"
                  type="button"
                  onClick={() => (paused ? sessionRef.current?.resume() : sessionRef.current?.pause())}
                >
                  <TransportIcon name={paused ? 'play' : 'pause'} />
                  <span>{paused ? t('listen.resume') : t('listen.pause')}</span>
                </button>
                <button type="button" onClick={() => sessionRef.current?.next()}>
                  <TransportIcon name="next" />
                  <span>{t('listen.next')}</span>
                </button>
              </div>
              <ListenOptionsToggle
                open={optionsOpen}
                onToggle={() => setOptionsOpen((open) => !open)}
                summary={listenPrefsSummary(prefs, t, nativeName, targetName)}
              />
              {optionsOpen ? (
                <ListenOptions prefs={prefs} onChange={changePrefs} nativeName={nativeName} targetName={targetName} />
              ) : null}
              <button className="listen-restart" type="button" onClick={() => sessionRef.current?.restart()}>
                <TransportIcon name="restart" />
                <span>{t('listen.restart')}</span>
              </button>
            </div>
          ) : finished ? null : (
            <>
              <div className="listen-play-bar">
                <button className="btn email" type="button" onClick={play}>
                  <ActionIcon name="headphones" />
                  {t('listen.play')}
                </button>
              </div>
              <ListenOptionsToggle
                open={optionsOpen}
                onToggle={() => setOptionsOpen((open) => !open)}
                summary={listenPrefsSummary(prefs, t, nativeName, targetName)}
              />
              {optionsOpen ? (
                <ListenOptions prefs={prefs} onChange={changePrefs} nativeName={nativeName} targetName={targetName} />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </main>
  )
}

function TransportIcon({ name }) {
  return (
    <svg className="listen-control-icon" viewBox="0 0 24 24" aria-hidden="true">
      {name === 'previous' ? <path d="M6 6v12M18 6l-8 6 8 6z" /> : null}
      {name === 'next' ? <path d="M6 6l8 6-8 6zM18 6v12" /> : null}
      {name === 'replay' ? (
        <>
          <path d="M8 8H4V4" />
          <path d="M4.5 8a8 8 0 1 1-1 4" />
        </>
      ) : null}
      {name === 'pause' ? (
        <>
          <rect x="7" y="5" width="3.5" height="14" rx="1" />
          <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
        </>
      ) : null}
      {name === 'play' ? <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" /> : null}
      {name === 'restart' ? (
        <>
          <path d="M4 12a8 8 0 1 0 2.3-5.6" />
          <path d="M4 4v5h5" />
        </>
      ) : null}
    </svg>
  )
}

function groupIds(group) {
  const ids = []
  for (const part of String(group || '').split(',')) {
    const item = part.trim()
    if (/^[0-9a-fA-F-]{36}$/.test(item) && !ids.includes(item)) {
      ids.push(item)
    }
  }
  return ids.length ? ids : null
}

function conversationCards(conversation) {
  return (conversation.turns || [])
    .map((turn, index) => ({
      id: `${conversation.id}-${index}`,
      deckId: conversation.id,
      deckName: conversation.title || '',
      front: String(turn.nativeText || '').trim(),
      back: String(turn.targetText || '').trim(),
      frontLanguage: conversation.nativeLanguage || 'en-US',
      backLanguage: conversation.targetLanguage || 'en-US',
    }))
    .filter((card) => card.front || card.back)
}

import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import AudioTrack from '../AudioTrack'
import BusyMark from '../BusyMark'
import { useAuth } from '../auth'
import { rememberIrishClips } from '../hostedSpeech'
import PinyinText from '../PinyinText'
import { pairShowsPinyin, pinyinOf } from '../pinyinReading'
import { languageName } from '../languages'
import { clampListenPause, clampListenRate, clampListenSleep, defaultListenPrefs, formatSleepLeft } from '../listenPrefs'
import { createListenSession } from '../listenSession'
import { canListenSpeak } from '../listenSpeech'
import { getOfflinePack } from '../offlinePacks'
import ListenOptions, { ListenOptionsToggle, listenPrefsSummary } from './ListenOptions'

export default function OfflineListenPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { t } = useTranslation()
  const { user } = useAuth()
  const [conversations, setConversations] = useState(null)
  const [playback, setPlayback] = useState(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [prefs, setPrefs] = useState(defaultListenPrefs)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const prefsRef = useRef(prefs)
  const sessionRef = useRef(null)
  prefsRef.current = prefs
  const ids = (searchParams.get('ids') || '').split(',').map((id) => id.trim()).filter(Boolean)

  useEffect(() => {
    let cancelled = false
    Promise.all(ids.map((id) => getOfflinePack(id)))
      .then((packs) => {
        if (cancelled) {
          return
        }
        const found = packs.filter(Boolean)
        const clips = {}
        for (const pack of found) {
          Object.assign(clips, pack.clips || {})
        }
        rememberIrishClips(clips)
        setConversations(found)
      })
      .catch(() => {
        if (!cancelled) {
          setConversations([])
        }
      })
    return () => {
      cancelled = true
      sessionRef.current?.stop()
      sessionRef.current = null
    }
  }, [searchParams])

  useEffect(() => {
    if (!playback?.sleepDeadline) {
      return undefined
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [playback?.sleepDeadline])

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
  }

  function play() {
    if (!conversations?.length) {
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

  function stop() {
    sessionRef.current?.stop()
    sessionRef.current = null
    setPlayback(null)
  }

  const phase = playback?.phase || ''
  const active = Boolean(playback) && phase !== 'done' && phase !== 'slept' && phase !== 'error'
  const finished = phase === 'done' || phase === 'slept'
  const paused = phase === 'paused' || phase === 'blocked'
  const speaking = Boolean(playback) && !playback.voiceUnsupported && (phase === 'announce' || phase === 'question' || phase === 'answer')
  const waiting = phase === 'preparing' || Boolean(playback?.waiting)
  const conversation = conversations?.find((item) => item.id === playback?.card?.deckId) || conversations?.[0] || null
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
  const sleepLeft = playback?.sleepDeadline > now ? playback.sleepDeadline - now : 0
  const line = playback?.line || ''
  const showPrompt = phase === 'answer' && playback?.prompt && playback.prompt !== line
  const pinyinOn = pairShowsPinyin(user?.id, conversation?.nativeLanguage, conversation?.targetLanguage)
  const lineReading = pinyinOf(line, playback?.lineLang, pinyinOn)
  const promptReading = pinyinOf(playback?.prompt, playback?.promptLang, pinyinOn)

  return (
    <main className="screen listen-player">
      <button className="back" type="button" onClick={() => { stop(); navigate('/offline') }}>
        {t('offline.back')}
      </button>
      {conversations === null ? <p className="empty">{t('loading')}</p> : null}
      {conversations && conversations.length === 0 ? <p className="empty">{t('offline.missing')}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {phase === 'error' && playback?.error ? <p className="error">{playback.error}</p> : null}
      {conversation ? (
        <>
          <div className="screen-copy">
            <h1>
              {conversations.length > 1 && !playback?.card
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
                {t('listen.again')}
              </button>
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
                <button className="is-primary" type="button" onClick={() => (paused ? sessionRef.current?.resume() : sessionRef.current?.pause())}>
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
          <path d="M4 12a8 8 0 1 0 2.3-5.7" />
          <path d="M4 4v5h5" />
        </>
      ) : null}
    </svg>
  )
}

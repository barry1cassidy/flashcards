import { Capacitor } from '@capacitor/core'
import { fetchIrishClip, isIrish } from './hostedSpeech'
import { clampListenRate } from './listenPrefs'
import { bindListenPlayback, cancelServiceLine, playScriptOnService, replayListenScript, restartListenScript, setListenKeepAlive, skipListenScript, startListenPlayback, stopListenPlayback, updateListenPlayback } from './listenPlayback'
import { listenBed, speakCue, stopCue, waitCue } from './listenSpeech'

const SIDE_TWICE_GAP_MS = 2000
const CARD_GAP_MS = 2000

function sideText(card, side) {
  return side === 'back' ? card.back : card.front
}

function sideLang(card, side) {
  return side === 'back' ? card.backLanguage : card.frontLanguage
}

export function createListenSession({ cards, options: inputOptions, onChange }) {
  let index = 0
  let lastDeck = null
  let paused = false
  let stopped = false
  let running = false
  let abort = new AbortController()
  let generation = 0
  let resumeResolve = null
  let shownLine = ''
  let shownPrompt = ''
  let shownLang = ''
  let shownPromptLang = ''
  let shownPhase = 'question'
  let voiceUnsupported = false
  let sleepTimer = 0
  let sleepDeadline = 0
  let sleepArmed = false
  let nativeActive = false
  let rebuildNative = false
  let lineTimer = 0
  let spokenPhase = 'question'
  const options = {
    waitMs: Math.max(0, Number(inputOptions?.waitMs) || 0),
    side: inputOptions?.side === 'back' ? 'back' : 'front',
    loop: Boolean(inputOptions?.loop),
    announce: Boolean(inputOptions?.announce),
    rate: clampListenRate(inputOptions?.rate),
    questionTwice: Boolean(inputOptions?.questionTwice),
    answerTwice: Boolean(inputOptions?.answerTwice),
  }
  const sleepMs = Number(inputOptions?.sleepMs) > 0 ? Number(inputOptions.sleepMs) : 0
  const bed = listenBed()
  const deckIds = new Set(cards.map((card) => card.deckId))
  const multi = deckIds.size > 1 && options.announce
  const firstSide = options.side === 'back' ? 'back' : 'front'
  const secondSide = firstSide === 'front' ? 'back' : 'front'

  function cardAt() {
    if (index < 0 || index >= cards.length) {
      return null
    }
    return cards[index]
  }

  let playbackKey = ''
  let detachPlayback = () => {}
  let playbackClosed = false

  function playbackLabel() {
    const card = cardAt()
    return {
      title: (shownLine || card?.deckName || 'ZipCONVO').slice(0, 80),
      artist: (card?.deckName || 'ZipCONVO').slice(0, 80),
    }
  }

  function syncPlayback(phase) {
    if (playbackClosed) {
      return
    }
    if (phase === 'done' || phase === 'error') {
      playbackKey = phase
      stopListenPlayback()
      return
    }
    const resting = paused || phase === 'paused' || phase === 'blocked'
    const key = `${phase}|${shownLine}|${resting}`
    if (key === playbackKey) {
      return
    }
    playbackKey = key
    updateListenPlayback({ ...playbackLabel(), paused: resting, sleepAt: sleepDeadline })
  }

  function publish(extra) {
    if (Object.hasOwn(extra, 'line')) {
      shownLine = extra.line
    }
    if (Object.hasOwn(extra, 'prompt')) {
      shownPrompt = extra.prompt
    }
    if (Object.hasOwn(extra, 'lineLang')) {
      shownLang = extra.lineLang || ''
    }
    if (Object.hasOwn(extra, 'promptLang')) {
      shownPromptLang = extra.promptLang || ''
    }
    if (Object.hasOwn(extra, 'phase') && extra.phase) {
      shownPhase = extra.phase
    }
    if (Object.hasOwn(extra, 'voiceUnsupported')) {
      voiceUnsupported = Boolean(extra.voiceUnsupported)
    }
    onChange({
      index,
      total: cards.length,
      card: cardAt(),
      paused,
      multi,
      line: shownLine,
      prompt: shownPrompt,
      lineLang: shownLang,
      promptLang: shownPromptLang,
      phase: shownPhase,
      sleepDeadline,
      voiceUnsupported,
      waiting: false,
      ...extra,
    })
    if (extra.phase) {
      syncPlayback(extra.phase)
    }
  }

  function disarmSleep() {
    window.clearTimeout(sleepTimer)
    sleepTimer = 0
  }

  function endForSleep() {
    if (stopped) {
      return
    }
    stopped = true
    disarmSleep()
    sleepDeadline = 0
    playbackClosed = true
    detachPlayback()
    detachPlayback = () => {}
    stopListenPlayback()
    const wake = resumeResolve
    resumeResolve = null
    wake?.()
    interrupt()
    bed.stop()
    stopCue()
    publish({ phase: 'slept', line: '', prompt: '', progress: 0 })
  }

  function scheduleSleep(push) {
    disarmSleep()
    if (sleepDeadline > Date.now()) {
      sleepArmed = true
      sleepTimer = window.setTimeout(endForSleep, sleepDeadline - Date.now())
    } else {
      sleepDeadline = 0
      sleepArmed = false
    }
    if (push) {
      updateListenPlayback({ ...playbackLabel(), paused, sleepAt: sleepDeadline })
    }
  }

  function armSleep(push) {
    if (sleepMs > 0) {
      sleepDeadline = Date.now() + sleepMs
    } else {
      sleepDeadline = 0
    }
    scheduleSleep(push)
  }

  function extendSleep(extraMs) {
    if (stopped) {
      return
    }
    const extra = Math.max(0, Number(extraMs) || 0)
    if (extra <= 0) {
      return
    }
    const base = sleepDeadline > Date.now() ? sleepDeadline : Date.now()
    sleepDeadline = base + extra
    scheduleSleep(true)
    publish({})
  }

  function sleepDue() {
    return sleepDeadline > 0 && Date.now() >= sleepDeadline
  }

  const controls = {}

  function lineLangs(card, phase) {
    if (!card) {
      return { lineLang: '', promptLang: '' }
    }
    if (phase === 'answer') {
      return { lineLang: sideLang(card, secondSide), promptLang: sideLang(card, firstSide) }
    }
    if (phase === 'question' || phase === 'gap') {
      return { lineLang: sideLang(card, firstSide), promptLang: '' }
    }
    if (phase === 'announce') {
      return { lineLang: card.frontLanguage || '', promptLang: '' }
    }
    return { lineLang: '', promptLang: '' }
  }

  function showNativeLine(event) {
    const cardIndex = Number(event.cardIndex)
    if (Number.isFinite(cardIndex) && cardIndex >= 0 && cardIndex < cards.length) {
      index = cardIndex
      lastDeck = cards[cardIndex]?.deckId ?? lastDeck
    }
    const line = event.line || ''
    const phase = event.phase || 'question'
    const card = Number.isFinite(cardIndex) && cards[cardIndex] ? cards[cardIndex] : null
    const spoken = lineLangs(card, phase)
    const estimate = Math.max(700, ((line.length / 13) * 1000) / (options.rate || 1))
    const started = performance.now()
    window.clearInterval(lineTimer)
    publish({
      phase,
      line,
      prompt: event.prompt || '',
      lineLang: spoken.lineLang,
      promptLang: spoken.promptLang,
      progress: 0,
      voiceUnsupported: event.action === 'unsupported',
    })
    if (event.action === 'unsupported') {
      return
    }
    lineTimer = window.setInterval(() => {
      publish({ progress: Math.min(0.97, (performance.now() - started) / estimate) })
    }, 80)
  }

  bindListenPlayback((event) => {
    const action = event?.action
    if (playbackClosed || !action) {
      return
    }
    if (action === 'line' || action === 'unsupported') {
      showNativeLine(event)
      return
    }
    if (action === 'sleep') {
      endForSleep()
      return
    }
    const name = action === 'play' ? 'resume' : action
    controls[name]?.()
  }).then((detach) => {
    if (playbackClosed) {
      detach()
      return
    }
    detachPlayback = detach
  })

  function interrupt() {
    generation += 1
    const current = abort
    abort = new AbortController()
    current.abort()
    stopCue()
  }

  async function waitIfPaused() {
    if (!paused || stopped) {
      return
    }
    publish({ phase: 'paused', progress: 0 })
    await new Promise((resolve) => {
      resumeResolve = resolve
    })
    resumeResolve = null
  }

  async function playCard(immediate) {
    const signal = abort.signal
    const startedGeneration = generation
    const card = cards[index]
    let now = immediate
    const say = async (text, lang, phase, line, prompt, promptLang = '') => {
      const useNow = now
      now = false
      publish({
        phase,
        line,
        prompt,
        lineLang: lang,
        promptLang,
        progress: 0,
        voiceUnsupported: false,
        waiting: isIrish(lang),
      })
      if (!Capacitor.isNativePlatform()) {
        bed.audible(false)
        await setListenKeepAlive(false)
      }
      try {
        await speakCue(text, lang, {
          signal,
          immediate: useNow,
          rate: options.rate,
          onProgress: (progress) => publish({
            phase,
            line,
            prompt,
            lineLang: lang,
            promptLang,
            progress,
            waiting: isIrish(lang) && !(Number(progress) > 0),
          }),
        })
      } catch (error) {
        if (error?.message !== 'voice-unsupported') {
          throw error
        }
        publish({ phase, line, prompt, lineLang: lang, promptLang, progress: 1, voiceUnsupported: true })
      } finally {
        if (!Capacitor.isNativePlatform()) {
          bed.audible(true)
          await setListenKeepAlive(true)
        }
      }
    }
    const keepGoing = () => !stopped && !sleepDue()
    if (multi && card.deckId !== lastDeck) {
      if (card.deckName) {
        await say(card.deckName, card.frontLanguage, 'announce', card.deckName, '')
        if (!keepGoing()) {
          return false
        }
      }
      lastDeck = card.deckId
    }
    const question = sideText(card, firstSide)
    const answer = sideText(card, secondSide)
    const speakSide = async (side, phase, prompt) => {
      const text = sideText(card, side)
      if (!text) {
        return true
      }
      await say(text, sideLang(card, side), phase, text, prompt, prompt ? sideLang(card, firstSide) : '')
      if (!keepGoing()) {
        return false
      }
      const twice = side === 'front' ? options.questionTwice : options.answerTwice
      if (!twice) {
        return true
      }
      await waitCue(SIDE_TWICE_GAP_MS, signal)
      if (!keepGoing()) {
        return false
      }
      await say(text, sideLang(card, side), phase, text, prompt, prompt ? sideLang(card, firstSide) : '')
      return keepGoing()
    }
    if (question) {
      const spoke = await speakSide(firstSide, 'question', '')
      if (!spoke) {
        return false
      }
    }
    if (answer && answer !== question) {
      if (question) {
        publish({
          phase: 'gap',
          line: question,
          prompt: '',
          lineLang: sideLang(card, firstSide),
          promptLang: '',
          progress: 1,
        })
        await waitCue(options.waitMs, signal)
        if (!keepGoing()) {
          return false
        }
      }
      const spoke = await speakSide(secondSide, 'answer', question)
      if (!spoke) {
        return false
      }
    }
    await waitCue(CARD_GAP_MS, signal)
    if (!keepGoing()) {
      return false
    }
    return startedGeneration === generation
  }

  function scriptLine(text, lang, gapMs, cardIndex, phase, line, prompt) {
    return {
      text,
      lang: lang || 'en-US',
      rate: options.rate,
      gapMs,
      cardIndex,
      phase,
      line,
      prompt: prompt || '',
    }
  }

  function buildNativeScript(fromCard) {
    const lines = []
    let previousDeck = null
    for (let cardIndex = 0; cardIndex < cards.length; cardIndex += 1) {
      const card = cards[cardIndex]
      if (multi && card.deckId !== previousDeck && card.deckName) {
        lines.push(scriptLine(card.deckName, card.frontLanguage, 0, cardIndex, 'announce', card.deckName, ''))
      }
      previousDeck = card.deckId
      const question = sideText(card, firstSide)
      const answer = sideText(card, secondSide)
      const hasAnswer = Boolean(answer && answer !== question)
      const pushSide = (side, phase, prompt, followed) => {
        const text = sideText(card, side)
        if (!text) {
          return
        }
        const twice = side === 'front' ? options.questionTwice : options.answerTwice
        const after = followed ? options.waitMs : CARD_GAP_MS
        if (twice) {
          lines.push(scriptLine(text, sideLang(card, side), SIDE_TWICE_GAP_MS, cardIndex, phase, text, prompt))
        }
        lines.push(scriptLine(text, sideLang(card, side), after, cardIndex, phase, text, prompt))
      }
      if (question) {
        pushSide(firstSide, 'question', '', hasAnswer)
      }
      if (hasAnswer) {
        pushSide(secondSide, 'answer', question, false)
      }
    }
    const start = Math.max(0, lines.findIndex((line) => line.cardIndex >= fromCard))
    return { lines, start }
  }

  function bytesToBase64(bytes) {
    let binary = ''
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index])
    }
    return btoa(binary)
  }

  async function attachIrishAudio(lines, signal) {
    const clips = new Map()
    await Promise.all(lines.map(async (line) => {
      if (!isIrish(line.lang)) {
        return
      }
      if (!clips.has(line.text)) {
        clips.set(line.text, (async () => {
          let clip = await fetchIrishClip(line.text, signal)
          if (!clip && !signal?.aborted) {
            clip = await fetchIrishClip(line.text, signal)
          }
          if (!clip) {
            return ''
          }
          return bytesToBase64(new Uint8Array(await clip.arrayBuffer()))
        })())
      }
      const audio = await clips.get(line.text)
      if (audio) {
        line.audio = audio
        return
      }
      line.unsupported = true
    }))
  }

  function reviseNative() {
    if (!nativeActive) {
      return
    }
    rebuildNative = true
    window.clearInterval(lineTimer)
    cancelServiceLine()
  }

  async function runNative() {
    nativeActive = true
    try {
      while (!stopped) {
        if (sleepDue()) {
          endForSleep()
          return
        }
        if (paused) {
          await waitIfPaused()
        }
        if (stopped) {
          return
        }
        if (index >= cards.length) {
          if (options.loop && cards.length > 0) {
            index = 0
            lastDeck = null
            continue
          }
          disarmSleep()
          sleepDeadline = 0
          sleepArmed = false
          publish({ phase: 'done', line: '', prompt: '', progress: 0 })
          return
        }
        rebuildNative = false
        const script = buildNativeScript(index)
        const signal = abort.signal
        if (script.lines.some((line) => isIrish(line.lang))) {
          publish({ phase: 'preparing', progress: 0, waiting: true })
        }
        try {
          await attachIrishAudio(script.lines, signal)
        } catch (error) {
          if (error?.name === 'AbortError' || signal.aborted) {
            if (stopped) {
              return
            }
            if (rebuildNative) {
              continue
            }
            return
          }
          publish({ phase: 'error', error: error?.message || 'speech', progress: 0 })
          return
        }
        if (stopped) {
          return
        }
        if (paused) {
          await waitIfPaused()
        }
        if (stopped || rebuildNative) {
          continue
        }
        const result = await playScriptOnService(script.lines, script.start, options.loop)
        window.clearInterval(lineTimer)
        if (stopped) {
          return
        }
        if (rebuildNative) {
          continue
        }
        if (result?.error === 'aborted') {
          return
        }
        if (result?.error) {
          publish({ phase: 'error', error: result.error, progress: 0 })
          return
        }
        if (options.loop && cards.length > 0) {
          index = 0
          lastDeck = null
          continue
        }
        index = cards.length
        disarmSleep()
        sleepDeadline = 0
        sleepArmed = false
        publish({ phase: 'done', line: '', prompt: '', progress: 0 })
        return
      }
    } finally {
      nativeActive = false
      window.clearInterval(lineTimer)
    }
  }

  async function loop(immediate) {
    if (running || stopped) {
      return
    }
    running = true
    const hosted = cards.some((card) => isIrish(card.frontLanguage) || isIrish(card.backLanguage))
    if (hosted) {
      publish({ phase: 'preparing', progress: 0, waiting: true })
    }
    if (!sleepArmed) {
      armSleep(false)
    } else if (sleepDeadline > Date.now() && !sleepTimer) {
      scheduleSleep(false)
    }
    if (!Capacitor.isNativePlatform()) {
      bed.start()
    }
    await startListenPlayback({ ...playbackLabel(), sleepAt: sleepDeadline })
    if (!Capacitor.isNativePlatform()) {
      bed.kick()
    }
    if (Capacitor.getPlatform() === 'android') {
      try {
        await runNative()
      } finally {
        running = false
        if (!paused) {
          bed.stop()
        }
      }
      return
    }
    try {
      let first = immediate
      while (!stopped) {
        if (sleepDue()) {
          endForSleep()
          return
        }
        if (paused) {
          await waitIfPaused()
        }
        if (stopped) {
          return
        }
        if (index >= cards.length) {
          if (options.loop && cards.length > 0) {
            index = 0
            lastDeck = null
            continue
          }
          disarmSleep()
          sleepDeadline = 0
          sleepArmed = false
          publish({ phase: 'done', line: '', prompt: '', progress: 0 })
          return
        }
        try {
          const finished = await playCard(first)
          first = false
          if (sleepDue()) {
            endForSleep()
            return
          }
          if (finished && !stopped && !paused) {
            index += 1
          }
        } catch (error) {
          first = false
          if (error?.name === 'AbortError') {
            continue
          }
          if (error?.message === 'not-allowed') {
            paused = true
            publish({ phase: 'blocked', progress: 0 })
            return
          }
          if (sleepDue()) {
            endForSleep()
            return
          }
          publish({ phase: 'error', error: error?.message || 'speech', progress: 0 })
          return
        }
      }
    } finally {
      running = false
      if (!paused) {
        bed.stop()
      }
    }
  }

  const session = {
    start() {
      stopped = false
      paused = false
      if (index >= cards.length) {
        index = 0
        lastDeck = null
      }
      loop(true)
    },
    pause() {
      paused = true
      if (nativeActive) {
        window.clearInterval(lineTimer)
        if (shownPhase && shownPhase !== 'paused') {
          spokenPhase = shownPhase
        }
        publish({ phase: 'paused', progress: 0 })
        return
      }
      interrupt()
    },
    resume() {
      paused = false
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      if (nativeActive) {
        publish({ phase: spokenPhase || 'question' })
        return
      }
      if (!running) {
        loop(true)
      }
    },
    next() {
      paused = false
      if (nativeActive) {
        skipListenScript(1)
        return
      }
      index = Math.min(cards.length, index + 1)
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      interrupt()
      if (!running) {
        loop(true)
      }
    },
    previous() {
      paused = false
      if (nativeActive) {
        skipListenScript(-1)
        return
      }
      index = Math.max(0, index - 1)
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      interrupt()
      if (!running) {
        loop(true)
      }
    },
    replay() {
      paused = false
      if (nativeActive) {
        replayListenScript()
        return
      }
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      interrupt()
      if (!running) {
        loop(true)
      }
    },
    restart() {
      index = 0
      lastDeck = null
      paused = false
      stopped = false
      sleepArmed = false
      if (nativeActive) {
        armSleep(true)
        restartListenScript()
        return
      }
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      interrupt()
      if (!running) {
        loop(true)
      } else {
        armSleep(true)
      }
    },
    setWaitMs(ms) {
      options.waitMs = Math.max(0, Number(ms) || 0)
      reviseNative()
    },
    setLoop(loop) {
      options.loop = Boolean(loop)
      reviseNative()
    },
    setRate(rate) {
      options.rate = clampListenRate(rate)
      reviseNative()
    },
    setQuestionTwice(twice) {
      options.questionTwice = Boolean(twice)
      reviseNative()
    },
    setAnswerTwice(twice) {
      options.answerTwice = Boolean(twice)
      reviseNative()
    },
    extendSleep,
    stop() {
      stopped = true
      paused = false
      disarmSleep()
      sleepDeadline = 0
      sleepArmed = false
      playbackClosed = true
      detachPlayback()
      detachPlayback = () => {}
      stopListenPlayback()
      const wake = resumeResolve
      resumeResolve = null
      wake?.()
      interrupt()
      bed.stop()
      stopCue()
    },
  }
  Object.assign(controls, session)
  return session
}

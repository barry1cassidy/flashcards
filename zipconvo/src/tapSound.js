import { Capacitor } from '@capacitor/core'

const TAP_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([disabled]):not([aria-disabled="true"])',
  '[role="option"]:not([aria-disabled="true"])',
  '[role="menuitem"]:not([aria-disabled="true"])',
  '[role="menuitemradio"]:not([aria-disabled="true"])',
  '[role="menuitemcheckbox"]:not([aria-disabled="true"])',
  '[role="radio"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  'summary',
].join(',')

let installed = false
let audio
let lastAt = 0

export function installTapSound() {
  if (installed || !Capacitor.isNativePlatform()) {
    return
  }
  installed = true
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('change', onChange, true)
}

function onPointerDown(event) {
  if (event.button !== 0 || !tapped(event.target)) {
    return
  }
  play()
}

function onKeyDown(event) {
  if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) {
    return
  }
  if (!tapped(event.target)) {
    return
  }
  play()
}

function onChange(event) {
  const target = event.target
  if (!(target instanceof Element) || !target.matches('select, input[type="checkbox"], input[type="radio"]')) {
    return
  }
  play()
}

function tapped(target) {
  if (!(target instanceof Element)) {
    return false
  }
  const control = target.closest(TAP_SELECTOR)
  if (!control || control.getAttribute('aria-disabled') === 'true') {
    return false
  }
  return !control.closest('[disabled]')
}

function play() {
  const now = performance.now()
  if (now - lastAt < 50) {
    return
  }
  lastAt = now
  const context = contextForTap()
  if (!context) {
    return
  }
  const start = () => pop(context)
  if (context.state === 'suspended') {
    context.resume().then(start).catch(() => {})
    return
  }
  start()
}

function contextForTap() {
  if (audio) {
    return audio
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) {
    return null
  }
  audio = new AudioCtx()
  return audio
}

function pop(context) {
  const length = Math.max(1, Math.floor(context.sampleRate * 0.028))
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) {
    const fade = Math.exp(-i / (context.sampleRate * 0.0035))
    data[i] = (Math.random() * 2 - 1) * fade
  }
  const source = context.createBufferSource()
  source.buffer = buffer
  const filter = context.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 1600
  filter.Q.value = 0.7
  const gain = context.createGain()
  gain.gain.value = 0.09
  source.connect(filter)
  filter.connect(gain)
  gain.connect(context.destination)
  source.start()
}

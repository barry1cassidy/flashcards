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

const MOVE_LIMIT = 12

let installed = false
let audio
let lastAt = 0
let gesture = null

export function installTapSound() {
  if (installed || !Capacitor.isNativePlatform()) {
    return
  }
  installed = true
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('pointermove', onPointerMove, true)
  document.addEventListener('pointerup', onPointerUp, true)
  document.addEventListener('pointercancel', onPointerCancel, true)
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('change', onChange, true)
}

function onPointerDown(event) {
  if (event.button !== 0 || !event.isPrimary) {
    return
  }
  if (!tapped(event.target)) {
    gesture = null
    return
  }
  gesture = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
  }
}

function onPointerMove(event) {
  if (!gesture || event.pointerId !== gesture.id) {
    return
  }
  if (moved(event)) {
    gesture = null
  }
}

function onPointerUp(event) {
  if (!gesture || event.pointerId !== gesture.id) {
    return
  }
  const scrolled = moved(event)
  gesture = null
  if (scrolled || !tapped(event.target)) {
    return
  }
  play()
}

function onPointerCancel(event) {
  if (!gesture || event.pointerId !== gesture.id) {
    return
  }
  gesture = null
}

function moved(event) {
  const dx = event.clientX - gesture.x
  const dy = event.clientY - gesture.y
  return dx * dx + dy * dy > MOVE_LIMIT * MOVE_LIMIT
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
  const t = context.currentTime
  const tone = context.createOscillator()
  const gain = context.createGain()
  tone.type = 'sine'
  tone.frequency.setValueAtTime(740, t)
  tone.frequency.exponentialRampToValueAtTime(260, t + 0.05)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.11, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
  tone.connect(gain)
  gain.connect(context.destination)
  tone.start(t)
  tone.stop(t + 0.1)
}

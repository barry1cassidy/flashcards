import { Capacitor, registerPlugin } from '@capacitor/core'

const ListenPlayback = registerPlugin('ListenPlayback')

function nativePlayback() {
  return Capacitor.isNativePlatform()
}

export function listenPlaybackSupported() {
  return nativePlayback()
}

export function expectOwnListenAudio() {
  if (!nativePlayback()) {
    return
  }
  ListenPlayback.expectOwnAudio().catch(() => {})
}

export function setListenKeepAlive(on) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.setKeepAlive({ on: Boolean(on) }).catch(() => {})
}

export function speakOnService(text, lang, rate) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.speakText({ text, lang, rate }).catch(() => ({ error: 'failed' }))
}

export function playClipOnService(audio, rate) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.playClip({ audio, rate }).catch(() => ({ error: 'failed' }))
}

export function cancelServiceLine() {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.cancelLine().catch(() => {})
}

export function playScriptOnService(lines, start, loop) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.playScript({ lines, start, loop: Boolean(loop) }).catch(() => ({ error: 'failed' }))
}

export function skipListenScript(delta) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.skip({ delta }).catch(() => {})
}

export function replayListenScript() {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.replay().catch(() => {})
}

export function restartListenScript() {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.restart().catch(() => {})
}

export function startListenPlayback(payload) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.start(payload).catch(() => {})
}

export function updateListenPlayback(payload) {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.update(payload).catch(() => {})
}

export function stopListenPlayback() {
  if (!nativePlayback()) {
    return Promise.resolve()
  }
  return ListenPlayback.stop().catch(() => {})
}

export function bindListenPlayback(onAction) {
  if (!nativePlayback()) {
    return Promise.resolve(() => {})
  }
  return ListenPlayback.addListener('action', (event) => {
    if (event?.action) {
      onAction(event)
    }
  }).then((handle) => () => handle.remove())
}

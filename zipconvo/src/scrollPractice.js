import { useLayoutEffect, useRef } from 'react'

export function usePinPractice(turn, revealed, active, resetKey = '') {
  const turnRef = useRef(null)
  const barRef = useRef(null)
  const seen = useRef(null)

  useLayoutEffect(() => {
    if (!active) {
      return undefined
    }
    const key = `${resetKey}:${turn}:${revealed}`
    if (seen.current === key) {
      return undefined
    }
    const previous = seen.current
    seen.current = key
    if (previous == null || !previous.startsWith(`${resetKey}:`)) {
      return undefined
    }
    function pin() {
      scrollPracticeIntoView(turnRef.current, barRef.current)
    }
    pin()
    const frame = requestAnimationFrame(pin)
    return () => cancelAnimationFrame(frame)
  }, [active, resetKey, turn, revealed])

  return { turnRef, barRef }
}

export function scrollPracticeIntoView(turnNode, barNode) {
  const anchor = barNode || turnNode
  if (!anchor) {
    return
  }
  const scroller = scrollingAncestor(anchor)
  const view = visibleBounds(scroller)
  const barBottom = anchor.getBoundingClientRect().bottom
  let delta = barBottom - view.bottom + 16
  if (turnNode) {
    const projectedTop = turnNode.getBoundingClientRect().top - Math.max(delta, 0)
    if (projectedTop < view.top + 8) {
      delta = turnNode.getBoundingClientRect().top - view.top - 8
    }
  }
  if (Math.abs(delta) <= 1) {
    return
  }
  if (isPageScroller(scroller)) {
    window.scrollBy(0, delta)
  } else {
    scroller.scrollTop += delta
  }
}

function isPageScroller(scroller) {
  return scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body
}

function visibleBounds(scroller) {
  if (isPageScroller(scroller)) {
    return { top: 0, bottom: window.innerHeight }
  }
  const rect = scroller.getBoundingClientRect()
  return { top: rect.top, bottom: rect.bottom }
}

function scrollingAncestor(node) {
  let current = node.parentElement
  while (current && current !== document.body && current !== document.documentElement) {
    const overflow = getComputedStyle(current).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && current.scrollHeight > current.clientHeight + 1) {
      return current
    }
    current = current.parentElement
  }
  return document.scrollingElement || document.documentElement
}

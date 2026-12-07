import { useEffect, useState } from 'react'

const THRESHOLD = 120

function isOpen() {
  const focused = document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]')
  if (!focused) {
    return false
  }
  const viewport = window.visualViewport
  if (viewport) {
    return window.innerHeight - viewport.height > THRESHOLD
  }
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
}

export default function useKeyboardOpen() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const update = () => setOpen(isOpen())
    update()
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
    return () => {
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
    }
  }, [])

  return open
}

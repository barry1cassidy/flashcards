import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../api'
import { useAuth } from '../AuthContext'
import { isProLicensed } from '../pro'
import { useTrackProGate } from '../analytics'
import { useResumeExpiredSubscription } from '../useResumeExpiredSubscription'
import { translateError } from '../i18n/errors'
import { languageName } from '../speechLanguages'
import { sampleToConversation, studioLibraryPath, studioPairLabel } from '../languageStudio'
import MenuIcon from './MenuIcon'
import SpeakButton from './SpeakButton'
import StudioRatePanel from './StudioRatePanel'

export default function LanguageStudioPractice() {
  const { t } = useTranslation()
  const { user } = useAuth()
  useResumeExpiredSubscription()
  const navigate = useNavigate()
  const { id, slug } = useParams()
  const [params] = useSearchParams()
  const nativeLanguage = params.get('native') || ''
  const targetLanguage = params.get('target') || ''
  const pro = isProLicensed(user)
  useTrackProGate('studio', Boolean(user) && !pro)
  const [conversation, setConversation] = useState(null)
  const [error, setError] = useState('')
  const [turn, setTurn] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [rating, setRating] = useState(false)
  const [saving, setSaving] = useState(false)
  const barRef = useRef(null)
  const turnRef = useRef(null)
  const seenPractice = useRef(null)

  useEffect(() => {
    if (!pro) {
      return
    }
    const request = slug
      ? api(
          `/api/language-studio/samples/${encodeURIComponent(slug)}?nativeLanguage=${encodeURIComponent(nativeLanguage)}&targetLanguage=${encodeURIComponent(targetLanguage)}`,
        ).then(sampleToConversation)
      : id
        ? api(`/api/language-studio/conversations/${id}`)
        : null
    if (!request) {
      return
    }
    request
      .then((found) => {
        setConversation(found)
        setTurn(0)
        setRevealed(false)
        setRating(false)
      })
      .catch((err) => setError(err.message))
  }, [pro, id, slug, nativeLanguage, targetLanguage])

  const playing = Boolean(pro && conversation) && !rating

  useLayoutEffect(() => {
    if (!playing) {
      return undefined
    }
    const key = `${id || slug || ''}:${turn}:${revealed}`
    if (seenPractice.current === key) {
      return undefined
    }
    const previous = seenPractice.current
    seenPractice.current = key
    if (previous == null || !String(previous).startsWith(`${id || slug || ''}:`)) {
      return undefined
    }
    function pin() {
      scrollPracticeIntoView(turnRef.current, barRef.current)
    }
    pin()
    const frame = requestAnimationFrame(pin)
    return () => cancelAnimationFrame(frame)
  }, [playing, turn, revealed, id, slug])

  if (!pro) {
    return (
      <div className="page">
        <section className="card-form">
          <p>{t('studio.proRequired')}</p>
          <Link className="btn primary" to="/pro">
            {t('pro.goToPro')}
          </Link>
        </section>
      </div>
    )
  }

  const turns = conversation?.turns || []
  const current = turns[Math.min(turn, Math.max(turns.length - 1, 0))]
  const mine = current?.role === 'you'
  const last = turn + 1 >= turns.length

  function nextTurn() {
    if (last) {
      setRating(true)
      return
    }
    setTurn((value) => value + 1)
    setRevealed(false)
  }

  async function ensureCopy() {
    if (conversation?.id) {
      return conversation
    }
    if (!slug) {
      throw new Error('Conversation not found')
    }
    const copied = await api(`/api/language-studio/samples/${encodeURIComponent(slug)}/copy`, {
      method: 'POST',
      skipSaving: true,
      body: JSON.stringify({
        nativeLanguage: conversation.nativeLanguage,
        targetLanguage: conversation.targetLanguage,
      }),
    })
    setConversation(copied)
    return copied
  }

  async function choose(status) {
    if (!conversation || saving) {
      return
    }
    setSaving(true)
    setError('')
    try {
      const owned = await ensureCopy()
      await api(`/api/language-studio/conversations/${owned.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      navigate(studioLibraryPath(owned))
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="page studio-practice">
      <button
        className="page-back"
        type="button"
        onClick={() =>
          navigate(
            slug
              ? '/language-studio/samples'
              : studioLibraryPath(conversation),
          )
        }
      >
        {t('studio.back')}
      </button>
      {error ? <div className="error">{translateError(t, error)}</div> : null}
      {!conversation && !error ? <p>{t('app.loading')}</p> : null}

      {conversation && rating ? <StudioRatePanel saving={saving} onChoose={choose} /> : null}

      {conversation && !rating ? (
        <>
          <div className="page-title">
            <div>
              <div className="studio-card-title">
                <h1>{conversation.title}</h1>
                <span className="studio-pill">{conversation.level}</span>
                <span className="studio-pill">{studioPairLabel(conversation, t)}</span>
              </div>
              <p className="muted">
                {t('studio.turnProgress', { current: turn + 1, total: turns.length })}{' '}
                {t('studio.youPlay', {
                  role: conversation.yourRole,
                  native: languageName(conversation.nativeLanguage),
                  target: languageName(conversation.targetLanguage),
                })}
              </p>
            </div>
          </div>

          <div className="studio-chat" aria-live="polite">
            {turns.slice(0, turn + 1).map((item, index) => {
              const yours = item.role === 'you'
              const open = !yours || index < turn || revealed
              return (
                <div
                  key={`${item.speaker}-${index}`}
                  ref={index === turn ? turnRef : null}
                  className={`studio-bubble${yours ? ' is-you' : ' is-them'}`}
                >
                  <p className="studio-speaker">{item.speaker}</p>
                  {yours ? (
                    <>
                      <StudioLine
                        text={item.nativeText}
                        lang={conversation.nativeLanguage}
                        emphasis
                      />
                      {open ? (
                        <StudioLine text={item.targetText} lang={conversation.targetLanguage} />
                      ) : (
                        <p className="muted">{t('studio.sayTarget', { target: languageName(conversation.targetLanguage) })}</p>
                      )}
                    </>
                  ) : (
                    <>
                      <StudioLine
                        text={item.targetText}
                        lang={conversation.targetLanguage}
                        emphasis
                      />
                      <StudioLine text={item.nativeText} lang={conversation.nativeLanguage} muted />
                    </>
                  )}
                </div>
              )
            })}
          </div>

          <div className="studio-practice-bar" ref={barRef}>
            {mine && !revealed ? (
              <AdvanceButton
                icon="reveal"
                label={t('studio.reveal', { target: languageName(conversation.targetLanguage) })}
                onClick={() => setRevealed(true)}
              />
            ) : (
              <AdvanceButton
                icon={last ? 'check' : 'next'}
                label={last ? t('studio.finish') : t('studio.nextTurn')}
                onClick={nextTurn}
              />
            )}
          </div>
        </>
      ) : null}
    </div>
  )
}

function scrollPracticeIntoView(turnNode, barNode) {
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
    const header = document.querySelector('.app-header')
    const top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0
    return { top, bottom: window.innerHeight }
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

function StudioLine({ text, lang, emphasis = false, muted = false }) {
  return (
    <div className={`studio-line-row${muted ? ' is-muted' : ''}`}>
      <p className={emphasis ? 'studio-line' : undefined}>{text}</p>
      <SpeakButton text={text} lang={lang} />
    </div>
  )
}

function AdvanceButton({ icon, label, onClick }) {
  return (
    <button className="studio-advance" type="button" onClick={onClick}>
      <span className={`studio-advance-mark${icon === 'next' ? ' is-next' : ''}`} aria-hidden="true">
        <MenuIcon name={icon} />
      </span>
      <span>{label}</span>
    </button>
  )
}

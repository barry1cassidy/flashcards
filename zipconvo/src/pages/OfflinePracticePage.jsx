import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router-dom'
import ActionIcon from '../ActionIcon'
import { useAuth } from '../auth'
import PinyinText from '../PinyinText'
import { pairShowsPinyin, pinyinOf } from '../pinyinReading'
import { rememberIrishClips } from '../hostedSpeech'
import { languageName } from '../languages'
import { getOfflinePack } from '../offlinePacks'
import { usePinPractice } from '../scrollPractice'
import SpeakButton from './SpeakButton'

export default function OfflinePracticePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { user } = useAuth()
  const [conversation, setConversation] = useState(undefined)
  const [turn, setTurn] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [finished, setFinished] = useState(false)
  const playing = Boolean(conversation) && !finished
  const { turnRef, barRef } = usePinPractice(turn, revealed, playing, id || '')

  useEffect(() => {
    let cancelled = false
    getOfflinePack(id)
      .then((pack) => {
        if (cancelled) {
          return
        }
        if (pack?.clips) {
          rememberIrishClips(pack.clips)
        }
        setConversation(pack)
      })
      .catch(() => {
        if (!cancelled) {
          setConversation(null)
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (conversation === undefined) {
    return (
      <main className="screen practice">
        <p className="empty">{t('loading')}</p>
      </main>
    )
  }

  if (!conversation) {
    return (
      <main className="screen practice">
        <button className="back" type="button" onClick={() => navigate('/offline')}>
          {t('offline.back')}
        </button>
        <p className="empty">{t('offline.missing')}</p>
      </main>
    )
  }

  const turns = conversation.turns || []
  const shown = turns.slice(0, turn + 1)
  const pinyinOn = pairShowsPinyin(user?.id, conversation.nativeLanguage, conversation.targetLanguage)

  function next() {
    if (turn + 1 >= turns.length) {
      setFinished(true)
      return
    }
    setTurn((value) => value + 1)
    setRevealed(false)
  }

  return (
    <main className="screen practice">
      <button className="back" type="button" onClick={() => navigate('/offline')}>
        {t('offline.back')}
      </button>
      {finished ? (
        <div className="screen-copy">
          <h1>{conversation.title}</h1>
          <p>{t('practice.sampleDone')}</p>
          <button className="btn email" type="button" onClick={() => navigate('/offline')}>
            {t('offline.back')}
          </button>
        </div>
      ) : (
        <>
          <div className="screen-copy">
            <h1>{conversation.title}</h1>
            <p>
              {t('practice.turn', {
                current: turn + 1,
                total: turns.length,
                role: conversation.yourRole,
                native: languageName(conversation.nativeLanguage),
                target: languageName(conversation.targetLanguage),
              })}
            </p>
          </div>
          <div className="chat" aria-live="polite">
            {shown.map((item, index) => {
              const yours = item.role === 'you'
              const open = !yours || index < turn || revealed
              return (
                <article
                  key={`${item.speaker}-${index}`}
                  ref={index === turn ? turnRef : null}
                  className={`turn ${yours ? 'you' : 'them'}${index === turn ? ' is-arriving' : ''}`}
                >
                  <p className="speaker">{item.speaker}</p>
                  <Spoken text={item.nativeText} lang={conversation.nativeLanguage} className="line" />
                  {open ? (
                    <Spoken
                      text={item.targetText}
                      lang={conversation.targetLanguage}
                      reading={pinyinOf(item.targetText, conversation.targetLanguage, pinyinOn)}
                      className={`meaning${yours && index === turn && revealed ? ' is-meaning' : ''}`}
                    />
                  ) : null}
                </article>
              )
            })}
          </div>
          <div className="practice-bar" ref={barRef}>
            {!revealed && shown.at(-1)?.role === 'you' ? (
              <button className="btn email" type="button" onClick={() => setRevealed(true)}>
                <ActionIcon name="eye" />
                {t('practice.reveal', { language: languageName(conversation.targetLanguage) })}
              </button>
            ) : (
              <button className="btn email" type="button" onClick={next}>
                <ActionIcon name={turn + 1 >= turns.length ? 'check' : 'arrow'} />
                {turn + 1 >= turns.length ? t('practice.finish') : t('practice.next')}
              </button>
            )}
          </div>
        </>
      )}
    </main>
  )
}

function Spoken({ text, lang, className, reading = '' }) {
  if (!text) {
    return null
  }
  return (
    <p className={className}>
      <span>
        <PinyinText text={text} reading={reading} />
      </span>
      <SpeakButton text={text} lang={lang} />
    </p>
  )
}

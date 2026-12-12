import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'
import AuthScreen from './AuthScreen'

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  const { user, ready } = useAuth()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [sent, setSent] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!ready) {
    return <main className="welcome" />
  }
  if (user) {
    return <Navigate to={user.emailVerified ? '/conversations' : '/verify'} replace />
  }

  async function sendCode(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      })
      setSent(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function reset(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), code: code.trim(), password }),
      })
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthScreen
      title={t('forgot.title')}
      lede={done ? '' : sent ? t('forgot.sent') : t('forgot.lede')}
      error={error}
      onSubmit={done ? (event) => event.preventDefault() : sent ? reset : sendCode}
      action={
        done ? null : (
          <button className="btn email" type="submit" disabled={busy}>
            {sent ? (busy ? t('forgot.saving') : t('forgot.save')) : busy ? t('forgot.sending') : t('forgot.send')}
          </button>
        )
      }
      footer={<Link to="/login">{t('forgot.back')}</Link>}
    >
      {done ? (
        <p className="ok">{t('forgot.done')}</p>
      ) : sent ? (
        <>
          <label className="field">
            <span>{t('forgot.code')}</span>
            <input
              value={code}
              onChange={(event) => setCode(event.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
            />
          </label>
          <label className="field">
            <span>{t('forgot.password')}</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
        </>
      ) : (
        <label className="field">
          <span>{t('email')}</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </label>
      )}
    </AuthScreen>
  )
}

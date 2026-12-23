import { useState } from 'react'
import { Eye, EyeOff, Mail, LockKeyhole, UserRound, ArrowRight } from 'lucide-react'
import { api, useAppContext } from '../context/useAppContext'
import Landscape from '../components/Landscape'
import { assets } from '../assets/assets'

export default function Login() {
  const { setSession } = useAppContext()
  const [signup, setSignup] = useState(false)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const data = Object.fromEntries(new FormData(event.currentTarget))
    try {
      await api(signup ? '/auth/register' : '/auth/login', data)
      setSession(await api('/session'))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <div className="auth-art">
        <Landscape cover />
        <div className="brand"><img width="40" src={assets.logo} alt="" />QuickGPT</div>
      </div>
      <div className="login-panel">
        <form onSubmit={submit} className="login-card">
          <header><h1>{signup ? 'Create your account' : 'Welcome back'}</h1>
            <p className="muted">{signup ? 'Get started with 20 free credits.' : 'Log in to continue your conversations.'}</p></header>
          {signup && <label>Name
            <span className="field"><UserRound /><input name="name" placeholder="Your name" autoComplete="name" required maxLength={50} /></span>
          </label>}
          <label>Email
            <span className="field"><Mail /><input name="email" type="email" placeholder="you@example.com" required autoComplete="email" maxLength={254} /></span>
          </label>
          <label>Password
            <span className="field"><LockKeyhole /><input name="password" type={show ? 'text' : 'password'} placeholder={signup ? 'At least 8 characters' : 'Enter your password'}
              minLength={8} maxLength={72} required autoComplete={signup ? 'new-password' : 'current-password'} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff /> : <Eye />}</button>
            </span>
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}<ArrowRight size={17} /></button>
          <p className="text-sm text-center">{signup ? 'Already have an account?' : 'New to QuickGPT?'}{' '}
            <button className="auth-switch" disabled={busy} type="button" onClick={() => { setSignup(!signup); setError(''); setShow(false) }}>
              {signup ? 'Login' : 'Create account'}
            </button>
          </p>
        </form>
      </div>
    </main>
  )
}

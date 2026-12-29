import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { Alert, Field } from '../components/ui'

export default function Login() {
  const { session, doctor, signIn } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const state = loc.state as { from?: string; resetDone?: boolean } | null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (session && doctor) return <Navigate to="/" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email || !password) return setError('Enter your email address and password.')
    setBusy(true)
    const err = await signIn(email, password, remember)
    setBusy(false)
    if (err) setError(err)
    else nav(state?.from ?? '/', { replace: true })
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-50 lg:block">
        <img src="/logo-mark.png" alt="" aria-hidden className="absolute -left-24 top-1/2 h-[120%] -translate-y-1/2 opacity-90" />
        <div className="absolute bottom-12 right-12 max-w-xs text-right">
          <p className="text-3xl font-bold leading-tight text-brand-800">Heal from within</p>
          <p className="mt-2 text-sm text-ink-soft">Patient records, prescriptions and billing for one practice, kept in one secure place.</p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5" noValidate>
          <img src="/logo.png" alt="HOMEO ELEVEN – Heal from within" className="mb-8 h-14 w-auto" />
          <div>
            <h1 className="text-2xl font-bold">Sign in</h1>
            <p className="mt-1 text-sm text-ink-soft">Doctor access only.</p>
          </div>

          {state?.resetDone && <Alert kind="success">Your password has been updated. Sign in with the new password.</Alert>}
          {error && <Alert kind="error">{error}</Alert>}

          <Field label="Email address">
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <div className="relative">
              <input className="input pr-11" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-ink-soft hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </Field>

          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 text-ink-soft">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-brand-200 text-brand-600" />
              Keep me signed in on this device
            </label>
            <Link to="/forgot-password" className="font-medium text-brand-600 hover:underline">Forgot password?</Link>
          </div>

          <button className="btn-primary w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in
          </button>
        </form>
      </main>
    </div>
  )
}

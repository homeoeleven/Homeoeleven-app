import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { Alert, Field, Spinner, validatePassword } from '../components/ui'

export default function ResetPassword() {
  const { session, recovering } = useAuth()
  const nav = useNavigate()
  const [waited, setWaited] = useState(false)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Give Supabase a moment to exchange the link's token for a recovery session.
  useEffect(() => { const t = setTimeout(() => setWaited(true), 2500); return () => clearTimeout(t) }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const rule = validatePassword(pw)
    if (rule) return setError(rule)
    if (pw !== pw2) return setError('The two passwords do not match.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    if (err) { setBusy(false); return setError(err.message.includes('different') ? 'Choose a password you have not used before.' : 'Could not update the password. Request a new reset link and try again.') }
    await supabase.auth.signOut()
    nav('/login', { replace: true, state: { resetDone: true } })
  }

  if (!session && !recovering) {
    return waited ? (
      <div className="flex min-h-screen items-center justify-center px-6">
        <div className="w-full max-w-sm space-y-4">
          <Alert kind="error">This reset link is invalid or has expired.</Alert>
          <Link to="/forgot-password" className="btn-primary w-full">Request a new link</Link>
        </div>
      </div>
    ) : <Spinner full />
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5" noValidate>
        <img src="/logo.png" alt="HOMEO ELEVEN" className="mb-6 h-12 w-auto" />
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        {error && <Alert kind="error">{error}</Alert>}
        <Field label="New password" hint="At least 10 characters, with upper-case, lower-case and a number.">
          <input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Field label="Confirm new password">
          <input className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </Field>
        <button className="btn-primary w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Update password</button>
      </form>
    </div>
  )
}

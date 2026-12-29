import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Field } from '../components/ui'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    setBusy(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    // The same message is shown whether or not the address is registered, so the form cannot be used to discover accounts.
    if (err && /rate|limit|many/i.test(err.message)) return setError('Too many attempts. Wait a few minutes and try again.')
    setSent(true)
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm space-y-5">
        <img src="/logo.png" alt="HOMEO ELEVEN" className="mb-6 h-12 w-auto" />
        <h1 className="text-2xl font-bold">Reset your password</h1>
        {sent ? (
          <>
            <Alert kind="success">If this email is registered, a reset link has been sent. Open it on this device and choose a new password. The link expires, so use it soon.</Alert>
            <Link to="/login" className="btn-secondary w-full">Back to sign in</Link>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-5" noValidate>
            <p className="text-sm text-ink-soft">Enter the email address registered for this account.</p>
            {error && <Alert kind="error">{error}</Alert>}
            <Field label="Email address">
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <button className="btn-primary w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Send reset link</button>
            <Link to="/login" className="block text-center text-sm font-medium text-brand-600 hover:underline">Back to sign in</Link>
          </form>
        )}
      </div>
    </div>
  )
}

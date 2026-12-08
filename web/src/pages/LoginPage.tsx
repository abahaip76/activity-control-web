import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

// Login tanpa kata sandi: kode 6 digit dikirim ke email kantor.
export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function sendCode(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (error) setError(error.message)
    else setStep('code')
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(), token: code.trim(), type: 'email',
    })
    setBusy(false)
    if (error) setError('The code is wrong or has expired. Request a new one.')
  }

  return (
    <div className="min-h-full flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-surface border border-line p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Activity Control</h1>
        <p className="text-sm text-muted mt-1">Sign in with your office email.</p>

        {step === 'email' ? (
          <form onSubmit={sendCode} className="mt-6 space-y-3">
            <label className="block text-sm font-medium" htmlFor="email">Office email</label>
            <input id="email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 focus:outline-2 focus:outline-brand" />
            <button disabled={busy} className="w-full rounded-lg bg-brand text-white py-2 font-medium disabled:opacity-60">
              {busy ? 'Sending…' : 'Send sign-in code'}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-6 space-y-3">
            <p className="text-sm">We sent a code to <b>{email}</b>.</p>
            <label className="block text-sm font-medium" htmlFor="code">Code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-lg border border-line px-3 py-2 tracking-widest text-lg focus:outline-2 focus:outline-brand" />
            <button disabled={busy} className="w-full rounded-lg bg-brand text-white py-2 font-medium disabled:opacity-60">
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button type="button" onClick={() => { setStep('email'); setCode('') }} className="w-full text-sm text-muted">
              Use another email
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </div>
    </div>
  )
}

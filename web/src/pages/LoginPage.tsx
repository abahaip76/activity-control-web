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
      <div className="w-full max-w-sm rounded-[28px] bg-surface p-8 shadow-soft">
        <h1 className="text-xl font-semibold">Activity Control</h1>
        <p className="text-sm text-muted mt-1">Sign in with your office email.</p>

        {step === 'email' ? (
          <form onSubmit={sendCode} className="mt-6 space-y-3">
            <label className="block text-sm font-medium" htmlFor="email">Office email</label>
            <input id="email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field" />
            <button disabled={busy} className="btn-primary w-full disabled:opacity-60">
              {busy ? 'Sending…' : 'Send sign-in code'}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="mt-6 space-y-3">
            <p className="text-sm">We sent a code to <b>{email}</b>.</p>
            <label className="block text-sm font-medium" htmlFor="code">Code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code}
              onChange={(e) => setCode(e.target.value)}
              className="field tracking-widest text-lg" />
            <button disabled={busy} className="btn-primary w-full disabled:opacity-60">
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button type="button" onClick={() => { setStep('email'); setCode('') }} className="link-btn w-full justify-center mx-0 text-muted">
              Use another email
            </button>
          </form>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </div>
    </div>
  )
}

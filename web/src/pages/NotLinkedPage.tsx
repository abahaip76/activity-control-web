import { useAuth } from '../auth/AuthProvider'

export default function NotLinkedPage() {
  const { session, signOut } = useAuth()
  return (
    <div className="min-h-full flex items-center justify-center p-4">
      <div className="max-w-sm rounded-[28px] bg-surface p-8 shadow-soft">
        <h1 className="text-lg font-semibold">Account not linked yet</h1>
        <p className="text-sm text-muted mt-2">
          {session?.user.email} is not registered as an active personnel email. Ask the administrator to add your office email.
        </p>
        <button onClick={signOut} className="mt-4 btn-secondary">Sign out</button>
      </div>
    </div>
  )
}

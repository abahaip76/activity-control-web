import type { Session } from '@supabase/supabase-js'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase, type Enums, type Tables } from '../lib/supabase'
import { todayJakarta } from '../lib/format'

type Role = Enums<'app_role'>

interface AuthState {
  loading: boolean
  session: Session | null
  /** Personel yang tertaut ke akun login; null bila email belum terdaftar. */
  me: Tables<'personnel'> | null
  roles: Role[]
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [me, setMe] = useState<Tables<'personnel'> | null>(null)
  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!session) {
        setMe(null); setRoles([]); setLoading(false)
        return
      }
      setLoading(true)
      const { data: person } = await supabase
        .from('personnel').select('*').eq('user_id', session.user.id).maybeSingle()
      let active: Role[] = []
      if (person) {
        const today = todayJakarta()
        const { data: rows } = await supabase
          .from('access_assignments').select('role, valid_from, valid_to').eq('personnel_id', person.id)
        active = (rows ?? [])
          .filter((r) => r.valid_from <= today && (!r.valid_to || r.valid_to >= today))
          .map((r) => r.role)
      }
      if (!cancelled) {
        setMe(person && person.is_active ? person : null)
        setRoles(active)
        setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [session])

  const value: AuthState = {
    loading, session, me, roles,
    signOut: async () => { await supabase.auth.signOut() },
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth dipakai di luar AuthProvider')
  return ctx
}

export function isHead(roles: Role[]): boolean {
  return roles.some((r) => r === 'group_head' || r === 'division_head' || r === 'department_head')
}

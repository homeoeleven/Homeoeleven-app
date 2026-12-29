import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, isConfigured, REMEMBER_KEY } from '../lib/supabase'

export interface DoctorProfile {
  id: string; user_id: string; full_name: string | null; qualification: string | null
  registration_number: string | null; experience: string | null; email: string | null; phone: string | null
}

interface AuthState {
  loading: boolean
  session: Session | null
  doctor: DoctorProfile | null
  recovering: boolean
  signIn: (email: string, password: string, remember: boolean) => Promise<string | null>
  signOut: () => Promise<void>
  refreshDoctor: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)
export const useAuth = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside AuthProvider')
  return c
}

async function loadDoctor(userId: string): Promise<DoctorProfile | null> {
  const { data } = await supabase.from('doctor_profiles').select('*').eq('user_id', userId).maybeSingle()
  return (data as DoctorProfile) ?? null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(isConfigured)
  const [session, setSession] = useState<Session | null>(null)
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (!isConfigured) return
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      setDoctor(data.session ? await loadDoctor(data.session.user.id) : null)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
      if (!s) setDoctor(null)
      // Defer Supabase calls out of the callback to avoid deadlocks.
      else setTimeout(() => loadDoctor(s.user.id).then((d) => active && setDoctor(d)), 0)
    })
    return () => { active = false; sub.subscription.unsubscribe() }
  }, [])

  const signIn: AuthState['signIn'] = async (email, password, remember) => {
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0')
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) return error.message.toLowerCase().includes('invalid') ? 'Email or password is incorrect.' : 'Could not sign in. Please try again.'
    const d = await loadDoctor(data.user.id)
    if (!d) {
      // A valid Supabase user who is not the clinic doctor gets no access at all.
      await supabase.auth.signOut()
      return 'This account is not authorised to use HOMEOELEVEN.'
    }
    setDoctor(d)
    return null
  }

  const signOut = async () => { await supabase.auth.signOut(); setDoctor(null); setSession(null) }
  const refreshDoctor = useCallback(async () => { if (session) setDoctor(await loadDoctor(session.user.id)) }, [session])

  return <Ctx.Provider value={{ loading, session, doctor, recovering, signIn, signOut, refreshDoctor }}>{children}</Ctx.Provider>
}

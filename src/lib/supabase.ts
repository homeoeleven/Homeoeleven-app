import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && anon)

/** "Remember me": persistent (localStorage) when ticked, otherwise the session ends with the browser tab. */
export const REMEMBER_KEY = 'heo.remember'
const adaptiveStorage = {
  getItem: (k: string) => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    const remember = localStorage.getItem(REMEMBER_KEY) !== '0'
    ;(remember ? localStorage : sessionStorage).setItem(k, v)
    ;(remember ? sessionStorage : localStorage).removeItem(k)
  },
  removeItem: (k: string) => {
    localStorage.removeItem(k)
    sessionStorage.removeItem(k)
  },
}

// Only the public anon key is ever used here. Access is enforced by Row Level Security in the database.
export const supabase = createClient(url ?? 'http://localhost:54321', anon ?? 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: adaptiveStorage },
})

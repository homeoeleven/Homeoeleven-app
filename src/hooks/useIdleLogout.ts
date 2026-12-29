import { useEffect } from 'react'

/** Calls onIdle after `minutes` without user activity. 0 disables it. */
export function useIdleLogout(minutes: number, onIdle: () => void) {
  useEffect(() => {
    if (!minutes) return
    let t: number
    const reset = () => { window.clearTimeout(t); t = window.setTimeout(onIdle, minutes * 60_000) }
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    reset()
    return () => { window.clearTimeout(t); events.forEach((e) => window.removeEventListener(e, reset)) }
  }, [minutes, onIdle])
}

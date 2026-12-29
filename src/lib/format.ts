export const TZ = 'Asia/Kolkata'

export const fmtDate = (v: string | Date | null | undefined) =>
  v ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(v)) : '—'

export const fmtDateTime = (v: string | Date | null | undefined) =>
  v
    ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(v))
    : '—'

/** A plain YYYY-MM-DD (no time) is formatted without timezone shifting. */
export const fmtDay = (v: string | null | undefined) => {
  if (!v) return '—'
  const [y, m, d] = v.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, d)))
}

export const fmtINR = (n: number | string | null | undefined) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(Number(n ?? 0))

export const greeting = () => {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()))
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

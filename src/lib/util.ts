import { TZ } from './format'

/** Age in whole years (or months for infants) from a YYYY-MM-DD date of birth. */
export function ageFromDob(dob: string | null | undefined): string {
  if (!dob) return ''
  const [y, m, d] = dob.split('-').map(Number)
  const now = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()) + 'T00:00:00')
  let years = now.getFullYear() - y
  const before = now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)
  if (before) years--
  if (years < 1) { const months = Math.max(0, (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) - (now.getDate() < d ? 1 : 0)); return `${months} mo` }
  return `${years} yrs`
}
export const patientAge = (p: { date_of_birth: string | null; manual_age_years: number | null }) =>
  p.date_of_birth ? ageFromDob(p.date_of_birth) : p.manual_age_years != null ? `${p.manual_age_years} yrs (approx.)` : '—'

/** datetime-local value in IST <-> ISO */
export function toIstInput(iso?: string | Date | null): string {
  const d = iso ? new Date(iso) : new Date()
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
  return parts.replace(' ', 'T')
}
export const fromIstInput = (v: string) => new Date(`${v}:00+05:30`).toISOString()

/** IST calendar day boundaries as ISO timestamps. */
export const istDayStart = (ymd: string) => new Date(`${ymd}T00:00:00+05:30`).toISOString()
export const istDayEndExclusive = (ymd: string) => new Date(new Date(`${ymd}T00:00:00+05:30`).getTime() + 86_400_000).toISOString()
export const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
export const istDayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso))
export const addDays = (ymd: string, n: number) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)

export const whatsappLink = (code: string, phone: string) => `https://wa.me/${code.replace(/\D/g, '')}${phone.replace(/^0+/, '')}`

/** Escape a search term for PostgREST ilike/or filters. */
export const safeTerm = (q: string) => q.trim().replace(/[%,()*\\]/g, ' ')

export const num = (v: unknown) => Number(v ?? 0)
export const money2 = (n: number) => Math.round(n * 100) / 100

export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, page = 1000): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += page) {
    const { data, error } = await build(from, from + page - 1)
    if (error) throw error
    const rows = (data as T[]) ?? []
    out.push(...rows)
    if (rows.length < page) break
  }
  return out
}

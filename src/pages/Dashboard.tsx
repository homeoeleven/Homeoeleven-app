import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, Search, Stethoscope, Pill, BarChart3, ArrowUpRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { Alert, Empty, Spinner } from '../components/ui'
import { fmtDate, fmtDay, fmtINR, greeting } from '../lib/format'

interface Stats {
  total_patients: number; patients_today: number; total_consultations: number; consultations_today: number
  new_patients_today: number; returning_patients_today: number; revenue_today: number; pending_payments: number
  followups_today: number; followups_upcoming: number; followups_overdue: number; today: string
}
interface PatientRow { id: string; uhid: string; name: string; country_code: string; phone: string; registered_at: string }
interface ConsultRow { id: string; consulted_at: string; status: string; patients: { uhid: string; name: string } | null; diagnoses: { diagnosis_text: string }[]; prescriptions: { id: string; prescription_items: { id: string }[] }[] }
interface FollowRow { id: string; due_date: string; patients: { uhid: string; name: string } | null }

const QUICK = [
  { to: '/patients/new', label: 'Register new patient', icon: UserPlus },
  { to: '/patients', label: 'Search patient', icon: Search },
  { to: '/consultations/new', label: 'Create consultation', icon: Stethoscope },
  { to: '/medicines', label: 'View medicines', icon: Pill },
  { to: '/reports', label: 'View reports', icon: BarChart3 },
]

export default function Dashboard() {
  const { doctor } = useAuth()
  const [stats, setStats] = useState<Stats | null>(null)
  const [patients, setPatients] = useState<PatientRow[]>([])
  const [consults, setConsults] = useState<ConsultRow[]>([])
  const [follow, setFollow] = useState<FollowRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let live = true
    ;(async () => {
      const [s, p, c, f] = await Promise.all([
        supabase.rpc('dashboard_stats'),
        supabase.from('patients').select('id,uhid,name,country_code,phone,registered_at').eq('is_archived', false).order('registered_at', { ascending: false }).limit(6),
        supabase.from('consultations').select('id,consulted_at,status,patients(uhid,name),diagnoses(diagnosis_text),prescriptions(id,prescription_items(id))').eq('is_archived', false).order('consulted_at', { ascending: false }).limit(6),
        supabase.from('follow_ups').select('id,due_date,patients(uhid,name)').eq('status', 'Scheduled').order('due_date', { ascending: true }).limit(40),
      ])
      if (!live) return
      const firstError = s.error || p.error || c.error || f.error
      if (firstError) setError('Some dashboard data could not be loaded. Check your connection and database setup, then refresh.')
      setStats((s.data as Stats) ?? null)
      setPatients((p.data as unknown as PatientRow[]) ?? [])
      setConsults((c.data as unknown as ConsultRow[]) ?? [])
      setFollow((f.data as unknown as FollowRow[]) ?? [])
      setLoading(false)
    })()
    return () => { live = false }
  }, [])

  if (loading) return <Spinner />
  const n = (v?: number) => (v ?? 0).toLocaleString('en-IN')
  const today = stats?.today ?? ''
  const groups = [
    { key: 'Today', count: stats?.followups_today, rows: follow.filter((r) => r.due_date === today), tone: 'text-brand-700' },
    { key: 'Overdue', count: stats?.followups_overdue, rows: follow.filter((r) => r.due_date < today), tone: 'text-red-700' },
    { key: 'Upcoming', count: stats?.followups_upcoming, rows: follow.filter((r) => r.due_date > today), tone: 'text-ink-soft' },
  ]

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{greeting()}{doctor?.full_name ? `, ${doctor.full_name}` : ''}</h1>
        <p className="mt-1 text-sm text-ink-soft">{fmtDay(today)}</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}

      <section aria-label="Clinic statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Total patients', n(stats?.total_patients)], ['Registered today', n(stats?.patients_today)],
          ['Total consultations', n(stats?.total_consultations)], ['Consultations today', n(stats?.consultations_today)],
          ['New patients today', n(stats?.new_patients_today)], ['Returning patients today', n(stats?.returning_patients_today)],
        ].map(([label, value]) => (
          <div key={label} className="card p-5"><p className="text-sm text-ink-soft">{label}</p><p className="mt-2 text-3xl font-bold tabular-nums">{value}</p></div>
        ))}
        <div className="card border-gold-500/40 bg-gold-100/40 p-5"><p className="text-sm text-ink-soft">Collected today</p><p className="mt-2 text-3xl font-bold tabular-nums">{fmtINR(stats?.revenue_today)}</p></div>
        <div className="card border-gold-500/40 bg-gold-100/40 p-5"><p className="text-sm text-ink-soft">Pending payments</p><p className="mt-2 text-3xl font-bold tabular-nums">{fmtINR(stats?.pending_payments)}</p></div>
      </section>

      <section aria-label="Quick actions" className="flex flex-wrap gap-3">
        {QUICK.map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to} className="btn-secondary"><Icon className="h-4 w-4" />{label}</Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="border-b border-brand-100 px-5 py-4 font-semibold">Recently registered patients</h2>
          {patients.length === 0 ? <Empty title="No patients yet" hint="Registered patients will appear here." /> : (
            <ul className="divide-y divide-brand-100">
              {patients.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.name}</p>
                    <p className="text-xs text-ink-soft">{p.uhid} · {p.country_code} {p.phone} · {fmtDate(p.registered_at)}</p>
                  </div>
                  <Link to={`/patients/${p.id}`} className="btn-ghost shrink-0 px-2.5 py-1.5" aria-label={`Open ${p.name}`}><ArrowUpRight className="h-4 w-4" /></Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="border-b border-brand-100 px-5 py-4 font-semibold">Recent consultations</h2>
          {consults.length === 0 ? <Empty title="No consultations yet" hint="Finalised and draft consultations will appear here." /> : (
            <ul className="divide-y divide-brand-100">
              {consults.map((c) => (
                <li key={c.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate font-medium">{c.patients?.name ?? 'Unknown patient'}</p>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${c.prescriptions.some((r) => r.prescription_items.length) ? 'bg-emerald-50 text-emerald-700' : 'bg-surface text-ink-soft'}`}>
                      {c.prescriptions.some((r) => r.prescription_items.length) ? 'Prescription saved' : 'No prescription'}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft">{c.patients?.uhid} · {fmtDate(c.consulted_at)}{c.status === 'draft' ? ' · Draft' : ''}</p>
                  <p className="mt-0.5 truncate text-sm text-ink-soft">{c.diagnoses[0]?.diagnosis_text ?? 'No diagnosis recorded'}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2 className="border-b border-brand-100 px-5 py-4 font-semibold">Follow-ups</h2>
        <div className="grid divide-y divide-brand-100 md:grid-cols-3 md:divide-x md:divide-y-0">
          {groups.map((g) => (
            <div key={g.key} className="p-5">
              <p className={`text-sm font-semibold ${g.tone}`}>{g.key} <span className="ml-1 tabular-nums">{n(g.count)}</span></p>
              {g.rows.length === 0 ? <p className="mt-2 text-sm text-ink-faint">None</p> : (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {g.rows.slice(0, 4).map((r) => <li key={r.id} className="flex justify-between gap-2"><span className="truncate">{r.patients?.name}</span><span className="shrink-0 text-ink-soft">{fmtDay(r.due_date)}</span></li>)}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

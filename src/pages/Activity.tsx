import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Empty, PageHeader, Pagination, Spinner } from '../components/ui'
import { changedKeys } from '../components/ChangeHistory'
import { fmtDateTime } from '../lib/format'
import { istDayEndExclusive, istDayStart } from '../lib/util'

const PAGE = 25
interface Row { id: number; record_type: string; record_id: string | null; action: string; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; performed_by: string | null; performed_at: string }
const TYPES = ['patients', 'consultations', 'diagnoses', 'prescriptions', 'prescription_items', 'medicines', 'medicine_variants', 'bills', 'payments', 'follow_ups', 'attachments', 'clinic_settings', 'doctor_profiles', 'option_lists']
const label = (s: string) => s.replace(/_/g, ' ')

export default function Activity() {
  const [type, setType] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [open, setOpen] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => setPage(0), [type, from, to])
  useEffect(() => {
    let live = true
    setLoading(true)
    let q = supabase.from('audit_logs').select('*', { count: 'exact' })
    if (type) q = q.eq('record_type', type)
    if (from) q = q.gte('performed_at', istDayStart(from))
    if (to) q = q.lt('performed_at', istDayEndExclusive(to))
    q.order('performed_at', { ascending: false }).order('id', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count }) => { if (live) { setRows((data as Row[]) ?? []); setTotal(count ?? 0); setLoading(false) } })
    return () => { live = false }
  }, [type, from, to, page])

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Activity history" sub="A permanent record of changes. Entries cannot be edited or deleted." />
      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-brand-100 p-4">
          <select className="input w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="Record type"><option value="">All records</option>{TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
          <label className="flex items-center gap-2 text-sm text-ink-soft">From<input className="input w-auto" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm text-ink-soft">To<input className="input w-auto" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No activity found" /> : (
          <ul className="divide-y divide-brand-100 text-sm">{rows.map((r) => {
            const keys = changedKeys(r.old_values, r.new_values)
            return (
              <li key={r.id} className="px-5 py-3">
                <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                  <span><span className="font-medium capitalize">{label(r.action)}</span> · <span className="capitalize">{label(r.record_type)}</span> <span className="font-mono text-xs text-ink-faint">{r.record_id?.slice(0, 8)}</span></span>
                  <span className="text-xs text-ink-soft">{fmtDateTime(r.performed_at)}{r.performed_by ? ` · user ${r.performed_by.slice(0, 8)}` : ' · system'}</span>
                </button>
                {open === r.id && (
                  <div className="mt-2 rounded-lg bg-surface p-3 text-xs">
                    {keys.length ? keys.map((k) => <p key={k}><span className="font-medium">{label(k)}:</span> {String(r.old_values?.[k] ?? '—')} → {String(r.new_values?.[k] ?? '—')}</p>)
                      : <pre className="whitespace-pre-wrap break-words">{JSON.stringify(r.new_values ?? r.old_values, null, 2)}</pre>}
                  </div>)}
              </li>)
          })}</ul>)}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
    </div>
  )
}

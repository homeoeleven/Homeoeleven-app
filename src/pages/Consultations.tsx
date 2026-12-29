import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, Stethoscope } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Badge, Empty, PageHeader, Pagination, Spinner, useDebounced } from '../components/ui'
import { fmtDateTime } from '../lib/format'
import { safeTerm } from '../lib/util'

const PAGE = 15
interface Row { id: string; consultation_no: string; consulted_at: string; status: string; patients: { uhid: string; name: string }; diagnoses: { diagnosis_text: string }[] }

export default function Consultations() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => setPage(0), [dq, status])
  useEffect(() => {
    let live = true
    setLoading(true)
    const t = safeTerm(dq)
    let query = supabase.from('consultations').select('id,consultation_no,consulted_at,status,patients!inner(uhid,name),diagnoses(diagnosis_text)', { count: 'exact' }).eq('is_archived', false)
    if (status) query = query.eq('status', status)
    if (t) query = query.or(`name.ilike.%${t}%,uhid.ilike.%${t}%`, { referencedTable: 'patients' })
    query.order('consulted_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count }) => {
      if (!live) return
      setRows((data as unknown as Row[]) ?? []); setTotal(count ?? 0); setLoading(false)
    })
    return () => { live = false }
  }, [dq, status, page])

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Consultations" sub="Every visit is a separate record.">
        <button className="btn-primary" onClick={() => nav('/consultations/new')}><Stethoscope className="h-4 w-4" />New consultation</button>
      </PageHeader>
      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-brand-100 p-4">
          <div className="relative min-w-[16rem] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" /><input className="input pl-9" placeholder="Search by patient name or UHID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option><option value="draft">Draft</option><option value="final">Final</option></select>
        </div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No consultations found" hint="Start a new consultation from a patient’s profile or the button above." /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-soft"><tr><th className="px-4 py-3">Consultation</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Diagnosis</th><th className="px-4 py-3">Status</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-100">{rows.map((r) => (
              <tr key={r.id} className="hover:bg-surface">
                <td className="whitespace-nowrap px-4 py-3 font-medium text-brand-700">{r.consultation_no}</td>
                <td className="px-4 py-3">{r.patients.name}<span className="block text-xs text-ink-soft">{r.patients.uhid}</span></td>
                <td className="whitespace-nowrap px-4 py-3">{fmtDateTime(r.consulted_at)}</td>
                <td className="max-w-[16rem] truncate px-4 py-3">{r.diagnoses.map((d) => d.diagnosis_text).join('; ') || '—'}</td>
                <td className="px-4 py-3"><Badge tone={r.status === 'final' ? 'green' : 'amber'}>{r.status === 'final' ? 'Final' : 'Draft'}</Badge></td>
                <td className="px-4 py-3 text-right"><Link to={`/consultations/${r.id}`} className="btn-secondary px-3 py-1.5">Open</Link></td>
              </tr>))}</tbody></table></div>
        )}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
    </div>
  )
}

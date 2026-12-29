import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, UserPlus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Empty, PageHeader, Pagination, Spinner, useDebounced, Badge } from '../components/ui'
import { useToast } from '../components/Toast'
import { fmtDate } from '../lib/format'
import { patientAge, safeTerm } from '../lib/util'
import type { Patient } from '../lib/types'

const PAGE = 15

/** Used for both "Patients" and "Patient History" (search-first view). */
export default function Patients({ history }: { history?: boolean }) {
  const nav = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [page, setPage] = useState(0)
  const [archived, setArchived] = useState(false)
  const [rows, setRows] = useState<Patient[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const base = history ? '/patient-history' : '/patients'

  useEffect(() => setPage(0), [dq, archived])
  useEffect(() => {
    let live = true
    setLoading(true)
    const t = safeTerm(dq)
    let query = supabase.from('patients').select('*', { count: 'exact' }).eq('is_archived', archived)
    if (t) query = query.or(`uhid.ilike.%${t}%,name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%`)
    query.order('registered_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count, error }) => {
      if (!live) return
      if (error) toast('error', 'Could not load patients.')
      setRows((data as Patient[]) ?? []); setTotal(count ?? 0); setLoading(false)
    })
    return () => { live = false }
  }, [dq, page, archived, toast])

  const restore = async (id: string) => {
    const { error } = await supabase.from('patients').update({ is_archived: false, archived_at: null }).eq('id', id)
    if (error) return toast('error', 'Could not restore the patient.')
    toast('success', 'Patient restored.'); setRows((r) => r.filter((x) => x.id !== id))
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={history ? 'Patient History' : 'Patients'} sub={history ? 'Find a patient to open their full record.' : 'Register and manage patients.'}>
        {!history && <button className="btn-primary" onClick={() => nav('/patients/new')}><UserPlus className="h-4 w-4" />Register new patient</button>}
      </PageHeader>
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-brand-100 p-4">
          <div className="relative min-w-[16rem] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
            <input autoFocus className="input pl-9" placeholder="Search by UHID, name, mobile number or email" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-soft"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />Show archived</label>
        </div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title={dq ? 'No patient matches your search' : 'No patients yet'} hint={dq ? 'Check the spelling, or search by UHID or mobile number.' : 'Register the first patient to get started.'} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-ink-soft"><tr><th className="px-4 py-3">UHID</th><th className="px-4 py-3">Name</th><th className="px-4 py-3">Age / Sex</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Registered</th><th className="px-4 py-3" /></tr></thead>
              <tbody className="divide-y divide-brand-100">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-surface">
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-brand-700">{p.uhid}</td>
                    <td className="px-4 py-3"><Link to={`${base}/${p.id}`} className="font-medium hover:underline">{p.name}</Link></td>
                    <td className="whitespace-nowrap px-4 py-3">{patientAge(p)} · {p.sex}</td>
                    <td className="whitespace-nowrap px-4 py-3">{p.country_code} {p.phone}</td>
                    <td className="whitespace-nowrap px-4 py-3">{fmtDate(p.registered_at)}</td>
                    <td className="px-4 py-3 text-right">{archived ? <button className="btn-secondary px-3 py-1.5" onClick={() => restore(p.id)}>Restore</button> : <Link to={`${base}/${p.id}`} className="btn-secondary px-3 py-1.5">Open</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
      {archived && <p className="mt-3"><Badge tone="amber">Archived patients are hidden from normal lists; their records are kept.</Badge></p>}
    </div>
  )
}

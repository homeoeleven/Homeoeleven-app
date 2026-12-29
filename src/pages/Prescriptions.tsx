import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Empty, PageHeader, Pagination, Spinner, useDebounced } from '../components/ui'
import { DocViewer, PrescriptionDoc } from '../components/docs'
import { fmtDate } from '../lib/format'
import { safeTerm } from '../lib/util'
import type { DbRxItem, Patient } from '../lib/types'

const PAGE = 15
interface Row { id: string; prescription_no: string; consultations: { id: string; consulted_at: string; patients: { name: string; uhid: string } }; prescription_items: { id: string }[] }

export function PrescriptionsList() {
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  useEffect(() => setPage(0), [dq])
  useEffect(() => {
    let live = true
    setLoading(true)
    const t = safeTerm(dq)
    let query = supabase.from('prescriptions').select('id,prescription_no,consultations!inner(id,consulted_at,patients!inner(name,uhid)),prescription_items!inner(id)', { count: 'exact' })
    if (t) query = query.or(`name.ilike.%${t}%,uhid.ilike.%${t}%`, { referencedTable: 'consultations.patients' })
    query.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count }) => {
      if (!live) return
      setRows((data as unknown as Row[]) ?? []); setTotal(count ?? 0); setLoading(false)
    })
    return () => { live = false }
  }, [dq, page])
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Prescriptions" sub="Saved prescriptions. Create new ones inside a consultation." />
      <div className="card">
        <div className="border-b border-brand-100 p-4"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" /><input className="input pl-9" placeholder="Search by patient name or UHID" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No prescriptions found" /> : (
          <ul className="divide-y divide-brand-100">{rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
              <div><p className="font-medium">{r.consultations.patients.name} <span className="font-normal text-ink-soft">· {r.consultations.patients.uhid}</span></p><p className="text-sm text-ink-soft">{r.prescription_no} · {fmtDate(r.consultations.consulted_at)} · {r.prescription_items.length} medicine{r.prescription_items.length === 1 ? '' : 's'}</p></div>
              <Link to={`/prescriptions/${r.id}`} className="btn-secondary px-3 py-1.5">Open</Link>
            </li>))}</ul>)}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
    </div>
  )
}

export function PrescriptionView() {
  const { id } = useParams()
  const [d, setD] = useState<null | undefined | { rx: { prescription_no: string; notes: string | null; prescription_items: DbRxItem[] }; c: { id: string; consultation_no: string; consulted_at: string; follow_up_date: string | null; diagnoses: { diagnosis_text: string }[]; patients: Patient } }>(undefined)
  useEffect(() => {
    supabase.from('prescriptions').select('prescription_no,notes,prescription_items(*),consultations(id,consultation_no,consulted_at,follow_up_date,diagnoses(diagnosis_text),patients(*))').eq('id', id!).maybeSingle().then(({ data }) => {
      if (!data) return setD(null)
      const x = data as any // eslint-disable-line @typescript-eslint/no-explicit-any
      setD({ rx: x, c: x.consultations })
    })
  }, [id])
  if (d === undefined) return <Spinner />
  if (!d) return <p>Prescription not found.</p>
  const items = [...d.rx.prescription_items].sort((a, b) => a.serial_no - b.serial_no)
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={`Prescription ${d.rx.prescription_no}`} sub={`${d.c.patients.name} · ${d.c.patients.uhid}`}>
        <Link to={`/consultations/${d.c.id}`} className="btn-secondary">Open consultation</Link>
      </PageHeader>
      <DocViewer filename={`Prescription-${d.rx.prescription_no}.pdf`}>
        <PrescriptionDoc p={d.c.patients} items={items} consultedAt={d.c.consulted_at} consultationNo={d.c.consultation_no} rxNo={d.rx.prescription_no} diagnoses={d.c.diagnoses.map((x) => x.diagnosis_text)} notes={d.rx.notes} followUp={d.c.follow_up_date} />
      </DocViewer>
    </div>
  )
}

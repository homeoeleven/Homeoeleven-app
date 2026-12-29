import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Plus, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Badge, Empty, Field, Modal, PageHeader, Pagination, Spinner, payTone, useDebounced } from '../components/ui'
import { useToast } from '../components/Toast'
import { DocViewer, ReceiptDoc } from '../components/docs'
import ChangeHistory from '../components/ChangeHistory'
import { fmtDate, fmtDateTime, fmtINR } from '../lib/format'
import { fromIstInput, safeTerm, toIstInput } from '../lib/util'
import type { Bill, DbRxItem, Patient, Payment } from '../lib/types'

const PAGE = 15
interface Row extends Bill { patients: { name: string; uhid: string } }

export function BillingList() {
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
    let query = supabase.from('bills').select('*,patients!inner(name,uhid)', { count: 'exact' })
    if (status) query = query.eq('payment_status', status)
    if (t) query = query.or(`name.ilike.%${t}%,uhid.ilike.%${t}%`, { referencedTable: 'patients' })
    query.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count }) => {
      if (!live) return
      setRows((data as unknown as Row[]) ?? []); setTotal(count ?? 0); setLoading(false)
    })
    return () => { live = false }
  }, [dq, status, page])
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Billing" sub="Bills are created when a consultation is finalised." />
      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-brand-100 p-4">
          <div className="relative min-w-[14rem] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" /><input className="input pl-9" placeholder="Search by patient name or UHID" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Payment status"><option value="">All payments</option><option>Pending</option><option>Partially Paid</option><option>Paid</option></select>
        </div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No bills found" /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-soft"><tr><th className="px-4 py-3">Bill</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Total</th><th className="px-4 py-3 text-right">Paid</th><th className="px-4 py-3 text-right">Balance</th><th className="px-4 py-3">Status</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-100">{rows.map((b) => (
              <tr key={b.id} className="hover:bg-surface">
                <td className="whitespace-nowrap px-4 py-3 font-medium text-brand-700">{b.bill_no}</td><td className="px-4 py-3">{b.patients.name}<span className="block text-xs text-ink-soft">{b.patients.uhid}</span></td>
                <td className="whitespace-nowrap px-4 py-3">{fmtDate(b.created_at)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{fmtINR(b.final_total)}</td><td className="px-4 py-3 text-right tabular-nums">{fmtINR(b.amount_paid)}</td><td className="px-4 py-3 text-right tabular-nums">{fmtINR(b.balance)}</td>
                <td className="px-4 py-3"><Badge tone={payTone(b.payment_status)}>{b.payment_status}</Badge></td>
                <td className="px-4 py-3 text-right"><Link to={`/billing/${b.id}`} className="btn-secondary px-3 py-1.5">Open</Link></td>
              </tr>))}</tbody></table></div>)}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
    </div>
  )
}

interface Detail { bill: Bill; payments: Payment[]; patient: Patient; consultation: { id: string; consultation_no: string; consulted_at: string }; items: DbRxItem[] }

export function BillView() {
  const { id } = useParams()
  const toast = useToast()
  const [d, setD] = useState<Detail | null | undefined>(undefined)
  const [pay, setPay] = useState(false)
  const [tab, setTab] = useState<'bill' | 'receipt' | 'history'>('bill')

  const load = useCallback(async () => {
    const { data } = await supabase.from('bills').select('*,payments(*),patients(*),consultations(id,consultation_no,consulted_at),prescriptions(prescription_items(*))').eq('id', id!).maybeSingle()
    if (!data) return setD(null)
    const x = data as any // eslint-disable-line @typescript-eslint/no-explicit-any
    setD({ bill: x, payments: x.payments, patient: x.patients, consultation: x.consultations, items: (x.prescriptions?.prescription_items ?? []).sort((a: DbRxItem, b: DbRxItem) => a.serial_no - b.serial_no) })
  }, [id])
  useEffect(() => { load() }, [load])
  if (d === undefined) return <Spinner />
  if (!d) return <p>Bill not found.</p>
  const { bill, payments, patient, consultation, items } = d
  const sorted = [...payments].sort((a, b) => +new Date(b.paid_at) - +new Date(a.paid_at))

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={`Bill ${bill.bill_no}`} sub={`${patient.name} · ${patient.uhid} · ${fmtDate(consultation.consulted_at)}`}>
        <Link to={`/consultations/${consultation.id}`} className="btn-secondary">Open consultation</Link>
        {Number(bill.balance) > 0 && <button className="btn-primary" onClick={() => setPay(true)}><Plus className="h-4 w-4" />Record payment</button>}
      </PageHeader>
      <div className="mb-4 flex gap-1 border-b border-brand-100">{([['bill', 'Bill and payments'], ['receipt', 'Receipt'], ['history', 'Change history']] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2.5 text-sm font-medium ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-ink-soft'}`}>{l}</button>)}</div>

      {tab === 'bill' && (
        <div className="space-y-5">
          <section className="card p-5">
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {[['Consultation fee', bill.consultation_fee], ['Medicine charges', bill.medicine_charges], ['Additional charges', bill.additional_charges], ['Subtotal', bill.subtotal], ['Discount', bill.discount]].map(([k, v]) => <div key={k as string} className="flex justify-between border-b border-brand-100 py-1.5"><dt className="text-ink-soft">{k}</dt><dd className="tabular-nums">{fmtINR(v as number)}</dd></div>)}
              <div className="flex justify-between py-1.5 font-bold"><dt>Final total</dt><dd className="tabular-nums">{fmtINR(bill.final_total)}</dd></div>
              <div className="flex justify-between py-1.5"><dt className="text-ink-soft">Amount paid</dt><dd className="tabular-nums">{fmtINR(bill.amount_paid)}</dd></div>
              <div className="flex items-center justify-between py-1.5 font-bold"><dt>Balance</dt><dd className="flex items-center gap-2 tabular-nums">{fmtINR(bill.balance)} <Badge tone={payTone(bill.payment_status)}>{bill.payment_status}</Badge></dd></div>
            </dl>
            <p className="mt-3 text-xs text-ink-faint">To change charges, correct the consultation. Prices on this bill are the ones saved with the prescription.</p>
          </section>
          <section className="card"><h2 className="border-b border-brand-100 px-5 py-4 font-semibold">Payments</h2>
            {sorted.length === 0 ? <Empty title="No payments recorded" /> : <ul className="divide-y divide-brand-100 text-sm">{sorted.map((p) => <li key={p.id} className="flex flex-wrap justify-between gap-2 px-5 py-3"><span><span className="font-medium">{p.receipt_no}</span> · {fmtDateTime(p.paid_at)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span className="font-medium tabular-nums">{fmtINR(p.amount)}</span></li>)}</ul>}
          </section>
        </div>
      )}
      {tab === 'receipt' && <DocViewer filename={`Receipt-${bill.bill_no}.pdf`}><ReceiptDoc p={patient} bill={bill} items={items} payments={payments} consultedAt={consultation.consulted_at} /></DocViewer>}
      {tab === 'history' && <div className="card p-5"><ChangeHistory type="bills" id={bill.id} /></div>}
      {pay && <PaymentModal bill={bill} onClose={() => setPay(false)} onSaved={() => { setPay(false); toast('success', 'Payment recorded.'); load() }} />}
    </div>
  )
}

function PaymentModal({ bill, onClose, onSaved }: { bill: Bill; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ amount: String(bill.balance), method: 'Cash', reference: '', paid: toIstInput() })
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    const a = Number(f.amount)
    if (!(a > 0)) return setErr('Enter an amount greater than zero.')
    if (a > Number(bill.balance)) return setErr(`The amount cannot be more than the balance of ${fmtINR(bill.balance)}.`)
    setBusy(true)
    const { error } = await supabase.from('payments').insert({ bill_id: bill.id, amount: a, method: f.method, reference: f.reference.trim() || null, paid_at: fromIstInput(f.paid) })
    setBusy(false)
    if (error) return setErr('Could not record the payment. ' + error.message)
    onSaved()
  }
  return (
    <Modal title="Record payment" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">{err && <Alert kind="error">{err}</Alert>}
        <p className="text-sm text-ink-soft">Balance due: <span className="font-semibold text-ink">{fmtINR(bill.balance)}</span></p>
        <Field label="Amount (₹)"><input autoFocus className="input" type="number" min="0" step="0.01" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Method"><select className="input" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option>Cash</option><option>UPI</option><option>Other</option></select></Field>
        <Field label="Reference (optional)" hint="UPI transaction ID or note."><input className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
        <Field label="Paid on (IST)"><input className="input" type="datetime-local" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /></Field>
        <p className="text-xs text-ink-faint">Payments cannot be edited or deleted after saving.</p>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Save payment</button></div>
      </form>
    </Modal>
  )
}

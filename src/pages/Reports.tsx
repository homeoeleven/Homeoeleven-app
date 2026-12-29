import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Spinner } from '../components/ui'
import { useToast } from '../components/Toast'
import { downloadXlsx, elementToPdf } from '../lib/pdf'
import { fmtDateTime, fmtINR } from '../lib/format'
import { addDays, fetchAll, istDayEndExclusive, istDayKey, istDayStart, istToday, money2, num } from '../lib/util'

type Preset = 'today' | 'yesterday' | '7' | '30' | 'month' | 'custom'
const PRESETS: [Preset, string][] = [['today', 'Today'], ['yesterday', 'Yesterday'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month'], ['custom', 'Custom range']]

function rangeFor(p: Preset, today: string): [string, string] {
  if (p === 'today') return [today, today]
  if (p === 'yesterday') { const y = addDays(today, -1); return [y, y] }
  if (p === '7') return [addDays(today, -6), today]
  if (p === '30') return [addDays(today, -29), today]
  return [today.slice(0, 8) + '01', today]
}
const group = <T,>(rows: T[], key: (r: T) => string) => { const m = new Map<string, T[]>(); rows.forEach((r) => { const k = key(r); m.set(k, [...(m.get(k) ?? []), r]) }); return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)) }

interface Data {
  totalPatients: number
  patients: { registered_at: string }[]
  consults: { id: string; consulted_at: string; patient_id: string; patients: { name: string; uhid: string }; diagnoses: { diagnosis_text: string }[] }[]
  firstVisit: Map<string, string>
  bills: { bill_no: string; created_at: string; consultation_fee: number; medicine_charges: number; additional_charges: number; discount: number; final_total: number; amount_paid: number; balance: number; patients: { name: string; uhid: string } }[]
  payments: { receipt_no: string; amount: number; method: string; paid_at: string; bills: { bill_no: string; patients: { name: string } } }[]
  outstanding: { bill_no: string; balance: number; final_total: number; created_at: string; patients: { name: string; uhid: string } }[]
  meds: Map<string, { count: number; billed: number }>
  master: { name: string; is_active: boolean }[]
}

export default function Reports() {
  const toast = useToast()
  const today = istToday()
  const [preset, setPreset] = useState<Preset>('30')
  const [[from, to], setRange] = useState<[string, string]>(rangeFor('30', today))
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const choose = (p: Preset) => { setPreset(p); if (p !== 'custom') setRange(rangeFor(p, today)) }

  const load = useCallback(async () => {
    if (!from || !to || from > to) { setError('The start date must be on or before the end date.'); return }
    setError(null); setLoading(true)
    const a = istDayStart(from), b = istDayEndExclusive(to)
    try {
      const [tp, pts, cons, allFinal, bills, pays, out, master] = await Promise.all([
        supabase.from('patients').select('id', { count: 'exact', head: true }).eq('is_archived', false),
        fetchAll<{ registered_at: string }>((x, y) => supabase.from('patients').select('registered_at').eq('is_archived', false).gte('registered_at', a).lt('registered_at', b).range(x, y)),
        fetchAll<Data['consults'][number]>((x, y) => supabase.from('consultations').select('id,consulted_at,patient_id,patients(name,uhid),diagnoses(diagnosis_text)').eq('status', 'final').eq('is_archived', false).gte('consulted_at', a).lt('consulted_at', b).order('consulted_at').range(x, y)),
        fetchAll<{ patient_id: string; consulted_at: string }>((x, y) => supabase.from('consultations').select('patient_id,consulted_at').eq('status', 'final').eq('is_archived', false).order('consulted_at').range(x, y)),
        fetchAll<Data['bills'][number]>((x, y) => supabase.from('bills').select('bill_no,created_at,consultation_fee,medicine_charges,additional_charges,discount,final_total,amount_paid,balance,patients(name,uhid)').gte('created_at', a).lt('created_at', b).order('created_at').range(x, y)),
        fetchAll<Data['payments'][number]>((x, y) => supabase.from('payments').select('receipt_no,amount,method,paid_at,bills(bill_no,patients(name))').gte('paid_at', a).lt('paid_at', b).order('paid_at').range(x, y)),
        fetchAll<Data['outstanding'][number]>((x, y) => supabase.from('bills').select('bill_no,balance,final_total,created_at,patients(name,uhid)').gt('balance', 0).order('created_at').range(x, y)),
        fetchAll<Data['master'][number]>((x, y) => supabase.from('medicines').select('name,is_active').order('name').range(x, y)),
      ])
      const firstVisit = new Map<string, string>()
      allFinal.forEach((r) => { if (!firstVisit.has(r.patient_id)) firstVisit.set(r.patient_id, r.consulted_at) })
      const meds = new Map<string, { count: number; billed: number }>()
      const ids = cons.map((c) => c.id)
      for (let i = 0; i < ids.length; i += 100) {
        const { data } = await supabase.from('prescriptions').select('prescription_items(medicine_name,price)').in('consultation_id', ids.slice(i, i + 100))
        ;((data as unknown as { prescription_items: { medicine_name: string; price: number }[] }[]) ?? []).forEach((rx) => rx.prescription_items.forEach((it) => { const m = meds.get(it.medicine_name) ?? { count: 0, billed: 0 }; m.count++; m.billed += num(it.price); meds.set(it.medicine_name, m) }))
      }
      setD({ totalPatients: tp.count ?? 0, patients: pts, consults: cons, firstVisit, bills, payments: pays, outstanding: out, meds, master })
    } catch { setError('Could not load the report. Check your connection and try again.') }
    setLoading(false)
  }, [from, to])
  useEffect(() => { load() }, [load])

  if (!d && loading) return <Spinner />
  const sum = <T,>(rows: T[], f: (r: T) => number) => money2(rows.reduce((s, r) => s + f(r), 0))

  const derived = d && (() => {
    const newV = new Set<string>(), retV = new Set<string>()
    d.consults.forEach((c) => { const first = d.firstVisit.get(c.patient_id)!; (first >= istDayStart(from) ? newV : retV).add(c.patient_id) })
    // A patient whose first visit is inside the range counts as "new" for the whole range.
    retV.forEach((p) => { if (newV.has(p)) retV.delete(p) })
    const medRows = [...d.meds.entries()].sort((x, y) => y[1].count - x[1].count)
    return {
      newCount: newV.size, retCount: retV.size, medRows,
      ptsDaily: group(d.patients, (r) => istDayKey(r.registered_at)).map(([k, v]) => [k, v.length] as [string, number]),
      ptsMonthly: group(d.patients, (r) => istDayKey(r.registered_at).slice(0, 7)).map(([k, v]) => [k, v.length] as [string, number]),
      conDaily: group(d.consults, (r) => istDayKey(r.consulted_at)).map(([k, v]) => [k, v.length] as [string, number]),
      conMonthly: group(d.consults, (r) => istDayKey(r.consulted_at).slice(0, 7)).map(([k, v]) => [k, v.length] as [string, number]),
      revDaily: group(d.payments, (r) => istDayKey(r.paid_at)).map(([k, v]) => [k, sum(v, (x) => num(x.amount))] as [string, number]),
      revMonthly: group(d.payments, (r) => istDayKey(r.paid_at).slice(0, 7)).map(([k, v]) => [k, sum(v, (x) => num(x.amount))] as [string, number]),
      billed: sum(d.bills, (b) => num(b.final_total)), collected: sum(d.payments, (p) => num(p.amount)),
      consFees: sum(d.bills, (b) => num(b.consultation_fee)), medCharges: sum(d.bills, (b) => num(b.medicine_charges)), addl: sum(d.bills, (b) => num(b.additional_charges)), disc: sum(d.bills, (b) => num(b.discount)),
      outTotal: sum(d.outstanding, (b) => num(b.balance)),
    }
  })()

  const exportXlsx = async () => {
    if (!d || !derived) return
    setBusy('xlsx')
    await downloadXlsx(`HOMEOELEVEN-report-${from}_to_${to}.xlsx`, {
      Summary: [['Range (IST)', `${from} to ${to}`], ['Total registered patients (all time)', d.totalPatients], ['Registered in range', d.patients.length], ['Consultations in range', d.consults.length], ['New patients seen', derived.newCount], ['Returning patients seen', derived.retCount], ['Billed (final totals of bills created in range)', derived.billed], ['Collected (payments received in range)', derived.collected], ['Consultation charges billed', derived.consFees], ['Medicine charges billed', derived.medCharges], ['Additional charges billed', derived.addl], ['Discounts', derived.disc], ['Outstanding balances (all bills, today)', derived.outTotal]],
      'Registrations by day': [['Date', 'Patients'], ...derived.ptsDaily], 'Registrations by month': [['Month', 'Patients'], ...derived.ptsMonthly],
      'Consultations by day': [['Date', 'Consultations'], ...derived.conDaily], 'Consultation history': [['Date', 'UHID', 'Patient', 'Diagnosis'], ...d.consults.map((c) => [fmtDateTime(c.consulted_at), c.patients.uhid, c.patients.name, c.diagnoses.map((x) => x.diagnosis_text).join('; ')])],
      Bills: [['Bill', 'Date', 'UHID', 'Patient', 'Consultation', 'Medicines', 'Additional', 'Discount', 'Total', 'Paid', 'Balance'], ...d.bills.map((b) => [b.bill_no, fmtDateTime(b.created_at), b.patients.uhid, b.patients.name, num(b.consultation_fee), num(b.medicine_charges), num(b.additional_charges), num(b.discount), num(b.final_total), num(b.amount_paid), num(b.balance)])],
      Payments: [['Receipt', 'Bill', 'Patient', 'Date', 'Method', 'Amount'], ...d.payments.map((p) => [p.receipt_no, p.bills.bill_no, p.bills.patients.name, fmtDateTime(p.paid_at), p.method, num(p.amount)])],
      Outstanding: [['Bill', 'UHID', 'Patient', 'Total', 'Balance'], ...d.outstanding.map((b) => [b.bill_no, b.patients.uhid, b.patients.name, num(b.final_total), num(b.balance)])],
      'Medicine usage': [['Medicine', 'Times prescribed', 'Amount billed'], ...derived.medRows.map(([n, v]) => [n, v.count, money2(v.billed)])],
      'Medicine master': [['Medicine', 'Active'], ...d.master.map((m) => [m.name, m.is_active ? 'Yes' : 'No'])],
    })
    setBusy(null)
  }
  const exportPdf = async () => {
    if (!ref.current) return
    setBusy('pdf')
    try { await elementToPdf(ref.current, `HOMEOELEVEN-report-${from}_to_${to}.pdf`) } catch { toast('error', 'Could not create the PDF.') }
    setBusy(null)
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Reports</h1><p className="mt-1 text-sm text-ink-soft">All figures come from the database. Dates are in IST.</p></div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={exportXlsx} disabled={!d || busy !== null}>{busy === 'xlsx' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}Excel</button>
          <button className="btn-secondary" onClick={exportPdf} disabled={!d || busy !== null}>{busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}PDF</button>
        </div>
      </div>
      <div className="card mb-6 flex flex-wrap items-center gap-2 p-4">
        {PRESETS.map(([k, l]) => <button key={k} onClick={() => choose(k)} className={`rounded-full border px-3 py-1.5 text-sm ${preset === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-brand-200 text-ink-soft hover:bg-brand-50'}`}>{l}</button>)}
        {preset === 'custom' && <><input className="input w-auto" type="date" value={from} max={to} onChange={(e) => setRange([e.target.value, to])} aria-label="From" /><span className="text-ink-soft">to</span><input className="input w-auto" type="date" value={to} min={from} onChange={(e) => setRange([from, e.target.value])} aria-label="To" /></>}
      </div>
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}
      {loading && <Spinner />}
      {d && derived && !loading && (
        <div ref={ref} className="space-y-6 bg-surface">
          <p className="text-sm font-medium">Report for {from} to {to}</p>
          <Section title="Patients">
            <Stats items={[['Total registered (all time)', d.totalPatients], ['Registered in range', d.patients.length], ['New patients seen', derived.newCount], ['Returning patients seen', derived.retCount]]} />
            <TwoTables a={['Day', 'Registered', derived.ptsDaily]} b={['Month', 'Registered', derived.ptsMonthly]} />
          </Section>
          <Section title="Consultations">
            <Stats items={[['Finalised consultations', d.consults.length]]} />
            <TwoTables a={['Day', 'Consultations', derived.conDaily]} b={['Month', 'Consultations', derived.conMonthly]} />
            <Table head={['Date', 'UHID', 'Patient', 'Diagnosis']} rows={d.consults.slice(-100).reverse().map((c) => [fmtDateTime(c.consulted_at), c.patients.uhid, c.patients.name, c.diagnoses.map((x) => x.diagnosis_text).join('; ') || '—'])} note={d.consults.length > 100 ? 'Showing the latest 100. The Excel export has all.' : undefined} />
          </Section>
          <Section title="Financial">
            <Stats items={[['Billed (bills created in range)', fmtINR(derived.billed)], ['Collected (payments received in range)', fmtINR(derived.collected)], ['Consultation charges billed', fmtINR(derived.consFees)], ['Medicine charges billed', fmtINR(derived.medCharges)], ['Discounts given', fmtINR(derived.disc)], ['Outstanding (all unpaid bills, now)', fmtINR(derived.outTotal)]]} />
            <p className="text-xs text-ink-soft">Billed is what was charged. Collected is money actually received. They differ whenever bills are unpaid or paid on another day.</p>
            <TwoTables a={['Day', 'Collected', derived.revDaily.map(([k, v]) => [k, fmtINR(v)] as [string, string])]} b={['Month', 'Collected', derived.revMonthly.map(([k, v]) => [k, fmtINR(v)] as [string, string])]} />
            <Table head={['Receipt', 'Patient', 'Date', 'Method', 'Amount']} rows={d.payments.slice(-100).reverse().map((p) => [p.receipt_no, p.bills.patients.name, fmtDateTime(p.paid_at), p.method, fmtINR(p.amount)])} note="Payment history" />
            <Table head={['Bill', 'UHID', 'Patient', 'Balance']} rows={d.outstanding.slice(0, 100).map((b) => [b.bill_no, b.patients.uhid, b.patients.name, fmtINR(b.balance)])} note="Outstanding balances" />
          </Section>
          <Section title="Medicines">
            <Stats items={[['Medicines in master list', d.master.length], ['Different medicines prescribed in range', derived.medRows.length]]} />
            {derived.medRows.some(([, v]) => v.billed > 0)
              ? <Table head={['Medicine', 'Times prescribed', 'Amount billed (older prescriptions)']} rows={derived.medRows.map(([n, v]) => [n, String(v.count), fmtINR(v.billed)])} />
              : <Table head={['Medicine', 'Times prescribed']} rows={derived.medRows.map(([n, v]) => [n, String(v.count)])} />}
          </Section>
        </div>
      )}
    </div>
  )
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="card space-y-4 p-5"><h2 className="font-semibold">{title}</h2>{children}</section>
const Stats = ({ items }: { items: [string, string | number][] }) => <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map(([k, v]) => <div key={k} className="rounded-lg bg-surface p-3"><p className="text-xs text-ink-soft">{k}</p><p className="text-xl font-bold tabular-nums">{v}</p></div>)}</div>
function Table({ head, rows, note }: { head: string[]; rows: string[][]; note?: string }) {
  return (
    <div>{note && <p className="mb-1 text-xs font-medium text-ink-soft">{note}</p>}
      {rows.length === 0 ? <p className="text-sm text-ink-faint">No records in this range.</p> : (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-ink-soft"><tr>{head.map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-brand-100">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="py-1.5 pr-4">{c}</td>)}</tr>)}</tbody></table></div>)}</div>
  )
}
function TwoTables({ a, b }: { a: [string, string, [string, string | number][]]; b: [string, string, [string, string | number][]] }) {
  return <div className="grid gap-4 md:grid-cols-2">{[a, b].map(([h1, h2, rows]) => <Table key={h1} head={[h1, h2]} rows={rows.map(([x, y]) => [x, String(y)])} />)}</div>
}

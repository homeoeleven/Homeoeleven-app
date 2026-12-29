import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Archive, CalendarPlus, CreditCard, MessageCircle, Pencil, Stethoscope } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Badge, Confirm, Empty, PageHeader, Spinner, payTone } from '../components/ui'
import { useToast } from '../components/Toast'
import ChangeHistory from '../components/ChangeHistory'
import Documents from '../components/Documents'
import { fmtDate, fmtDateTime, fmtDay, fmtINR } from '../lib/format'
import { patientAge, whatsappLink } from '../lib/util'
import { toaLabel } from '../lib/clinical'
import type { Bill, DbRxItem, Patient, Payment } from '../lib/types'

interface Consult {
  id: string; consultation_no: string; consulted_at: string; status: string; visit_type: 'first' | 'follow_up'; present_complaints: string | null; follow_up_date: string | null
  diagnoses: { id: string; diagnosis_text: string }[]
  prescriptions: { id: string; prescription_no: string; prescription_items: DbRxItem[] }[]
  bills: (Bill & { payments: Payment[] })[]
}
interface Follow { id: string; due_date: string; status: string; notes: string | null }
const TABS = ['Visits', 'Prescriptions', 'Billing', 'Follow-ups', 'Documents', 'Change history'] as const

export default function PatientProfile() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const [p, setP] = useState<Patient | null | undefined>(undefined)
  const [visits, setVisits] = useState<Consult[]>([])
  const [follow, setFollow] = useState<Follow[]>([])
  const [tab, setTab] = useState<(typeof TABS)[number]>('Visits')
  const [archive, setArchive] = useState(false)
  const [newestFirst, setNewestFirst] = useState(false)

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('patients').select('*').eq('id', id!).maybeSingle(),
      supabase.from('consultations').select('id,consultation_no,consulted_at,status,visit_type,present_complaints,follow_up_date,diagnoses(id,diagnosis_text),prescriptions(id,prescription_no,prescription_items(*)),bills(*,payments(*))').eq('patient_id', id!).eq('is_archived', false).order('consulted_at', { ascending: true }),
      supabase.from('follow_ups').select('id,due_date,status,notes').eq('patient_id', id!).order('due_date', { ascending: false }),
    ])
    setP(a.data as Patient | null); setVisits((b.data as unknown as Consult[]) ?? []); setFollow((c.data as Follow[]) ?? [])
  }, [id])
  useEffect(() => { load() }, [load])

  const doArchive = async () => {
    const { error } = await supabase.from('patients').update({ is_archived: true, archived_at: new Date().toISOString() }).eq('id', id!)
    if (error) return toast('error', 'Could not archive the patient.')
    toast('success', 'Patient archived. Their records are kept.'); nav('/patients')
  }

  if (p === undefined) return <Spinner />
  if (!p) return <div className="py-16 text-center"><p className="font-medium">Patient not found</p><Link to="/patients" className="btn-secondary mt-4">Back to patients</Link></div>
  const allBills = visits.flatMap((v) => v.bills.map((b) => ({ ...b, visit: v })))
  const outstanding = allBills.reduce((s, b) => s + Number(b.balance), 0)

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title={p.name} sub={`${p.uhid}${p.is_archived ? ' · Archived' : ''}`}>
        <Link to={`/consultations/new?patient=${p.id}`} className="btn-primary"><Stethoscope className="h-4 w-4" />New consultation</Link>
        {visits.length > 0 && <Link to={`/consultations/new?patient=${p.id}&followup=1`} className="btn-secondary"><CalendarPlus className="h-4 w-4" />Follow-up</Link>}
        <Link to={`/patients/${p.id}/card`} className="btn-secondary"><CreditCard className="h-4 w-4" />UHID card</Link>
        <a href={whatsappLink(p.country_code, p.phone)} target="_blank" rel="noreferrer" className="btn-secondary"><MessageCircle className="h-4 w-4" />WhatsApp</a>
        <Link to={`/patients/${p.id}/edit`} className="btn-secondary"><Pencil className="h-4 w-4" />Edit</Link>
        {!p.is_archived && <button className="btn-secondary" onClick={() => setArchive(true)}><Archive className="h-4 w-4" />Archive</button>}
      </PageHeader>

      <section className="card mb-6 grid gap-x-8 gap-y-3 p-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {[['Age', patientAge(p)], ['Date of birth', p.date_of_birth ? fmtDay(p.date_of_birth) : 'Not recorded'], ['Sex', p.sex], ['Phone', `${p.country_code} ${p.phone}`], ['Email', p.email || '—'], ['Occupation', p.occupation || '—'], ['Marital status', p.marital_status || '—'], ['Religion', p.religion || '—'], ['Registered', fmtDateTime(p.registered_at)], ['Outstanding balance', fmtINR(outstanding)]].map(([k, v]) => (
          <div key={k}><p className="text-xs text-ink-faint">{k}</p><p className="font-medium">{v}</p></div>
        ))}
        <div className="sm:col-span-2 lg:col-span-3"><p className="text-xs text-ink-faint">Address</p><p className="whitespace-pre-line font-medium">{p.address || '—'}</p></div>
      </section>

      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-brand-100" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-ink-soft hover:text-ink'}`}>{t}</button>)}
      </div>

      <div className="card">
        {tab === 'Visits' && (visits.length === 0 ? <Empty title="No consultations yet" hint="Start a new consultation to record the first visit." /> : (
          <div>
            <div className="flex items-center justify-between border-b border-brand-100 px-5 py-3 text-sm">
              <span className="text-ink-soft">{visits.length} consultation{visits.length === 1 ? '' : 's'}, each saved as its own record</span>
              <button className="btn-ghost px-3 py-1.5" onClick={() => setNewestFirst((v) => !v)}>{newestFirst ? 'Showing newest first' : 'Showing oldest first'}</button>
            </div>
            <ol className="divide-y divide-brand-100">
              {(newestFirst ? [...visits].reverse() : visits).map((v) => {
                const meds = v.prescriptions.flatMap((r) => r.prescription_items).sort((x, y) => x.serial_no - y.serial_no)
                return (
                  <li key={v.id} className="px-5 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">Consultation – {fmtDate(v.consulted_at)}</h3>
                        <Badge tone={v.visit_type === 'first' ? 'blue' : 'gray'}>{v.visit_type === 'first' ? 'First consultation' : 'Follow-up'}</Badge>{v.status === 'draft' && <Badge tone="amber">Draft</Badge>}</div>
                      <Link className="btn-secondary px-3 py-1.5" to={`/consultations/${v.id}/view`}>View full details</Link>
                    </div>
                    <p className="mt-2 text-sm"><span className="text-ink-faint">Diagnosis: </span><span className="font-medium">{v.diagnoses.map((d) => d.diagnosis_text).join('; ') || 'Not recorded'}</span></p>
                    <p className="mt-2 text-sm text-ink-faint">Medicines:</p>
                    {meds.length === 0 ? <p className="text-sm text-ink-soft">None prescribed.</p> : (
                      <ul className="mt-1 space-y-1 text-sm">{meds.map((m) => (
                        <li key={m.id} className="rounded-lg bg-surface px-3 py-2"><span className="font-medium">{m.medicine_name}{m.potency ? ` – ${m.potency}` : ''}</span>
                          <span className="text-ink-soft">{[m.quantity_dose && `Dose: ${m.quantity_dose}`, m.dosage_form, toaLabel(m.time_of_administration ?? m.meal_timing), m.instructions && `Instructions: ${m.instructions}`].filter(Boolean).map((x) => ` · ${x}`).join('')}</span></li>))}</ul>)}
                  </li>
                )
              })}
            </ol>
          </div>
        ))}

        {tab === 'Prescriptions' && (() => {
          const rx = visits.flatMap((v) => v.prescriptions.filter((r) => r.prescription_items.length).map((r) => ({ r, v })))
          return rx.length === 0 ? <Empty title="No prescriptions yet" /> : (
            <ul className="divide-y divide-brand-100">{rx.map(({ r, v }) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                <div><p className="font-medium">{r.prescription_no} · {fmtDate(v.consulted_at)}</p><p className="text-sm text-ink-soft">{r.prescription_items.map((i) => i.medicine_name).join(', ')}</p></div>
                <Link to={`/prescriptions/${r.id}`} className="btn-secondary px-3 py-1.5">View</Link>
              </li>))}</ul>)
        })()}

        {tab === 'Billing' && (allBills.length === 0 ? <Empty title="No bills yet" hint="A bill is created when a consultation is finalised." /> : (
          <ul className="divide-y divide-brand-100">{allBills.map((b) => (
            <li key={b.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><p className="font-medium">{b.bill_no} · {fmtDate(b.visit.consulted_at)}</p><p className="text-sm text-ink-soft">Total {fmtINR(b.final_total)} · Paid {fmtINR(b.amount_paid)} · Balance {fmtINR(b.balance)}</p></div>
                <div className="flex items-center gap-2"><Badge tone={payTone(b.payment_status)}>{b.payment_status}</Badge><Link to={`/billing/${b.id}`} className="btn-secondary px-3 py-1.5">Open</Link></div>
              </div>
              {b.payments.length > 0 && <p className="mt-2 text-xs text-ink-soft">Payments: {b.payments.map((x) => `${fmtDate(x.paid_at)} ${fmtINR(x.amount)} ${x.method}`).join(' · ')}</p>}
            </li>))}</ul>
        ))}

        {tab === 'Follow-ups' && (follow.length === 0 ? <Empty title="No follow-ups" /> : (
          <ul className="divide-y divide-brand-100">{follow.map((f) => <li key={f.id} className="flex items-center justify-between px-5 py-3 text-sm"><span>{fmtDay(f.due_date)}{f.notes ? ` · ${f.notes}` : ''}</span><Badge tone={f.status === 'Completed' ? 'green' : f.status === 'Cancelled' ? 'gray' : 'blue'}>{f.status}</Badge></li>)}</ul>
        ))}

        {tab === 'Documents' && <Documents patientId={p.id} visits={visits.map((v) => ({ id: v.id, label: `${v.consultation_no} · ${fmtDate(v.consulted_at)}` }))} />}
        {tab === 'Change history' && <div className="p-5"><ChangeHistory type="patients" id={p.id} /></div>}
      </div>

      {archive && <Confirm title="Archive this patient?" text="The patient is hidden from lists but all consultations, prescriptions and bills are kept. You can restore them later." confirmLabel="Archive" onConfirm={doArchive} onCancel={() => setArchive(false)} />}
    </div>
  )
}

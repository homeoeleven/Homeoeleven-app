import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarPlus, FilePen, Printer, Receipt } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Badge, PageHeader, Spinner, payTone } from '../components/ui'
import { fmtDate, fmtDateTime, fmtDay, fmtINR } from '../lib/format'
import { patientAge } from '../lib/util'
import { CLINICAL_FIELDS, FOLLOWUP_EXCLUDED, GPE_FIELDS, PHYSICAL_GENERAL, VITAL_TEXT, toaLabel } from '../lib/clinical'
import type { Bill, DbRxItem, Patient } from '../lib/types'

type Row = Record<string, any> & { patients: Patient; diagnoses: { diagnosis_text: string }[]; prescriptions: { id: string; prescription_no: string; notes: string | null; prescription_items: DbRxItem[] }[]; bills: Bill[] } // eslint-disable-line @typescript-eslint/no-explicit-any

const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="card mb-5 p-5"><h2 className="mb-3 font-semibold">{title}</h2>{children}</section>
const Text = ({ label, v }: { label: string; v: unknown }) => <div><p className="text-xs text-ink-faint">{label}</p><p className="whitespace-pre-line text-sm font-medium">{v ? String(v) : '—'}</p></div>

/** Complete, read-only record of one visit. */
export default function ConsultationView() {
  const { id } = useParams()
  const [c, setC] = useState<Row | null | undefined>(undefined)
  useEffect(() => {
    supabase.from('consultations').select('*,patients(*),diagnoses(diagnosis_text),prescriptions(id,prescription_no,notes,prescription_items(*)),bills(*)').eq('id', id!).maybeSingle().then(({ data }) => setC(data as Row | null))
  }, [id])
  if (c === undefined) return <Spinner />
  if (!c) return <p>Consultation not found.</p>
  const p = c.patients
  const rx = c.prescriptions[0]
  const items = [...(rx?.prescription_items ?? [])].sort((a, b) => a.serial_no - b.serial_no)
  const bill = c.bills[0]
  const clinical = CLINICAL_FIELDS.filter(([k]) => c[k])
  const legacy = [c.symptoms && `Symptoms: ${c.symptoms}`, c.symptom_duration && `Duration: ${c.symptom_duration}`].filter(Boolean).join('\n')

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={`Consultation – ${fmtDate(c.consulted_at)}`} sub={`${p.name} · ${p.uhid} · ${patientAge(p)} · ${p.sex} · ${c.consultation_no}`}>
        <Badge tone={c.visit_type === 'first' ? 'blue' : 'gray'}>{c.visit_type === 'first' ? 'First consultation' : 'Follow-up'}</Badge>
        {c.status === 'draft' && <Badge tone="amber">Draft</Badge>}
        <Link to={`/consultations/${c.id}`} className="btn-secondary"><FilePen className="h-4 w-4" />Edit / correct</Link>
        <Link to={`/consultations/new?patient=${p.id}&followup=1`} className="btn-primary"><CalendarPlus className="h-4 w-4" />Follow-up</Link>
      </PageHeader>
      <p className="mb-5 text-sm text-ink-soft">Recorded {fmtDateTime(c.consulted_at)} · <Link className="text-brand-600 hover:underline" to={`/patients/${p.id}`}>Open patient</Link></p>

      {(clinical.length > 0 || legacy) && (
        <Block title={c.visit_type === 'follow_up' && !FOLLOWUP_EXCLUDED.some((k) => c[k]) ? 'Present Complaints' : 'Clinical details'}><div className="grid gap-4 md:grid-cols-2">
          {clinical.map(([k, l]) => <Text key={k} label={l} v={c[k]} />)}{legacy && <Text label="From the earlier version of this record" v={legacy} />}</div></Block>
      )}
      <Block title="Generals">
        <h3 className="mb-2 text-sm font-semibold text-brand-700">Physical General</h3>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">{PHYSICAL_GENERAL.map(([k, l]) => <Text key={k} label={l} v={c[k]} />)}</div>
        <h3 className="mb-2 mt-5 text-sm font-semibold text-brand-700">Mental General</h3><Text label="Mental General" v={c.mental_general} />
      </Block>
      <Block title="General Physical Examination"><div className="grid grid-cols-2 gap-4 md:grid-cols-3">{GPE_FIELDS.map(([k, l]) => <Text key={k} label={l} v={c[k]} />)}</div></Block>
      <Block title="Vitals"><div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {VITAL_TEXT.map(([k, l]) => <Text key={k} label={l} v={c[k]} />)}
        <Text label="Height (cm)" v={c.height_cm != null ? Number(c.height_cm) : ''} /><Text label="Weight (kg)" v={c.weight_kg != null ? Number(c.weight_kg) : ''} /><Text label="BMI (kg/m²)" v={c.bmi != null ? Number(c.bmi).toFixed(2) : ''} /></div></Block>
      <Block title="Examination"><Text label="Examination" v={c.examination} /></Block>
      <Block title="Investigation"><Text label="Investigation" v={c.investigation} /></Block>
      <Block title="Doctor’s Observations"><Text label="Doctor’s Observations" v={c.doctors_observations} /></Block>
      <Block title="Diagnosis">{c.diagnoses.length ? <ul className="list-inside list-disc text-sm font-medium">{c.diagnoses.map((d, i) => <li key={i}>{d.diagnosis_text}</li>)}</ul> : <p className="text-sm text-ink-soft">No diagnosis recorded.</p>}</Block>

      <Block title="Prescription">
        {items.length === 0 ? <p className="text-sm text-ink-soft">No medicines prescribed.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-soft"><tr><th className="py-2 pr-3">#</th><th className="pr-3">Medicine</th><th className="pr-3">Potency</th><th className="pr-3">Quantity / Dose</th><th className="pr-3">Dosage form</th><th className="pr-3">Time of Administration</th><th>Instructions</th></tr></thead>
            <tbody className="divide-y divide-brand-100">{items.map((i) => (
              <tr key={i.id} className="align-top"><td className="py-2 pr-3">{i.serial_no}</td><td className="pr-3 font-medium">{i.medicine_name}</td><td className="pr-3">{i.potency ?? '—'}</td><td className="pr-3">{i.quantity_dose ?? '—'}</td><td className="pr-3">{i.dosage_form ?? '—'}</td><td className="pr-3">{toaLabel(i.time_of_administration ?? i.meal_timing) || '—'}</td><td>{i.instructions ?? '—'}</td></tr>))}</tbody></table></div>)}
        {rx?.notes && <p className="mt-3 text-sm"><span className="text-ink-faint">Notes: </span>{rx.notes}</p>}
        {rx && items.length > 0 && <Link to={`/prescriptions/${rx.id}`} className="btn-secondary mt-4"><Printer className="h-4 w-4" />Print / download prescription</Link>}
      </Block>

      <Block title="Billing">
        {!bill ? <p className="text-sm text-ink-soft">No bill yet. A bill is created when the consultation is saved as final.</p> : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Text label="Consultation fee" v={fmtINR(bill.consultation_fee)} /><Text label="Medicine charges" v={fmtINR(bill.medicine_charges)} /><Text label="Additional charges" v={fmtINR(bill.additional_charges)} /><Text label="Discount" v={fmtINR(bill.discount)} />
              <Text label="Total" v={fmtINR(bill.final_total)} /><Text label="Paid" v={fmtINR(bill.amount_paid)} /><Text label="Balance" v={fmtINR(bill.balance)} />
              <div><p className="text-xs text-ink-faint">Status</p><Badge tone={payTone(bill.payment_status)}>{bill.payment_status}</Badge></div>
            </div>
            <Link to={`/billing/${bill.id}`} className="btn-secondary mt-4"><Receipt className="h-4 w-4" />Open bill, payments and receipt</Link>
          </>
        )}
      </Block>
      {c.follow_up_date && <p className="mb-8 text-sm text-ink-soft">Follow-up reminder: <span className="font-medium text-ink">{fmtDay(c.follow_up_date)}</span></p>}
    </div>
  )
}

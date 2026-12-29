import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Loader2, Plus, Printer, Receipt, Trash2, Eye } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Badge, Confirm, Field, PageHeader, Spinner } from '../components/ui'
import { MedicineSelect, PatientSearchList } from '../components/Pickers'
import ChangeHistory from '../components/ChangeHistory'
import { useToast } from '../components/Toast'
import { optionLabels, useClinic } from '../auth/ClinicContext'
import { fmtDate, fmtINR } from '../lib/format'
import { fromIstInput, money2, patientAge, toIstInput } from '../lib/util'
import { FOLLOWUP_EXCLUDED, GPE_FIELDS, HEIGHT_RANGE, PHYSICAL_GENERAL, TEXT_KEYS, TOA, VITAL_TEXT, WEIGHT_RANGE, calcBmi, toaLabel, type TextKey } from '../lib/clinical'
import type { DbRxItem, Medicine, Patient, RxItem } from '../lib/types'

type F = Record<TextKey, string> & { consulted_at: string; follow_up_date: string; height_cm: string; weight_kg: string }
const emptyF = (): F => ({ ...(Object.fromEntries(TEXT_KEYS.map((k) => [k, ''])) as Record<TextKey, string>), consulted_at: toIstInput(), follow_up_date: '', height_cm: '', weight_kg: '' })
const blankItem = (): RxItem => ({ key: crypto.randomUUID(), medicine_id: null, medicine_name: '', potency: '', quantity_dose: '', dosage_form: '', time_of_administration: '', instructions: '' })

const Section = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <section className="card mb-5 p-5"><h2 className="font-semibold">{title}</h2>{hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}<div className="mt-4 space-y-4">{children}</div></section>
)

export default function ConsultationEditor() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { clinic, options } = useClinic()
  const [patient, setPatient] = useState<Patient | null>(null)
  const [loading, setLoading] = useState(Boolean(id) || Boolean(sp.get('patient')))
  const [f, setF] = useState<F>(emptyF())
  const [dx, setDx] = useState<string[]>([''])
  const [items, setItems] = useState<RxItem[]>([])
  const [rxNotes, setRxNotes] = useState('')
  const [bill, setBill] = useState({ fee: '', medicine: '0', additional: '0', discount: '0', notes: '' })
  const [meta, setMeta] = useState<{ status: string; no: string; visitType: string; rxId?: string; billId?: string; paid: number; legacy: string }>({ status: 'new', no: '', visitType: '', paid: 0, legacy: '' })
  const [medicines, setMedicines] = useState<Medicine[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmFinal, setConfirmFinal] = useState(false)
  const isFinal = meta.status === 'final'
  const potencies = optionLabels(options, 'potency')
  const forms = optionLabels(options, 'dosage_form')

  useEffect(() => { supabase.from('medicines').select('*').order('name').then(({ data }) => setMedicines((data as Medicine[]) ?? [])) }, [])

  const load = useCallback(async () => {
    if (id) {
      const { data } = await supabase.from('consultations').select('*,patients(*),diagnoses(diagnosis_text),prescriptions(id,notes,prescription_items(*)),bills(*)').eq('id', id).maybeSingle()
      if (!data) { setError('Consultation not found.'); setLoading(false); return }
      const d = data as any // eslint-disable-line @typescript-eslint/no-explicit-any
      setPatient(d.patients)
      const next = emptyF()
      TEXT_KEYS.forEach((k) => { next[k] = d[k] ?? '' })
      next.consulted_at = toIstInput(d.consulted_at); next.follow_up_date = d.follow_up_date ?? ''
      next.height_cm = d.height_cm != null ? String(Number(d.height_cm)) : ''; next.weight_kg = d.weight_kg != null ? String(Number(d.weight_kg)) : ''
      setF(next)
      setDx(d.diagnoses.length ? d.diagnoses.map((x: any) => x.diagnosis_text) : [''])
      const rx = d.prescriptions[0]
      setRxNotes(rx?.notes ?? '')
      setItems((rx?.prescription_items ?? []).sort((a: DbRxItem, b: DbRxItem) => a.serial_no - b.serial_no).map((i: DbRxItem): RxItem => ({ key: i.id, medicine_id: i.medicine_id, medicine_name: i.medicine_name, potency: i.potency ?? '', quantity_dose: i.quantity_dose ?? '', dosage_form: i.dosage_form ?? '', time_of_administration: (i.time_of_administration ?? i.meal_timing ?? '') as RxItem['time_of_administration'], instructions: i.instructions ?? '' })))
      const b = d.bills[0]
      setBill({ fee: b ? String(b.consultation_fee) : String(clinic?.consultation_fee_default ?? 0), medicine: b ? String(b.medicine_charges) : '0', additional: b ? String(b.additional_charges) : '0', discount: b ? String(b.discount) : '0', notes: b?.notes ?? '' })
      setMeta({ status: d.status, no: d.consultation_no, visitType: d.visit_type, rxId: rx?.id, billId: b?.id, paid: b ? Number(b.amount_paid) : 0, legacy: [d.symptoms && `Symptoms: ${d.symptoms}`, d.symptom_duration && `Duration: ${d.symptom_duration}`].filter(Boolean).join('\n') })
    } else if (sp.get('patient')) {
      const { data } = await supabase.from('patients').select('*').eq('id', sp.get('patient')!).maybeSingle()
      setPatient(data as Patient | null)
      setBill((s) => ({ ...s, fee: String(clinic?.consultation_fee_default ?? 0) }))
    }
    setLoading(false)
  }, [id, sp, clinic])
  useEffect(() => { if (clinic) load() }, [load, clinic])

  // Follow-up form: only Present Complaints from Clinical Details. A saved record opens in full form if it is a first visit or already holds any of the other four fields.
  const followupMode = id ? meta.visitType === 'follow_up' && !FOLLOWUP_EXCLUDED.some((k) => f[k]) : sp.get('followup') === '1'

  const set = (k: keyof F) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  const bmi = useMemo(() => calcBmi(f.height_cm, f.weight_kg), [f.height_cm, f.weight_kg])
  const patchItem = (key: string, patch: Partial<RxItem>) => setItems((s) => s.map((i) => (i.key === key ? { ...i, ...patch } : i)))
  const subtotal = money2((Number(bill.fee) || 0) + (Number(bill.medicine) || 0) + (Number(bill.additional) || 0))
  const finalTotal = money2(subtotal - (Number(bill.discount) || 0))

  const validate = (final: boolean): string | null => {
    if (!patient) return 'Choose a patient first.'
    if (!f.consulted_at) return 'Enter the consultation date and time.'
    if (f.height_cm !== '' && !(Number(f.height_cm) >= HEIGHT_RANGE[0] && Number(f.height_cm) <= HEIGHT_RANGE[1])) return `Height must be between ${HEIGHT_RANGE[0]} and ${HEIGHT_RANGE[1]} cm.`
    if (f.weight_kg !== '' && !(Number(f.weight_kg) >= WEIGHT_RANGE[0] && Number(f.weight_kg) <= WEIGHT_RANGE[1])) return `Weight must be between ${WEIGHT_RANGE[0]} and ${WEIGHT_RANGE[1]} kg.`
    if (f.bp && !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(f.bp.trim())) return 'Enter BP like 120/80.'
    if (f.pulse_rate && !/^\d{1,3}$/.test(f.pulse_rate.trim())) return 'Pulse rate must be a number.'
    if (f.respiratory_rate && !/^\d{1,3}$/.test(f.respiratory_rate.trim())) return 'Respiratory rate must be a number.'
    if (f.temperature && !(Number(f.temperature) > 0)) return 'Temperature must be a number.'
    for (const [n, i] of items.entries()) if (!i.medicine_name.trim()) return `Medicine ${n + 1}: choose or enter a medicine.`
    if (final) {
      const hasContent = TEXT_KEYS.some((k) => f[k].trim()) || dx.some((d) => d.trim())
      if (!hasContent) return 'Enter some clinical information or a diagnosis before finalising.'
      if (!(Number(bill.fee) >= 0) || !(Number(bill.medicine) >= 0) || !(Number(bill.additional) >= 0) || !(Number(bill.discount) >= 0)) return 'Charges and discount cannot be negative.'
      if (Number(bill.discount) > subtotal) return 'The discount cannot be more than the subtotal.'
      if (finalTotal < meta.paid) return `The total cannot be lower than the ${fmtINR(meta.paid)} already paid.`
    }
    return null
  }

  const save = async (status: 'draft' | 'final') => {
    setError(null)
    const v = validate(status === 'final')
    if (v) return setError(v)
    setBusy(true)
    const payload = {
      ...Object.fromEntries(TEXT_KEYS.map((k) => [k, f[k].trim()])),
      id: id ?? null, patient_id: patient!.id, status, consulted_at: fromIstInput(f.consulted_at), follow_up_date: f.follow_up_date || null,
      height_cm: f.height_cm === '' ? null : Number(f.height_cm), weight_kg: f.weight_kg === '' ? null : Number(f.weight_kg),
      diagnoses: dx, rx_notes: rxNotes,
      items: items.map((i) => ({ medicine_id: i.medicine_id, medicine_name: i.medicine_name.trim(), potency: i.potency, quantity_dose: i.quantity_dose, dosage_form: i.dosage_form, time_of_administration: i.time_of_administration, instructions: i.instructions })),
      bill: status === 'final' ? { consultation_fee: Number(bill.fee) || 0, medicine_charges: Number(bill.medicine) || 0, additional_charges: Number(bill.additional) || 0, discount: Number(bill.discount) || 0, notes: bill.notes } : null,
    }
    const { data, error: err } = await supabase.rpc('save_consultation', { p: payload })
    setBusy(false); setConfirmFinal(false)
    if (err) return setError('Could not save: ' + err.message)
    toast('success', status === 'final' ? (isFinal ? 'Corrections saved.' : 'Consultation saved. Prescription and bill created.') : 'Draft saved.')
    if (!id) nav(`/consultations/${data}/view`, { replace: true }); else nav(`/consultations/${id}/view`)
  }

  if (loading) return <Spinner />
  if (!patient) {
    return (
      <div className="mx-auto max-w-xl">
        <PageHeader title="New consultation" sub="Search for the patient first." />
        {error && <Alert kind="error">{error}</Alert>}
        <div className="card p-5"><PatientSearchList autoFocus onPick={(p) => nav(`/consultations/new?patient=${p.id}`)} />
          <p className="mt-4 text-sm text-ink-soft">New to the clinic? <Link to="/patients/new" className="font-medium text-brand-600 hover:underline">Register the patient</Link> first.</p></div>
      </div>
    )
  }

  const ta = (k: TextKey, label: string, rows = 3) => <Field label={label}><textarea className="input" rows={rows} value={f[k]} onChange={set(k)} /></Field>
  const title = id ? `Consultation ${meta.no}` : followupMode ? 'Follow-up consultation' : 'New consultation'

  return (
    <div className="mx-auto max-w-7xl pb-24">
      <PageHeader title={title} sub="Clinical decisions and instructions are entered by the doctor only.">
        {meta.status !== 'new' && <Badge tone={isFinal ? 'green' : 'amber'}>{isFinal ? 'Final' : 'Draft'}</Badge>}
        {id && <Link className="btn-secondary" to={`/consultations/${id}/view`}><Eye className="h-4 w-4" />View</Link>}
        {meta.rxId && items.length > 0 && <Link className="btn-secondary" to={`/prescriptions/${meta.rxId}`}><Printer className="h-4 w-4" />Prescription</Link>}
        {meta.billId && <Link className="btn-secondary" to={`/billing/${meta.billId}`}><Receipt className="h-4 w-4" />Bill</Link>}
      </PageHeader>
      {error && <div className="mb-4"><Alert kind="error">{error}</Alert></div>}

      <div className="card mb-5 grid gap-3 p-5 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-ink-faint">Name</p><Link to={`/patients/${patient.id}`} className="font-semibold hover:underline">{patient.name}</Link></div>
        <div><p className="text-xs text-ink-faint">UHID</p><p className="font-medium">{patient.uhid}</p></div>
        <div><p className="text-xs text-ink-faint">Age / Sex</p><p className="font-medium">{patientAge(patient)} / {patient.sex}</p></div>
        <Field label="Consultation date and time (IST)"><input className="input" type="datetime-local" value={f.consulted_at} onChange={set('consulted_at')} /></Field>
      </div>

      {!id && followupMode && <PreviousVisits patientId={patient.id} />}
      {id && meta.visitType === 'follow_up' && <PreviousVisits patientId={patient.id} excludeId={id} />}

      {followupMode && (
        <Section title="Present Complaints" hint="Complaints for this visit.">
          {ta('present_complaints', 'Present Complaints', 4)}
        </Section>
      )}

      {!followupMode && (
        <Section title="Clinical details">
          {meta.legacy && <div className="whitespace-pre-line rounded-lg bg-surface p-3 text-sm text-ink-soft"><p className="mb-1 text-xs font-semibold">From the earlier version of this record (read only)</p>{meta.legacy}</div>}
          {ta('present_complaints', 'Present Complaints', 4)}{ta('ho_presenting_complaints', 'H/O Presenting Complaints', 4)}
          <div className="grid gap-4 md:grid-cols-3">{ta('past_history', 'Past History', 4)}{ta('family_history', 'Family History', 4)}{ta('personal_history', 'Personal History', 4)}</div>
        </Section>
      )}

      <Section title="Generals">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-brand-700">Physical General</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
            {PHYSICAL_GENERAL.map(([k, label]) => <Field key={k} label={label}><textarea className="input" rows={2} value={f[k]} onChange={set(k)} /></Field>)}
          </div>
        </div>
        <div><h3 className="mb-2 text-sm font-semibold text-brand-700">Mental General</h3>{ta('mental_general', 'Mental General', 5)}</div>
      </Section>

      <Section title="General Physical Examination">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {GPE_FIELDS.map(([k, label]) => <Field key={k} label={label}><input className="input" value={f[k]} onChange={set(k)} /></Field>)}
        </div>
      </Section>

      <Section title="Vitals" hint="BMI is calculated automatically from height (cm) and weight (kg).">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {VITAL_TEXT.map(([k, label, ph]) => <Field key={k} label={label}><input className="input" placeholder={ph} value={f[k]} onChange={set(k)} /></Field>)}
          <Field label="Height (cm)"><input className="input" type="number" inputMode="decimal" min={HEIGHT_RANGE[0]} max={HEIGHT_RANGE[1]} step="0.1" value={f.height_cm} onChange={set('height_cm')} /></Field>
          <Field label="Weight (kg)"><input className="input" type="number" inputMode="decimal" min={WEIGHT_RANGE[0]} max={WEIGHT_RANGE[1]} step="0.1" value={f.weight_kg} onChange={set('weight_kg')} /></Field>
          <Field label="BMI (kg/m²)" hint={bmi == null ? 'Enter a valid height and weight.' : undefined}><input className="input bg-brand-50 font-semibold" readOnly value={bmi == null ? '' : bmi.toFixed(2)} aria-label="BMI (calculated)" /></Field>
        </div>
      </Section>

      <Section title="Examination">{ta('examination', 'Examination', 6)}</Section>
      <Section title="Investigation">{ta('investigation', 'Investigation', 5)}</Section>
      <Section title="Doctor’s Observations">{ta('doctors_observations', 'Doctor’s Observations', 6)}</Section>

      <Section title="Diagnosis">
        {dx.map((d, i) => (
          <div key={i} className="flex gap-2"><input className="input" placeholder={`Diagnosis ${i + 1}`} value={d} onChange={(e) => setDx((s) => s.map((x, j) => (j === i ? e.target.value : x)))} />
            {dx.length > 1 && <button className="btn-ghost px-3" onClick={() => setDx((s) => s.filter((_, j) => j !== i))} aria-label="Remove diagnosis"><Trash2 className="h-4 w-4" /></button>}</div>
        ))}
        <button className="btn-secondary" onClick={() => setDx((s) => [...s, ''])}><Plus className="h-4 w-4" />Add diagnosis</button>
      </Section>

      <section className="card mb-5 p-5">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Prescription</h2><button className="btn-primary" onClick={() => setItems((s) => [...s, blankItem()])}><Plus className="h-4 w-4" />Add medicine</button></div>
        <datalist id="potency-list">{potencies.map((p) => <option key={p} value={p} />)}</datalist>
        {items.length === 0 && <p className="rounded-lg bg-surface px-4 py-6 text-center text-sm text-ink-soft">No medicines added.</p>}
        <div className="space-y-3">
          {items.map((i, n) => (
            <div key={i.key} className="rounded-lg border border-brand-100 p-4">
              <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold text-brand-700">{n + 1}. Medicine</p><button className="btn-ghost px-2 py-1 text-red-700" onClick={() => setItems((s) => s.filter((x) => x.key !== i.key))}><Trash2 className="h-4 w-4" />Remove</button></div>
              <div className="grid gap-3 md:grid-cols-6">
                <div className="md:col-span-2"><Field label="Medicine"><MedicineSelect medicines={medicines} value={i.medicine_name} onChange={(m) => patchItem(i.key, { medicine_id: m.id, medicine_name: m.name })} /></Field></div>
                <div className="md:col-span-1"><Field label="Potency"><input className="input" list="potency-list" value={i.potency} onChange={(e) => patchItem(i.key, { potency: e.target.value })} /></Field></div>
                <div className="md:col-span-1"><Field label="Quantity / Dose"><input className="input" value={i.quantity_dose} onChange={(e) => patchItem(i.key, { quantity_dose: e.target.value })} /></Field></div>
                <div className="md:col-span-2"><Field label="Dosage form"><select className="input" value={i.dosage_form} onChange={(e) => patchItem(i.key, { dosage_form: e.target.value })}><option value="">—</option>{[...new Set([...forms, i.dosage_form].filter(Boolean))].map((x) => <option key={x}>{x}</option>)}</select></Field></div>
                <div className="md:col-span-2"><Field label="Time of Administration"><select className="input" value={i.time_of_administration} onChange={(e) => patchItem(i.key, { time_of_administration: e.target.value as RxItem['time_of_administration'] })}><option value="">—</option>{TOA.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}</select></Field></div>
                <div className="md:col-span-4"><Field label="Instructions (optional)"><input className="input" value={i.instructions} onChange={(e) => patchItem(i.key, { instructions: e.target.value })} /></Field></div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4"><Field label="Prescription notes (optional)"><textarea className="input" rows={2} value={rxNotes} onChange={(e) => setRxNotes(e.target.value)} /></Field></div>
      </section>

      <section className="card mb-5 p-5">
        <h2 className="mb-3 font-semibold">Charges</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Consultation fee (₹)"><input className="input" type="number" min="0" step="0.01" value={bill.fee} onChange={(e) => setBill({ ...bill, fee: e.target.value })} /></Field>
          <Field label="Medicine charges (₹)"><input className="input" type="number" min="0" step="0.01" value={bill.medicine} onChange={(e) => setBill({ ...bill, medicine: e.target.value })} /></Field>
          <Field label="Additional charges (₹)"><input className="input" type="number" min="0" step="0.01" value={bill.additional} onChange={(e) => setBill({ ...bill, additional: e.target.value })} /></Field>
          <Field label="Discount (₹)"><input className="input" type="number" min="0" step="0.01" value={bill.discount} onChange={(e) => setBill({ ...bill, discount: e.target.value })} /></Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-50 px-4 py-3 text-sm">
          <span>Subtotal {fmtINR(subtotal)}</span><span className="text-base font-bold">Final total {fmtINR(finalTotal)}</span>
        </div>
        <p className="mt-2 text-xs text-ink-faint">Payments are recorded in Billing. Saving never marks a bill as paid.{meta.paid > 0 ? ` Already paid: ${fmtINR(meta.paid)}.` : ''}</p>
      </section>

      <section className="card mb-5 p-5"><div className="max-w-xs"><Field label="Follow-up date"><input className="input" type="date" value={f.follow_up_date} onChange={set('follow_up_date')} /></Field></div></section>

      {id && <section className="card mb-5 p-5"><h2 className="mb-2 font-semibold">Change history</h2><ChangeHistory type="consultations" id={id} /></section>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-brand-100 bg-white/95 px-4 py-3 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-7xl justify-end gap-2">
          {!isFinal && <button className="btn-secondary" disabled={busy} onClick={() => save('draft')}>Save draft</button>}
          <button className="btn-primary" disabled={busy} onClick={() => (isFinal ? save('final') : setConfirmFinal(true))}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{isFinal ? 'Save corrections' : 'Save consultation'}</button>
        </div>
      </div>
      {confirmFinal && <Confirm title="Save this consultation?" text="This saves the prescription and creates the bill. You can still make corrections later; every change is recorded." confirmLabel="Save" onConfirm={() => save('final')} onCancel={() => setConfirmFinal(false)} />}
    </div>
  )
}

interface PrevRow { id: string; consulted_at: string; diagnoses: { diagnosis_text: string }[]; prescriptions: { prescription_items: DbRxItem[] }[] }
/** Read-only reference list so the doctor can look at earlier visits while entering a new one. Nothing is copied into the form. */
function PreviousVisits({ patientId, excludeId }: { patientId: string; excludeId?: string }) {
  const [rows, setRows] = useState<PrevRow[]>([])
  useEffect(() => {
    let q = supabase.from('consultations').select('id,consulted_at,diagnoses(diagnosis_text),prescriptions(prescription_items(*))').eq('patient_id', patientId).eq('is_archived', false)
    if (excludeId) q = q.neq('id', excludeId)
    q.order('consulted_at', { ascending: false }).limit(10).then(({ data }) => setRows((data as unknown as PrevRow[]) ?? []))
  }, [patientId, excludeId])
  return (
    <details className="card mb-5 p-5">
      <summary className="cursor-pointer font-semibold">Previous consultations (for reference) <span className="font-normal text-ink-soft">· {rows.length}</span></summary>
      {rows.length === 0 ? <p className="mt-3 text-sm text-ink-soft">No earlier consultations.</p> : (
        <ul className="mt-3 divide-y divide-brand-100 text-sm">{rows.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{fmtDate(r.consulted_at)} · {r.diagnoses.map((d) => d.diagnosis_text).join('; ') || 'No diagnosis recorded'}</p>
              <Link to={`/consultations/${r.id}/view`} target="_blank" className="text-brand-600 hover:underline">Open in new tab</Link></div>
            <p className="text-ink-soft">{r.prescriptions.flatMap((x) => x.prescription_items).sort((a, b) => a.serial_no - b.serial_no).map((i) => [i.medicine_name, i.potency, i.quantity_dose, toaLabel(i.time_of_administration ?? i.meal_timing)].filter(Boolean).join(' · ')).join('  |  ') || 'No medicines'}</p>
          </li>))}</ul>)}
    </details>
  )
}

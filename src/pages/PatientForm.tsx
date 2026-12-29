import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Field, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/Toast'
import { useClinic } from '../auth/ClinicContext'
import { COUNTRIES } from '../lib/countries'
import { ageFromDob, fromIstInput, toIstInput } from '../lib/util'
import { MARITAL, RELIGIONS } from '../lib/clinical'
import type { Patient } from '../lib/types'

export default function PatientForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const nav = useNavigate()
  const toast = useToast()
  const { clinic } = useClinic()
  const [loaded, setLoaded] = useState(!editing)
  const [f, setF] = useState({ name: '', dob: '', manualAge: '', useManual: false, sex: 'Male', cc: '+91', phone: '', email: '', address: '', occupation: '', marital: '', religion: '', reg: toIstInput() })
  const [origReg, setOrigReg] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dups, setDups] = useState<Patient[] | null>(null)

  useEffect(() => { if (!editing && clinic) setF((s) => ({ ...s, cc: clinic.default_country_code })) }, [clinic, editing])
  useEffect(() => {
    if (!id) return
    supabase.from('patients').select('*').eq('id', id).maybeSingle().then(({ data }) => {
      const p = data as Patient | null
      if (!p) { setError('Patient not found.'); return setLoaded(true) }
      setF({ name: p.name, dob: p.date_of_birth ?? '', manualAge: p.manual_age_years?.toString() ?? '', useManual: !p.date_of_birth, sex: p.sex, cc: p.country_code, phone: p.phone, email: p.email ?? '', address: p.address ?? '', occupation: p.occupation ?? '', marital: p.marital_status ?? '', religion: p.religion ?? '', reg: toIstInput(p.registered_at) })
      setOrigReg(toIstInput(p.registered_at)); setLoaded(true)
    })
  }, [id])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }))

  const validate = () => {
    if (!f.name.trim()) return 'Enter the name.'
    if (!/^[0-9]{4,15}$/.test(f.phone)) return 'Enter the phone number using digits only (4–15 digits), without the country code.'
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return 'Enter a valid email address or leave it empty.'
    if (!f.useManual && !f.dob) return 'Enter the date of birth, or choose “Date of birth unknown” and enter an approximate age.'
    if (f.dob && f.dob > new Date().toISOString().slice(0, 10)) return 'Date of birth cannot be in the future.'
    if (f.useManual) { const a = Number(f.manualAge); if (!f.manualAge || !Number.isInteger(a) || a < 0 || a > 130) return 'Enter an approximate age between 0 and 130.' }
    if (!f.reg) return 'Enter the registration date and time.'
    return null
  }

  const findDuplicates = async (): Promise<Patient[]> => {
    const found = new Map<string, Patient>()
    const byPhone = await supabase.from('patients').select('*').eq('phone', f.phone).eq('is_archived', false).limit(5)
    ;((byPhone.data as Patient[]) ?? []).forEach((p) => found.set(p.id, p))
    const nm = f.name.trim().replace(/[%_,()*\\]/g, ' ')
    let q = supabase.from('patients').select('*').ilike('name', nm).eq('is_archived', false).limit(5)
    if (f.dob && !f.useManual) q = q.eq('date_of_birth', f.dob)
    ;((await q).data as Patient[] ?? []).forEach((p) => found.set(p.id, p))
    return [...found.values()]
  }

  const save = async (skipDup = false) => {
    setError(null)
    const v = validate()
    if (v) return setError(v)
    setBusy(true)
    if (!editing && !skipDup) {
      const d = await findDuplicates()
      if (d.length) { setDups(d); setBusy(false); return }
    }
    const row = {
      name: f.name.trim(), sex: f.sex, country_code: f.cc, phone: f.phone, email: f.email.trim() || null, address: f.address.trim() || null,
      occupation: f.occupation.trim() || null, marital_status: f.marital || null, religion: f.religion.trim() || null,
      date_of_birth: f.useManual ? null : f.dob, manual_age_years: f.useManual ? Number(f.manualAge) : null, registered_at: fromIstInput(f.reg),
    }
    if (editing) {
      const { error: err } = await supabase.from('patients').update(row).eq('id', id!)
      setBusy(false)
      if (err) return setError('Could not save the changes. ' + err.message)
      toast('success', 'Patient details updated.'); nav(`/patients/${id}`)
    } else {
      const { data, error: err } = await supabase.from('patients').insert(row).select('id,uhid').single()
      setBusy(false)
      if (err || !data) return setError('Could not register the patient. ' + (err?.message ?? ''))
      toast('success', `Patient registered. UHID ${data.uhid}`); nav(`/patients/${data.id}/card`)
    }
  }

  if (!loaded) return <Spinner />
  const regChanged = editing && f.reg !== origReg
  const submit = (e: FormEvent) => { e.preventDefault(); save() }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={editing ? 'Edit patient' : 'Register new patient'} sub={editing ? 'The UHID cannot be changed.' : 'A UHID is generated automatically when you save.'} />
      <form onSubmit={submit} className="card space-y-5 p-6" noValidate>
        {error && <Alert kind="error">{error}</Alert>}
        {dups && (
          <div className="space-y-3 rounded-lg border border-gold-500/50 bg-gold-100/50 p-4 text-sm">
            <p className="font-semibold">Possible existing patient{dups.length > 1 ? 's' : ''} found</p>
            <ul className="space-y-1">{dups.map((d) => <li key={d.id}><Link className="font-medium text-brand-700 hover:underline" to={`/patients/${d.id}`} target="_blank">{d.name}</Link> · {d.uhid} · {d.country_code} {d.phone}{d.date_of_birth ? ` · DOB ${d.date_of_birth}` : ''}</li>)}</ul>
            <p className="text-ink-soft">Records are never merged automatically. Review them, then decide.</p>
            <div className="flex gap-2"><button type="button" className="btn-primary" onClick={() => { setDups(null); save(true) }}>Register as a new patient</button><button type="button" className="btn-secondary" onClick={() => setDups(null)}>Go back</button></div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Name"><input className="input" value={f.name} onChange={set('name')} /></Field></div>
          <Field label="Sex"><select className="input" value={f.sex} onChange={set('sex')}><option>Male</option><option>Female</option><option>Other</option></select></Field>
          <div>
            <Field label={f.useManual ? 'Approximate age (years)' : 'Date of birth'} hint={!f.useManual && f.dob ? `Age: ${ageFromDob(f.dob)}` : f.useManual ? 'Marked as manually entered.' : undefined}>
              {f.useManual ? <input className="input" type="number" min="0" max="130" value={f.manualAge} onChange={set('manualAge')} /> : <input className="input" type="date" max={new Date().toISOString().slice(0, 10)} value={f.dob} onChange={set('dob')} />}
            </Field>
            <label className="mt-1.5 flex items-center gap-2 text-xs text-ink-soft"><input type="checkbox" checked={f.useManual} onChange={(e) => setF((s) => ({ ...s, useManual: e.target.checked }))} />Date of birth unknown</label>
          </div>
          <Field label="Country code"><select className="input" value={f.cc} onChange={set('cc')}>{COUNTRIES.map((c) => <option key={c.iso} value={c.code}>{c.name} ({c.code})</option>)}</select></Field>
          <Field label="Phone number"><input className="input" inputMode="numeric" value={f.phone} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value.replace(/\D/g, '') }))} /></Field>
          <div className="sm:col-span-2"><Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field></div>
          <Field label="Occupation"><input className="input" value={f.occupation} onChange={set('occupation')} /></Field>
          <Field label="Marital status"><select className="input" value={f.marital} onChange={set('marital')}><option value="">—</option>{MARITAL.map((m) => <option key={m}>{m}</option>)}</select></Field>
          <Field label="Religion"><input className="input" list="religion-list" value={f.religion} onChange={set('religion')} /><datalist id="religion-list">{RELIGIONS.map((r) => <option key={r} value={r} />)}</datalist></Field>
          <div className="sm:col-span-2"><Field label="Address"><textarea className="input min-h-[80px]" value={f.address} onChange={set('address')} /></Field></div>
          <div className="sm:col-span-2"><Field label="Registration date and time (IST)" hint={editing ? 'Changing this is recorded in Activity History. The original system timestamp is never overwritten.' : 'Captured automatically. Edit only if the registration happened at a different time.'}>
            <input className="input" type="datetime-local" value={f.reg} onChange={set('reg')} /></Field></div>
        </div>
        {regChanged && <Alert kind="info">The registration date will be changed and logged.</Alert>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? 'Save changes' : 'Register patient'}</button>
        </div>
      </form>
    </div>
  )
}

import { useRef, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { useClinic, type Option } from '../auth/ClinicContext'
import { Alert, Badge, Field, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/Toast'
import { COUNTRIES } from '../lib/countries'

const TABS = ['Doctor', 'Clinic', 'Application', 'Dropdown options', 'Templates'] as const
const s = (v: unknown) => (v == null ? '' : String(v))
const nul = (v: string) => (v.trim() === '' ? null : v.trim())

export default function Settings() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Doctor')
  const { clinic } = useClinic()
  if (!clinic) return <Spinner />
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-brand-100">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-ink-soft'}`}>{t}</button>)}</div>
      {tab === 'Doctor' && <DoctorForm />}
      {tab === 'Clinic' && <ClinicForm />}
      {tab === 'Application' && <AppForm />}
      {tab === 'Dropdown options' && <OptionsManager />}
      {tab === 'Templates' && <Templates />}
    </div>
  )
}

function Save({ busy, children }: { busy: boolean; children: string }) {
  return <button className="btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{children}</button>
}

function DoctorForm() {
  const { doctor, refreshDoctor } = useAuth()
  const toast = useToast()
  const [f, setF] = useState({ full_name: s(doctor?.full_name), qualification: s(doctor?.qualification), registration_number: s(doctor?.registration_number), experience: s(doctor?.experience), phone: s(doctor?.phone) })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (!f.full_name.trim()) return setErr('Enter the doctor’s name.')
    if (f.phone && !/^[0-9+\-\s]{6,20}$/.test(f.phone)) return setErr('Enter a valid contact number.')
    setBusy(true)
    const { error } = await supabase.from('doctor_profiles').update({ full_name: f.full_name.trim(), qualification: nul(f.qualification), registration_number: nul(f.registration_number), experience: nul(f.experience), phone: nul(f.phone) }).eq('id', doctor!.id)
    setBusy(false)
    if (error) return setErr('Could not save the doctor profile.')
    await refreshDoctor(); toast('success', 'Doctor profile saved.')
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-6">{err && <Alert kind="error">{err}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Doctor name"><input className="input" value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Qualification"><input className="input" value={f.qualification} onChange={set('qualification')} /></Field>
        <Field label="Medical registration number"><input className="input" value={f.registration_number} onChange={set('registration_number')} /></Field>
        <Field label="Experience"><input className="input" value={f.experience} onChange={set('experience')} /></Field>
        <Field label="Contact number"><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email address" hint="Login email. Change it in Supabase Authentication."><input className="input" value={doctor?.email ?? ''} disabled /></Field>
      </div>
      <Save busy={busy}>Save doctor profile</Save>
    </form>
  )
}

function ClinicForm() {
  const { clinic, logoUrl, reload } = useClinic()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [f, setF] = useState({ clinic_name: s(clinic?.clinic_name), address: s(clinic?.address), phone: s(clinic?.phone), email: s(clinic?.email), website: s(clinic?.website), timings: s(clinic?.timings) })
  const [busy, setBusy] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value })
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (!f.clinic_name.trim()) return setErr('Enter the clinic name.')
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return setErr('Enter a valid clinic email address.')
    setBusy(true)
    const { error } = await supabase.from('clinic_settings').update({ clinic_name: f.clinic_name.trim(), address: nul(f.address), phone: nul(f.phone), email: nul(f.email), website: nul(f.website), timings: nul(f.timings) }).eq('id', clinic!.id)
    setBusy(false)
    if (error) return setErr('Could not save the clinic information.')
    await reload(); toast('success', 'Clinic information saved.')
  }
  const uploadLogo = async () => {
    setErr(null)
    const x = file.current?.files?.[0]
    if (!x) return setErr('Choose an image file first.')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(x.type)) return setErr('The logo must be a PNG, JPG or WebP image.')
    if (x.size > 2 * 1024 * 1024) return setErr('The logo must be smaller than 2 MB.')
    setLogoBusy(true)
    const path = `logo/${crypto.randomUUID()}-${x.name.replace(/[^\w.\-]+/g, '_')}`
    const up = await supabase.storage.from('clinic-assets').upload(path, x, { contentType: x.type })
    if (up.error) { setLogoBusy(false); return setErr('Upload failed. ' + up.error.message) }
    const { error } = await supabase.from('clinic_settings').update({ logo_path: path }).eq('id', clinic!.id)
    setLogoBusy(false)
    if (error) return setErr('Could not save the logo.')
    if (file.current) file.current.value = ''
    await reload(); toast('success', 'Logo updated.')
  }
  const resetLogo = async () => { await supabase.from('clinic_settings').update({ logo_path: null }).eq('id', clinic!.id); await reload(); toast('success', 'Using the default HOMEO ELEVEN logo.') }
  return (
    <div className="space-y-6">
      <section className="card space-y-3 p-6"><h2 className="font-semibold">Logo</h2>
        <img src={logoUrl} alt="Current logo" className="h-16 w-auto max-w-full object-contain" />
        <div className="flex flex-wrap gap-2"><input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="input w-auto file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm" aria-label="Logo file" />
          <button className="btn-secondary" onClick={uploadLogo} disabled={logoBusy}>{logoBusy && <Loader2 className="h-4 w-4 animate-spin" />}Upload logo</button>
          {clinic?.logo_path && <button className="btn-ghost" onClick={resetLogo}>Use default logo</button>}</div>
        <p className="text-xs text-ink-faint">Used on the UHID card, prescription and receipt. PNG, JPG or WebP, up to 2 MB.</p></section>
      <form onSubmit={submit} className="card space-y-4 p-6">{err && <Alert kind="error">{err}</Alert>}
        <Field label="Clinic name"><input className="input" value={f.clinic_name} onChange={set('clinic_name')} /></Field>
        <Field label="Clinic address"><textarea className="input min-h-[80px]" value={f.address} onChange={set('address')} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contact number"><input className="input" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Clinic email"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Website or social media link"><input className="input" value={f.website} onChange={set('website')} /></Field>
          <Field label="Clinic timings"><input className="input" value={f.timings} onChange={set('timings')} /></Field>
        </div>
        <Save busy={busy}>Save clinic information</Save></form>
    </div>
  )
}

function AppForm() {
  const { clinic, reload } = useClinic()
  const toast = useToast()
  const [f, setF] = useState({ cc: s(clinic?.default_country_code), fee: s(clinic?.consultation_fee_default), idle: s(clinic?.inactivity_minutes) })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    const fee = Number(f.fee || 0), idle = Number(f.idle)
    if (!(fee >= 0)) return setErr('The consultation fee cannot be negative.')
    if (!Number.isInteger(idle) || idle < 0 || idle > 480) return setErr('Inactivity logout must be 0–480 minutes (0 turns it off).')
    setBusy(true)
    const { error } = await supabase.from('clinic_settings').update({ default_country_code: f.cc, consultation_fee_default: fee, inactivity_minutes: idle }).eq('id', clinic!.id)
    setBusy(false)
    if (error) return setErr('Could not save the settings.')
    await reload(); toast('success', 'Application settings saved.')
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-6">{err && <Alert kind="error">{err}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Default country code"><select className="input" value={f.cc} onChange={(e) => setF({ ...f, cc: e.target.value })}>{COUNTRIES.map((c) => <option key={c.iso} value={c.code}>{c.name} ({c.code})</option>)}</select></Field>
        <Field label="Timezone"><input className="input" value="Asia/Kolkata" disabled /></Field>
        <Field label="Currency"><input className="input" value="INR (₹)" disabled /></Field>
        <Field label="Default consultation fee (₹)"><input className="input" type="number" min="0" step="0.01" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></Field>
        <Field label="UHID format" hint="Fixed: H11 = hospital ID, then the year (last two digits), then a number that starts at 11 each year."><input className="input" value="H11-YY-11, H11-YY-12 …" disabled /></Field>
        <Field label="Sign out after inactivity (minutes)" hint="0 turns this off. Takes effect after the next page reload."><input className="input" type="number" min="0" max="480" value={f.idle} onChange={(e) => setF({ ...f, idle: e.target.value })} /></Field>
      </div>
            <Save busy={busy}>Save application settings</Save>
    </form>
  )
}

function OptionsManager() {
  const { options, reload } = useClinic()
  const toast = useToast()
  const [adding, setAdding] = useState<Record<string, string>>({})
  const kinds: [Option['kind'], string][] = [['potency', 'Potency labels'], ['dosage_form', 'Dosage forms'], ['unit', 'Units']]
  const add = async (kind: Option['kind']) => {
    const label = (adding[kind] ?? '').trim()
    if (!label) return
    const max = Math.max(0, ...options.filter((o) => o.kind === kind).map((o) => o.sort_order))
    const { error } = await supabase.from('option_lists').insert({ kind, label, sort_order: max + 1 })
    if (error) return toast('error', error.code === '23505' ? 'That option already exists.' : 'Could not add the option.')
    setAdding({ ...adding, [kind]: '' }); await reload(); toast('success', 'Option added.')
  }
  const toggle = async (o: Option) => { const { error } = await supabase.from('option_lists').update({ is_active: !o.is_active }).eq('id', o.id); if (error) return toast('error', 'Could not update the option.'); reload() }
  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-soft">These are selectable labels only. The software never assigns a potency, form or dose for you.</p>
      {kinds.map(([kind, title]) => (
        <section key={kind} className="card p-5"><h2 className="mb-3 font-semibold">{title}</h2>
          <div className="mb-3 flex flex-wrap gap-2">{options.filter((o) => o.kind === kind).sort((a, b) => a.sort_order - b.sort_order).map((o) => (
            <button key={o.id} onClick={() => toggle(o)} title={o.is_active ? 'Click to hide' : 'Click to show'} className={`rounded-full border px-3 py-1 text-sm ${o.is_active ? 'border-brand-200 bg-brand-50 text-brand-800' : 'border-dashed border-ink-faint text-ink-faint line-through'}`}>{o.label}</button>))}</div>
          <div className="flex gap-2"><input className="input" placeholder="Add new" value={adding[kind] ?? ''} onChange={(e) => setAdding({ ...adding, [kind]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && add(kind)} /><button className="btn-secondary" onClick={() => add(kind)}>Add</button></div>
        </section>))}
      <Badge tone="blue">Click a label to hide or show it in dropdowns.</Badge>
    </div>
  )
}

function Templates() {
  const { clinic, reload } = useClinic()
  const toast = useToast()
  const rx = (clinic?.prescription_template ?? {}) as { footer_note?: string; show_diagnosis?: boolean }
  const rc = (clinic?.receipt_template ?? {}) as { footer_note?: string }
  const [f, setF] = useState({ rxFooter: rx.footer_note ?? '', showDx: rx.show_diagnosis !== false, rcFooter: rc.footer_note ?? '' })
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true)
    const { error } = await supabase.from('clinic_settings').update({ prescription_template: { footer_note: f.rxFooter.trim(), show_diagnosis: f.showDx }, receipt_template: { footer_note: f.rcFooter.trim() } }).eq('id', clinic!.id)
    setBusy(false)
    if (error) return toast('error', 'Could not save the templates.')
    await reload(); toast('success', 'Templates saved.')
  }
  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <Field label="Prescription footer text" hint="Printed at the bottom-left of every prescription."><textarea className="input" rows={2} value={f.rxFooter} onChange={(e) => setF({ ...f, rxFooter: e.target.value })} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.showDx} onChange={(e) => setF({ ...f, showDx: e.target.checked })} />Show diagnosis on the prescription</label>
      <Field label="Receipt footer text" hint="Leave empty for the default line."><textarea className="input" rows={2} value={f.rcFooter} onChange={(e) => setF({ ...f, rcFooter: e.target.value })} /></Field>
      <Save busy={busy}>Save templates</Save>
    </form>
  )
}

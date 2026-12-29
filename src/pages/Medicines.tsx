import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Badge, Confirm, Empty, Field, Modal, PageHeader, Pagination, Spinner, useDebounced } from '../components/ui'
import { useToast } from '../components/Toast'
import { optionLabels, useClinic } from '../auth/ClinicContext'
import { fmtDate, fmtINR } from '../lib/format'
import { safeTerm } from '../lib/util'
import type { Medicine, Variant } from '../lib/types'

const PAGE = 20
type Row = Medicine & { medicine_variants: Variant[] }

export default function Medicines() {
  const toast = useToast()
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [edit, setEdit] = useState<Row | 'new' | null>(null)
  const [variantsFor, setVariantsFor] = useState<Row | null>(null)
  const [toggle, setToggle] = useState<Row | null>(null)
  useEffect(() => setPage(0), [dq, status])

  const load = useCallback(async () => {
    setLoading(true)
    const t = safeTerm(dq)
    let query = supabase.from('medicines').select('*,medicine_variants(*)', { count: 'exact' })
    if (t) query = query.ilike('name', `%${t}%`)
    if (status) query = query.eq('is_active', status === 'active')
    const { data, count } = await query.order('name').range(page * PAGE, page * PAGE + PAGE - 1)
    setRows((data as unknown as Row[]) ?? []); setTotal(count ?? 0); setLoading(false)
  }, [dq, status, page])
  useEffect(() => { load() }, [load])

  const doToggle = async () => {
    if (!toggle) return
    const { error } = await supabase.from('medicines').update({ is_active: !toggle.is_active }).eq('id', toggle.id)
    setToggle(null)
    if (error) return toast('error', 'Could not update the medicine.')
    toast('success', toggle.is_active ? 'Medicine deactivated. Past prescriptions are unchanged.' : 'Medicine activated.'); load()
  }

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Medicines" sub={`${total} in the master list. Prices are never invented; add them as variants.`}>
        <button className="btn-primary" onClick={() => setEdit('new')}><Plus className="h-4 w-4" />Add medicine</button>
      </PageHeader>
      <div className="card">
        <div className="flex flex-wrap gap-3 border-b border-brand-100 p-4">
          <div className="relative min-w-[14rem] flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" /><input className="input pl-9" placeholder="Search medicines by name" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        </div>
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title="No medicines found" /> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead className="text-xs text-ink-soft"><tr><th className="px-4 py-3">ID</th><th className="px-4 py-3">Medicine</th><th className="px-4 py-3">Variants</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Updated</th><th /></tr></thead>
            <tbody className="divide-y divide-brand-100">{rows.map((m) => (
              <tr key={m.id} className="hover:bg-surface">
                <td className="px-4 py-3 font-mono text-xs text-ink-faint">{m.id.slice(0, 8)}</td>
                <td className="px-4 py-3 font-medium">{m.name}</td>
                <td className="px-4 py-3">{m.medicine_variants.length ? m.medicine_variants.map((v) => [v.potency, v.dosage_form, v.price != null ? fmtINR(v.price) : null].filter(Boolean).join(' ')).join(' · ') : <span className="text-ink-faint">None</span>}</td>
                <td className="px-4 py-3"><Badge tone={m.is_active ? 'green' : 'gray'}>{m.is_active ? 'Active' : 'Inactive'}</Badge></td>
                <td className="whitespace-nowrap px-4 py-3">{fmtDate(m.created_at)}</td><td className="whitespace-nowrap px-4 py-3">{fmtDate(m.updated_at)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right"><button className="btn-ghost px-2.5 py-1.5" onClick={() => setVariantsFor(m)}>Variants & prices</button><button className="btn-ghost px-2.5 py-1.5" onClick={() => setEdit(m)}>Edit</button><button className="btn-ghost px-2.5 py-1.5" onClick={() => setToggle(m)}>{m.is_active ? 'Deactivate' : 'Activate'}</button></td>
              </tr>))}</tbody></table></div>)}
        <Pagination page={page} pageSize={PAGE} total={total} onPage={setPage} />
      </div>
      {edit && <MedicineModal row={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load() }} />}
      {variantsFor && <VariantsModal med={variantsFor} onClose={() => { setVariantsFor(null); load() }} />}
      {toggle && <Confirm title={toggle.is_active ? 'Deactivate this medicine?' : 'Activate this medicine?'} text={toggle.is_active ? 'It will no longer appear when creating prescriptions. Past prescriptions and bills keep it.' : 'It will appear again when creating prescriptions.'} confirmLabel={toggle.is_active ? 'Deactivate' : 'Activate'} onConfirm={doToggle} onCancel={() => setToggle(null)} />}
    </div>
  )
}

function MedicineModal({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(row?.name ?? '')
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return setErr('Enter the medicine name.')
    const { error } = row ? await supabase.from('medicines').update({ name: n }).eq('id', row.id) : await supabase.from('medicines').insert({ name: n })
    if (error) return setErr(error.code === '23505' ? 'A medicine with exactly this name already exists.' : 'Could not save. ' + error.message)
    toast('success', row ? 'Medicine updated.' : 'Medicine added.'); onSaved()
  }
  return (
    <Modal title={row ? 'Edit medicine' : 'Add medicine'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">{err && <Alert kind="error">{err}</Alert>}
        <Field label="Medicine name" hint="Saved exactly as typed."><input autoFocus className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary">Save</button></div></form>
    </Modal>
  )
}

function VariantsModal({ med, onClose }: { med: Row; onClose: () => void }) {
  const toast = useToast()
  const { options } = useClinic()
  const [list, setList] = useState<Variant[]>(med.medicine_variants)
  const blank = { id: '', potency: '', dosage_form: '', unit: '', price: '', is_active: true }
  const [f, setF] = useState(blank)
  const [err, setErr] = useState<string | null>(null)
  const reload = async () => { const { data } = await supabase.from('medicine_variants').select('*').eq('medicine_id', med.id).order('created_at'); setList((data as Variant[]) ?? []) }
  const save = async (e: FormEvent) => {
    e.preventDefault(); setErr(null)
    if (f.price !== '' && !(Number(f.price) >= 0)) return setErr('Price cannot be negative.')
    if (!f.potency && !f.dosage_form && !f.unit && f.price === '') return setErr('Enter at least one detail.')
    const row = { medicine_id: med.id, potency: f.potency.trim() || null, dosage_form: f.dosage_form || null, unit: f.unit || null, price: f.price === '' ? null : Number(f.price), is_active: f.is_active }
    const { error } = f.id ? await supabase.from('medicine_variants').update(row).eq('id', f.id) : await supabase.from('medicine_variants').insert(row)
    if (error) return setErr('Could not save. ' + error.message)
    toast('success', 'Saved. Earlier prescriptions and bills keep their original prices.'); setF(blank); reload()
  }
  return (
    <Modal title={`${med.name}: variants and prices`} onClose={onClose} wide>
      <datalist id="pot-opts">{optionLabels(options, 'potency').map((p) => <option key={p} value={p} />)}</datalist>
      {list.length === 0 ? <p className="mb-4 text-sm text-ink-soft">No variants yet.</p> : (
        <ul className="mb-4 divide-y divide-brand-100 rounded-lg border border-brand-100 text-sm">{list.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-2 px-3 py-2"><span>{[v.potency, v.dosage_form, v.unit].filter(Boolean).join(' · ') || 'Unspecified'} · {v.price != null ? fmtINR(v.price) : 'No price'} {!v.is_active && <Badge tone="gray">Inactive</Badge>}</span>
            <button className="btn-ghost px-2 py-1" onClick={() => setF({ id: v.id, potency: v.potency ?? '', dosage_form: v.dosage_form ?? '', unit: v.unit ?? '', price: v.price != null ? String(v.price) : '', is_active: v.is_active })}>Edit</button></li>))}</ul>)}
      <form onSubmit={save} className="space-y-3 rounded-lg bg-surface p-4">
        <p className="text-sm font-semibold">{f.id ? 'Edit variant' : 'Add variant'}</p>{err && <Alert kind="error">{err}</Alert>}
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Potency"><input className="input" list="pot-opts" value={f.potency} onChange={(e) => setF({ ...f, potency: e.target.value })} /></Field>
          <Field label="Dosage form"><select className="input" value={f.dosage_form} onChange={(e) => setF({ ...f, dosage_form: e.target.value })}><option value="">—</option>{optionLabels(options, 'dosage_form').map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Unit"><select className="input" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}><option value="">—</option>{optionLabels(options, 'unit').map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Price (₹)"><input className="input" type="number" min="0" step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_active} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />Active</label>
        <div className="flex justify-end gap-2">{f.id && <button type="button" className="btn-secondary" onClick={() => setF(blank)}>Cancel edit</button>}<button className="btn-primary">{f.id ? 'Save variant' : 'Add variant'}</button></div>
      </form>
    </Modal>
  )
}

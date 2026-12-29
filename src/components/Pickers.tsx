import { useEffect, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { safeTerm } from '../lib/util'
import { useDebounced } from './ui'
import type { Medicine, Patient } from '../lib/types'

export function PatientSearchList({ onPick, autoFocus }: { onPick: (p: Patient) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [rows, setRows] = useState<Patient[]>([])
  useEffect(() => {
    const t = safeTerm(dq)
    if (t.length < 2) { setRows([]); return }
    supabase.from('patients').select('*').eq('is_archived', false)
      .or(`uhid.ilike.%${t}%,name.ilike.%${t}%,phone.ilike.%${t}%,email.ilike.%${t}%`).order('registered_at', { ascending: false }).limit(10)
      .then(({ data }) => setRows((data as Patient[]) ?? []))
  }, [dq])
  return (
    <div>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <input autoFocus={autoFocus} className="input pl-9" placeholder="Search by UHID, name, mobile number or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {q.trim().length >= 2 && (
        <ul className="mt-2 divide-y divide-brand-100 rounded-lg border border-brand-100">
          {rows.length === 0 && <li className="px-3 py-3 text-sm text-ink-soft">No matching patient.</li>}
          {rows.map((p) => (
            <li key={p.id}><button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-brand-50">
              <span className="font-medium">{p.name}</span><span className="text-xs text-ink-soft">{p.uhid} · {p.country_code} {p.phone}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Searchable medicine dropdown (active medicines only). */
export function MedicineSelect({ medicines, value, onChange }: { medicines: Medicine[]; value: string; onChange: (m: Medicine) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const f = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  const list = medicines.filter((m) => m.is_active && m.name.toLowerCase().includes(q.toLowerCase())).slice(0, 50)
  return (
    <div className="relative" ref={ref}>
      <input className="input" placeholder="Search medicine" value={open ? q : value} onFocus={() => { setOpen(true); setQ('') }} onChange={(e) => setQ(e.target.value)} />
      {open && (
        <ul className="absolute z-30 mt-1 max-h-56 w-full min-w-[14rem] overflow-y-auto rounded-lg border border-brand-200 bg-white shadow-lg">
          {list.length === 0 && <li className="px-3 py-2 text-sm text-ink-soft">No active medicine matches.</li>}
          {list.map((m) => <li key={m.id}><button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-brand-50" onClick={() => { onChange(m); setOpen(false) }}>{m.name}</button></li>)}
        </ul>
      )}
    </div>
  )
}

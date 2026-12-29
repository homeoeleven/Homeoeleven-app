import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fmtDateTime } from '../lib/format'

interface Row { id: number; action: string; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; performed_at: string }
const IGNORE = new Set(['updated_at'])

export function changedKeys(o: Record<string, unknown> | null, n: Record<string, unknown> | null) {
  if (!o || !n) return []
  return Object.keys(n).filter((k) => !IGNORE.has(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k]))
}

export default function ChangeHistory({ type, id }: { type: string; id: string }) {
  const [rows, setRows] = useState<Row[]>([])
  useEffect(() => { supabase.from('audit_logs').select('id,action,old_values,new_values,performed_at').eq('record_type', type).eq('record_id', id).order('performed_at', { ascending: false }).limit(50).then(({ data }) => setRows((data as Row[]) ?? [])) }, [type, id])
  if (rows.length === 0) return <p className="text-sm text-ink-soft">No changes recorded yet.</p>
  return (
    <ul className="divide-y divide-brand-100 text-sm">
      {rows.map((r) => (
        <li key={r.id} className="py-2.5">
          <p className="font-medium capitalize">{r.action.replace(/_/g, ' ')} <span className="font-normal text-ink-soft">· {fmtDateTime(r.performed_at)}</span></p>
          {changedKeys(r.old_values, r.new_values).map((k) => (
            <p key={k} className="text-xs text-ink-soft"><span className="font-medium text-ink">{k.replace(/_/g, ' ')}:</span> {String(r.old_values?.[k] ?? '—')} → {String(r.new_values?.[k] ?? '—')}</p>
          ))}
        </li>
      ))}
    </ul>
  )
}

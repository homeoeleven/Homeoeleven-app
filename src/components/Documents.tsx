import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FileText, Loader2, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Alert, Empty, Confirm } from './ui'
import { useToast } from './Toast'
import { fmtDateTime } from '../lib/format'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MAX = 10 * 1024 * 1024
interface Att { id: string; storage_path: string; file_name: string; mime_type: string; size_bytes: number; description: string | null; consultation_id: string | null; uploaded_at: string }

export default function Documents({ patientId, visits }: { patientId: string; visits: { id: string; label: string }[] }) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Att[]>([])
  const [desc, setDesc] = useState('')
  const [cid, setCid] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toArchive, setToArchive] = useState<Att | null>(null)

  const load = useCallback(() => { supabase.from('attachments').select('*').eq('patient_id', patientId).eq('is_archived', false).order('uploaded_at', { ascending: false }).then(({ data }) => setRows((data as Att[]) ?? [])) }, [patientId])
  useEffect(load, [load])

  const upload = async () => {
    setError(null)
    const file = input.current?.files?.[0]
    if (!file) return setError('Choose a file first.')
    if (!TYPES.includes(file.type)) return setError('Only PDF, JPG, PNG or WebP files can be uploaded.')
    if (file.size > MAX) return setError('The file is larger than 10 MB.')
    setBusy(true)
    const path = `patients/${patientId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, '_')}`
    const up = await supabase.storage.from('patient-documents').upload(path, file, { contentType: file.type })
    if (up.error) { setBusy(false); return setError('Upload failed. ' + up.error.message) }
    const { error: e2 } = await supabase.from('attachments').insert({ patient_id: patientId, consultation_id: cid || null, storage_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size, description: desc.trim() || null })
    setBusy(false)
    if (e2) return setError('The file was uploaded but could not be recorded. ' + e2.message)
    toast('success', 'Document uploaded.'); setDesc(''); setCid(''); if (input.current) input.current.value = ''; load()
  }

  const open = async (a: Att) => {
    const { data, error: e } = await supabase.storage.from('patient-documents').createSignedUrl(a.storage_path, 60)   // short-lived link
    if (e || !data) return toast('error', 'Could not open the document.')
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  const archive = async () => {
    if (!toArchive) return
    const { error: e } = await supabase.from('attachments').update({ is_archived: true }).eq('id', toArchive.id)
    setToArchive(null)
    if (e) return toast('error', 'Could not archive the document.')
    toast('success', 'Document archived.'); load()
  }

  return (
    <div>
      <div className="space-y-3 border-b border-brand-100 p-5">
        {error && <Alert kind="error">{error}</Alert>}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="input file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-3 file:py-1 file:text-sm" aria-label="File" />
          <input className="input" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <select className="input" value={cid} onChange={(e) => setCid(e.target.value)} aria-label="Link to consultation"><option value="">Not linked to a visit</option>{visits.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select>
          <button className="btn-primary" onClick={upload} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload</button>
        </div>
        <p className="text-xs text-ink-faint">PDF, JPG, PNG or WebP, up to 10 MB. Files are private.</p>
      </div>
      {rows.length === 0 ? <Empty title="No documents uploaded" /> : (
        <ul className="divide-y divide-brand-100">{rows.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3"><FileText className="h-5 w-5 shrink-0 text-brand-600" /><div className="min-w-0"><p className="truncate font-medium">{a.file_name}</p><p className="text-xs text-ink-soft">{a.description ? `${a.description} · ` : ''}{(a.size_bytes / 1024).toFixed(0)} KB · {fmtDateTime(a.uploaded_at)}</p></div></div>
            <div className="flex gap-2"><button className="btn-secondary px-3 py-1.5" onClick={() => open(a)}><Download className="h-4 w-4" />Open</button><button className="btn-ghost px-3 py-1.5" onClick={() => setToArchive(a)}>Archive</button></div>
          </li>))}</ul>
      )}
      {toArchive && <Confirm title="Archive this document?" text="It will be hidden from this list but kept in storage." confirmLabel="Archive" onConfirm={archive} onCancel={() => setToArchive(null)} />}
    </div>
  )
}

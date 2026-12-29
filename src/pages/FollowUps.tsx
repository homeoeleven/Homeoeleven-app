import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Badge, Empty, Field, Modal, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/Toast'
import { fmtDay } from '../lib/format'
import { istToday, whatsappLink } from '../lib/util'

interface Row { id: string; due_date: string; status: string; notes: string | null; consultation_id: string | null; patients: { id: string; name: string; uhid: string; country_code: string; phone: string } }
const TABS = ['Today', 'Upcoming', 'Overdue', 'Completed'] as const

export default function FollowUps() {
  const toast = useToast()
  const [tab, setTab] = useState<(typeof TABS)[number]>('Today')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [resched, setResched] = useState<Row | null>(null)
  const [date, setDate] = useState('')
  const today = istToday()

  const load = useCallback(async () => {
    setLoading(true)
    let q = supabase.from('follow_ups').select('id,due_date,status,notes,consultation_id,patients!inner(id,name,uhid,country_code,phone)')
    if (tab === 'Today') q = q.eq('status', 'Scheduled').eq('due_date', today)
    if (tab === 'Upcoming') q = q.eq('status', 'Scheduled').gt('due_date', today)
    if (tab === 'Overdue') q = q.eq('status', 'Scheduled').lt('due_date', today)
    if (tab === 'Completed') q = q.in('status', ['Completed', 'Cancelled'])
    const { data } = await q.order('due_date', { ascending: tab === 'Completed' ? false : true }).limit(200)
    setRows((data as unknown as Row[]) ?? []); setLoading(false)
  }, [tab, today])
  useEffect(() => { load() }, [load])

  const setStatus = async (r: Row, status: string) => {
    const { error } = await supabase.from('follow_ups').update({ status }).eq('id', r.id)
    if (error) return toast('error', 'Could not update the follow-up.')
    toast('success', `Follow-up marked ${status.toLowerCase()}.`); load()
  }
  const saveDate = async () => {
    if (!resched || !date) return
    const { error } = await supabase.from('follow_ups').update({ due_date: date }).eq('id', resched.id)
    if (error) return toast('error', 'Could not change the date.')
    toast('success', 'Follow-up date changed.'); setResched(null); load()
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Follow-ups" sub="WhatsApp opens a chat with the patient; nothing is sent until you send it." />
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-brand-100">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`border-b-2 px-4 py-2.5 text-sm font-medium ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-ink-soft'}`}>{t}</button>)}</div>
      <div className="card">
        {loading ? <Spinner /> : rows.length === 0 ? <Empty title={`No ${tab.toLowerCase()} follow-ups`} /> : (
          <ul className="divide-y divide-brand-100">{rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div><Link to={`/patients/${r.patients.id}`} className="font-medium hover:underline">{r.patients.name}</Link><p className="text-sm text-ink-soft">{r.patients.uhid} · Due {fmtDay(r.due_date)} · {r.patients.country_code} {r.patients.phone}</p>
                {tab === 'Completed' && <Badge tone={r.status === 'Completed' ? 'green' : 'gray'}>{r.status}</Badge>}</div>
              <div className="flex flex-wrap gap-2">
                <a className="btn-secondary px-3 py-1.5" href={whatsappLink(r.patients.country_code, r.patients.phone)} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a>
                {r.consultation_id && <Link className="btn-ghost px-3 py-1.5" to={`/consultations/new?patient=${r.patients.id}`}>New visit</Link>}
                {r.status === 'Scheduled' && <>
                  <button className="btn-ghost px-3 py-1.5" onClick={() => { setResched(r); setDate(r.due_date) }}>Reschedule</button>
                  <button className="btn-primary px-3 py-1.5" onClick={() => setStatus(r, 'Completed')}>Complete</button>
                  <button className="btn-ghost px-3 py-1.5" onClick={() => setStatus(r, 'Cancelled')}>Cancel</button></>}
              </div>
            </li>))}</ul>)}
      </div>
      {resched && <Modal title="Change follow-up date" onClose={() => setResched(null)}><Field label="New date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field><div className="mt-4 flex justify-end gap-2"><button className="btn-secondary" onClick={() => setResched(null)}>Cancel</button><button className="btn-primary" onClick={saveDate}>Save date</button></div></Modal>}
    </div>
  )
}

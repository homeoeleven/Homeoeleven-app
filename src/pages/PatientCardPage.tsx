import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { PageHeader, Spinner } from '../components/ui'
import { DocViewer, UhidCard } from '../components/docs'
import type { Patient } from '../lib/types'

export default function PatientCardPage() {
  const { id } = useParams()
  const [p, setP] = useState<Patient | null | undefined>(undefined)
  useEffect(() => { supabase.from('patients').select('*').eq('id', id!).maybeSingle().then(({ data }) => setP(data as Patient | null)) }, [id])
  if (p === undefined) return <Spinner />
  if (!p) return <p>Patient not found.</p>
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="UHID card" sub={`${p.name} · ${p.uhid}`}>
        <Link to={`/patients/${p.id}`} className="btn-secondary">Open patient</Link>
        <Link to={`/consultations/new?patient=${p.id}`} className="btn-primary">New consultation</Link>
      </PageHeader>
      <DocViewer filename={`UHID-${p.uhid}.pdf`} size={{ w: 85.6, h: 54 }}><UhidCard p={p} /></DocViewer>
    </div>
  )
}

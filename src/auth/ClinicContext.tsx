import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export interface Clinic {
  id: string; clinic_name: string; logo_path: string | null; address: string | null; phone: string | null; email: string | null
  website: string | null; timings: string | null; default_country_code: string; timezone: string; currency: string
  uhid_prefix: string; uhid_year_policy: 'registration_year' | 'current_year'; consultation_fee_default: number; inactivity_minutes: number
  prescription_template: Record<string, unknown>; receipt_template: Record<string, unknown>
}
export interface Option { id: string; kind: 'potency' | 'dosage_form' | 'unit'; label: string; sort_order: number; is_active: boolean }

interface Ctx { clinic: Clinic | null; options: Option[]; logoUrl: string; reload: () => Promise<void> }
const C = createContext<Ctx>({ clinic: null, options: [], logoUrl: '/logo.png', reload: async () => {} })
export const useClinic = () => useContext(C)
export const optionLabels = (o: Option[], kind: Option['kind']) => o.filter((x) => x.kind === kind && x.is_active).sort((a, b) => a.sort_order - b.sort_order).map((x) => x.label)

export function ClinicProvider({ children }: { children: ReactNode }) {
  const [clinic, setClinic] = useState<Clinic | null>(null)
  const [options, setOptions] = useState<Option[]>([])
  const [logoUrl, setLogoUrl] = useState('/logo.png')

  const reload = useCallback(async () => {
    const [c, o] = await Promise.all([supabase.from('clinic_settings').select('*').maybeSingle(), supabase.from('option_lists').select('*').order('sort_order')])
    const row = (c.data as Clinic) ?? null
    setClinic(row); setOptions((o.data as Option[]) ?? [])
    if (row?.logo_path) {
      // Downloaded as a blob so the logo is same-origin (works for printing and PDF export).
      const { data } = await supabase.storage.from('clinic-assets').download(row.logo_path)
      setLogoUrl(data ? URL.createObjectURL(data) : '/logo.png')
    } else setLogoUrl('/logo.png')
  }, [])
  useEffect(() => { reload() }, [reload])

  return <C.Provider value={{ clinic, options, logoUrl, reload }}>{children}</C.Provider>
}

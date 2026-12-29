import { useRef, useState, type ReactNode } from 'react'
import { Download, Printer, Loader2 } from 'lucide-react'
import { useClinic } from '../auth/ClinicContext'
import { useAuth } from '../auth/AuthContext'
import { elementToPdf } from '../lib/pdf'
import { fmtDate, fmtDateTime, fmtINR } from '../lib/format'
import { patientAge } from '../lib/util'
import { toaLabel } from '../lib/clinical'
import type { Bill, DbRxItem, Patient, Payment } from '../lib/types'
import { useToast } from './Toast'

/** Preview + Print + Download PDF wrapper. Only .print-area is printed. */
export function DocViewer({ children, filename, size = 'a4' }: { children: ReactNode; filename: string; size?: 'a4' | { w: number; h: number } }) {
  const ref = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const pdf = async () => {
    if (!ref.current) return
    setBusy(true)
    try { await elementToPdf(ref.current, filename, size) } catch { toast('error', 'Could not create the PDF. Try Print and choose “Save as PDF”.') }
    setBusy(false)
  }
  return (
    <div>
      <style>{`@media print { body * { visibility: hidden } .print-area, .print-area * { visibility: visible } .print-area { position: absolute; left: 0; top: 0 } @page { size: ${size === 'a4' ? 'A4' : `${size.w}mm ${size.h}mm`}; margin: 0 } }`}</style>
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => window.print()}><Printer className="h-4 w-4" />Print</button>
        <button className="btn-secondary" onClick={pdf} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Download PDF</button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-brand-100 bg-surface p-3 sm:p-6">
        <div className="print-area mx-auto w-fit bg-white shadow-sm" ref={ref}>{children}</div>
      </div>
    </div>
  )
}

function Letterhead({ title }: { title: string }) {
  const { clinic, logoUrl } = useClinic()
  const lines = [clinic?.address, [clinic?.phone, clinic?.email].filter(Boolean).join('  |  '), clinic?.website, clinic?.timings ? `Timings: ${clinic.timings}` : ''].filter(Boolean)
  return (
    <div className="flex items-start justify-between gap-6 border-b-2 border-brand-600 pb-4">
      <div className="flex items-center gap-4">
        <img src={logoUrl} alt="" className="h-14 w-auto max-w-[220px] object-contain" crossOrigin="anonymous" />
      </div>
      <div className="text-right text-[11px] leading-snug text-ink-soft">
        <p className="text-sm font-bold text-ink">{clinic?.clinic_name}</p>
        {lines.map((l, i) => <p key={i} className="whitespace-pre-line">{l}</p>)}
        <p className="mt-2 text-base font-bold uppercase tracking-wide text-brand-700">{title}</p>
      </div>
    </div>
  )
}

const KV = ({ k, v }: { k: string; v: ReactNode }) => <p><span className="text-ink-faint">{k}: </span><span className="font-medium">{v}</span></p>

export function UhidCard({ p }: { p: Patient }) {
  const { clinic, logoUrl } = useClinic()
  return (
    <div style={{ width: 560, height: 353 }} className="relative flex flex-col overflow-hidden border border-brand-200 bg-white">
      <div className="h-3 bg-gradient-to-r from-brand-600 via-brand-400 to-gold-500" />
      <div className="flex items-center justify-between px-6 pt-4">
        <img src={logoUrl} alt="" className="h-11 w-auto max-w-[240px] object-contain" crossOrigin="anonymous" />
        <p className="max-w-[210px] text-right text-[10px] leading-tight text-ink-soft">{clinic?.clinic_name}</p>
      </div>
      <div className="px-6 pt-3">
        <p className="text-xs text-ink-faint">Unique Hospital ID</p>
        <p className="text-3xl font-bold tracking-wider text-brand-700">{p.uhid}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 px-6 text-[13px]">
        <div className="col-span-2"><KV k="Patient" v={<span className="text-base">{p.name}</span>} /></div>
        <KV k="Age" v={patientAge(p)} /><KV k="Sex" v={p.sex} />
        <KV k="Contact" v={`${p.country_code} ${p.phone}`} /><KV k="Registered" v={fmtDate(p.registered_at)} />
      </div>
      <p className="mt-auto bg-brand-50 px-6 py-2 text-center text-[10px] text-ink-soft">Please carry this card and quote your UHID on every visit.</p>
    </div>
  )
}

export function PrescriptionDoc({ p, items, consultedAt, consultationNo, rxNo, diagnoses, notes, followUp }: { p: Patient; items: DbRxItem[]; consultedAt: string; consultationNo: string; rxNo?: string; diagnoses: string[]; notes?: string | null; followUp?: string | null }) {
  const { doctor } = useAuth()
  const { clinic } = useClinic()
  const tpl = (clinic?.prescription_template ?? {}) as { footer_note?: string; show_diagnosis?: boolean }
  const showDx = tpl.show_diagnosis !== false
  return (
    <div style={{ width: 794, minHeight: 1123 }} className="flex flex-col bg-white p-10 text-[13px]">
      <Letterhead title="Prescription" />
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-brand-50 p-3">
        <KV k="Patient" v={p.name} /><KV k="UHID" v={p.uhid} />
        <KV k="Age / Sex" v={`${patientAge(p)} / ${p.sex}`} /><KV k="Date" v={fmtDateTime(consultedAt)} />
        <KV k="Consultation" v={consultationNo} />{rxNo && <KV k="Prescription" v={rxNo} />}
      </div>
      {showDx && diagnoses.length > 0 && <div className="mt-4"><p className="text-xs font-semibold text-brand-700">Diagnosis</p><p>{diagnoses.join('; ')}</p></div>}
      <table className="mt-5 w-full border-collapse text-left">
        <thead><tr className="bg-brand-600 text-white">{['S.No', 'Medicine', 'Potency', 'Quantity / Dose', 'Dosage Form', 'Time of Administration', 'Instructions'].map((h) => <th key={h} className="px-2 py-1.5 text-xs font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-brand-100 align-top">
              <td className="px-2 py-1.5">{i.serial_no}</td><td className="px-2 py-1.5 font-medium">{i.medicine_name}</td>
              <td className="px-2 py-1.5">{i.potency ?? ''}</td><td className="px-2 py-1.5">{i.quantity_dose ?? ''}</td>
              <td className="px-2 py-1.5">{i.dosage_form ?? ''}</td><td className="px-2 py-1.5">{toaLabel(i.time_of_administration ?? i.meal_timing)}</td>
              <td className="px-2 py-1.5">{i.instructions ?? ''}</td>
            </tr>
          ))}
          {items.length === 0 && <tr><td colSpan={7} className="px-2 py-4 text-center text-ink-faint">No medicines recorded.</td></tr>}
        </tbody>
      </table>
      {notes && <div className="mt-4"><p className="text-xs font-semibold text-brand-700">Notes</p><p className="whitespace-pre-line">{notes}</p></div>}
      {followUp && <p className="mt-4"><span className="font-semibold text-brand-700">Follow-up on: </span>{fmtDate(followUp + 'T00:00:00+05:30')}</p>}
      <div className="mt-auto flex items-end justify-between pt-16">
        <p className="max-w-sm text-[11px] text-ink-faint">{tpl.footer_note}</p>
        <div className="text-right"><div className="mb-1 h-px w-56 bg-ink" />
          <p className="font-semibold">{doctor?.full_name}</p>
          <p className="text-[11px] text-ink-soft">{doctor?.qualification}</p>
          {doctor?.registration_number && <p className="text-[11px] text-ink-soft">Reg. No. {doctor.registration_number}</p>}
        </div>
      </div>
    </div>
  )
}

export function ReceiptDoc({ p, bill, items, payments, consultedAt }: { p: Patient; bill: Bill; items: DbRxItem[]; payments: Payment[]; consultedAt: string }) {
  const { clinic } = useClinic()
  const tpl = (clinic?.receipt_template ?? {}) as { footer_note?: string }
  const hasItemPrices = items.some((i) => num(i.price) > 0)   // old prescriptions only; new ones carry no per-medicine price
  const latest = [...payments].sort((a, b) => +new Date(b.paid_at) - +new Date(a.paid_at))[0]
  return (
    <div style={{ width: 794, minHeight: 1123 }} className="flex flex-col bg-white p-10 text-[13px]">
      <Letterhead title="Receipt" />
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-brand-50 p-3">
        <KV k="Receipt No." v={latest?.receipt_no ?? 'Not yet issued'} /><KV k="Bill No." v={bill.bill_no} />
        <KV k="Patient" v={p.name} /><KV k="UHID" v={p.uhid} />
        <KV k="Consultation date" v={fmtDate(consultedAt)} /><KV k="Bill date" v={fmtDate(bill.created_at)} />
      </div>
      <table className="mt-5 w-full border-collapse text-left">
        <thead><tr className="bg-brand-600 text-white"><th className="px-2 py-1.5 text-xs">Description</th><th className="px-2 py-1.5 text-right text-xs">Amount</th></tr></thead>
        <tbody>
          <tr className="border-b border-brand-100"><td className="px-2 py-1.5">Consultation fee</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.consultation_fee)}</td></tr>
          {items.map((i) => (
            <tr key={i.id} className="border-b border-brand-100"><td className="px-2 py-1.5 pl-6 text-ink-soft">{i.serial_no}. {i.medicine_name}{i.potency ? ` ${i.potency}` : ''}{i.dosage_form ? ` (${i.dosage_form})` : ''}</td><td className="px-2 py-1.5 text-right">{hasItemPrices ? fmtINR(i.price) : ''}</td></tr>
          ))}
          <tr className="border-b border-brand-100"><td className="px-2 py-1.5">Medicine charges</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.medicine_charges)}</td></tr>
          {num(bill.additional_charges) > 0 && <tr className="border-b border-brand-100"><td className="px-2 py-1.5">Additional charges</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.additional_charges)}</td></tr>}
          <tr className="border-b border-brand-100"><td className="px-2 py-1.5">Subtotal</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.subtotal)}</td></tr>
          <tr className="border-b border-brand-100"><td className="px-2 py-1.5">Discount</td><td className="px-2 py-1.5 text-right">− {fmtINR(bill.discount)}</td></tr>
          <tr className="bg-brand-50 font-bold"><td className="px-2 py-2">Total</td><td className="px-2 py-2 text-right">{fmtINR(bill.final_total)}</td></tr>
          <tr><td className="px-2 py-1.5">Amount paid</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.amount_paid)}</td></tr>
          <tr className="font-bold"><td className="px-2 py-1.5">Balance</td><td className="px-2 py-1.5 text-right">{fmtINR(bill.balance)}</td></tr>
        </tbody>
      </table>
      <div className="mt-5"><KV k="Payment status" v={bill.payment_status} /></div>
      {payments.length > 0 && (
        <table className="mt-3 w-full text-left text-xs"><thead><tr className="text-ink-faint"><th className="py-1">Receipt</th><th>Date</th><th>Method</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{payments.map((x) => <tr key={x.id} className="border-t border-brand-100"><td className="py-1">{x.receipt_no}</td><td>{fmtDateTime(x.paid_at)}</td><td>{x.method}</td><td className="text-right">{fmtINR(x.amount)}</td></tr>)}</tbody></table>
      )}
      <p className="mt-auto pt-10 text-center text-[11px] text-ink-faint">{tpl.footer_note || 'This is a computer-generated receipt.'}</p>
    </div>
  )
}
const num = (v: unknown) => Number(v ?? 0)

export interface Patient {
  id: string; uhid: string; name: string; date_of_birth: string | null; manual_age_years: number | null; sex: 'Male' | 'Female' | 'Other'
  country_code: string; phone: string; email: string | null; address: string | null
  occupation: string | null; marital_status: string | null; religion: string | null
  registered_at: string; created_at: string; is_archived: boolean
}
export interface RxItem {
  key: string; medicine_id: string | null; medicine_name: string; potency: string; quantity_dose: string; dosage_form: string
  time_of_administration: '' | 'BF' | 'AF' | 'EMES' | 'HS' | 'STAT'; instructions: string
}
/** Old columns (meal_timing, timings, price) still exist for historical prescriptions. */
export interface DbRxItem { id: string; serial_no: number; medicine_id: string | null; medicine_name: string; potency: string | null; dosage_form: string | null; quantity_dose: string | null; time_of_administration: string | null; meal_timing: 'BF' | 'AF' | null; instructions: string | null; price: number }
export interface Payment { id: string; receipt_no: string; bill_id: string; amount: number; method: 'Cash' | 'UPI' | 'Other'; reference: string | null; notes: string | null; paid_at: string }
export interface Bill {
  id: string; bill_no: string; consultation_id: string; patient_id: string; prescription_id: string | null
  consultation_fee: number; medicine_charges: number; additional_charges: number; discount: number
  subtotal: number; final_total: number; amount_paid: number; balance: number
  payment_status: 'Paid' | 'Partially Paid' | 'Pending'; notes: string | null; created_at: string
}
export interface Medicine { id: string; name: string; is_active: boolean; created_at: string; updated_at: string }
export interface Variant { id: string; medicine_id: string; potency: string | null; dosage_form: string | null; unit: string | null; price: number | null; is_active: boolean }

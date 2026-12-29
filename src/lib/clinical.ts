/** Single source of truth for the consultation form, the detail view and the database field names. */
export const CLINICAL_FIELDS = [
  ['present_complaints', 'Present Complaints'], ['ho_presenting_complaints', 'H/O Presenting Complaints'],
  ['past_history', 'Past History'], ['family_history', 'Family History'], ['personal_history', 'Personal History'],
] as const
/** Clinical Details fields that are NOT part of a follow-up form (Present Complaints is). */
export const FOLLOWUP_EXCLUDED = ['ho_presenting_complaints', 'past_history', 'family_history', 'personal_history'] as const
export const PHYSICAL_GENERAL = [
  ['appetite', 'Appetite'], ['stool', 'Stool'], ['urine', 'Urine'], ['sleep', 'Sleep'], ['dream', 'Dream'], ['menses', 'Menses'],
  ['thirst', 'Thirst'], ['desires_aversions', 'Desires & Aversions'], ['intolerance', 'Intolerance'], ['perspiration', 'Perspiration'],
  ['thermal_reaction', 'Thermal Reaction'], ['discharge', 'Discharge'],
] as const
export const GPE_FIELDS = [
  ['pallor', 'Pallor'], ['cyanosis', 'Cyanosis'], ['clubbing', 'Clubbing'], ['jaundice', 'Jaundice'], ['odema', 'Odema'], ['lymphadenopathy', 'Lymphadenopathy'],
] as const
export const VITAL_TEXT = [['temperature', 'Temperature', 'e.g. 98.6 °F'], ['pulse_rate', 'Pulse Rate', 'per minute'], ['bp', 'BP', 'e.g. 120/80'], ['respiratory_rate', 'Respiratory Rate', 'per minute']] as const

export const TEXT_KEYS = [
  ...CLINICAL_FIELDS.map((x) => x[0]), ...PHYSICAL_GENERAL.map((x) => x[0]), 'mental_general', ...GPE_FIELDS.map((x) => x[0]),
  ...VITAL_TEXT.map((x) => x[0]), 'examination', 'investigation', 'doctors_observations',
] as const
export type TextKey = (typeof TEXT_KEYS)[number]

/** Time of Administration: the code is stored in the database, the label is shown on screen and print. */
export const TOA = [
  { code: 'BF', label: 'Before (BF)' }, { code: 'AF', label: 'After Food (AF)' },
  { code: 'EMES', label: 'EMES (Early Morning Empty Stomach)' }, { code: 'HS', label: 'HS (At Bed Time)' }, { code: 'STAT', label: 'STAT' },
] as const
export const toaLabel = (code?: string | null) => TOA.find((t) => t.code === code)?.label ?? ''

export const MARITAL = ['Single', 'Married', 'Divorced', 'Widowed', 'Separated', 'Other'] as const
export const RELIGIONS = ['Hindu', 'Muslim', 'Christian', 'Sikh', 'Buddhist', 'Jain', 'Other']

export const HEIGHT_RANGE = [30, 272] as const
export const WEIGHT_RANGE = [1, 700] as const

/** BMI = kg / (m x m), rounded to 2 decimals. Returns null when height or weight is missing or invalid. */
export function calcBmi(heightCm: string | number | null | undefined, weightKg: string | number | null | undefined): number | null {
  const h = Number(heightCm), w = Number(weightKg)
  if (heightCm === '' || weightKg === '' || heightCm == null || weightKg == null) return null
  if (!Number.isFinite(h) || !Number.isFinite(w)) return null
  if (h < HEIGHT_RANGE[0] || h > HEIGHT_RANGE[1] || w < WEIGHT_RANGE[0] || w > WEIGHT_RANGE[1]) return null
  return Math.round((w / ((h / 100) * (h / 100))) * 100) / 100
}

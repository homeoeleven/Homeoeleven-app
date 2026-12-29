-- HOMEOELEVEN – core schema. All timestamps are timestamptz (stored as UTC, shown in Asia/Kolkata by the app).
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;


-- Monotonic counters (UHID per year, consultation/bill/receipt numbers). Never decremented => numbers are never reused.
create table public.counters (scope text primary key, last_value bigint not null default 0);

-- Atomic: INSERT .. ON CONFLICT DO UPDATE takes a row lock, so concurrent callers are serialised and can never get the same value.
create or replace function public.next_counter(p_scope text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  insert into public.counters(scope, last_value) values (p_scope, 1)
  on conflict (scope) do update set last_value = public.counters.last_value + 1
  returning last_value into v;
  return v;
end $$;

-- Only the authorised doctor (see 0003) may consume document numbers.
create or replace function public.is_doctor() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return exists (select 1 from public.doctor_profiles d where d.user_id = auth.uid() and d.is_active);
end $$;

-- e.g. CON-2026-00001 (year in the clinic timezone)
create or replace function public.next_doc_no(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare tz text; yr int;
begin
  if not public.is_doctor() then raise exception 'not authorised'; end if;
  select timezone into tz from public.clinic_settings limit 1;
  yr := extract(year from (now() at time zone coalesce(tz, 'Asia/Kolkata')));
  return p_prefix || '-' || yr || '-' || lpad(public.next_counter(p_prefix || '-' || yr)::text, 5, '0');
end $$;

create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Doctor + clinic (exactly one row each) ----------
create table public.doctor_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  full_name text, qualification text, registration_number text, experience text,
  email text, phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index doctor_profiles_single_row on public.doctor_profiles ((true));

create table public.clinic_settings (
  id uuid primary key default gen_random_uuid(),
  clinic_name text not null default 'HOMEOELEVEN – Homoeopathy Healing Centre',
  logo_path text, address text, phone text, email text, website text, timings text,
  default_country_code text not null default '+91',
  timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR',
  uhid_prefix text not null default 'HEO' check (uhid_prefix ~ '^[A-Z0-9]{2,6}$'),
  uhid_year_policy text not null default 'registration_year' check (uhid_year_policy in ('registration_year','current_year')),
  consultation_fee_default numeric(12,2) not null default 0 check (consultation_fee_default >= 0),
  inactivity_minutes integer not null default 30 check (inactivity_minutes between 0 and 480),
  prescription_template jsonb not null default '{}'::jsonb,
  receipt_template jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index clinic_settings_single_row on public.clinic_settings ((true));

-- Configurable dropdown values (potency labels, dosage forms, units). Labels only – nothing is auto-assigned.
create table public.option_lists (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('potency','dosage_form','unit')),
  label text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, label)
);


-- ---------- Patients ----------
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  uhid text not null unique,
  name text not null check (length(btrim(name)) > 0),
  date_of_birth date check (date_of_birth <= current_date),
  manual_age_years integer check (manual_age_years between 0 and 130),
  sex text not null check (sex in ('Male','Female','Other')),
  country_code text not null default '+91',
  phone text not null check (phone ~ '^[0-9]{4,15}$'),
  email text,
  address text,
  registered_at timestamptz not null default now(),  -- displayed registration date/time (editable, audited)
  created_at timestamptz not null default now(),     -- original system timestamp (immutable)
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  is_archived boolean not null default false, archived_at timestamptz,
  constraint patients_age_source check (date_of_birth is not null or manual_age_years is not null)
);
create index patients_phone_idx on public.patients (phone);
create index patients_email_idx on public.patients (lower(email));
create index patients_name_trgm_idx on public.patients using gin (lower(name) gin_trgm_ops);
create index patients_uhid_trgm_idx on public.patients using gin (lower(uhid) gin_trgm_ops);
create index patients_registered_idx on public.patients (registered_at desc);

-- ---------- Medicines ----------
create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index medicines_name_trgm_idx on public.medicines using gin (lower(name) gin_trgm_ops);

create table public.medicine_variants (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines(id) on delete restrict,
  potency text, dosage_form text, unit text,
  price numeric(12,2) check (price >= 0),   -- null = not set; never invented
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index medicine_variants_med_idx on public.medicine_variants (medicine_id);

-- ---------- Consultations ----------
create table public.consultations (
  id uuid primary key default gen_random_uuid(),
  consultation_no text not null unique default public.next_doc_no('CON'),
  patient_id uuid not null references public.patients(id) on delete restrict,
  consulted_at timestamptz not null default now(),
  chief_complaints text, symptoms text, symptom_duration text,
  past_history text, family_history text, clinical_observations text, doctor_notes text,
  follow_up_date date,
  status text not null default 'draft' check (status in ('draft','final')),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index consultations_patient_idx on public.consultations (patient_id, consulted_at desc);
create index consultations_date_idx on public.consultations (consulted_at desc);

create table public.diagnoses (
  id uuid primary key default gen_random_uuid(),
  consultation_id uuid not null references public.consultations(id) on delete restrict,
  diagnosis_text text not null check (length(btrim(diagnosis_text)) > 0),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index diagnoses_consultation_idx on public.diagnoses (consultation_id);

-- ---------- Prescriptions (price/name/potency are snapshots) ----------
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  prescription_no text not null unique default public.next_doc_no('RX'),
  consultation_id uuid not null references public.consultations(id) on delete restrict,
  notes text,
  status text not null default 'draft' check (status in ('draft','final')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index prescriptions_consultation_idx on public.prescriptions (consultation_id);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions(id) on delete restrict,
  serial_no integer not null check (serial_no > 0),
  medicine_id uuid references public.medicines(id) on delete restrict,
  medicine_variant_id uuid references public.medicine_variants(id) on delete restrict,
  medicine_name text not null,             -- snapshot
  potency text, dosage_form text,          -- snapshot
  quantity_dose text,                      -- entered by the doctor only
  timings text[] not null default '{}' check (timings <@ array['Morning','Afternoon','Evening','Night']),
  meal_timing text check (meal_timing in ('BF','AF')),
  instructions text,
  price numeric(12,2) not null default 0 check (price >= 0),  -- price actually used (snapshot)
  created_at timestamptz not null default now(),
  unique (prescription_id, serial_no)
);

-- ---------- Billing ----------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  bill_no text not null unique default public.next_doc_no('BILL'),
  consultation_id uuid not null references public.consultations(id) on delete restrict,
  patient_id uuid not null references public.patients(id) on delete restrict,
  prescription_id uuid references public.prescriptions(id) on delete restrict,
  consultation_fee numeric(12,2) not null default 0 check (consultation_fee >= 0),
  medicine_charges numeric(12,2) not null default 0 check (medicine_charges >= 0),
  additional_charges numeric(12,2) not null default 0 check (additional_charges >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  subtotal numeric(12,2) generated always as (consultation_fee + medicine_charges + additional_charges) stored,
  final_total numeric(12,2) generated always as (consultation_fee + medicine_charges + additional_charges - discount) stored,
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  balance numeric(12,2) generated always as (consultation_fee + medicine_charges + additional_charges - discount - amount_paid) stored,
  payment_status text not null default 'Pending' check (payment_status in ('Paid','Partially Paid','Pending')),
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  constraint bills_discount_le_subtotal check (discount <= consultation_fee + medicine_charges + additional_charges)
);
create index bills_patient_idx on public.bills (patient_id);
create index bills_consultation_idx on public.bills (consultation_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique default public.next_doc_no('RCPT'),
  bill_id uuid not null references public.bills(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('Cash','UPI','Other')),
  reference text, notes text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index payments_bill_idx on public.payments (bill_id);
create index payments_paid_at_idx on public.payments (paid_at desc);

-- ---------- Follow-ups, attachments ----------
create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete restrict,
  consultation_id uuid references public.consultations(id) on delete restrict,
  due_date date not null,
  status text not null default 'Scheduled' check (status in ('Scheduled','Completed','Cancelled')),
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index follow_ups_due_idx on public.follow_ups (due_date) where status = 'Scheduled';

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete restrict,
  consultation_id uuid references public.consultations(id) on delete restrict,
  storage_path text not null unique,
  file_name text not null, mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  description text,
  is_archived boolean not null default false,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid default auth.uid()
);
create index attachments_patient_idx on public.attachments (patient_id);

-- ---------- Audit ----------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  record_type text not null, record_id uuid, action text not null,
  old_values jsonb, new_values jsonb,
  performed_by uuid,
  performed_at timestamptz not null default now()
);
create index audit_logs_record_idx on public.audit_logs (record_type, record_id);
create index audit_logs_time_idx on public.audit_logs (performed_at desc);

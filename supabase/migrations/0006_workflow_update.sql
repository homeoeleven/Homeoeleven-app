-- 0006: client workflow update. Safe to re-run (IF NOT EXISTS / OR REPLACE). Nothing is dropped or deleted here.
-- Medicines, medicine variants, option lists, doctor profile, clinic settings, payments and bills are not touched.

-- ============ 1. UHID: H11-YY-N (e.g. H11-27-11) ============
-- H11 fixed. YY = last two digits of the CURRENT year (clinic timezone). The number starts at 11 for each year,
-- then 12, 13, ... A new year starts a new counter automatically. The counter row is locked by INSERT .. ON CONFLICT,
-- so simultaneous registrations can never receive the same number.
create or replace function public.generate_uhid(p_registered timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare tz text; yr int; n bigint; v_scope text;
begin
  select timezone into tz from public.clinic_settings limit 1;
  tz := coalesce(tz, 'Asia/Kolkata');
  yr := extract(year from (now() at time zone tz));
  v_scope := 'UHID-H11-' || yr;
  insert into public.counters(scope, last_value) values (v_scope, 11)
  on conflict (scope) do update set last_value = public.counters.last_value + 1
  returning last_value into n;
  return 'H11-' || lpad((yr % 100)::text, 2, '0') || '-' || n::text;
end $$;

-- ============ 2. Patients: three new fields (address already exists) ============
alter table public.patients
  add column if not exists occupation text,
  add column if not exists marital_status text check (marital_status in ('Single','Married','Divorced','Widowed','Separated','Other')),
  add column if not exists religion text;

-- ============ 3. Consultations: structured clinical record ============
alter table public.consultations
  add column if not exists visit_type text not null default 'first' check (visit_type in ('first','follow_up')),
  add column if not exists present_complaints text,
  add column if not exists ho_presenting_complaints text,
  add column if not exists personal_history text,
  add column if not exists appetite text, add column if not exists stool text, add column if not exists urine text,
  add column if not exists sleep text, add column if not exists dream text, add column if not exists menses text,
  add column if not exists thirst text, add column if not exists desires_aversions text, add column if not exists intolerance text,
  add column if not exists perspiration text, add column if not exists thermal_reaction text, add column if not exists discharge text,
  add column if not exists mental_general text,
  add column if not exists pallor text, add column if not exists cyanosis text, add column if not exists clubbing text,
  add column if not exists jaundice text, add column if not exists odema text, add column if not exists lymphadenopathy text,
  add column if not exists temperature text, add column if not exists pulse_rate text, add column if not exists bp text, add column if not exists respiratory_rate text,
  add column if not exists height_cm numeric(5,1) check (height_cm between 30 and 272),
  add column if not exists weight_kg numeric(6,2) check (weight_kg between 1 and 700),
  add column if not exists examination text,
  add column if not exists investigation text,
  add column if not exists doctors_observations text;

-- BMI is calculated by the database itself (kg / m^2, 2 decimals), so it can never disagree with height and weight.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='consultations' and column_name='bmi') then
    alter table public.consultations add column bmi numeric(10,2) generated always as (
      case when height_cm is not null and weight_kg is not null
           then round(weight_kg / ((height_cm / 100.0) * (height_cm / 100.0)), 2) end) stored;
  end if;
end $$;

-- Carry old records forward into the matching new fields (old columns are kept as they are).
update public.consultations set
  present_complaints   = coalesce(present_complaints, chief_complaints),
  examination          = coalesce(examination, clinical_observations),
  doctors_observations = coalesce(doctors_observations, doctor_notes)
where present_complaints is null or examination is null or doctors_observations is null;

update public.consultations c set visit_type = case when r.rn = 1 then 'first' else 'follow_up' end
from (select id, row_number() over (partition by patient_id order by consulted_at, created_at) rn from public.consultations) r
where r.id = c.id;

-- ============ 4. Prescription items: Time of Administration ============
-- Stored as a code; the screen shows the label. BF/AF match the old Meal Timing values, so history is preserved.
alter table public.prescription_items
  add column if not exists time_of_administration text check (time_of_administration in ('BF','AF','EMES','HS','STAT'));
update public.prescription_items set time_of_administration = meal_timing where time_of_administration is null and meal_timing is not null;
-- The old meal_timing, timings and price columns stay in the table so historical prescriptions and receipts remain intact.

-- ============ 5. One atomic save for the whole consultation ============
create or replace function public.save_consultation(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  cid uuid := nullif(p->>'id','')::uuid;
  pid uuid := (p->>'patient_id')::uuid;
  st text := coalesce(p->>'status','draft');
  fu date := nullif(p->>'follow_up_date','')::date;
  b jsonb := p->'bill';
  at_ts timestamptz := coalesce(nullif(p->>'consulted_at','')::timestamptz, now());
  rx uuid; bl uuid; it jsonb; dx text; n int := 0; old_status text; vt text;
begin
  if not public.is_doctor() then raise exception 'Not authorised'; end if;
  if st not in ('draft','final') then raise exception 'Invalid status'; end if;

  if cid is null then
    -- the system recognises the first consultation by itself
    vt := case when exists (select 1 from consultations where patient_id = pid) then 'follow_up' else 'first' end;
    insert into consultations(patient_id, consulted_at, status, visit_type) values (pid, at_ts, st, vt) returning id into cid;
  else
    select status into old_status from consultations where id = cid and patient_id = pid for update;
    if not found then raise exception 'Consultation not found'; end if;
    if old_status = 'final' then st := 'final'; end if;   -- a finalised record is corrected, never reverted to draft
  end if;

  update consultations set
    consulted_at = at_ts, status = st, follow_up_date = fu,
    present_complaints = nullif(btrim(p->>'present_complaints'),''), ho_presenting_complaints = nullif(btrim(p->>'ho_presenting_complaints'),''),
    past_history = nullif(btrim(p->>'past_history'),''), family_history = nullif(btrim(p->>'family_history'),''), personal_history = nullif(btrim(p->>'personal_history'),''),
    appetite = nullif(btrim(p->>'appetite'),''), stool = nullif(btrim(p->>'stool'),''), urine = nullif(btrim(p->>'urine'),''),
    sleep = nullif(btrim(p->>'sleep'),''), dream = nullif(btrim(p->>'dream'),''), menses = nullif(btrim(p->>'menses'),''),
    thirst = nullif(btrim(p->>'thirst'),''), desires_aversions = nullif(btrim(p->>'desires_aversions'),''), intolerance = nullif(btrim(p->>'intolerance'),''),
    perspiration = nullif(btrim(p->>'perspiration'),''), thermal_reaction = nullif(btrim(p->>'thermal_reaction'),''), discharge = nullif(btrim(p->>'discharge'),''),
    mental_general = nullif(btrim(p->>'mental_general'),''),
    pallor = nullif(btrim(p->>'pallor'),''), cyanosis = nullif(btrim(p->>'cyanosis'),''), clubbing = nullif(btrim(p->>'clubbing'),''),
    jaundice = nullif(btrim(p->>'jaundice'),''), odema = nullif(btrim(p->>'odema'),''), lymphadenopathy = nullif(btrim(p->>'lymphadenopathy'),''),
    temperature = nullif(btrim(p->>'temperature'),''), pulse_rate = nullif(btrim(p->>'pulse_rate'),''), bp = nullif(btrim(p->>'bp'),''), respiratory_rate = nullif(btrim(p->>'respiratory_rate'),''),
    height_cm = nullif(p->>'height_cm','')::numeric, weight_kg = nullif(p->>'weight_kg','')::numeric,
    examination = nullif(btrim(p->>'examination'),''), investigation = nullif(btrim(p->>'investigation'),''), doctors_observations = nullif(btrim(p->>'doctors_observations'),'')
  where id = cid;

  -- diagnoses (unchanged behaviour)
  delete from diagnoses where consultation_id = cid;
  for dx in select jsonb_array_elements_text(coalesce(p->'diagnoses','[]'::jsonb)) loop
    if btrim(dx) <> '' then
      insert into diagnoses(consultation_id, diagnosis_text, is_primary) values (cid, btrim(dx), n = 0);
      n := n + 1;
    end if;
  end loop;

  -- prescription: medicine, potency, quantity/dose, dosage form, time of administration, instructions
  select id into rx from prescriptions where consultation_id = cid order by created_at limit 1;
  if rx is null and jsonb_array_length(coalesce(p->'items','[]'::jsonb)) > 0 then
    insert into prescriptions(consultation_id, notes, status) values (cid, p->>'rx_notes', st) returning id into rx;
  elsif rx is not null then
    update prescriptions set notes = p->>'rx_notes', status = st where id = rx;
  end if;
  if rx is not null then
    delete from prescription_items where prescription_id = rx;
    n := 0;
    for it in select * from jsonb_array_elements(coalesce(p->'items','[]'::jsonb)) loop
      n := n + 1;
      insert into prescription_items(prescription_id, serial_no, medicine_id, medicine_name, potency, dosage_form, quantity_dose, time_of_administration, instructions, price)
      values (rx, n, nullif(it->>'medicine_id','')::uuid, it->>'medicine_name', nullif(it->>'potency',''), nullif(it->>'dosage_form',''),
        nullif(it->>'quantity_dose',''), nullif(it->>'time_of_administration',''), nullif(it->>'instructions',''), 0);
    end loop;
  end if;

  -- bill: same structure as before. Medicine charges are now entered in the Charges box (items no longer carry prices).
  if st = 'final' and b is not null then
    select id into bl from bills where consultation_id = cid order by created_at limit 1;
    if bl is null then
      insert into bills(consultation_id, patient_id, prescription_id, consultation_fee, medicine_charges, additional_charges, discount, notes)
      values (cid, pid, rx, coalesce(nullif(b->>'consultation_fee','')::numeric,0), coalesce(nullif(b->>'medicine_charges','')::numeric,0),
              coalesce(nullif(b->>'additional_charges','')::numeric,0), coalesce(nullif(b->>'discount','')::numeric,0), b->>'notes');
    else
      update bills set prescription_id = rx, consultation_fee = coalesce(nullif(b->>'consultation_fee','')::numeric,0),
        medicine_charges = coalesce(nullif(b->>'medicine_charges','')::numeric,0),
        additional_charges = coalesce(nullif(b->>'additional_charges','')::numeric,0), discount = coalesce(nullif(b->>'discount','')::numeric,0), notes = b->>'notes'
      where id = bl;
    end if;
  end if;

  -- follow-up reminder (unchanged behaviour)
  if st = 'final' then
    if fu is not null then
      update follow_ups set due_date = fu where consultation_id = cid and status = 'Scheduled';
      if not found then insert into follow_ups(patient_id, consultation_id, due_date) values (pid, cid, fu); end if;
    else
      update follow_ups set status = 'Cancelled' where consultation_id = cid and status = 'Scheduled';
    end if;
  end if;
  return cid;
end $$;

revoke execute on function public.save_consultation(jsonb) from public, anon;
grant execute on function public.save_consultation(jsonb) to authenticated;

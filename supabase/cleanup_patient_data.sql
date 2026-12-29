-- ============================================================================================
-- PATIENT DATA CLEANUP  (destructive, run ONCE, only after the client has approved)
-- Run in Supabase SQL Editor AFTER migration 0006.
-- Deletes ONLY patient-related data. Keeps: the 55 medicines + variants, option lists, doctor profile,
-- clinic settings, audit log history and the storage bucket files.
-- It first copies everything it will delete into a schema called backup_patient_data, and it cancels
-- itself (nothing is deleted) if anything unexpected happens, e.g. the medicine count changes.
-- ============================================================================================
do $$
declare
  med_before int; var_before int; doc_before int; set_before int; opt_before int;
  c_pat int; c_con int; c_dx int; c_rx int; c_it int; c_bill int; c_pay int; c_fu int; c_att int;
  t text;
begin
  select count(*) into med_before from public.medicines;
  select count(*) into var_before from public.medicine_variants;
  select count(*) into doc_before from public.doctor_profiles;
  select count(*) into set_before from public.clinic_settings;
  select count(*) into opt_before from public.option_lists;
  select count(*) into c_pat from public.patients;
  select count(*) into c_con from public.consultations;
  select count(*) into c_dx from public.diagnoses;
  select count(*) into c_rx from public.prescriptions;
  select count(*) into c_it from public.prescription_items;
  select count(*) into c_bill from public.bills;
  select count(*) into c_pay from public.payments;
  select count(*) into c_fu from public.follow_ups;
  select count(*) into c_att from public.attachments;

  raise notice 'Found: patients %, consultations %, diagnoses %, prescriptions %, items %, bills %, payments %, follow-ups %, attachments %',
    c_pat, c_con, c_dx, c_rx, c_it, c_bill, c_pay, c_fu, c_att;
  raise notice 'Kept: medicines %, variants %, doctor profiles %, clinic settings %, option lists %', med_before, var_before, doc_before, set_before, opt_before;

  if c_pat = 0 and c_con = 0 and c_bill = 0 then
    raise notice 'No patient data found. Nothing to delete. Only the UHID counters are reset.';
  else
    -- 1. BACKUP (copies of the rows that are about to be deleted)
    execute 'drop schema if exists backup_patient_data cascade';
    execute 'create schema backup_patient_data';
    foreach t in array array['patients','consultations','diagnoses','prescriptions','prescription_items','bills','payments','follow_ups','attachments'] loop
      execute format('create table backup_patient_data.%I as select * from public.%I', t, t);
      execute format('alter table backup_patient_data.%I enable row level security', t);   -- no policies = not readable through the API
    end loop;

    -- 2. DELETE in dependency order. Audit triggers are paused so the audit log does not receive another copy of the patient data;
    --    the payments protection trigger is paused only for this transaction.
    execute 'alter table public.payments disable trigger payments_immutable';
    foreach t in array array['payments','bills','prescription_items','prescriptions','diagnoses','follow_ups','attachments','consultations','patients'] loop
      execute format('alter table public.%I disable trigger audit_%s', t, t);
    end loop;

    delete from public.payments;
    delete from public.bills;
    delete from public.prescription_items;
    delete from public.prescriptions;
    delete from public.diagnoses;
    delete from public.follow_ups;
    delete from public.attachments;
    delete from public.consultations;
    delete from public.patients;

    foreach t in array array['payments','bills','prescription_items','prescriptions','diagnoses','follow_ups','attachments','consultations','patients'] loop
      execute format('alter table public.%I enable trigger audit_%s', t, t);
    end loop;
    execute 'alter table public.payments enable trigger payments_immutable';
  end if;

  -- 3. Restart the UHID numbering (next patient gets H11-<yy>-11). Document numbers (bill/receipt) keep counting.
  delete from public.counters where scope like 'UHID-%';

  -- 4. SAFETY CHECK: if any protected table changed, the whole script is cancelled and nothing is deleted.
  if (select count(*) from public.medicines) <> med_before or (select count(*) from public.medicine_variants) <> var_before
     or (select count(*) from public.doctor_profiles) <> doc_before or (select count(*) from public.clinic_settings) <> set_before
     or (select count(*) from public.option_lists) <> opt_before then
    raise exception 'Safety check failed: protected data changed. Everything has been rolled back.';
  end if;

  insert into public.audit_logs(record_type, record_id, action, new_values, performed_by)
  values ('patient_data', null, 'cleanup_performed', jsonb_build_object('patients', c_pat, 'consultations', c_con, 'bills', c_bill, 'payments', c_pay, 'backup_schema', 'backup_patient_data'), null);
  raise notice 'DONE. Backup copy is in schema backup_patient_data. Medicines kept: %', med_before;
end $$;

-- Check the result:
select (select count(*) from public.medicines) as medicines_kept,
       (select count(*) from public.patients) as patients_left,
       (select count(*) from public.consultations) as consultations_left;

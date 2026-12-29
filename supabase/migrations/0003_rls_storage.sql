-- ---------- Row Level Security: only the single active doctor may touch clinic data ----------
revoke all on all tables in schema public from anon;

alter table public.counters enable row level security;          -- no policies: reachable only via SECURITY DEFINER functions
alter table public.doctor_profiles enable row level security;

-- Doctor profile: own row only; the row itself is created by the setup script (no client INSERT/DELETE).
create policy doctor_profiles_select on public.doctor_profiles for select to authenticated using (user_id = auth.uid());
create policy doctor_profiles_update on public.doctor_profiles for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, delete on public.doctor_profiles from authenticated;

do $$ declare t text; begin
  foreach t in array array['clinic_settings','option_lists','patients','medicines','medicine_variants','consultations','diagnoses','prescriptions','prescription_items','bills','payments','follow_ups','attachments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_doctor())', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_doctor())', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_doctor()) with check (public.is_doctor())', t||'_upd', t);
  end loop;
  -- Clinical records are never hard-deleted by the app (archive instead). Only editable child rows of a draft may be removed.
  foreach t in array array['prescription_items','diagnoses'] loop
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_doctor())', t||'_del', t);
  end loop;
end $$;

alter table public.audit_logs enable row level security;
create policy audit_logs_sel on public.audit_logs for select to authenticated using (public.is_doctor());
revoke insert, update, delete on public.audit_logs from authenticated;   -- written only by the audit trigger
revoke update, delete on public.payments from authenticated;
revoke delete on public.patients, public.consultations, public.bills, public.medicines, public.medicine_variants, public.prescriptions, public.follow_ups, public.attachments, public.clinic_settings from authenticated;
revoke insert, delete on public.clinic_settings from authenticated;       -- single seeded row, edit only
revoke all on public.counters from authenticated;

-- ---------- Private storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('patient-documents', 'patient-documents', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp']),
  ('clinic-assets',     'clinic-assets',     false, 2097152,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy heo_storage_select on storage.objects for select to authenticated using (bucket_id in ('patient-documents','clinic-assets') and public.is_doctor());
create policy heo_storage_insert on storage.objects for insert to authenticated with check (bucket_id in ('patient-documents','clinic-assets') and public.is_doctor());
create policy heo_storage_update on storage.objects for update to authenticated using (bucket_id in ('patient-documents','clinic-assets') and public.is_doctor());
-- no storage DELETE policy: files are retained.

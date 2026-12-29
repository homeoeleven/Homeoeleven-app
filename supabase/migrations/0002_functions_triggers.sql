-- ---------- UHID generation ----------
create or replace function public.generate_uhid(p_registered timestamptz) returns text
language plpgsql security definer set search_path = public as $$
declare s public.clinic_settings; yr int; n bigint;
begin
  select * into s from public.clinic_settings limit 1;
  if s.uhid_year_policy = 'current_year' then p_registered := now(); end if;
  yr := extract(year from (p_registered at time zone coalesce(s.timezone, 'Asia/Kolkata')));
  n := public.next_counter('UHID-' || yr);
  return coalesce(s.uhid_prefix, 'HEO') || '-' || yr || '-' || lpad(n::text, 4, '0');
end $$;

create or replace function public.patients_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.registered_at := coalesce(new.registered_at, now());
  new.created_at := now();                                  -- clients cannot back-date the system timestamp
  new.uhid := public.generate_uhid(new.registered_at);      -- clients cannot choose a UHID
  return new;
end $$;
create trigger patients_bi before insert on public.patients for each row execute function public.patients_before_insert();

create or replace function public.patients_before_update() returns trigger language plpgsql as $$
begin
  if new.uhid is distinct from old.uhid then raise exception 'UHID cannot be changed'; end if;
  if new.created_at is distinct from old.created_at then raise exception 'created_at cannot be changed'; end if;
  return new;
end $$;
create trigger patients_bu before update on public.patients for each row execute function public.patients_before_update();

-- ---------- updated_at ----------
do $$ declare t text; begin
  foreach t in array array['doctor_profiles','clinic_settings','patients','medicines','medicine_variants','consultations','diagnoses','prescriptions','bills','follow_ups'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t||'_upd', t);
  end loop;
end $$;

-- ---------- Billing integrity ----------
create or replace function public.bills_status() returns trigger language plpgsql as $$
declare total numeric(12,2);
begin
  total := new.consultation_fee + new.medicine_charges + new.additional_charges - new.discount;
  if new.amount_paid > total then raise exception 'Amount paid (%) cannot exceed the bill total (%)', new.amount_paid, total; end if;
  new.payment_status := case when new.amount_paid >= total then 'Paid' when new.amount_paid > 0 then 'Partially Paid' else 'Pending' end;
  return new;
end $$;
create trigger bills_status_trg before insert or update on public.bills for each row execute function public.bills_status();

create or replace function public.payments_before_insert() returns trigger language plpgsql as $$
declare b public.bills;
begin
  select * into b from public.bills where id = new.bill_id for update;   -- serialise concurrent payments
  if new.amount > b.balance then raise exception 'Payment (%) exceeds outstanding balance (%)', new.amount, b.balance; end if;
  return new;
end $$;
create trigger payments_bi before insert on public.payments for each row execute function public.payments_before_insert();

create or replace function public.payments_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.bills set amount_paid = (select coalesce(sum(amount),0) from public.payments where bill_id = new.bill_id) where id = new.bill_id;
  return new;
end $$;
create trigger payments_ai after insert on public.payments for each row execute function public.payments_after_insert();

-- Payments and audit rows are append-only.
create or replace function public.block_modification() returns trigger language plpgsql as $$
begin raise exception '% rows cannot be modified or deleted', tg_table_name; end $$;
create trigger payments_immutable before update or delete on public.payments for each row execute function public.block_modification();
create trigger audit_immutable before update or delete on public.audit_logs for each row execute function public.block_modification();

-- ---------- Audit trail ----------
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; act text; rid uuid;
begin
  o := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  n := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  rid := coalesce((n->>'id'), (o->>'id'))::uuid;
  act := case tg_op when 'INSERT' then 'created' when 'DELETE' then 'deleted' else 'updated' end;
  if tg_op = 'UPDATE' then
    if o - 'updated_at' = n - 'updated_at' then return new; end if;
    if tg_table_name = 'patients' and o->>'registered_at' is distinct from n->>'registered_at' then act := 'registration_date_edited'; end if;
    if tg_table_name = 'medicines' and (o->>'is_active') = 'true' and (n->>'is_active') = 'false' then act := 'deactivated'; end if;
  end if;
  insert into public.audit_logs(record_type, record_id, action, old_values, new_values, performed_by)
  values (tg_table_name, rid, act, o, n, auth.uid());
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['doctor_profiles','clinic_settings','patients','consultations','diagnoses','medicines','medicine_variants','prescriptions','prescription_items','bills','payments','follow_ups','attachments','option_lists'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_trigger()', 'audit_'||t, t);
  end loop;
end $$;

-- ---------- Dashboard statistics (SECURITY INVOKER: RLS applies) ----------
-- "Total consultations" counts finalised consultations only.
-- New patient today  = has a finalised consultation today and none before today.
-- Returning today    = has a finalised consultation today and at least one before today.
-- Revenue today = payments actually received today (not billed). Pending = sum of outstanding bill balances.
create or replace function public.dashboard_stats() returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare tz text; today date; d0 timestamptz; d1 timestamptz;
begin
  select coalesce(timezone,'Asia/Kolkata') into tz from public.clinic_settings limit 1;
  tz := coalesce(tz,'Asia/Kolkata');
  today := (now() at time zone tz)::date;
  d0 := today::timestamp at time zone tz;
  d1 := (today + 1)::timestamp at time zone tz;
  return jsonb_build_object(
    'total_patients',      (select count(*) from patients where not is_archived),
    'patients_today',      (select count(*) from patients where not is_archived and registered_at >= d0 and registered_at < d1),
    'total_consultations', (select count(*) from consultations where status='final' and not is_archived),
    'consultations_today', (select count(*) from consultations where status='final' and not is_archived and consulted_at >= d0 and consulted_at < d1),
    'new_patients_today',   (select count(distinct c.patient_id) from consultations c where c.status='final' and not c.is_archived and c.consulted_at >= d0 and c.consulted_at < d1
                              and not exists (select 1 from consultations p where p.patient_id=c.patient_id and p.status='final' and p.consulted_at < d0)),
    'returning_patients_today', (select count(distinct c.patient_id) from consultations c where c.status='final' and not c.is_archived and c.consulted_at >= d0 and c.consulted_at < d1
                              and exists (select 1 from consultations p where p.patient_id=c.patient_id and p.status='final' and p.consulted_at < d0)),
    'revenue_today',       (select coalesce(sum(amount),0) from payments where paid_at >= d0 and paid_at < d1),
    'pending_payments',    (select coalesce(sum(balance),0) from bills where payment_status <> 'Paid'),
    'followups_today',     (select count(*) from follow_ups where status='Scheduled' and due_date = today),
    'followups_upcoming',  (select count(*) from follow_ups where status='Scheduled' and due_date > today),
    'followups_overdue',   (select count(*) from follow_ups where status='Scheduled' and due_date < today),
    'today',               today
  );
end $$;

-- Function privileges: nothing is callable by anonymous users.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.next_doc_no(text), public.dashboard_stats(), public.is_doctor() to authenticated;

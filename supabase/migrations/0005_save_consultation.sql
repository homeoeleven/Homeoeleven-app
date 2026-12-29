-- One atomic save for a consultation + diagnoses + prescription (with price snapshots) + bill + follow-up.
-- SECURITY INVOKER: RLS still applies. Runs in a single transaction, so a failure rolls everything back.
create or replace function public.save_consultation(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  cid uuid := nullif(p->>'id','')::uuid;
  pid uuid := (p->>'patient_id')::uuid;
  st text := coalesce(p->>'status','draft');
  fu date := nullif(p->>'follow_up_date','')::date;
  b jsonb := p->'bill';
  at_ts timestamptz := coalesce(nullif(p->>'consulted_at','')::timestamptz, now());
  rx uuid; bl uuid; med_total numeric(12,2); it jsonb; dx text; n int := 0; old_status text;
begin
  if not public.is_doctor() then raise exception 'Not authorised'; end if;
  if st not in ('draft','final') then raise exception 'Invalid status'; end if;

  if cid is null then
    insert into consultations(patient_id, consulted_at, chief_complaints, symptoms, symptom_duration, past_history, family_history, clinical_observations, doctor_notes, follow_up_date, status)
    values (pid, at_ts, p->>'chief_complaints', p->>'symptoms', p->>'symptom_duration', p->>'past_history', p->>'family_history', p->>'clinical_observations', p->>'doctor_notes', fu, st)
    returning id into cid;
  else
    select status into old_status from consultations where id = cid and patient_id = pid for update;
    if not found then raise exception 'Consultation not found'; end if;
    if old_status = 'final' then st := 'final'; end if;   -- a finalised record is corrected, never reverted to draft
    update consultations set consulted_at = at_ts, chief_complaints = p->>'chief_complaints', symptoms = p->>'symptoms',
      symptom_duration = p->>'symptom_duration', past_history = p->>'past_history', family_history = p->>'family_history',
      clinical_observations = p->>'clinical_observations', doctor_notes = p->>'doctor_notes', follow_up_date = fu, status = st
    where id = cid;
  end if;

  -- diagnoses
  delete from diagnoses where consultation_id = cid;
  for dx in select jsonb_array_elements_text(coalesce(p->'diagnoses','[]'::jsonb)) loop
    if btrim(dx) <> '' then
      insert into diagnoses(consultation_id, diagnosis_text, is_primary) values (cid, btrim(dx), n = 0);
      n := n + 1;
    end if;
  end loop;

  -- prescription (names, potency, form and price are stored as snapshots)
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
      insert into prescription_items(prescription_id, serial_no, medicine_id, medicine_variant_id, medicine_name, potency, dosage_form, quantity_dose, timings, meal_timing, instructions, price)
      values (rx, n, nullif(it->>'medicine_id','')::uuid, nullif(it->>'medicine_variant_id','')::uuid, it->>'medicine_name',
        nullif(it->>'potency',''), nullif(it->>'dosage_form',''), nullif(it->>'quantity_dose',''),
        array(select jsonb_array_elements_text(coalesce(it->'timings','[]'::jsonb))), nullif(it->>'meal_timing',''),
        nullif(it->>'instructions',''), coalesce(nullif(it->>'price','')::numeric, 0));
    end loop;
  end if;
  select coalesce(sum(price),0) into med_total from prescription_items where prescription_id = rx;

  -- bill (only when finalising). Saving a prescription never marks anything paid.
  if st = 'final' and b is not null then
    select id into bl from bills where consultation_id = cid order by created_at limit 1;
    if bl is null then
      insert into bills(consultation_id, patient_id, prescription_id, consultation_fee, medicine_charges, additional_charges, discount, notes)
      values (cid, pid, rx, coalesce(nullif(b->>'consultation_fee','')::numeric,0), med_total, coalesce(nullif(b->>'additional_charges','')::numeric,0), coalesce(nullif(b->>'discount','')::numeric,0), b->>'notes');
    else
      update bills set prescription_id = rx, consultation_fee = coalesce(nullif(b->>'consultation_fee','')::numeric,0), medicine_charges = med_total,
        additional_charges = coalesce(nullif(b->>'additional_charges','')::numeric,0), discount = coalesce(nullif(b->>'discount','')::numeric,0), notes = b->>'notes'
      where id = bl;
    end if;
  end if;

  -- follow-up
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

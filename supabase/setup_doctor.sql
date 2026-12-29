-- Run ONCE in the Supabase SQL editor AFTER creating the doctor's user under Authentication -> Users.
-- Replace the email below. Only this single account will ever be authorised (a unique index enforces one row).
insert into public.doctor_profiles (user_id, email)
select id, email from auth.users where email = 'REPLACE_WITH_DOCTOR_EMAIL';
-- Expect: INSERT 0 1

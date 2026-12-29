# HOMEOELEVEN – Doctor-only homoeopathy clinic management

React + TypeScript + Tailwind frontend · Supabase (PostgreSQL, Auth, Storage) · hosted on **Netlify**.

## What is included
Login, forgot/reset password, idle auto-logout · Dashboard · Patient registration with auto UHID (`H11-27-11`), duplicate warning, UHID card (print/PDF) · Patient search and history · Consultations with draft/final, diagnoses, change history · Medicine master (55 imported) with variants and prices · Prescription builder · Combined billing, multiple payments, receipts (print/PDF) · Follow-ups with WhatsApp shortcut · Reports with Excel/PDF export · Activity history · Document upload (private storage) · Settings (doctor, clinic, logo, UHID, dropdown options, templates).

## Verification status (honest)
| Area | Status |
|---|---|
| TypeScript check and production build | Passed |
| SQL migrations 0001–0005 on PostgreSQL 16 (with Supabase-style `auth`/`storage` stand-ins) | Passed: schema, RLS, 55-medicine seed, UHID generation (40 inserts, 20 parallel → 40 unique), immutable UHID/created_at/payments/audit, bill maths, over-payment rejection, atomic `save_consultation` incl. price snapshots, rollback on invalid corrections, outsider/anon see nothing |
| **Not yet tested on a live Supabase project or in a browser** | Login and reset email, every screen's data loading (including list searches that filter on a joined patient), PDF/Excel download in a browser, storage upload/download, mobile layout, Netlify deploy |

Please run the checklist in section 8 after deploying and tell me anything that fails.

## 1. Supabase project
supabase.com → New project (region near India). Save the database password.

## 2. Database
SQL Editor → run, in order, each as a new query: `supabase/migrations/0001_schema.sql`, `0002_functions_triggers.sql`, `0003_rls_storage.sql`, `0004_seed.sql`, `0005_save_consultation.sql`, `0006_workflow_update.sql`. Then run `supabase/verify.sql` (`medicine_count` must be 55, every table `rowsecurity = true`).

## 3. Lock down + doctor account
1. Authentication → Sign In / Providers → Email → turn **off** "Allow new users to sign up".
2. Authentication → Users → Add user → Create new user (doctor's email + strong password, auto-confirm).
3. Edit `supabase/setup_doctor.sql` with that email and run it (expect `INSERT 0 1`).

## 4. Environment variables
`cp .env.example .env.local`, fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Project Settings → API → anon public). Never use the `service_role` key.

## 5. Run locally
`npm install && npm run dev` → http://localhost:5173. Add `http://localhost:5173/reset-password` under Authentication → URL Configuration → Redirect URLs.

## 6. Deploy to Netlify
**Option A – from Git (recommended):** push the project to a private GitHub repo → Netlify → Add new site → Import from Git → pick the repo. Build settings are read from `netlify.toml` (build `npm run build`, publish `dist`, SPA redirect included). Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Site configuration → Environment variables) **before** the first deploy, then deploy.
**Option B – drag and drop:** run `npm install && npm run build` locally with `.env.local` filled in, then drag the `dist` folder onto app.netlify.com/drop. (`dist/_redirects` is already included.)
You get an address like `https://something.netlify.app` (rename it under Site configuration → Change site name).

## 7. After the first deploy
1. Supabase → Authentication → URL Configuration: set **Site URL** to your Netlify address and add `https://YOUR-SITE.netlify.app/reset-password` to **Redirect URLs**.
2. Password-reset emails: the built-in Supabase sender allows only a few emails per hour. For real use add SMTP (Authentication → Emails → SMTP Settings).
3. Backups: Database → Backups (daily on paid plans; Point-in-Time Recovery optional). Also take occasional `pg_dump` exports.
4. Custom domain later: Netlify → Domain management; then update the two Supabase URLs above.

## 8. Live test checklist
1. Open the site while logged out → you land on login. 2. Sign in/out. 3. Forgot password → email → new password → sign in. 4. Settings → enter doctor and clinic details, upload logo. 5. Register two patients (second with same phone → duplicate warning); UHIDs `HEO-<year>-0001`, `0002`. 6. Print and download the UHID card. 7. Search by name, UHID, phone. 8. New consultation → add diagnosis, 2 medicines with prices → Finalise → prescription and bill exist. 9. Medicines → add a variant price, confirm the old prescription price did not change. 10. Billing → partial payment, then full payment; try overpaying. 11. Receipt and prescription PDF. 12. Follow-ups tab shows the date in the right group. 13. Reports → Excel and PDF. 14. Activity history shows each change. 15. Upload and open a document. 16. Check the layout on a phone.

## Design notes
- **Single doctor:** `is_doctor()` requires the one active `doctor_profiles` row; every private table's RLS uses it. Other Supabase users see nothing.
- **UHID:** `H11-YY-N`. H11 is fixed, YY is the last two digits of the current year, and N starts at 11 for every year (11, 12, 13 …). One atomic counter row per year, so simultaneous registrations cannot collide and a new year starts by itself. Numbers are never reused (a rolled-back registration can leave a gap).
- **Immutability:** payments and audit rows are append-only; clinical records are archived, not deleted; prescription lines keep name, potency, form and the price used.
- **One consultation = one prescription and one bill in the interface** (the schema allows more). Saving never marks a bill paid. Charges can be corrected after finalising, but never below what is already paid.
- **Dashboard/report definitions:** "Total consultations" = finalised. "New/Returning" = patients whose first/earlier finalised visit is inside/before the range. "Collected" = payments received; "Billed" = bills created. Outstanding = all unpaid balances now.
- **PDFs** are rendered from the on-screen preview (image-based). Use Print → "Save as PDF" if you prefer selectable text.
- Nothing in the app suggests diagnoses, remedies, potencies or doses; no clinic or doctor details are pre-filled.

## Version 2 (client workflow update)
Structured consultation (Clinical Details, Generals, Physical General, Mental General, General Physical Examination, Vitals with automatic BMI, Examination, Investigation, Doctor's Observations, Diagnosis), Follow-up consultations without the Clinical Details section, date-wise consultation timeline with a full read-only detail page, new prescription fields (Medicine, Potency, Quantity/Dose, Dosage Form, Time of Administration, Instructions), three new patient fields (Occupation, Marital Status, Religion) and the new UHID format.
- **Upgrade steps and the patient-data cleanup:** see `UPGRADE-GUIDE.md`. The cleanup script is `supabase/cleanup_patient_data.sql` (not part of the migrations on purpose).
- **Medicine charges:** because medicines no longer carry a price in the prescription, *Medicine charges* in the Charges box is now typed by the doctor. Everything else in billing is unchanged. Old prescriptions and receipts keep the prices they were saved with.
- **Not tested in a browser or on a live Supabase project** (same as before). The database logic, BMI, templates and UHID card exclusions were tested.

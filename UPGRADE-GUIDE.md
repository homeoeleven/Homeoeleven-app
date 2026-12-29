# Upgrade to Version 2 – step by step

Do these in order. Use fake data if you are still testing.

## A. Update the database (Supabase)
1. Supabase → your project → **SQL Editor → New query**.
2. Open `supabase/migrations/0006_workflow_update.sql` in Notepad, copy everything, paste, click **Run**. Expect "Success". (It is safe to run twice. It deletes nothing.)

## B. Clear the old patient data (only if the client approved)
3. **New query**. Open `supabase/cleanup_patient_data.sql`, copy everything, paste, click **Run**.
4. At the bottom you should see `medicines_kept = 55`, `patients_left = 0`, `consultations_left = 0`. Under "Messages" you see how many rows were found.
5. A copy of everything deleted is in the schema `backup_patient_data` (Table Editor → change the schema dropdown). Do not run the script twice with real data in between, or the second backup replaces the first.
6. Files already uploaded under Storage are not removed by the script. Delete them in Supabase → Storage if needed.

## C. Update the app
7. Delete the old project folder, unzip the new `homeoeleven.zip`, copy your `.env.local` file into the new folder.
8. In the project folder open Command Prompt: `npm install`, then `npm run dev` and test at http://localhost:5173.

## D. Update the live site (Netlify)
9. In the project folder run `npm run build`.
10. Netlify → your site → **Deploys** → drag the new `dist` folder onto the deploy area.

## Follow-up form update (Present Complaints)
No database change is needed for this update. Only the app files changed (`ConsultationEditor.tsx`, `ConsultationView.tsx`, `lib/clinical.ts`). Update the app (steps C and D above) and nothing else.

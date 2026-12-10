# Two-device demonstration

Use the assigned hackathon demo project only if it is approved for fictional test data. For a separate local demo when Docker and Supabase CLI are installed, run `supabase start` from the checkout root and use its local API URL/keys. The seed is opt-in. Neither setup requires a paid API.

1. Apply migrations as described in BACKEND_SETUP.md. Run supabase/seed.sql in the **demo** SQL editor. It creates four bilingual fictional institutions with three services each. Stable IDs make the catalog repeatable.
2. In a trusted terminal set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and GEDAMAK_DEMO_HOST (the exact host including port for localhost). Set SUPABASE_ADMIN_KEY only for the provisioning process using a server-side secret or legacy service-role credential from the verified target. Use a password manager to generate four distinct passwords, at least 16 characters. Set DEMO_CUSTOMER_PASSWORD, DEMO_SECOND_PASSWORD, DEMO_EMPLOYEE_PASSWORD and DEMO_ADMIN_PASSWORD privately. Never put their values in shell history, source files or frontend settings. PowerShell 7 example:

   ```powershell
   $env:SUPABASE_ADMIN_KEY = Read-Host -MaskInput 'Demo server-side key'
   foreach ($role in 'CUSTOMER','SECOND','EMPLOYEE','ADMIN') {
     [Environment]::SetEnvironmentVariable("DEMO_${role}_PASSWORD",(Read-Host -MaskInput "$role password"),'Process')
   }
   node supabase/tests/demo-accounts.mjs
   Remove-Item Env:SUPABASE_ADMIN_KEY
   ```

3. Run supabase/tests/demo-roles.sql in the demo SQL editor. It assigns the employee and admin to the fictional government institution only. Re-running provisioning preserves existing passwords. The four email addresses are customer@gedamak.example, second@gedamak.example, employee@gedamak.example and admin@gedamak.example. These confirmed test identities require no real mailbox.
4. Install the temporary JS test dependencies per BACKEND_SETUP.md. Run `node supabase/tests/live.cjs` for the network check. It uses the government documents service, requires an empty active queue and leaves completed/skipped history. If interrupted, use the employee workflow to finish outstanding tickets before rerunning. Run `node supabase/tests/live.cjs --seed` to create today's government identity-service queue with two active tickets. The accounts and queue are real rows in the selected demo database.
5. On device A, sign in as the customer and choose Maison citoyenne Démo → Identité. Call daily_queue then join_queue and subscribe as in API_CONTRACT.md. On device B sign in as the employee. Select the same service, read its tickets ordered by number, then call call_next. Concurrent seeding may put the second customer first. Finish that ticket if necessary. The customer's status moves to called through Realtime and their estimated wait becomes zero. Start service, then complete. Verify the customer sees completed and their history includes the ticket.
6. Sign in as the demo admin, read institution_stats for 10000000-0000-4000-8000-000000000001 and check per-service counts and hourly activity. Reconnect device A to confirm its fresh query matches the latest state.

For a QR demonstration, encode the frontend route for the ticket UUID. Opening the route still requires signing in as the ticket owner. The backend does not generate or store a QR bitmap.

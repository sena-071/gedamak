# Backend setup

Use only a new, empty Supabase project exclusively authorized for this competition. No credentials or linked project ref ship with this repository. The migrations target Supabase PostgreSQL 15+ with auth.users, auth.uid(), anon/authenticated roles, and the supabase_realtime publication. Do not apply to an unrelated database that already defines these table names. Review the schema and migration history before deployment.

1. From the repo root in PowerShell, authenticate interactively with `supabase login`, then run `supabase projects list`. Match the project ref to the **assigned** project's dashboard URL. Run `supabase link --project-ref <verified-ref>` using that ref. Supply the database password through the CLI prompt if requested.
2. Run `supabase migration list --linked` and `supabase db push --linked --dry-run`. Expect the three dated migrations, in order. Resolve any diverged history or table-name collisions before proceeding. Run `supabase db push --linked`. For a dashboard-only installation, execute each complete migration file in timestamp order, each inside its own BEGIN/COMMIT transaction. Use a single deployment method to keep migration history consistent.
3. In Authentication → Providers enable Email/password, enable signup and email confirmation, and configure Site URL and redirect allowlist for the actual frontend origins. Local config.toml configures the CLI stack. Linked db push applies SQL, not hosted Auth settings. Keep private outside the Data API exposed schemas. Expose public. Supply the HTTPS URL and publishable key to the frontend using .env.example as the logical mapping.
4. Verify database objects in the target SQL editor. Expect queues, queue_public_state, tickets and notifications in the publication, RLS true on each application table and authenticated execute only on the documented RPCs.

   ```sql
   select tablename from pg_publication_tables where pubname='supabase_realtime' order by 1;
   select tablename,rowsecurity from pg_tables where schemaname='public' order by 1;
   select routine_name,grantee from information_schema.routine_privileges
   where specific_schema='public' and routine_name in ('join_queue','call_next','complete_ticket') order by 1,2;
   ```

5. Validate email signup from a fresh customer identity, confirm via the configured email transport, sign in and query profiles with that JWT. Confirm staff_assignments is empty for the account. Follow DEMO_GUIDE.md on an isolated demo target. Keep the production database free of demo users and fixtures.

## Fresh project preflight

Before linking, verify the public ref against the organizer-authorized **new** project. Exclude `kcywlbwyaipjuflfgyip`. In the new project's dashboard confirm the application schemas have no user tables or functions, migration history is empty, and Authentication has zero users. Standard Supabase-managed objects are expected. Stop on any unexpected application object or existing data. Only then link and apply the three migrations. Use a server-side Auth admin key locally for demo provisioning only.

## Automated checks

The fast SQL suite uses an isolated embedded PostgreSQL engine with minimal test-only Supabase identity stubs. Run from the checkout root. Use a temporary dependency directory to avoid touching the frontend dependency graph.

```powershell
$deps = Join-Path $env:TEMP gedamak-test-deps
npm install --prefix $deps @electric-sql/pglite@0.3.16 @supabase/supabase-js@2
$env:NODE_PATH = Join-Path $deps node_modules
node supabase/tests/database.cjs
```

The live suite exercises HTTP authentication, overlapping requests and WebSocket events against a verified demo project. See the demo guide. It requires real test accounts and a network connection.

## Publish to the official repository

From the competition workspace run the following command in a normal PowerShell terminal with GitHub write access.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\docs\Publish-Backend.ps1
```

The script clones sena-071/gedamak into a new directory, copies the listed competition files, commits with the current timestamp, and verifies the pushed branch SHA. It stops on conflicting files. Continue development from the connected checkout printed at the end.

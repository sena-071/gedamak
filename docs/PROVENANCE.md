# Competition submission provenance

The audit uses the working-tree contents, Git history and the sequence of development in this session. The organizer's official start timestamp was not supplied. These observations do not certify eligibility under unpublished rules.

| Source | Treatment |
|---|---|
| Initial README (dcd9620, 2026-12-07) and repository housekeeping | Retained repository history. No application implementation taken from those commits. |
| Backend contract (3e0d742, 2026-12-10 12:25:18 UTC) | Written in this session as an interface proposal. Current implementation follows the competition brief. Check commit time against the official start. |
| First local backend iteration | The public tables, RPC interface, queue algorithm, privacy tests, demo design and integration guide were authored in this session before inspection of the previous hosted implementation. The fresh migrations restore that design. Current changes add the customer-service category and an employee concurrency constraint. |
| Abandoned reconciliation | Excluded the hosted catalog export, reconciliation SQL, derived types, seed, role assignment SQL and hosted-specific live runner. Replaced the draft deployment instructions. The submission contains no imported hosted schema or migration baseline. |
| Standard infrastructure | PostgreSQL, Supabase Auth, Supabase Realtime, Supabase JS and the PGlite test runtime. Fictional bilingual catalog rows are local demo fixtures. |

The earlier project was queried for metadata before the directive changed. The only attempted hosted write was a migration request named `gedamak_authenticated_join`. The tool returned “user cancelled MCP tool call”; no successful write was reported. No hosted seed, account provisioning or rollback ran in this session. Development then continued locally without querying the previous project again. No Git commit dates or repository history were changed.

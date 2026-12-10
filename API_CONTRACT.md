# GEDAMAK API contract · v2

Target schema is defined by the versioned migrations in this repository. Check the target project's migration history before enabling the frontend. The client uses Supabase JS v2. See [TypeScript response types](docs/api-types.ts), [setup](docs/BACKEND_SETUP.md) and the [two-device demo](docs/DEMO_GUIDE.md).

**Deployment status.** The public-schema backend has passed local database tests. Hosted Auth, deployment and two-client Realtime verification are pending a new, empty competition project.

## Compatibility and lifecycle

The v1 `join_queue`, `serve_next`, `complete_ticket`, `cancel_ticket`, `tickets.user_id`, `tickets.number`, `queues.is_open` and `queues.last_ticket_number` interfaces remain available. The new employee flow separates calling from starting. Legacy `serve_next` performs both in one transaction. **Changed rule:** paused and closed queues reject new calls, including legacy calls. Already called customers can finish. An authorized administrator can reopen a queue. Assignments live in `public.staff_assignments`, replacing the proposed private operator mapping. There was no earlier migration in this repository.

A unique active employee assignment on tickets prevents the same employee from holding active calls across queues. A conflicting call returns PT409 employee_busy. Each service has one queue per Africa/Nouakchott calendar day and one active counter. Issuance is allowed only today for an active institution/service. Closing intake, pausing and reopening preserve tickets and numbering. The queue row lock serializes numbering and FIFO operations. Active statuses are waiting, called and serving. Rejoining returns the existing active ticket even after closure. After a terminal status it creates another ticket if intake is available. Cancel only while waiting. Staff can skip only a called ticket. Normal flow is waiting → called → serving → completed. Repeat calls to the same transition return its existing result while it remains in that status. A repeated call-next returns the current called/serving ticket, including across employees. Any staff member assigned to that queue can continue it.

## Authentication

Initialize with `createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY)`. Map those public values to your framework's browser environment. Never ship an admin key. The publishable key goes in the apikey header. Signed-in requests also carry the user's bearer access token.

| SDK operation | Auth endpoint and request | SDK result |
|---|---|---|
| signUp | POST /auth/v1/signup with {email,password}; optional options.data.full_name in SDK | {data:{user,session},error}; session may be null until email confirmation |
| signInWithPassword | POST /auth/v1/token?grant_type=password with {email,password} | {data:{user,session},error} |
| signOut | POST /auth/v1/logout, authenticated | {error} |

For password recovery call `resetPasswordForEmail(email,{redirectTo})` with an allowlisted frontend URL. After the recovery session opens, call `updateUser({password})`. Supabase manages refresh tokens. Use onAuthStateChange to attach subscriptions after login and dispose of them on logout. A database trigger creates the profile, copying only a bounded full_name. Every sign-up starts with customer permissions. Read active staff_assignments filtered by user_id to determine additional permissions. Database authorization checks the assignment on every protected operation. Trusted database operators create institutions and bootstrap the first institution administrator. Institution admins can add or deactivate employees for their institution. A null service_id means the employee covers all its services.

## Data API and visibility

Use `/rest/v1/<table>` or `client.from(table)`. GET returns a JSON array of selected fields. For example, GET /rest/v1/institutions?select=name_fr&active=eq.true returns [{"name_fr":"Maison citoyenne Démo"}] in the seeded catalog when filtered to the first institution. Use eq on service/institution IDs, ilike on name_ar or name_fr for search, and paginate with range(). Encode search text as data. Foreign keys link each service to an institution, each queue to a matching service and institution, and each ticket to its queue and auth user.

| Table | Fields and authorized operations |
|---|---|
| profiles | id = auth.users.id, full_name, phone (nullable), preferred_language (ar/fr), created_at, updated_at. Own row GET/PATCH. Editable fields are full_name, phone, preferred_language. |
| institutions | id, name_ar, name_fr, description_ar, description_fr, category (government/healthcare/banking/education/customer_service/other), address, active, opening_hours (JSON), created_at, updated_at. Public active catalog. Assigned staff can read assigned institutions. Institution admin PATCH editable descriptive fields and active. |
| services | id, institution_id, name_ar, name_fr, description_ar, description_fr, ticket_prefix, default_service_duration_minutes (1–480), active, created_at, updated_at. Public active catalog of active institutions. Assigned staff can read their services. Admin POST for own institution and PATCH service attributes. Prefix is 1–4 uppercase ASCII letters. |
| staff_assignments | id, user_id, institution_id, service_id (nullable), staff_role (employee/admin), active, created_at. Own assignments or institution admin GET. Admin POST employee assignment and PATCH active. |
| queues | Queue type below. Public non-personal daily queue metadata. Use service_id and queue_date filters. |
| queue_public_state | QueueState type. Public GET by queue_id. No user IDs. |
| tickets | Ticket type. Owner and assigned staff GET by id or queue_id. For own active tickets filter by user_id and status=in.(waiting,called,serving). For history filter by user_id and order by created_at descending. |
| queue_events | id, queue_id, ticket_id (nullable), actor_id, event_type, created_at. Authorized institution admin GET. |
| notifications | id, user_id, ticket_id, message_key, is_read, created_at. Owner GET and PATCH is_read. |

POST/PATCH table writes use JSON and return no body by default. Append .select() in JS for an array of updated rows. Always filter PATCH by id. Example calls:

```js
await db.from('profiles').update({preferred_language:'fr'}).eq('id', user.id)
await db.from('institutions').update({active:true}).eq('id', institutionId)
await db.from('services').insert({institution_id:institutionId,name_fr:'Accueil',name_ar:'الاستقبال',ticket_prefix:'R'})
await db.from('services').update({default_service_duration_minutes:8}).eq('id', serviceId)
await db.from('staff_assignments').insert({user_id:employeeId,institution_id:institutionId,service_id:serviceId,staff_role:'employee'})
await db.from('staff_assignments').update({active:false}).eq('id', assignmentId)
await db.from('notifications').update({is_read:true}).eq('id', notificationId)
```

## RPC reference

POST JSON to `/rest/v1/rpc/<name>`. All functions require a signed-in session. The table gives example request objects using Q (queue UUID), T (ticket UUID), I (institution UUID), and S (service UUID) as string substitutions. The named types are exhaustively defined in [api-types.ts](docs/api-types.ts). SDK responses wrap the JSON value as {data,error}. Mutations publish committed row changes. Reads produce no event.

| Name | Caller and operation | Example request | JSON success | Changes |
|---|---|---|---|---|
| daily_queue | Any customer, get/create today's queue for active service | {"p_service_id":"S"} | Queue | On creation: queue, state |
| join_queue | Customer, issue or return own active ticket | {"p_queue_id":"Q"} | Ticket | New: queue counter, ticket, state, inbox |
| ticket_position | Owner, current position snapshot | {"p_ticket_id":"T"} | Position | Read |
| cancel_ticket | Owner, cancel waiting ticket | {"p_ticket_id":"T"} | Ticket | Ticket, state, inbox |
| call_next | Assigned employee/admin, call FIFO head | {"p_queue_id":"Q"} | Ticket or null for empty | Ticket, state, inbox |
| start_service | Assigned employee/admin, start called ticket | {"p_ticket_id":"T"} | Ticket | Ticket, state |
| serve_next | Assigned employee/admin, atomic call and start | {"p_queue_id":"Q"} | Ticket or null | Ticket, state, inbox |
| complete_ticket | Assigned employee/admin, finish serving ticket | {"p_ticket_id":"T"} | Ticket | Ticket, state, inbox |
| skip_ticket | Assigned employee/admin, skip called ticket | {"p_ticket_id":"T"} | Ticket | Ticket, state, inbox |
| set_queue_status | Institution admin, open/pause/close | {"p_queue_id":"Q","p_status":"paused"} | Queue | Queue, state |
| queue_stats | Assigned employee/admin, one queue's counts and means | {"p_queue_id":"Q"} | QueueStats | Read |
| institution_stats | Institution admin, today's queues and hourly ticket intake | {"p_institution_id":"I"} | InstitutionStats | Read |

Example response values below use ID placeholders and ISO timestamps represented by TS. Each ticket mutation returns the entire ticket with updated status and timestamps. Unset timestamps and employees are null. Empty aggregate means are null. by_hour contains only local hours with activity. by_service contains one entry per daily queue, keyed by service ID.

```js
const queue = {id:Q,institution_id:I,service_id:S,name:'Accueil',queue_date:'2026-12-10',status:'open',is_open:true,last_ticket_number:1,created_at:TS,updated_at:TS}
const ticket = {id:T,queue_id:Q,user_id:U,number:1,display_number:'A-001',status:'waiting',assigned_employee_id:null,created_at:TS,updated_at:TS,called_at:null,service_started_at:null,completed_at:null,cancelled_at:null}
const position = {ticket,waiting_ahead:0,current_display_number:null,queue_status:'open',estimated_minutes:0,updated_at:TS}
const stats = {total:1,waiting:1,called:0,serving:0,completed:0,skipped:0,cancelled:0,average_wait_minutes:null,average_service_minutes:null}
const institutionStats = {...stats,by_service:{[S]:stats},by_hour:{'10':1}}
```

Position counts lower-numbered waiting tickets. ETA in minutes is rounded up: (waiting ahead + occupied counter) × mean duration of the last 20 positive completed services for this service; fallback is the configured duration, floor one minute per service. Called/serving return zero. Terminal tickets and waiting tickets in paused/closed queues return null. Display estimates as approximate. Statistics use elapsed creation-to-call and start-to-completion times.

## Frontend flow and Realtime

```js
async function rpc(name, args) {
  const {data,error} = await db.rpc(name,args)
  if (error) throw error
  return data
}
const queue = await rpc('daily_queue',{p_service_id:serviceId})
const ticket = await rpc('join_queue',{p_queue_id:queue.id})
// Employee device
const called = await rpc('call_next',{p_queue_id:queue.id})
if (called) {
  await rpc('start_service',{p_ticket_id:called.id}) // on Start
  await rpc('complete_ticket',{p_ticket_id:called.id}) // on Finish
}
```

Subscribe after authentication. Re-read the position after SUBSCRIBED (including reconnect) and after state or personal ticket changes. Discard superseded requests so delayed responses cannot roll the screen back. Surface channel errors to the user and refresh on reconnect or app resume.

```js
let generation = 0
async function refresh() {
  const request = ++generation
  try {
    const value = await rpc('ticket_position',{p_ticket_id:ticket.id})
    if (request === generation) renderPosition(value)
  } catch (error) { if (request === generation) showError(error) }
}
const channel = db.channel('ticket-'+ticket.id)
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'queue_public_state',filter:'queue_id=eq.'+queue.id},refresh)
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'tickets',filter:'user_id=eq.'+user.id},refresh)
  .subscribe(status => { if (status === 'SUBSCRIBED') refresh() })
// On unmount or sign-out:
async function cleanup() { ++generation; await db.removeChannel(channel) }
```

Employee lists subscribe to INSERT/UPDATE on tickets filtered by queue_id and requery on subscription. Catalog screens can observe queues INSERT/UPDATE. Customer inbox subscribes to notifications INSERT/UPDATE filtered by user_id and reads existing rows after reconnect. RLS determines visibility. Translate message_key in Arabic/French: ticket_created, turn_approaching (first waiting ticket), ticket_called, ticket_skipped, ticket_cancelled, ticket_completed. Each key is emitted at most once per ticket. A QR code can carry the frontend ticket page URL with the ticket UUID; the authenticated owner check still applies.

## Errors

SDK errors expose code/message. PostgREST errors use {code,message,details,hint}. Invalid JWT or missing execute grants may return 401/403 before execution. PT401 indicates missing auth. PT403 indicates missing assignment for call_next, serve_next, queue_stats, institution_stats or set_queue_status. PT404 covers an unavailable service (daily_queue), missing queue or missing/inaccessible ticket. PT409 means unavailable intake, calls while paused/closed, or an invalid transition. PT400 means invalid queue status. All UUID arguments can produce 22P02 for malformed input. Table constraints may return 23503/23505/23514 and disallowed writes 42501. RLS-filtered reads may return an empty array. Refetch after a conflict or ambiguous network outcome before taking a new action. Never authorize using profile names, metadata, or frontend state.

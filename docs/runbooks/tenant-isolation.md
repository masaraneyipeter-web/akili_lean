# How customers are kept apart

Customer separation is enforced **by the database**, not only by application code.

- Every customer table carries `tenant_id` and `organization_id`, and has row-level security (RLS) turned on and *forced*. Postgres itself hides rows outside the current customer and refuses writes into another customer.
- The running platform connects as `akili_app`, a role created `NOBYPASSRLS`: it cannot switch RLS off.
- Each request sets the customer inside its own transaction (`withTenant()`), so a pooled connection can never carry one customer's context into the next request.
- `services/platform/test/isolation.test.ts` seeds two customers and checks every table, both ways, on every test run. It fails for any table it has no rows for, so a new table cannot skip it.

## The exceptions, in plain words

A few things have to work before anyone is signed in, or for the whole platform at once. Each is a small database function that runs with the owner's rights (`SECURITY DEFINER`, with a fixed `search_path` so it cannot be tricked into running other code). Each answers one narrow question and returns only what that question needs. The app can call these functions, but cannot change them.

**Signing in and invitations**

| Function | What it does | Why it must look across customers |
|---|---|---|
| `auth_find_user` | Finds the account for an email address at sign-in | The sign-in page doesn't yet know which customer you belong to |
| `auth_session` | Turns a session cookie into the signed-in user, their organisations and role | Same: the cookie arrives before the customer is known |
| `auth_find_invite` | Finds a pending invitation by the hash of its link | The invited person isn't signed in yet |
| `auth_consume_totp_step` | Records that a two-factor code was used, so it can't be used twice | Runs during sign-in, before the session exists |

**Messages arriving from outside**

| Function | What it does | Why |
|---|---|---|
| `resolve_widget_key` | Finds which customer's web chat a widget key belongs to | A website visitor has no account |
| `resolve_channel_connection`, `resolve_channel_address` | Find which customer owns a WhatsApp number or support email address | Meta and Cloudflare deliver messages without saying which customer they are for |

These three return nothing for a suspended customer or a disabled channel.

**Operator settings read by the platform**

| Function | What it does |
|---|---|
| `tenant_orgs` | Lists a customer's organisations, for background work done for the whole customer |
| `tenant_email_domains` | Lists the email domains you have verified for a customer |
| `tenant_ai_cap` | Reads a customer's monthly AI cap, which only you can set |
| `default_prompt` | Reads the platform's default AI prompt, which is the same for every customer |

**Background work**

| Function | What it does |
|---|---|
| `claim_jobs`, `claim_outbox` | Pick up queued background jobs and events, for every customer. Each job then runs inside its own customer's context. |
| `routable_scopes` | Lists which customers have conversations waiting to be routed. It returns ids only. |
| `next_ticket_number` | Hands out the next ticket number. It refuses to run without a customer context and numbers each customer separately. |

**Outside the database**

- **Foreign keys.** When a row points at another (a message at its conversation), Postgres checks the target exists without applying RLS. It only confirms an id exists and returns no data.
- **Live updates.** The WebSocket hub that pushes updates to open screens runs in memory, so RLS doesn't apply there. It filters every message by customer and organisation in application code, and re-checks each open connection's access every 30 seconds.
- **The operator.** Commands that need the owner role (creating a customer, setting the AI cap, migrations, backups) run in one-off containers, never in the running platform.

## Where the owner password lives

`akili_owner` is the only role that can bypass RLS.

- **The running platform never has it.** In `infra/compose.yml` the platform container gets only `DATABASE_URL`, which connects as `akili_app`. `OWNER_DATABASE_URL` is given only to the one-off `migrate` container. The backup container gets the owner password because `pg_dump` must read every customer.
- **The server's secret file does hold it.** `infra/.env` contains `POSTGRES_PASSWORD`, because Docker Compose reads it to start Postgres and run migrations and backups. Compose passes each container only the variables listed for it, so the platform process cannot read it. Someone with root on the server can, as with every other secret there; that is why the file is `chmod 600` and SSH is key-only.

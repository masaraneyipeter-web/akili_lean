-- 001 — Foundation. Forward-only (CLAUDE.md). Run as the owner role by src/migrate.ts.
-- Tenancy (Part 0 §0.6): every table in schema `app` carries tenant_id + organization_id, RLS FORCED on both.
-- Context is set per transaction via set_config(..., true) — see src/lib/db.ts withTenant().

create extension if not exists pgcrypto;
create extension if not exists vector;

create schema if not exists platform;   -- global registry: not tenant data, never granted to the app role
create schema if not exists app;        -- every tenant domain table lives here

-- ── context helpers ────────────────────────────────────────────────────────────────────────────────
create or replace function app.current_tenant() returns uuid language sql stable as
$$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

create or replace function app.current_orgs() returns uuid[] language sql stable as
$$ select coalesce(nullif(current_setting('app.org_ids', true), '')::uuid[], '{}'::uuid[]) $$;

-- Applies the canonical tenancy policy to a table. Every app table calls this; the isolation test checks it.
create or replace function platform.apply_tenancy(t regclass) returns void language plpgsql as $$
begin
  execute format('alter table %s enable row level security', t);
  execute format('alter table %s force row level security', t);
  execute format('drop policy if exists tenancy on %s', t);
  execute format($p$create policy tenancy on %s
    using (tenant_id = app.current_tenant() and organization_id = any (app.current_orgs()))
    with check (tenant_id = app.current_tenant() and organization_id = any (app.current_orgs()))$p$, t);
  execute format('grant select, insert, update, delete on %s to akili_app', t);
end $$;

-- Append-only guard for audit, ledger and outbox history.
create or replace function platform.forbid_mutation() returns trigger language plpgsql as $$
begin raise exception '% is append-only', tg_table_name using errcode = '42501'; end $$;

create or replace function app.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ── platform registry (global) ──────────────────────────────────────────────────────────────────────
create table platform.tenant (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  plan text not null default 'growth',
  residency_region text not null default 'eu-1',
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

-- ── svc-identity ───────────────────────────────────────────────────────────────────────────────────
create table app.organization (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenant(id),
  organization_id uuid not null,               -- equals id: an organisation is its own isolation scope
  name text not null,
  slug text not null,
  is_root boolean not null default false,       -- the tenant's own organisation (holds tenant-wide config)
  brand_color text,
  jurisdiction text,
  created_at timestamptz not null default now(),
  check (organization_id = id),
  unique (tenant_id, slug)
);
create unique index organization_one_root on app.organization (tenant_id) where is_root;

create table app.app_user (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenant(id),
  organization_id uuid not null references app.organization(id),   -- home organisation
  email text not null,
  name text not null,
  role text not null check (role in ('agent', 'supervisor', 'admin')),
  password_hash text,
  mfa_secret text,
  mfa_enabled boolean not null default false,
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  languages text[] not null default '{}',
  capacity numeric not null default 1.0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index app_user_email on app.app_user (lower(email));   -- one login per email across the cell

-- The organisations a user may act in. The session's org set is built from these rows.
create table app.user_org_access (
  tenant_id uuid not null references platform.tenant(id),
  organization_id uuid not null references app.organization(id),
  user_id uuid not null references app.app_user(id) on delete cascade,
  id uuid not null default gen_random_uuid() unique,
  primary key (user_id, organization_id)
);

create table app.session (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references platform.tenant(id),
  organization_id uuid not null references app.organization(id),   -- user's home org
  user_id uuid not null references app.app_user(id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text
);

-- ── svc-config ─────────────────────────────────────────────────────────────────────────────────────
create table app.skill (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  kind text not null default 'topic' check (kind in ('topic', 'language', 'channel')),
  created_at timestamptz not null default now()
);

create table app.agent_skill (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  user_id uuid not null references app.app_user(id) on delete cascade,
  skill_id uuid not null references app.skill(id) on delete cascade,
  proficiency int not null default 3 check (proficiency between 1 and 5),
  unique (user_id, skill_id)
);

create table app.business_hours (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  timezone text not null default 'Africa/Nairobi',
  weekly jsonb not null default '{}',          -- { "mon": [["08:00","17:00"]], ... }
  holidays jsonb not null default '[]'
);

create table app.sla_policy (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  first_response_s int,                        -- seconds per priority are in targets; these are defaults
  next_response_s int,
  resolution_s int,
  targets jsonb not null default '{}',         -- { "urgent": {"first_response_s":..}, ... }
  pause_on text[] not null default '{pending_customer,pending_third_party}',
  business_hours_id uuid references app.business_hours(id),
  version int not null default 1
);

create table app.queue (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  channels text[] not null default '{web_chat,whatsapp,email}',
  required_skills uuid[] not null default '{}',
  language text,
  routing_method text not null default 'longest_idle' check (routing_method in ('longest_idle', 'least_occupied')),
  sla_policy_id uuid references app.sla_policy(id),
  business_hours_id uuid references app.business_hours(id),
  offer_timeout_s int not null default 30,
  version int not null default 1,
  created_at timestamptz not null default now()
);

create table app.queue_member (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  queue_id uuid not null references app.queue(id) on delete cascade,
  user_id uuid not null references app.app_user(id) on delete cascade,
  unique (queue_id, user_id)
);

create table app.channel_connection (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  kind text not null check (kind in ('web_chat', 'whatsapp', 'email')),
  name text not null,
  public_key text unique,                      -- web chat widget key (not a secret)
  address text,                                -- WhatsApp phone_number_id or inbound email address
  default_queue_id uuid references app.queue(id),
  config jsonb not null default '{}',          -- non-secret settings
  secret_ciphertext bytea,                     -- channel credentials, AES-256-GCM with AKILI_SECRET_KEY
  status text not null default 'active',
  created_at timestamptz not null default now()
);
create unique index channel_connection_address on app.channel_connection (kind, address) where address is not null;

create table app.canned_response (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  shortcut text not null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table app.disposition (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  code text not null,
  label text not null,
  parent_code text
);

-- Versioned configuration history (Part VIII: every admin change is versioned and audited).
create table app.config_version (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  object_type text not null,
  object_id uuid not null,
  version int not null,
  payload jsonb not null,
  note text,
  published_by uuid references app.app_user(id),
  published_at timestamptz not null default now(),
  unique (object_type, object_id, version)
);

-- ── svc-customer ───────────────────────────────────────────────────────────────────────────────────
create table app.customer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text,
  language text,
  segment text,
  vip boolean not null default false,
  attributes jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Identity is scoped to the organisation (Ruling R1).
create table app.customer_identity (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  customer_id uuid not null references app.customer(id) on delete cascade,
  kind text not null check (kind in ('email', 'phone', 'whatsapp', 'web_visitor')),
  value text not null,
  verified_at timestamptz,
  unique (organization_id, kind, value)
);

create table app.consent_record (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  customer_id uuid not null references app.customer(id) on delete cascade,
  purpose text not null,
  granted boolean not null,
  mechanism text not null,
  evidence jsonb not null default '{}',
  recorded_at timestamptz not null default now()
);

-- ── svc-conversation ───────────────────────────────────────────────────────────────────────────────
create table app.conversation (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  customer_id uuid not null references app.customer(id),
  channel text not null check (channel in ('web_chat', 'whatsapp', 'email')),
  channel_connection_id uuid references app.channel_connection(id),
  external_thread_id text,                     -- email thread root / WhatsApp wa_id
  subject text,
  state text not null default 'open' check (state in ('open', 'closed')),
  ai_led boolean not null default true,
  language text,
  queue_id uuid references app.queue(id),
  assigned_user_id uuid references app.app_user(id),
  handover jsonb,                              -- Handover Context Package (Part VIII)
  sentiment numeric[] not null default '{}',
  compliance_flags text[] not null default '{}',
  tags text[] not null default '{}',
  whatsapp_window_expires_at timestamptz,
  last_customer_message_at timestamptz,
  disposition_code text,
  wrap_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);
create index conversation_open on app.conversation (tenant_id, organization_id, state, updated_at desc);
create index conversation_thread on app.conversation (channel_connection_id, external_thread_id);

create table app.message (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  conversation_id uuid not null references app.conversation(id) on delete cascade,
  role text not null check (role in ('customer', 'ai_agent', 'human_agent', 'system')),
  kind text not null default 'text'
    check (kind in ('text', 'note', 'template', 'disclosure', 'transition', 'handover_marker', 'tool')),
  body text not null,
  author_user_id uuid references app.app_user(id),
  author_name text,
  confidence numeric,
  citations jsonb,
  attachments jsonb,
  model text,
  prompt_version text,
  external_id text,
  status text not null default 'sent' check (status in ('queued', 'sent', 'delivered', 'read', 'failed')),
  created_at timestamptz not null default now()
);
create index message_by_conversation on app.message (conversation_id, created_at);
create unique index message_external on app.message (conversation_id, external_id) where external_id is not null;

-- ── svc-routing / svc-presence ─────────────────────────────────────────────────────────────────────
create table app.work_item (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  type text not null check (type in ('chat', 'email', 'social_message', 'ticket', 'task', 'approval')),
  conversation_id uuid references app.conversation(id),
  ticket_id uuid,
  customer_id uuid references app.customer(id),
  queue_id uuid references app.queue(id),
  priority int not null default 50 check (priority between 0 and 100),
  required_skills uuid[] not null default '{}',
  required_language text,
  state text not null default 'pending'
    check (state in ('pending', 'offered', 'assigned', 'active', 'parked', 'wrapping', 'done', 'abandoned')),
  concurrency_cost numeric not null default 0.5,
  routing_context jsonb not null default '{}',
  offered_to uuid references app.app_user(id),
  offered_at timestamptz,
  offer_expires_at timestamptz,
  assigned_user_id uuid references app.app_user(id),
  rejected_by uuid[] not null default '{}',
  parked_until timestamptz,
  created_at timestamptz not null default now(),
  enqueued_at timestamptz,
  first_assigned_at timestamptz,
  closed_at timestamptz
);
create index work_item_pending on app.work_item (tenant_id, state, priority desc, enqueued_at);

create table app.agent_presence (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  user_id uuid not null unique references app.app_user(id) on delete cascade,
  state text not null default 'offline'
    check (state in ('available', 'on_interaction', 'wrap_up', 'break', 'lunch', 'training', 'meeting', 'coaching', 'offline')),
  reason text,
  pending_state text,
  state_since timestamptz not null default now(),
  last_assigned_at timestamptz,
  last_seen_at timestamptz
);

-- ── svc-ticket / svc-sla ───────────────────────────────────────────────────────────────────────────
create table app.ticket (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  number bigint not null,
  subject text not null,
  status text not null default 'new' check (status in ('new', 'open', 'assigned', 'in_progress', 'pending_customer',
    'pending_internal', 'pending_third_party', 'on_hold', 'resolved', 'closed', 'reopened', 'cancelled')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  category text,
  customer_id uuid references app.customer(id),
  conversation_id uuid references app.conversation(id),
  queue_id uuid references app.queue(id),
  assignee_user_id uuid references app.app_user(id),
  sla_policy_id uuid references app.sla_policy(id),
  tags text[] not null default '{}',
  created_by uuid references app.app_user(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  closed_at timestamptz,
  unique (tenant_id, number)
);

create table app.ticket_event (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  ticket_id uuid not null references app.ticket(id) on delete cascade,
  kind text not null check (kind in ('created', 'status', 'comment', 'public_reply', 'assignment', 'priority', 'link')),
  body text,
  internal boolean not null default false,
  data jsonb not null default '{}',
  author_user_id uuid references app.app_user(id),
  author_name text,
  created_at timestamptz not null default now()
);

create table app.sla_timer (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  subject_type text not null check (subject_type in ('ticket', 'conversation')),
  subject_id uuid not null,
  kind text not null check (kind in ('first_response', 'next_response', 'resolution')),
  policy_id uuid references app.sla_policy(id),
  policy_name text,
  started_at timestamptz not null default now(),
  target_ms bigint not null,
  paused_at timestamptz,
  pause_reason text,
  paused_ms bigint not null default 0,
  stopped_at timestamptz,
  breached_at timestamptz,
  warned_at timestamptz
);
create index sla_timer_running on app.sla_timer (subject_type, subject_id) where stopped_at is null;

-- ── svc-knowledge / svc-rag ────────────────────────────────────────────────────────────────────────
create table app.kb_article (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  title text not null,
  body text not null,
  locale text not null default 'en',
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  version int not null default 1,
  tags text[] not null default '{}',
  search tsvector generated always as (to_tsvector('simple', title || ' ' || body)) stored,
  embedding vector(1536),
  updated_at timestamptz not null default now()
);
create index kb_article_search on app.kb_article using gin (search);

-- ── svc-aiops / gw-llm / svc-ai-orchestrator ───────────────────────────────────────────────────────
create table app.prompt_version (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  version text not null,
  template text not null,
  status text not null default 'draft' check (status in ('draft', 'live', 'retired')),
  changelog text,
  created_at timestamptz not null default now(),
  unique (organization_id, name, version)
);

create table app.ai_agent (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  name text not null,
  persona_name text not null,
  disclosure_text text not null,
  prompt_name text not null default 'support-agent',
  model_route text not null default 'standard',
  handover_threshold numeric not null default 0.62,
  confident_threshold numeric not null default 0.75,
  tools jsonb not null default '[]',           -- [{ "name": "...", "tier": 0, "enabled": true, "ceiling": null }]
  channels text[] not null default '{web_chat,whatsapp,email}',
  monthly_budget_usd numeric not null default 100,
  status text not null default 'live' check (status in ('draft', 'live', 'paused')),
  version int not null default 1
);

create table app.llm_call (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  conversation_id uuid references app.conversation(id),
  purpose text not null,
  provider text not null,
  model text not null,
  prompt_name text,
  prompt_version text,
  input_tokens int not null default 0,
  output_tokens int not null default 0,
  cached_tokens int not null default 0,
  latency_ms int not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  success boolean not null default true,
  error_code text,
  created_at timestamptz not null default now()
);
create index llm_call_month on app.llm_call (tenant_id, created_at);

create table app.tool_call (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  conversation_id uuid references app.conversation(id),
  tool text not null,
  tier int not null check (tier between 0 and 4),
  params jsonb not null default '{}',
  result jsonb,
  success boolean not null,
  side_effect boolean not null default false,
  blocked_reason text,
  idempotency_key text,
  latency_ms int not null default 0,
  created_at timestamptz not null default now()
);

-- ── svc-compliance ─────────────────────────────────────────────────────────────────────────────────
create table app.disclosure_record (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  conversation_id uuid not null references app.conversation(id),
  channel text not null,
  text text not null,
  delivered_at timestamptz not null default now()
);

-- ── svc-audit (append-only, hash-chained per tenant) ───────────────────────────────────────────────
create table app.audit_event (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  seq bigint generated always as identity,
  actor_user_id uuid,
  actor_kind text not null default 'user' check (actor_kind in ('user', 'ai', 'system')),
  action text not null,
  object_type text not null,
  object_id text,
  before jsonb,
  after jsonb,
  reason text,
  trace_id text,
  prev_hash bytea,
  hash bytea not null,
  created_at timestamptz not null default now()
);
create index audit_event_tenant on app.audit_event (tenant_id, seq);

-- ── svc-billing (Resolution Ledger, append-only) ───────────────────────────────────────────────────
create table app.resolution_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  conversation_id uuid references app.conversation(id),
  ticket_id uuid references app.ticket(id),
  kind text not null check (kind in ('contained', 'assisted', 'verified')),
  status text not null check (status in ('provisional', 'finalised', 'disputed', 'adjusted')),
  supersedes uuid references app.resolution_ledger(id),
  price_usd numeric(10, 4) not null default 0,
  our_cost_usd numeric(10, 6) not null default 0,
  evidence jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ── outbox, jobs, idempotency ──────────────────────────────────────────────────────────────────────
create table app.outbox (
  id text primary key,                         -- ULID (the CloudEvent id)
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  type text not null,
  source text not null,
  subject text not null,
  data jsonb not null,
  trace_id text,
  created_at timestamptz not null default now(),
  dispatched_at timestamptz
);
create index outbox_pending on app.outbox (created_at) where dispatched_at is null;

create table app.job (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  kind text not null,
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  attempts int not null default 0,
  max_attempts int not null default 5,
  locked_until timestamptz,
  last_error text,
  done_at timestamptz,
  dedupe_key text unique
);
create index job_due on app.job (run_at) where done_at is null;

create table app.idempotency_key (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null, organization_id uuid not null references app.organization(id),
  key text not null,
  user_id uuid,
  route text not null,
  status_code int not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, key, route)
);

-- ── apply tenancy to every app table ───────────────────────────────────────────────────────────────
do $$
declare r record;
begin
  for r in select c.oid::regclass as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'app' and c.relkind = 'r'
  loop perform platform.apply_tenancy(r.t); end loop;
end $$;

create trigger audit_event_append_only before update or delete on app.audit_event
  for each row execute function platform.forbid_mutation();
create trigger resolution_ledger_append_only before update or delete on app.resolution_ledger
  for each row execute function platform.forbid_mutation();
create trigger disclosure_append_only before update or delete on app.disclosure_record
  for each row execute function platform.forbid_mutation();

create trigger customer_touch before update on app.customer for each row execute function app.touch_updated_at();
create trigger conversation_touch before update on app.conversation for each row execute function app.touch_updated_at();
create trigger ticket_touch before update on app.ticket for each row execute function app.touch_updated_at();
create trigger app_user_touch before update on app.app_user for each row execute function app.touch_updated_at();

grant usage on schema app to akili_app;
grant execute on all functions in schema app to akili_app;

-- ── system entry points (SECURITY DEFINER, owner-only logic, narrow results) ───────────────────────
-- Login lookup happens before any tenant context exists.
create or replace function platform.auth_find_user(p_email text)
returns table (user_id uuid, tenant_id uuid, organization_id uuid, password_hash text, mfa_enabled boolean,
               mfa_secret text, status text, tenant_status text)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select u.id, u.tenant_id, u.organization_id, u.password_hash, u.mfa_enabled, u.mfa_secret, u.status, t.status
  from app.app_user u join platform.tenant t on t.id = u.tenant_id
  where lower(u.email) = lower(p_email)
$$;

-- Resolves a session token hash to the principal and its organisation set.
create or replace function platform.auth_session(p_token_hash bytea)
returns table (session_id uuid, user_id uuid, tenant_id uuid, home_org uuid, org_ids uuid[], role text,
               name text, email text, tenant_slug text, tenant_name text)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select s.id, u.id, u.tenant_id, u.organization_id,
         array(select a.organization_id from app.user_org_access a where a.user_id = u.id order by 1),
         u.role, u.name, u.email, t.slug, t.name
  from app.session s
  join app.app_user u on u.id = s.user_id and u.status = 'active'
  join platform.tenant t on t.id = u.tenant_id and t.status = 'active'
  where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now()
$$;

-- Resolves a public web chat key to its connection (the widget has no user session).
create or replace function platform.resolve_widget_key(p_key text)
returns table (connection_id uuid, tenant_id uuid, organization_id uuid, default_queue_id uuid, config jsonb)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select c.id, c.tenant_id, c.organization_id, c.default_queue_id, c.config
  from app.channel_connection c join platform.tenant t on t.id = c.tenant_id and t.status = 'active'
  where c.kind = 'web_chat' and c.public_key = p_key and c.status = 'active'
$$;

-- Resolves an inbound channel address (WhatsApp phone_number_id, inbound email address).
create or replace function platform.resolve_channel_address(p_kind text, p_address text)
returns table (connection_id uuid, tenant_id uuid, organization_id uuid, default_queue_id uuid)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select c.id, c.tenant_id, c.organization_id, c.default_queue_id
  from app.channel_connection c join platform.tenant t on t.id = c.tenant_id and t.status = 'active'
  where c.kind = p_kind and lower(c.address) = lower(p_address) and c.status = 'active'
$$;

-- Outbox and job claims for the in-process dispatcher (cross-tenant by design; returns ids + context only).
create or replace function platform.claim_outbox(p_limit int)
returns table (id text, tenant_id uuid, organization_id uuid, type text, source text, subject text, data jsonb,
               trace_id text, created_at timestamptz)
language sql security definer set search_path = pg_catalog, app, platform as $$
  update app.outbox o set dispatched_at = now()
  where o.id in (select id from app.outbox where dispatched_at is null order by created_at
                 limit p_limit for update skip locked)
  returning o.id, o.tenant_id, o.organization_id, o.type, o.source, o.subject, o.data, o.trace_id, o.created_at
$$;

create or replace function platform.claim_jobs(p_limit int, p_lock_seconds int)
returns table (id uuid, tenant_id uuid, organization_id uuid, kind text, payload jsonb, attempts int)
language sql security definer set search_path = pg_catalog, app, platform as $$
  update app.job j set locked_until = now() + make_interval(secs => p_lock_seconds), attempts = j.attempts + 1
  where j.id in (select id from app.job where done_at is null and run_at <= now()
                 and (locked_until is null or locked_until < now()) and attempts < max_attempts
                 order by run_at limit p_limit for update skip locked)
  returning j.id, j.tenant_id, j.organization_id, j.kind, j.payload, j.attempts
$$;

revoke all on all functions in schema platform from public;
grant usage on schema platform to akili_app;
grant execute on function platform.auth_find_user(text), platform.auth_session(bytea),
  platform.resolve_widget_key(text), platform.resolve_channel_address(text, text),
  platform.claim_outbox(int), platform.claim_jobs(int, int) to akili_app;

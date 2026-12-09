-- 006: versioned admin configuration, user invitations, the Resolution Ledger's commercial fields, and the
-- AI's customer-confirmed resolution tool.

-- ── svc-config: draft / live / superseded versions of every admin-edited object ─────────────────────
-- Object ids are the admin console's own ids: a uuid for objects that project onto an operational table
-- (queues, SLA policies, AI agents …), any short text for objects the console only stores.
alter table app.config_version alter column object_id type text using object_id::text;
alter table app.config_version add column state text not null default 'live' check (state in ('draft', 'live', 'superseded'));
alter table app.config_version add column changes jsonb not null default '[]';
alter table app.config_version add column actor_name text;
alter table app.config_version add column updated_at timestamptz not null default now();
alter table app.config_version drop constraint config_version_object_type_object_id_version_key;
create unique index config_version_object on app.config_version (tenant_id, object_type, object_id, version);
-- At most one draft and one live version per object.
create unique index config_version_one_draft on app.config_version (tenant_id, object_type, object_id) where state = 'draft';
create unique index config_version_one_live on app.config_version (tenant_id, object_type, object_id) where state = 'live';

-- ── svc-identity: invitations ──────────────────────────────────────────────────────────────────────
alter table app.app_user add column invite_token_hash bytea;
alter table app.app_user add column invite_expires_at timestamptz;
alter table app.app_user add column last_active_at timestamptz;
create unique index app_user_invite on app.app_user (invite_token_hash) where invite_token_hash is not null;

-- Accepting an invitation happens before the person has a session, so it resolves the token as the
-- system and returns only what the accept step needs.
create or replace function platform.auth_find_invite(p_token_hash bytea)
returns table (user_id uuid, tenant_id uuid, organization_id uuid, email text, name text)
language sql stable security definer set search_path = pg_catalog, app as $$
  select u.id, u.tenant_id, u.organization_id, u.email, u.name from app.app_user u
  where u.invite_token_hash = p_token_hash and u.status = 'invited' and u.invite_expires_at > now()
$$;
grant execute on function platform.auth_find_invite(bytea) to akili_app;

-- ── svc-billing: Resolution Ledger lines carry what Part 21 §21.5.1 requires on every row ────────────
-- The ledger stays append-only: a state change is a new row that supersedes the previous one in the
-- chain (chain_id is the first row's id), never an edit.
alter table app.resolution_ledger add column chain_id uuid;
alter table app.resolution_ledger add column channel text;
alter table app.resolution_ledger add column language text;
alter table app.resolution_ledger add column basis text check (basis in ('customer_confirmed', 'tool_call_evidence',
  'no_reopen_window_elapsed_plus_entailment', 'csat_above_threshold', 'human_qa_agreement'));
alter table app.resolution_ledger add column dispute_state text not null default 'none'
  check (dispute_state in ('none', 'challenged', 'upheld', 'credited', 'vetoed'));
alter table app.resolution_ledger add column rate_usd numeric(10, 4) not null default 0;
alter table app.resolution_ledger add column tier_band text;
alter table app.resolution_ledger add column price_book text;
alter table app.resolution_ledger add column ai_agent_id uuid references app.ai_agent(id);
alter table app.resolution_ledger add column finalise_at timestamptz;
alter table app.resolution_ledger add column reason text;
create index resolution_ledger_chain on app.resolution_ledger (chain_id, created_at desc);
create index resolution_ledger_month on app.resolution_ledger (tenant_id, created_at desc);
create unique index resolution_ledger_one_claim on app.resolution_ledger (conversation_id) where supersedes is null;

-- ── svc-ai-orchestrator: the customer-confirmed close tool (prompt text is data, CLAUDE.md rule 7) ────
insert into platform.prompt_default (name, version, template, tools)
select 'support-agent', '2', template || $add$- When the customer has said in their own words that their question is answered or their problem is solved, and nothing else is open, thank them and call close_resolved with their exact words. Never call it because the customer went quiet, and never when you handed over or could not help.
$add$, tools || $tools$
{
  "close_resolved": "Close the conversation as resolved because the customer confirmed it. confirmation_quote must be the customer's own words from their latest message, copied exactly (for example 'that sorted it, thanks'). Send your closing reply with send_reply in the same turn, before this call."
}
$tools$::jsonb
from platform.prompt_default where name = 'support-agent' and version = '1';

-- Newest default by version number, not by insert time (one fresh database applies every migration in the same second).
create or replace function platform.default_prompt(p_name text)
returns table (version text, template text, tools jsonb)
language sql stable security definer set search_path = pg_catalog, platform as $$
  select version, template, tools from platform.prompt_default where name = p_name order by version::int desc limit 1
$$;

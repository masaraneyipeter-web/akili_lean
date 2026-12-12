-- Channel ownership: a tenant may only connect email addresses on domains the operator has verified for it.
-- (WhatsApp numbers are proven by the tenant's own Meta token at connect time; see gw-channel/connections.ts.)

-- Lower-case domains, set by the operator (provision --email-domain, or SQL in docs/runbooks/deploy.md).
alter table platform.tenant add column email_domains text[] not null default '{}';

create function platform.tenant_email_domains(p_tenant uuid) returns text[]
language sql stable security definer set search_path = pg_catalog, platform as $$
  select email_domains from platform.tenant where id = p_tenant
$$;
revoke all on function platform.tenant_email_domains(uuid) from public;
grant execute on function platform.tenant_email_domains(uuid) to akili_app;

-- Idempotency keys belong to one person and one concrete request: the same key from someone else, or on
-- another resource, is a different request. A row is reserved before the work runs (status_code null), so
-- concurrent duplicates cannot both run.
alter table app.idempotency_key drop constraint idempotency_key_tenant_id_key_route_key;
alter table app.idempotency_key alter column status_code drop not null, alter column response drop not null,
  add column request_hash bytea;
create unique index idempotency_key_scope on app.idempotency_key
  (tenant_id, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), key, route);

-- A two-factor code works once: the last accepted 30-second step is remembered, and earlier or equal steps are refused.
alter table app.app_user add column mfa_last_step bigint;

create function platform.auth_consume_totp_step(p_user uuid, p_step bigint) returns boolean
language sql volatile security definer set search_path = pg_catalog, app as $$
  with u as (update app.app_user set mfa_last_step = p_step where id = p_user and coalesce(mfa_last_step, -1) < p_step returning 1)
  select exists (select 1 from u)
$$;
revoke all on function platform.auth_consume_totp_step(uuid, bigint) from public;
grant execute on function platform.auth_consume_totp_step(uuid, bigint) to akili_app;

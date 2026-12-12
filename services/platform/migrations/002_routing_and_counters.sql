-- 002 — Routing sweep entry point and per-tenant ticket numbering.

-- Which tenant/organisation pairs have routable work right now (pending items or expired offers).
-- Cross-tenant by design for the in-process router; returns only ids.
create or replace function platform.routable_scopes()
returns table (tenant_id uuid, organization_id uuid)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select distinct w.tenant_id, w.organization_id from app.work_item w
  where w.state = 'pending' or (w.state = 'offered' and w.offer_expires_at < now())
     or (w.state = 'parked' and w.parked_until < now())
$$;

create table platform.ticket_counter (
  tenant_id uuid primary key references platform.tenant(id),
  last_number bigint not null default 1000
);

-- Next ticket number for the caller's tenant (from the transaction's context, never a parameter).
create or replace function platform.next_ticket_number()
returns bigint language plpgsql security definer set search_path = pg_catalog, app, platform as $$
declare n bigint; t uuid := app.current_tenant();
begin
  if t is null then raise exception 'no tenant context' using errcode = '42501'; end if;
  insert into platform.ticket_counter (tenant_id) values (t) on conflict (tenant_id) do nothing;
  update platform.ticket_counter set last_number = last_number + 1 where tenant_id = t returning last_number into n;
  return n;
end $$;

revoke all on function platform.routable_scopes(), platform.next_ticket_number() from public;
grant execute on function platform.routable_scopes(), platform.next_ticket_number() to akili_app;

-- All organisations of a tenant, for system actors working tenant-wide (the router, supervisors' roll-ups).
create or replace function platform.tenant_orgs(p_tenant uuid) returns uuid[]
language sql stable security definer set search_path = pg_catalog, app, platform as $$
  select coalesce(array_agg(id order by id), '{}') from app.organization where tenant_id = p_tenant
$$;
revoke all on function platform.tenant_orgs(uuid) from public;
grant execute on function platform.tenant_orgs(uuid) to akili_app;

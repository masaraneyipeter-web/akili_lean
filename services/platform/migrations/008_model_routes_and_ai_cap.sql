-- Model routes are tiers: economy, balanced (the default) and premium. The most capable and most expensive
-- model runs only where an admin chooses premium. The old 'standard' route meant the premium model; existing
-- agents move to balanced (no customer has gone live yet).
alter table app.ai_agent alter column model_route set default 'balanced';
update app.ai_agent set model_route = 'balanced' where model_route not in ('economy', 'balanced', 'premium');
alter table app.ai_agent add constraint ai_agent_model_route check (model_route in ('economy', 'balanced', 'premium'));

-- The operator's monthly AI cap for the whole customer (every organisation together), in USD. It sits above the
-- per-organisation budgets an admin sets in the console, and only the operator can change it (provision /
-- set-ai-cap). When it is reached, conversations go to people until the month turns.
alter table platform.tenant add column ai_monthly_cap_usd numeric not null default 50 check (ai_monthly_cap_usd >= 0);

create function platform.tenant_ai_cap(p_tenant uuid) returns numeric
language sql stable security definer set search_path = pg_catalog, platform as $$
  select ai_monthly_cap_usd from platform.tenant where id = p_tenant
$$;
revoke all on function platform.tenant_ai_cap(uuid) from public;
grant execute on function platform.tenant_ai_cap(uuid) to akili_app;

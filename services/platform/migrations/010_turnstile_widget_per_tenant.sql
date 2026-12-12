-- Cloudflare's free Turnstile plan allows 10 hostnames per widget, so the platform holds several widgets (named in
-- TURNSTILE_WIDGETS) and the operator assigns each customer one. Null: the default widget. Only the operator sets it,
-- on the host (set-human-check-widget); the name is not a secret, the widget keys stay in the environment.
alter table platform.tenant add column human_check_widget text check (human_check_widget ~ '^[a-z0-9-]{1,40}$');

-- The widget key lookup now also returns the customer's Turnstile widget. A function's result columns cannot change
-- in place, so it is dropped and created again, with the same grant.
drop function platform.resolve_widget_key(text);
create function platform.resolve_widget_key(p_key text)
returns table (connection_id uuid, tenant_id uuid, organization_id uuid, default_queue_id uuid, config jsonb, human_check_widget text)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select c.id, c.tenant_id, c.organization_id, c.default_queue_id, c.config, t.human_check_widget
  from app.channel_connection c join platform.tenant t on t.id = c.tenant_id and t.status = 'active'
  where c.kind = 'web_chat' and c.public_key = p_key and c.status = 'active'
$$;
revoke all on function platform.resolve_widget_key(text) from public;
grant execute on function platform.resolve_widget_key(text) to akili_app;

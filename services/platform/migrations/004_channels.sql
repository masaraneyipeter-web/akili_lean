-- 004: WhatsApp and email delivery (gw-channel).
-- An outbound message on WhatsApp or email is pending until the connector stores the provider's id in
-- external_id; delivery_error says why one failed. Templates sent outside the WhatsApp 24-hour window
-- carry their name, language and parameters, because Meta sends the approved text, not ours.

alter table app.message add column template jsonb;
alter table app.message add column delivery_error text;
create index message_by_external_id on app.message (organization_id, external_id) where external_id is not null;

-- Inbound webhooks know only an address; this resolves it to its connection, settings included.
create or replace function platform.resolve_channel_connection(p_kind text, p_address text)
returns table (connection_id uuid, tenant_id uuid, organization_id uuid, default_queue_id uuid, config jsonb)
language sql security definer set search_path = pg_catalog, app, platform as $$
  select c.id, c.tenant_id, c.organization_id, c.default_queue_id, c.config
  from app.channel_connection c join platform.tenant t on t.id = c.tenant_id and t.status = 'active'
  where c.kind = p_kind and lower(c.address) = lower(p_address) and c.status = 'active'
$$;
revoke all on function platform.resolve_channel_connection(text, text) from public;
grant execute on function platform.resolve_channel_connection(text, text) to akili_app;

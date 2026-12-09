-- 005: ticket lifecycle and SLA clocks (Annex A §A.5, §A.11), lean slice.
alter table app.ticket drop constraint ticket_status_check;
alter table app.ticket add constraint ticket_status_check check (status in ('new', 'open', 'assigned', 'in_progress', 'pending_customer',
  'pending_internal', 'pending_third_party', 'escalated', 'on_hold', 'resolved', 'closed', 'reopened', 'cancelled'));
alter table app.ticket
  add column channel text,
  add column pending_reason text,
  add column status_changed_at timestamptz not null default now(),
  add column first_response_at timestamptz,
  add column last_public_reply_at timestamptz,
  add column reopen_count int not null default 0,
  add column external_ref text;
create index ticket_by_conversation on app.ticket (conversation_id) where conversation_id is not null;
create index ticket_open on app.ticket (tenant_id, organization_id, status, updated_at desc);
create index ticket_by_assignee on app.ticket (assignee_user_id, status) where assignee_user_id is not null;

-- Customer waiting time: the clock that never pauses (A.11.2).
alter table app.sla_timer drop constraint sla_timer_kind_check;
alter table app.sla_timer add constraint sla_timer_kind_check check (kind in ('first_response', 'next_response', 'resolution', 'customer_waiting'));

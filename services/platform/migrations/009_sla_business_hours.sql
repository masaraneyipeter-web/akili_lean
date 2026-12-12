-- SLA clocks run on business hours. Each clock keeps the calendar it started under (null: always open), so a
-- later edit to a calendar never rewrites a clock already running. paused_ms now counts paused *business* time.
alter table app.sla_timer add column calendar jsonb;

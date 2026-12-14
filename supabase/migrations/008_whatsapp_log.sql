-- WhatsApp messages sent to the customer about each order: [{event, at, status, id?, error?}]
-- status: sent | delivered | read | failed | skipped. The WhatsApp webhook updates it by message id.
alter table public.orders add column if not exists wa_log jsonb not null default '[]'::jsonb;
create index if not exists orders_wa_log_idx on public.orders using gin (wa_log jsonb_path_ops);

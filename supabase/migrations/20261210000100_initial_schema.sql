-- Initial schema: a relational event envelope with a JSONB payload.
-- Development only until household membership and RLS policies are added.
create table public.events (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null,
    recorded_by uuid,
    event_type text not null check (event_type in ('FEED', 'DIAPER')),
    occurred_at timestamptz not null,
    created_at timestamptz not null default now(),
    payload jsonb not null check (jsonb_typeof(payload) = 'object')
);

create index events_household_occurred_at_idx
    on public.events (household_id, occurred_at desc);

alter table public.events enable row level security;

-- No client access until authentication and household membership policies exist.
revoke all on table public.events from anon, authenticated;

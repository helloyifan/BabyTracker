-- Add household membership and support multiple babies per household.
-- Client access remains disabled until authentication policies are introduced.
create table public.households (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now()
);

create table public.household_members (
    household_id uuid not null references public.households (id) on delete cascade,
    user_id uuid not null references auth.users (id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (household_id, user_id)
);

create index household_members_user_id_idx
    on public.household_members (user_id);

create table public.babies (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households (id) on delete cascade,
    name text not null,
    created_at timestamptz not null default now(),
    unique (household_id, id)
);

-- Preserve synthetic events by creating one placeholder baby per household.
insert into public.households (id)
select distinct household_id from public.events;

insert into public.babies (household_id, name)
select id, 'Placeholder baby' from public.households;

alter table public.events add column baby_id uuid;

update public.events as event
set baby_id = baby.id
from public.babies as baby
where baby.household_id = event.household_id;

alter table public.events
    alter column baby_id set not null,
    add constraint events_household_baby_fkey
        foreign key (household_id, baby_id)
        references public.babies (household_id, id);

create index events_household_baby_occurred_at_idx
    on public.events (household_id, baby_id, occurred_at desc);

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.babies enable row level security;

revoke all on table public.households, public.household_members, public.babies
    from public, anon, authenticated;

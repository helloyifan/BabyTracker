-- Existing babies remain active; archived babies and their history are retained.
alter table public.babies add column archived_at timestamptz;
grant update (archived_at) on public.babies to authenticated;

-- Serialize a new event with archiving the baby, including requests from stale clients.
create function public.prevent_archived_baby_events() returns trigger
language plpgsql set search_path = '' as $$
declare archived timestamptz;
begin
  select archived_at into archived from public.babies
    where id = new.baby_id and household_id = new.household_id for share;
  if not found then raise exception 'Baby not found or not accessible' using errcode = '42501'; end if;
  if archived is not null then raise exception 'This baby is archived. Restore the baby before recording an event.' using errcode = '23514'; end if;
  return new;
end $$;
create trigger events_active_baby before insert or update of baby_id, household_id on public.events
  for each row execute function public.prevent_archived_baby_events();

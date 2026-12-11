-- A user can create a household only through this atomic operation. Membership
-- cannot be added directly by clients; invitations will be added separately.
create function public.create_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    new_household_id uuid;
    current_user_id uuid := auth.uid();
begin
    if current_user_id is null then
        raise exception 'Authentication required' using errcode = '42501';
    end if;
    insert into public.households default values returning id into new_household_id;
    insert into public.household_members (household_id, user_id)
        values (new_household_id, current_user_id);
    return new_household_id;
end;
$$;

revoke all on function public.create_household() from public, anon;
grant execute on function public.create_household() to authenticated;

-- Members can see their own membership, but cannot grant membership to anyone.
grant select on public.household_members to authenticated;
create policy members_read_own_membership on public.household_members
    for select to authenticated using (user_id = (select auth.uid()));

grant select on public.households to authenticated;
create policy members_read_households on public.households
    for select to authenticated using (
        id in (select household_id from public.household_members
               where user_id = (select auth.uid()))
    );

grant select, insert, delete on public.babies to authenticated;
grant update (name) on public.babies to authenticated;
create policy members_read_babies on public.babies for select to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_add_babies on public.babies for insert to authenticated
    with check (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_edit_babies on public.babies for update to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())))
    with check (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_delete_babies on public.babies for delete to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));

-- Existing synthetic events can have no recorder. New events identify the caller.
alter table public.events alter column recorded_by set default auth.uid();
grant select, insert, delete on public.events to authenticated;
grant update (baby_id, event_type, occurred_at, payload) on public.events to authenticated;
create policy members_read_events on public.events for select to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_add_events on public.events for insert to authenticated
    with check (recorded_by = (select auth.uid()) and household_id in
        (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_edit_events on public.events for update to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())))
    with check (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));
create policy members_delete_events on public.events for delete to authenticated
    using (household_id in (select household_id from public.household_members where user_id = (select auth.uid())));

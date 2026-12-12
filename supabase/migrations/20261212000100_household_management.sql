-- Refuse ambiguous existing memberships rather than silently discard access.
do $$ begin
  if exists (select 1 from public.household_members group by user_id having count(*) > 1) then
    raise exception 'A user belongs to multiple households; resolve memberships before migrating';
  end if;
end $$;
alter table public.household_members add constraint household_members_one_per_user unique (user_id);
alter table public.households add column name text not null default 'My Family' check (length(trim(name)) between 1 and 100);
alter table public.households add column join_code text;
create unique index households_join_code_unique on public.households (upper(join_code));
create extension if not exists pgcrypto with schema extensions;

-- Rejection sampling avoids modulo bias, with cryptographically secure random bytes.
create function public.generate_household_code() returns text language plpgsql volatile security definer set search_path = '' as $$
declare alphabet constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; bytes bytea; n integer; result text := '';
begin
  while length(result) < 4 loop
    bytes := extensions.gen_random_bytes(8);
    for i in 0..7 loop
      n := get_byte(bytes, i);
      if n < 252 then result := result || substr(alphabet, (n % 36) + 1, 1); end if;
      exit when length(result) = 4;
    end loop;
  end loop;
  return result;
end $$;
revoke all on function public.generate_household_code() from public, anon, authenticated;

do $$ declare h record; begin
  for h in select id from public.households loop
    loop
      begin
        update public.households set join_code = public.generate_household_code() where id = h.id;
        exit;
      exception when unique_violation then null; end;
    end loop;
  end loop;
end $$;
alter table public.households alter column join_code set not null,
  add constraint household_join_code_format check (join_code ~ '^[A-Z0-9]{4}$');

-- Legacy recorder values are retained, including null for synthetic records.
alter table public.events rename column recorded_by to created_by;

-- A per-account fixed window survives failed attempts because join returns a status,
-- rather than raising an exception that would roll the counter back.
create table public.household_join_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  attempts integer not null
);
revoke all on public.household_join_limits from public, anon, authenticated;
alter table public.household_join_limits enable row level security;

create or replace function public.create_household() returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  loop
    begin
      insert into public.households (join_code) values (public.generate_household_code()) returning id into h;
      exit;
    exception when unique_violation then null; end;
  end loop;
  insert into public.household_members (household_id, user_id) values (h, uid);
  return h;
end $$;

create function public.join_household(code text) returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); attempts_now integer; h uuid;
begin
  if uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  insert into public.household_join_limits as limits (user_id, window_start, attempts) values (uid, clock_timestamp(), 1)
  on conflict (user_id) do update set
    window_start = case when limits.window_start <= clock_timestamp() - interval '15 minutes' then clock_timestamp() else limits.window_start end,
    attempts = case when limits.window_start <= clock_timestamp() - interval '15 minutes' then 1 else limits.attempts + 1 end
  returning attempts into attempts_now;
  if attempts_now > 10 then return 'rate_limited'; end if;
  if exists (select 1 from public.household_members where user_id = uid) then return 'already_member'; end if;
  -- Lock serializes joining with code rotation; a rotated code cannot be used afterward.
  select id into h from public.households where join_code = upper(trim(code)) for update;
  if h is null then return 'invalid_code'; end if;
  begin
    insert into public.household_members (household_id, user_id) values (h, uid);
  exception when unique_violation then return 'already_member'; end;
  return 'joined';
end $$;

create function public.rotate_household_code() returns text language plpgsql security definer set search_path = '' as $$
declare h uuid; new_code text;
begin
  select household_id into h from public.household_members where user_id = auth.uid();
  if h is null then raise exception 'Not a household member' using errcode = '42501'; end if;
  -- Lock membership so a concurrent removal cannot authorize a later rotation.
  perform 1 from public.household_members where household_id = h and user_id = auth.uid() for update;
  if not found then raise exception 'Not a household member' using errcode = '42501'; end if;
  loop
    begin
      new_code := public.generate_household_code();
      update public.households set join_code = new_code where id = h and join_code <> new_code;
      if found then return new_code; end if;
    exception when unique_violation then null; end;
  end loop;
end $$;

create function public.rename_household(new_name text) returns void language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  select household_id into h from public.household_members where user_id = auth.uid() for update;
  if h is null then raise exception 'Not a household member' using errcode = '42501'; end if;
  if new_name is null or length(trim(new_name)) not between 1 and 100 then raise exception 'Enter a name of 1 to 100 characters'; end if;
  update public.households set name = trim(new_name) where id = h;
end $$;

create function public.remove_household_member(member_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  -- Serialize competing member removals and require current membership at execution.
  select household_id into h from public.household_members where user_id = auth.uid();
  if h is null then raise exception 'Not a household member' using errcode = '42501'; end if;
  perform 1 from public.households where id = h for update;
  if not exists (select 1 from public.household_members where household_id = h and user_id = auth.uid()) then raise exception 'Not a household member' using errcode = '42501'; end if;
  delete from public.household_members where household_id = h and user_id = member_id;
  if not found then raise exception 'Member not found'; end if;
end $$;

create function public.list_household_members() returns table (user_id uuid, display_name text) language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), nullif(u.email, ''), 'Member')
  from public.household_members m join auth.users u on u.id = m.user_id
  where m.household_id in (select household_id from public.household_members where user_id = auth.uid())
  order by m.created_at, m.user_id
$$;
revoke all on function public.join_household(text), public.rotate_household_code(), public.rename_household(text), public.remove_household_member(uuid), public.list_household_members() from public, anon;
grant execute on function public.join_household(text), public.rotate_household_code(), public.rename_household(text), public.remove_household_member(uuid), public.list_household_members() to authenticated;

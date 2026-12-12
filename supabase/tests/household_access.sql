begin;
select plan(14);

insert into auth.users (id, aud, role) values
    ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated'),
    ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated');
insert into public.households (id, join_code) values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A001'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B001');
insert into public.household_members (household_id, user_id) values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222');
insert into public.babies (id, household_id, name) values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B');
insert into public.events (id, household_id, baby_id, event_type, occurred_at, payload) values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'FEED', now(), '{}'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'FEED', now(), '{}');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select is((select count(*) from public.households where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 1::bigint, 'only own household visible');
select is((select count(*) from public.household_members where household_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 1::bigint, 'only own membership visible');
select is((select count(*) from public.babies where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 1::bigint, 'only own babies visible');
select is((select count(*) from public.events where id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')), 1::bigint, 'only own events visible');
select throws_ok($$insert into public.household_members values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111')$$, '42501', null, 'cannot add membership');
select throws_ok($$insert into public.babies (household_id, name) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'intruder')$$, '42501', null, 'cannot add baby to another household');
select throws_ok($$insert into public.events (household_id, baby_id, event_type, occurred_at, payload) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'FEED', now(), '{}')$$, '42501', null, 'cannot add event to another household');
select throws_ok($$insert into public.events (household_id, baby_id, created_by, event_type, occurred_at, payload) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'FEED', now(), '{}')$$, '42501', null, 'cannot impersonate recorder');
select is_empty($$update public.babies set name = 'changed' where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' returning id$$, 'cannot edit another household baby');
select is_empty($$delete from public.events where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' returning id$$, 'cannot delete another household event');
select lives_ok($$insert into public.events (household_id, baby_id, event_type, occurred_at, payload) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'FEED', now(), '{}')$$, 'member can add an event');
select throws_ok($$select public.create_household()$$, '23505', null, 'member cannot create a second household');
reset role;
set local role anon;
select throws_ok($$select * from public.events$$, '42501', null, 'anonymous user cannot read events');
select throws_ok($$select public.create_household()$$, '42501', null, 'anonymous user cannot create household');
select * from finish();
rollback;

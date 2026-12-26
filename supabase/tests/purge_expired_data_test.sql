-- 보관 기간이 지난 데이터 삭제. 실행: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- 준비: 사용자 a와 가계부. 거래는 삭제 전/29일 전/31일 전 삭제로 나눈다.
insert into auth.users (id, instance_id, aud, role, email)
values ('aaaaaaaa-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@purge.test');
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select create_user_profile('aaaaaaaa-0000-4000-8000-0000000000a1', 'a@purge.test', 'a');

create temp table t as select id as live_ledger from ledgers where created_by = 'aaaaaaaa-0000-4000-8000-0000000000a1';

create function pg_temp.add_transaction(p_ledger uuid, p_title text, p_deleted_at timestamptz) returns void language sql as $$
  insert into transactions (ledger_id, category_id, created_by, paid_by, amount, type, title, transaction_date, deleted_at)
  select p_ledger, c.id, 'aaaaaaaa-0000-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-0000000000a1', 1000, 'expense', p_title, current_date, p_deleted_at
  from categories c where c.ledger_id = p_ledger and c.type = 'expense' limit 1;
$$;
select pg_temp.add_transaction(live_ledger, 'purge 사용 중', null) from t;
select pg_temp.add_transaction(live_ledger, 'purge 29일', now() - interval '29 days') from t;
select pg_temp.add_transaction(live_ledger, 'purge 31일', now() - interval '31 days') from t;

-- 31일 전에 지운 가계부. 안의 거래는 지운 표시가 없다(가계부만 지우면 이렇게 된다).
insert into ledgers (id, name, created_by) values
  ('cccccccc-0000-4000-8000-0000000000c1', 'purge 31일 가계부', 'aaaaaaaa-0000-4000-8000-0000000000a1'),
  ('cccccccc-0000-4000-8000-0000000000c2', 'purge 29일 가계부', 'aaaaaaaa-0000-4000-8000-0000000000a1');
insert into categories (ledger_id, name, type) values ('cccccccc-0000-4000-8000-0000000000c1', 'purge 분류', 'expense');
select pg_temp.add_transaction('cccccccc-0000-4000-8000-0000000000c1', 'purge 지운 가계부 안', null);
update ledgers set deleted_at = now() - interval '31 days' where id = 'cccccccc-0000-4000-8000-0000000000c1';
update ledgers set deleted_at = now() - interval '29 days' where id = 'cccccccc-0000-4000-8000-0000000000c2';

insert into auth.audit_log_entries (instance_id, id, payload, created_at, ip_address) values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-0000000000d1', '{"action":"login"}', now() - interval '13 months', ''),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-0000000000d2', '{"action":"login"}', now() - interval '11 months', '');

select lives_ok($$ create temp table result as select purge_expired_data() as r $$, '오류 없이 실행된다');

select is_empty($$ select 1 from transactions where title = 'purge 31일' $$, '지운 지 30일 지난 거래는 완전히 삭제한다');
select isnt_empty($$ select 1 from transactions where title = 'purge 29일' $$, '30일이 안 된 거래는 남긴다');
select isnt_empty($$ select 1 from transactions where title = 'purge 사용 중' $$, '지우지 않은 거래는 남긴다');
select is_empty($$ select 1 from ledgers where name = 'purge 31일 가계부' $$, '지운 지 30일 지난 가계부는 완전히 삭제한다');
select is_empty($$ select 1 from transactions where title = 'purge 지운 가계부 안' $$, '그 가계부 안의 거래도 삭제한다');
select isnt_empty($$ select 1 from ledgers where name = 'purge 29일 가계부' $$, '30일이 안 된 가계부는 남긴다');
select isnt_empty($$ select 1 from ledgers, t where id = live_ledger $$, '사용 중인 가계부는 남긴다');
select is_empty($$ select 1 from auth.audit_log_entries where id = 'dddddddd-0000-4000-8000-0000000000d1' $$, '1년 지난 로그인 기록은 삭제한다');
select isnt_empty($$ select 1 from auth.audit_log_entries where id = 'dddddddd-0000-4000-8000-0000000000d2' $$, '1년이 안 된 로그인 기록은 남긴다');

select ok(
  not has_function_privilege('anon', 'purge_expired_data()', 'execute')
  and not has_function_privilege('authenticated', 'purge_expired_data()', 'execute'),
  '앱 사용자와 비로그인은 실행할 수 없다');

-- 탈퇴 기록에는 이메일에서 만든 값을 남기지 않는다
select hasnt_column('public', 'deleted_accounts', 'email_hash', '변환한 이메일 값을 저장하지 않는다');
update profiles set deleted_at = now() - interval '31 days', created_at = '2026-01-02 03:04:05+00' where id = 'aaaaaaaa-0000-4000-8000-0000000000a1';
select ok(process_account_deletions()::text not like '%@purge.test%', '배치 결과에 이메일이 없다');

select results_eq(
  $$ select signed_up_at from deleted_accounts where original_user_id = 'aaaaaaaa-0000-4000-8000-0000000000a1' $$,
  $$ values ('2026-01-02 03:04:05+00'::timestamptz) $$, '탈퇴 기록에 가입일을 남긴다');

select * from finish();
rollback;

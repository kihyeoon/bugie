-- 회원 탈퇴 30일 뒤 삭제 배치와 유예 기간 복구. 실행: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- 사용자: a(탈퇴), b(남는 사람). 앱과 같은 순서로 탈퇴를 흉내 낸다.
create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.new_user(p_user uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email)
  values (p_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_name || '@deletion.test');
  perform pg_temp.act_as(p_user);
  perform create_user_profile(p_user, p_name || '@deletion.test', p_name);
end $$;

-- ProfileService.deleteAccount: 가계부에서 나간 뒤 프로필 탈퇴
create function pg_temp.withdraw(p_user uuid) returns void language plpgsql as $$
begin
  perform pg_temp.act_as(p_user);
  delete from ledger_members where user_id = p_user;
  perform soft_delete_profile();
end $$;

create function pg_temp.add_transaction(p_ledger uuid, p_user uuid, p_title text) returns void language sql as $$
  insert into transactions (ledger_id, category_id, created_by, paid_by, amount, type, title, description, transaction_date)
  select p_ledger, c.id, p_user, p_user, 1000, 'expense', p_title, '메모', current_date
  from categories c where c.ledger_id = p_ledger and c.type = 'expense' limit 1;
$$;

select pg_temp.new_user('aaaaaaaa-0000-4000-8000-000000000001', 'a');
select pg_temp.new_user('bbbbbbbb-0000-4000-8000-000000000001', 'b');

create temp table t as
select (select id from ledgers where created_by = 'aaaaaaaa-0000-4000-8000-000000000001') as a_ledger,
       (select id from ledgers where created_by = 'bbbbbbbb-0000-4000-8000-000000000001') as b_ledger;

insert into ledger_members (ledger_id, user_id, role)
select b_ledger, 'aaaaaaaa-0000-4000-8000-000000000001', 'member' from t;
select pg_temp.add_transaction(a_ledger, 'aaaaaaaa-0000-4000-8000-000000000001', 'a 혼자') from t;
select pg_temp.add_transaction(b_ledger, 'aaaaaaaa-0000-4000-8000-000000000001', 'a가 b 가계부에') from t;
insert into payment_methods (ledger_id, owner_id, is_shared, name)
select a_ledger, 'aaaaaaaa-0000-4000-8000-000000000001', false, 'a 카드' from t;

-- 1) 유예 기간 안에 다시 로그인하면 복구된다
select pg_temp.withdraw('aaaaaaaa-0000-4000-8000-000000000001');
select process_account_deletions();
select is((select count(*) from ledgers, t where id = a_ledger), 1::bigint, '30일 전에는 배치가 가계부를 지우지 않는다');
select is(restore_deleted_account('aaaaaaaa-0000-4000-8000-000000000001')->>'success', 'true', '복구에 성공한다');
select results_eq(
  $$ select m.role::text from ledger_members m, t where m.ledger_id = a_ledger and m.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  array['owner'], '복구하면 내가 만든 가계부의 소유자로 돌아온다');
select is_empty(
  $$ select 1 from ledger_members m, t where m.ledger_id = b_ledger and m.user_id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  '남의 가계부에는 자동으로 돌아가지 않는다');

-- 2) 30일이 지나면 혼자 쓰던 가계부까지 지운다
select pg_temp.withdraw('aaaaaaaa-0000-4000-8000-000000000001');
update profiles set deleted_at = now() - interval '31 days' where id = 'aaaaaaaa-0000-4000-8000-000000000001';
select is(process_account_deletions()->>'deleted_count', '1', '배치가 계정 하나를 처리한다');
select is_empty($$ select 1 from profiles where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$, '프로필이 지워진다');
select is_empty($$ select 1 from ledgers, t where id = a_ledger $$, '혼자 쓰던 가계부가 지워진다');
select is_empty($$ select 1 from transactions where title = 'a 혼자' $$, '그 가계부의 거래가 지워진다');
select is_empty($$ select 1 from categories, t where ledger_id = a_ledger $$, '그 가계부의 카테고리가 지워진다');
select is_empty($$ select 1 from payment_methods where name = 'a 카드' $$, '그 가계부의 결제 수단이 지워진다');
select results_eq(
  $$ select created_by, paid_by from transactions where title = 'a가 b 가계부에' $$,
  $$ values (null::uuid, null::uuid) $$, '남의 가계부에 적은 거래는 남고 작성자만 비운다');

-- 3) 유예 기간에 초대 링크로 들어온 사람이 있으면 가계부를 남긴다
select pg_temp.new_user('aaaaaaaa-0000-4000-8000-000000000002', 'c');
create temp table t2 as select id as c_ledger from ledgers where created_by = 'aaaaaaaa-0000-4000-8000-000000000002';
select pg_temp.withdraw('aaaaaaaa-0000-4000-8000-000000000002');
insert into ledger_members (ledger_id, user_id, role) select c_ledger, 'bbbbbbbb-0000-4000-8000-000000000001', 'member' from t2;
update profiles set deleted_at = now() - interval '31 days' where id = 'aaaaaaaa-0000-4000-8000-000000000002';
select process_account_deletions();
select isnt_empty($$ select 1 from ledgers, t2 where id = c_ledger $$, '다른 멤버가 있는 가계부는 남는다');
select isnt_empty($$ select 1 from ledgers, t where id = b_ledger $$, '관계없는 사람의 가계부는 그대로다');

-- 4) 탈퇴 전에 이미 지운 공유 가계부는 멤버 기록이 남아 있어도 함께 지운다
select pg_temp.new_user('aaaaaaaa-0000-4000-8000-000000000003', 'd');
create temp table t3 as select id as d_ledger from ledgers where created_by = 'aaaaaaaa-0000-4000-8000-000000000003';
insert into ledger_members (ledger_id, user_id, role) select d_ledger, 'bbbbbbbb-0000-4000-8000-000000000001', 'member' from t3;
select soft_delete_ledger(d_ledger) from t3;
select pg_temp.withdraw('aaaaaaaa-0000-4000-8000-000000000003');
update profiles set deleted_at = now() - interval '31 days' where id = 'aaaaaaaa-0000-4000-8000-000000000003';
select process_account_deletions();
select is_empty($$ select 1 from ledgers, t3 where id = d_ledger $$, '이미 지운 공유 가계부도 지워진다');

select * from finish();
rollback;

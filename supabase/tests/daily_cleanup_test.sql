-- 매일 삭제 작업과 Slack 알림. 실행: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- 준비: 이 시험만의 웹훅 주소와 빈 실행 기록. 끝나면 모두 되돌린다.
delete from vault.secrets where name = 'feedback_slack_webhook_url';
select vault.create_secret('http://localhost:9/cleanup-test', 'feedback_slack_webhook_url');
delete from deletion_job_logs;

create function pg_temp.slack_messages() returns setof text language sql as $$
  select convert_from(body, 'utf8')::jsonb->>'text' from net.http_request_queue
  where url = 'http://localhost:9/cleanup-test' order by id;
$$;

create function pg_temp.withdrawn_user(p_user uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email)
  values (p_user, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_name || '@cleanup.test');
  insert into auth.identities (provider_id, user_id, identity_data, provider)
  values (p_user::text, p_user, '{}', 'google');
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform create_user_profile(p_user, p_name || '@cleanup.test', p_name);
  update profiles set deleted_at = now() - interval '31 days' where id = p_user;
end $$;

-- 1) 지울 것이 없어도 실행 기록은 남고, 알림은 보내지 않는다
select lives_ok('select run_daily_cleanup()', '지울 것이 없어도 실행된다');
select is((select count(*) from deletion_job_logs), 1::bigint, '실행 기록을 남긴다');
select is((select count(*) from pg_temp.slack_messages()), 0::bigint, '문제가 없으면 알리지 않는다');

-- 2) 한 사람의 로그인 계정을 지울 수 없어도 나머지는 지운다
select pg_temp.withdrawn_user('aaaaaaaa-0000-4000-8000-0000000000b1', 'ok');
select pg_temp.withdrawn_user('aaaaaaaa-0000-4000-8000-0000000000b2', 'blocked');
select pg_temp.withdrawn_user('aaaaaaaa-0000-4000-8000-0000000000b3', 'recent');
update profiles set deleted_at = now() - interval '29 days' where id = 'aaaaaaaa-0000-4000-8000-0000000000b3';
create table public.cleanup_test_block (user_id uuid references auth.users (id));
insert into public.cleanup_test_block values ('aaaaaaaa-0000-4000-8000-0000000000b2');
delete from deletion_job_logs;
select run_daily_cleanup();

select is_empty($$ select 1 from profiles where id = 'aaaaaaaa-0000-4000-8000-0000000000b1' $$, '프로필을 지운다');
select is_empty($$ select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000b1' $$, '로그인 계정도 함께 지운다');
select is_empty($$ select 1 from auth.identities where user_id = 'aaaaaaaa-0000-4000-8000-0000000000b1' $$, '구글·애플 연결 정보도 지운다');
select isnt_empty($$ select 1 from deleted_accounts where original_user_id = 'aaaaaaaa-0000-4000-8000-0000000000b1' and auth_deleted_at is not null $$, '탈퇴 기록에 삭제 시각을 남긴다');
select isnt_empty($$ select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000b3' $$, '30일이 안 된 계정은 남긴다');
select isnt_empty($$ select 1 from profiles where id = 'aaaaaaaa-0000-4000-8000-0000000000b2' $$, '실패한 사람은 프로필도 되돌려 다음에 다시 시도한다');
select is_empty($$ select 1 from deleted_accounts where original_user_id = 'aaaaaaaa-0000-4000-8000-0000000000b2' $$, '실패한 사람은 탈퇴 기록도 남기지 않는다');
select results_eq(
  $$ select profiles_processed, deleted_auth_count, error_count, errors->0->>'user_id' from deletion_job_logs $$,
  $$ values (1, 1, 1, 'aaaaaaaa-0000-4000-8000-0000000000b2') $$, '성공과 실패를 기록한다');
select is((select count(*) from pg_temp.slack_messages()), 1::bigint, '실패하면 한 번 알린다');
select ok((select bool_and(m not like '%aaaaaaaa-%' and m not like '%@%') from pg_temp.slack_messages() m), '알림에 회원 ID와 이메일이 없다');

-- 3) 원인이 사라지면 다음 실행에서 지운다
delete from public.cleanup_test_block;
select run_daily_cleanup();
select is_empty($$ select 1 from auth.users where id = 'aaaaaaaa-0000-4000-8000-0000000000b2' $$, '다음 실행에서 다시 시도해 지운다');

-- 4) 기간 지난 데이터 삭제가 실패해도 기록하고 알린다
create or replace function public.purge_expired_data() returns json language plpgsql as $$ begin raise exception '시험용 실패'; end $$;
delete from deletion_job_logs;
select run_daily_cleanup();
select results_eq(
  $$ select error_count, errors->0->>'step' from deletion_job_logs $$, $$ values (1, 'purge') $$, '기간 지난 데이터 삭제 실패를 기록한다');
select is((select count(*) from pg_temp.slack_messages()), 2::bigint, '이 실패도 알린다');

-- 5) 매주 보내는 요약
delete from deletion_job_logs;
insert into deletion_job_logs (executed_at, profiles_processed, error_count)
select now() - n * interval '1 day', 1, 0 from generate_series(0, 6) n;
select send_cleanup_report();
select matches((select m from pg_temp.slack_messages() m offset 2), '^✅.*7번', '7번 모두 실행됐으면 정상으로 알린다');
delete from deletion_job_logs;
select send_cleanup_report();
select matches((select m from pg_temp.slack_messages() m offset 3), '^⚠️.*0번', '실행되지 않았으면 경고로 알린다');

-- 6) 웹훅이 없는 환경(로컬)에서도 작업은 된다
delete from vault.secrets where name = 'feedback_slack_webhook_url';
select lives_ok('select send_cleanup_report()', '웹훅 주소가 없으면 조용히 넘어간다');

-- 7) 예약과 권한
select results_eq(
  $$ select jobname::text, schedule::text from cron.job where jobname in ('daily-cleanup', 'weekly-cleanup-report') and active order by 1 $$,
  $$ values ('daily-cleanup', '0 18 * * *'), ('weekly-cleanup-report', '0 0 * * 1') $$,
  '매일 새벽 3시와 월요일 오전 9시(한국 시간)에 예약돼 있다');
select ok(
  not exists (
    select 1 from unnest(array['delete_expired_accounts()', 'run_daily_cleanup()', 'send_cleanup_report()', 'notify_slack(text)']) f,
                  unnest(array['anon', 'authenticated', 'service_role']) r
    where has_function_privilege(r, 'public.' || f, 'execute')),
  '데이터베이스 안에서만 실행할 수 있다');
select is((select count(*) from cron.job where jobname in ('daily-cleanup', 'weekly-cleanup-report') and username <> 'postgres'), 0::bigint, 'postgres 권한으로 실행한다');

select * from finish();
rollback;

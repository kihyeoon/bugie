-- 탈퇴 계정과 보관 기간이 지난 데이터 삭제를 GitHub Actions에서 pg_cron으로 옮긴다. (BGI-26)
--
-- GitHub 예약은 저장소에 60일간 활동이 없으면 멈춘다(2026년에 6개월간 멈췄다).
-- 또 프로필과 로그인 계정을 따로 지워, 로그인 계정 삭제가 실패하면 다시 시도하지 않았다.
-- 이제 한 사람의 삭제는 전부 되거나 전부 되돌려지고, 실패한 사람은 다음 날 다시 시도한다.
--
-- 반영하기 전에 GitHub 예약을 끈다: gh workflow disable process-account-deletions.yml
-- 옛 함수 process_account_deletions()는 되돌릴 때를 위해 남겨 두고, 자동 실행을 확인한 뒤 지운다.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- 1) 탈퇴 30일이 지난 계정 삭제
create function public.delete_expired_accounts()
returns json
language plpgsql
security definer          -- auth.users를 지운다
set search_path = public
as $$
declare
  v_profile record;
  v_deleted integer := 0;
  v_errors  jsonb := '[]';
begin
  for v_profile in
    select id, created_at, deleted_at from profiles
    where deleted_at <= now() - interval '30 days'
    order by deleted_at
  loop
    begin
      insert into deleted_accounts (original_user_id, signed_up_at, deleted_at, auth_deleted_at)
      values (v_profile.id, v_profile.created_at, v_profile.deleted_at, now())
      on conflict (original_user_id) do update set auth_deleted_at = excluded.auth_deleted_at;

      -- created_by가 비워지기 전에 찾아야 해서 프로필보다 먼저 지운다
      perform delete_solo_ledgers(v_profile.id);
      delete from profiles where id = v_profile.id;
      delete from auth.users where id = v_profile.id;

      v_deleted := v_deleted + 1;
    exception when others then
      v_errors := v_errors || jsonb_build_object('step', 'account', 'user_id', v_profile.id, 'error', sqlerrm);
    end;
  end loop;

  return json_build_object('deleted', v_deleted, 'errors', v_errors);
end;
$$;

-- 2) Slack 알림. 의견 알림과 같은 채널을 쓰고, 개인정보는 넣지 않는다.
create function public.notify_slack(p_text text)
returns void
language plpgsql
security definer          -- vault를 읽는다
set search_path = public
as $$
declare
  v_url text;
begin
  select decrypted_secret into v_url
  from vault.decrypted_secrets where name = 'feedback_slack_webhook_url';

  -- 로컬처럼 웹훅 주소가 없는 환경에서는 조용히 넘어간다
  if v_url is not null then
    perform net.http_post(url := v_url, body := jsonb_build_object('text', p_text));
  end if;
exception when others then
  -- 알림 실패가 삭제를 되돌리면 안 된다
  raise warning 'notify_slack 실패: %', sqlerrm;
end;
$$;

-- 3) 매일 실행하는 작업
create function public.run_daily_cleanup()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_started_at  timestamptz := clock_timestamp();
  v_accounts    json;
  v_purged      json;
  v_errors      jsonb;
  v_error_count integer;
begin
  v_accounts := delete_expired_accounts();
  v_errors := (v_accounts->'errors')::jsonb;

  begin
    v_purged := purge_expired_data();
  exception when others then
    v_errors := v_errors || jsonb_build_object('step', 'purge', 'error', sqlerrm);
  end;

  v_error_count := jsonb_array_length(v_errors);

  insert into deletion_job_logs (profiles_processed, deleted_auth_count, error_count, errors, details, created_by)
  values (
    (v_accounts->>'deleted')::integer,
    (v_accounts->>'deleted')::integer,
    v_error_count,
    nullif(v_errors, '[]'),
    json_build_object(
      'purged', v_purged,
      'duration_ms', round(extract(epoch from clock_timestamp() - v_started_at) * 1000)
    ),
    'pg_cron'
  );

  if v_error_count > 0 then
    perform notify_slack(format(
      '🚨 부기 데이터 삭제 작업에서 %s건 실패 · 내일 다시 시도합니다 · 원인은 deletion_job_logs에서 확인',
      v_error_count
    ));
  end if;
end;
$$;

-- 4) 매주 보내는 요약. 매일 작업과 따로 예약해, 매일 작업이 멈춘 것도 드러나게 한다.
create function public.send_cleanup_report()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_runs     integer;
  v_accounts integer;
  v_errors   integer;
begin
  select count(*), coalesce(sum(profiles_processed), 0), coalesce(sum(error_count), 0)
  into v_runs, v_accounts, v_errors
  from deletion_job_logs
  where executed_at > now() - interval '7 days';

  perform notify_slack(format(
    '%s 부기 데이터 삭제 작업 · 최근 7일 동안 %s번 실행 · 탈퇴 계정 %s개 삭제 · 실패 %s건',
    case when v_runs >= 7 and v_errors = 0 then '✅' else '⚠️' end,
    v_runs, v_accounts, v_errors
  ));
end;
$$;

-- 5) pg_cron(postgres)만 실행한다. API로는 부를 수 없다.
revoke execute on function
  public.delete_expired_accounts(),
  public.notify_slack(text),
  public.run_daily_cleanup(),
  public.send_cleanup_report()
from public, anon, authenticated, service_role;

-- 6) 예약. pg_cron은 UTC를 쓴다.
select cron.schedule('daily-cleanup', '0 18 * * *', 'select public.run_daily_cleanup()');               -- 매일 03:00 KST
select cron.schedule('weekly-cleanup-report', '0 0 * * 1', 'select public.send_cleanup_report()');      -- 월요일 09:00 KST

comment on table public.deletion_job_logs is '탈퇴 계정·보관 기간 지난 데이터 삭제 작업의 실행 기록 (pg_cron daily-cleanup)';

notify pgrst, 'reload schema';

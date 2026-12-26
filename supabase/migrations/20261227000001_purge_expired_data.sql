-- 처리방침에 적은 보관 기간이 지난 데이터를 매일 지운다.
--
-- 앱에서 지운 거래·가계부는 deleted_at만 찍히고 남아 있었다. 정리 함수(cleanup_old_deleted_data)는
-- 부르는 곳이 없었고, 지우지 않은 거래가 든 가계부에서는 외래키 때문에 실패할 수 있었다.
-- 탈퇴 기록의 email_hash는 쓰는 곳이 없어 저장하지 않는다.
--
-- 이 마이그레이션은 기간이 지난 데이터를 지우지 않는다. 삭제는 배치(scripts/process-deletions.js)가 부를 때 일어난다.
-- 바로 없어지는 것은 deleted_accounts.email_hash 열과 deletion_job_logs.errors의 이메일이다.

-- 1) 보관 기간이 지난 데이터 삭제
create function public.purge_expired_data()
returns json
language plpgsql
security definer          -- auth.audit_log_entries는 service_role이 지울 수 없다
set search_path = public
as $$
declare
  v_ledger_ids   uuid[];
  v_transactions integer;
  v_ledgers      integer;
  v_auth_logs    integer;
begin
  select coalesce(array_agg(id), '{}') into v_ledger_ids
  from ledgers where deleted_at < now() - interval '30 days';

  -- transactions.category_id가 RESTRICT라 거래를 먼저 지운다. 나머지는 가계부를 따라 CASCADE로 지워진다.
  delete from transactions
  where deleted_at < now() - interval '30 days' or ledger_id = any(v_ledger_ids);
  get diagnostics v_transactions = row_count;

  delete from ledgers where id = any(v_ledger_ids);
  get diagnostics v_ledgers = row_count;

  delete from auth.audit_log_entries where created_at < now() - interval '1 year';
  get diagnostics v_auth_logs = row_count;

  return json_build_object('transactions', v_transactions, 'ledgers', v_ledgers, 'auth_logs', v_auth_logs);
end;
$$;

revoke execute on function public.purge_expired_data() from anon, authenticated, public;
grant execute on function public.purge_expired_data() to service_role;

-- 2) 대신하게 된 함수와 쓰지 않는 함수 제거
drop function public.cleanup_old_deleted_data();
drop function public.process_account_deletions_clean();

-- 3) 탈퇴 기록에 가입일을 남긴다. 프로필이 지워지면 월별 가입자 수와 이용 기간을 알 수 없게 된다.
--    이미 탈퇴한 사람은 로그인 기록에서 찾는다(1년 지난 기록은 곧 지워지므로 지금 옮긴다).
alter table public.deleted_accounts add column signed_up_at timestamptz;

update public.deleted_accounts d
set signed_up_at = s.signed_up_at
from (
  select payload->'traits'->>'user_id' as user_id, payload->>'actor_id' as actor_id, min(created_at) as signed_up_at
  from auth.audit_log_entries
  where payload->>'action' = 'user_signedup'
  group by 1, 2
) s
where d.original_user_id::text = coalesce(s.user_id, s.actor_id);

-- 4) 탈퇴 기록에서 이메일에서 만든 값 제거. 배치 결과에도 이메일을 싣지 않는다(GitHub Actions로 나간다)
CREATE OR REPLACE FUNCTION public.process_account_deletions()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted_count INTEGER := 0;
  v_profiles_to_delete jsonb := '[]'::jsonb;
  v_result RECORD;
  v_start_time TIMESTAMP := NOW();
  v_end_time TIMESTAMP;
BEGIN
  -- 중복 실행 방지를 위한 advisory lock
  IF NOT pg_try_advisory_xact_lock(2147483647) THEN
    RETURN json_build_object(
      'success', false,
      'error', 'Another deletion process is already running'
    );
  END IF;

  -- 30일 경과한 탈퇴 계정 처리
  FOR v_result IN 
    SELECT id, created_at, deleted_at
    FROM profiles
    WHERE deleted_at IS NOT NULL
      AND deleted_at <= NOW() - INTERVAL '30 days'
      AND email NOT LIKE 'deleted-%'  -- 이미 처리된 것 제외
    ORDER BY deleted_at ASC
    LIMIT 50
  LOOP
    BEGIN
      -- 1. 탈퇴 기록 (회원 ID와 날짜만)
      INSERT INTO deleted_accounts (original_user_id, signed_up_at, deleted_at)
      VALUES (v_result.id, v_result.created_at, v_result.deleted_at)
      ON CONFLICT (original_user_id) DO NOTHING;
      
      -- 2. 혼자 쓰던 가계부 삭제 (created_by가 비워지기 전에 찾아야 한다)
      PERFORM public.delete_solo_ledgers(v_result.id);

      -- 3. profiles 삭제
      -- CASCADE: ledger_members 자동 삭제
      -- SET NULL: 남의 가계부에 적은 transactions, budgets의 created_by 자동 NULL 처리
      DELETE FROM profiles WHERE id = v_result.id;
      
      -- 4. auth.users 삭제 대상 목록에 추가
      v_profiles_to_delete := v_profiles_to_delete || jsonb_build_object(
        'user_id', v_result.id,
        'deleted_at', v_result.deleted_at
      );
      
      v_deleted_count := v_deleted_count + 1;
      
    EXCEPTION WHEN OTHERS THEN
      -- 개별 사용자 처리 실패 시 로그만 남기고 계속 진행
      RAISE WARNING 'Failed to process user %: %', v_result.id, SQLERRM;
    END;
  END LOOP;
  
  v_end_time := NOW();
  
  -- 처리 결과 반환
  RETURN json_build_object(
    'success', true,
    'deleted_count', v_deleted_count,
    'profiles_to_delete', v_profiles_to_delete,
    'processed_at', v_start_time,
    'completed_at', v_end_time,
    'duration_ms', EXTRACT(MILLISECOND FROM (v_end_time - v_start_time))
  );
  
EXCEPTION
  WHEN OTHERS THEN
    RETURN json_build_object(
      'success', false,
      'error', SQLERRM,
      'error_detail', SQLSTATE
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.force_clean_user(target_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_email TEXT;
  v_profile_deleted BOOLEAN := false;
  v_auth_deleted BOOLEAN := false;
BEGIN
  SELECT email INTO v_email FROM profiles WHERE id = target_user_id;

  IF v_email IS NULL THEN
    SELECT email INTO v_email FROM auth.users WHERE id = target_user_id;
    IF v_email IS NULL THEN
      RETURN json_build_object(
        'success', false,
        'error', 'User not found in profiles or auth.users'
      );
    END IF;
  END IF;

  IF v_email IS NOT NULL AND NOT v_email LIKE 'deleted-%' THEN
    INSERT INTO deleted_accounts (original_user_id, signed_up_at, deleted_at)
    VALUES (target_user_id, (SELECT created_at FROM auth.users WHERE id = target_user_id), NOW())
    ON CONFLICT (original_user_id) DO NOTHING;
  END IF;

  UPDATE transactions
  SET created_by = NULL
  WHERE created_by = target_user_id;

  UPDATE transactions
  SET paid_by = NULL
  WHERE paid_by = target_user_id;

  -- payment_methods owner_id NULL 처리 (paid_by 직후)
  UPDATE payment_methods
  SET owner_id = NULL
  WHERE owner_id = target_user_id;

  UPDATE budgets
  SET created_by = NULL
  WHERE created_by = target_user_id;

  UPDATE ledgers
  SET created_by = NULL
  WHERE created_by = target_user_id;

  DELETE FROM ledger_members
  WHERE user_id = target_user_id;

  DELETE FROM profiles
  WHERE id = target_user_id;
  v_profile_deleted := FOUND;

  BEGIN
    DELETE FROM auth.users
    WHERE id = target_user_id;
    v_auth_deleted := FOUND;

    IF v_auth_deleted THEN
      UPDATE deleted_accounts
      SET auth_deleted_at = NOW()
      WHERE original_user_id = target_user_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_auth_deleted := false;
  END;

  RETURN json_build_object(
    'success', true,
    'email', v_email,
    'profile_deleted', v_profile_deleted,
    'auth_deleted', v_auth_deleted,
    'message', 'User cleaned successfully'
  );

EXCEPTION WHEN OTHERS THEN
  RETURN json_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$function$;

alter table public.deleted_accounts drop column email_hash;

-- 5) 예전 실패 기록에 남은 이메일 제거
update public.deletion_job_logs
set errors = (select jsonb_agg(e - 'email') from jsonb_array_elements(errors) e)
where jsonb_typeof(errors) = 'array' and errors::text like '%"email"%';

notify pgrst, 'reload schema';

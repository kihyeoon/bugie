-- 탈퇴한 사람이 혼자 쓰던 가계부를 30일 뒤 함께 지우고, 유예 기간에 복구하면 가계부를 돌려준다.
--
-- 지금까지 배치는 profiles만 지워 ledgers.created_by가 NULL이 될 뿐, 가계부 이름("닉네임의 가계부")과
-- 거래 제목·메모가 남았다. 앱 안내("모든 데이터가 영구 삭제됩니다")와 Google Play 계정 삭제 요건에 어긋난다.
-- 또 탈퇴할 때 ledger_members를 바로 지우는데 복구는 profiles만 되돌려, 복구해도 가계부가 보이지 않았다.
--
-- 이미 탈퇴한 사람이 남긴 가계부(created_by NULL)는 여기서 지우지 않는다. 개수를 확인하고 따로 정리한다.

-- 1) 혼자 쓰던 가계부 삭제: 내가 만들었고 다른 멤버가 없는 것, 또는 내가 이미 지운 것
create function public.delete_solo_ledgers(p_user_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_ledger_ids uuid[];
begin
  select array_agg(l.id) into v_ledger_ids
  from ledgers l
  where l.created_by = p_user_id
    and (
      l.deleted_at is not null
      or not exists (
        select 1 from ledger_members m
        where m.ledger_id = l.id
          and m.user_id <> p_user_id
          and m.deleted_at is null
      )
    );

  -- transactions.category_id가 RESTRICT라 거래를 먼저 지운다. 나머지는 가계부를 따라 CASCADE로 지워진다.
  delete from transactions where ledger_id = any(v_ledger_ids);
  delete from ledgers where id = any(v_ledger_ids);
end;
$$;

revoke execute on function public.delete_solo_ledgers(uuid) from anon, authenticated, public;
grant execute on function public.delete_solo_ledgers(uuid) to service_role;

-- 2) 삭제 배치: 프로필을 지우기 전에 혼자 쓰던 가계부를 지운다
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
    SELECT id, email, deleted_at
    FROM profiles
    WHERE deleted_at IS NOT NULL
      AND deleted_at <= NOW() - INTERVAL '30 days'
      AND email NOT LIKE 'deleted-%'  -- 이미 처리된 것 제외
    ORDER BY deleted_at ASC
    LIMIT 50
  LOOP
    BEGIN
      -- 1. 이메일 해시 저장 (재가입 체크용)
      INSERT INTO deleted_accounts (
        original_user_id,
        email_hash,
        deleted_at
      ) VALUES (
        v_result.id,
        encode(sha256(v_result.email::bytea), 'hex'),
        v_result.deleted_at
      ) ON CONFLICT (original_user_id) 
      DO UPDATE SET 
        email_hash = EXCLUDED.email_hash;
      
      -- 2. 혼자 쓰던 가계부 삭제 (created_by가 비워지기 전에 찾아야 한다)
      PERFORM public.delete_solo_ledgers(v_result.id);

      -- 3. profiles 삭제
      -- CASCADE: ledger_members 자동 삭제
      -- SET NULL: 남의 가계부에 적은 transactions, budgets의 created_by 자동 NULL 처리
      DELETE FROM profiles WHERE id = v_result.id;
      
      -- 4. auth.users 삭제 대상 목록에 추가
      v_profiles_to_delete := v_profiles_to_delete || jsonb_build_object(
        'user_id', v_result.id,
        'original_email', v_result.email,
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

-- 3) 복구: 내가 만든 가계부의 소유자로 되돌린다
CREATE OR REPLACE FUNCTION public.restore_deleted_account(target_user_id uuid)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted_at TIMESTAMP;
  v_days_since_deletion INTEGER;
BEGIN
  -- 소유권 검사: 본인 계정만 복구할 수 있다.
  -- auth.uid() IS NULL(비로그인) 또는 대상이 본인이 아니면 차단.
  IF auth.uid() IS NULL OR target_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION '본인 계정만 복구할 수 있습니다.';
  END IF;

  -- 프로필의 삭제 상태 확인
  SELECT deleted_at INTO v_deleted_at
  FROM profiles
  WHERE id = target_user_id;

  -- 계정이 삭제되지 않았거나 존재하지 않는 경우
  IF v_deleted_at IS NULL THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Account is not deleted or does not exist'
    );
  END IF;

  -- 삭제 후 경과 일수 계산
  v_days_since_deletion := EXTRACT(DAY FROM NOW() - v_deleted_at)::INTEGER;

  -- 유예 기간(30일) 초과 확인
  IF v_days_since_deletion > 30 THEN
    RETURN json_build_object(
      'success', false,
      'message', 'Recovery period expired',
      'days_since_deletion', v_days_since_deletion
    );
  END IF;

  -- 계정 복구 처리
  UPDATE profiles
  SET
    deleted_at = NULL,
    updated_at = NOW()
  WHERE id = target_user_id;

  -- 탈퇴할 때 지운 멤버십을 되살린다. 내가 만들었고 지금 소유자가 없는 가계부만.
  -- 남의 가계부는 다시 초대받아야 한다.
  INSERT INTO ledger_members (ledger_id, user_id, role)
  SELECT l.id, target_user_id, 'owner'
  FROM ledgers l
  WHERE l.created_by = target_user_id
    AND l.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM ledger_members m
      WHERE m.ledger_id = l.id AND m.role = 'owner' AND m.deleted_at IS NULL
    )
  ON CONFLICT (ledger_id, user_id) DO UPDATE SET role = 'owner', deleted_at = NULL;

  -- 복구 성공 결과 반환
  RETURN json_build_object(
    'success', true,
    'message', 'Account successfully restored',
    'days_since_deletion', v_days_since_deletion
  );
END;
$function$;

notify pgrst, 'reload schema';

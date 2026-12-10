-- 의견 보내기. 클라이언트는 정해진 열에 insert만 한다. 읽기·상태 변경은 운영자(Studio, service_role).
-- 설계: docs/features/feedback/design.md

create table public.feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid()
                  references public.profiles(id) on delete cascade,  -- 탈퇴하면 의견도 지운다
  message       text not null
                  check (char_length(message) <= 1000 and message ~ '\S'),  -- 저장되는 그대로 잰다
  contact_email text
                  check (contact_email is null
                         or (char_length(contact_email) <= 254
                             and contact_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')),
  platform      text not null check (platform in ('ios', 'android', 'web')),
  -- 버전 모양만 받는다. Slack 알림에 그대로 들어가서 '<!channel>' 같은 멘션·링크를 막는다
  app_version   text not null check (app_version ~ '^[0-9A-Za-z.+-]{1,20}$'),
  os_version    text check (os_version ~ '^[0-9A-Za-z.+-]{1,20}$'),
  source        text not null default 'menu'
                  check (source in ('menu', 'nudge')),   -- 더보기 메뉴 / 홈 말풍선
  status        text not null default 'new'
                  check (status in ('new', 'replied', 'planned', 'done', 'declined')),
  admin_note    text,
  created_at    timestamptz not null default now()
);

comment on table public.feedback is
  '앱 안 의견 보내기. 클라이언트는 정해진 열에 insert만. status·admin_note는 운영자가 Studio에서 수정한다.';

create index idx_feedback_user_created on public.feedback (user_id, created_at desc);

-- 1) Data API GRANT — 클라이언트가 채울 수 있는 열만 연다.
--    id·user_id·status·admin_note·created_at은 기본값으로만 들어간다(created_at 위조로 보내기 제한을 피하지 못하게).
--    기본 권한(default privileges)으로 테이블 전체 권한이 붙어 있으면 열 단위 GRANT가 의미 없으므로 먼저 거둔다.
revoke all on public.feedback from anon, authenticated;
grant insert (message, contact_email, platform, app_version, os_version, source)
  on public.feedback to authenticated;
grant select, insert, update, delete on public.feedback to service_role;

-- 2) RLS
alter table public.feedback enable row level security;

-- 3) 정책: 본인 이름으로만. select·update·delete 정책은 두지 않는다 → authenticated는 아무 행도 못 읽는다.
create policy "feedback_insert_policy" on public.feedback
  for insert to authenticated
  with check (user_id = auth.uid());

-- 보내기 제한: 한 사람당 24시간에 10건. 잠금 없이 세므로 정확한 상한은 아니다(도배 방지가 목적).
create function public.feedback_enforce_rate_limit()
returns trigger
language plpgsql
security definer          -- authenticated는 feedback을 읽을 수 없어 DEFINER로 센다
set search_path = public
as $$
begin
  -- new.user_id는 클라이언트가 넣을 수 없어(열 단위 GRANT) 항상 auth.uid()다
  if (
    select count(*) from public.feedback
    where user_id = new.user_id
      and created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'feedback_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.feedback_enforce_rate_limit() from anon, authenticated, public;

create trigger feedback_rate_limit
  before insert on public.feedback
  for each row execute function public.feedback_enforce_rate_limit();

-- 새 의견 Slack 알림. 내용·이메일은 싣지 않는다(Slack은 외부 서비스).
-- Webhook URL은 Vault 시크릿 'feedback_slack_webhook_url'에 운영 데이터로 넣는다(저장소에 두지 않는다).
create extension if not exists pg_net with schema extensions;

create function public.feedback_notify_slack()
returns trigger
language plpgsql
security definer          -- vault는 DEFINER로만 읽는다
set search_path = public
as $$
declare
  v_url text;
begin
  -- 알림은 어떤 경우에도 의견 저장을 막지 않는다.
  -- after insert 트리거에서 예외가 나면 insert까지 취소되므로 통째로 감싼다.
  begin
    select decrypted_secret into v_url
    from vault.decrypted_secrets
    where name = 'feedback_slack_webhook_url';

    -- 로컬·시크릿 미등록 환경에서는 조용히 건너뛴다
    if v_url is not null then
      -- 대기열에 넣고 바로 돌아온다. 전송 실패는 net._http_response에 남는다.
      perform net.http_post(
        url     := v_url,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        body    := jsonb_build_object(
          'text',
          format('📮 새 의견 1건 · %s %s · %s · 답장 이메일 %s',
                 new.platform, new.app_version, new.source,
                 case when new.contact_email is null then '없음' else '있음' end)
        )
      );
    end if;
  exception when others then
    raise warning 'feedback_notify_slack 실패: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke execute on function public.feedback_notify_slack() from anon, authenticated, public;

create trigger feedback_notify_slack
  after insert on public.feedback
  for each row execute function public.feedback_notify_slack();

notify pgrst, 'reload schema';

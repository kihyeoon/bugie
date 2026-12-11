# 의견 보내기 · 리뷰 요청 설계

사용자가 앱 안에서 불편한 점이나 바라는 기능을 보내고, 개발자는 Slack 알림을 받아 직접 읽는다(답장은 보류, §3). 앱을 꾸준히 쓰는 사용자에게는 App Store 평가 창을 한 번 띄운다.

> 개정 이력
> - 2026-12-10 초안. 업계 사례 조사 후 사용자 결정: **B안**(앱 안 의견 화면 + Supabase 저장).
>   - 새 의견 알림은 **Slack**, 답장 이메일은 **계정 이메일을 미리 채운다**, 의견 종류 없이 **자유 입력만**, **리뷰 요청도 이번에 같이** 넣는다.
>   - 그 밖의 값은 초안에서 정했다: 리뷰 요청 조건(거래 등록일 7일, 120일 간격), 24시간 10건 제한, 1,000자, 탈퇴 시 삭제, 클라이언트 insert 전용, 새 문구는 해요체.
>   - Linear 이슈는 아직 없다.
> - 2026-12-10 처리방침(Notion)을 읽고 §10에 반영했다. 사용자 결정: 의견 보내기를 알리는 넛지는 **탭 바 위 말풍선**(토스 홈과 같은 자리)으로 한다 → §8 추가. 들어온 경로를 남기려고 `feedback.source`를 더했다.
> - 2026-12-10 토스의 다른 두 방식을 검토했다. 화면을 가리는 안내창("알아보기/나중에")은 하던 일을 막고 다시 묻는 구조라 쓰지 않는다. 홈 상단 카드는 캘린더를 밀어 내려 보류한다. 사용자 결정: **말풍선 유지, 더보기 탭 점은 빨간색.**
> - 2026-12-10 시니어 리뷰 1차(FAIL, 차단 2건) 반영.
>   - **차단 1**: API를 직접 불러 `created_at`을 과거로 넣으면 보내기 제한이 풀렸고, `btrim` 길이 검사는 뒤에 붙인 공백을 막지 못했다 → **열 단위 GRANT**로 클라이언트가 채울 수 있는 열만 열고, 길이 검사를 저장되는 그대로 한다(§5.2).
>   - **차단 2**: 운영 애플 계정의 92%가 가리기 이메일(`@privaterelay.appleid.com`)이라, 미리 채우면 답장이 닿을지 모르는 주소로 "답장 드릴게요"를 약속하게 된다 → **가리기 이메일은 미리 채우지 않는다**(§4.2). 그 밖의 계정 이메일은 그대로 미리 채운다.
>   - 단순하게 만든 것: `ledger_id`를 뺐다(가계부는 `user_id`로 찾는다). 메뉴 행 NEW 표시를 뺐다(`ListItem`의 `rightText`는 회색 글자라 표시처럼 보이지 않는다. 뒤에 빨간 점으로 다시 넣었다 → §8.1). 리뷰 요청의 "버전당 한 번"을 뺐다(120일 간격과 겹친다). 말풍선과 새 버전 안내·리뷰 요청의 겹침 규칙을 뺐다(겹칠 일이 거의 없고, 말풍선은 뒤를 막지 않는다).
>   - 그 밖: 트리거 함수 EXECUTE를 `authenticated`에서도 회수, 넛지 상태를 계정별 키로, iPad에서는 말풍선 꼬리를 그리지 않음, 말풍선은 홈 정상 화면에서만.
> - 2026-12-10 시니어 리뷰 2차 **PASS**. 권장 사항 반영: 넛지 Provider 위치, 저장값 읽기 전 그리지 않기, 보내기 제한은 정확한 상한이 아님, 가리기 이메일 답장 전 확인, iPad 검증, dev client 빌드가 막힐 때의 진행 방법.
> - 2026-12-10 구현 뒤 시뮬레이터 확인. 사용자 결정: 말풍선을 **유리 느낌 + 옅은 파랑(불투명도 0.92) + 그림자, 끝이 둥근 꼬리, 탭 바에 살짝 걸치게**(§8.2). 화면 문구의 AI 말투·번역투를 다듬고 말풍선을 한 줄로 줄였다(§4.6, §8.5). 답장 이메일 입력란을 빼고 받을 준비만 남겼다(§3, §4.2). 탭 점을 따라 더보기에 들어온 사람이 어디를 누를지 보이도록 **의견 보내기 행에도 빨간 점**을 더했다(§8.1).

## 1. 문제

- 지금 앱에는 사용자가 의견을 보낼 경로가 하나도 없다. 더보기에는 가계부 관리·프로필 설정·초대 코드 입력·약관만 있다.
- App Store 리뷰 말고는 사용자가 무엇을 불편해하는지 알 길이 없고, 리뷰 요청도 하지 않는다.
- 사용자 규모가 작다(2026-09-08 기준 가입 39명, 한 달 활성 13명). 들어오는 의견 한 건 한 건이 귀하다.

## 2. 목표 / 비목표

- **목표**
  - 더보기 → "의견 보내기"에서 자유롭게 적어 보낸다. 앱 버전·iOS 버전이 자동으로 붙는다.
  - 새 의견이 오면 개발자 Slack으로 바로 알림이 간다. 알림에는 의견 내용과 이메일을 싣지 않는다.
  - 답장은 지금 하지 않는다. 답장 이메일은 받을 준비(저장 칸·검사 규칙)만 해 두고 화면에는 입력란을 두지 않는다(§4.2).
  - 업데이트 뒤 처음 홈에 들어오면 탭 바 위 말풍선으로 의견 보내기가 생긴 것을 한 번 알린다.
  - 거래를 등록한 날이 7일 이상인 사용자에게, 거래를 저장한 직후 App Store 평가 창을 띄운다.
- **비목표**: §12에 모았다. 요약하면 앱 안에서 답장 보기, 스크린샷 첨부, 의견 종류, 공개 투표 보드, 카카오톡 채널, web, 평가 전 만족도 질문이다.

## 3. 결정 사항

| 항목 | 결정 |
| --- | --- |
| 진입 | 더보기에 **"의견 보내기" 카드를 따로** 둔다. 가계부 메뉴 카드와 약관 카드 사이 |
| 화면 | 새 스택 화면 `app/feedback.tsx`. 상단은 공유 `ScreenHeader` |
| 입력 | **자유 입력 하나**(1~1,000자) |
| 답장 이메일 | **지금은 받지 않는다**(사용자 결정, 2026-12-10: "답장 드릴게요"가 부담스럽다). `contact_email` 칸과 `FeedbackRules`의 이메일 규칙은 그대로 둬서, 다시 받을 때 입력란만 되살리면 된다(§4.2의 보류 항목). 처음 결정은 "계정 이메일 미리 채움"이었다 |
| 자동으로 붙는 정보 | 앱 버전, OS·OS 버전. 화면에 "같이 보내요"로 알린다 |
| 저장 | Supabase `public.feedback` 테이블. 클라이언트는 **정해진 열에 insert만** 한다(읽기·수정 불가) |
| 보내기 제한 | 한 사람당 **24시간에 10건** |
| 새 의견 알림 | DB 트리거 → `pg_net` → **Slack Incoming Webhook**. Edge Function 없이. 내용·이메일은 싣지 않는다 |
| 답장 | 보류. 이메일 입력란을 되살리면 개발자가 본인 메일에서 직접 보낸다. 앱에는 답장 기능이 없다 |
| 처리 상태 | 운영자가 Studio에서 `status`를 바꾼다(`new` → `replied`/`planned`/`done`/`declined`) |
| 탈퇴 | 의견도 함께 지운다(`on delete cascade`). 30일 유예 뒤 완전 삭제 배치가 프로필을 지울 때 같이 사라진다 |
| 리뷰 요청 | `expo-store-review`. 거래 저장 성공 직후, 조건(§7)을 모두 채울 때만. **만족도를 먼저 묻지 않는다** |
| 알리기 | 홈 탭 바 위 **말풍선 한 번** + 더보기 탭 **빨간 점**(§8) |
| 들어온 경로 | `feedback.source`에 `menu`·`nudge`를 남긴다. 분석 도구가 없어 이것으로 효과를 본다 |

## 4. 의견 보내기 화면

### 4.1 진입

- 더보기(`app/(tabs)/more.tsx`)에 카드를 하나 더 둔다. 순서는 가계부 메뉴 카드 → **의견 보내기 카드** → 약관 카드 → 로그아웃이다.
  - 가계부 메뉴 카드에 섞지 않는다. 가계부 설정과 성격이 다르고, 따로 있어야 눈에 띈다.
- 행: 아이콘 `envelope.fill`, 제목 "의견 보내기", 부제 "불편한 점이나 바라는 점을 알려 주세요"(`ListItem`의 `subtitle`. `MenuItem` 타입에 `subtitle`을 더한다). 누르면 `router.push('/feedback?source=menu')`.
  - `IconSymbol.tsx` 매핑에 `'envelope.fill': 'mail'`을 추가한다(Android 대체 아이콘).
- 말풍선(§8)에서 들어오면 `source=nudge`. 의견 화면은 이 값을 그대로 저장에 넘긴다. 없거나 모르는 값이면 `menu`.

### 4.2 화면 구성 (위에서 아래로)

1. `ScreenHeader` — 제목 "의견 보내기", 뒤로가기.
2. 안내 문구(본문, 보조 색) — "불편했던 점이나 있었으면 하는 기능을 알려 주세요.⏎서비스 개선에 소중히 참고할게요." (⏎ = 줄바꿈)
3. **의견 입력란** — 여러 줄, 최소 높이 160pt, 화면에 들어오면 바로 포커스.
   - 자리 표시 문구는 두지 않는다. 예시가 있으면 그런 식으로 써야 할 것처럼 느껴진다(사용자 결정, 2026-12-10).
   - 오른쪽 아래 글자 수 `0/1000`. 1,000자가 되면 더 입력되지 않는다(`maxLength`).
4. 자동 첨부 안내(캡션, 보조 색) — "앱 버전 1.7.0, iOS 18.2도 같이 보내요."
5. **보내기** 버튼 — 공유 `Button`(`loading` 사용), 화면 아래쪽. 키보드가 올라오면 `KeyboardAvoidingView`로 함께 올라간다(`accept-invite.tsx`와 같은 방식).

색은 `constants/Colors.ts`의 시맨틱 컬러만 쓴다. 다크 모드도 함께 확인한다.

**보류: 답장 받을 이메일 입력란.** 다시 받기로 하면 아래대로 3번과 4번 사이에 되살린다. 지금 코드는 `NO_CONTACT_EMAIL`(null)을 보낸다.

- **답장 받을 이메일 (선택)** — 한 줄 입력란, `keyboardType="email-address"`, `autoCapitalize="none"`, `autoCorrect={false}`.
   - 처음 값은 `FeedbackRules.prefillContactEmail(user.email)`.
     - 계정 이메일이 있으면 그 값. 없으면 비워 둔다.
     - **`@privaterelay.appleid.com`으로 끝나면 비워 둔다.** 애플 로그인에서 "이메일 가리기"를 고른 사용자다. 운영 애플 계정의 92%가 여기에 해당한다(`20260830000012_ledger_invites.sql`). 본인도 모르는 주소가 채워지고, 그 주소로 답장이 닿는지도 확인되지 않았다(§10). 사용자가 직접 적으면 그대로 받는다.
   - 입력란 아래 도움말: "비워 두면 답장을 드릴 수 없어요."
   - 형식이 틀리면 도움말 자리에 오류 문구(오류 색): "이메일 주소를 다시 확인해 주세요"
- 되살리면 §4.3의 이메일 형식 오류 상태, §4.4의 "남겨 주신 이메일로 답장 드릴게요." 문구, §10의 처리방침 항목도 함께 되살린다.

### 4.3 보내기 버튼 상태

| 상태 | 버튼 |
| --- | --- |
| 의견이 공백뿐이거나 비었음 | 비활성 |
| 보내는 중 | 로딩 표시, 다시 누를 수 없음. 입력란도 잠근다 |
| 그 밖 | 활성 |

- (보류된 이메일 입력란을 되살리면) 이메일에 값이 있는데 형식이 틀리면 비활성 + 입력란 아래 오류 문구. 오류는 **입력란에서 포커스가 빠질 때** 처음 보인다.

### 4.4 보낸 뒤

| 결과 | 동작 |
| --- | --- |
| 성공 | Alert 제목 "의견을 보냈어요". 본문 "보내 주셔서 감사합니다. 꼼꼼히 읽어 볼게요." [확인] → **이전 화면으로** 돌아간다(더보기 또는 홈) |
| 네트워크 등 실패 | Alert "보내지 못했어요" / "인터넷 연결을 확인한 뒤 다시 보내 주세요." 입력 내용은 그대로 둔다 |
| 보내기 제한(§5.3) | Alert "지금은 더 보낼 수 없어요" / "하루에 10건까지 보낼 수 있어요. 조금 뒤에 다시 보내 주세요." 입력 내용은 그대로 둔다 |

- 작성 중인 내용은 따로 저장하지 않는다. 앱을 끄면 사라진다.
- 보내기에 성공하면 알리기 상태(§8.6)의 `feedbackSent`를 true로 바꾼다. 말풍선과 더보기 탭 점이 모두 사라진다.

### 4.5 작성 중에 나가기

- 의견 입력란에 공백이 아닌 글자가 있으면, 나가기 전에 확인한다.
  - Alert "그만 쓰고 나갈까요?" / "나가면 적은 내용이 사라져요." [계속 쓰기] [나가기(빨간색)]
- 헤더 뒤로가기와 **화면 가장자리 스와이프** 둘 다 막아야 한다. `expo-router/react-navigation`의 `usePreventRemove`를 쓴다(`@react-navigation/*` 직접 import 금지).
  - `usePreventRemove(hasDraft && !submitted, ({ data }) => { Alert…; 나가기 → navigation.dispatch(data.action) })`
  - expo-router의 Stack은 native-stack이고, `preventNativeDismiss`로 가장자리 스와이프도 막힌다. `feedback`은 루트 Stack의 직계 화면이다.
- **보내기 성공 뒤 나갈 때는 막기가 먼저 풀려 있어야 한다.** 성공하면 `submitted`를 true로 바꾸고, Alert의 [확인]에서 `router.back()`을 부른다. [확인]을 누를 때는 이미 다시 렌더된 뒤라 막기가 풀려 있다.

### 4.6 화면 문구 모음

| 위치 | 문구 |
| --- | --- |
| 더보기 행 · 헤더 | 의견 보내기 |
| 더보기 행 부제 | 불편한 점이나 바라는 점을 알려 주세요 |
| 안내 | 불편했던 점이나 있었으면 하는 기능을 알려 주세요.⏎서비스 개선에 소중히 참고할게요. |
| 자동 첨부 안내 | 앱 버전 {버전}, iOS {버전}도 같이 보내요. |
| 버튼 | 보내기 |
| 성공 | 의견을 보냈어요 / 보내 주셔서 감사합니다. 꼼꼼히 읽어 볼게요. |
| 실패 | 보내지 못했어요 / 인터넷 연결을 확인한 뒤 다시 보내 주세요. |
| 제한 | 지금은 더 보낼 수 없어요 / 하루에 10건까지 보낼 수 있어요. 조금 뒤에 다시 보내 주세요. |
| 나가기 확인 | 그만 쓰고 나갈까요? / 나가면 적은 내용이 사라져요. / 계속 쓰기 / 나가기 |

## 5. 데이터

### 5.1 입력값 규칙 — `FeedbackRules` (`@repo/core` `domain/feedback/rules.ts`)

순수 함수로 두고 vitest로 테스트한다(native에는 테스트 러너가 없다).

- `MESSAGE_MAX_LENGTH = 1000`
- `normalize(input)`
  - `message`: 앞뒤 공백·줄바꿈을 자른다(`trim()`). 가운데 줄바꿈은 그대로 둔다.
  - `contactEmail`: 앞뒤 공백을 자르고, 비면 `null`.
- `validate(input)` — 어기면 `BusinessRuleViolationError`.
  - `message`: 정리 뒤 1자 이상, 1,000자 이하.
  - `contactEmail`: `null`이거나, 254자 이하이면서 `^[^\s@]+@[^\s@]+\.[^\s@]+$`에 맞을 것.
    - 엄밀한 RFC 검사는 하지 않는다. 오타("gmail" 뒤 `.com` 빠짐) 정도만 잡는 게 목적이다.
- `isValidEmail(value)`, `isSendable(input)` — 화면의 버튼 상태(§4.3)도 이것을 쓴다. 규칙을 두 곳에 두지 않는다.
- `prefillContactEmail(accountEmail)` — §4.2. `null`·빈 값·`@privaterelay.appleid.com`(대소문자 무시)이면 `null`.

### 5.2 마이그레이션 — `feedback` 테이블

파일: `supabase/migrations/20261210000001_feedback.sql` (구현일 기준으로 14자리 타임스탬프를 다시 맞춘다)

```sql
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
  app_version   text not null check (char_length(app_version) <= 20),
  os_version    text check (char_length(os_version) <= 20),
  source        text not null default 'menu'
                  check (source in ('menu', 'nudge')),   -- 더보기 메뉴 / 말풍선(§8)
  status        text not null default 'new'
                  check (status in ('new', 'replied', 'planned', 'done', 'declined')),
  admin_note    text,
  created_at    timestamptz not null default now()
);

comment on table public.feedback is
  '앱 안 의견 보내기. 클라이언트는 정해진 열에 insert만. status·admin_note는 운영자가 Studio에서 수정한다.';

create index idx_feedback_user_created on public.feedback (user_id, created_at desc);

-- 1) Data API GRANT — 클라이언트가 채울 수 있는 열만 연다.
--    id·user_id·status·admin_note·created_at은 기본값으로만 들어간다(위조 불가).
grant insert (message, contact_email, platform, app_version, os_version, source)
  on public.feedback to authenticated;
grant select, insert, update, delete on public.feedback to service_role;

-- 2) RLS
alter table public.feedback enable row level security;

-- 3) 정책: 본인 이름으로만
create policy "feedback_insert_policy" on public.feedback
  for insert to authenticated
  with check (user_id = auth.uid());
-- select·update·delete 정책은 두지 않는다 → authenticated는 아무 행도 못 읽는다.
```

- **열 단위 GRANT.** 프로젝트 템플릿은 테이블 전체에 네 가지를 다 주지만, 의견은 본인도 다시 읽을 일이 없고 몇몇 열은 클라이언트가 건드리면 안 된다.
  - `created_at`을 열어 두면 과거 시각을 넣어 보내기 제한(§5.3)을 피할 수 있다. `status`·`admin_note`를 열어 두면 "처리 완료"로 넣을 수 있다. 목록에 없는 열을 보내면 42501이 난다.
  - 같은 판단의 선례: `ledger_invites`의 GRANT를 좁힌 `20260830000013`.
- **클라이언트는 `.insert(row)`만 하고 `.select()`를 붙이지 않는다.** 붙이면 select 권한이 없어 42501이 난다. postgrest-js 1.19.4는 `.select()`가 없으면 `return=` 헤더를 보내지 않는다. **객체 하나로 넣는다**(배열로 넣으면 `columns` 파라미터가 붙는다).
- `user_id`는 `default auth.uid()`라 클라이언트가 보내지 않는다(보낼 권한도 없다). 정책이 한 번 더 확인한다.
- **길이는 저장되는 그대로 잰다.** `char_length(btrim(message))`는 뒤에 공백 수 MB를 붙여도 통과한다. `message ~ '\S'`는 공백·줄바꿈만 있는 의견을 막는다(§5.1 `trim()`과 같은 뜻).
- **가계부 id는 저장하지 않는다.** 부부가 보낸 의견을 묶어 볼 때는 `user_id` → `ledger_members`로 찾는다(§9). 저장하면 정책 서브쿼리·FK·처리방침 항목이 늘고, 가계부에서 내보내진 직후 보내면 막히는 경우가 생긴다.

### 5.3 보내기 제한 트리거

한 사람당 24시간에 10건. anon key는 앱 번들에 공개돼 있고 누구나 가입할 수 있으니, 의견이 무한히 쌓이거나 Slack이 도배되는 일은 막는다.

```sql
create function public.feedback_enforce_rate_limit()
returns trigger
language plpgsql
security definer          -- authenticated는 feedback을 읽을 수 없어 DEFINER로 센다
set search_path = public
as $$
begin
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
```

- `new.user_id`는 클라이언트가 넣을 수 없어(§5.2 열 단위 GRANT) 항상 `auth.uid()`다. 남의 id로 그 사람의 건수를 떠볼 수 없다.
- 트리거 함수(`returns trigger`)는 PostgREST RPC로 부를 수 없지만, 내부용 함수 선례(`20260830000004`)대로 `anon, authenticated, public` 모두에서 EXECUTE를 회수한다.
- 앱은 `error.code === 'P0001' && error.message === 'feedback_rate_limited'`를 보고 `FeedbackRateLimitError`로 바꾼다(§6).
- 잠금 없이 세므로 **정확한 상한은 아니다.** 동시에 여러 건을 넣으면 10건을 조금 넘길 수 있다. 도배를 막는 것이 목적이라 이 규모에서는 그대로 둔다.

### 5.4 Slack 알림 트리거

```sql
-- 운영 DB에는 pg_net이 아직 설치돼 있지 않다(2026-12-10 확인, 0.14.0 사용 가능). Vault는 설치돼 있다.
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
```

- **알림에는 의견 내용과 이메일을 싣지 않는다.** Slack은 외부 서비스다. 싣지 않으면 처리방침에 Slack을 위탁처로 넣을 일이 없다. 내용은 Studio에서 본다.
- **알림 실패가 의견 저장을 막지 않는다.**
  - Slack 응답 실패: `net.http_post`는 요청을 대기열에 넣고 바로 돌아오고, 실제 전송은 트랜잭션이 끝난 뒤에 한다. 실패 기록은 `net._http_response`에 남는다.
  - 트리거 안의 예외(형식이 틀린 URL, Vault 조회 오류 등): `net.http_post`는 형식이 틀린 URL이면 그 자리에서 예외를 던진다(로컬에서 `not-a-url`로 확인). `exception when others`로 받아 경고만 남긴다. 감싸지 않으면 사용자에게 "보내지 못했어요"가 뜬다.
- **Webhook URL은 마이그레이션에 넣지 않는다**(저장소에 비밀값이 남는다). 운영 DB에 한 번만 운영 데이터로 넣는다. `app_versions` 값처럼 스키마가 아니라 데이터라서 "대시보드로 DB를 고치지 않는다" 규칙과 부딪히지 않는다.
  ```sql
  select vault.create_secret('https://hooks.slack.com/services/…', 'feedback_slack_webhook_url');
  ```
- Slack 쪽 준비: 알림 받을 채널(예: `#bugie-feedback`)을 만들고 Incoming Webhook 앱을 추가해 URL을 받는다.

### 5.5 탈퇴

- `user_id`가 `profiles(id) on delete cascade`라, 30일 유예 뒤 완전 삭제 배치가 프로필을 지울 때 의견도 함께 지워진다.
  - 배치 함수가 프로필을 익명 처리만 하지 않고 실제로 `DELETE FROM profiles` 하는 것을 확인했다(`20260302000002`, `20260308000002`, `20260315000001`).
  - 배치가 멈추면 의견도 남는다. 2026년에 6개월 동안 멈춘 적이 있다(BGI-26 pg_cron 이관 대상).
- 유예 기간 중(soft delete 상태)에는 의견이 남아 있다. 답장이 이미 간 뒤라면 문제없다.

## 6. 앱 코드 구조

기존 계층(domain → application → infrastructure)을 그대로 따른다. `app-version`이 가장 가까운 예다.

| 위치 | 파일 | 내용 |
| --- | --- | --- |
| core domain | `domain/feedback/types.ts` | `FeedbackInput { message, contactEmail, platform, appVersion, osVersion, source }`, `FeedbackSource = 'menu' \| 'nudge'`, `FeedbackRepository { create(input): Promise<void> }`, `FeedbackRateLimitError` |
| core domain | `domain/feedback/rules.ts` (+ `rules.test.ts`) | §5.1 |
| core application | `application/feedback/FeedbackService.ts` | `send(input)`: normalize → validate → `repo.create` |
| core infrastructure | `infrastructure/supabase/feedback/SupabaseFeedbackRepository.ts` | `.from('feedback').insert({...})` 객체 하나, `.select()` 없음. 제한 오류를 `FeedbackRateLimitError`로 바꾼다 |
| core domain | `domain/review-request/rules.ts` (+ `rules.test.ts`) | §7.2 판정 |
| core domain | `domain/feedback-nudge/rules.ts` (+ `rules.test.ts`) | §8.6 판정 |
| core | `index.ts` | `createFeedbackService(supabase)`, 두 규칙 export |
| types | `packages/types/src/database-generated.ts` | 마이그레이션 뒤 다시 생성 |
| native | `services/core/createServices.ts`, `types.ts` | `feedbackService` 추가 |
| native | `app/feedback.tsx` | §4 화면 |
| native | `app/(tabs)/more.tsx` | 의견 보내기 카드(부제) |
| native | `components/ui/IconSymbol.tsx` | `envelope.fill` 매핑 |
| native | `utils/reviewRequest.ts` | §7 (화면 상태가 없어 hook이 아닌 함수) |
| native | `app/(tabs)/add.tsx` | 저장 성공 뒤 리뷰 요청 |
| native | `contexts/FeedbackNudgeContext.tsx` | 말풍선·점·보냄 상태 하나로 관리. 말풍선이 지금 떠 있는지(`bubbleVisible`)도 들고 있다 |
| native | `app/_layout.tsx` | `FeedbackNudgeProvider`를 `AuthProvider` 안쪽에 둔다(키에 `userId`를 쓰고, 탭과 `feedback` 화면이 함께 읽는다) |
| native | `components/feedback/FeedbackNudgeBubble.tsx` | §8.2 말풍선 |
| native | `hooks/useFeedbackNudgeBubble.ts` | 홈 포커스·1.5초 지연·한 번만 보이기. 띄울지만 정한다 |
| native | `app/(tabs)/index.tsx` | 말풍선 띄우기 판정(그리지는 않는다) |
| native | `app/(tabs)/_layout.tsx` | 더보기 탭 아이콘 점, 말풍선 그리기(탭 바보다 위 층) |
| native | `constants/Colors.ts` | 시맨틱 `badge`, `nudgeBubble` 추가(라이트·다크) |

- 자동 첨부 값
  - `platform`: `Platform.OS`
  - `appVersion`: `Constants.expoConfig?.version` (더보기 하단 버전 표시와 같은 값). 없으면 `'unknown'`.
  - `osVersion`: `String(Platform.Version)`
- 보내기는 `useState`로 보내는 중·보냄 상태만 둔다(`accept-invite.tsx`와 같은 방식). 캐시에 남길 결과가 없어 React Query를 쓰지 않는다.
- 보내기 버튼은 하단 안전 영역만큼 띄운다. 키보드가 올라오면 `KeyboardAvoidingView`의 `keyboardVerticalOffset`을 `-insets.bottom`으로 둬서 버튼이 키보드 바로 위 8pt에 붙는다.

## 7. 리뷰 요청

### 7.1 띄우는 때와 조건

**거래 저장이 성공한 직후**에만 확인한다. 아래를 모두 채우면 `StoreReview.requestReview()`를 부른다.

1. 이 기기에서 거래를 등록한 **서로 다른 날이 7일 이상**이다. 하루에 여러 건을 넣어도 하루로 센다.
2. 마지막 요청에서 **120일 이상** 지났다(처음이면 통과).
3. `StoreReview.isAvailableAsync()`가 true다.

- 부르는 곳: `app/(tabs)/add.tsx`에서 `createTransaction` 성공 → `router.replace('/(tabs)')` 다음. 홈 화면이 그려질 틈을 주려고 약 1초 뒤에 부른다. 탭 화면이라 `add`는 그대로 살아 있어 타이머가 돈다.
- 거래 수정·삭제, 다른 화면에서는 부르지 않는다. "새로 기록했다"는 완료의 순간 하나만 쓴다.
- Apple은 이 창을 앱 하나당 365일에 최대 3번만 보여 준다. 120일 간격이면 그 안에 들어온다. 불러도 창이 안 뜰 수 있고, 그 여부는 앱이 알 수 없다. 그래서 "불렀다"를 기준으로 기록한다.

### 7.2 기기에 저장하는 값

AsyncStorage 키 `@bugie/review_request_state` 하나에 JSON으로 둔다(기존 키처럼 `@bugie/` 접두사).

```ts
interface ReviewRequestState {
  activeDays: number;               // 거래를 등록한 서로 다른 날 수
  lastActiveDate: string | null;    // 'YYYY-MM-DD' — formatLocalDate로 만든다
  lastRequestedDate: string | null; // 'YYYY-MM-DD'
}
```

- 날짜는 반드시 `@repo/core`의 `formatLocalDate` / `parseLocalDate`를 쓴다(KST 월 경계 함정).
- 판정은 순수 함수로 `@repo/core` `domain/review-request/rules.ts`에 둔다.
  - `recordActiveDay(state, today)` — `lastActiveDate`가 오늘이 아니면 `activeDays + 1`
  - `shouldRequest(state, today)` — §7.1의 1~2
  - `markRequested(state, today)`
  - vitest로 날짜 경계(자정 전후, 120일 하루 전·당일)를 테스트한다.
- native는 `utils/reviewRequest.ts`의 `requestReviewIfEligible()`이 AsyncStorage 읽기·쓰기와 `expo-store-review` 호출만 맡는다.
  - `expo-store-review`는 불러오는 순간 네이티브 모듈을 찾는다. 모듈이 없는 옛 dev client에서 오류 화면이 뜨지 않도록 `requireOptionalNativeModule('ExpoStoreReview')`로 먼저 확인하고, 있을 때만 `import()`한다.
- 저장값은 기기 단위다. 앱을 지우거나 기기를 바꾸면 처음부터 센다. 업데이트한 기존 사용자도 0일부터 센다. 평가는 App Store 계정 단위라 앱 계정을 나누지 않는다.

### 7.3 하지 않는 것

- **"앱이 마음에 드세요?"를 먼저 묻지 않는다.** 만족한 사람만 평가 창으로 보내는 방식은 Apple 심사 지침 3장 머리말("걸러낸 피드백")과 5.6.3(리뷰 조작 금지)에 걸릴 수 있다. 불만은 늘 열려 있는 "의견 보내기"로 받는다.
- 버튼에 연결하지 않는다(창이 안 뜰 수 있다).
- 온보딩·첫 실행·오류 직후에는 부르지 않는다.
- 의견을 보낸 사람을 평가 요청에서 빼지 않는다. 의견 내용으로 대상을 고르는 것도 거르기에 해당할 수 있다.

### 7.4 설치

- `npx expo install expo-store-review` — 새 네이티브 모듈이라 **EAS 빌드가 필요하다**. 앱에 OTA 업데이트(`expo-updates`)가 없으니 의견 보내기도 어차피 새 빌드로 나간다. 한 빌드에 함께 담는다.
- config plugin은 필요 없다.
- 로컬 dev client를 다시 빌드해야 시뮬레이터에서 확인할 수 있다. 로컬 Xcode가 27이라 빌드가 되는지는 구현 때 확인한다(iOS 26.5 시뮬레이터 대상).
  - 막히면 리뷰 요청 창 확인만 EAS 개발 빌드로 미루고 나머지는 진행한다. 모듈이 없는 dev client에서도 앱이 죽지 않도록, `expo-store-review`는 훅 안에서 감싸 실패를 삼킨다.

## 8. 의견 보내기 알리기 — 말풍선

더보기는 자주 들어가는 곳이 아니다. 업데이트한 뒤 처음 홈에 들어오면 **탭 바 바로 위에 말풍선을 한 번** 띄워 의견 보내기가 생긴 것을 알린다. 토스 홈 탭 바 위 말풍선과 같은 자리·형태다. 다만 토스 예시처럼 서두르게 하는 문구("곧 사라져요")나 빨간 글씨는 쓰지 않는다.

의견 창구를 알리는 방식을 공개한 앱 사례는 거의 없었다. 아래 규칙은 Apple HIG(Offering help, Ratings and reviews), Material의 기능 안내 지침, 다크 패턴 분류(nagging, confirmshaming)에서 가져왔다.

### 8.1 구성

| 요소 | 모습 | 사라지는 때 |
| --- | --- | --- |
| **말풍선** (홈) | 탭 바 위 카드 + 아래쪽 꼬리가 더보기 탭을 가리킨다 | 한 번 보이면 끝(§8.4) |
| **더보기 탭 점** | 더보기 아이콘 오른쪽 위 지름 8pt **빨간 점**(토스 메뉴 아이콘의 새 소식 점과 같은 방식). 색은 `Colors.ts`에 새 시맨틱 `badge`를 더해 쓴다. 값은 `error`와 같은 빨강이지만, "새 소식"을 "오류"라는 이름으로 부르지 않으려고 따로 둔다 | 더보기 탭에 처음 들어갈 때 |
| **의견 보내기 행 점** (더보기) | "의견 보내기" 제목 바로 오른쪽 지름 8pt 빨간 점(`badge`, `ListItem`의 `showNewDot`). 탭 점을 따라 들어온 사람에게 누를 곳을 보여 준다 | 의견 화면을 처음 열 때(더보기 행·말풍선 어느 쪽이든). 더보기에 들어올 때 지우면 아무도 못 본다 |

- 더보기 메뉴 행의 부제 "불편한 점이나 바라는 점을 알려 주세요"(§4.1)는 알리기와 상관없이 늘 둔다.
- **의견을 한 번이라도 보내면** 말풍선과 두 점이 모두 사라지고 다시 나오지 않는다.

### 8.2 말풍선 모습

```
┌─────────────────────────────────────────────┐
│ ✉️  불편한 점이나 바라는 점이 있으신가요?       ⓧ │
└───────────────────────────────────────▽─────┘
   홈              ＋              더보기 ← 꼬리
```

- 가로는 화면 좌우 16pt 여백을 둔 전체 폭. 모서리 18.
- **유리 느낌 + 옅은 파랑**(토스 탭 바 위 말풍선 참고): 흐림(`expo-blur`, `systemMaterial` 라이트·다크) 위에 시맨틱 `nudgeBubble`(`tintLight` 계열, 불투명도 0.92)을 얹는다.
  - 0.6으로는 뒤가 40% 비쳐, 몸통(뒤가 요약 카드)과 꼬리(뒤가 무채색 탭 바)가 맞닿는 곳에서 색이 달라 보였다(다크에서 파랑 13 차이). 0.92면 1~3 차이로 눈에 안 띈다. 흐림은 가장자리에 남는 유리 느낌 정도만 맡는다.
  - 화면과 반대 톤(라이트 = 어두운 말풍선)도 해 봤지만 예쁘지 않아 버렸다.
- 그림자: `shadowRadius 16`, 아래로 6, 불투명도 0.14(다크 0.45). 꼬리는 잘라내기에 몸통 그림자가 함께 잘려 **같은 그림자를 따로** 준다(작게 주면 꼬리만 짙어 보였다). 자르는 상자는 그림자가 잘리지 않게 반경 + 6 + 2만큼 넓힌다.
- 문구는 한 줄(§8.5). 글자는 `text`, 본문 굵게. 왼쪽 아이콘 `envelope.fill` 20pt(`tint` 색). 작은 화면에서는 두 줄로 넘어갈 수 있다(자르지 않는다).
- 오른쪽 닫기 버튼 ⓧ. 그림은 작아도 터치 영역은 44pt.
- **꼬리는 끝이 둥근 짧은 삼각형**이고 **더보기 탭 아이콘 가운데**를 가리킨다. 16pt 사각형을 45도 돌려 카드 아랫선 밑 절반만 보이게 자르고, 끝 모서리를 4pt 둥글린다. 카드와 겹치지 않게 잘라야 반투명이 두 번 칠해져 진해지지 않는다. 폰에서는 탭이 홈·＋·더보기 셋이 같은 폭이라 가로 위치가 화면 폭의 5/6이다.
  - **iPad(`Platform.isPad`)에서는 꼬리를 그리지 않는다.** 넓은 화면에서는 탭 항목이 가운데로 모여(`BottomTabBar` 최대 폭 125pt) 5/6 위치가 맞지 않는다. 위치를 재서 맞추는 것보다 단순하다.
- **위치: 탭 바에 살짝 걸친다.** 카드 아랫선이 탭 바 윗선보다 4pt 아래(`bottom: 탭 바 높이 - 4`)라, 꼬리가 탭 바 안으로 내려가 더보기 아이콘 바로 위까지 온다.
  - 탭 바는 화면보다 위 층에 그려져서 홈 화면 안에 두면 탭 바에 걸칠 수 없다. 그래서 띄울지는 홈(`useFeedbackNudgeBubble`)이 정하고, 그리기는 탭 레이아웃(`(tabs)/_layout.tsx`)이 `<Tabs>` 뒤에 absolute로 한다. 둘은 `FeedbackNudgeContext`의 `bubbleVisible`로 이어진다. 홈에서 포커스가 빠지면(다른 탭·화면) 닫는다.
- 등장: 아래에서 8pt 올라오며 나타남(200ms). 사라질 때는 흐려지며 사라짐(150ms). "동작 줄이기" 설정이면 흐려지기만 한다.
- **뒤를 막지 않는다.** 어둡게 덮는 배경이 없고, 홈 스크롤·캘린더·거래 행은 그대로 누를 수 있다. 말풍선이 가리는 것은 맨 아래 한 줄과 탭 바 윗부분 조금이다.
- 색은 `constants/Colors.ts` 시맨틱 컬러만 쓴다.

### 8.3 띄우는 조건

모두 채울 때 **한 번** 띄운다.

1. 홈이 **정상 화면**으로 그려졌다. 가계부가 없거나 오류로 일찍 반환하는 화면(`app/(tabs)/index.tsx`)에는 두지 않는다.
2. **지금 가계부에 거래가 1건 이상** 있다(사용자 결정, 2026-12-10: 거래가 있는 사람 모두에게 처음 한 번).
   - 먼저 홈이 이미 불러온 이번 달 데이터(`useMonthlyData`의 `calendarData`)로 본다. 대부분 여기서 끝나 따로 조회하지 않는다.
   - 보이는 달이 비었을 때만(예: 월초) 가계부에 거래가 하나라도 있는지 한 번 조회한다(`hasAnyTransaction(ledgerId)` — id 1건만 보고 개수는 세지 않는다, 키 `['transactions', 'any', ledgerId]`). 거래를 바꾸면 낡음 표시만 되므로 홈에 돌아올 때 다시 받는다. 다른 달을 받는 동안에는 조회하지 않는다. 말풍선을 이미 봤거나 의견을 보냈으면 조회하지 않는다.
   - 새로 가입한 사용자는 첫 거래를 기록하고 홈에 돌아왔을 때 해당된다. 빈 가계부에는 뜨지 않는다.
   - 데이터가 바뀔 때마다 다시 판정한다. 그래서 거래를 기록하고 돌아오면 그때 뜬다.
3. 이 계정·기기에서 말풍선을 보인 적이 없다.
4. 의견을 보낸 적이 없다.

- 조건을 채운 뒤 **1.5초 뒤**에 띄운다. 스플래시·캘린더가 자리 잡는 동안 함께 움직이지 않게 한다. 그 사이 홈을 벗어나면 띄우지 않는다.
- 새 버전 안내 알림창이나 리뷰 요청과 겹쳐도 따로 막지 않는다. 말풍선은 뒤를 막지 않고 저절로 사라지지 않아서, 알림창을 닫으면 그대로 보인다. 리뷰 요청은 거래 등록일 7일을 채워야 해서 첫 홈 진입과 같은 실행에 만날 일이 거의 없다.

### 8.4 닫히는 때 — 한 번 보이면 끝

| 사용자 행동 | 결과 |
| --- | --- |
| 말풍선 본문을 누름 | `/feedback?source=nudge`로 이동, 말풍선 닫힘 |
| ⓧ를 누름 | 닫힘 |
| 다른 탭으로 이동, 거래 상세·검색 등으로 이동 | 닫힘 |
| 아무것도 안 하고 홈에 머묾 | 계속 떠 있다. 저절로 사라지지 않는다 |
| 앱을 껐다 다시 켬 | 다시 뜨지 않는다 |

- "봤음"은 **화면에 띄우기 직전에 먼저 저장한다**. 보는 도중 앱이 꺼져도 다시 조르지 않는다(`useRecommendedUpdateAlert`와 같은 방식).
- "나중에" 버튼은 두지 않는다. 다시 띄울 이유를 만들지 않는다.

### 8.5 문구

| 위치 | 문구 |
| --- | --- |
| 말풍선 문구 | 불편한 점이나 바라는 점이 있으신가요? (한 줄로 가볍게. 자세한 안내는 의견 화면에서 한다) |
| 닫기 버튼 접근성 이름 | 닫기 |
| 말풍선 접근성 이름 | 의견 보내기. 불편한 점이나 바라는 점이 있으신가요? |

### 8.6 기기에 저장하는 값

AsyncStorage 키 `@bugie/feedback_nudge:{userId}`에 JSON으로 둔다. **계정별 키**라 한 기기에서 계정을 바꿔도 다음 계정에 이어지지 않는다.

```ts
interface FeedbackNudgeState {
  bubbleShown: boolean;
  moreTabVisited: boolean;  // 더보기 탭 점
  feedbackScreenOpened: boolean;  // 의견 보내기 행 점. 이 항목이 없던 저장값은 false로 읽는다
  feedbackSent: boolean;    // 의견을 한 번이라도 보냄
}
```

- 판정은 순수 함수로 `@repo/core` `domain/feedback-nudge/rules.ts`에 두고 vitest로 테스트한다.
  - `isBubblePending(state)`, `shouldShowBubble(state, { hasTransactions })`
  - `shouldShowTabDot(state)`
  - `shouldShowMenuDot(state)`
- native는 `contexts/FeedbackNudgeContext.tsx` 하나가 상태를 들고 있다. 탭 레이아웃(점·말풍선 그리기), 홈(말풍선 띄우기 판정), 더보기(탭 점 지우기, 행 점 그리기), 의견 화면(행 점 지우기, 보냄)이 같은 상태를 본다. 로그인한 사용자가 바뀌면 그 사용자의 키를 다시 읽는다.
- **저장값을 다 읽기 전에는 점·말풍선을 그리지 않는다.** 읽는 동안 점이 깜빡였다 사라지는 일을 막는다.
- 앱은 `feedback` 테이블을 읽을 수 없어서 "보냄"도 기기에만 남는다. 앱을 지웠다 다시 깔면 말풍선이 한 번 더 보일 수 있다. 이 정도는 받아들인다.
- 같은 가계부를 쓰는 부부는 각자 기기에서 한 번씩 본다.

### 8.7 효과 보기

분석 도구가 없어서 노출 수·누른 수는 잴 수 없다. 대신 의견이 어디서 들어왔는지를 `feedback.source`에 남긴다(§5.2).

- 출시 뒤 2~4주 동안 `source = 'nudge'`인 의견이 1건 이상인지, 말풍선이 거슬린다는 의견이나 리뷰가 없는지만 본다.
- 사용자가 10여 명이라 비율은 의미가 없다. "몇 명 중 몇 명"으로 적는다.

## 9. 운영 — 받은 의견 처리

- **읽기**: Slack 알림이 오면 그날 읽는다. 놓친 것은 주 1회 아래 쿼리로 훑는다.
  ```sql
  select f.created_at, f.source, f.app_version, f.contact_email, f.message,
         (select array_agg(lm.ledger_id)
          from public.ledger_members lm
          where lm.user_id = f.user_id and lm.deleted_at is null) as ledger_ids
  from public.feedback f
  where f.status = 'new'
  order by f.created_at desc;
  ```
- **답장**(이메일 입력란을 되살린 뒤에만): 이메일이 있으면 **48시간 안에** 본인 메일로 답한다. 보낸 뒤 `status = 'replied'`.
  - 사용자가 가리기 이메일(`@privaterelay.appleid.com`)을 직접 적었다면, 보내는 주소를 Apple에 등록했는지부터 확인한다(§10). 안 했으면 답장이 반송된다.
  - 답장에는 고마움, 이해한 내용 한 줄, 할지 말지(또는 아직 모름)를 솔직하게 적는다. 안 할 기능은 안 한다고 말한다.
- **분류**: 요청 그대로가 아니라 그 뒤의 불편을 `admin_note`에 한 줄로 적는다. 같은 가계부(`ledger_ids`)에서 온 의견은 묶어서 본다.
  - 할 일이 되면 Linear Bugie 팀 이슈로 만들고 `status = 'planned'`, `admin_note`에 이슈 번호를 적는다.
- **반영되면 알린다**
  - 의견을 보낸 사람에게 메일: "보내 주신 의견이 ○.○ 버전에 반영됐어요."
  - App Store 업데이트 문구와 `docs/release-notes/`에 "보내 주신 의견으로 ~를 바꿨습니다"를 적는다.
  - 같은 요청이 App Store 리뷰에도 있었다면 리뷰 답글에 반영 버전을 적는다.
  - 다 하면 `status = 'done'`.

## 10. 출시 전에 확인할 것

- [x] **개인정보 처리방침**(Notion, 2025-12-01 시행본을 2026-12-10에 읽음) — 2026-12-10 1조에 "의견 보내기 시 수집 항목 (선택)" 표를 넣고 최종 수정일을 2026-12-10으로 바꿨다. 아래 불일치(3·6·10조)와 7조 "본인 데이터만 접근"(공유 가계부는 멤버끼리 봄)은 그대로 남아 있다
  - 추가할 것: 1조 수집 항목에 "의견 보내기(선택): 의견 내용, 앱 버전". 답장 이메일은 지금 받지 않으므로 넣지 않는다(입력란을 되살리면 추가). 목적은 2조의 "고객 지원: 문의 응대"에 이미 있다.
  - 이미 있는 것: OS 버전·기기 모델(1조 자동 수집), 위탁처 Supabase Inc.(미국, 5조). 의견은 Supabase에만 저장하고 Slack에는 개인정보를 보내지 않으므로 **위탁처는 늘지 않는다.** 리전은 처리방침 표기상 미국까지만 확인했다.
  - 보관 기간: 의견은 탈퇴한 뒤 30일 유예가 지나 완전 삭제 배치가 돌 때 함께 지워진다. 그런데 처리방침 3조는 "회원 탈퇴 시 지체 없이 파기"라고 적고 있어 **지금도 실제 동작과 다르다.** 의견 보내기와 별개로 고쳐야 한다.
  - 변경 안내: 10조가 "변경 시 앱 내 공지 또는 이메일로 안내"를 약속한다. 앱에는 공지 기능이 없으니 어떻게 알릴지 정해야 한다.
  - 그 밖의 불일치: 6조의 "앱 내 설정 > 계정 관리"는 실제로는 더보기 > 프로필 설정이다.
- [x] **App Store Connect 앱 개인정보**: 사용자 콘텐츠 > 고객 지원(목적 앱 기능, 신원에 연결됨, 추적 안 함)을 2026-12-10에 게시했다. 의견 화면에 계정 이름이 보이지 않아 선택적 공개 조건에 맞지 않는다. 라벨에 "이름"이 없는 것(처리방침 1조엔 있음)은 별개로 남아 있다.
- [ ] **(보류, 이메일 입력란을 되살릴 때) 애플 가리기 이메일로 답장하기**: 사용자가 가리기 이메일을 직접 적어 보내는 경우를 위해, Apple Developer → Sign in with Apple for Email Communication에 보내는 주소를 등록하고 실제로 닿는지 확인한다. 등록·확인이 끝나도 미리 채우기는 하지 않는다(§4.2).
- [x] 마이그레이션 뒤 운영 DB에 `pg_net`이 설치됐는지, Vault 시크릿(§5.4)을 넣었는지, 테스트 의견 1건으로 Slack 알림이 오는지 — 2026-12-10 `pg_net` 0.14.0, 시크릿 `feedback_slack_webhook_url`(Slack 앱 "Bugie Feedback" → `#bugie-의견`), 시험 의견 알림 200 ok 확인 후 삭제.
- [x] 마이그레이션은 앱보다 먼저 운영 DB에 `db push`한다(DB가 앱보다 먼저 간다) — 2026-12-10 반영, 1.7.0 빌드 29는 2026-12-11 심사 제출.

## 11. 검증

- **core**: `pnpm --filter @repo/core test`(FeedbackRules, ReviewRequestRules, FeedbackNudgeRules), `pnpm --filter @repo/core lint`
- **DB (로컬 Supabase)** — `begin; … rollback;`으로 확인한다. 구현 첫 단계에서 먼저 돌린다.
  - 허용된 열만 넣은 insert → 성공, `user_id`가 본인
  - insert 권한만 있을 때 `with check (user_id = auth.uid())`가 42501 없이 통과
  - `created_at`·`status`·`admin_note`·`user_id`를 넣은 insert → 42501
  - 공백만 있는 의견, 줄바꿈만 있는 의견 → check 위반
  - 뒤에 공백을 붙여 1,001자 이상 → check 위반
  - authenticated로 `select * from feedback` → 권한 오류
  - 같은 사용자 11번째 insert → `feedback_rate_limited`
  - Vault 시크릿 없는 상태에서 insert → 오류 없이 성공
  - Vault 시크릿에 틀린 값(`not-a-url`)을 넣은 상태에서 insert → 경고만 남고 성공(로컬 확인 완료)
  - 함수 소유자가 `vault.decrypted_secrets`를 읽는지
  - Supabase advisor(MCP `get_advisors`)에 새 경고 없음
- **native**: `npx tsc --noEmit`, `pnpm --filter native lint`(에러 0)
- **시뮬레이터** (UI는 직접 확인한다)
  - 더보기 → 의견 보내기 진입, 이메일 입력란이 없음
  - 공백만 입력 → 버튼 비활성
  - 보낸 의견의 `contact_email`이 null
  - 작성 중 헤더 뒤로가기·**가장자리 스와이프** → 확인 Alert, [나가기]로 나감
  - 보내기 성공 → Alert → 이전 화면으로 돌아옴(확인 Alert가 다시 뜨지 않음)
  - 비행기 모드로 보내기 → 실패 Alert, 입력 유지
  - 다크 모드, 작은 화면(iPhone SE)에서 키보드가 버튼을 가리지 않음
  - 로컬 DB에 행이 들어갔고 `app_version`·`os_version`·`source`가 맞음
- **말풍선** (AsyncStorage `@bugie/feedback_nudge:{userId}`를 지우고 확인)
  - 이번 달에 거래가 있는 가계부 → 홈 1.5초 뒤 말풍선이 탭 바에 걸쳐 뜨고, 꼬리가 더보기 탭 가운데를 가리킴
  - 라이트·다크에서 몸통과 꼬리가 맞닿는 곳 색이 같음
  - 이번 달은 비었지만 지난달에 거래가 있는 가계부 → 뜸
  - 거래가 하나도 없는 가계부 → 뜨지 않음. 거래를 기록하고 홈에 돌아오면 뜸
  - 본문 누름 → 의견 화면, 보낸 의견의 `source`가 `nudge`, 보낸 뒤 홈으로 돌아옴
  - ⓧ / 탭 이동 / 앱 재실행 → 다시 뜨지 않음
  - 말풍선이 떠 있는 동안 캘린더·거래 행을 누를 수 있음
  - 더보기 탭 점은 더보기에 들어가면 사라지고, 의견을 보내면 말풍선·점 모두 사라짐
  - 더보기에 들어가면 의견 보내기 행에 빨간 점이 있고, 의견 화면을 한 번 열고 돌아오면 사라짐
  - 다른 계정으로 로그인하면 그 계정 기준으로 다시 보임
  - iPad에서는 꼬리 없이 뜸
  - 다크 모드, 작은 화면, "동작 줄이기" 켬
- **리뷰 요청**: 개발 빌드에서는 창이 매번 뜨고 TestFlight에서는 뜨지 않는다. 판정은 core 테스트로 검증하고, 개발 빌드에서 조건을 채운 상태(AsyncStorage에 `activeDays: 7`)로 거래를 저장해 창이 뜨는지만 본다.

## 12. 비목표 · 나중에

| 항목 | 이유 |
| --- | --- |
| 앱 안에서 내 의견·답장 보기 | 답장은 메일로 충분하다. 의견이 쌓이면 다시 본다 |
| 스크린샷 첨부 | 가계부 화면에는 배우자의 지출도 찍힌다. 처리방침·Storage 정책이 더 필요하다 |
| 기기 모델(`expo-device`) | 지금은 OS 버전으로 충분하다. 화면 크기 문제가 반복되면 넣는다 |
| 의견을 보낸 가계부 저장 | `user_id`로 찾을 수 있다(§9) |
| 의견 종류 선택 | 입력할 것이 적을수록 더 많이 보낸다. 분류는 받은 뒤 `admin_note`로 한다 |
| 공개 투표 보드·로드맵 | 사용자가 적어 표가 쌓이지 않는다. 사용자가 크게 늘면 다시 검토한다 |
| 카카오톡 채널 1:1 | 혼자 실시간 채팅에 묶인다 |
| 홈 상단 닫을 수 있는 카드 | 캘린더가 아래로 밀린다. 말풍선을 놓친 사람이 많아 보이면 다시 검토한다 |
| 화면을 가리는 안내창 | 하던 일을 막고, "나중에"로 다시 묻는 구조다 |
| 먼저 묻는 앱 안 질문(예: 한 달 기록 뒤 "가장 아쉬운 점 하나") | 의견 보내기가 자리 잡은 뒤 별도로 기획한다 |
| 더보기 "앱 평가하기" 메뉴(`action=write-review` 링크) | 이번 범위 밖. `constants/appStore.ts`에 App Store 주소는 있다 |
| web | native만 한다 |

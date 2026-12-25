-- BGI-59: 안드로이드 버전 정책 행. 값이 null이라 안내도 차단도 하지 않는 상태로 시작한다.
insert into public.app_versions (platform) values ('android')
on conflict (platform) do nothing;

-- Optional sample data for `aws amplifygen3 local backend seed` (and cloud seed).
-- The demo UI seeds its own 3 scenarios without a backend, so this file is only
-- needed when exercising the Amplify Data API path with a real store.

insert into public.stores (id, name, default_worker_lang, created_by)
values ('11111111-1111-4111-8111-111111111111', 'Demo Kitchen (가상 매장)', 'vi', 'demo-owner')
on conflict (id) do nothing;

insert into public.members (id, store_id, user_id, display_name, role, lang)
values
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'demo-owner', '주방장 (가상)', 'manager', 'ko'),
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'demo-worker-vi', 'Nguyễn Văn A (가상)', 'worker', 'vi')
on conflict (id) do nothing;

-- Example store unit dictionary (owner-confirmed during onboarding):
--   양파 1박스 = 10 kg, 김치찌개 1솥 = 30 인분
insert into public.unit_dicts (store_id, term, applies_to, per_unit, base_unit, updated_by)
values
  ('11111111-1111-4111-8111-111111111111', '박스', '양파', 10, 'kg', 'demo-owner'),
  ('11111111-1111-4111-8111-111111111111', '솥', '김치찌개', 30, '인분', 'demo-owner')
on conflict (store_id, term, applies_to) do nothing;

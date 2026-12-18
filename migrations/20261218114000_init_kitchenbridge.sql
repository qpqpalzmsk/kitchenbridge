-- KitchenBridge — initial schema (Amplify Gen 3 backend: PostgreSQL 17 + Data API + RLS)
-- Written from the aws-amplify skill migration rules:
--   * tables in public, each with its grants, RLS enabled and policies in this same file
--   * policies wrap auth.uid() as (select auth.uid()); owner/tenant columns indexed
--   * never disable RLS / USING(true) on private data
--   * helper functions live in `private` (not served by /rest/rpc), check auth.uid(),
--     and pin search_path = ''

create schema if not exists private;


-- ---------------------------------------------------------------------------
-- stores
-- ---------------------------------------------------------------------------
create table public.stores (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  default_worker_lang text not null default 'vi' check (default_worker_lang in ('vi', 'zh')),
  created_by          text not null default auth.uid(),
  created_at          timestamptz not null default now()
);

create index stores_created_by_idx on public.stores (created_by);

-- ---------------------------------------------------------------------------
-- members  (role: manager | worker; worker display names only — no real names)
-- ---------------------------------------------------------------------------
create table public.members (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores (id) on delete cascade,
  user_id      text not null default auth.uid(),
  display_name text not null,
  role         text not null check (role in ('manager', 'worker')),
  lang         text not null default 'vi' check (lang in ('ko', 'vi', 'zh')),
  created_at   timestamptz not null default now()
);

create index members_store_idx on public.members (store_id);
create index members_user_idx on public.members (user_id);

-- ---------------------------------------------------------------------------
-- Helpers: is the caller a member / manager of this store?
-- SECURITY DEFINER is required so policies on `members` itself can call them
-- without recursive RLS evaluation; both check auth.uid() and live in `private`.
-- ---------------------------------------------------------------------------
create or replace function private.is_store_member(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.store_id = target_store_id
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_store_manager(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    where m.store_id = target_store_id
      and m.user_id = (select auth.uid())
      and m.role = 'manager'
  );
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_store_member(uuid) to authenticated;
grant execute on function private.is_store_manager(uuid) to authenticated;

alter table public.stores enable row level security;

-- The creator must be able to read the store row they just inserted (INSERT ... RETURNING
-- and the members_insert_creator_or_manager check both read public.stores).
create policy "stores_select_member" on public.stores for select
  to authenticated using (
    created_by = (select auth.uid())
    or private.is_store_member(id)
  );

create policy "stores_insert_creator" on public.stores for insert
  to authenticated with check (created_by = (select auth.uid()));

create policy "stores_update_manager" on public.stores for update
  to authenticated using (private.is_store_manager(id))
  with check (private.is_store_manager(id));

grant select, insert on public.stores to authenticated;
grant update (name, default_worker_lang) on public.stores to authenticated;

alter table public.members enable row level security;

create policy "members_select_self_or_manager" on public.members for select
  to authenticated using (
    user_id = (select auth.uid())
    or private.is_store_manager(store_id)
  );

-- A store's creator may add themselves as the first manager; managers add anyone else.
create policy "members_insert_creator_or_manager" on public.members for insert
  to authenticated with check (
    private.is_store_manager(store_id)
    or (
      user_id = (select auth.uid())
      and exists (
        select 1 from public.stores s
        where s.id = store_id and s.created_by = (select auth.uid())
      )
    )
  );

-- A worker may edit only their own display name / language; managers manage the store's roster.
create policy "members_update_self" on public.members for update
  to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and role = 'worker');

create policy "members_update_manager" on public.members for update
  to authenticated using (private.is_store_manager(store_id))
  with check (private.is_store_manager(store_id));

grant select, insert on public.members to authenticated;
grant update (display_name, lang, role) on public.members to authenticated;

-- ---------------------------------------------------------------------------
-- unit_dicts  (e.g. 양파 1박스 = 10kg, 김치찌개 1솥 = 30인분)
-- ---------------------------------------------------------------------------
create table public.unit_dicts (
  id             uuid primary key default gen_random_uuid(),
  store_id       uuid not null references public.stores (id) on delete cascade,
  term           text not null,                 -- 박스, 봉지, 솥 ...
  applies_to     text not null default '*',     -- 양파, 김치찌개 or '*'
  per_unit       numeric not null check (per_unit > 0),
  base_unit      text not null,                 -- kg, g, ml, 인분, 개 ...
  updated_by     text not null default auth.uid(),
  updated_at     timestamptz not null default now(),
  unique (store_id, term, applies_to)
);

create index unit_dicts_store_idx on public.unit_dicts (store_id);

alter table public.unit_dicts enable row level security;

create policy "unit_dicts_select_member" on public.unit_dicts for select
  to authenticated using (private.is_store_member(store_id));

create policy "unit_dicts_insert_manager" on public.unit_dicts for insert
  to authenticated with check (private.is_store_manager(store_id));

create policy "unit_dicts_update_manager" on public.unit_dicts for update
  to authenticated using (private.is_store_manager(store_id))
  with check (private.is_store_manager(store_id));

create policy "unit_dicts_delete_manager" on public.unit_dicts for delete
  to authenticated using (private.is_store_manager(store_id));

grant select, insert, update, delete on public.unit_dicts to authenticated;

-- ---------------------------------------------------------------------------
-- tasks  (one instruction → structured instruction JSON)
-- status: needs_clarification | blocked | ready | sent | understood | completed
-- ---------------------------------------------------------------------------
create table public.tasks (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores (id) on delete cascade,
  created_by    text not null default auth.uid(),
  source_text   text not null,
  source_lang   text not null default 'ko',
  structured    jsonb not null,
  status        text not null default 'needs_clarification'
                check (status in ('needs_clarification', 'blocked', 'ready', 'sent', 'understood', 'completed')),
  scenario_key  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index tasks_store_idx on public.tasks (store_id);
create index tasks_store_created_idx on public.tasks (store_id, created_at desc);

alter table public.tasks enable row level security;

create policy "tasks_select_member" on public.tasks for select
  to authenticated using (private.is_store_member(store_id));

create policy "tasks_insert_manager" on public.tasks for insert
  to authenticated with check (private.is_store_manager(store_id) and created_by = (select auth.uid()));

create policy "tasks_update_manager" on public.tasks for update
  to authenticated using (private.is_store_manager(store_id))
  with check (private.is_store_manager(store_id));

-- Workers also write to tasks: read-back confirmations, checklist ticks, status
-- (sent → understood → completed). The row is still limited to their own store.
-- TODO(next migration): split worker progress into its own table so source_text stays manager-only.
create policy "tasks_update_member" on public.tasks for update
  to authenticated using (private.is_store_member(store_id))
  with check (private.is_store_member(store_id));

create policy "tasks_delete_manager" on public.tasks for delete
  to authenticated using (private.is_store_manager(store_id));

grant select, insert, delete on public.tasks to authenticated;
grant update (source_text, structured, status, scenario_key, created_at, updated_at) on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- task_translations  (per language: checklist steps, safety badges, readback)
-- ---------------------------------------------------------------------------
create table public.task_translations (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks (id) on delete cascade,
  lang       text not null check (lang in ('vi', 'zh')),
  title      text not null,
  steps      jsonb not null default '[]',
  safety     jsonb not null default '[]',
  readback   jsonb not null default '[]',
  verified   boolean not null default false,
  engine     text not null default 'deterministic',
  created_at timestamptz not null default now(),
  unique (task_id, lang)
);

create index task_translations_task_idx on public.task_translations (task_id);

alter table public.task_translations enable row level security;

create policy "task_translations_select_member" on public.task_translations for select
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
  );

create policy "task_translations_insert_manager" on public.task_translations for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

create policy "task_translations_update_manager" on public.task_translations for update
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  )
  with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

create policy "task_translations_delete_manager" on public.task_translations for delete
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

grant select, insert, update, delete on public.task_translations to authenticated;

-- ---------------------------------------------------------------------------
-- confirmations  (teach-back readback results — append-only from workers)
-- ---------------------------------------------------------------------------
create table public.confirmations (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks (id) on delete cascade,
  member_id   uuid references public.members (id) on delete set null,
  member_name text not null default 'worker',
  lang        text not null check (lang in ('vi', 'zh')),
  answers     jsonb not null default '[]',
  passed      boolean not null default false,
  wrong_count int not null default 0,
  attempt     int not null default 1,
  created_at  timestamptz not null default now()
);

create index confirmations_task_idx on public.confirmations (task_id);
create index confirmations_member_idx on public.confirmations (member_id);

alter table public.confirmations enable row level security;

create policy "confirmations_select_member" on public.confirmations for select
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
  );

create policy "confirmations_insert_member" on public.confirmations for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
    and (
      member_id is null
      or exists (
        select 1 from public.members m
        where m.id = member_id and m.user_id = (select auth.uid())
      )
    )
  );

grant select, insert on public.confirmations to authenticated;

-- ---------------------------------------------------------------------------
-- questions  (worker asks in vi/zh → Korean translation for the manager → answer)
-- ---------------------------------------------------------------------------
create table public.questions (
  id                uuid primary key default gen_random_uuid(),
  task_id           uuid not null references public.tasks (id) on delete cascade,
  member_id         uuid references public.members (id) on delete set null,
  member_name       text not null default 'worker',
  lang              text not null check (lang in ('vi', 'zh')),
  text_orig         text not null,
  text_ko           text not null,
  answer_ko         text,
  answer_translated text,
  status            text not null default 'open' check (status in ('open', 'answered')),
  created_at        timestamptz not null default now(),
  answered_at       timestamptz
);

create index questions_task_idx on public.questions (task_id);
create index questions_status_idx on public.questions (status);

alter table public.questions enable row level security;

create policy "questions_select_member" on public.questions for select
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
  );

create policy "questions_insert_member" on public.questions for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
  );

create policy "questions_update_owner_or_manager" on public.questions for update
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and private.is_store_member(t.store_id)
        and (
          private.is_store_manager(t.store_id)
          or (member_id is not null and exists (
            select 1 from public.members m
            where m.id = member_id and m.user_id = (select auth.uid())
          ))
        )
    )
  )
  with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id
        and private.is_store_member(t.store_id)
        and (
          private.is_store_manager(t.store_id)
          or (member_id is not null and exists (
            select 1 from public.members m
            where m.id = member_id and m.user_id = (select auth.uid())
          ))
        )
    )
  );

grant select, insert, update on public.questions to authenticated;

-- ---------------------------------------------------------------------------
-- audits  (append-only event log: parse, clarification, send, readback, question)
-- ---------------------------------------------------------------------------
create table public.audits (
  id         bigint generated always as identity primary key,
  store_id   uuid references public.stores (id) on delete cascade,
  task_id    uuid references public.tasks (id) on delete set null,
  actor      text not null default auth.uid(),
  event      text not null,
  payload    jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index audits_store_idx on public.audits (store_id);
create index audits_task_idx on public.audits (task_id);

alter table public.audits enable row level security;

create policy "audits_select_manager" on public.audits for select
  to authenticated using (store_id is not null and private.is_store_manager(store_id));

create policy "audits_insert_member" on public.audits for insert
  to authenticated with check (
    store_id is not null
    and private.is_store_member(store_id)
    and actor = (select auth.uid())
  );

grant select, insert on public.audits to authenticated;

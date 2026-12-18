-- KitchenBridge — round-2 hardening (2026-12-18)
-- Applied after 20261218114000_init_kitchenbridge.sql.
--
-- 1) tasks.meta  — worker progress (ack/checks metadata/gate/audit…) is separated from the
--    manager-only instruction (`tasks.structured` = { instruction } only).
-- 2) Workers can no longer UPDATE tasks; confirmations are inserted by the manager-token
--    server (server-side grading) and task_checks records ONE tick per checklist item
--    ({ worker_id, checked_at }) with a DB trigger enforcing: a worker can tick only after
--    their own read-back passed.  → "이해를 확인받지 않은 사람은 체크할 수 없습니다."
-- 3) Read-back answer keys move to task_readback_keys (manager-only RLS). The questions in
--    task_translations.readback no longer contain `correct` / `explain`.
-- 4) public.bootstrap_store(name) — one-transaction store + first manager member creation.
-- 5) worker_id columns on confirmations / questions.

-- ---------------------------------------------------------------------------
-- 1) tasks.meta  +  drop worker task-update policy
-- ---------------------------------------------------------------------------
alter table public.tasks add column if not exists meta jsonb not null default '{}'::jsonb;

-- Backfill rows written by the v1 adapter ({ instruction, meta } in structured).
update public.tasks
   set meta = coalesce(structured->'meta', '{}'::jsonb),
       structured = jsonb_build_object('instruction', structured->'instruction')
 where structured ? 'meta'
   and structured ? 'instruction';

drop policy if exists "tasks_update_member" on public.tasks;

-- Column grant for the manager update policy (tasks_update_manager) to write meta.
grant update (source_text, structured, meta, status, scenario_key, created_at, updated_at) on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- 2) confirmations: worker_id / auto columns, manager-only INSERT
-- ---------------------------------------------------------------------------
alter table public.confirmations add column if not exists worker_id text not null default '';
alter table public.confirmations add column if not exists auto boolean not null default false;
create index if not exists confirmations_task_worker_idx on public.confirmations (task_id, worker_id);

drop policy if exists "confirmations_insert_member" on public.confirmations;

-- Read-back is graded server-side (Next.js API with the manager token): a worker JWT
-- cannot insert a confirmation row (and thus cannot forge passed = true) directly.
create policy "confirmations_insert_manager" on public.confirmations for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
    and (
      member_id is null
      or exists (
        select 1 from public.members m
        where m.id = member_id and m.user_id = (select auth.uid())
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 3) questions.worker_id
-- ---------------------------------------------------------------------------
alter table public.questions add column if not exists worker_id text not null default '';
create index if not exists questions_task_worker_idx on public.questions (task_id, worker_id);

-- ---------------------------------------------------------------------------
-- 4) task_checks — one tick per checklist item (who + when)
-- ---------------------------------------------------------------------------
create table if not exists public.task_checks (
  task_id      uuid not null references public.tasks (id) on delete cascade,
  task_item_id text not null,
  worker_id    text not null default '',
  member_id    uuid references public.members (id) on delete set null,
  checked_at   timestamptz not null default now(),
  primary key (task_id, task_item_id)
);

create index if not exists task_checks_task_idx on public.task_checks (task_id);
create index if not exists task_checks_worker_idx on public.task_checks (worker_id);

alter table public.task_checks enable row level security;

create policy "task_checks_select_member" on public.task_checks for select
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
  );

create policy "task_checks_insert_member_or_manager" on public.task_checks for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_member(t.store_id)
    )
    and (
      private.is_store_manager((select t.store_id from public.tasks t where t.id = task_id))
      or (
        member_id is not null
        and exists (
          select 1 from public.members m
          where m.id = member_id and m.user_id = (select auth.uid())
        )
      )
    )
  );

create policy "task_checks_update_owner_or_manager" on public.task_checks for update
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

create policy "task_checks_delete_owner_or_manager" on public.task_checks for delete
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
  );

grant select, insert, update, delete on public.task_checks to authenticated;

-- The DB invariant: an item can only be ticked by a worker whose own read-back passed.
create or replace function private.guard_check_requires_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.confirmations c
    where c.task_id = new.task_id
      and c.worker_id = new.worker_id
      and c.passed = true
  ) then
    raise exception 'read-back confirmation required before checking (worker_id=%)', new.worker_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_check_requires_confirmation() from public;
grant execute on function private.guard_check_requires_confirmation() to authenticated;

drop trigger if exists task_checks_confirmation_guard on public.task_checks;
create trigger task_checks_confirmation_guard
  before insert or update on public.task_checks
  for each row execute function private.guard_check_requires_confirmation();

-- ---------------------------------------------------------------------------
-- 5) task_readback_keys — the answer key (manager-only RLS)
--    task_translations.readback keeps ONLY the public question fields
--    (id, fact, is_safety, prompt, prompt_ko, options, source_ko).
-- ---------------------------------------------------------------------------
create table if not exists public.task_readback_keys (
  task_id    uuid not null references public.tasks (id) on delete cascade,
  lang       text not null check (lang in ('vi', 'zh')),
  keys       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (task_id, lang)
);

alter table public.task_readback_keys enable row level security;

create policy "task_readback_keys_select_manager" on public.task_readback_keys for select
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

create policy "task_readback_keys_insert_manager" on public.task_readback_keys for insert
  to authenticated with check (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

create policy "task_readback_keys_update_manager" on public.task_readback_keys for update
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

create policy "task_readback_keys_delete_manager" on public.task_readback_keys for delete
  to authenticated using (
    exists (
      select 1 from public.tasks t
      where t.id = task_id and private.is_store_manager(t.store_id)
    )
  );

grant select, insert, update, delete on public.task_readback_keys to authenticated;

-- ---------------------------------------------------------------------------
-- 6) members: one row per (store, user) + atomic bootstrap_store() RPC
-- ---------------------------------------------------------------------------
create unique index if not exists members_store_user_uidx on public.members (store_id, user_id);

create or replace function public.bootstrap_store(p_name text default 'KitchenBridge Store')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   text := (select auth.uid());
  v_store uuid;
begin
  if v_uid is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;

  -- Already a member (or manager) of a store → return the first one.
  select m.store_id into v_store
    from public.members m
   where m.user_id = v_uid
   order by m.created_at asc
   limit 1;
  if v_store is not null then
    return v_store;
  end if;

  -- Creator but membership row missing (older bootstrap) → reuse the store.
  select s.id into v_store
    from public.stores s
   where s.created_by = v_uid
   order by s.created_at asc
   limit 1;
  if v_store is null then
    insert into public.stores (name, created_by)
    values (coalesce(nullif(btrim(p_name), ''), 'KitchenBridge Store'), v_uid)
    returning id into v_store;
  end if;

  insert into public.members (store_id, user_id, display_name, role, lang)
  values (v_store, v_uid, '주방장', 'manager', 'ko')
  on conflict (store_id, user_id) do nothing;

  return v_store;
end;
$$;

revoke all on function public.bootstrap_store(text) from public;
grant execute on function public.bootstrap_store(text) to authenticated;

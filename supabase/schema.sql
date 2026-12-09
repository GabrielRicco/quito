-- =========================================================
-- Quitô · banco de dados
-- Cole tudo no Supabase → SQL Editor → New query → Run.
-- Pode rodar mais de uma vez sem problema.
-- =========================================================

-- Lançamentos: contas (expense), ganhos (income) e valores a receber (receivable)
create table if not exists public.items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type          text not null check (type in ('expense', 'income', 'receivable')),
  name          text not null check (char_length(name) between 1 and 60),
  amount        numeric(12, 2) not null check (amount > 0),
  category      text,
  person        text check (char_length(person) <= 30),
  recurrence    text not null default 'monthly' check (recurrence in ('monthly', 'installments', 'once')),
  installments  int check (installments between 1 and 600),
  day           int not null check (day between 1 and 31),
  start_month   text not null check (start_month ~ '^\d{4}-\d{2}$'),
  linked_to     uuid references public.items (id) on delete set null,
  note          text check (char_length(note) <= 120),
  created_at    timestamptz not null default now()
);

-- Meses marcados como pagos/recebidos
create table if not exists public.done (
  item_id   uuid not null references public.items (id) on delete cascade,
  ym        text not null check (ym ~ '^\d{4}-\d{2}$'),
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  marked_at timestamptz not null default now(),
  primary key (item_id, ym)
);

create index if not exists items_user_idx on public.items (user_id);
create index if not exists done_user_idx  on public.done (user_id);

-- ---------- Segurança: cada pessoa só enxerga os próprios dados ----------
alter table public.items enable row level security;
alter table public.done  enable row level security;

drop policy if exists "items: dono lê"     on public.items;
drop policy if exists "items: dono cria"   on public.items;
drop policy if exists "items: dono edita"  on public.items;
drop policy if exists "items: dono apaga"  on public.items;
create policy "items: dono lê"    on public.items for select to authenticated using (user_id = (select auth.uid()));
create policy "items: dono cria"  on public.items for insert to authenticated with check (user_id = (select auth.uid()) and (linked_to is null or exists (select 1 from public.items l where l.id = linked_to and l.user_id = (select auth.uid()))));
create policy "items: dono edita" on public.items for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (linked_to is null or exists (select 1 from public.items l where l.id = linked_to and l.user_id = (select auth.uid()))));
create policy "items: dono apaga" on public.items for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "done: dono lê"    on public.done;
drop policy if exists "done: dono cria"  on public.done;
drop policy if exists "done: dono apaga" on public.done;
create policy "done: dono lê"    on public.done for select to authenticated using (user_id = (select auth.uid()));
create policy "done: dono cria"  on public.done for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.items i where i.id = item_id and i.user_id = (select auth.uid())));
create policy "done: dono apaga" on public.done for delete to authenticated using (user_id = (select auth.uid()));

-- Só usuários logados acessam as tabelas pela API
revoke all on public.items, public.done from anon;
grant select, insert, update, delete on public.items to authenticated;
grant select, insert, delete         on public.done  to authenticated;

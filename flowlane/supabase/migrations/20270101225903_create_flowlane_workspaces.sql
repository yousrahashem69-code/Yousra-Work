-- One row per signed-in person: all their Flowlane boards as one JSON document.
create table public.workspaces (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is 'Flowlane boards, one row per user. version is checked on update so two devices cannot silently overwrite each other.';

alter table public.workspaces enable row level security;

revoke all on public.workspaces from anon, authenticated;
grant select, insert, update on public.workspaces to authenticated;

create policy "Read own workspace" on public.workspaces
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own workspace" on public.workspaces
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own workspace" on public.workspaces
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

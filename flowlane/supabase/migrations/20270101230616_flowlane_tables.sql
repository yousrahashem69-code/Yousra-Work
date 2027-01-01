-- Flowlane: replaces the single JSON column with one table per kind of thing.
-- Ids come from the app and are only unique within their board, so keys include user_id and board_id.
do $$ begin
  if exists (select 1 from public.workspaces) then
    raise exception 'workspaces already holds data: move it before running this migration';
  end if;
end $$;

alter table public.workspaces
  drop column data,
  add column theme text not null default 'light' check (theme in ('light', 'dark')),
  add column working_as text,
  add column active_board_id text;
comment on table public.workspaces is 'One row per person: settings, plus the version that stops two devices overwriting each other.';

create table public.boards (
  user_id uuid not null default auth.uid() references public.workspaces (user_id) on delete cascade,
  id text not null,
  name text not null,
  position int not null,
  primary key (user_id, id)
);

create table public.board_columns (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  id text not null,
  title text not null,
  collapsed boolean not null default false,
  position int not null,
  primary key (user_id, board_id, id),
  foreign key (user_id, board_id) references public.boards (user_id, id) on delete cascade
);

create table public.tasks (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  id text not null,
  column_id text not null,
  title text not null,
  description text not null default '',
  priority text not null default 'medium' check (priority in ('urgent', 'high', 'medium', 'low')),
  assignee text,
  due_date date,
  labels text[] not null default '{}',
  archived boolean not null default false,
  position int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, board_id, id),
  foreign key (user_id, board_id, column_id) references public.board_columns (user_id, board_id, id) on delete cascade
);
create index tasks_column_idx on public.tasks (user_id, board_id, column_id);

create table public.checklist_items (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  task_id text not null,
  position int not null,
  id text not null,
  text text not null,
  done boolean not null default false,
  primary key (user_id, board_id, task_id, position),
  foreign key (user_id, board_id, task_id) references public.tasks (user_id, board_id, id) on delete cascade
);

create table public.comments (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  task_id text not null,
  position int not null,
  id text not null,
  author text,
  body text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, board_id, task_id, position),
  foreign key (user_id, board_id, task_id) references public.tasks (user_id, board_id, id) on delete cascade
);

create table public.attachments (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  task_id text not null,
  position int not null,
  id text not null,
  file_name text not null,
  size_bytes bigint,
  primary key (user_id, board_id, task_id, position),
  foreign key (user_id, board_id, task_id) references public.tasks (user_id, board_id, id) on delete cascade
);
comment on table public.attachments is 'File names and sizes only. The files themselves are not uploaded.';

create table public.activity (
  user_id uuid not null default auth.uid(),
  board_id text not null,
  position int not null,
  id text not null,
  who text,
  text text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, board_id, position),
  foreign key (user_id, board_id) references public.boards (user_id, id) on delete cascade
);

-- Each person can reach only their own rows; visitors reach nothing.
do $$ declare t text; begin
  foreach t in array array['boards','board_columns','tasks','checklist_items','comments','attachments','activity'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "Own rows only" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

create function public.ms_to_time(ms jsonb) returns timestamptz
language sql immutable set search_path = '' as
$$ select case when jsonb_typeof(ms) = 'number' then to_timestamp((ms #>> '{}')::numeric / 1000) end $$;

create function public.time_to_ms(t timestamptz) returns bigint
language sql immutable set search_path = '' as
$$ select round(extract(epoch from t) * 1000)::bigint $$;

-- Saves the app's whole state in one transaction, touching only rows that changed.
-- Returns the new version, or null if another device saved first (nothing is written).
create function public.save_workspace(p_data jsonb, p_base_version bigint) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  new_version bigint;
begin
  if me is null then raise exception 'Not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(p_data -> 'boards') is distinct from 'array' then raise exception 'boards is missing' using errcode = '22023'; end if;

  if p_base_version is null then
    insert into public.workspaces (user_id, version) values (me, 1)
      on conflict (user_id) do nothing returning version into new_version;
  else
    update public.workspaces set version = version + 1, updated_at = now()
      where user_id = me and version = p_base_version returning version into new_version;
  end if;
  if new_version is null then return null; end if;

  update public.workspaces set
    theme = case when p_data ->> 'theme' = 'dark' then 'dark' else 'light' end,
    working_as = p_data ->> 'me',
    active_board_id = p_data ->> 'activeBoardId'
  where user_id = me;

  -- boards
  insert into public.boards as x (user_id, id, name, position)
    select me, b.v ->> 'id', coalesce(b.v ->> 'name', ''), b.n
    from jsonb_array_elements(p_data -> 'boards') with ordinality b(v, n)
  on conflict (user_id, id) do update set name = excluded.name, position = excluded.position
    where (x.name, x.position) is distinct from (excluded.name, excluded.position);
  delete from public.boards x where x.user_id = me
    and not exists (select 1 from jsonb_array_elements(p_data -> 'boards') b(v) where b.v ->> 'id' = x.id);

  -- columns (removed ones go after the tasks have moved out of them)
  insert into public.board_columns as x (user_id, board_id, id, title, collapsed, position)
    select me, b.v ->> 'id', c.v ->> 'id', coalesce(c.v ->> 'title', ''), coalesce((c.v ->> 'collapsed')::boolean, false), c.n
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'columns') with ordinality c(v, n)
  on conflict (user_id, board_id, id) do update set title = excluded.title, collapsed = excluded.collapsed, position = excluded.position
    where (x.title, x.collapsed, x.position) is distinct from (excluded.title, excluded.collapsed, excluded.position);

  -- tasks
  insert into public.tasks as x (user_id, board_id, id, column_id, title, description, priority, assignee, due_date, labels, archived, position, created_at, updated_at, completed_at)
    select me, b.v ->> 'id', t.v ->> 'id', t.v ->> 'colId', coalesce(t.v ->> 'title', ''), coalesce(t.v ->> 'desc', ''),
      case when t.v ->> 'priority' in ('urgent', 'high', 'medium', 'low') then t.v ->> 'priority' else 'medium' end,
      t.v ->> 'assignee',
      case when t.v ->> 'due' ~ '^\d{4}-\d{2}-\d{2}$' then (t.v ->> 'due')::date end,
      array(select jsonb_array_elements_text(coalesce(t.v -> 'labels', '[]'))),
      coalesce((t.v ->> 'archived')::boolean, false), t.n,
      coalesce(public.ms_to_time(t.v -> 'createdAt'), now()), coalesce(public.ms_to_time(t.v -> 'updatedAt'), now()), public.ms_to_time(t.v -> 'completedAt')
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') with ordinality t(v, n)
  on conflict (user_id, board_id, id) do update set
    column_id = excluded.column_id, title = excluded.title, description = excluded.description, priority = excluded.priority,
    assignee = excluded.assignee, due_date = excluded.due_date, labels = excluded.labels, archived = excluded.archived, position = excluded.position,
    created_at = excluded.created_at, updated_at = excluded.updated_at, completed_at = excluded.completed_at
    where (x.column_id, x.title, x.description, x.priority, x.assignee, x.due_date, x.labels, x.archived, x.position, x.created_at, x.updated_at, x.completed_at)
      is distinct from (excluded.column_id, excluded.title, excluded.description, excluded.priority, excluded.assignee, excluded.due_date, excluded.labels, excluded.archived, excluded.position, excluded.created_at, excluded.updated_at, excluded.completed_at);
  delete from public.tasks x where x.user_id = me and not exists (
    select 1 from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v)
    where b.v ->> 'id' = x.board_id and t.v ->> 'id' = x.id);
  delete from public.board_columns x where x.user_id = me and not exists (
    select 1 from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'columns') c(v)
    where b.v ->> 'id' = x.board_id and c.v ->> 'id' = x.id);

  -- checklist items
  insert into public.checklist_items as x (user_id, board_id, task_id, position, id, text, done)
    select me, b.v ->> 'id', t.v ->> 'id', k.n, coalesce(k.v ->> 'id', ''), coalesce(k.v ->> 'text', ''), coalesce((k.v ->> 'done')::boolean, false)
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v), jsonb_array_elements(coalesce(t.v -> 'checklist', '[]')) with ordinality k(v, n)
  on conflict (user_id, board_id, task_id, position) do update set id = excluded.id, text = excluded.text, done = excluded.done
    where (x.id, x.text, x.done) is distinct from (excluded.id, excluded.text, excluded.done);
  delete from public.checklist_items x
    using jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v)
    where x.user_id = me and x.board_id = b.v ->> 'id' and x.task_id = t.v ->> 'id' and x.position > jsonb_array_length(coalesce(t.v -> 'checklist', '[]'));

  -- comments
  insert into public.comments as x (user_id, board_id, task_id, position, id, author, body, created_at)
    select me, b.v ->> 'id', t.v ->> 'id', k.n, coalesce(k.v ->> 'id', ''), k.v ->> 'author', coalesce(k.v ->> 'text', ''), coalesce(public.ms_to_time(k.v -> 'at'), now())
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v), jsonb_array_elements(coalesce(t.v -> 'comments', '[]')) with ordinality k(v, n)
  on conflict (user_id, board_id, task_id, position) do update set id = excluded.id, author = excluded.author, body = excluded.body, created_at = excluded.created_at
    where (x.id, x.author, x.body, x.created_at) is distinct from (excluded.id, excluded.author, excluded.body, excluded.created_at);
  delete from public.comments x
    using jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v)
    where x.user_id = me and x.board_id = b.v ->> 'id' and x.task_id = t.v ->> 'id' and x.position > jsonb_array_length(coalesce(t.v -> 'comments', '[]'));

  -- attachments
  insert into public.attachments as x (user_id, board_id, task_id, position, id, file_name, size_bytes)
    select me, b.v ->> 'id', t.v ->> 'id', k.n, coalesce(k.v ->> 'id', ''), coalesce(k.v ->> 'name', ''), (k.v ->> 'size')::bigint
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v), jsonb_array_elements(coalesce(t.v -> 'attachments', '[]')) with ordinality k(v, n)
  on conflict (user_id, board_id, task_id, position) do update set id = excluded.id, file_name = excluded.file_name, size_bytes = excluded.size_bytes
    where (x.id, x.file_name, x.size_bytes) is distinct from (excluded.id, excluded.file_name, excluded.size_bytes);
  delete from public.attachments x
    using jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(b.v -> 'tasks') t(v)
    where x.user_id = me and x.board_id = b.v ->> 'id' and x.task_id = t.v ->> 'id' and x.position > jsonb_array_length(coalesce(t.v -> 'attachments', '[]'));

  -- activity
  insert into public.activity as x (user_id, board_id, position, id, who, text, created_at)
    select me, b.v ->> 'id', a.n, coalesce(a.v ->> 'id', ''), a.v ->> 'who', coalesce(a.v ->> 'text', ''), coalesce(public.ms_to_time(a.v -> 'at'), now())
    from jsonb_array_elements(p_data -> 'boards') b(v), jsonb_array_elements(coalesce(b.v -> 'activity', '[]')) with ordinality a(v, n)
  on conflict (user_id, board_id, position) do update set id = excluded.id, who = excluded.who, text = excluded.text, created_at = excluded.created_at
    where (x.id, x.who, x.text, x.created_at) is distinct from (excluded.id, excluded.who, excluded.text, excluded.created_at);
  delete from public.activity x using jsonb_array_elements(p_data -> 'boards') b(v)
    where x.user_id = me and x.board_id = b.v ->> 'id' and x.position > jsonb_array_length(coalesce(b.v -> 'activity', '[]'));

  return new_version;
end $$;

-- Returns { version, data } in the shape the app uses, or null before the first save.
create function public.load_workspace() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('version', w.version, 'data', jsonb_build_object(
    'activeBoardId', w.active_board_id, 'theme', w.theme, 'me', w.working_as,
    'boards', coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', b.name,
      'columns', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'collapsed', c.collapsed) order by c.position)
        from public.board_columns c where c.user_id = b.user_id and c.board_id = b.id), '[]'),
      'activity', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'who', a.who, 'text', a.text, 'at', public.time_to_ms(a.created_at)) order by a.position)
        from public.activity a where a.user_id = b.user_id and a.board_id = b.id), '[]'),
      'tasks', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'colId', t.column_id, 'title', t.title, 'desc', t.description, 'priority', t.priority, 'assignee', t.assignee,
        'due', coalesce(to_char(t.due_date, 'YYYY-MM-DD'), ''), 'labels', to_jsonb(t.labels), 'archived', t.archived,
        'createdAt', public.time_to_ms(t.created_at), 'updatedAt', public.time_to_ms(t.updated_at), 'completedAt', public.time_to_ms(t.completed_at),
        'checklist', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'text', k.text, 'done', k.done) order by k.position)
          from public.checklist_items k where k.user_id = t.user_id and k.board_id = t.board_id and k.task_id = t.id), '[]'),
        'comments', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'author', m.author, 'text', m.body, 'at', public.time_to_ms(m.created_at)) order by m.position)
          from public.comments m where m.user_id = t.user_id and m.board_id = t.board_id and m.task_id = t.id), '[]'),
        'attachments', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.file_name, 'size', f.size_bytes) order by f.position)
          from public.attachments f where f.user_id = t.user_id and f.board_id = t.board_id and f.task_id = t.id), '[]')
      ) order by t.position) from public.tasks t where t.user_id = b.user_id and t.board_id = b.id), '[]')
    ) order by b.position) from public.boards b where b.user_id = w.user_id), '[]')))
  from public.workspaces w where w.user_id = (select auth.uid())
$$;

revoke execute on function public.save_workspace(jsonb, bigint), public.load_workspace(), public.ms_to_time(jsonb), public.time_to_ms(timestamptz) from public, anon;
grant execute on function public.save_workspace(jsonb, bigint), public.load_workspace(), public.ms_to_time(jsonb), public.time_to_ms(timestamptz) to authenticated;

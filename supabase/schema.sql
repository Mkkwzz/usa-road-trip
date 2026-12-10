-- Схема для групп друзей. Вставьте весь файл в Supabase: SQL Editor → New query → Run.
-- Безопасность держится на политиках доступа (RLS): публичный ключ anon сам по себе ничего не открывает.

create schema if not exists private;

-- Участники ---------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'photo' check (kind in ('photo', 'video')),
  storage_path text not null unique,
  taken_at timestamptz,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  stop_id text,
  caption text not null default '' check (char_length(caption) <= 300),
  -- Автор разрешил показывать это фото в общих роликах.
  consent boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists photos_group_idx on public.photos (group_id, taken_at);

-- Вспомогательные функции (в закрытой схеме, чтобы не открываться через API) ----

create or replace function private.my_group_ids()
returns setof uuid
language sql
security definer
stable
set search_path = ''
as $$
  select group_id from public.group_members where user_id = (select auth.uid())
$$;

create or replace function private.groupmate_ids()
returns setof uuid
language sql
security definer
stable
set search_path = ''
as $$
  select distinct user_id from public.group_members
  where group_id in (select group_id from public.group_members where user_id = (select auth.uid()))
$$;

revoke all on function private.my_group_ids() from public, anon;
revoke all on function private.groupmate_ids() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.my_group_ids() to authenticated;
grant execute on function private.groupmate_ids() to authenticated;

-- Создание группы и вход по коду: только через эти функции ----------------------

create or replace function public.create_group(group_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Нужно войти';
  end if;
  insert into public.groups (name, code, created_by)
  values (trim(group_name), upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), (select auth.uid()))
  returning id into new_id;
  insert into public.group_members (group_id, user_id, role) values (new_id, (select auth.uid()), 'owner');
  return new_id;
end;
$$;

create or replace function public.join_group(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Нужно войти';
  end if;
  select id into found_id from public.groups where code = upper(trim(invite_code));
  if found_id is null then
    raise exception 'Группа с таким кодом не найдена';
  end if;
  insert into public.group_members (group_id, user_id) values (found_id, (select auth.uid()))
  on conflict do nothing;
  return found_id;
end;
$$;

-- Код приглашения видит только владелец группы.
create or replace function public.group_code(target uuid)
returns text
language sql
security definer
stable
set search_path = ''
as $$
  select code from public.groups g
  where g.id = target and g.created_by = (select auth.uid())
$$;

revoke all on function public.create_group(text), public.join_group(text), public.group_code(uuid) from public, anon;
grant execute on function public.create_group(text), public.join_group(text), public.group_code(uuid) to authenticated;

-- Политики -----------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.photos enable row level security;

drop policy if exists "profiles: свой и друзей по группам" on public.profiles;
create policy "profiles: свой и друзей по группам" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select private.groupmate_ids()));
drop policy if exists "profiles: создать свой" on public.profiles;
create policy "profiles: создать свой" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "profiles: изменить свой" on public.profiles;
create policy "profiles: изменить свой" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "groups: видят участники" on public.groups;
create policy "groups: видят участники" on public.groups for select to authenticated
  using (id in (select private.my_group_ids()));
-- Столбец code закрыт от прямого чтения: его отдаёт только group_code() владельцу.
-- Сначала снимаем права на всю таблицу, потом выдаём только безопасные столбцы.
revoke select on public.groups from authenticated;
grant select (id, name, created_by, created_at) on public.groups to authenticated;

-- Гость без входа не должен видеть таблицы вовсе.
revoke all on public.profiles, public.groups, public.group_members, public.photos from anon;

drop policy if exists "members: видят участники группы" on public.group_members;
create policy "members: видят участники группы" on public.group_members for select to authenticated
  using (group_id in (select private.my_group_ids()));
drop policy if exists "members: выйти самому" on public.group_members;
create policy "members: выйти самому" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "photos: видят участники" on public.photos;
create policy "photos: видят участники" on public.photos for select to authenticated
  using (group_id in (select private.my_group_ids()));
drop policy if exists "photos: добавлять участникам" on public.photos;
create policy "photos: добавлять участникам" on public.photos for insert to authenticated
  with check (author_id = (select auth.uid()) and group_id in (select private.my_group_ids()));
drop policy if exists "photos: менять свои" on public.photos;
create policy "photos: менять свои" on public.photos for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
drop policy if exists "photos: удалять свои" on public.photos;
create policy "photos: удалять свои" on public.photos for delete to authenticated
  using (author_id = (select auth.uid()));

-- Хранилище файлов: закрытая корзина, путь вида «группа/автор/файл» ---------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-media', 'group-media', false, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "media: читать участникам группы" on storage.objects;
create policy "media: читать участникам группы" on storage.objects for select to authenticated
  using (bucket_id = 'group-media'
    and (storage.foldername(name))[1] in (select g::text from private.my_group_ids() g));

drop policy if exists "media: загружать в свою папку группы" on storage.objects;
create policy "media: загружать в свою папку группы" on storage.objects for insert to authenticated
  with check (bucket_id = 'group-media'
    and (storage.foldername(name))[1] in (select g::text from private.my_group_ids() g)
    and (storage.foldername(name))[2] = (select auth.uid())::text);

drop policy if exists "media: удалять свои файлы" on storage.objects;
create policy "media: удалять свои файлы" on storage.objects for delete to authenticated
  using (bucket_id = 'group-media' and (storage.foldername(name))[2] = (select auth.uid())::text);

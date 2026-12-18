-- =====================================================================
--  DROPPIT · Mensajes directos (DM) y servidores
--  Ejecutar UNA vez en Supabase → SQL Editor → New query → Run.
--  Se puede volver a ejecutar sin romper nada.
--
--  Supone que profiles.id es el id de WorkOS (texto) y que el token de
--  WorkOS llega a Supabase con el id del usuario en el claim "sub".
-- =====================================================================

-- Id del usuario que hace la consulta (viene del token de WorkOS)
create or replace function public.droppit_uid()
returns text language sql stable as $$ select auth.jwt() ->> 'sub' $$;

-- ---------- Tablas ----------
create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('dm', 'server')),
  name text check (name is null or char_length(name) between 1 and 40),
  owner_id text references public.profiles(id) on delete set null,
  dm_key text unique,                       -- "idA|idB" ordenado: evita DMs repetidos
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  content text check (content is null or char_length(content) <= 2000),
  media_url text,
  media_type text check (media_type is null or media_type in ('image', 'gif', 'video', 'audio')),
  post jsonb,        -- copia del post reenviado
  forwarded jsonb,   -- copia del mensaje reenviado
  reply_to uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists messages_chat_idx on public.messages (chat_id, created_at desc);

-- Apodos privados: cada persona le pone el nombre que quiera a sus contactos
create table if not exists public.contact_names (
  owner_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  contact_id text not null references public.profiles(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 40),
  primary key (owner_id, contact_id)
);

-- ---------- ¿Soy miembro de este chat? ----------
create or replace function public.droppit_is_member(c uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from chat_members where chat_id = c and user_id = droppit_uid());
$$;

-- ---------- Seguridad: cada quien solo ve sus chats ----------
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
alter table public.contact_names enable row level security;

drop policy if exists "chats: ver los míos" on public.chats;
create policy "chats: ver los míos" on public.chats for select using (droppit_is_member(id));
drop policy if exists "chats: el dueño renombra su servidor" on public.chats;
create policy "chats: el dueño renombra su servidor" on public.chats for update
  using (kind = 'server' and owner_id = droppit_uid()) with check (kind = 'server' and owner_id = droppit_uid());

drop policy if exists "miembros: ver los de mis chats" on public.chat_members;
create policy "miembros: ver los de mis chats" on public.chat_members for select using (droppit_is_member(chat_id));
drop policy if exists "miembros: salir de un chat" on public.chat_members;
create policy "miembros: salir de un chat" on public.chat_members for delete using (user_id = droppit_uid());

drop policy if exists "mensajes: leer en mis chats" on public.messages;
create policy "mensajes: leer en mis chats" on public.messages for select using (droppit_is_member(chat_id));
drop policy if exists "mensajes: escribir en mis chats" on public.messages;
create policy "mensajes: escribir en mis chats" on public.messages for insert
  with check (user_id = droppit_uid() and droppit_is_member(chat_id));
drop policy if exists "mensajes: borrar los míos" on public.messages;
create policy "mensajes: borrar los míos" on public.messages for delete using (user_id = droppit_uid());

drop policy if exists "apodos: solo los míos" on public.contact_names;
create policy "apodos: solo los míos" on public.contact_names for all
  using (owner_id = droppit_uid()) with check (owner_id = droppit_uid());

-- ---------- Al llegar un mensaje, el chat sube en la lista ----------
create or replace function public.droppit_touch_chat()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update chats set last_message_at = new.created_at where id = new.chat_id;
  return new;
end $$;
drop trigger if exists droppit_touch_chat on public.messages;
create trigger droppit_touch_chat after insert on public.messages
  for each row execute function public.droppit_touch_chat();

-- ---------- Abrir (o crear) un DM con otra persona ----------
create or replace function public.droppit_open_dm(other text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := droppit_uid(); k text; cid uuid;
begin
  if me is null then raise exception 'Inicia sesión'; end if;
  if other is null or other = me then raise exception 'Elige a otra persona'; end if;
  if not exists (select 1 from profiles where id = other) then raise exception 'Esa persona no existe'; end if;
  k := least(me, other) || '|' || greatest(me, other);
  insert into chats (kind, dm_key, owner_id) values ('dm', k, me) on conflict (dm_key) do nothing;
  select id into cid from chats where dm_key = k;
  insert into chat_members (chat_id, user_id) values (cid, me), (cid, other) on conflict do nothing;
  return cid;
end $$;

-- ---------- Crear un servidor con nombre y miembros ----------
create or replace function public.droppit_create_server(server_name text, member_ids text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := droppit_uid(); cid uuid;
begin
  if me is null then raise exception 'Inicia sesión'; end if;
  insert into chats (kind, name, owner_id) values ('server', left(trim(server_name), 40), me) returning id into cid;
  insert into chat_members (chat_id, user_id) values (cid, me);
  insert into chat_members (chat_id, user_id)
    select cid, p.id from profiles p where p.id = any (coalesce(member_ids, '{}')) and p.id <> me
    on conflict do nothing;
  return cid;
end $$;

-- ---------- Agregar personas a un servidor (cualquier miembro puede) ----------
create or replace function public.droppit_add_members(chat uuid, member_ids text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not droppit_is_member(chat) then raise exception 'No eres miembro de ese servidor'; end if;
  if (select kind from chats where id = chat) <> 'server' then raise exception 'Solo se pueden agregar personas a servidores'; end if;
  insert into chat_members (chat_id, user_id)
    select chat, p.id from profiles p where p.id = any (coalesce(member_ids, '{}'))
    on conflict do nothing;
end $$;

-- ---------- Tiempo real ----------
do $$
declare t text;
begin
  foreach t in array array['messages', 'chats', 'chat_members'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

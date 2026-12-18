-- =====================================================================
--  DROPPIT · Comentarios, notificaciones, reportes, bloqueos,
--  reacciones en el chat, comunidades nuevas y editar posts/mensajes.
--
--  Requiere haber ejecutado antes supabase/chat.sql (usa droppit_uid()).
--  Ejecutar UNA vez en Supabase → SQL Editor → New query → Run.
--  Se puede volver a ejecutar sin romper nada.
-- =====================================================================

-- ---------- Bloqueos (van primero: otras partes los usan) ----------
create table if not exists public.blocks (
  blocker_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  blocked_id text not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
drop policy if exists "bloqueos: solo los míos" on public.blocks;
create policy "bloqueos: solo los míos" on public.blocks for all
  using (blocker_id = droppit_uid()) with check (blocker_id = droppit_uid());

-- ¿Alguno de los dos bloqueó al otro?
create or replace function public.droppit_blocked(a text, b text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- No se puede abrir un DM con alguien bloqueado
create or replace function public.droppit_open_dm(other text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me text := droppit_uid(); k text; cid uuid;
begin
  if me is null then raise exception 'Inicia sesión'; end if;
  if other is null or other = me then raise exception 'Elige a otra persona'; end if;
  if not exists (select 1 from profiles where id = other) then raise exception 'Esa persona no existe'; end if;
  if droppit_blocked(me, other) then raise exception 'No puedes escribirle a esta persona'; end if;
  k := least(me, other) || '|' || greatest(me, other);
  insert into chats (kind, dm_key, owner_id) values ('dm', k, me) on conflict (dm_key) do nothing;
  select id into cid from chats where dm_key = k;
  insert into chat_members (chat_id, user_id) values (cid, me), (cid, other) on conflict do nothing;
  return cid;
end $$;

-- Tampoco se puede mandar un mensaje en un DM donde hay un bloqueo
create or replace function public.droppit_check_block()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from chats c join chat_members m on m.chat_id = c.id
             where c.id = new.chat_id and c.kind = 'dm' and m.user_id <> new.user_id
               and droppit_blocked(m.user_id, new.user_id)) then
    raise exception 'No puedes escribirle a esta persona';
  end if;
  return new;
end $$;
drop trigger if exists droppit_check_block on public.messages;
create trigger droppit_check_block before insert on public.messages
  for each row execute function public.droppit_check_block();

-- ---------- Editar posts y mensajes ----------
alter table public.posts add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists edited_at timestamptz;

drop policy if exists "posts: editar los míos" on public.posts;
create policy "posts: editar los míos" on public.posts for update
  using (user_id = droppit_uid()) with check (user_id = droppit_uid());

drop policy if exists "mensajes: editar los míos" on public.messages;
create policy "mensajes: editar los míos" on public.messages for update
  using (user_id = droppit_uid()) with check (user_id = droppit_uid() and droppit_is_member(chat_id));

-- ---------- Comentarios ----------
-- La base ya tenía una tabla "comments" vieja (sin respuestas ni edición).
-- Si está vacía, se cambia por la nueva. Si tiene comentarios, se conservan y se le agregan las columnas que faltan.
do $
begin
  if to_regclass('public.comments') is not null
     and not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'comments' and column_name = 'parent_id')
     and not exists (select 1 from public.comments) then
    drop table public.comments cascade;
  end if;
end $;
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id bigint not null references public.posts(id) on delete cascade,
  user_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,   -- respuesta a otro comentario
  content text not null check (char_length(content) between 1 and 2000),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
-- (solo si la tabla vieja tenía comentarios) columnas que le faltan
do $
declare idtype text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'comments' and column_name = 'parent_id') then
    select format_type(atttypid, atttypmod) into idtype from pg_attribute where attrelid = 'public.comments'::regclass and attname = 'id';
    execute format('alter table public.comments add column parent_id %s references public.comments(id) on delete cascade', idtype);
  end if;
end $;
alter table public.comments add column if not exists edited_at timestamptz;
create index if not exists comments_post_idx on public.comments (post_id, created_at);
alter table public.comments enable row level security;

drop policy if exists "comentarios: todos los ven" on public.comments;
create policy "comentarios: todos los ven" on public.comments for select using (true);
drop policy if exists "comentarios: escribir los míos" on public.comments;
create policy "comentarios: escribir los míos" on public.comments for insert with check (user_id = droppit_uid());
drop policy if exists "comentarios: editar los míos" on public.comments;
create policy "comentarios: editar los míos" on public.comments for update
  using (user_id = droppit_uid()) with check (user_id = droppit_uid());
-- Borra quien lo escribió o el dueño del post
drop policy if exists "comentarios: borrar" on public.comments;
create policy "comentarios: borrar" on public.comments for delete
  using (user_id = droppit_uid() or exists (select 1 from posts p where p.id = post_id and p.user_id = droppit_uid()));

-- ---------- Notificaciones ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.profiles(id) on delete cascade,   -- quien la recibe
  actor_id text references public.profiles(id) on delete cascade,           -- quien hizo algo
  kind text not null check (kind in ('comment', 'reply', 'follow')),
  post_id bigint references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
-- Cada quien ve y marca solo las suyas. Las crean los avisos automáticos de abajo.
drop policy if exists "notificaciones: ver las mías" on public.notifications;
create policy "notificaciones: ver las mías" on public.notifications for select using (user_id = droppit_uid());
drop policy if exists "notificaciones: marcar las mías" on public.notifications;
create policy "notificaciones: marcar las mías" on public.notifications for update
  using (user_id = droppit_uid()) with check (user_id = droppit_uid());
drop policy if exists "notificaciones: borrar las mías" on public.notifications;
create policy "notificaciones: borrar las mías" on public.notifications for delete using (user_id = droppit_uid());

-- Aviso cuando comentan tu post o responden tu comentario
create or replace function public.droppit_notify_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare post_owner text; parent_owner text;
begin
  select user_id into post_owner from posts where id = new.post_id;
  if new.parent_id is not null then
    select user_id into parent_owner from comments where id = new.parent_id;
    if parent_owner is not null and parent_owner <> new.user_id and not droppit_blocked(parent_owner, new.user_id) then
      insert into notifications (user_id, actor_id, kind, post_id, comment_id) values (parent_owner, new.user_id, 'reply', new.post_id, new.id);
    end if;
  end if;
  if post_owner is not null and post_owner <> new.user_id and post_owner is distinct from parent_owner
     and not droppit_blocked(post_owner, new.user_id) then
    insert into notifications (user_id, actor_id, kind, post_id, comment_id) values (post_owner, new.user_id, 'comment', new.post_id, new.id);
  end if;
  return new;
end $$;
drop trigger if exists droppit_notify_comment on public.comments;
create trigger droppit_notify_comment after insert on public.comments
  for each row execute function public.droppit_notify_comment();

-- Aviso cuando alguien te sigue (máximo uno al día por persona)
create or replace function public.droppit_notify_follow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.following_id <> new.follower_id and not droppit_blocked(new.following_id, new.follower_id)
     and not exists (select 1 from notifications where user_id = new.following_id and actor_id = new.follower_id
                     and kind = 'follow' and created_at > now() - interval '1 day') then
    insert into notifications (user_id, actor_id, kind) values (new.following_id, new.follower_id, 'follow');
  end if;
  return new;
end $$;
drop trigger if exists droppit_notify_follow on public.follows;
create trigger droppit_notify_follow after insert on public.follows
  for each row execute function public.droppit_notify_follow();

-- ---------- Reportes ----------
-- La persona reportada no los ve. Los revisa el equipo en el Table Editor de Supabase.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'message', 'user')),
  target_id text not null,
  reason text not null check (char_length(reason) between 1 and 60),
  details text check (details is null or char_length(details) <= 1000),
  snapshot jsonb,   -- copia de lo reportado, por si lo borran
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
drop policy if exists "reportes: crear los míos" on public.reports;
create policy "reportes: crear los míos" on public.reports for insert with check (reporter_id = droppit_uid());
drop policy if exists "reportes: ver los míos" on public.reports;
create policy "reportes: ver los míos" on public.reports for select using (reporter_id = droppit_uid());

-- ---------- Reacciones con emoji en los mensajes ----------
create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create or replace function public.droppit_msg_member(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select droppit_is_member((select chat_id from messages where id = mid));
$$;
alter table public.message_reactions enable row level security;
drop policy if exists "reacciones: ver en mis chats" on public.message_reactions;
create policy "reacciones: ver en mis chats" on public.message_reactions for select using (droppit_msg_member(message_id));
drop policy if exists "reacciones: poner las mías" on public.message_reactions;
create policy "reacciones: poner las mías" on public.message_reactions for insert
  with check (user_id = droppit_uid() and droppit_msg_member(message_id));
drop policy if exists "reacciones: quitar las mías" on public.message_reactions;
create policy "reacciones: quitar las mías" on public.message_reactions for delete using (user_id = droppit_uid());

-- ---------- Comunidades creadas por la gente ----------
create table if not exists public.communities (
  id text primary key check (id ~ '^[a-z0-9_]{3,21}$'),
  name text not null check (char_length(name) between 1 and 40),
  description text check (description is null or char_length(description) <= 300),
  owner_id text not null default public.droppit_uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.communities enable row level security;
drop policy if exists "comunidades: todos las ven" on public.communities;
create policy "comunidades: todos las ven" on public.communities for select using (true);
drop policy if exists "comunidades: crear" on public.communities;
create policy "comunidades: crear" on public.communities for insert with check (owner_id = droppit_uid());
drop policy if exists "comunidades: el dueño edita" on public.communities;
create policy "comunidades: el dueño edita" on public.communities for update
  using (owner_id = droppit_uid()) with check (owner_id = droppit_uid());
drop policy if exists "comunidades: el dueño borra" on public.communities;
create policy "comunidades: el dueño borra" on public.communities for delete using (owner_id = droppit_uid());

-- Si la tabla posts solo aceptaba una lista fija de comunidades, se quita esa regla
-- para que también se pueda publicar en las comunidades nuevas
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.posts'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%channel%'
  loop
    execute format('alter table public.posts drop constraint %I', r.conname);
  end loop;
end $$;

-- ---------- Tiempo real ----------
do $$
declare t text;
begin
  foreach t in array array['comments', 'notifications', 'message_reactions', 'communities', 'posts', 'messages'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

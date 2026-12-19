/* =====================================================================
   DROPPIT · Suelta tu gota, haz crecer el mar
   - Supabase (auth, base de datos, storage, realtime) si config.js tiene datos
   - Modo demo (localStorage + BroadcastChannel) si no
   ===================================================================== */
(() => {
'use strict';

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// Almacenamiento seguro: si el navegador lo bloquea, se guarda en memoria
function safeStorage(kind) {
  try { const s = window[kind]; s.setItem('__t', '1'); s.removeItem('__t'); return s; }
  catch {
    const mem = {};
    return { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  }
}
const LS = safeStorage('localStorage');
const SS = safeStorage('sessionStorage');
const IN_FRAME = (() => { try { return window.self !== window.top; } catch { return true; } })();

const CHANNELS = [
  { id: 'general', name: 'General' },
  { id: 'preguntas', name: 'Preguntas' },
  { id: 'tecnologia', name: 'Tecnología' },
  { id: 'gaming', name: 'Gaming' },
  { id: 'musica', name: 'Música' },
  { id: 'deportes', name: 'Deportes' },
  { id: 'cine', name: 'Cine y series' },
  { id: 'memes', name: 'Memes' },
  { id: 'futbol', name: 'Fútbol' },
  { id: 'anime', name: 'Anime y manga' },
  { id: 'programacion', name: 'Programación' },
  { id: 'ciencia', name: 'Ciencia' },
  { id: 'noticias', name: 'Noticias' },
  { id: 'arte', name: 'Arte y diseño' },
  { id: 'fotografia', name: 'Fotografía' },
  { id: 'libros', name: 'Libros' },
  { id: 'comida', name: 'Comida' },
  { id: 'viajes', name: 'Viajes' },
  { id: 'mascotas', name: 'Mascotas' },
  { id: 'fitness', name: 'Fitness' },
  { id: 'autos', name: 'Autos y motos' },
  { id: 'moda', name: 'Moda' },
  { id: 'estudio', name: 'Estudio' },
  { id: 'random', name: 'Random' },
];
// Archivos que se pueden adjuntar a un post
const MAX_MB = 50;
function mediaKind(file) {
  const t = file?.type || '', n = (file?.name || '').toLowerCase();
  if (t === 'image/gif' || n.endsWith('.gif')) return 'gif';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/') || n.endsWith('.mp3')) return 'audio';
  if (t.startsWith('video/') || /\.(mp4|mov|webm)$/.test(n)) return 'video';
  return null;
}
// Un mensaje con sticker es una imagen cuya dirección termina en #sticker (no hace falta cambiar la base de datos)
const STICKER_TAG = '#sticker';
const MEDIA_LABEL = { image: 'una imagen', gif: 'un GIF', audio: 'un audio', video: 'un video' };
const chan = (id) => CHANNELS.find((c) => c.id === id) || { id, name: id };
// Etiquetas de post: la píldora de color junto al título
const FLAIRS = [
  { id: 'discusion', name: 'Discusión', color: '#16a34a' },
  { id: 'social', name: 'Social', color: '#0891b2' },
  { id: 'pregunta', name: 'Pregunta', color: '#2f7bff' },
  { id: 'opinion', name: 'Opinión', color: '#6d28d9' },
  { id: 'humor', name: 'Humor', color: '#d97706' },
  { id: 'noticia', name: 'Noticia', color: '#dc2626' },
  { id: 'ayuda', name: 'Ayuda', color: '#db2777' },
  { id: 'arte', name: 'Arte', color: '#475569' },
];
const flairOf = (id) => FLAIRS.find((f) => f.id === id);
const COLORS = ['#2f7bff', '#1e3a8a', '#0d9488', '#16a34a', '#d97706', '#dc2626', '#6d28d9', '#475569'];
const COLOR_NAMES = { '#2f7bff': 'Azul', '#1e3a8a': 'Azul marino', '#0d9488': 'Verde azulado', '#16a34a': 'Verde', '#d97706': 'Ámbar', '#dc2626': 'Rojo', '#6d28d9': 'Violeta', '#475569': 'Gris pizarra' };
const randColor = () => COLORS[Math.floor(Math.random() * COLORS.length)];
const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const rtfEN = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
// Idioma elegido en el menú de idiomas (página y lector en voz alta)
const uiEN = () => document.documentElement.lang === 'en';
function timeAgo(iso) {
  const s = (new Date(iso) - Date.now()) / 1000;
  const abs = Math.abs(s);
  if (abs < 45) return uiEN() ? 'just now' : 'justo ahora';
  let unit = 'minute', div = 60;
  for (const [u, v] of [['minute', 60], ['hour', 3600], ['day', 86400], ['week', 604800], ['month', 2592000], ['year', 31536000]]) {
    if (abs >= v) { unit = u; div = v; }
  }
  return (uiEN() ? rtfEN : rtf).format(Math.round(s / div), unit);
}

async function resizeImage(file, max = 1280, quality = 0.85) {
  if (!file || file.type === 'image/gif') return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', quality));
}
const blobToDataURL = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });

function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), type === 'error' ? 5000 : 3000);
}
// Avatar: la gota del logo sobre el color que elige cada usuario
// Si la persona subió una foto, se muestra la foto recortada en círculo
// Con la persona activa, el avatar lleva el puntico verde (clase "online")
const avatarHTML = (u, cls = '') => `<span class="avatar ${cls} ${u?.id && state.online.has(u.id) ? 'online' : ''}" data-uid="${esc(u?.id || '')}" style="background:${esc(u?.color || '#2f7bff')}" title="u/${esc(u?.username || '')}">${u?.avatar_url
  ? `<img src="${esc(u.avatar_url)}" alt="" loading="lazy">`
  : '<svg viewBox="0 0 128 128" aria-hidden="true"><use href="#av"/></svg>'}</span>`;

// ---------- Apariencia (se guarda en el navegador y, con sesión, en tu cuenta) ----------
const ACCENTS = [
  { id: 'azul', name: 'Azul', a: '#2f7bff', b: '#7c5cff' },
  { id: 'violeta', name: 'Violeta', a: '#7c3aed', b: '#c026d3' },
  { id: 'rosa', name: 'Rosa', a: '#e11d74', b: '#f472b6' },
  { id: 'rojo', name: 'Rojo', a: '#dc2626', b: '#f97316' },
  { id: 'naranja', name: 'Naranja', a: '#ea580c', b: '#f59e0b' },
  { id: 'verde', name: 'Verde', a: '#16a34a', b: '#0d9488' },
  { id: 'turquesa', name: 'Turquesa', a: '#0891b2', b: '#2563eb' },
  { id: 'grafito', name: 'Grafito', a: '#475569', b: '#94a3b8' },
];
// presence: 'on' muestra a los demás que estás activo; 'off' te oculta
const DEFAULT_PREFS = { mode: 'system', accent: 'azul', bg: 'plain', text: 'md', corners: 'round', density: 'cozy', presence: 'on' };
const readPrefs = (p) => {
  const out = { ...DEFAULT_PREFS };
  for (const k of Object.keys(DEFAULT_PREFS)) if (typeof p?.[k] === 'string') out[k] = p[k];
  return out;
};
let prefs = (() => { try { return readPrefs(JSON.parse(LS.getItem('droppit-prefs') || '{}')); } catch { return readPrefs({}); } })();

function applyPrefs() {
  const r = document.documentElement;
  if (prefs.mode === 'light' || prefs.mode === 'dark') r.dataset.theme = prefs.mode; else delete r.dataset.theme;
  const ac = ACCENTS.find((a) => a.id === prefs.accent) || ACCENTS[0];
  r.style.setProperty('--accent', ac.a);
  r.style.setProperty('--accent-2', ac.b);
  r.dataset.bg = prefs.bg;
  r.dataset.corners = prefs.corners;
  r.dataset.density = prefs.density;
  document.body.style.zoom = { sm: '0.9', lg: '1.12' }[prefs.text] || '';
  $('meta[name="theme-color"]')?.setAttribute('content', ac.a);
  $$('.cz-seg[data-pref]').forEach((g) => $$('button', g).forEach((b) => b.classList.toggle('on', b.dataset.val === prefs[g.dataset.pref])));
  $$('.cz-accent').forEach((b) => b.classList.toggle('on', b.dataset.val === prefs.accent));
}
applyPrefs();

// =====================================================================
//  BACKEND: SUPABASE
// =====================================================================
// Inicio de sesión con WorkOS (AuthKit) + datos y tiempo real con Supabase.
// Supabase acepta el token de WorkOS como "third-party auth": el claim "sub" es el id del usuario.
const AUTHKIT_URL = 'https://cdn.jsdelivr.net/npm/@workos-inc/authkit-js@0.20.5/+esm';

async function createSupabaseBackend(cfg) {
  const { createClient } = await import(AUTHKIT_URL);
  const authkit = await createClient(cfg.WORKOS_CLIENT_ID, {
    redirectUri: location.origin + '/',
    // Guarda la sesión en este navegador: el sitio vive en *.vercel.app, sin dominio propio para la cookie de WorkOS
    devMode: true,
    onRedirectCallback: () => history.replaceState(null, '', location.pathname),
  });
  const token = async () => {
    if (!authkit.getUser()) return null;
    try { return await authkit.getAccessToken(); } catch { return null; }
  };
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { accessToken: token });
  const SELECT = '*, author:profiles!posts_user_id_fkey(id, username, display_name, color, avatar_url), likes(user_id, value)';
  // votes: { idDeUsuario: 1 | -1 }
  const norm = ({ likes, ...p }) => ({ ...p, votes: Object.fromEntries((likes || []).map((l) => [l.user_id, l.value ?? 1])) });
  const fail = (error) => { if (error) throw error; };

  // Crea el perfil público la primera vez que alguien entra con WorkOS
  async function ensureProfile(u) {
    const { data, error } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
    fail(error);
    if (data) return data;
    const base = (u.email.split('@')[0] || 'usuario').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9_.]/g, '').slice(0, 14).padEnd(3, '0');
    const name = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || base;
    for (let i = 0; i < 6; i++) {
      const username = i ? `${base}${Math.floor(100 + Math.random() * 900)}` : base;
      const res = await sb.from('profiles').insert({ id: u.id, username, display_name: name.slice(0, 40), color: randColor() }).select().single();
      if (!res.error) return res.data;
      if (res.error.code !== '23505') throw res.error; // 23505 = usuario repetido, prueba otro
    }
    throw new Error('No se pudo crear tu perfil. Intenta otra vez.');
  }

  const api = {
    mode: 'supabase',
    async currentUser() {
      const u = authkit.getUser();
      return u ? ensureProfile(u) : null;
    },
    async signUp() { await authkit.signUp(); },
    async signIn() { await authkit.signIn(); },
    async signOut() { authkit.signOut({ returnTo: location.origin + '/' }); },
    async listPosts() {
      const { data, error } = await sb.from('posts').select(SELECT).order('created_at', { ascending: false }).limit(200);
      fail(error); return data.map(norm);
    },
    async getPost(id) {
      const { data, error } = await sb.from('posts').select(SELECT).eq('id', id).single();
      fail(error); return norm(data);
    },
    async createPost({ title, content, channel, flair, file, user }) {
      let image_url = null, media_type = null;
      if (file) {
        media_type = mediaKind(file);
        // Las fotos se achican; GIF, audio y video se suben tal cual
        const blob = media_type === 'image' ? await resizeImage(file) : file;
        const ext = media_type === 'image' ? 'jpg' : media_type === 'gif' ? 'gif'
          : (file.name.split('.').pop() || (media_type === 'audio' ? 'mp3' : 'mp4')).toLowerCase();
        const type = blob.type || { gif: 'image/gif', audio: 'audio/mpeg', video: 'video/mp4' }[media_type] || 'image/jpeg';
        const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const up = await sb.storage.from('post-images').upload(path, blob, { contentType: type });
        fail(up.error);
        image_url = sb.storage.from('post-images').getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await sb.from('posts').insert({ title, content: content || null, channel, flair: flair || null, image_url, media_type, user_id: user.id }).select(SELECT).single();
      fail(error); return norm(data);
    },
    async deletePost(id) { fail((await sb.from('posts').delete().eq('id', id)).error); },
    async editPost(id, { title, content }) {
      const { data, error } = await sb.from('posts').update({ title, content: content || null, edited_at: new Date().toISOString() }).eq('id', id).select(SELECT).single();
      if (error?.code === 'PGRST116') throw new Error('No se pudo guardar. ¿Ya se ejecutó supabase/extras.sql?');
      fail(error); return norm(data);
    },
    async vote(postId, userId, value) {
      fail((await sb.from('likes').upsert({ post_id: postId, user_id: userId, value }, { onConflict: 'post_id,user_id' })).error);
    },
    async unvote(postId, userId) { fail((await sb.from('likes').delete().match({ post_id: postId, user_id: userId })).error); },
    async listFollowing(userId) {
      const { data, error } = await sb.from('follows').select('following_id').eq('follower_id', userId);
      fail(error); return data.map((r) => r.following_id);
    },
    async follow(me, other) {
      const { error } = await sb.from('follows').insert({ follower_id: me, following_id: other });
      if (error && error.code !== '23505') throw error;
    },
    async unfollow(me, other) { fail((await sb.from('follows').delete().match({ follower_id: me, following_id: other })).error); },
    async countFollowers(id) {
      const { count, error } = await sb.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', id);
      fail(error); return count || 0;
    },
    async updateProfile(id, changes) {
      const { data, error } = await sb.from('profiles').update(changes).eq('id', id).select().single();
      fail(error); return data;
    },
    async listProfiles() {
      const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: false }).limit(100);
      fail(error); return data;
    },
    async uploadAvatar(user, file) {
      const blob = file.type === 'image/gif' ? file : await resizeImage(file, 400, 0.88);
      const ext = blob.type === 'image/gif' ? 'gif' : 'jpg';
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      fail((await sb.storage.from('post-images').upload(path, blob, { contentType: blob.type || 'image/jpeg' })).error);
      return sb.storage.from('post-images').getPublicUrl(path).data.publicUrl;
    },
    subscribe(h) {
      token().then((t) => t && sb.realtime.setAuth(t)).catch(() => {});
      const ch = sb.channel('droppit-live')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, async ({ new: row }) => {
          try { h.onPost(await api.getPost(row.id)); } catch (e) { console.error(e); }
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'posts' }, ({ old }) => h.onPostDeleted(old.id))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'posts' }, async ({ new: row }) => {
          try { h.onPostEdited?.(await api.getPost(row.id)); } catch (e) { console.error(e); }
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'likes' }, ({ new: r }) => h.onVote(r.post_id, r.user_id, r.value ?? 1))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'likes' }, ({ new: r }) => h.onVote(r.post_id, r.user_id, r.value ?? 1))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'likes' }, ({ old }) => h.onVote(old.post_id, old.user_id, 0))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => h.onProfile?.())
        .subscribe((status) => h.onStatus(status));
      return () => sb.removeChannel(ch);
    },
  };
  return Object.assign(api, createSupabaseChat(sb, token), createSupabaseExtras(sb, token), {
    // Presencia en vivo: quién tiene Droppit abierto. No guarda nada en la base de datos.
    presence(onChange) {
      const ch = sb.channel('droppit-presence', { config: { presence: { key: uid() } } });
      let me = null, ready = false;
      ch.on('presence', { event: 'sync' }, () => {
        const ids = new Set();
        Object.values(ch.presenceState()).forEach((arr) => arr.forEach((p) => p.uid && ids.add(p.uid)));
        onChange(ids);
      }).subscribe((s) => { if (s === 'SUBSCRIBED') { ready = true; if (me) ch.track({ uid: me }); } });
      return {
        set(userId) { me = userId; if (!ready) return; userId ? ch.track({ uid: userId }) : ch.untrack(); },
        stop() { sb.removeChannel(ch); },
      };
    },
    // "Está escribiendo…": avisos en vivo que no se guardan en la base de datos
    typing(onTyping) {
      const ch = sb.channel('droppit-typing', { config: { broadcast: { self: false } } });
      ch.on('broadcast', { event: 'typing' }, ({ payload }) => payload && onTyping(payload)).subscribe();
      return {
        send(p) { ch.send({ type: 'broadcast', event: 'typing', payload: p }); },
        stop() { sb.removeChannel(ch); },
      };
    },
  });
}

// ---------- Mensajes y servidores (Supabase) ----------
// Las tablas se crean con supabase/chat.sql. Si aún no existen, chatReady() devuelve false.
function createSupabaseChat(sb, token) {
  const fail = (error) => { if (error) throw error; };
  const MSG = '*';
  const missing = (e) => !!e && (['42P01', 'PGRST205', 'PGRST202', 'PGRST200'].includes(e.code) || /does not exist|schema cache/i.test(e.message || ''));
  return {
    async chatReady() {
      const { error } = await sb.from('chats').select('id').limit(1);
      if (missing(error)) return false;
      fail(error); return true;
    },
    async listChats(me) {
      const { data, error } = await sb.from('chat_members')
        .select('chat:chats(id, kind, name, owner_id, created_at, last_message_at, members:chat_members(user_id))').eq('user_id', me);
      fail(error);
      return data.map((r) => r.chat).filter(Boolean).map((c) => ({ ...c, members: (c.members || []).map((m) => m.user_id) }));
    },
    async openDM(me, other) { const { data, error } = await sb.rpc('droppit_open_dm', { other }); fail(error); return data; },
    async createServer(me, name, memberIds) {
      const { data, error } = await sb.rpc('droppit_create_server', { server_name: name, member_ids: memberIds }); fail(error); return data;
    },
    async addMembers(chatId, memberIds) { fail((await sb.rpc('droppit_add_members', { chat: chatId, member_ids: memberIds })).error); },
    async renameChat(chatId, name) { fail((await sb.from('chats').update({ name }).eq('id', chatId)).error); },
    async leaveChat(chatId, me) { fail((await sb.from('chat_members').delete().match({ chat_id: chatId, user_id: me })).error); },
    async listMessages(chatId) {
      const { data, error } = await sb.from('messages').select(MSG).eq('chat_id', chatId).order('created_at', { ascending: false }).limit(200);
      fail(error); return data.reverse();
    },
    async sendMessage({ chatId, user, content, file, mediaUrl, mediaType, post, forwarded, replyTo }) {
      let media_url = mediaUrl || null, media_type = mediaType || null;
      if (file) {
        media_type = mediaKind(file);
        const blob = media_type === 'image' ? await resizeImage(file) : file;
        const ext = media_type === 'image' ? 'jpg' : media_type === 'gif' ? 'gif'
          : ((file.name || '').split('.').pop() || (media_type === 'audio' ? 'mp3' : 'mp4')).toLowerCase();
        const path = `${user.id}/chat/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const type = blob.type || { gif: 'image/gif', audio: 'audio/mpeg', video: 'video/mp4' }[media_type] || 'image/jpeg';
        fail((await sb.storage.from('post-images').upload(path, blob, { contentType: type })).error);
        media_url = sb.storage.from('post-images').getPublicUrl(path).data.publicUrl;
      }
      const row = { chat_id: chatId, user_id: user.id, content: content || null, media_url, media_type, post: post || null, forwarded: forwarded || null, reply_to: replyTo || null };
      const { data, error } = await sb.from('messages').insert(row).select(MSG).single();
      fail(error); return data;
    },
    async deleteMessage(id) { fail((await sb.from('messages').delete().eq('id', id)).error); },
    async editMessage(id, content) {
      const { data, error } = await sb.from('messages').update({ content, edited_at: new Date().toISOString() }).eq('id', id).select(MSG).single();
      if (error?.code === 'PGRST116') throw new Error('No se pudo guardar. ¿Ya se ejecutó supabase/extras.sql?');
      fail(error); return data;
    },
    // Sticker ya recortado (PNG/WebP con transparencia): se guarda tal cual, sin pasarlo a JPG
    async uploadSticker(user, blob) {
      const ext = blob.type === 'image/gif' ? 'gif' : blob.type === 'image/png' ? 'png' : 'webp';
      const path = `${user.id}/stickers/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      fail((await sb.storage.from('post-images').upload(path, blob, { contentType: blob.type || 'image/webp' })).error);
      return sb.storage.from('post-images').getPublicUrl(path).data.publicUrl;
    },
    async listContactNames(me) {
      const { data, error } = await sb.from('contact_names').select('contact_id, nickname').eq('owner_id', me);
      if (missing(error)) return {};
      fail(error); return Object.fromEntries(data.map((r) => [r.contact_id, r.nickname]));
    },
    async setContactName(me, contactId, nickname) {
      if (nickname) fail((await sb.from('contact_names').upsert({ owner_id: me, contact_id: contactId, nickname }, { onConflict: 'owner_id,contact_id' })).error);
      else fail((await sb.from('contact_names').delete().match({ owner_id: me, contact_id: contactId })).error);
    },
    subscribeChat(h) {
      token().then((t) => t && sb.realtime.setAuth(t)).catch(() => {});
      const ch = sb.channel('droppit-chat')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, ({ new: m }) => h.onMessage(m))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, ({ old }) => h.onMessageDeleted(old.id))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, ({ new: m }) => h.onMessageEdited(m))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, () => h.onChats())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_members' }, () => h.onChats())
        .subscribe();
      return () => sb.removeChannel(ch);
    },
  };
}

// ---------- Comentarios, notificaciones, reportes, bloqueos, reacciones y comunidades (Supabase) ----------
// Las tablas se crean con supabase/extras.sql. Si aún no existen, extrasReady() devuelve false.
function createSupabaseExtras(sb, token) {
  const fail = (error) => { if (error) throw error; };
  const missing = (e) => !!e && (['42P01', 'PGRST205', 'PGRST202', 'PGRST200'].includes(e.code) || /does not exist|schema cache/i.test(e.message || ''));
  const COMMENT = 'id, post_id, user_id, parent_id, content, media_url, media_type, created_at, edited_at';
  return {
    async extrasReady() {
      // notifications solo existe si ya se ejecutó supabase/extras.sql (comments ya existía de antes)
      const { error } = await sb.from('notifications').select('id').limit(1);
      if (missing(error)) return false;
      fail(error); return true;
    },
    async commentCounts() {
      const { data, error } = await sb.from('comments').select('post_id').limit(10000);
      fail(error);
      const out = {};
      data.forEach((r) => { out[r.post_id] = (out[r.post_id] || 0) + 1; });
      return out;
    },
    async listComments(postId) {
      const { data, error } = await sb.from('comments').select(COMMENT).eq('post_id', postId).order('created_at').limit(500);
      fail(error); return data;
    },
    async addComment({ postId, parentId, content, user, file }) {
      let media_url = null, media_type = null;
      if (file) {
        media_type = mediaKind(file);
        const blob = media_type === 'image' ? await resizeImage(file) : file;
        const ext = media_type === 'image' ? 'jpg' : media_type === 'gif' ? 'gif'
          : ((file.name || '').split('.').pop() || (media_type === 'audio' ? 'mp3' : 'mp4')).toLowerCase();
        const path = `${user.id}/comments/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const type = blob.type || { gif: 'image/gif', audio: 'audio/mpeg', video: 'video/mp4' }[media_type] || 'image/jpeg';
        fail((await sb.storage.from('post-images').upload(path, blob, { contentType: type })).error);
        media_url = sb.storage.from('post-images').getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await sb.from('comments').insert({ post_id: postId, parent_id: parentId || null, content: content || null, media_url, media_type, user_id: user.id }).select(COMMENT).single();
      fail(error); return data;
    },
    async editComment(id, content) {
      const { data, error } = await sb.from('comments').update({ content, edited_at: new Date().toISOString() }).eq('id', id).select(COMMENT).single();
      fail(error); return data;
    },
    async deleteComment(id) { fail((await sb.from('comments').delete().eq('id', id)).error); },
    async listNotifications(me) {
      const { data, error } = await sb.from('notifications').select('*').eq('user_id', me).order('created_at', { ascending: false }).limit(50);
      fail(error); return data;
    },
    async markNotificationsRead(me) {
      fail((await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', me).is('read_at', null)).error);
    },
    async listBlocks(me) {
      const { data, error } = await sb.from('blocks').select('blocked_id').eq('blocker_id', me);
      fail(error); return data.map((r) => r.blocked_id);
    },
    async block(me, other) {
      const { error } = await sb.from('blocks').insert({ blocker_id: me, blocked_id: other });
      if (error && error.code !== '23505') throw error;
    },
    async unblock(me, other) { fail((await sb.from('blocks').delete().match({ blocker_id: me, blocked_id: other })).error); },
    async report(r) {
      fail((await sb.from('reports').insert({ reporter_id: r.user.id, target_type: r.type, target_id: String(r.id), reason: r.reason, details: r.details || null, snapshot: r.snapshot || null })).error);
    },
    async listReactions(ids) {
      const out = [];
      for (let i = 0; i < ids.length; i += 80) {
        const { data, error } = await sb.from('message_reactions').select('message_id, user_id, emoji').in('message_id', ids.slice(i, i + 80));
        if (missing(error)) return [];
        fail(error); out.push(...data);
      }
      return out;
    },
    async react(messageId, user, emoji) {
      const { error } = await sb.from('message_reactions').insert({ message_id: messageId, user_id: user.id, emoji });
      if (error && error.code !== '23505') throw error;
    },
    async unreact(messageId, user, emoji) { fail((await sb.from('message_reactions').delete().match({ message_id: messageId, user_id: user.id, emoji })).error); },
    async listCommunities() {
      const { data, error } = await sb.from('communities').select('*').order('created_at');
      if (missing(error)) return [];
      fail(error); return data;
    },
    async createCommunity({ id, name, description, user }) {
      const { data, error } = await sb.from('communities').insert({ id, name, description: description || null, owner_id: user.id }).select().single();
      if (error?.code === '23505') throw new Error('Ya existe una comunidad con ese nombre.');
      fail(error); return data;
    },
    // Miembros de cada comunidad (tabla community_members)
    async listMembers() {
      const { data, error } = await sb.from('community_members').select('community_id, user_id').limit(20000);
      if (missing(error)) return [];
      fail(error); return data;
    },
    async joinCommunity(id, user) {
      const { error } = await sb.from('community_members').insert({ community_id: id, user_id: user.id });
      if (error && error.code !== '23505') throw error;
    },
    async leaveCommunity(id, user) { fail((await sb.from('community_members').delete().match({ community_id: id, user_id: user.id })).error); },
    subscribeExtras(me, h) {
      token().then((t) => t && sb.realtime.setAuth(t)).catch(() => {});
      let ch = sb.channel('droppit-extras')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'comments' }, ({ new: c }) => h.onComment(c, true))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'comments' }, ({ new: c }) => h.onComment(c, false))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'comments' }, ({ old }) => h.onCommentDeleted(old.id))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, ({ new: r }) => h.onReaction(r, true))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, ({ old }) => h.onReaction(old, false))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'communities' }, ({ new: c }) => h.onCommunity(c))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_members' }, ({ new: m }) => h.onMember(m, true))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'community_members' }, ({ old }) => h.onMember(old, false));
      if (me) ch = ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me}` }, ({ new: n }) => h.onNotification(n));
      ch.subscribe();
      return () => sb.removeChannel(ch);
    },
  };
}

// =====================================================================
//  BACKEND: DEMO (localStorage + BroadcastChannel entre pestañas)
// =====================================================================
function createDemoBackend() {
  const KEY = 'droppit-demo-v3';
  const SESSION = 'droppit-demo-session';
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('droppit-live') : null;
  let handlers = null;

  const save = (db) => {
    try { LS.setItem(KEY, JSON.stringify(db)); }
    catch { throw new Error('El almacenamiento del navegador está lleno. Borra algunos posts con imagen.'); }
  };
  const load = () => {
    try { const db = JSON.parse(LS.getItem(KEY)); if (db && db.users) return db; } catch { /* reinicia */ }
    const db = seed(); save(db); return db;
  };
  const hydrate = (db, p) => ({
    ...p,
    author: db.users.find((u) => u.id === p.user_id) || { id: p.user_id, username: 'desconocido', display_name: 'Desconocido', color: '#999' },
    votes: Object.fromEntries(db.likes.filter((l) => l.post_id === p.id).map((l) => [l.user_id, l.value ?? 1])),
  });
  function dispatch(evt) {
    if (!handlers) return;
    const db = load();
    if (evt.type === 'post') { const p = db.posts.find((x) => x.id === evt.id); if (p) handlers.onPost(hydrate(db, p)); }
    if (evt.type === 'post-deleted') handlers.onPostDeleted(evt.id);
    if (evt.type === 'post-edited') { const p = db.posts.find((x) => x.id === evt.id); if (p) handlers.onPostEdited?.(hydrate(db, p)); }
    if (evt.type === 'vote') handlers.onVote(evt.postId, evt.userId, evt.value);
    if (evt.type === 'profile') handlers.onProfile?.();
  }
  let chatHandlers = null;
  let extrasHandlers = null, extrasMe = null;
  function dispatchExtras(evt) {
    if (!extrasHandlers) return;
    const db = load();
    if (evt.type === 'comment' || evt.type === 'comment-edited') { const c = (db.comments || []).find((x) => x.id === evt.id); if (c) extrasHandlers.onComment(c, evt.type === 'comment'); }
    if (evt.type === 'comment-deleted') extrasHandlers.onCommentDeleted(evt.id);
    if (evt.type === 'notif') { const n = (db.notifications || []).find((x) => x.id === evt.id); if (n && n.user_id === extrasMe) extrasHandlers.onNotification(n); }
    if (evt.type === 'reaction') extrasHandlers.onReaction(evt.r, evt.on);
    if (evt.type === 'community') { const c = (db.communities || []).find((x) => x.id === evt.id); if (c) extrasHandlers.onCommunity(c); }
    if (evt.type === 'member') extrasHandlers.onMember(evt.m, evt.on);
  }
  // Crea una notificación (si no hay bloqueo entre los dos) y devuelve su id
  function notify(db, to, from, kind, postId = null, commentId = null) {
    if (!to || to === from || db.blocks.some((b) => (b.blocker_id === to && b.blocked_id === from) || (b.blocker_id === from && b.blocked_id === to))) return null;
    const n = { id: uid(), user_id: to, actor_id: from, kind, post_id: postId, comment_id: commentId, read_at: null, created_at: new Date().toISOString() };
    db.notifications.push(n);
    return n.id;
  }
  function dispatchChat(evt) {
    if (!chatHandlers) return;
    if (evt.type === 'message') { const m = (load().messages || []).find((x) => x.id === evt.id); if (m) chatHandlers.onMessage(m); }
    if (evt.type === 'message-deleted') chatHandlers.onMessageDeleted(evt.id);
    if (evt.type === 'message-edited') { const m = (load().messages || []).find((x) => x.id === evt.id); if (m) chatHandlers.onMessageEdited(m); }
    if (evt.type === 'chats') chatHandlers.onChats();
  }
  const emit = (evt) => { bc?.postMessage(evt); setTimeout(() => { dispatch(evt); dispatchChat(evt); dispatchExtras(evt); }, 0); };
  if (bc) bc.onmessage = (e) => { dispatch(e.data); dispatchChat(e.data); dispatchExtras(e.data); };

  function seed() {
    const now = Date.now(), min = 60000;
    const users = [
      { id: 'u-droppit', username: 'droppit', display_name: 'Equipo Droppit', color: '#2f7bff' },
      { id: 'u-luna', username: 'luna_codes', display_name: 'Luna', color: '#6d28d9' },
      { id: 'u-nico', username: 'nico.gg', display_name: 'Nico', color: '#0d9488' },
      { id: 'u-vale', username: 'vale.cine', display_name: 'Vale', color: '#d97706' },
    ].map((u) => ({ ...u, created_at: new Date(now - 30 * 86400000).toISOString() }));
    const posts = [
      { id: 1, user_id: 'u-droppit', channel: 'general', flair: 'social', title: 'Suelta tu gota, haz crecer el mar', content: 'Únete a comunidades, vota lo que te guste y sigue a la gente que te interesa. Prueba el botón "Escuchar" para oír cualquier post en voz alta.', created_at: now - 300 * min },
      { id: 2, user_id: 'u-luna', channel: 'tecnologia', flair: 'pregunta', title: '¿Qué lenguaje recomiendan para empezar a programar en 2026?', content: 'Estoy entre Python y JavaScript. Quiero hacer páginas web pero también algo de inteligencia artificial.', created_at: now - 180 * min },
      { id: 3, user_id: 'u-nico', channel: 'gaming', flair: 'arte', title: 'Por fin terminé mi primer juego indie', content: 'Lo hice en 3 meses con Godot. Es un plataformas corto, acepto críticas', created_at: now - 95 * min },
      { id: 4, user_id: 'u-vale', channel: 'cine', flair: 'discusion', title: 'Película que viste y no puedes dejar de pensar en ella', content: 'Yo empiezo: Interestelar. Cada vez que la veo encuentro algo nuevo.', created_at: now - 40 * min },
      { id: 5, user_id: 'u-nico', channel: 'preguntas', flair: 'discusion', title: '¿Cuál es el mejor consejo que les han dado?', content: null, created_at: now - 12 * min },
    ].map((p) => ({ ...p, image_url: null, created_at: new Date(p.created_at).toISOString() }));
    const likes = [[1, 'u-luna'], [1, 'u-nico'], [1, 'u-vale'], [2, 'u-nico'], [3, 'u-luna'], [3, 'u-vale'], [3, 'u-droppit'], [4, 'u-nico'], [5, 'u-vale']]
      .map(([post_id, user_id]) => ({ post_id, user_id, value: 1 }));
    const follows = [{ follower_id: 'u-luna', following_id: 'u-nico' }, { follower_id: 'u-nico', following_id: 'u-vale' }];
    return { users, posts, likes, follows };
  }

  return {
    mode: 'demo',
    async currentUser() {
      const id = SS.getItem(SESSION) || LS.getItem(SESSION);
      return id ? load().users.find((u) => u.id === id) || null : null;
    },
    async demoUsers() { return load().users; },
    async signUp({ username, displayName }) {
      const db = load();
      if (db.users.some((u) => u.username === username)) throw new Error('Ese usuario ya existe. Usa "Entrar".');
      const u = { id: uid(), username, display_name: displayName || username, color: randColor(), created_at: new Date().toISOString() };
      db.users.push(u); save(db);
      SS.setItem(SESSION, u.id); LS.setItem(SESSION, u.id);
      emit({ type: 'profile' });
      return u;
    },
    async signIn({ username }) {
      const u = load().users.find((x) => x.username === username);
      if (!u) throw new Error('No existe ese usuario. Crea una cuenta.');
      SS.setItem(SESSION, u.id); LS.setItem(SESSION, u.id);
      return u;
    },
    async signOut() { SS.removeItem(SESSION); LS.removeItem(SESSION); },
    async listPosts() {
      const db = load();
      return db.posts.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map((p) => hydrate(db, p));
    },
    async createPost({ title, content, channel, flair, file, user }) {
      const media_type = file ? mediaKind(file) : null;
      if (file && media_type !== 'image' && file.size > 3 * 1024 * 1024) throw new Error('En modo demo el archivo debe pesar menos de 3 MB.');
      const image_url = file ? await blobToDataURL(media_type === 'image' ? await resizeImage(file, 900, 0.72) : file) : null;
      const db = load();
      const p = { id: Date.now() * 10 + Math.floor(Math.random() * 10), user_id: user.id, title, content: content || null, channel, flair: flair || null, image_url, media_type, created_at: new Date().toISOString() };
      db.posts.push(p); save(db);
      emit({ type: 'post', id: p.id });
      return hydrate(db, p);
    },
    async deletePost(id) {
      const db = load();
      db.posts = db.posts.filter((p) => p.id !== id);
      db.likes = db.likes.filter((l) => l.post_id !== id);
      save(db); emit({ type: 'post-deleted', id });
    },
    async vote(postId, userId, value) {
      const db = load();
      db.likes = db.likes.filter((l) => !(l.post_id === postId && l.user_id === userId));
      db.likes.push({ post_id: postId, user_id: userId, value }); save(db);
      emit({ type: 'vote', postId, userId, value });
    },
    async unvote(postId, userId) {
      const db = load();
      db.likes = db.likes.filter((l) => !(l.post_id === postId && l.user_id === userId)); save(db);
      emit({ type: 'vote', postId, userId, value: 0 });
    },
    async listFollowing(userId) { return load().follows.filter((f) => f.follower_id === userId).map((f) => f.following_id); },
    async follow(me, other) {
      const db = xdb();
      if (!db.follows.some((f) => f.follower_id === me && f.following_id === other)) {
        db.follows.push({ follower_id: me, following_id: other });
        const nid = notify(db, other, me, 'follow');
        save(db);
        if (nid) emit({ type: 'notif', id: nid });
      }
    },
    async editPost(id, { title, content }) {
      const db = load();
      const p = db.posts.find((x) => x.id === id);
      if (!p) throw new Error('Ese post ya no existe.');
      Object.assign(p, { title, content: content || null, edited_at: new Date().toISOString() });
      save(db); emit({ type: 'post-edited', id });
      return hydrate(db, p);
    },
    async unfollow(me, other) {
      const db = load();
      db.follows = db.follows.filter((f) => !(f.follower_id === me && f.following_id === other)); save(db);
    },
    async countFollowers(id) { return load().follows.filter((f) => f.following_id === id).length; },
    async listProfiles() { return load().users; },
    async uploadAvatar(user, file) { return blobToDataURL(file.type === 'image/gif' && file.size < 1024 * 1024 ? file : await resizeImage(file, 256, 0.8)); },
    async updateProfile(id, changes) {
      const db = load();
      const u = db.users.find((x) => x.id === id);
      Object.assign(u, changes); save(db);
      emit({ type: 'profile' });
      return u;
    },
    subscribe(h) { handlers = h; setTimeout(() => h.onStatus('SUBSCRIBED'), 250); return () => { handlers = null; }; },

    // ---------- Mensajes y servidores (demo) ----------
    async chatReady() { return true; },
    async listChats(me) {
      const db = chatDB();
      return db.chats.filter((c) => db.chat_members.some((m) => m.chat_id === c.id && m.user_id === me))
        .map((c) => ({ ...c, members: db.chat_members.filter((m) => m.chat_id === c.id).map((m) => m.user_id) }));
    },
    async openDM(me, other) {
      const db = chatDB();
      const key = [me, other].sort().join('|');
      let c = db.chats.find((x) => x.dm_key === key);
      if (!c) {
        c = { id: uid(), kind: 'dm', name: null, owner_id: me, dm_key: key, created_at: new Date().toISOString(), last_message_at: new Date().toISOString() };
        db.chats.push(c);
        db.chat_members.push({ chat_id: c.id, user_id: me }, { chat_id: c.id, user_id: other });
        save(db); emit({ type: 'chats' });
      }
      return c.id;
    },
    async createServer(me, name, memberIds) {
      const db = chatDB();
      const now = new Date().toISOString();
      const c = { id: uid(), kind: 'server', name: name.trim().slice(0, 40), owner_id: me, dm_key: null, created_at: now, last_message_at: now };
      db.chats.push(c);
      [me, ...memberIds.filter((x) => x !== me)].forEach((u) => db.chat_members.push({ chat_id: c.id, user_id: u }));
      save(db); emit({ type: 'chats' });
      return c.id;
    },
    async addMembers(chatId, memberIds) {
      const db = chatDB();
      memberIds.forEach((u) => { if (!db.chat_members.some((m) => m.chat_id === chatId && m.user_id === u)) db.chat_members.push({ chat_id: chatId, user_id: u }); });
      save(db); emit({ type: 'chats' });
    },
    async renameChat(chatId, name) { const db = chatDB(); db.chats.find((c) => c.id === chatId).name = name; save(db); emit({ type: 'chats' }); },
    async leaveChat(chatId, me) { const db = chatDB(); db.chat_members = db.chat_members.filter((m) => !(m.chat_id === chatId && m.user_id === me)); save(db); emit({ type: 'chats' }); },
    async listMessages(chatId) { return chatDB().messages.filter((m) => m.chat_id === chatId).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); },
    async uploadSticker(user, blob) { return blobToDataURL(blob); },
    async sendMessage({ chatId, user, content, file, mediaUrl, mediaType, post, forwarded, replyTo }) {
      let media_url = mediaUrl || null, media_type = mediaType || null;
      if (file) {
        media_type = mediaKind(file);
        if (media_type !== 'image' && file.size > 3 * 1024 * 1024) throw new Error('En modo demo el archivo debe pesar menos de 3 MB.');
        media_url = await blobToDataURL(media_type === 'image' ? await resizeImage(file, 900, 0.72) : file);
      }
      const db = chatDB();
      const m = { id: uid(), chat_id: chatId, user_id: user.id, content: content || null, media_url, media_type, post: post || null, forwarded: forwarded || null, reply_to: replyTo || null, created_at: new Date().toISOString() };
      db.messages.push(m);
      const c = db.chats.find((x) => x.id === chatId); if (c) c.last_message_at = m.created_at;
      save(db); emit({ type: 'message', id: m.id });
      return m;
    },
    async deleteMessage(id) { const db = chatDB(); db.messages = db.messages.filter((m) => m.id !== id); save(db); emit({ type: 'message-deleted', id }); },
    async editMessage(id, content) {
      const db = chatDB();
      const m = db.messages.find((x) => x.id === id);
      if (!m) throw new Error('Ese mensaje ya no existe.');
      Object.assign(m, { content, edited_at: new Date().toISOString() });
      save(db); emit({ type: 'message-edited', id });
      return m;
    },
    async listContactNames(me) { return Object.fromEntries(chatDB().contact_names.filter((n) => n.owner_id === me).map((n) => [n.contact_id, n.nickname])); },
    async setContactName(me, contactId, nickname) {
      const db = chatDB();
      db.contact_names = db.contact_names.filter((n) => !(n.owner_id === me && n.contact_id === contactId));
      if (nickname) db.contact_names.push({ owner_id: me, contact_id: contactId, nickname });
      save(db);
    },
    subscribeChat(h) { chatHandlers = h; return () => { chatHandlers = null; }; },

    // ---------- Comentarios, notificaciones y demás (demo) ----------
    async extrasReady() { return true; },
    async commentCounts() { const out = {}; xdb().comments.forEach((c) => { out[c.post_id] = (out[c.post_id] || 0) + 1; }); return out; },
    async listComments(postId) { return xdb().comments.filter((c) => String(c.post_id) === String(postId)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); },
    async addComment({ postId, parentId, content, user, file }) {
      let media_url = null, media_type = null;
      if (file) { media_type = mediaKind(file); media_url = await blobToDataURL(media_type === 'image' ? await resizeImage(file, 900, 0.72) : file); }
      const db = xdb();
      const c = { id: uid(), post_id: postId, user_id: user.id, parent_id: parentId || null, content: content || null, media_url, media_type, created_at: new Date().toISOString(), edited_at: null };
      db.comments.push(c);
      const post = db.posts.find((p) => p.id === postId);
      const parent = parentId && db.comments.find((x) => x.id === parentId);
      const ids = [];
      if (parent) ids.push(notify(db, parent.user_id, user.id, 'reply', postId, c.id));
      if (post && post.user_id !== parent?.user_id) ids.push(notify(db, post.user_id, user.id, 'comment', postId, c.id));
      save(db);
      emit({ type: 'comment', id: c.id });
      ids.filter(Boolean).forEach((id) => emit({ type: 'notif', id }));
      return c;
    },
    async editComment(id, content) {
      const db = xdb();
      const c = db.comments.find((x) => x.id === id);
      if (!c) throw new Error('Ese comentario ya no existe.');
      Object.assign(c, { content, edited_at: new Date().toISOString() });
      save(db); emit({ type: 'comment-edited', id });
      return c;
    },
    async deleteComment(id) {
      const db = xdb();
      const gone = new Set([id]);
      let grew = true;
      while (grew) { grew = false; db.comments.forEach((c) => { if (c.parent_id && gone.has(c.parent_id) && !gone.has(c.id)) { gone.add(c.id); grew = true; } }); }
      db.comments = db.comments.filter((c) => !gone.has(c.id));
      save(db); gone.forEach((x) => emit({ type: 'comment-deleted', id: x }));
    },
    async listNotifications(me) { return xdb().notifications.filter((n) => n.user_id === me).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 50); },
    async markNotificationsRead(me) { const db = xdb(); const now = new Date().toISOString(); db.notifications.forEach((n) => { if (n.user_id === me && !n.read_at) n.read_at = now; }); save(db); },
    async listBlocks(me) { return xdb().blocks.filter((b) => b.blocker_id === me).map((b) => b.blocked_id); },
    async block(me, other) { const db = xdb(); if (!db.blocks.some((b) => b.blocker_id === me && b.blocked_id === other)) { db.blocks.push({ blocker_id: me, blocked_id: other }); save(db); } },
    async unblock(me, other) { const db = xdb(); db.blocks = db.blocks.filter((b) => !(b.blocker_id === me && b.blocked_id === other)); save(db); },
    async report(r) { const db = xdb(); db.reports.push({ id: uid(), reporter_id: r.user.id, target_type: r.type, target_id: String(r.id), reason: r.reason, details: r.details || null, snapshot: r.snapshot || null, created_at: new Date().toISOString() }); save(db); },
    async listReactions(ids) { const set = new Set(ids); return xdb().reactions.filter((r) => set.has(r.message_id)); },
    async react(messageId, user, emoji) {
      const db = xdb();
      if (!db.reactions.some((r) => r.message_id === messageId && r.user_id === user.id && r.emoji === emoji)) db.reactions.push({ message_id: messageId, user_id: user.id, emoji });
      save(db); emit({ type: 'reaction', r: { message_id: messageId, user_id: user.id, emoji }, on: true });
    },
    async unreact(messageId, user, emoji) {
      const db = xdb();
      db.reactions = db.reactions.filter((r) => !(r.message_id === messageId && r.user_id === user.id && r.emoji === emoji));
      save(db); emit({ type: 'reaction', r: { message_id: messageId, user_id: user.id, emoji }, on: false });
    },
    async listCommunities() { return xdb().communities; },
    async createCommunity({ id, name, description, user }) {
      const db = xdb();
      if (db.communities.some((c) => c.id === id)) throw new Error('Ya existe una comunidad con ese nombre.');
      const c = { id, name, description: description || null, owner_id: user.id, created_at: new Date().toISOString() };
      db.communities.push(c); save(db); emit({ type: 'community', id });
      return c;
    },
    async listMembers() { return xdb().members; },
    async joinCommunity(id, user) {
      const db = xdb();
      if (!db.members.some((m) => m.community_id === id && m.user_id === user.id)) { db.members.push({ community_id: id, user_id: user.id }); save(db); }
      emit({ type: 'member', m: { community_id: id, user_id: user.id }, on: true });
    },
    async leaveCommunity(id, user) {
      const db = xdb();
      db.members = db.members.filter((m) => !(m.community_id === id && m.user_id === user.id)); save(db);
      emit({ type: 'member', m: { community_id: id, user_id: user.id }, on: false });
    },
    subscribeExtras(me, h) { extrasHandlers = h; extrasMe = me; return () => { extrasHandlers = null; }; },

    // Presencia en modo demo: cada pestaña avisa a las demás que sigue abierta
    presence(onChange) {
      const pc = 'BroadcastChannel' in window ? new BroadcastChannel('droppit-presence') : null;
      const seen = new Map();
      let me = null;
      const report = () => {
        const now = Date.now();
        const ids = new Set([...seen].filter(([, t]) => now - t < 25000).map(([id]) => id));
        if (me) ids.add(me);
        onChange(ids);
      };
      const beat = () => { if (me) pc?.postMessage({ type: 'here', id: me }); report(); };
      const bye = () => { if (me) pc?.postMessage({ type: 'bye', id: me }); };
      if (pc) pc.onmessage = ({ data: d }) => {
        if (d.type === 'here') seen.set(d.id, Date.now());
        if (d.type === 'bye') seen.delete(d.id);
        if (d.type === 'ping') { if (me) pc.postMessage({ type: 'here', id: me }); return; }
        report();
      };
      const iv = setInterval(beat, 10000);
      addEventListener('pagehide', bye);
      pc?.postMessage({ type: 'ping' });
      return {
        set(id) { if (me && me !== id) bye(); me = id; beat(); },
        stop() { bye(); clearInterval(iv); removeEventListener('pagehide', bye); pc?.close(); },
      };
    },
    // "Está escribiendo…" en modo demo: entre pestañas del mismo navegador
    typing(onTyping) {
      const tc = 'BroadcastChannel' in window ? new BroadcastChannel('droppit-typing') : null;
      if (tc) tc.onmessage = ({ data }) => data && onTyping(data);
      return { send(p) { tc?.postMessage(p); }, stop() { tc?.close(); } };
    },
  };

  // Comentarios y demás dentro de la base demo; la primera vez agrega unos comentarios de ejemplo
  function xdb() {
    const db = load();
    if (!db.comments) {
      const now = Date.now(), min = 60000;
      const c1 = { id: uid(), post_id: 2, user_id: 'u-nico', parent_id: null, content: 'Python para empezar, sin duda. Es más fácil de leer y sirve para inteligencia artificial.', created_at: new Date(now - 150 * min).toISOString(), edited_at: null };
      const c2 = { id: uid(), post_id: 2, user_id: 'u-vale', parent_id: c1.id, content: 'Yo empecé con JavaScript y también me fue bien, pero estoy de acuerdo 👌', created_at: new Date(now - 120 * min).toISOString(), edited_at: null };
      const c3 = { id: uid(), post_id: 3, user_id: 'u-luna', parent_id: null, content: '¡Qué chévere! ¿Tienes un enlace para jugarlo?', created_at: new Date(now - 60 * min).toISOString(), edited_at: null };
      db.comments = [c1, c2, c3];
    }
    const fresh = !db.notifications;
    db.notifications ||= []; db.blocks ||= []; db.reports ||= []; db.reactions ||= []; db.communities ||= []; db.members ||= [];
    if (fresh) save(db); // los comentarios de ejemplo deben quedar guardados con su id
    return db;
  }

  // Tablas del chat dentro de la base demo; la primera vez crea un servidor de bienvenida
  function chatDB() {
    const db = load();
    if (!db.chats) {
      const now = Date.now();
      const sid = 'chat-bienvenida';
      db.chats = [{ id: sid, kind: 'server', name: 'Bienvenida', owner_id: 'u-droppit', dm_key: null, created_at: new Date(now - 3600000).toISOString(), last_message_at: new Date(now - 600000).toISOString() }];
      db.chat_members = db.users.map((u) => ({ chat_id: sid, user_id: u.id }));
      db.messages = [
        { id: uid(), chat_id: sid, user_id: 'u-droppit', content: '¡Bienvenidos al primer servidor de Droppit! Aquí pueden hablar en grupo, mandar GIFs y reenviar posts.', created_at: new Date(now - 900000).toISOString() },
        { id: uid(), chat_id: sid, user_id: 'u-luna', content: 'Holaaa 👋 ¿alguien ya probó arrastrar una imagen desde otra pestaña?', created_at: new Date(now - 600000).toISOString() },
      ];
      db.contact_names = [];
      save(db);
    }
    db.chat_members ||= []; db.messages ||= []; db.contact_names ||= [];
    return db;
  }
}

// =====================================================================
//  AUDIO: lectura en voz alta (Web Speech API)
// =====================================================================
const TTS_OK = 'speechSynthesis' in window;
let speakToken = 0;
function pickVoice() {
  const v = TTS_OK ? speechSynthesis.getVoices() : [];
  if (uiEN()) return v.find((x) => /^en[-_](US|GB)/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) || null;
  return v.find((x) => /^es[-_](CO|419|MX|US)/i.test(x.lang)) || v.find((x) => /^es/i.test(x.lang)) || null;
}
if (TTS_OK) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; }

function chunkText(text, max = 180) {
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+/);
  const out = []; let cur = '';
  for (const s of sentences) {
    if ((cur + ' ' + s).trim().length <= max) { cur = (cur + ' ' + s).trim(); continue; }
    if (cur) out.push(cur);
    if (s.length <= max) { cur = s; continue; }
    cur = '';
    for (const w of s.split(' ')) {
      if ((cur + ' ' + w).trim().length > max) { out.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}
function stopSpeech() { speakToken++; if (TTS_OK) speechSynthesis.cancel(); }
function speak(text, rate, onDone) {
  stopSpeech();
  const tok = speakToken;
  const chunks = chunkText(text);
  const voice = pickVoice();
  let i = 0;
  const next = () => {
    if (tok !== speakToken) return;
    if (i >= chunks.length) return onDone?.();
    const u = new SpeechSynthesisUtterance(chunks[i++]);
    u.lang = voice?.lang || (uiEN() ? 'en-US' : 'es-ES');
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onend = next;
    u.onerror = (e) => {
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      if (e.error === 'not-allowed') { player.stop(); toast('El navegador bloqueó el audio. Toca "Escuchar" otra vez.', 'error'); return; }
      next();
    };
    speechSynthesis.speak(u);
  };
  next();
}
function postToSpeech(p) {
  const clean = (p.content || '')
    .replace(/https?:\/\/\S+/g, 'un enlace')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '')
    .trim();
  const title = (p.title || '').replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim();
  const end = (s) => (s && !/[.!?…]$/.test(s) ? s + '.' : s);
  const n = score(p);
  return [
    `En ${chan(p.channel).name}, ${p.author.display_name} publicó ${timeAgo(p.created_at)}:`,
    end(title),
    end(clean),
    p.image_url ? `Incluye ${MEDIA_LABEL[p.media_type || 'image']}.` : '',
    n === 0 ? 'Su puntaje es cero.' : n === 1 ? 'Tiene un punto.' : `Tiene ${n} puntos.`,
  ].filter(Boolean).join(' ');
}

const player = {
  queue: [], i: 0, playing: false,
  rate: Number(LS.getItem('droppit-rate')) || 1,
  start(ids, idx = 0) {
    if (!TTS_OK) return toast('Tu navegador no soporta lectura en voz alta.', 'error');
    if (!ids.length) return toast('No hay posts para escuchar.');
    this.queue = ids; this.i = idx; this.playing = true;
    $('#player').hidden = false;
    this.playCurrent();
  },
  playCurrent() {
    const p = state.posts.find((x) => x.id === this.queue[this.i]);
    if (!p) return this.next();
    this.playing = true;
    state.speakingId = p.id;
    markSpeaking(this.queue.length > 1);
    this.renderBar(p);
    speak(postToSpeech(p), this.rate, () => this.next());
  },
  next() { if (this.i < this.queue.length - 1) { this.i++; this.playCurrent(); } else this.finish(); },
  prev() { this.i = Math.max(0, this.i - 1); this.playCurrent(); },
  toggle() {
    if (this.playing) { this.playing = false; stopSpeech(); this.renderBar(); }
    else this.playCurrent();
  },
  finish() { this.stop(); toast('Terminaste de escuchar.'); },
  stop() {
    stopSpeech(); this.playing = false; this.queue = []; state.speakingId = null;
    markSpeaking(false); $('#player').hidden = true;
  },
  enqueue(id) {
    if (this.playing && this.queue.length) this.queue.splice(this.i + 1, 0, id);
    else this.start([id]);
  },
  setRate(r) {
    this.rate = r; LS.setItem('droppit-rate', r);
    $('#rate').value = String(r); $('#rate-side').value = String(r);
    if (this.playing) this.playCurrent();
  },
  renderBar(p = state.posts.find((x) => x.id === this.queue[this.i])) {
    if (!p) return;
    $('#player-avatar').outerHTML = avatarHTML(p.author).replace('class="avatar ', 'id="player-avatar" class="avatar ');
    $('#player-title').textContent = p.title || p.content || 'Post';
    $('#player-sub').textContent = (this.queue.length > 1 ? `Post ${this.i + 1} de ${this.queue.length} · ` : '') + `d/${p.channel} · u/${p.author.username}`;
    $('#player').classList.toggle('paused', !this.playing);
    $('[data-player="toggle"] use').setAttribute('href', this.playing ? '#i-pause' : '#i-play');
  },
};

function markSpeaking(scroll) {
  $$('.post.speaking').forEach((el) => el.classList.remove('speaking'));
  $$('.post-actions .listen.on').forEach((el) => el.classList.remove('on'));
  if (!state.speakingId) return;
  const el = $(`.post[data-id="${state.speakingId}"]`);
  if (!el) return;
  el.classList.add('speaking');
  $('.listen', el)?.classList.add('on');
  if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// =====================================================================
//  ESTADO + RENDER
// =====================================================================
const CFG = window.DROPPIT_CONFIG || {};
// Con ?demo en la dirección se usa el modo demo (datos solo en este navegador), útil para probar sin tocar la base real
const FORCE_DEMO = new URLSearchParams(location.search).has('demo');
const USE_SUPABASE = !FORCE_DEMO && !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && CFG.WORKOS_CLIENT_ID && window.supabase);
let api = null; // se crea en init(): el backend de Supabase espera a que cargue WorkOS

const state = {
  user: null, posts: [], following: new Set(), profiles: [],
  view: 'all', channel: null, author: null, flair: null, sort: 'new', query: '',
  fresh: new Set(), speakingId: null, file: null, authTab: 'login',
  autoRead: LS.getItem('droppit-autoread') === '1',
  // Mensajes: chats (DMs y servidores), apodos de contactos, chat abierto y mensajes cargados
  chat: { ready: null, chats: [], names: {}, active: null, msgs: {}, unread: {}, reply: null, file: null, filter: '' },
  online: new Set(), // ids de las personas activas ahora
  postId: null, // con view 'post': el post abierto en su propia página
};
// Comentarios, bloqueos, notificaciones y reacciones (supabase/extras.sql)
const xs = {
  ready: null, counts: {}, comments: {}, replyTo: null, editComment: null, focusComment: null,
  blocked: new Set(), notifs: [], reactions: {}, editingPost: null,
  members: {}, // id de comunidad → Set con los usuarios que se unieron
};
// ---------- Unirse a comunidades ----------
const membersOf = (id) => (xs.members[id] ||= new Set());
const isMember = (id) => !!state.user && membersOf(id).has(state.user.id);
const memberCount = (id) => membersOf(id).size;
const membersLabel = (n) => `${n} miembro${n === 1 ? '' : 's'}`;
function setMember(id, uid, on) { if (on) membersOf(id).add(uid); else membersOf(id).delete(uid); }
async function toggleJoin(id, btn) {
  if (!requireLogin('Inicia sesión para unirte a comunidades.')) return;
  if (!needExtras()) return;
  const on = !isMember(id);
  setMember(id, state.user.id, on); renderNav(); renderCommunityBanner();
  if (btn?.isConnected) btn.disabled = true;
  try {
    await (on ? api.joinCommunity(id, state.user) : api.leaveCommunity(id, state.user));
    toast(on ? `Te uniste a d/${id}` : `Saliste de d/${id}`);
  } catch (e) {
    setMember(id, state.user.id, !on); renderNav(); renderCommunityBanner();
    toast('No se pudo cambiar: ' + e.message, 'error');
  }
}
let unsubscribe = null;

// Puntaje = votos arriba − votos abajo
const score = (p) => Object.values(p.votes || {}).reduce((s, v) => s + v, 0);
const myVote = (p) => (state.user ? p.votes?.[state.user.id] || 0 : 0);
const fmtScore = (n) => (Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('es', { maximumFractionDigits: 1 }) + ' mil' : String(n));

function visiblePosts() {
  let list = state.posts.filter((p) => !isBlocked(p.user_id));
  if (state.view === 'following') list = list.filter((p) => state.following.has(p.user_id) || p.user_id === state.user?.id);
  if (state.channel) list = list.filter((p) => p.channel === state.channel);
  if (state.author) list = list.filter((p) => p.user_id === state.author);
  if (state.flair) list = list.filter((p) => p.flair === state.flair);
  if (state.query) {
    const q = state.query.toLowerCase();
    list = list.filter((p) => `${p.title || ''} ${p.content || ''}`.toLowerCase().includes(q) || p.author.username.includes(q) || p.author.display_name.toLowerCase().includes(q));
  }
  if (state.sort === 'top' || state.view === 'popular') list = [...list].sort((a, b) => score(b) - score(a) || new Date(b.created_at) - new Date(a.created_at));
  return list;
}

function followBtn(userId) {
  if (state.user && userId === state.user.id) return '';
  const f = state.following.has(userId);
  return `<button class="follow-btn ${f ? 'following' : ''}" data-act="follow" data-uid="${esc(userId)}">${f ? 'Siguiendo' : 'Seguir'}</button>`;
}

function voteHTML(p) {
  const v = myVote(p);
  return `<button class="like-btn up ${v === 1 ? 'voted' : ''}" data-act="vote" data-dir="1" aria-pressed="${v === 1}" aria-label="Votar a favor" title="Votar a favor"><svg><use href="#i-up"/></svg></button>
    <span class="count">${fmtScore(score(p))}</span>
    <button class="like-btn down ${v === -1 ? 'voted' : ''}" data-act="vote" data-dir="-1" aria-pressed="${v === -1}" aria-label="Votar en contra" title="Votar en contra"><svg><use href="#i-down"/></svg></button>`;
}
const voteClass = (p) => ({ 1: 'up', '-1': 'down' }[myVote(p)] || '');

// Imagen, GIF, audio o video debajo del texto del post
function mediaHTML(p) {
  if (!p.image_url) return '';
  const src = esc(p.image_url), by = esc(p.author.username);
  const kind = p.media_type || 'image';
  if (kind === 'video') return `<video class="post-video" src="${src}" controls playsinline preload="metadata" aria-label="Video publicado por u/${by}"></video>`;
  if (kind === 'audio') return `<div class="post-audio"><span class="audio-tag">Audio</span><audio src="${src}" controls preload="metadata" aria-label="Audio publicado por u/${by}"></audio></div>`;
  return `<div class="media-wrap"><img class="post-img" src="${src}" alt="${kind === 'gif' ? 'GIF' : 'Imagen'} publicado por u/${by}" loading="lazy" data-act="zoom"/>${kind === 'gif' ? '<span class="gif-tag">GIF</span>' : ''}</div>`;
}

function postHTML(p) {
  const c = chan(p.channel);
  const mine = !!state.user && p.user_id === state.user.id;
  return `<article id="post-${p.id}" class="post ${state.fresh.has(p.id) ? 'fresh' : ''} ${state.speakingId === p.id ? 'speaking' : ''}" data-id="${p.id}">
    <div class="post-body">
      <header class="post-meta">
        <span class="comm-icon">${esc(c.name[0])}</span>
        <button class="comm" data-act="channel" data-ch="${esc(p.channel)}">d/${esc(p.channel)}</button>
        <span class="dot">·</span>
        <button class="by" data-act="author" data-uid="${esc(p.user_id)}">u/${esc(p.author.username)}</button>
        <span class="dot">·</span><time datetime="${esc(p.created_at)}" title="${esc(new Date(p.created_at).toLocaleString('es'))}">${timeAgo(p.created_at)}</time>${p.edited_at ? '<small class="edited" title="Editado">(editado)</small>' : ''}
        ${followBtn(p.user_id)}
      </header>
      ${xs.editingPost === p.id ? postEditHTML(p) : `
      ${p.title ? `<h2 class="post-title">${linkify(p.title)}</h2>` : ''}
      ${flairOf(p.flair) ? `<button class="flair" data-act="flair" data-flair="${esc(p.flair)}" style="--flair:${flairOf(p.flair).color}" title="Ver posts con esta etiqueta">${esc(flairOf(p.flair).name)}</button>` : ''}
      ${p.content ? `<p class="post-text">${linkify(p.content)}</p>` : ''}`}
      ${mediaHTML(p) || linkPreviewHTML(`${p.title || ''} ${p.content || ''}`)}
      <footer class="post-actions">
        <div class="vote ${voteClass(p)}">${voteHTML(p)}</div>
        <button class="cmt" data-act="comments" title="Ver y escribir comentarios"><svg><use href="#i-comment"/></svg> <span>${commentLabel(p)}</span></button>
        <button class="share" data-act="share"><svg><use href="#i-share"/></svg> Compartir</button>
        <button class="fwd" data-act="forward" title="Enviar a un DM o servidor"><svg><use href="#i-forward"/></svg> Reenviar</button>
        <button class="listen ${state.speakingId === p.id ? 'on' : ''}" data-act="listen"><svg><use href="#i-speaker"/></svg> Escuchar</button>
        ${mine ? `<button class="edit" data-act="edit"><svg><use href="#i-edit"/></svg> Editar</button><button class="del" data-act="delete"><svg><use href="#i-trash"/></svg> Borrar</button>` : ''}
        ${state.user && !mine ? '<button class="report" data-act="report" title="Reportar" aria-label="Reportar"><svg><use href="#i-flag"/></svg></button>' : ''}
      </footer>
    </div>
  </article>`;
}

function renderFeed() { keepDrafts(renderFeedNow); }
function renderFeedNow() {
  const feed = $('#feed');
  if (state.view === 'post') { feed.innerHTML = postPageHTML(); $('#feed-title').textContent = 'Post'; return; }
  const list = visiblePosts();
  if (!list.length) {
    const msg = state.view === 'following' && !state.following.size
      ? 'Aún no sigues a nadie. Busca gente en “Personas para seguir”.'
      : state.query ? 'Nada coincide con tu búsqueda.' : 'Todavía no hay posts aquí. ¡Sé el primero!';
    feed.innerHTML = `<div class="empty card"><p>${esc(msg)}</p></div>`;
  } else {
    feed.innerHTML = list.map(postHTML).join('');
  }
  const parts = [{ following: 'Siguiendo', popular: 'Popular' }[state.view] || 'Inicio'];
  if (state.channel) parts.push('d/' + state.channel);
  if (state.flair) parts.push(flairOf(state.flair)?.name || state.flair);
  if (state.query) parts.push(`“${state.query}”`);
  $('#feed-title').textContent = parts.join(' · ') + ` · ${list.length} post${list.length === 1 ? '' : 's'}`;
}

function renderNav() {
  $$('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === state.view && !state.channel && !state.author));
  const counts = {};
  state.posts.forEach((p) => { counts[p.channel] = (counts[p.channel] || 0) + 1; });
  $('#channel-list').innerHTML = CHANNELS.map((c) =>
    `<button class="nav-item ${state.channel === c.id ? 'active' : ''}" data-channel="${c.id}"><span>d/${c.id}</span><em class="count">${counts[c.id] || ''}</em></button>`).join('');
  // Mis comunidades: las que te uniste, arriba de todas
  const mine = state.user ? CHANNELS.filter((c) => isMember(c.id)) : [];
  $('#my-communities').hidden = !mine.length;
  $('#my-channel-list').innerHTML = mine.map((c) =>
    `<button class="nav-item ${state.channel === c.id ? 'active' : ''}" data-channel="${c.id}"><span>d/${c.id}</span><em class="count">${counts[c.id] || ''}</em></button>`).join('');
  $$('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.sort === state.sort));
  if (state.channel && CHANNELS.some((c) => c.id === state.channel)) $('#post-channel').value = state.channel;
}

function renderPeople() {
  const others = state.profiles.filter((u) => u.id !== state.user?.id && !isBlocked(u.id))
    .sort((a, b) => Number(state.following.has(a.id)) - Number(state.following.has(b.id)))
    .slice(0, 8);
  $('#people').innerHTML = others.length
    ? others.map((u) => `<div class="person">${avatarHTML(u)}
        <button class="who" data-act="author" data-uid="${esc(u.id)}"><b>${esc(u.display_name)}</b><small>u/${esc(u.username)}</small></button>
        ${followBtn(u.id)}</div>`).join('')
    : '<p>Invita a tus amigos a unirse.</p>';

  // Comunidades populares (por votos recibidos)
  const act = {}, count = {};
  state.posts.forEach((p) => { act[p.channel] = (act[p.channel] || 0) + 1 + Math.max(0, score(p)); count[p.channel] = (count[p.channel] || 0) + 1; });
  const top = CHANNELS.slice().sort((a, b) => (act[b.id] || 0) - (act[a.id] || 0)).slice(0, 5);
  $('#top-communities').innerHTML = top.map((c) => `<div class="person"><span class="comm-icon">${esc(c.name[0])}</span>
      <button class="who" data-act="channel" data-ch="${c.id}"><b>d/${c.id}</b><small>${count[c.id] || 0} post${count[c.id] === 1 ? '' : 's'} · ${c.name}</small></button></div>`).join('');
}

async function renderProfileBanner() {
  const el = $('#profile-banner');
  if (!state.author) { el.hidden = true; return; }
  const u = state.profiles.find((x) => x.id === state.author) || state.posts.find((p) => p.user_id === state.author)?.author;
  if (!u) { el.hidden = true; return; }
  const posts = state.posts.filter((p) => p.user_id === u.id);
  const drops = posts.reduce((s, p) => s + score(p), 0);
  const other = !!state.user && u.id !== state.user.id;
  const nick = state.chat.names[u.id];
  const draw = (followers) => {
    el.innerHTML = `${avatarHTML(u, 'lg')}
      <div><h2>${esc(nick || u.display_name)}</h2><div class="muted">${nick ? `${esc(u.display_name)} · ` : ''}u/${esc(u.username)}</div>
      ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : ''}
      <div class="stats"><span><b>${posts.length}</b> posts</span><span><b>${drops}</b> votos recibidos</span><span><b>${followers}</b> seguidores</span></div></div>
      <div class="actions">${isBlocked(u.id) ? '' : followBtn(u.id)}${other && !isBlocked(u.id) ? `<button class="btn btn-primary btn-sm" data-act="dm" data-uid="${esc(u.id)}"><svg><use href="#i-chat"/></svg> Mensaje</button>
        <button class="icon-btn" data-act="nickname" data-uid="${esc(u.id)}" title="Ponerle un apodo" aria-label="Ponerle un apodo"><svg><use href="#i-edit"/></svg></button>` : ''}${other ? `<button class="btn btn-ghost btn-sm" data-act="block" data-uid="${esc(u.id)}">${isBlocked(u.id) ? 'Desbloquear' : 'Bloquear'}</button>
        <button class="icon-btn" data-act="report-user" data-uid="${esc(u.id)}" title="Reportar perfil" aria-label="Reportar perfil"><svg><use href="#i-flag"/></svg></button>` : ''}<button class="icon-btn" data-act="close-profile" aria-label="Cerrar perfil"><svg><use href="#i-x"/></svg></button></div>`;
  };
  el.hidden = false;
  draw('…');
  try { const n = await api.countFollowers(u.id); if (state.author === u.id) draw(n); } catch { draw('–'); }
}

function renderAll() {
  // Abrir un perfil o una comunidad desde el chat te lleva de vuelta al feed
  if (state.view === 'messages' && (state.channel || state.author)) state.view = 'all';
  if (state.view === 'messages' && !state.user) { state.view = 'all'; requireLogin('Inicia sesión para ver tus mensajes.'); }
  if (state.view === 'post' && (state.channel || state.author)) { state.view = 'all'; clearPostHash(); }
  document.body.classList.toggle('in-post', state.view === 'post');
  renderNav(); renderFeed(); renderPeople(); renderProfileBanner(); renderCommunityBanner(); syncChatView();
}

function updateVote(p, pop = false) {
  const el = $(`.post[data-id="${p.id}"] .vote`);
  if (!el) return;
  el.innerHTML = voteHTML(p);
  el.className = 'vote ' + voteClass(p);
  if (pop) $('.like-btn.voted', el)?.classList.add('pop');
}

function renderLive(on) {
  $('#live').classList.toggle('on', on);
  $('#live span').textContent = on ? 'En vivo' : 'Conectando…';
}

// =====================================================================
//  ACCIONES
// =====================================================================
// Pide iniciar sesión antes de votar, publicar o seguir
function requireLogin(msg = 'Inicia sesión para hacer eso.') {
  if (state.user) return true;
  toast(msg);
  openAuth('login');
  return false;
}

// Tocar la misma flecha quita el voto; la otra lo cambia
async function castVote(p, dir) {
  if (!requireLogin('Inicia sesión para votar.')) return;
  const me = state.user.id;
  const prev = myVote(p);
  const next = prev === dir ? 0 : dir;
  const setVote = (v) => { p.votes = { ...p.votes }; if (v) p.votes[me] = v; else delete p.votes[me]; };
  setVote(next); updateVote(p, next !== 0);
  try { next ? await api.vote(p.id, me, next) : await api.unvote(p.id, me); }
  catch (e) { setVote(prev); updateVote(p); toast('No se pudo guardar el voto: ' + e.message, 'error'); }
}

async function sharePost(p) {
  const url = `${location.origin}${location.pathname}#post-${p.id}`;
  try {
    if (navigator.share) await navigator.share({ title: p.title, url });
    else { await navigator.clipboard.writeText(url); toast('Enlace copiado'); }
  } catch (e) { if (e.name !== 'AbortError') toast('Copia este enlace: ' + url); }
}

async function toggleFollow(userId) {
  if (!requireLogin('Inicia sesión para seguir a otras personas.')) return;
  const was = state.following.has(userId);
  was ? state.following.delete(userId) : state.following.add(userId);
  renderFeed(); renderPeople(); renderProfileBanner();
  try {
    was ? await api.unfollow(state.user.id, userId) : await api.follow(state.user.id, userId);
    const u = state.profiles.find((x) => x.id === userId);
    if (!was && u) toast(`Ahora sigues a u/${u.username}`);
  } catch (e) {
    was ? state.following.add(userId) : state.following.delete(userId);
    renderFeed(); renderPeople(); toast('Error: ' + e.message, 'error');
  }
}

async function deletePost(p, btn) {
  // Confirmación con doble toque (los cuadros confirm() se bloquean en algunos sitios)
  if (btn && btn.dataset.sure !== '1') {
    btn.dataset.sure = '1';
    const old = btn.innerHTML;
    btn.innerHTML = '<svg><use href="#i-trash"/></svg> ¿Seguro? Toca otra vez';
    btn.style.color = '#ef4444';
    setTimeout(() => { if (btn.isConnected) { btn.dataset.sure = ''; btn.innerHTML = old; btn.style.color = ''; } }, 3000);
    return;
  }
  try {
    await api.deletePost(p.id);
    state.posts = state.posts.filter((x) => x.id !== p.id);
    if (state.view === 'post') leavePost(); else { renderFeed(); renderNav(); }
    toast('Post borrado');
  } catch (e) { toast('No se pudo borrar: ' + e.message, 'error'); }
}

const live = {
  onPost(p) {
    if (!p || state.posts.some((x) => x.id === p.id)) return;
    state.posts.unshift(p);
    if (!state.profiles.some((u) => u.id === p.author.id)) state.profiles.push(p.author);
    renderPeople();
    state.fresh.add(p.id);
    setTimeout(() => state.fresh.delete(p.id), 2500);
    renderFeed(); renderNav();
    if (p.user_id !== state.user?.id) {
      toast(`Nuevo post de u/${p.author.username}`);
      if (state.autoRead) player.enqueue(p.id);
    }
  },
  onPostEdited(p) {
    const i = p ? state.posts.findIndex((x) => x.id === p.id) : -1;
    if (i < 0) return;
    state.posts[i] = { ...state.posts[i], ...p };
    renderFeed();
  },
  onPostDeleted(id) {
    if (!state.posts.some((p) => p.id === id)) return;
    state.posts = state.posts.filter((p) => p.id !== id);
    renderFeed(); renderNav();
  },
  onVote(postId, userId, value) {
    const p = state.posts.find((x) => x.id === postId);
    if (!p || (p.votes?.[userId] || 0) === value) return;
    p.votes = { ...p.votes };
    if (value) p.votes[userId] = value; else delete p.votes[userId];
    updateVote(p);
  },
  onProfile() {
    api.listProfiles().then((ps) => {
      state.profiles = ps;
      const byId = Object.fromEntries(ps.map((u) => [u.id, u]));
      state.posts.forEach((p) => { if (byId[p.user_id]) p.author = { ...p.author, ...byId[p.user_id] }; });
      if (byId[state.user?.id]) { Object.assign(state.user, byId[state.user.id]); renderUserMenu(); }
      renderFeed(); renderPeople();
    });
  },
  onStatus(s) { renderLive(s === 'SUBSCRIBED'); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') toast('Se perdió la conexión en vivo. Reintentando…', 'error'); },
};

// =====================================================================
//  AUTH
// =====================================================================
function setAuthTab(tab) {
  state.authTab = tab;
  $$('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tab));
  const demo = api.mode === 'demo';
  // Con WorkOS no hay campos: el correo y la contraseña se piden en la página segura de WorkOS
  $$('.only-supabase').forEach((el) => { el.hidden = true; });
  $$('.only-demo').forEach((el) => { el.hidden = !demo; });
  $$('.only-signup').forEach((el) => { el.hidden = !demo || (tab !== 'signup' && !el.classList.contains('only-demo-login')); });
  $('#auth-secure').hidden = demo;
  $('#auth-submit').textContent = tab === 'signup' ? 'Crear cuenta' : 'Entrar';
  $('#auth-error').textContent = '';
}

// Con WorkOS, iniciar sesión lleva a su página segura; en modo demo abre la ventana emergente
async function openAuth(tab = 'login') {
  if (api.mode === 'supabase') {
    try { await (tab === 'signup' ? api.signUp() : api.signIn()); }
    catch (e) { toast('No se pudo abrir el inicio de sesión: ' + e.message, 'error'); }
    return;
  }
  state.authTab = tab;
  $('#auth').hidden = false;
  setAuthTab(tab);
  if (api.mode === 'demo') {
    const users = await api.demoUsers();
    $('#demo-users').innerHTML = '<p class="auth-foot" style="width:100%;margin:0">o entra rápido como:</p>' +
      users.map((u) => `<button class="chip" data-demo-user="${esc(u.username)}">${avatarHTML(u, 'sm')} u/${esc(u.username)}</button>`).join('');
  }
}

async function onAuthSubmit(e) {
  e.preventDefault();
  const f = e.target;
  const email = f.email.value.trim();
  const password = f.password.value;
  const username = f.username.value.trim().toLowerCase().replace(/^@/, '');
  const displayName = f.display.value.trim();
  const err = $('#auth-error');
  err.textContent = '';
  const signup = state.authTab === 'signup';

  if (api.mode === 'supabase') {
    $('#auth-submit').disabled = true;
    $('#auth-submit').textContent = 'Abriendo WorkOS…';
    try { await (signup ? api.signUp() : api.signIn()); }
    catch (ex) { err.textContent = 'No se pudo abrir el inicio de sesión: ' + ex.message; $('#auth-submit').disabled = false; setAuthTab(state.authTab); }
    return;
  }
  if ((signup || api.mode === 'demo') && !USERNAME_RE.test(username)) return (err.textContent = 'El usuario debe tener 3–20 caracteres: letras minúsculas, números, punto o guion bajo.');

  const btn = $('#auth-submit');
  btn.disabled = true;
  try {
    state.user = signup
      ? await api.signUp({ email, password, username, displayName })
      : await api.signIn({ email, password, username });
    f.reset();
    $('#auth').hidden = true;
    await enterApp();
    toast(`¡Hola, ${state.user.display_name}!`);
  } catch (ex) {
    err.textContent = ex.message || 'Algo salió mal.';
  } finally { btn.disabled = false; }
}

// Muestra la app: con sesión (menú, crear post) o como invitado (solo leer, con botones de acceso)
async function enterApp() {
  const guest = !state.user;
  $('#app').hidden = false;
  $('#mode-badge').hidden = api.mode !== 'demo';
  $('#guest-actions').hidden = !guest;
  $('#user-menu').hidden = guest;
  $('#join-card').hidden = !guest;
  $('#composer').hidden = guest;
  if (!guest) {
    loadAccountPrefs();
    renderUserMenu();
    $('#composer-avatar').outerHTML = avatarHTML(state.user).replace('class="avatar ', 'id="composer-avatar" class="avatar ');
  }
  if (!state.posts.length) $('#feed').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  try {
    const [posts, following, profiles] = await Promise.all([api.listPosts(), guest ? [] : api.listFollowing(state.user.id), api.listProfiles()]);
    state.posts = posts; state.following = new Set(following); state.profiles = profiles;
  } catch (e) {
    console.error(e);
    toast('No se pudo cargar el feed: ' + e.message, 'error');
  }
  renderAll();
  unsubscribe?.();
  renderLive(false);
  unsubscribe = api.subscribe(live);
  if (guest) stopChat(); else startChat();
  startPresence();
  startExtras();
  // Enlace compartido (#post-ID): abre la página del post
  routeFromHash();
}

async function logout() {
  player.stop();
  unsubscribe?.(); unsubscribe = null;
  await api.signOut();
  Object.assign(state, { user: null, following: new Set(), view: 'all', channel: null, author: null, flair: null, query: '' });
  enterApp();
}

// =====================================================================
//  MENÚ DE USUARIO
// =====================================================================
function renderUserMenu() {
  const u = state.user;
  if (!u) return;
  $('#me-chip').innerHTML = `${avatarHTML(u, 'sm')}<span class="me-text"><b>${esc(u.display_name)}</b><small>u/${esc(u.username)}</small></span><svg class="chev"><use href="#i-chev"/></svg>`;
  $('#dd-head').innerHTML = `${avatarHTML(u, 'lg')}<div><b>${esc(u.display_name)}</b><small>u/${esc(u.username)}</small></div>`;
  $('#swatches').innerHTML = COLORS.map((c) => `<button class="swatch ${u.color === c ? 'on' : ''}" data-color="${c}" role="radio" aria-checked="${u.color === c}" aria-label="${COLOR_NAMES[c]}" title="${COLOR_NAMES[c]}" style="background:${c}"></button>`).join('');
  const ca = $('#composer-avatar');
  if (ca) ca.outerHTML = avatarHTML(u).replace('class="avatar ', 'id="composer-avatar" class="avatar ');
}

function toggleMenu(open) {
  const dd = $('#user-dropdown');
  const show = open ?? dd.hidden;
  dd.hidden = !show;
  $('#me-chip').setAttribute('aria-expanded', String(show));
}

// Aplica cambios de mi perfil en todos lados (menú, posts, personas, banner, ventana)
function applyMyProfile(changes) {
  Object.assign(state.user, changes);
  state.profiles.forEach((u) => { if (u.id === state.user.id) Object.assign(u, changes); });
  state.posts.forEach((p) => { if (p.user_id === state.user.id) p.author = { ...p.author, ...changes }; });
  renderUserMenu(); renderFeed(); renderPeople(); renderProfileBanner(); renderCzAvatar();
}

async function setAvatarColor(color) {
  const prev = state.user.color;
  if (color === prev) return;
  applyMyProfile({ color });
  try { await api.updateProfile(state.user.id, { color }); }
  catch (e) { applyMyProfile({ color: prev }); toast('No se pudo cambiar el color: ' + e.message, 'error'); }
}

// =====================================================================
//  PERSONALIZAR (apariencia + perfil)
// =====================================================================
let prefsSaveTimer = null;
function setPref(key, val) {
  if (prefs[key] === val) return;
  prefs = { ...prefs, [key]: val };
  LS.setItem('droppit-prefs', JSON.stringify(prefs));
  applyPrefs();
  // Con sesión, tu apariencia se guarda en tu cuenta y te sigue a otros dispositivos
  if (state.user) {
    clearTimeout(prefsSaveTimer);
    prefsSaveTimer = setTimeout(() => {
      state.user.prefs = { ...prefs, stickers: myStickers() };
      api.updateProfile(state.user.id, { prefs: state.user.prefs }).catch((e) => console.warn('No se guardó la apariencia en la cuenta', e));
    }, 600);
  }
}

// Al entrar, si tu cuenta tiene una apariencia guardada, se usa
function loadAccountPrefs() {
  const saved = state.user?.prefs;
  if (saved && Object.keys(saved).length) {
    prefs = readPrefs(saved);
    LS.setItem('droppit-prefs', JSON.stringify(prefs));
    applyPrefs();
  }
}

function renderCzAvatar() {
  const el = $('#cz-avatar');
  if (!el || !state.user) return;
  el.outerHTML = avatarHTML(state.user).replace('class="avatar ', 'id="cz-avatar" class="avatar ');
  $('#cz-photo-remove').hidden = !state.user.avatar_url;
}

function czTab(tab) {
  $$('.cz-tab').forEach((b) => b.classList.toggle('active', b.dataset.czTab === tab));
  $$('.cz-pane').forEach((p) => { p.hidden = p.dataset.czPane !== tab; });
}

function openCustomize(tab = 'look') {
  const u = state.user;
  $('#cz-sync').textContent = u
    ? 'Tu apariencia se guarda en tu cuenta: la verás igual en cualquier dispositivo.'
    : 'Tu apariencia se guarda en este navegador. Inicia sesión para llevarla a todos tus dispositivos.';
  $('#cz-guest').hidden = !!u;
  $('#cz-profile-form').hidden = !u;
  if (u) {
    $('#cz-name').value = u.display_name || '';
    $('#cz-bio').value = u.bio || '';
    $('#cz-bio-count').textContent = `${$('#cz-bio').value.length}/160`;
    $('#cz-presence').checked = prefs.presence !== 'off';
    renderCzAvatar();
    renderUserMenu();
  }
  applyPrefs();
  czTab(tab);
  $('#customize').hidden = false;
}
const closeCustomize = () => { $('#customize').hidden = true; };

async function onPhotoChosen(file) {
  if (!file || !state.user) return;
  if (!file.type.startsWith('image/')) return toast('Elige una imagen (JPG, PNG o GIF).', 'error');
  if (file.size > 8 * 1024 * 1024) return toast('La foto pesa más de 8 MB.', 'error');
  const prev = state.user.avatar_url || null;
  const btn = $('#cz-photo').closest('label');
  btn.classList.add('loading');
  try {
    const url = await api.uploadAvatar(state.user, file);
    applyMyProfile({ avatar_url: url });
    await api.updateProfile(state.user.id, { avatar_url: url });
    toast('Foto de perfil actualizada');
  } catch (e) {
    applyMyProfile({ avatar_url: prev });
    toast('No se pudo subir la foto: ' + e.message, 'error');
  } finally { btn.classList.remove('loading'); $('#cz-photo').value = ''; }
}

async function removePhoto() {
  const prev = state.user.avatar_url;
  applyMyProfile({ avatar_url: null });
  try { await api.updateProfile(state.user.id, { avatar_url: null }); toast('Foto quitada'); }
  catch (e) { applyMyProfile({ avatar_url: prev }); toast('No se pudo quitar la foto: ' + e.message, 'error'); }
}

async function saveProfile(e) {
  e.preventDefault();
  const display_name = $('#cz-name').value.trim();
  const bio = $('#cz-bio').value.trim() || null;
  if (!display_name) return toast('Escribe un nombre para mostrar.', 'error');
  const btn = $('#cz-save');
  btn.disabled = true;
  try {
    await api.updateProfile(state.user.id, { display_name, bio });
    applyMyProfile({ display_name, bio });
    toast('Perfil guardado');
    closeCustomize();
  } catch (ex) { toast('No se pudo guardar: ' + ex.message, 'error'); }
  finally { btn.disabled = false; }
}

function initCustomize() {
  $('#cz-accents').innerHTML = ACCENTS.map((a) => `<button type="button" class="cz-accent" data-val="${a.id}" style="--a:${a.a};--b:${a.b}"><i></i>${a.name}</button>`).join('');
  $('#customize-btn').addEventListener('click', (e) => { e.stopPropagation(); openCustomize('look'); });
  const m = $('#customize');
  m.addEventListener('click', (e) => {
    if (e.target === m || e.target.closest('[data-cz-close]')) return closeCustomize();
    const tab = e.target.closest('[data-cz-tab]');
    if (tab) return czTab(tab.dataset.czTab);
    const opt = e.target.closest('.cz-seg button, .cz-accent');
    if (opt) return setPref(opt.closest('[data-pref]').dataset.pref, opt.dataset.val);
    const sw = e.target.closest('[data-color]');
    if (sw && state.user) return setAvatarColor(sw.dataset.color);
  });
  // Restablecer la apariencia no toca tu privacidad (estado en línea)
  $('#cz-reset').addEventListener('click', () => { for (const [k, v] of Object.entries(DEFAULT_PREFS)) if (k !== 'presence') setPref(k, v); toast('Apariencia restablecida'); });
  $('#cz-presence').addEventListener('change', (e) => setPresencePref(e.target.checked));
  $('#cz-photo').addEventListener('change', (e) => onPhotoChosen(e.target.files[0]));
  $('#cz-photo-remove').addEventListener('click', removePhoto);
  $('#cz-bio').addEventListener('input', () => { $('#cz-bio-count').textContent = `${$('#cz-bio').value.length}/160`; });
  $('#cz-profile-form').addEventListener('submit', saveProfile);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !m.hidden) closeCustomize(); });
  // En modo automático, sigue el tema del sistema cuando cambia
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);
}

// =====================================================================
//  COMPOSER
// =====================================================================
function updateComposer() {
  const len = $('#post-text').value.length;
  const cc = $('#char-count');
  cc.textContent = `${len}/1000`;
  cc.classList.toggle('warn', len > 900);
  $('#publish').disabled = !$('#post-title').value.trim();
}

function setFile(file) {
  state.file = file || null;
  const prev = $('#image-preview');
  const box = $('#media-preview');
  if (box.dataset.url) { URL.revokeObjectURL(box.dataset.url); delete box.dataset.url; }
  if (file) {
    const kind = mediaKind(file);
    if (!kind) { toast('Solo se pueden subir imágenes, GIF, audio MP3 o video MP4.', 'error'); return setFile(null); }
    if (file.size > MAX_MB * 1024 * 1024) { toast(`El archivo pesa más de ${MAX_MB} MB.`, 'error'); return setFile(null); }
    const url = URL.createObjectURL(file);
    box.dataset.url = url;
    box.innerHTML = kind === 'video' ? `<video src="${url}" controls playsinline></video>`
      : kind === 'audio' ? `<div class="post-audio"><span class="audio-tag">${esc(file.name)}</span><audio src="${url}" controls></audio></div>`
      : `<img src="${url}" alt="Vista previa">`;
    prev.hidden = false;
  } else {
    prev.hidden = true; box.innerHTML = ''; $('#post-image').value = '';
  }
  updateComposer();
}

async function onPublish(e) {
  e.preventDefault();
  const title = $('#post-title').value.trim();
  const content = $('#post-text').value.trim();
  if (!title) { $('#post-title').focus(); return toast('Ponle un título a tu post.', 'error'); }
  const btn = $('#publish');
  btn.disabled = true; btn.textContent = 'Publicando…';
  try {
    const p = await api.createPost({ title, content, channel: $('#post-channel').value, flair: $('#post-flair').value, file: state.file, user: state.user });
    $('#post-title').value = ''; $('#post-text').value = ''; $('#post-flair').value = ''; setFile(null);
    live.onPost(p);
    toast('¡Post publicado!');
  } catch (ex) {
    toast('No se pudo publicar: ' + ex.message, 'error');
  } finally { btn.textContent = 'Publicar'; updateComposer(); }
}

function setupDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (IN_FRAME) return; // dentro de un marco el micrófono está bloqueado
  if (!SR) return;
  const btn = $('#dictate');
  btn.hidden = false;
  let rec = null;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = uiEN() ? 'en-US' : 'es-CO'; rec.interimResults = false; rec.continuous = true;
    const ta = $('#post-text');
    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (ev.results[i].isFinal) ta.value = (ta.value + ' ' + ev.results[i][0].transcript.trim()).trim().slice(0, 1000);
      }
      updateComposer();
    };
    rec.onerror = (ev) => { if (ev.error !== 'aborted') toast('Dictado: ' + ev.error, 'error'); };
    rec.onend = () => { rec = null; btn.classList.remove('recording'); };
    rec.start();
    btn.classList.add('recording');
    toast('Habla… pulsa el micrófono otra vez para terminar.');
  });
}

// =====================================================================
//  MENSAJES: DMs y servidores al estilo Discord
// =====================================================================
let chatUnsub = null;
let chatLoading = Promise.resolve();
const READ_KEY = 'droppit-chat-read';
const readMarks = () => { try { return JSON.parse(LS.getItem(READ_KEY) || '{}'); } catch { return {}; } };
function markRead(chatId) {
  const r = readMarks(); r[chatId] = new Date().toISOString();
  LS.setItem(READ_KEY, JSON.stringify(r));
  delete state.chat.unread[chatId];
  renderChatBadge();
}

const profileOf = (id) => state.profiles.find((u) => u.id === id) || (state.user?.id === id ? state.user : null)
  || state.posts.find((p) => p.user_id === id)?.author || { id, username: 'usuario', display_name: 'Usuario', color: '#94a3b8' };
// Nombre que ves de una persona: tu apodo para ella o su nombre
const nameOf = (id) => state.chat.names[id] || profileOf(id).display_name;
const chatById = (id) => state.chat.chats.find((c) => c.id === id);
const dmOther = (c) => c.members.find((m) => m !== state.user?.id) || state.user?.id;
const chatTitle = (c) => (c.kind === 'dm' ? nameOf(dmOther(c)) : c.name || 'Servidor');
const sortedChats = () => [...state.chat.chats].sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
function serverIcon(c, cls = '') {
  const hue = [...String(c.id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  return `<span class="avatar srv ${cls}" style="background:hsl(${hue} 62% 48%)">${esc((c.name || 'S').trim()[0] || 'S')}</span>`;
}
const chatIcon = (c, cls = '') => (c.kind === 'dm' ? avatarHTML(profileOf(dmOther(c)), cls) : serverIcon(c, cls));
const linkify = (text) => esc(text).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);

// ---------- Vista previa del primer link de un texto (posts y mensajes) ----------
function firstLink(text) { return (text || '').match(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/)?.[0] || null; }
function youtubeId(u) {
  try {
    const x = new URL(u), h = x.hostname.replace(/^www\.|^m\./, '');
    let id = null;
    if (h === 'youtu.be') id = x.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'music.youtube.com') {
      id = x.pathname === '/watch' ? x.searchParams.get('v') : (x.pathname.match(/^\/(shorts|embed|live)\/([\w-]+)/) || [])[2];
    }
    return id && /^[\w-]{6,20}$/.test(id) ? id : null;
  } catch { return null; }
}
function linkPreviewHTML(text) {
  const u = firstLink(text);
  if (!u) return '';
  let url; try { url = new URL(u); } catch { return ''; }
  const href = esc(u);
  const yt = youtubeId(u);
  if (yt) return `<div class="link-embed yt"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="Video de YouTube" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`;
  const kind = guessKind(u);
  if (kind === 'image' || kind === 'gif') return `<a class="link-embed media" href="${href}" target="_blank" rel="noopener noreferrer"><img src="${href}" alt="Imagen del link" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('.link-embed').remove()"></a>`;
  if (kind === 'video') return `<div class="link-embed media"><video src="${href}" controls preload="metadata" playsinline></video></div>`;
  if (kind === 'audio') return `<div class="link-embed"><audio src="${href}" controls preload="none"></audio></div>`;
  const path = (url.pathname + url.search).replace(/\/$/, '');
  return `<a class="link-card" href="${href}" target="_blank" rel="noopener noreferrer">
    <svg aria-hidden="true"><use href="#i-link"/></svg>
    <span><b>${esc(url.hostname.replace(/^www\./, ''))}</b><small>${esc(path.length > 70 ? path.slice(0, 70) + '…' : path || '/')}</small></span></a>`;
}
const hhmm = (iso) => new Date(iso).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
const isSticker = (url) => typeof url === 'string' && url.endsWith(STICKER_TAG);
const snippet = (m) => m.content || (m.post ? `Post: ${m.post.title || ''}` : m.forwarded ? 'Mensaje reenviado' : isSticker(m.media_url) ? 'un sticker' : m.media_type ? MEDIA_LABEL[m.media_type] : '');
// Copia de un post para reenviarlo (si luego lo borran, el mensaje sigue mostrando lo que era)
const postSnapshot = (p) => ({
  id: p.id, title: p.title || null, content: (p.content || '').slice(0, 500) || null, image_url: p.image_url || null, media_type: p.media_type || null,
  channel: p.channel, author: { id: p.author.id, username: p.author.username, display_name: p.author.display_name },
});

function isUnread(c, r = readMarks()) {
  if (c.id === state.chat.active && state.view === 'messages') return false;
  if (state.chat.unread[c.id]) return true;
  const mark = r[c.id];
  return mark ? new Date(c.last_message_at) > new Date(mark) : new Date(c.last_message_at) - new Date(c.created_at) > 1000;
}
function renderChatBadge() {
  const b = $('#chat-badge');
  if (!b) return;
  const r = readMarks();
  const n = state.chat.chats.filter((c) => isUnread(c, r)).length;
  b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n);
}

// ---------- Render ----------
function chatMediaHTML(url, kind) {
  if (!url) return '';
  const src = esc(url);
  if (isSticker(url)) return `<img class="msg-sticker" src="${src}" alt="Sticker" loading="lazy">`;
  if (kind === 'video') return `<video class="msg-media" src="${src}" controls playsinline preload="metadata"></video>`;
  if (kind === 'audio') return `<audio class="msg-audio" src="${src}" controls preload="metadata"></audio>`;
  return `<div class="msg-media-wrap"><img class="msg-media" src="${src}" alt="${kind === 'gif' ? 'GIF' : 'Imagen'}" loading="lazy" data-act="zoom">${kind === 'gif' ? '<span class="gif-tag">GIF</span>' : ''}</div>`;
}
function postCardHTML(p) {
  const visual = p.image_url && (p.media_type === 'image' || p.media_type === 'gif' || !p.media_type);
  return `<button type="button" class="msg-post" data-msg="open-post" data-pid="${esc(p.id)}">
    <span class="msg-post-meta">d/${esc(p.channel)} · u/${esc(p.author?.username)}</span>
    ${p.title ? `<b>${esc(p.title)}</b>` : ''}
    ${p.content ? `<span class="msg-post-text">${linkify(p.content)}</span>` : ''}
    ${visual ? `<img src="${esc(p.image_url)}" alt="" loading="lazy">` : p.image_url ? `<span class="muted">Incluye ${MEDIA_LABEL[p.media_type] || 'un archivo'}</span>` : ''}
    <span class="msg-post-cta">Ver post en Droppit →</span></button>`;
}
function msgHTML(m, prev) {
  const mine = m.user_id === state.user?.id;
  if (!mine && isBlocked(m.user_id)) return `<div class="msg msg-blocked" data-mid="${esc(m.id)}"><span></span><p class="muted">Mensaje de una persona que bloqueaste</p></div>`;
  const grouped = prev && prev.user_id === m.user_id && !m.reply_to && new Date(m.created_at) - new Date(prev.created_at) < 5 * 60000;
  const orig = m.reply_to && (state.chat.msgs[m.chat_id] || []).find((x) => x.id === m.reply_to);
  const f = m.forwarded;
  return `<div class="msg ${grouped ? 'grouped' : ''}" data-mid="${esc(m.id)}">
    ${grouped ? `<time class="msg-side-time">${hhmm(m.created_at)}</time>` : avatarHTML(profileOf(m.user_id))}
    <div class="msg-body">
      ${m.reply_to ? `<button type="button" class="msg-quote" data-msg="jump" data-ref="${esc(m.reply_to)}"><svg><use href="#i-reply"/></svg>${orig ? `<b>${esc(nameOf(orig.user_id))}</b><span>${esc(snippet(orig).slice(0, 90))}</span>` : '<i>Mensaje original borrado</i>'}</button>` : ''}
      ${grouped ? '' : `<div class="msg-meta"><button type="button" class="msg-name" data-act="author" data-uid="${esc(m.user_id)}">${esc(nameOf(m.user_id))}</button><time datetime="${esc(m.created_at)}" title="${esc(new Date(m.created_at).toLocaleString('es'))}">${timeAgo(m.created_at)}</time></div>`}
      ${m.content ? `<p class="msg-text">${linkify(m.content)}${m.edited_at ? ' <small class="edited">(editado)</small>' : ''}</p>` : ''}
      ${f ? `<div class="msg-fwd"><span class="msg-fwd-label"><svg><use href="#i-forward"/></svg> Reenviado · ${esc(f.from || 'alguien')}</span>${f.content ? `<p class="msg-text">${linkify(f.content)}</p>` : ''}${f.post ? postCardHTML(f.post) : ''}${chatMediaHTML(f.media_url, f.media_type)}</div>` : ''}
      ${m.post ? postCardHTML(m.post) : ''}
      ${chatMediaHTML(m.media_url, m.media_type)}
      ${m.media_url ? '' : linkPreviewHTML(m.content)}
      ${reactsHTML(m)}
    </div>
    <div class="msg-tools">
      <button type="button" data-msg="react-pick" title="Reaccionar" aria-label="Reaccionar"><svg><use href="#i-smile"/></svg></button>
      <button type="button" data-msg="reply" title="Responder" aria-label="Responder"><svg><use href="#i-reply"/></svg></button>
      <button type="button" data-msg="forward" title="Reenviar" aria-label="Reenviar"><svg><use href="#i-forward"/></svg></button>
      ${stickerToolHTML(m)}
      ${mine && m.content && !m.post && !m.forwarded ? '<button type="button" data-msg="edit" title="Editar" aria-label="Editar"><svg><use href="#i-edit"/></svg></button>' : ''}
      ${mine ? '<button type="button" data-msg="delete" title="Borrar" aria-label="Borrar"><svg><use href="#i-trash"/></svg></button>' : '<button type="button" data-msg="report" title="Reportar" aria-label="Reportar"><svg><use href="#i-flag"/></svg></button>'}
    </div>
  </div>`;
}

function renderChatList() {
  const q = state.chat.filter.toLowerCase();
  const r = readMarks();
  const match = (c) => !q || chatTitle(c).toLowerCase().includes(q) || (c.kind === 'dm' && profileOf(dmOther(c)).username.includes(q));
  const item = (c) => {
    const sub = c.kind === 'dm' ? `u/${esc(profileOf(dmOther(c)).username)}` : `${c.members.length} miembro${c.members.length === 1 ? '' : 's'}`;
    return `<button type="button" class="ms-item ${state.chat.active === c.id ? 'active' : ''} ${isUnread(c, r) ? 'unread' : ''}" data-chat-id="${esc(c.id)}">
      ${chatIcon(c, 'sm')}<span class="ms-item-name"><b>${esc(chatTitle(c))}</b><small>${sub}</small></span>${isUnread(c, r) ? '<i class="ms-dot" aria-label="Sin leer"></i>' : ''}</button>`;
  };
  const chats = sortedChats().filter(match);
  const dms = chats.filter((c) => c.kind === 'dm');
  // Al buscar, también aparecen personas con las que aún no hablas
  const talked = new Set(state.chat.chats.filter((c) => c.kind === 'dm').map(dmOther));
  const people = q ? state.profiles.filter((u) => u.id !== state.user?.id && !talked.has(u.id)
    && `${nameOf(u.id)} ${u.username}`.toLowerCase().includes(q)).slice(0, 6) : [];
  $('#ms-dms').innerHTML = dms.map(item).join('')
    + people.map((u) => `<button type="button" class="ms-item" data-dm-user="${esc(u.id)}">${avatarHTML(u, 'sm')}<span class="ms-item-name"><b>${esc(nameOf(u.id))}</b><small>Escribirle · u/${esc(u.username)}</small></span></button>`).join('')
    || `<p class="ms-empty">${q ? 'Nada coincide.' : 'Aún no tienes mensajes directos.'}</p>`;
  const servers = chats.filter((c) => c.kind === 'server');
  $('#ms-servers').innerHTML = servers.map(item).join('') || `<p class="ms-empty">${q ? 'Nada coincide.' : 'Crea un servidor con +'}</p>`;
}

function renderChatHead() {
  const c = chatById(state.chat.active);
  const h = $('#ms-head');
  h.hidden = !c;
  if (!c) { h.innerHTML = ''; return; }
  let sub, actions;
  if (c.kind === 'dm') {
    const u = profileOf(dmOther(c));
    sub = (state.online.has(u.id) ? '<span class="online-text">En línea</span> · ' : '')
      + (state.chat.names[u.id] ? `${esc(u.display_name)} · u/${esc(u.username)}` : `u/${esc(u.username)}`);
    actions = `<button type="button" class="btn btn-ghost btn-sm" data-chat="nickname" title="Ponerle un apodo"><svg><use href="#i-edit"/></svg> Apodo</button>
      <button type="button" class="btn btn-ghost btn-sm" data-act="author" data-uid="${esc(u.id)}">Ver perfil</button>`;
  } else {
    sub = `${c.members.length} miembro${c.members.length === 1 ? '' : 's'} · ${c.members.slice(0, 4).map((id) => esc(nameOf(id))).join(', ')}${c.members.length > 4 ? '…' : ''}`;
    actions = `${c.owner_id === state.user.id ? '<button type="button" class="btn btn-ghost btn-sm" data-chat="rename" title="Cambiar el nombre del servidor"><svg><use href="#i-edit"/></svg> Nombre</button>' : ''}
      <button type="button" class="btn btn-ghost btn-sm" data-chat="add-members" title="Agregar personas"><svg><use href="#i-users"/></svg> Agregar</button>
      <button type="button" class="btn btn-ghost btn-sm" data-chat="leave">Salir</button>`;
  }
  h.innerHTML = `<button type="button" class="icon-btn ms-back" data-chat="back" aria-label="Volver a la lista"><svg><use href="#i-back"/></svg></button>
    ${chatIcon(c)}<div class="ms-head-text"><b>${esc(chatTitle(c))}</b><small>${sub}</small></div>
    <div class="ms-head-actions">${actions}</div>`;
}

function renderMessages(stick = true) {
  const box = $('#ms-msgs');
  const c = chatById(state.chat.active);
  $('#ms-form').hidden = !c;
  if (state.chat.ready === false) {
    box.innerHTML = `<div class="ms-welcome"><svg><use href="#i-chat"/></svg><h3>Los mensajes aún no están activados</h3>
      <p>${state.chat.error ? esc(state.chat.error) : 'Falta crear las tablas del chat en la base de datos. El dueño del proyecto de Supabase debe ejecutar una vez el archivo <code>supabase/chat.sql</code> en el SQL Editor.'}</p></div>`;
    return;
  }
  if (state.chat.ready === null) { box.innerHTML = '<div class="ms-welcome"><p>Cargando tus chats…</p></div>'; return; }
  if (!c) {
    box.innerHTML = `<div class="ms-welcome"><svg><use href="#i-chat"/></svg><h3>Tus mensajes</h3>
      <p>Escríbele a alguien, crea un servidor con tus amigos o reenvía posts del feed.</p>
      <div class="ms-welcome-actions"><button type="button" class="btn btn-primary" data-chat="new-dm">Nuevo mensaje</button><button type="button" class="btn btn-ghost" data-chat="new-server">Crear servidor</button></div></div>`;
    return;
  }
  const blockedDM = c.kind === 'dm' && isBlocked(dmOther(c));
  $('#ms-text').disabled = blockedDM;
  $('#ms-text').placeholder = blockedDM ? 'Bloqueaste a esta persona. Desbloquéala desde su perfil para escribirle.' : 'Escribe un mensaje…';
  const list = state.chat.msgs[c.id];
  if (!list) { box.innerHTML = '<div class="ms-welcome"><p>Cargando mensajes…</p></div>'; return; }
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
  box.innerHTML = `<div class="ms-intro">${chatIcon(c, 'lg')}<h3>${esc(chatTitle(c))}</h3>
    <p>${c.kind === 'dm' ? `Este es el comienzo de tu conversación con ${esc(chatTitle(c))}.` : `Este es el comienzo del servidor ${esc(chatTitle(c))}.`}</p></div>`
    + list.map((m, i) => msgHTML(m, list[i - 1])).join('');
  if (stick || near) box.scrollTop = box.scrollHeight;
}

function renderReply() {
  const el = $('#ms-reply');
  if (state.chat.edit && (state.chat.msgs[state.chat.active] || []).some((x) => x.id === state.chat.edit)) {
    el.hidden = false;
    el.innerHTML = `<svg><use href="#i-edit"/></svg><span>Editando tu mensaje · Enter para guardar · Esc para cancelar</span>
      <button type="button" class="icon-btn" data-chat="cancel-edit" aria-label="Cancelar edición"><svg><use href="#i-x"/></svg></button>`;
    return;
  }
  state.chat.edit = null;
  const m = state.chat.reply && (state.chat.msgs[state.chat.active] || []).find((x) => x.id === state.chat.reply);
  if (!m) { el.hidden = true; el.innerHTML = ''; state.chat.reply = null; return; }
  el.hidden = false;
  el.innerHTML = `<svg><use href="#i-reply"/></svg><span>Respondiendo a <b>${esc(nameOf(m.user_id))}</b> · ${esc(snippet(m).slice(0, 80))}</span>
    <button type="button" class="icon-btn" data-chat="cancel-reply" aria-label="Cancelar respuesta"><svg><use href="#i-x"/></svg></button>`;
}

function renderMessenger() {
  renderChatList(); renderChatHead(); renderMessages(); renderReply(); renderTyping();
  $('#messenger').classList.toggle('has-active', !!chatById(state.chat.active));
}

function syncChatView() {
  const on = state.view === 'messages' && !!state.user;
  document.body.classList.toggle('in-chat', on);
  $('#messenger').hidden = !on;
  if (on) { renderMessenger(); if (state.chat.active) markRead(state.chat.active); }
  renderChatBadge();
}

// ---------- Datos ----------
function startChat() {
  stopChat();
  if (!state.user || !api.chatReady) return;
  chatLoading = (async () => {
    try {
      state.chat.ready = await api.chatReady();
      if (state.chat.ready) {
        const [chats, names] = await Promise.all([api.listChats(state.user.id), api.listContactNames(state.user.id)]);
        state.chat.chats = chats; state.chat.names = names;
        // La primera vez, lo que ya existía cuenta como leído
        const r = readMarks(); let changed = false;
        chats.forEach((c) => { if (!r[c.id]) { r[c.id] = c.last_message_at; changed = true; } });
        if (changed) LS.setItem(READ_KEY, JSON.stringify(r));
        chatUnsub = api.subscribeChat(chatLive);
        startTyping();
      }
    } catch (e) {
      console.error(e);
      state.chat.ready = false; state.chat.error = 'No se pudieron cargar tus chats: ' + e.message;
    }
    renderChatBadge();
    if (state.view === 'messages') renderMessenger();
    renderProfileBanner();
  })();
}
// ---------- "Fulano está escribiendo…" ----------
// typers: { chatId: { userId: momento en que deja de mostrarse } }
const typers = {};
let typingLink = null, typingTimer = null, lastTypingSent = 0;
function startTyping() {
  typingLink?.stop(); typingLink = null;
  if (!api.typing || !state.user) return;
  try { typingLink = api.typing(onTypingSignal); } catch (e) { console.warn('No se pudo activar "escribiendo"', e); }
}
function onTypingSignal({ chat_id: chatId, user_id: userId, stop }) {
  const c = chatById(chatId);
  if (!c || !userId || userId === state.user?.id || !c.members.includes(userId)) return; // solo miembros de mis chats
  const t = (typers[chatId] ||= {});
  if (stop) delete t[userId]; else t[userId] = Date.now() + 5000;
  renderTyping();
}
function clearTyper(chatId, userId) { if (typers[chatId]?.[userId]) { delete typers[chatId][userId]; renderTyping(); } }
function typingIn(chatId) {
  const t = typers[chatId] || {}, now = Date.now();
  for (const [id, until] of Object.entries(t)) if (until < now) delete t[id];
  return Object.keys(t);
}
function renderTyping() {
  clearTimeout(typingTimer);
  const el = $('#ms-typing');
  const ids = state.view === 'messages' && state.chat.active ? typingIn(state.chat.active) : [];
  const who = ids.map((id) => `<b>u/${esc(profileOf(id).username)}</b>`);
  el.innerHTML = !ids.length ? ''
    : `<span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span> ${
      ids.length === 1 ? `${who[0]} está escribiendo`
      : ids.length === 2 ? `${who[0]} y ${who[1]} están escribiendo`
      : `${who[0]}, ${who[1]} y ${ids.length - 2} más están escribiendo`}`;
  el.classList.toggle('on', ids.length > 0);
  // Se vuelve a revisar para quitar a quien dejó de escribir
  if (Object.values(typers).some((t) => Object.keys(t).length)) typingTimer = setTimeout(renderTyping, 1000);
}
function sendTyping(stop = false) {
  const chatId = state.chat.active;
  if (!typingLink || !chatId || !state.user) return;
  const now = Date.now();
  if (!stop && now - lastTypingSent < 2500) return; // como mucho un aviso cada 2,5 s
  lastTypingSent = stop ? 0 : now;
  typingLink.send({ chat_id: chatId, user_id: state.user.id, stop });
}

function stopChat() {
  typingLink?.stop(); typingLink = null;
  chatUnsub?.(); chatUnsub = null;
  Object.assign(state.chat, { ready: null, error: null, chats: [], names: {}, active: null, msgs: {}, unread: {}, reply: null, edit: null });
  xs.reactions = {};
  setChatFile(null);
  renderChatBadge();
}
async function reloadChats() {
  try { state.chat.chats = await api.listChats(state.user.id); } catch (e) { console.error(e); return; }
  if (state.chat.active && !chatById(state.chat.active)) state.chat.active = null;
  renderChatBadge();
  if (state.view === 'messages') renderMessenger();
}
let reloadTimer = null;
const chatLive = {
  onMessage(m) {
    clearTyper(m.chat_id, m.user_id); // si ya mandó el mensaje, deja de estar "escribiendo"
    const list = state.chat.msgs[m.chat_id];
    if (list && !list.some((x) => x.id === m.id)) list.push(m);
    const c = chatById(m.chat_id);
    if (!c) { reloadChats(); return; }
    c.last_message_at = m.created_at;
    const mine = m.user_id === state.user?.id;
    const viewing = state.view === 'messages' && state.chat.active === m.chat_id && document.visibilityState === 'visible';
    if (viewing || mine) markRead(m.chat_id);
    else {
      state.chat.unread[m.chat_id] = (state.chat.unread[m.chat_id] || 0) + 1;
      toast(`${c.kind === 'dm' ? nameOf(m.user_id) : `${chatTitle(c)} · ${nameOf(m.user_id)}`}: ${snippet(m).slice(0, 60)}`);
    }
    renderChatBadge();
    if (state.view === 'messages') { renderChatList(); if (state.chat.active === m.chat_id) renderMessages(mine); }
  },
  onMessageEdited(m) {
    const list = state.chat.msgs[m.chat_id];
    const i = list ? list.findIndex((x) => x.id === m.id) : -1;
    if (i < 0) return;
    list[i] = { ...list[i], ...m };
    if (state.view === 'messages' && state.chat.active === m.chat_id) renderMessages(false);
  },
  onMessageDeleted(id) {
    for (const k of Object.keys(state.chat.msgs)) state.chat.msgs[k] = state.chat.msgs[k].filter((m) => m.id !== id);
    if (state.view === 'messages') renderMessages(false);
  },
  onChats() { clearTimeout(reloadTimer); reloadTimer = setTimeout(reloadChats, 300); },
};

async function openChat(id) {
  state.chat.active = id; state.chat.reply = null; state.chat.edit = null;
  if (state.view !== 'messages') {
    Object.assign(state, { view: 'messages', channel: null, author: null, flair: null });
    renderAll(); window.scrollTo({ top: 0 });
  } else renderMessenger();
  markRead(id);
  if (!state.chat.msgs[id]) {
    try { state.chat.msgs[id] = await api.listMessages(id); }
    catch (e) { state.chat.msgs[id] = []; toast('No se pudieron cargar los mensajes: ' + e.message, 'error'); }
    if (state.chat.active === id) { renderMessages(true); renderChatHead(); }
    loadReactions(state.chat.msgs[id]);
  }
  if (matchMedia('(hover: hover)').matches) $('#ms-text').focus();
}

async function startDM(userId) {
  if (!requireLogin('Inicia sesión para mandar mensajes.')) return;
  await chatLoading;
  if (!state.chat.ready) { Object.assign(state, { view: 'messages', author: null, channel: null }); renderAll(); return; }
  try {
    const id = await api.openDM(state.user.id, userId);
    if (!chatById(id)) await reloadChats();
    openChat(id);
  } catch (e) { toast('No se pudo abrir el chat: ' + e.message, 'error'); }
}

async function sendChat(chatId, payload) {
  const m = await api.sendMessage({ chatId, user: state.user, ...payload });
  chatLive.onMessage(m);
  return m;
}
async function safeSend(chatId, payload) {
  const c = chatById(chatId);
  if (payload.file) toast('Enviando archivo…');
  try {
    await sendChat(chatId, payload);
    if (chatId !== state.chat.active && c) toast(`Enviado a ${chatTitle(c)}`);
  } catch (e) { toast('No se pudo enviar: ' + e.message, 'error'); }
}

// ---------- Escribir ----------
function setChatFile(file) {
  const box = $('#ms-attach');
  if (!box) return;
  if (box.dataset.url) { URL.revokeObjectURL(box.dataset.url); delete box.dataset.url; }
  state.chat.file = null;
  const kind = file ? mediaKind(file) : null;
  if (file && !kind) { toast('Solo se pueden enviar imágenes, GIF, video o audio.', 'error'); file = null; }
  if (file && file.size > MAX_MB * 1024 * 1024) { toast(`El archivo pesa más de ${MAX_MB} MB.`, 'error'); file = null; }
  if (!file) { box.hidden = true; box.innerHTML = ''; const inp = $('#ms-file'); if (inp) inp.value = ''; return; }
  state.chat.file = file;
  const url = URL.createObjectURL(file);
  box.dataset.url = url;
  box.innerHTML = `${kind === 'video' ? `<video src="${url}" muted playsinline></video>` : kind === 'audio' ? '<span class="audio-tag">Audio</span>' : `<img src="${url}" alt="">`}
    <span class="ms-attach-name">${esc(file.name || MEDIA_LABEL[kind])}</span>
    <button type="button" class="icon-btn" data-chat="unattach" aria-label="Quitar archivo"><svg><use href="#i-x"/></svg></button>`;
  box.hidden = false;
}
function autosizeChat() { const ta = $('#ms-text'); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 160) + 'px'; }

async function onChatSubmit(e) {
  e.preventDefault();
  const c = chatById(state.chat.active);
  if (!c) return;
  if (state.chat.edit) { saveMessageEdit(); return; }
  const ta = $('#ms-text');
  const content = ta.value.trim();
  const file = state.chat.file;
  if (!content && !file) return;
  sendTyping(true); // ya no está escribiendo: lo mandó
  const replyTo = state.chat.reply;
  const btn = $('#ms-send');
  btn.disabled = true;
  ta.value = ''; autosizeChat();
  state.chat.reply = null; renderReply();
  setChatFile(null);
  if (file) toast('Enviando archivo…');
  try { await sendChat(c.id, { content, file, replyTo }); }
  catch (ex) {
    ta.value = content; autosizeChat();
    if (file) setChatFile(file);
    toast('No se pudo enviar: ' + ex.message, 'error');
  } finally { btn.disabled = false; ta.focus(); }
}

// ---------- Arrastrar y soltar (archivos, imágenes de otras pestañas, enlaces) ----------
function guessKind(url, tag) {
  const u = url.toLowerCase().split(/[?#]/)[0];
  if (u.startsWith('data:image/gif') || u.endsWith('.gif')) return 'gif';
  if (u.startsWith('data:image/') || /\.(png|jpe?g|webp|avif|bmp)$/.test(u)) return 'image';
  if (/\.(mp4|webm|mov|m4v)$/.test(u) || tag === 'VIDEO' || tag === 'SOURCE') return 'video';
  if (/\.(mp3|ogg|wav|m4a)$/.test(u) || tag === 'AUDIO') return 'audio';
  if (tag === 'IMG') return /giphy|tenor/.test(u) ? 'gif' : 'image';
  return null;
}
async function urlToFile(url, kind) {
  const r = await fetch(url, { mode: 'cors' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const b = await r.blob();
  const ext = (b.type.split('/')[1] || { gif: 'gif', image: 'jpg', video: 'mp4', audio: 'mp3' }[kind]).replace('jpeg', 'jpg').split(/[;+]/)[0];
  return new File([b], `arrastrado.${ext}`, { type: b.type });
}
async function sendDropped(chatId, dt) {
  const files = [...(dt.files || [])];
  if (files.length) {
    const ok = files.filter((f) => mediaKind(f));
    if (!ok.length) return toast('Solo se pueden enviar imágenes, GIF, video o audio.', 'error');
    for (const f of ok.slice(0, 5)) await safeSend(chatId, { file: f });
    return;
  }
  let src = null, tag = null;
  const html = dt.getData('text/html');
  if (html) {
    const el = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src], video[src], video source[src], audio[src]');
    if (el) { src = el.getAttribute('src'); tag = el.tagName; }
  }
  const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && !l.startsWith('#'));
  const text = (dt.getData('text/plain') || '').trim();
  const isUrl = (v) => !!v && /^(https?:|data:image\/)/i.test(v);
  const url = [src, uri, text].find(isUrl);
  if (!url) { if (text) await safeSend(chatId, { content: text.slice(0, 2000) }); return; }
  // Un enlace a un post de Droppit se manda como post
  const pm = url.match(/#post-([\w-]+)$/);
  const p = pm && state.posts.find((x) => String(x.id) === pm[1]);
  if (p) return safeSend(chatId, { post: postSnapshot(p) });
  const kind = guessKind(url, url === src ? tag : null);
  if (!kind) return safeSend(chatId, { content: url });
  try {
    const f = await urlToFile(url, kind);
    if (mediaKind(f)) return safeSend(chatId, { file: f });
  } catch { /* el otro sitio no deja copiar el archivo: se manda el enlace directo */ }
  if (url.startsWith('data:')) return toast('No se pudo enviar esa imagen.', 'error');
  return safeSend(chatId, { mediaUrl: url, mediaType: kind });
}

// ---------- Ventanas: nuevo DM, servidor, reenviar, apodos ----------
function openChatModal(title, html, onSubmit) {
  $('#cm-title').textContent = title;
  const f = $('#cm-body');
  f.innerHTML = html;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const b = $('button[type="submit"]', f);
    if (b) b.disabled = true;
    try { if (await onSubmit(new FormData(f), f) !== false) closeChatModal(); }
    catch (ex) { toast(ex.message || 'Algo salió mal.', 'error'); }
    finally { if (b && b.isConnected) b.disabled = false; }
  };
  $('#chat-modal').hidden = false;
  setTimeout(() => $('input[type="text"], input[type="search"], textarea', f)?.focus(), 30);
}
function closeChatModal() { $('#chat-modal').hidden = true; $('#cm-body').innerHTML = ''; }

const pickRow = (type, name, value, icon, title, sub, search) => `<label class="pick" data-name="${esc(search.toLowerCase())}">
  <input type="${type}" name="${name}" value="${esc(value)}">${icon}<span><b>${esc(title)}</b><small>${esc(sub)}</small></span></label>`;
function peoplePicker(type, exclude = []) {
  const ppl = state.profiles.filter((u) => u.id !== state.user.id && !exclude.includes(u.id))
    .sort((a, b) => nameOf(a.id).localeCompare(nameOf(b.id), 'es'));
  if (!ppl.length) return '<p class="muted">No hay más personas para agregar.</p>';
  return `<input type="search" class="ms-filter" placeholder="Buscar persona" data-pick-filter aria-label="Buscar persona">
    <div class="pick-list">${ppl.map((u) => pickRow(type, 'user', u.id, avatarHTML(u, 'sm'), nameOf(u.id), `u/${u.username}`, `${nameOf(u.id)} ${u.display_name} ${u.username}`)).join('')}</div>`;
}

function openNewDM() {
  openChatModal('Nuevo mensaje directo', `${peoplePicker('radio')}<button type="submit" class="btn btn-primary btn-block">Abrir chat</button>`, async (fd) => {
    const u = fd.get('user');
    if (!u) { toast('Elige a una persona.', 'error'); return false; }
    closeChatModal(); await startDM(u);
  });
}
function openNewServer() {
  openChatModal('Crear servidor', `<label class="field"><span>Nombre del servidor</span><input type="text" name="name" maxlength="40" placeholder="ej. Los del colegio" required></label>
    <p class="cm-label">¿A quién invitas?</p>${peoplePicker('checkbox')}
    <button type="submit" class="btn btn-primary btn-block">Crear servidor</button>`, async (fd) => {
    const name = (fd.get('name') || '').trim();
    if (!name) { toast('Ponle un nombre al servidor.', 'error'); return false; }
    const id = await api.createServer(state.user.id, name, fd.getAll('user'));
    await reloadChats();
    closeChatModal(); openChat(id);
    toast(`Servidor “${name}” creado`);
  });
}
function openRenameServer() {
  const c = chatById(state.chat.active);
  if (!c) return;
  openChatModal('Nombre del servidor', `<label class="field"><span>Nuevo nombre</span><input type="text" name="name" maxlength="40" value="${esc(c.name || '')}" required></label>
    <button type="submit" class="btn btn-primary btn-block">Guardar</button>`, async (fd) => {
    const name = (fd.get('name') || '').trim();
    if (!name) return false;
    await api.renameChat(c.id, name);
    c.name = name; renderMessenger();
    toast('Nombre cambiado');
  });
}
function openNickname(userId) {
  if (!requireLogin('Inicia sesión para ponerle apodos a tus contactos.')) return;
  const u = profileOf(userId);
  openChatModal('Apodo del contacto', `<p class="muted">Solo tú ves este nombre. Déjalo vacío para usar su nombre: <b>${esc(u.display_name)}</b>.</p>
    <label class="field"><span>Apodo para u/${esc(u.username)}</span><input type="text" name="nick" maxlength="40" value="${esc(state.chat.names[userId] || '')}" placeholder="${esc(u.display_name)}"></label>
    <button type="submit" class="btn btn-primary btn-block">Guardar</button>`, async (fd) => {
    await chatLoading;
    if (!state.chat.ready) throw new Error('Los mensajes aún no están activados en esta página.');
    const nick = (fd.get('nick') || '').trim().slice(0, 40);
    await api.setContactName(state.user.id, userId, nick || null);
    if (nick) state.chat.names[userId] = nick; else delete state.chat.names[userId];
    if (state.view === 'messages') renderMessenger();
    renderProfileBanner();
    toast(nick ? `Ahora ves a u/${u.username} como “${nick}”` : 'Apodo quitado');
  });
}
function openAddMembers() {
  const c = chatById(state.chat.active);
  if (!c) return;
  openChatModal(`Agregar a ${c.name}`, `${peoplePicker('checkbox', c.members)}<button type="submit" class="btn btn-primary btn-block">Agregar</button>`, async (fd) => {
    const ids = fd.getAll('user');
    if (!ids.length) { toast('Elige al menos a una persona.', 'error'); return false; }
    await api.addMembers(c.id, ids);
    await reloadChats();
    toast(ids.length === 1 ? 'Persona agregada' : `${ids.length} personas agregadas`);
  });
}
// Reenviar un post o un mensaje a uno o varios chats (o a personas sin chat todavía)
async function openForward(payload, label) {
  if (!requireLogin('Inicia sesión para reenviar.')) return;
  await chatLoading;
  if (!state.chat.ready) return toast('Los mensajes aún no están activados en esta página.', 'error');
  const chats = sortedChats();
  const talked = new Set(chats.filter((c) => c.kind === 'dm').map(dmOther));
  const others = state.profiles.filter((u) => u.id !== state.user.id && !talked.has(u.id));
  const rows = chats.map((c) => pickRow('checkbox', 'chat', c.id, chatIcon(c, 'sm'), chatTitle(c),
    c.kind === 'dm' ? 'Mensaje directo' : `Servidor · ${c.members.length} miembros`, chatTitle(c)))
    .concat(others.map((u) => pickRow('checkbox', 'user', u.id, avatarHTML(u, 'sm'), nameOf(u.id), `Nuevo mensaje · u/${u.username}`, `${nameOf(u.id)} ${u.username}`)));
  openChatModal('Reenviar', `<div class="fwd-preview">${label}</div>
    <input type="search" class="ms-filter" placeholder="Buscar chat o persona" data-pick-filter aria-label="Buscar chat o persona">
    <div class="pick-list">${rows.join('') || '<p class="muted">Todavía no tienes chats.</p>'}</div>
    <label class="field"><span>Agrega un mensaje (opcional)</span><textarea name="note" rows="2" maxlength="2000" placeholder="¿Qué opinas?"></textarea></label>
    <button type="submit" class="btn btn-primary btn-block">Enviar</button>`, async (fd) => {
    const chatIds = fd.getAll('chat'), userIds = fd.getAll('user');
    if (!chatIds.length && !userIds.length) { toast('Elige al menos un chat o una persona.', 'error'); return false; }
    for (const u of userIds) chatIds.push(await api.openDM(state.user.id, u));
    if (userIds.length) await reloadChats();
    const note = (fd.get('note') || '').trim();
    for (const id of chatIds) await sendChat(id, { content: note || null, ...payload });
    const one = chatById(chatIds[0]);
    toast(chatIds.length === 1 && one ? `Enviado a ${chatTitle(one)}` : `Enviado a ${chatIds.length} chats`);
  });
}
const forwardPost = (p) => openForward({ post: postSnapshot(p) }, `<b>Post:</b> ${esc(p.title || p.content || '')}`);
function forwardMessage(m) {
  const f = m.forwarded || {};
  openForward({
    forwarded: {
      from: profileOf(m.user_id).display_name,
      content: m.content || f.content || null,
      media_url: m.media_url || f.media_url || null,
      media_type: m.media_type || f.media_type || null,
      post: m.post || f.post || null,
    },
  }, `<b>Mensaje de ${esc(nameOf(m.user_id))}:</b> ${esc(snippet(m).slice(0, 120))}`);
}

// Doble toque para confirmar (salir de un servidor, borrar un mensaje)
function confirmTap(btn, label) {
  if (btn.dataset.sure === '1') return true;
  btn.dataset.sure = '1';
  const old = btn.innerHTML;
  btn.innerHTML = label; btn.classList.add('danger');
  setTimeout(() => { if (btn.isConnected) { btn.dataset.sure = ''; btn.innerHTML = old; btn.classList.remove('danger'); } }, 3000);
  return false;
}

// ---------- Activo ahora (puntico verde) ----------
let presence = null;
const showMePresence = () => !!state.user && prefs.presence !== 'off';
function setOnline(ids) {
  state.online = ids;
  $$('.avatar[data-uid]').forEach((a) => a.classList.toggle('online', !!a.dataset.uid && ids.has(a.dataset.uid)));
  if (state.view === 'messages') renderChatHead();
}
function startPresence() {
  presence?.stop(); presence = null;
  if (!api.presence) return;
  try { presence = api.presence(setOnline); presence.set(showMePresence() ? state.user.id : null); }
  catch (e) { console.warn('No se pudo activar el estado en línea', e); }
}
function setPresencePref(on) {
  setPref('presence', on ? 'on' : 'off');
  presence?.set(showMePresence() ? state.user.id : null);
  toast(on ? 'Ahora los demás ven cuando estás activo' : 'Listo: nadie ve cuando estás activo');
}

// ---------- Stickers ----------
// Tu colección se guarda en tu cuenta (junto a tus preferencias) y en este navegador
const MAX_STICKERS = 60;
const stickerKey = () => `droppit-stickers-${state.user?.id || 'anon'}`;
function myStickers() {
  const fromAccount = state.user?.prefs?.stickers;
  if (Array.isArray(fromAccount)) return fromAccount.filter((u) => typeof u === 'string');
  try { return JSON.parse(LS.getItem(stickerKey()) || '[]'); } catch { return []; }
}
function saveStickers(list) {
  list = [...new Set(list)].slice(0, MAX_STICKERS);
  LS.setItem(stickerKey(), JSON.stringify(list));
  if (!state.user) return;
  state.user.prefs = { ...(state.user.prefs || {}), ...prefs, stickers: list };
  api.updateProfile(state.user.id, { prefs: state.user.prefs }).catch((e) => console.warn('No se guardaron los stickers en la cuenta', e));
  renderStickerPanel();
}
function addSticker(url) {
  const list = myStickers();
  if (list.includes(url)) { toast('Ese sticker ya está en tu colección'); return; }
  saveStickers([url, ...list]);
  toast('Sticker guardado. Búscalo en el botón de stickers 🙂');
}
// Recorta la foto en cuadrado, con esquinas redondas y borde blanco, como un sticker
async function makeStickerBlob(src) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('No se pudo abrir la imagen')); img.src = src; });
  const S = 320, pad = 10, border = 9, r = 58;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(0, 0, 0, .28)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  g.beginPath(); g.roundRect(pad, pad, S - 2 * pad, S - 2 * pad, r); g.fillStyle = '#fff'; g.fill();
  g.shadowColor = 'transparent';
  const i = pad + border, side = Math.min(img.naturalWidth, img.naturalHeight);
  g.save(); g.beginPath(); g.roundRect(i, i, S - 2 * i, S - 2 * i, r - border); g.clip();
  g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, i, i, S - 2 * i, S - 2 * i);
  g.restore();
  const type = document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/png';
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No se pudo crear el sticker'))), type, 0.9));
}
async function createSticker(src, isGif) {
  let url;
  if (isGif) url = src; // los GIF se guardan tal cual para que sigan moviéndose
  else {
    let blob;
    try { blob = await makeStickerBlob(src); }
    catch (e) { console.warn(e); url = src; } // si la imagen viene de un sitio que no deja recortarla, se usa entera
    if (blob) url = await api.uploadSticker(state.user, blob);
  }
  addSticker(url);
}
function stickerToolHTML(m) {
  if (!m.media_url || !state.user) return '';
  if (isSticker(m.media_url)) {
    return myStickers().includes(m.media_url.slice(0, -STICKER_TAG.length)) ? ''
      : '<button type="button" data-msg="save-sticker" title="Guardar este sticker" aria-label="Guardar este sticker"><svg><use href="#i-sticker"/></svg></button>';
  }
  return m.media_type === 'image' || m.media_type === 'gif'
    ? '<button type="button" data-msg="sticker" title="Hacer sticker" aria-label="Hacer sticker"><svg><use href="#i-sticker"/></svg></button>' : '';
}
async function stickerFromMessage(m, btn) {
  btn.disabled = true; toast('Creando sticker…');
  try { await createSticker(m.media_url, m.media_type === 'gif'); }
  catch (e) { toast('No se pudo crear el sticker: ' + e.message, 'error'); }
  finally { btn.disabled = false; }
}
async function stickerFromFile(file) {
  if (!file || !/^image\//.test(file.type)) { toast('Elige una foto o un GIF', 'error'); return; }
  toast('Creando sticker…');
  const local = URL.createObjectURL(file);
  try {
    if (file.type === 'image/gif') addSticker(await api.uploadSticker(state.user, file));
    else addSticker(await api.uploadSticker(state.user, await makeStickerBlob(local)));
  } catch (e) { toast('No se pudo crear el sticker: ' + e.message, 'error'); }
  finally { URL.revokeObjectURL(local); }
}
function renderStickerPanel() {
  const grid = $('#sticker-grid');
  if (!grid) return;
  const list = myStickers();
  grid.innerHTML = list.map((u) => `<div class="sticker-cell"><button type="button" class="sticker-send" data-url="${esc(u)}" title="Enviar sticker"><img src="${esc(u)}" alt="Sticker" loading="lazy"></button><button type="button" class="sticker-del" data-del="${esc(u)}" title="Quitar de mi colección" aria-label="Quitar de mi colección">×</button></div>`).join('')
    + '<label class="sticker-new" title="Crear sticker desde una foto"><svg><use href="#i-plus"/></svg><span>Desde una foto</span><input type="file" accept="image/*" hidden></label>';
  $('#sticker-empty').hidden = list.length > 0;
}
function toggleStickerPanel(open) {
  const p = $('#sticker-panel');
  open = open ?? p.hidden;
  p.hidden = !open;
  $('#ms-sticker-btn').classList.toggle('on', open);
  if (open) renderStickerPanel();
}
function bindStickers() {
  $('#ms-sticker-btn').addEventListener('click', () => toggleStickerPanel());
  const p = $('#sticker-panel');
  p.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { saveStickers(myStickers().filter((u) => u !== del.dataset.del)); return; }
    const b = e.target.closest('.sticker-send');
    const c = chatById(state.chat.active);
    if (!b || !c) return;
    toggleStickerPanel(false);
    try { await sendChat(c.id, { mediaUrl: b.dataset.url + STICKER_TAG, mediaType: 'image' }); }
    catch (ex) { toast('No se pudo enviar el sticker: ' + ex.message, 'error'); }
  });
  p.addEventListener('change', (e) => { if (e.target.type === 'file') { stickerFromFile(e.target.files[0]); e.target.value = ''; } });
  document.addEventListener('click', (e) => { if (!p.hidden && !e.target.closest('#sticker-panel, #ms-sticker-btn')) toggleStickerPanel(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !p.hidden) toggleStickerPanel(false); });
}

function bindChat() {
  const ms = $('#messenger');
  ms.addEventListener('click', async (e) => {
    const item = e.target.closest('[data-chat-id]');
    if (item) return openChat(item.dataset.chatId);
    const du = e.target.closest('[data-dm-user]');
    if (du) { state.chat.filter = ''; $('#ms-filter').value = ''; return startDM(du.dataset.dmUser); }
    const b = e.target.closest('[data-chat]');
    if (b) {
      const a = b.dataset.chat;
      if (a === 'new-dm') openNewDM();
      if (a === 'new-server') openNewServer();
      if (a === 'back') { state.chat.active = null; renderMessenger(); }
      if (a === 'nickname') openNickname(dmOther(chatById(state.chat.active)));
      if (a === 'rename') openRenameServer();
      if (a === 'add-members') openAddMembers();
      if (a === 'unattach') setChatFile(null);
      if (a === 'cancel-reply') { state.chat.reply = null; renderReply(); }
      if (a === 'cancel-edit') cancelMessageEdit();
      if (a === 'leave' && confirmTap(b, '¿Seguro? Toca otra vez')) {
        const c = chatById(state.chat.active);
        try { await api.leaveChat(c.id, state.user.id); state.chat.active = null; await reloadChats(); toast(`Saliste de ${c.name}`); }
        catch (ex) { toast('No se pudo salir: ' + ex.message, 'error'); }
      }
      return;
    }
    const mb = e.target.closest('[data-msg]');
    if (!mb) return;
    const a = mb.dataset.msg;
    if (a === 'open-post') { state.query = ''; $('#search').value = ''; openPost(mb.dataset.pid); return; }
    if (a === 'jump') {
      const el = $(`.msg[data-mid="${CSS.escape(mb.dataset.ref)}"]`, ms);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); }
      return;
    }
    const m = (state.chat.msgs[state.chat.active] || []).find((x) => x.id === mb.closest('.msg')?.dataset.mid);
    if (!m) return;
    if (a === 'reply') { if (state.chat.edit) cancelMessageEdit(); state.chat.reply = m.id; renderReply(); $('#ms-text').focus(); }
    if (a === 'react-pick') openReactPicker(mb.closest('.msg'));
    if (a === 'react') { $$('.react-picker').forEach((x) => x.remove()); toggleReaction(m, mb.dataset.emoji); }
    if (a === 'edit') startMessageEdit(m);
    if (a === 'report') openReport('message', m);
    if (a === 'forward') forwardMessage(m);
    if (a === 'sticker') stickerFromMessage(m, mb);
    if (a === 'save-sticker') addSticker(m.media_url.slice(0, -STICKER_TAG.length));
    if (a === 'delete' && confirmTap(mb, '<svg><use href="#i-trash"/></svg>')) {
      try { await api.deleteMessage(m.id); chatLive.onMessageDeleted(m.id); }
      catch (ex) { toast('No se pudo borrar: ' + ex.message, 'error'); }
    }
  });
  $('#ms-filter').addEventListener('input', (e) => { state.chat.filter = e.target.value.trim(); renderChatList(); });
  $('#ms-form').addEventListener('submit', onChatSubmit);
  bindStickers();
  $('#ms-file').addEventListener('change', (e) => setChatFile(e.target.files[0]));
  const ta = $('#ms-text');
  ta.addEventListener('input', () => { autosizeChat(); sendTyping(!ta.value.trim()); });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ms-form').requestSubmit(); }
    if (e.key === 'Escape' && state.chat.edit) cancelMessageEdit();
  });
  ta.addEventListener('paste', (e) => {
    const f = [...(e.clipboardData?.files || [])].find((x) => mediaKind(x));
    if (f) { e.preventDefault(); setChatFile(f); }
  });

  // Arrastrar: se puede soltar sobre el chat abierto o encima de cualquier chat de la lista
  let depth = 0, internal = false;
  const accepts = (e) => [...(e.dataTransfer?.types || [])].some((t) => ['Files', 'text/uri-list', 'text/html', 'text/plain'].includes(t));
  const clearTargets = () => $$('.ms-item.drop-target', ms).forEach((x) => x.classList.remove('drop-target'));
  const hide = () => { depth = 0; $('#ms-drop').hidden = true; ms.classList.remove('dragging'); clearTargets(); };
  ms.addEventListener('dragstart', () => { internal = true; });
  ms.addEventListener('dragend', () => { internal = false; });
  ms.addEventListener('dragenter', (e) => {
    if (!accepts(e)) return;
    e.preventDefault(); depth++;
    ms.classList.add('dragging');
    $('#ms-drop').hidden = !state.chat.active || internal;
  });
  ms.addEventListener('dragover', (e) => {
    if (!accepts(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    clearTargets();
    e.target.closest('.ms-item[data-chat-id]')?.classList.add('drop-target');
  });
  ms.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) hide(); });
  ms.addEventListener('drop', (e) => {
    e.preventDefault();
    const onItem = e.target.closest('.ms-item[data-chat-id]')?.dataset.chatId;
    hide();
    const target = onItem || (internal ? null : state.chat.active);
    internal = false;
    if (!target) return toast('Suelta encima de un chat de la lista, o abre uno primero.');
    sendDropped(target, e.dataTransfer);
  });
  // Fuera del chat, soltar un archivo no debe abrirlo en la pestaña
  document.addEventListener('dragover', (e) => { if (document.body.classList.contains('in-chat')) e.preventDefault(); });
  document.addEventListener('drop', (e) => { if (document.body.classList.contains('in-chat') && !ms.contains(e.target)) e.preventDefault(); });

  // Ventana del chat
  const cm = $('#chat-modal');
  cm.addEventListener('click', (e) => { if (e.target === cm || e.target.closest('[data-cm-close]')) closeChatModal(); });
  cm.addEventListener('input', (e) => {
    if (!e.target.matches('[data-pick-filter]')) return;
    const q = e.target.value.trim().toLowerCase();
    $$('.pick', cm).forEach((r) => { r.hidden = !!q && !r.dataset.name.includes(q); });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cm.hidden) closeChatModal(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.view === 'messages' && state.chat.active) { markRead(state.chat.active); renderChatList(); }
  });
  // Al cargar imágenes, el chat se queda pegado abajo
  $('#ms-msgs').addEventListener('load', (e) => {
    const box = $('#ms-msgs');
    if (e.target.tagName === 'IMG' && box.scrollHeight - box.scrollTop - box.clientHeight < 400) box.scrollTop = box.scrollHeight;
  }, true);
}

// =====================================================================
//  COMENTARIOS, PÁGINA DE CADA POST, EDITAR, REPORTAR, BLOQUEAR,
//  NOTIFICACIONES, REACCIONES, COMUNIDADES NUEVAS E INSTALAR LA APP
//  (con Supabase necesitan supabase/extras.sql)
// =====================================================================
const EXTRAS_MSG = 'Esta función aún no está activada: el dueño del proyecto de Supabase debe ejecutar una vez el archivo supabase/extras.sql.';
function needExtras() {
  if (xs.ready) return true;
  toast(xs.ready === null ? 'Un momento, todavía está cargando…' : EXTRAS_MSG, 'error');
  return false;
}
const isBlocked = (id) => !!id && xs.blocked.has(id);
const currentPost = () => state.posts.find((p) => String(p.id) === String(state.postId));

let extrasUnsub = null;
async function startExtras() {
  extrasUnsub?.(); extrasUnsub = null;
  Object.assign(xs, { ready: null, notifs: [], blocked: new Set(), comments: {}, replyTo: null, editComment: null, editingPost: null });
  renderBell();
  if (!api.extrasReady) { xs.ready = false; return; }
  try {
    xs.ready = await api.extrasReady();
    if (xs.ready) {
      const me = state.user?.id;
      const [counts, communities, blocked, notifs, members] = await Promise.all([
        api.commentCounts(), api.listCommunities(), me ? api.listBlocks(me) : [], me ? api.listNotifications(me) : [],
        api.listMembers ? api.listMembers().catch(() => []) : []]);
      xs.counts = counts; xs.blocked = new Set(blocked); xs.notifs = notifs;
      xs.members = {}; members.forEach((m) => setMember(m.community_id, m.user_id, true));
      addCommunities(communities);
      extrasUnsub = api.subscribeExtras(me, extrasLive);
    }
  } catch (e) { console.error(e); xs.ready = false; }
  renderBell(); renderAll();
  if (state.view === 'post') loadComments(state.postId);
}

// Guarda lo que estás escribiendo (comentarios, editar post) cuando la página se vuelve a dibujar
const draftKey = (f) => (f.dataset.cform ? `c|${f.dataset.cform}|${f.dataset.target}` : `p|${f.dataset.pedit}`);
function keepDrafts(render) {
  const saved = $$('.c-form, .post-edit').map((f) => {
    const fields = $$('input, textarea', f);
    return { key: draftKey(f), vals: fields.map((x) => x.value), focus: fields.indexOf(document.activeElement) };
  });
  render();
  saved.forEach((d) => {
    const f = $$('.c-form, .post-edit').find((x) => draftKey(x) === d.key);
    if (!f) return;
    const fields = $$('input, textarea', f);
    d.vals.forEach((v, i) => { if (fields[i]) fields[i].value = v; });
    if (d.focus >= 0) fields[d.focus]?.focus();
  });
}

// ---------- Página de cada post (enlace #post-ID) ----------
function clearPostHash() { if (location.hash.startsWith('#post-')) history.replaceState(null, '', location.pathname + location.search); }
function openPost(id) {
  if (location.hash === '#post-' + id) routeFromHash();
  else location.hash = 'post-' + id;
}
function leavePost() {
  history.pushState(null, '', location.pathname + location.search);
  routeFromHash();
}
function routeFromHash() {
  const m = location.hash.match(/^#post-(.+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    Object.assign(state, { view: 'post', postId: id, channel: null, author: null, flair: null });
    Object.assign(xs, { replyTo: null, editComment: null });
    renderAll(); window.scrollTo({ top: 0 });
    loadComments(id);
    // Un post viejo que no está en el feed se busca aparte
    if (!currentPost() && state.posts.length && api.getPost) {
      api.getPost(id).then((p) => {
        if (p && !state.posts.some((x) => x.id === p.id)) { state.posts.push(p); renderAll(); }
      }).catch(() => {});
    }
  } else if (state.view === 'post') {
    state.view = 'all'; state.postId = null;
    renderAll();
  }
}
function postPageHTML() {
  const p = currentPost();
  const back = '<button type="button" class="btn btn-ghost btn-sm back-btn" data-act="back"><svg><use href="#i-back"/></svg> Volver al feed</button>';
  if (!p) return back + `<div class="empty card"><p>${state.posts.length ? 'Este post no existe o fue borrado.' : 'Cargando post…'}</p></div>`;
  if (isBlocked(p.user_id)) return back + '<div class="empty card"><p>Bloqueaste a la persona que publicó esto. Desbloquéala desde su perfil para verlo.</p></div>';
  return back + postHTML(p) + commentsHTML(p);
}

// ---------- Comentarios ----------
const commentLabel = (p) => { const n = xs.counts[String(p.id)] || 0; return n ? `${n} comentario${n === 1 ? '' : 's'}` : 'Comentar'; };
function updateCommentCount(postId) {
  $$(`.post[data-id="${CSS.escape(String(postId))}"] [data-act="comments"] span`).forEach((el) => {
    const p = state.posts.find((x) => String(x.id) === String(postId));
    if (p) el.textContent = commentLabel(p);
  });
}
async function loadComments(postId) {
  if (!xs.ready || postId == null) return;
  try { xs.comments[String(postId)] = await api.listComments(postId); }
  catch (e) { xs.comments[String(postId)] = []; toast('No se pudieron cargar los comentarios: ' + e.message, 'error'); }
  xs.counts[String(postId)] = xs.comments[String(postId)].length;
  renderComments();
  if (xs.focusComment) {
    const el = document.getElementById('c-' + xs.focusComment);
    xs.focusComment = null;
    if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
  }
}
// Archivo adjunto de cada formulario de comentario (se conserva aunque la lista se vuelva a dibujar)
const cFiles = new Map();
function setCommentFile(key, file, redraw = true) {
  const old = cFiles.get(key);
  if (old) URL.revokeObjectURL(old.url);
  cFiles.delete(key);
  if (file) {
    const kind = mediaKind(file);
    if (!kind) { toast('Solo se pueden adjuntar imágenes, GIF, video o MP3.', 'error'); return; }
    if (file.size > MAX_MB * 1024 * 1024) { toast(`El archivo pesa más de ${MAX_MB} MB.`, 'error'); return; }
    cFiles.set(key, { file, kind, url: URL.createObjectURL(file) });
  }
  if (redraw) renderComments();
}
function commentFormHTML(kind, value = '', target = '') {
  const ph = { new: 'Escribe un comentario…', reply: 'Escribe tu respuesta…', edit: '' }[kind];
  const label = { new: 'Comentar', reply: 'Responder', edit: 'Guardar' }[kind];
  const key = `${kind}:${target}`;
  const file = kind === 'edit' ? null : cFiles.get(key);
  const attach = kind === 'edit' ? '' : `<label class="btn btn-ghost btn-sm c-attach" title="Adjuntar imagen, GIF, video o MP3"><svg><use href="#i-image"/></svg> <span>Imagen, GIF, video o MP3</span><input type="file" class="c-file" accept="image/*,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp3,.mp3,.mp4" hidden></label>`;
  return `<form class="c-form" data-cform="${kind}" data-target="${esc(target)}" data-ckey="${esc(key)}">
    <textarea name="text" rows="2" maxlength="2000" placeholder="${ph}${kind === 'edit' ? '' : ' (también puedes arrastrar o pegar una imagen)'}">${esc(value)}</textarea>
    ${file ? `<div class="c-preview">${chatMediaHTML(file.url, file.kind)}<button type="button" class="c-rm" data-cact="rm-file" aria-label="Quitar archivo">×</button></div>` : ''}
    <div class="c-form-bar">${attach}${kind === 'new' ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-cact="cancel">Cancelar</button>'}<button type="submit" class="btn btn-primary btn-sm">${label}</button></div>
  </form>`;
}
function commentHTML(c, p, depth) {
  const u = profileOf(c.user_id);
  const mine = c.user_id === state.user?.id;
  const editing = xs.editComment === c.id;
  const tools = !state.user || editing ? '' : `<div class="c-actions">
      ${depth < 6 ? '<button type="button" data-cact="reply"><svg><use href="#i-reply"/></svg> Responder</button>' : ''}
      ${mine ? '<button type="button" data-cact="edit"><svg><use href="#i-edit"/></svg> Editar</button>' : ''}
      ${mine || p.user_id === state.user.id ? '<button type="button" data-cact="delete"><svg><use href="#i-trash"/></svg> Borrar</button>' : ''}
      ${mine ? '' : '<button type="button" data-cact="report"><svg><use href="#i-flag"/></svg> Reportar</button>'}
    </div>`;
  return `<div class="comment" id="c-${esc(c.id)}" data-cid="${esc(c.id)}">
    ${avatarHTML(u, 'sm')}
    <div class="c-body">
      <div class="c-meta"><button type="button" class="by" data-act="author" data-uid="${esc(c.user_id)}">${esc(nameOf(c.user_id))}</button>
        <small>u/${esc(u.username)}</small>${c.user_id === p.user_id ? '<span class="op-tag">autor</span>' : ''}
        <time datetime="${esc(c.created_at)}" title="${esc(new Date(c.created_at).toLocaleString('es'))}">${timeAgo(c.created_at)}</time>${c.edited_at ? '<small class="edited">(editado)</small>' : ''}</div>
      ${editing ? commentFormHTML('edit', c.content, c.id) : `${c.content ? `<p class="c-text">${linkify(c.content)}</p>` : ''}${chatMediaHTML(c.media_url, c.media_type)}`}
      ${tools}
      ${xs.replyTo === c.id ? commentFormHTML('reply', '', c.id) : ''}
    </div>
  </div>`;
}
function commentsHTML(p) {
  if (xs.ready === false) return `<section id="comments" class="card comments"><h3>Comentarios</h3><p class="muted">${esc(EXTRAS_MSG)}</p></section>`;
  const list = xs.comments[String(p.id)];
  const visible = (list || []).filter((c) => !isBlocked(c.user_id));
  const kids = {};
  visible.forEach((c) => { (kids[c.parent_id || 'root'] ||= []).push(c); });
  const tree = (pid, depth) => (kids[pid] || []).map((c) => commentHTML(c, p, depth)
    + (kids[c.id] ? `<div class="c-replies">${tree(c.id, depth + 1)}</div>` : '')).join('');
  const n = visible.length;
  return `<section id="comments" class="card comments">
    <h3>${list ? `${n} comentario${n === 1 ? '' : 's'}` : 'Comentarios'}</h3>
    ${state.user ? commentFormHTML('new') : '<button type="button" class="btn btn-soft btn-sm" data-auth="login">Inicia sesión para comentar</button>'}
    <div class="c-list">${list ? (tree('root', 0) || '<p class="muted c-empty">Nadie ha comentado todavía. ¡Sé el primero!</p>') : '<p class="muted">Cargando comentarios…</p>'}</div>
  </section>`;
}
function renderComments() {
  const p = currentPost();
  if (!$('#comments') || !p) return;
  keepDrafts(() => { $('#comments').outerHTML = commentsHTML(p); });
  updateCommentCount(p.id);
}
async function onCommentSubmit(f) {
  const p = currentPost();
  if (!p || !requireLogin('Inicia sesión para comentar.') || !needExtras()) return;
  const text = f.elements.text.value.trim();
  const kind = f.dataset.cform, target = f.dataset.target;
  const cf = kind === 'edit' ? null : cFiles.get(f.dataset.ckey);
  if (!text && !cf) return;
  const btn = $('button[type="submit"]', f);
  btn.disabled = true;
  try {
    const c = kind === 'edit'
      ? await api.editComment(target, text)
      : await api.addComment({ postId: p.id, parentId: kind === 'reply' ? target : null, content: text, user: state.user, file: cf?.file });
    f.elements.text.value = '';
    if (cf) setCommentFile(f.dataset.ckey, null, false);
    if (kind === 'edit') xs.editComment = null;
    if (kind === 'reply') xs.replyTo = null;
    extrasLive.onComment(c, kind !== 'edit');
  } catch (e) { toast('No se pudo guardar el comentario: ' + e.message, 'error'); }
  finally { if (btn.isConnected) btn.disabled = false; }
}
// Quita un comentario y sus respuestas
function withoutThread(list, id) {
  const gone = new Set([id]);
  let grew = true;
  while (grew) { grew = false; list.forEach((c) => { if (c.parent_id && gone.has(c.parent_id) && !gone.has(c.id)) { gone.add(c.id); grew = true; } }); }
  return list.filter((c) => !gone.has(c.id));
}
async function onCommentAction(b) {
  const a = b.dataset.cact;
  const p = currentPost();
  const cid = b.closest('.comment')?.dataset.cid;
  const c = p && (xs.comments[String(p.id)] || []).find((x) => x.id === cid);
  if (a === 'rm-file') { setCommentFile(b.closest('.c-form').dataset.ckey, null); return; }
  if (a === 'cancel') { const k = b.closest('.c-form')?.dataset.ckey; if (k && cFiles.has(k)) setCommentFile(k, null, false); xs.replyTo = null; xs.editComment = null; renderComments(); return; }
  if (!c) return;
  if (a === 'reply') { xs.replyTo = c.id; xs.editComment = null; renderComments(); $(`.c-form[data-cform="reply"] textarea`)?.focus(); }
  if (a === 'edit') { xs.editComment = c.id; xs.replyTo = null; renderComments(); $(`.c-form[data-cform="edit"] textarea`)?.focus(); }
  if (a === 'report') openReport('comment', c);
  if (a === 'delete' && confirmTap(b, '¿Seguro? Toca otra vez')) {
    try { await api.deleteComment(c.id); extrasLive.onCommentDeleted(c.id); toast('Comentario borrado'); }
    catch (e) { toast('No se pudo borrar: ' + e.message, 'error'); }
  }
}

// ---------- Editar posts ----------
function postEditHTML(p) {
  return `<form class="post-edit" data-pedit="${esc(p.id)}">
    <input name="title" type="text" maxlength="300" required value="${esc(p.title || '')}" placeholder="Título" aria-label="Título" />
    <textarea name="content" rows="4" maxlength="1000" placeholder="Texto (opcional)" aria-label="Texto">${esc(p.content || '')}</textarea>
    <div class="c-form-bar"><button type="button" class="btn btn-ghost btn-sm" data-act="cancel-edit">Cancelar</button><button type="submit" class="btn btn-primary btn-sm">Guardar cambios</button></div>
  </form>`;
}
function startPostEdit(p) {
  if (!needExtras()) return;
  xs.editingPost = p.id;
  renderFeed();
  $(`.post-edit[data-pedit="${CSS.escape(String(p.id))}"] textarea`)?.focus();
}
async function savePostEdit(f) {
  const p = state.posts.find((x) => String(x.id) === f.dataset.pedit);
  if (!p) return;
  const title = f.elements.title.value.trim(), content = f.elements.content.value.trim();
  if (!title) return toast('El post necesita un título.');
  const btn = $('button[type="submit"]', f);
  btn.disabled = true;
  try {
    const upd = await api.editPost(p.id, { title, content });
    xs.editingPost = null;
    live.onPostEdited(upd);
    toast('Post editado');
  } catch (e) { toast('No se pudo editar: ' + e.message, 'error'); if (btn.isConnected) btn.disabled = false; }
}

// ---------- Reportar ----------
const REPORT_REASONS = ['Acoso o bullying', 'Odio o discriminación', 'Violencia o amenazas', 'Contenido sexual', 'Spam o estafa', 'Publica datos personales de alguien', 'Se hace pasar por otra persona', 'Otra cosa'];
function snapshotOf(type, t) {
  if (type === 'post') return { title: t.title, content: t.content, image_url: t.image_url, user_id: t.user_id, channel: t.channel };
  if (type === 'comment') return { content: t.content, user_id: t.user_id, post_id: t.post_id };
  if (type === 'message') return { content: t.content, media_url: t.media_url, user_id: t.user_id, chat_id: t.chat_id };
  return { username: t.username, display_name: t.display_name, bio: t.bio || null };
}
function openReport(type, target) {
  if (!requireLogin('Inicia sesión para reportar.') || !needExtras()) return;
  const author = type === 'user' ? target.id : target.user_id;
  const what = { post: 'este post', comment: 'este comentario', message: 'este mensaje', user: `a u/${profileOf(author).username}` }[type];
  openChatModal(`Reportar ${what}`, `
    <p class="muted">La persona reportada no sabrá que fuiste tú. El equipo de Droppit lo revisa según las <a href="reglas.html" target="_blank" rel="noopener">reglas de la comunidad</a>.</p>
    <div class="reasons" role="radiogroup" aria-label="Motivo">${REPORT_REASONS.map((r) => `<label class="reason"><input type="radio" name="reason" value="${esc(r)}" required><span>${esc(r)}</span></label>`).join('')}</div>
    <label class="field"><span>Cuéntanos más (opcional)</span><textarea name="details" rows="3" maxlength="1000"></textarea></label>
    ${author !== state.user.id && !isBlocked(author) ? `<label class="switch"><input type="checkbox" name="block"><span class="slider"></span><span>También bloquear a u/${esc(profileOf(author).username)}</span></label>` : ''}
    <button type="submit" class="btn btn-primary btn-block">Enviar reporte</button>`, async (fd) => {
    await api.report({ user: state.user, type, id: target.id, reason: fd.get('reason'), details: String(fd.get('details') || '').trim(), snapshot: snapshotOf(type, target) });
    if (fd.get('block')) await setBlocked(author, true);
    toast('Gracias por avisar. El equipo de Droppit lo va a revisar.');
  });
}

// ---------- Bloquear ----------
async function setBlocked(userId, on) {
  const me = state.user.id;
  on ? xs.blocked.add(userId) : xs.blocked.delete(userId);
  try { on ? await api.block(me, userId) : await api.unblock(me, userId); }
  catch (e) { on ? xs.blocked.delete(userId) : xs.blocked.add(userId); throw e; }
  renderAll(); renderBell();
  if (state.view === 'messages') renderMessenger();
  if (state.view === 'post') renderComments();
}
function toggleBlock(userId) {
  if (!requireLogin() || !needExtras() || userId === state.user.id) return;
  const u = profileOf(userId);
  if (isBlocked(userId)) {
    setBlocked(userId, false).then(() => toast(`Desbloqueaste a u/${u.username}`)).catch((e) => toast('No se pudo desbloquear: ' + e.message, 'error'));
    return;
  }
  openChatModal(`¿Bloquear a u/${u.username}?`, `
    <p>Ya no verás sus posts, comentarios ni mensajes, y no podrá escribirte por mensaje directo. No le avisamos que lo bloqueaste.</p>
    <p class="muted">Puedes desbloquearlo cuando quieras desde su perfil.</p>
    <button type="submit" class="btn btn-primary btn-block">Bloquear</button>`, async () => {
    await setBlocked(userId, true);
    toast(`Bloqueaste a u/${u.username}`);
  });
}

// ---------- Notificaciones ----------
const unreadNotifs = () => xs.notifs.filter((n) => !n.read_at && !isBlocked(n.actor_id)).length;
function notifText(n, html = true) {
  const who = html ? `<b>${esc(nameOf(n.actor_id))}</b>` : nameOf(n.actor_id);
  const p = n.post_id != null && state.posts.find((x) => String(x.id) === String(n.post_id));
  let t = p ? `“${(p.title || p.content || '').slice(0, 60)}”` : 'tu post';
  if (html) t = esc(t);
  if (n.kind === 'follow') return `${who} empezó a seguirte`;
  if (n.kind === 'reply') return `${who} respondió tu comentario en ${t}`;
  return `${who} comentó tu post ${t}`;
}
function renderBell() {
  $('#notif-wrap').hidden = !state.user || !xs.ready;
  const n = unreadNotifs();
  const b = $('#notif-badge');
  b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n);
}
function renderNotifPanel() {
  const list = xs.notifs.filter((n) => !isBlocked(n.actor_id));
  $('#notif-panel').innerHTML = `<div class="notif-head"><b>Notificaciones</b></div>
    <div class="notif-list">${list.length ? list.map((n) => `<button type="button" class="notif ${n.read_at ? '' : 'unread'}" data-nid="${esc(n.id)}">${avatarHTML(profileOf(n.actor_id), 'sm')}<span><span class="notif-text">${notifText(n)}</span><small>${timeAgo(n.created_at)}</small></span></button>`).join('')
    : '<p class="muted notif-empty">Aquí te avisamos cuando alguien comente tus posts, responda tus comentarios o empiece a seguirte.</p>'}</div>`;
}
function toggleNotifs(open) {
  const panel = $('#notif-panel');
  open = open ?? panel.hidden;
  if (open === !panel.hidden) return;
  panel.hidden = !open;
  $('#notif-btn').setAttribute('aria-expanded', String(open));
  if (open) {
    toggleMenu(false);
    renderNotifPanel();
    markNotifsRead(); // las nuevas siguen resaltadas mientras el panel está abierto
  }
}
async function markNotifsRead() {
  if (!unreadNotifs()) return;
  const now = new Date().toISOString();
  xs.notifs.forEach((n) => { n.read_at ||= now; });
  renderBell();
  try { await api.markNotificationsRead(state.user.id); } catch (e) { console.warn(e); }
}
function openNotif(id) {
  const n = xs.notifs.find((x) => x.id === id);
  toggleNotifs(false);
  if (!n) return;
  if (n.kind === 'follow') { clearPostHash(); Object.assign(state, { view: 'all', author: n.actor_id, channel: null }); renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  xs.focusComment = n.comment_id;
  openPost(n.post_id);
}

// ---------- Reacciones en los mensajes ----------
const REACTIONS = ['👍', '😂', '❤️', '😮', '😢', '🔥'];
function reactsHTML(m) {
  const list = (xs.reactions[m.id] || []).filter((r) => !isBlocked(r.user_id));
  if (!list.length) return '';
  const by = {};
  list.forEach((r) => { (by[r.emoji] ||= []).push(r.user_id); });
  return `<div class="msg-reacts">${Object.entries(by).map(([e, ids]) => `<button type="button" class="react ${ids.includes(state.user?.id) ? 'mine' : ''}" data-msg="react" data-emoji="${esc(e)}" title="${esc(ids.map(nameOf).join(', '))}">${esc(e)} <b>${ids.length}</b></button>`).join('')}</div>`;
}
async function loadReactions(msgs) {
  if (!xs.ready || !msgs?.length) return;
  try {
    const rows = await api.listReactions(msgs.map((m) => m.id));
    msgs.forEach((m) => { xs.reactions[m.id] = []; });
    rows.forEach((r) => { (xs.reactions[r.message_id] ||= []).push({ user_id: r.user_id, emoji: r.emoji }); });
    if (state.view === 'messages') renderMessages(false);
  } catch (e) { console.warn('No se cargaron las reacciones', e); }
}
function applyReaction(r, on) {
  const list = (xs.reactions[r.message_id] ||= []);
  const i = list.findIndex((x) => x.user_id === r.user_id && x.emoji === r.emoji);
  if (on && i < 0) list.push({ user_id: r.user_id, emoji: r.emoji });
  if (!on && i >= 0) list.splice(i, 1);
  const el = $(`.msg[data-mid="${CSS.escape(r.message_id)}"] .msg-body`);
  if (!el) return;
  $('.msg-reacts', el)?.remove();
  el.insertAdjacentHTML('beforeend', reactsHTML({ id: r.message_id }));
}
async function toggleReaction(m, emoji) {
  if (!needExtras()) return;
  const me = state.user.id;
  const had = (xs.reactions[m.id] || []).some((r) => r.user_id === me && r.emoji === emoji);
  applyReaction({ message_id: m.id, user_id: me, emoji }, !had);
  try { had ? await api.unreact(m.id, state.user, emoji) : await api.react(m.id, state.user, emoji); }
  catch (e) { applyReaction({ message_id: m.id, user_id: me, emoji }, had); toast('No se pudo reaccionar: ' + e.message, 'error'); }
}
function openReactPicker(msgEl) {
  $$('.react-picker').forEach((x) => x.remove());
  msgEl.insertAdjacentHTML('beforeend', `<div class="react-picker" role="menu">${REACTIONS.map((e) => `<button type="button" data-msg="react" data-emoji="${e}" aria-label="Reaccionar con ${e}">${e}</button>`).join('')}</div>`);
}

// ---------- Editar mensajes ----------
function startMessageEdit(m) {
  if (!needExtras()) return;
  state.chat.edit = m.id; state.chat.reply = null;
  const ta = $('#ms-text');
  ta.value = m.content || ''; autosizeChat();
  renderReply(); ta.focus();
}
function cancelMessageEdit() { state.chat.edit = null; $('#ms-text').value = ''; autosizeChat(); renderReply(); }
async function saveMessageEdit() {
  const id = state.chat.edit;
  const m = (state.chat.msgs[state.chat.active] || []).find((x) => x.id === id);
  if (!m) { cancelMessageEdit(); return; }
  const content = $('#ms-text').value.trim();
  if (!content) { toast('El mensaje no puede quedar vacío. Si quieres quitarlo, bórralo.'); return; }
  if (content === m.content) { cancelMessageEdit(); return; }
  const btn = $('#ms-send');
  btn.disabled = true;
  try { chatLive.onMessageEdited(await api.editMessage(id, content)); cancelMessageEdit(); }
  catch (e) { toast('No se pudo editar: ' + e.message, 'error'); }
  finally { btn.disabled = false; }
}

// ---------- Comunidades nuevas ----------
const BUILTIN_CHANNELS = new Set(CHANNELS.map((c) => c.id));
function addCommunities(list) {
  list.forEach((c) => {
    if (BUILTIN_CHANNELS.has(c.id)) return;
    const item = { id: c.id, name: c.name, description: c.description || '', owner_id: c.owner_id, custom: true };
    const i = CHANNELS.findIndex((x) => x.id === c.id);
    if (i >= 0) CHANNELS[i] = item; else CHANNELS.push(item);
  });
  renderChannelSelect();
}
// ---------- Buscador: mientras escribes aparecen los foros (como d/anime) ----------
// Enter o "Buscar posts" filtra las publicaciones; tocar un foro lo abre.
const SUGGEST_COLORS = ['#2f7bff', '#16a34a', '#e11d74', '#ea580c', '#7c3aed', '#0891b2', '#dc2626', '#ca8a04'];
function suggestColor(id) { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return SUGGEST_COLORS[h % SUGGEST_COLORS.length]; }
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function matchForums(q) {
  const t = fold(q).replace(/^d\//, '').trim();
  if (!t) return [];
  const scored = [];
  CHANNELS.forEach((c) => {
    const id = fold(c.id), name = fold(c.name), desc = fold(c.description);
    const s = id.startsWith(t) ? 0 : name.startsWith(t) ? 1 : id.includes(t) || name.includes(t) ? 2 : desc.includes(t) ? 3 : -1;
    if (s >= 0) scored.push([s, c]);
  });
  return scored.sort((a, b) => a[0] - b[0] || a[1].id.localeCompare(b[1].id)).slice(0, 8).map((x) => x[1]);
}
function forumLine(c) {
  const posts = state.posts.filter((p) => p.channel === c.id);
  const last = posts.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
  if (last?.title) return `${membersLabel(memberCount(c.id))} · ${last.title}`;
  const members = membersLabel(memberCount(c.id));
  if (c.description) return `${members} · ${c.description}`;
  return `${members} · ${posts.length} post${posts.length === 1 ? '' : 's'}`;
}
function setupSearchSuggest() {
  const input = $('#search');
  const box = document.createElement('div');
  box.id = 'search-suggest'; box.className = 'search-suggest'; box.hidden = true; box.setAttribute('role', 'listbox');
  input.closest('.search').appendChild(box);
  input.setAttribute('autocomplete', 'off');
  let sel = -1;
  const items = () => $$('.sg-item', box);
  const close = () => { box.hidden = true; sel = -1; };
  const searchPosts = (q) => { state.query = q.trim(); close(); input.blur(); clearPostHash?.(); if (state.view === 'post') state.view = 'all'; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const openForum = (id) => { state.channel = id; state.author = null; state.query = ''; input.value = ''; close(); input.blur(); clearPostHash?.(); if (state.view === 'post') state.view = 'all'; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const draw = () => {
    const q = input.value.trim();
    if (!q) { close(); if (state.query) { state.query = ''; renderFeed(); } return; }
    const forums = matchForums(q);
    const words = q.replace(/^d\//i, '');
    box.innerHTML = `<button type="button" class="sg-item sg-query" data-q="${esc(words)}"><svg><use href="#i-search"/></svg><span>Buscar posts con <b>${esc(words)}</b></span></button>
      ${forums.length ? `<div class="sg-head">Foros</div>` : ''}
      ${forums.map((c) => `<button type="button" class="sg-item sg-forum" data-forum="${esc(c.id)}">
        <span class="sg-icon" style="background:${suggestColor(c.id)}">${esc(c.id[0].toUpperCase())}</span>
        <span class="sg-text"><b>d/${esc(c.id)}</b><small>${esc(forumLine(c))}</small></span></button>`).join('')}
      ${forums.length ? '' : '<p class="sg-empty">No hay foros con ese nombre. Puedes crearlo con el botón + de Comunidades.</p>'}`;
    box.hidden = false; sel = -1;
  };
  input.addEventListener('input', draw);
  input.addEventListener('focus', () => { if (input.value.trim()) draw(); });
  input.addEventListener('keydown', (e) => {
    const list = items();
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (box.hidden || !list.length) return;
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list.forEach((b, i) => b.classList.toggle('on', i === sel));
      list[sel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const b = list[sel];
      if (b?.dataset.forum) openForum(b.dataset.forum); else searchPosts(input.value.replace(/^d\//i, ''));
    } else if (e.key === 'Escape') close();
  });
  box.addEventListener('mousedown', (e) => e.preventDefault()); // que el clic no cierre la lista antes de tiempo
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.sg-item');
    if (!b) return;
    if (b.dataset.forum) openForum(b.dataset.forum); else searchPosts(b.dataset.q);
  });
  input.addEventListener('blur', () => setTimeout(close, 120));
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
}
function renderChannelSelect() {
  const sel = $('#post-channel');
  const v = sel.value;
  sel.innerHTML = CHANNELS.map((c) => `<option value="${esc(c.id)}">d/${esc(c.id)}</option>`).join('');
  if (v && CHANNELS.some((c) => c.id === v)) sel.value = v;
}
function openNewCommunity() {
  if (!requireLogin('Inicia sesión para crear una comunidad.') || !needExtras()) return;
  openChatModal('Crear comunidad', `
    <label class="field"><span>Nombre corto (va en el enlace)</span>
      <span class="prefix-input"><b>d/</b><input type="text" name="id" required minlength="3" maxlength="21" placeholder="ej. robotica" autocomplete="off" /></span>
      <small class="muted">De 3 a 21 letras minúsculas, números o guion bajo. No se puede cambiar después.</small></label>
    <label class="field"><span>Nombre para mostrar</span><input type="text" name="name" required maxlength="40" placeholder="ej. Robótica" /></label>
    <label class="field"><span>Descripción (opcional)</span><textarea name="description" rows="3" maxlength="300" placeholder="¿De qué se habla aquí?"></textarea></label>
    <button type="submit" class="btn btn-primary btn-block">Crear comunidad</button>`, async (fd) => {
    const id = String(fd.get('id')).trim().toLowerCase();
    if (!/^[a-z0-9_]{3,21}$/.test(id)) throw new Error('El nombre corto solo puede tener de 3 a 21 letras minúsculas, números o guion bajo.');
    if (CHANNELS.some((c) => c.id === id)) throw new Error(`Ya existe d/${id}.`);
    const c = await api.createCommunity({ id, name: String(fd.get('name')).trim(), description: String(fd.get('description') || '').trim(), user: state.user });
    addCommunities([c]);
    clearPostHash();
    Object.assign(state, { view: 'all', channel: c.id, author: null, flair: null });
    renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' });
    toast(`¡Listo! Creaste d/${c.id}`);
  });
  // El nombre corto se escribe solo en minúsculas y sin tildes
  $('#cm-body input[name="id"]').addEventListener('input', (e) => {
    e.target.value = e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
  });
}
function renderCommunityBanner() {
  const el = $('#community-banner');
  const c = state.channel && !state.author && state.view !== 'post' && state.view !== 'messages' ? chan(state.channel) : null;
  if (!c) { el.hidden = true; el.innerHTML = ''; return; }
  const n = state.posts.filter((p) => p.channel === c.id).length;
  const joined = isMember(c.id);
  el.hidden = false;
  el.innerHTML = `<span class="comm-icon comm-lg">${esc((c.name || c.id)[0])}</span>
    <div><h2>d/${esc(c.id)}</h2><div class="muted">${esc(c.name)} · ${membersLabel(memberCount(c.id))} · ${n} post${n === 1 ? '' : 's'}${c.owner_id ? ` · creada por u/${esc(profileOf(c.owner_id).username)}` : ''}</div>
    ${c.description ? `<p class="bio">${esc(c.description)}</p>` : ''}</div>
    <div class="actions"><button type="button" class="btn btn-sm join-comm ${joined ? 'joined' : 'btn-primary'}" data-act="join-comm" data-ch="${esc(c.id)}" aria-pressed="${joined}">${joined ? 'Unido' : 'Unirse'}</button>
      <button class="icon-btn" data-act="close-channel" aria-label="Volver al inicio" title="Volver al inicio"><svg><use href="#i-x"/></svg></button></div>`;
}

// Cambios en vivo de comentarios, notificaciones, reacciones y comunidades
const extrasLive = {
  onComment(c, isNew) {
    const key = String(c.post_id), list = xs.comments[key];
    if (list) {
      const i = list.findIndex((x) => x.id === c.id);
      if (i >= 0) list[i] = c; else list.push(c);
      xs.counts[key] = list.length;
    } else if (isNew) xs.counts[key] = (xs.counts[key] || 0) + 1;
    if (state.view === 'post' && String(state.postId) === key) renderComments(); else updateCommentCount(key);
  },
  onCommentDeleted(id) {
    for (const [key, list] of Object.entries(xs.comments)) {
      if (!list.some((c) => c.id === id)) continue;
      xs.comments[key] = withoutThread(list, id);
      xs.counts[key] = xs.comments[key].length;
      if (state.view === 'post' && String(state.postId) === key) renderComments(); else updateCommentCount(key);
    }
  },
  onNotification(n) {
    if (xs.notifs.some((x) => x.id === n.id)) return;
    xs.notifs.unshift(n);
    renderBell();
    if (!$('#notif-panel').hidden) renderNotifPanel();
    if (!isBlocked(n.actor_id)) toast(notifText(n, false));
  },
  onReaction(r, on) { if (r?.message_id) applyReaction(r, on); },
  onCommunity(c) { addCommunities([c]); renderNav(); },
  onMember(m, on) {
    if (!m?.community_id) return;
    if (m.user_id) setMember(m.community_id, m.user_id, on);
    else { // al salir, la base solo manda la comunidad: se vuelve a contar
      api.listMembers?.().then((list) => { xs.members = {}; list.forEach((x) => setMember(x.community_id, x.user_id, true)); renderNav(); renderCommunityBanner(); }).catch(() => {});
      return;
    }
    renderNav(); renderCommunityBanner();
  },
};

// ---------- Instalar Droppit como app ----------
let installPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function setupInstall() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('No se activó el modo app', e));
  }
  const card = $('#install-card');
  if (isStandalone()) return;
  if (isIOS()) { card.hidden = false; $('#install-btn').hidden = true; $('#install-ios').hidden = false; }
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; card.hidden = false; $('#install-btn').hidden = false; });
  addEventListener('appinstalled', () => { installPrompt = null; card.hidden = true; toast('¡Droppit quedó instalada!'); });
  $('#install-btn').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    installPrompt = null;
    card.hidden = true;
  });
}

function bindExtras() {
  addEventListener('hashchange', routeFromHash);
  // Comentarios y editar posts
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.matches('.c-form')) { e.preventDefault(); onCommentSubmit(f); }
    if (f.matches('.post-edit')) { e.preventDefault(); savePostEdit(f); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.closest?.('.c-form, .post-edit')) { e.preventDefault(); e.target.closest('form').requestSubmit(); }
  });
  // Adjuntar imagen, GIF, video o MP3 a un comentario: botón o pegar
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('.c-file')) return;
    const f = e.target.files[0];
    if (f) setCommentFile(e.target.closest('.c-form').dataset.ckey, f);
  });
  document.addEventListener('paste', (e) => {
    const form = e.target.closest?.('.c-form');
    if (!form || form.dataset.cform === 'edit') return;
    const f = [...(e.clipboardData?.files || [])].find((x) => mediaKind(x));
    if (f) { e.preventDefault(); setCommentFile(form.dataset.ckey, f); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cact]');
    if (b) onCommentAction(b);
  });
  // Notificaciones
  $('#notif-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleNotifs(); });
  $('#notif-panel').addEventListener('click', (e) => {
    e.stopPropagation();
    const n = e.target.closest('[data-nid]');
    if (n) openNotif(n.dataset.nid);
  });
  document.addEventListener('click', () => toggleNotifs(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { toggleNotifs(false); $$('.react-picker').forEach((x) => x.remove()); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('.react-picker, [data-msg="react-pick"]')) $$('.react-picker').forEach((x) => x.remove()); });
  $('#new-community').addEventListener('click', openNewCommunity);
  setupInstall();
}

// =====================================================================
//  EVENTOS
// =====================================================================
function bind() {
  // Auth
  $$('[data-auth-tab]').forEach((b) => b.addEventListener('click', () => setAuthTab(b.dataset.authTab)));
  $('#auth-form').addEventListener('submit', onAuthSubmit);
  $('#demo-users').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-demo-user]');
    if (!b) return;
    state.user = await api.signIn({ username: b.dataset.demoUser });
    $('#auth').hidden = true;
    await enterApp();
    toast(`¡Hola, ${state.user.display_name}!`);
  });
  // Botones "Iniciar sesión" / "Regístrate" y cierre de la ventana
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-auth]');
    if (b) openAuth(b.dataset.auth);
    if (e.target.closest('[data-auth-close]') || e.target.id === 'auth') $('#auth').hidden = true;
  });
  $('#me-chip').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
  $('#user-dropdown').addEventListener('click', (e) => {
    e.stopPropagation();
    const item = e.target.closest('[data-menu]');
    if (!item) return;
    toggleMenu(false);
    if (item.dataset.menu === 'profile') { state.author = state.user.id; state.channel = null; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (item.dataset.menu === 'edit-profile') openCustomize('profile');
    if (item.dataset.menu === 'customize') openCustomize('look');
    if (item.dataset.menu === 'logout') logout();
  });
  document.addEventListener('click', () => toggleMenu(false));
  initCustomize();

  // Composer
  renderChannelSelect();
  $('#post-flair').innerHTML = '<option value="">Sin etiqueta</option>' + FLAIRS.map((f) => `<option value="${f.id}">${f.name}</option>`).join('');
  $('#post-text').addEventListener('input', updateComposer);
  $('#post-title').addEventListener('input', updateComposer);
  $('#post-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#post-text').focus(); } });
  $('#post-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#composer').requestSubmit(); });
  $('#post-image').addEventListener('change', (e) => setFile(e.target.files[0]));
  $('.remove-img').addEventListener('click', () => setFile(null));
  $('#composer').addEventListener('submit', onPublish);
  $('#composer').addEventListener('paste', (e) => {
    const img = [...(e.clipboardData?.files || [])].find((f) => mediaKind(f));
    if (img) setFile(img);
  });
  setupDictation();

  // Navegación
  document.addEventListener('click', (e) => {
    const v = e.target.closest('[data-view]');
    if (v) { clearPostHash(); state.view = v.dataset.view; state.channel = null; state.author = null; state.flair = null; renderAll(); }
    const c = e.target.closest('[data-channel]');
    if (c) { state.channel = state.channel === c.dataset.channel ? null : c.dataset.channel; state.author = null; renderAll(); }
    const s = e.target.closest('[data-sort]');
    if (s) { state.sort = s.dataset.sort; renderNav(); renderFeed(); }
  });
  let qTimer;
  setupSearchSuggest();

  // Acciones dentro del feed / personas / banner
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    const postEl = a.closest('.post');
    const p = postEl && state.posts.find((x) => String(x.id) === postEl.dataset.id);
    if (act === 'vote' && p) castVote(p, Number(a.dataset.dir));
    if (act === 'share' && p) sharePost(p);
    if (act === 'forward' && p) forwardPost(p);
    if (act === 'dm') startDM(a.dataset.uid);
    if (act === 'nickname') openNickname(a.dataset.uid);
    if (act === 'listen' && p) { state.speakingId === p.id && player.playing ? player.stop() : player.start([p.id]); }
    if (act === 'delete' && p) deletePost(p, a);
    if (act === 'comments' && p) openPost(p.id);
    if (act === 'edit' && p) startPostEdit(p);
    if (act === 'cancel-edit') { xs.editingPost = null; renderFeed(); }
    if (act === 'report' && p) openReport('post', p);
    if (act === 'report-user') openReport('user', profileOf(a.dataset.uid));
    if (act === 'block') toggleBlock(a.dataset.uid);
    if (act === 'back') leavePost();
    if (act === 'close-channel') { state.channel = null; renderAll(); }
    if (act === 'join-comm') toggleJoin(a.dataset.ch, a);
    if (act === 'follow') toggleFollow(a.dataset.uid);
    if (act === 'author') { state.author = a.dataset.uid; state.channel = null; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (act === 'channel') { state.channel = a.dataset.ch; state.author = null; renderAll(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (act === 'close-profile') { state.author = null; renderAll(); }
    if (act === 'flair') { state.flair = state.flair === a.dataset.flair ? null : a.dataset.flair; renderFeed(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (act === 'zoom') {
      const lb = document.createElement('div');
      lb.className = 'lightbox';
      lb.innerHTML = `<img src="${esc(a.src)}" alt="${esc(a.alt)}">`;
      lb.addEventListener('click', () => lb.remove());
      document.body.appendChild(lb);
    }
  });

  // Audio
  const playFeed = () => player.start(visiblePosts().map((p) => p.id));
  $('#listen-feed').addEventListener('click', playFeed);
  $('#radio-play').addEventListener('click', playFeed);
  $('#player').addEventListener('click', (e) => {
    const b = e.target.closest('[data-player]');
    if (b) player[b.dataset.player]();
  });
  $('#rate').addEventListener('change', (e) => player.setRate(Number(e.target.value)));
  $('#rate-side').addEventListener('change', (e) => player.setRate(Number(e.target.value)));
  $('#rate').value = String(player.rate); $('#rate-side').value = String(player.rate);
  $('#auto-read').checked = state.autoRead;
  $('#auto-read').addEventListener('change', (e) => {
    state.autoRead = e.target.checked;
    LS.setItem('droppit-autoread', e.target.checked ? '1' : '0');
    if (e.target.checked) toast('Los posts nuevos se leerán en voz alta.');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('.lightbox')?.remove(); toggleMenu(false); } });

  // Refrescar los "hace X minutos"
  setInterval(() => $$('.post time, .msg-meta time, .comment time').forEach((t) => { t.textContent = timeAgo(t.getAttribute('datetime')); }), 30000);
  bindChat();
  bindExtras();
}

// =====================================================================
//  INICIO
// =====================================================================
async function init() {
  bind();
  if (!TTS_OK) { $('#listen-feed').hidden = true; $('.radio-card').hidden = true; }
  try { api = USE_SUPABASE ? await createSupabaseBackend(CFG) : createDemoBackend(); }
  catch (e) { console.error(e); toast('No se pudo conectar el inicio de sesión. Usando modo demo.', 'error'); api = createDemoBackend(); }
  try { state.user = await api.currentUser(); } catch (e) { console.error(e); toast('No se pudo cargar tu perfil: ' + e.message, 'error'); }
  enterApp(); // el feed se ve siempre; sin sesión, en modo invitado
}
// Lo que usa idioma.js (idioma y arrastrar archivos)
window.DroppitInner = { $, $$, state, toast, mediaKind, guessKind, urlToFile, setFile, setCommentFile, stopSpeech, renderAll };
init();
})();

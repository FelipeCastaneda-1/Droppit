/* =====================================================================
   DROPPIT · El corazón de internet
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
function timeAgo(iso) {
  const s = (new Date(iso) - Date.now()) / 1000;
  const abs = Math.abs(s);
  if (abs < 45) return 'justo ahora';
  let unit = 'minute', div = 60;
  for (const [u, v] of [['minute', 60], ['hour', 3600], ['day', 86400], ['week', 604800], ['month', 2592000], ['year', 31536000]]) {
    if (abs >= v) { unit = u; div = v; }
  }
  return rtf.format(Math.round(s / div), unit);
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
const avatarHTML = (u, cls = '') => `<span class="avatar ${cls}" style="background:${esc(u?.color || '#2f7bff')}" title="u/${esc(u?.username || '')}">${u?.avatar_url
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
const DEFAULT_PREFS = { mode: 'system', accent: 'azul', bg: 'plain', text: 'md', corners: 'round', density: 'cozy' };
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
  const SELECT = 'id, title, content, image_url, media_type, channel, flair, created_at, user_id, author:profiles!posts_user_id_fkey(id, username, display_name, color, avatar_url), likes(user_id, value)';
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
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'likes' }, ({ new: r }) => h.onVote(r.post_id, r.user_id, r.value ?? 1))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'likes' }, ({ new: r }) => h.onVote(r.post_id, r.user_id, r.value ?? 1))
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'likes' }, ({ old }) => h.onVote(old.post_id, old.user_id, 0))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => h.onProfile?.())
        .subscribe((status) => h.onStatus(status));
      return () => sb.removeChannel(ch);
    },
  };
  return api;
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
    if (evt.type === 'vote') handlers.onVote(evt.postId, evt.userId, evt.value);
    if (evt.type === 'profile') handlers.onProfile?.();
  }
  const emit = (evt) => { bc?.postMessage(evt); setTimeout(() => dispatch(evt), 0); };
  if (bc) bc.onmessage = (e) => dispatch(e.data);

  function seed() {
    const now = Date.now(), min = 60000;
    const users = [
      { id: 'u-droppit', username: 'droppit', display_name: 'Equipo Droppit', color: '#2f7bff' },
      { id: 'u-luna', username: 'luna_codes', display_name: 'Luna', color: '#6d28d9' },
      { id: 'u-nico', username: 'nico.gg', display_name: 'Nico', color: '#0d9488' },
      { id: 'u-vale', username: 'vale.cine', display_name: 'Vale', color: '#d97706' },
    ].map((u) => ({ ...u, created_at: new Date(now - 30 * 86400000).toISOString() }));
    const posts = [
      { id: 1, user_id: 'u-droppit', channel: 'general', flair: 'social', title: 'Bienvenido al corazón de internet', content: 'Únete a comunidades, vota lo que te guste y sigue a la gente que te interesa. Prueba el botón "Escuchar" para oír cualquier post en voz alta.', created_at: now - 300 * min },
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
      const db = load();
      if (!db.follows.some((f) => f.follower_id === me && f.following_id === other)) { db.follows.push({ follower_id: me, following_id: other }); save(db); }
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
  };
}

// =====================================================================
//  AUDIO: lectura en voz alta (Web Speech API)
// =====================================================================
const TTS_OK = 'speechSynthesis' in window;
let speakToken = 0;
function pickVoice() {
  const v = TTS_OK ? speechSynthesis.getVoices() : [];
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
    u.lang = voice?.lang || 'es-ES';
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
const USE_SUPABASE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && CFG.WORKOS_CLIENT_ID && window.supabase);
let api = null; // se crea en init(): el backend de Supabase espera a que cargue WorkOS

const state = {
  user: null, posts: [], following: new Set(), profiles: [],
  view: 'all', channel: null, author: null, flair: null, sort: 'new', query: '',
  fresh: new Set(), speakingId: null, file: null, authTab: 'login',
  autoRead: LS.getItem('droppit-autoread') === '1',
};
let unsubscribe = null;

// Puntaje = votos arriba − votos abajo
const score = (p) => Object.values(p.votes || {}).reduce((s, v) => s + v, 0);
const myVote = (p) => (state.user ? p.votes?.[state.user.id] || 0 : 0);
const fmtScore = (n) => (Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('es', { maximumFractionDigits: 1 }) + ' mil' : String(n));

function visiblePosts() {
  let list = state.posts;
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
        <span class="dot">·</span><time datetime="${esc(p.created_at)}" title="${esc(new Date(p.created_at).toLocaleString('es'))}">${timeAgo(p.created_at)}</time>
        ${followBtn(p.user_id)}
      </header>
      ${p.title ? `<h2 class="post-title">${esc(p.title)}</h2>` : ''}
      ${flairOf(p.flair) ? `<button class="flair" data-act="flair" data-flair="${esc(p.flair)}" style="--flair:${flairOf(p.flair).color}" title="Ver posts con esta etiqueta">${esc(flairOf(p.flair).name)}</button>` : ''}
      ${p.content ? `<p class="post-text">${esc(p.content)}</p>` : ''}
      ${mediaHTML(p)}
      <footer class="post-actions">
        <div class="vote ${voteClass(p)}">${voteHTML(p)}</div>
        <button class="share" data-act="share"><svg><use href="#i-share"/></svg> Compartir</button>
        <button class="listen ${state.speakingId === p.id ? 'on' : ''}" data-act="listen"><svg><use href="#i-speaker"/></svg> Escuchar</button>
        ${mine ? `<button class="del" data-act="delete"><svg><use href="#i-trash"/></svg> Borrar</button>` : ''}
      </footer>
    </div>
  </article>`;
}

function renderFeed() {
  const list = visiblePosts();
  const feed = $('#feed');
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
  $$('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.sort === state.sort));
}

function renderPeople() {
  const others = state.profiles.filter((u) => u.id !== state.user?.id)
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
  const draw = (followers) => {
    el.innerHTML = `${avatarHTML(u, 'lg')}
      <div><h2>${esc(u.display_name)}</h2><div class="muted">u/${esc(u.username)}</div>
      ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : ''}
      <div class="stats"><span><b>${posts.length}</b> posts</span><span><b>${drops}</b> votos recibidos</span><span><b>${followers}</b> seguidores</span></div></div>
      <div class="actions">${followBtn(u.id)}<button class="icon-btn" data-act="close-profile" aria-label="Cerrar perfil"><svg><use href="#i-x"/></svg></button></div>`;
  };
  el.hidden = false;
  draw('…');
  try { const n = await api.countFollowers(u.id); if (state.author === u.id) draw(n); } catch { draw('–'); }
}

function renderAll() { renderNav(); renderFeed(); renderPeople(); renderProfileBanner(); }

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
    renderFeed(); renderNav();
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
  // Enlace compartido: lleva al post
  const target = location.hash.startsWith('#post-') && document.getElementById(location.hash.slice(1));
  if (target) { target.scrollIntoView({ block: 'center' }); target.classList.add('fresh'); }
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
      state.user.prefs = prefs;
      api.updateProfile(state.user.id, { prefs }).catch((e) => console.warn('No se guardó la apariencia en la cuenta', e));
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
  $('#cz-reset').addEventListener('click', () => { for (const [k, v] of Object.entries(DEFAULT_PREFS)) setPref(k, v); toast('Apariencia restablecida'); });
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
    rec.lang = 'es-CO'; rec.interimResults = false; rec.continuous = true;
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
  $('#post-channel').innerHTML = CHANNELS.map((c) => `<option value="${c.id}">d/${c.id}</option>`).join('');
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
    if (v) { state.view = v.dataset.view; state.channel = null; state.author = null; state.flair = null; renderAll(); }
    const c = e.target.closest('[data-channel]');
    if (c) { state.channel = state.channel === c.dataset.channel ? null : c.dataset.channel; state.author = null; renderAll(); }
    const s = e.target.closest('[data-sort]');
    if (s) { state.sort = s.dataset.sort; renderNav(); renderFeed(); }
  });
  let qTimer;
  $('#search').addEventListener('input', (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.query = e.target.value.trim(); renderFeed(); }, 150); });

  // Acciones dentro del feed / personas / banner
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act;
    const postEl = a.closest('.post');
    const p = postEl && state.posts.find((x) => String(x.id) === postEl.dataset.id);
    if (act === 'vote' && p) castVote(p, Number(a.dataset.dir));
    if (act === 'share' && p) sharePost(p);
    if (act === 'listen' && p) { state.speakingId === p.id && player.playing ? player.stop() : player.start([p.id]); }
    if (act === 'delete' && p) deletePost(p, a);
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
  setInterval(() => $$('.post time').forEach((t) => { t.textContent = timeAgo(t.getAttribute('datetime')); }), 30000);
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
init();
})();

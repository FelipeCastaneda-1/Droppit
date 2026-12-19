'use strict';
// Droppit · idioma (español / inglés, también el lector en voz alta) y arrastrar archivos al post o a los comentarios.
// Se carga después de app.js.
(() => {
const { $, $$, state, toast, mediaKind, guessKind, urlToFile, setFile, setCommentFile, stopSpeech, renderAll } = window.DroppitInner;
const EN_DICT = {"Instalar Droppit":"Install Droppit","Entendido":"Got it","Queda como una app en tu celular, con su ícono y sin la barra del navegador. Es gratis y no pasa por ninguna tienda.":"It stays as an app on your phone, with its icon and no browser bar. It is free and does not go through any store.","Mis comunidades":"My communities","Unirse":"Join","Unido":"Joined","Inicia sesión para unirte a comunidades.":"Log in to join communities.","Continuar con tu correo":"Continue with your email","Entrar con un código al correo":"Log in with an email code","Crear cuenta nueva":"Create a new account","Al continuar, aceptas las":"By continuing, you accept the","y confirmas que leíste la":"and confirm you read the",". Todo lo que publicas es público.":". Everything you post is public.","Foros":"Forums","Buscar posts con":"Search posts with","No hay foros con ese nombre. Puedes crearlo con el botón + de Comunidades.":"No forums with that name. You can create it with the + button next to Communities.","Volver al feed":"Back to feed","Inicia sesión para publicar archivos.":"Log in to post files.","Inicia sesión para comentar.":"Log in to comment.","Bienvenido al corazón de internet":"Welcome to the heart of the internet",
  "Únete a comunidades, vota lo mejor, sigue a la gente que te interesa y escucha los posts en voz alta.":"Join communities, vote for the best, follow people you like and listen to posts out loud.",
  "Entrar":"Log in",
  "Crear cuenta":"Sign up",
  "Correo":"Email",
  "Contraseña":"Password",
  "Usuario":"Username",
  "Nombre para mostrar":"Display name",
  "Conectando…":"Connecting…",
  "En vivo":"Live",
  "Te llevamos a la página segura de inicio de sesión (WorkOS). Puedes entrar con contraseña o con un código que te llega al correo.":"We take you to the secure sign-in page (WorkOS). You can use a password or a code sent to your email.",
  "Regístrate":"Sign up",
  "Iniciar sesión":"Log in",
  "Ver perfil":"View profile",
  "Editar perfil y foto":"Edit profile and photo",
  "Personalizar apariencia":"Customize appearance",
  "Cerrar sesión":"Log out",
  "Crear cuenta con tu correo":"Sign up with your email",
  "Puedes entrar con contraseña o con un código que te llega al correo. Al continuar, aceptas tratar con respeto a los demás: todo lo que publicas es público.":"You can log in with a password or a code sent to your email. By continuing, you agree to treat others with respect: everything you post is public.",
  "Inicio":"Home",
  "Popular":"Popular",
  "Siguiendo":"Following",
  "Comunidades":"Communities",
  "Imagen, GIF, MP3 o MP4":"Image, GIF, MP3 or MP4",
  "Publicar":"Post",
  "Publicando…":"Posting…",
  "Nuevos":"New",
  "Escuchar feed":"Listen to feed",
  "Escucha el feed en voz alta mientras haces otra cosa.":"Listen to the feed out loud while you do something else.",
  "Reproducir feed":"Play feed",
  "Leer en voz alta los drops nuevos que lleguen en vivo":"Read new posts out loud as they arrive live",
  "Velocidad":"Speed",
  "Comunidades populares":"Popular communities",
  "Personas para seguir":"People to follow",
  "Droppit es donde pasan las conversaciones: únete a comunidades, vota lo que vale la pena, sigue a quien te interesa y escucha cualquier post en voz alta.":"Droppit is where conversations happen: join communities, vote for what matters, follow who you like and listen to any post out loud.",
  "Respeta a los demás. Todo lo que publicas es público.":"Respect others. Everything you post is public.",
  "Colaborador:":"Collaborator:",
  "Droppit © 2026. El corazón de internet.":"Droppit © 2026. The heart of the internet.",
  "Personalizar":"Customize",
  "Apariencia":"Appearance",
  "Mi perfil":"My profile",
  "Modo":"Mode",
  "Claro":"Light",
  "Oscuro":"Dark",
  "Automático":"Automatic",
  "Color principal":"Main color",
  "Fondo de la página":"Page background",
  "Liso":"Plain",
  "Teñido":"Tinted",
  "Degradado":"Gradient",
  "Tamaño del texto":"Text size",
  "Pequeño":"Small",
  "Grande":"Large",
  "Bordes":"Corners",
  "Redondeados":"Rounded",
  "Rectos":"Square",
  "Cómodo":"Comfortable",
  "Compacto":"Compact",
  "Idioma":"Language",
  "Restablecer apariencia":"Reset appearance",
  "Inicia sesión para cambiar tu foto, tu nombre y tu biografía.":"Log in to change your photo, name and bio.",
  "Cambiar foto":"Change photo",
  "Quitar foto":"Remove photo",
  "JPG, PNG o GIF. Se recorta en círculo.":"JPG, PNG or GIF. Cropped to a circle.",
  "Biografía":"Bio",
  "Color del avatar (cuando no tienes foto)":"Avatar color (when you have no photo)",
  "Guardar perfil":"Save profile",
  "Tu apariencia se guarda en tu cuenta: la verás igual en cualquier dispositivo.":"Your appearance is saved to your account: it looks the same on every device.",
  "Tu apariencia se guarda en este navegador. Inicia sesión para llevarla a todos tus dispositivos.":"Your appearance is saved in this browser. Log in to take it to all your devices.",
  "Azul":"Blue",
  "Violeta":"Purple",
  "Rosa":"Pink",
  "Rojo":"Red",
  "Naranja":"Orange",
  "Verde":"Green",
  "Turquesa":"Teal",
  "Grafito":"Graphite",
  "Buscar en Droppit":"Search Droppit",
  "Buscar":"Search",
  "Crear post: escribe un título":"Create post: write a title",
  "Texto (opcional)":"Text (optional)",
  "Cuéntale a la gente quién eres":"Tell people who you are",
  "Agregar imagen, GIF, audio MP3 o video MP4":"Add an image, GIF, MP3 audio or MP4 video",
  "Votar a favor":"Upvote",
  "Votar en contra":"Downvote",
  "Dictar por voz":"Voice typing",
  "Cerrar":"Close",
  "Cerrar perfil":"Close profile",
  "Compartir":"Share",
  "Escuchar":"Listen",
  "Borrar":"Delete",
  "Seguir":"Follow",
  "Sin etiqueta":"No flair",
  "Discusión":"Discussion",
  "Social":"Social",
  "Pregunta":"Question",
  "Opinión":"Opinion",
  "Humor":"Humor",
  "Noticia":"News",
  "Ayuda":"Help",
  "Arte":"Art",
  "posts":"posts",
  "votos recibidos":"votes received",
  "seguidores":"followers",
  "Invita a tus amigos a unirse.":"Invite your friends to join.",
  "Aún no sigues a nadie. Busca gente en “Personas para seguir”.":"You don’t follow anyone yet. Find people in “People to follow”.",
  "Nada coincide con tu búsqueda.":"Nothing matches your search.",
  "Todavía no hay posts aquí. ¡Sé el primero!":"No posts here yet. Be the first!",
  "Comentarios":"Comments",
  "Comentar":"Comment",
  "Estadísticas":"Stats",
  "Escribe un comentario…":"Write a comment…",
  "Imagen, GIF o video":"Image, GIF or video",
  "o arrastra un archivo aquí":"or drag a file here",
  "Sé el primero en comentar.":"Be the first to comment.",
  "Inicia sesión para comentar":"Log in to comment",
  "Agregar imagen, GIF o video al comentario":"Add an image, GIF or video to the comment",
  "Enlace copiado":"Link copied",
  "Post borrado":"Post deleted",
  "¡Post publicado!":"Post published!",
  "Perfil guardado":"Profile saved",
  "Foto de perfil actualizada":"Profile photo updated",
  "Foto quitada":"Photo removed",
  "Apariencia restablecida":"Appearance reset",
  "Inicia sesión para votar.":"Log in to vote.",
  "Inicia sesión para seguir a otras personas.":"Log in to follow people.",
  "Inicia sesión para comentar.":"Log in to comment.",
  "Inicia sesión para hacer eso.":"Log in to do that.",
  "Terminaste de escuchar.":"You finished listening.",
  "No hay posts para escuchar.":"There are no posts to listen to.",
  "Ponle un título a tu post.":"Give your post a title.",
  "Escribe un nombre para mostrar.":"Write a display name.",
  "Los posts nuevos se leerán en voz alta.":"New posts will be read out loud.",
  "Comentario publicado":"Comment posted",
  "Comentario borrado":"Comment deleted",
  "Escribe algo o adjunta un archivo.":"Write something or attach a file.",
  "Tu navegador no soporta lectura en voz alta.":"Your browser can’t read out loud.",
  "Habla… pulsa el micrófono otra vez para terminar.":"Speak… tap the microphone again to finish.",
  "Solo se pueden subir imágenes, GIF, audio MP3 o video MP4.":"You can only upload images, GIFs, MP3 audio or MP4 video.",
  "¿Seguro? Toca otra vez":"Sure? Tap again",
  "Audio":"Audio",
  "Anterior":"Previous",
  "Siguiente":"Next",
  "Pausar/Reproducir":"Pause/Play",
  "Cerrar reproductor":"Close player",
  "Quitar archivo":"Remove file",
  "Ordenar":"Sort",
  "Comunidad":"Community",
  "Etiqueta":"Flair",
  "Estado de la conexión en tiempo real":"Live connection status",
  "Título":"Title",
  "Repostear":"Repost",
  "Reposteado":"Reposted",
  "reposteó":"reposted",
  "Comentario":"Comment",
  "Post no disponible":"Post not available",
  "Comentario no disponible":"Comment not available",
  "Post publicado":"Post published",
  "Arrastra aquí para adjuntar":"Drop here to attach",
  "Opciones de usuario":"User options",
  "Menú":"Menu",
  "Cuenta":"Account",
  "Droppit · Suelta tu gota, haz crecer el mar":"Droppit · Drop your drop, grow the sea",
  "Suelta tu gota, haz crecer el mar":"Drop your drop, grow the sea",
  "Al entrar aceptas las":"By logging in you accept the",
  "reglas de la comunidad":"community rules",
  "y la":"and the",
  "política de privacidad":"privacy policy",
  "Estás en":"You are in",
  "modo demo":"demo mode",
  "Puedes entrar con contraseña o con un código que te llega al correo. Al continuar, aceptas las":"You can log in with a password or a code sent to your email. By continuing, you accept the",
  ". Todo lo que publicas es público.":". Everything you post is public.",
  "Mensajes":"Messages",
  "Mensajes directos":"Direct messages",
  "Tus stickers":"Your stickers",
  "Toca uno para enviarlo":"Tap one to send it",
  "Aún no tienes stickers. Pasa el mouse por una foto del chat y toca":"You have no stickers yet. Hover over a photo in the chat and tap",
  "Hacer sticker":"Make sticker",
  ", o crea uno desde una foto tuya.":", or make one from your own photo.",
  "Enter envía · Shift+Enter nueva línea · Arrastra imágenes, GIFs o videos desde otras pestañas":"Enter sends · Shift+Enter new line · Drag images, GIFs or videos from other tabs",
  "Suelta para enviar":"Drop to send",
  "Imágenes, GIFs, videos, audios o enlaces":"Images, GIFs, videos, audio or links",
  "Droppit Radio":"Droppit Radio",
  "Instala Droppit":"Install Droppit",
  "Tenla en tu celular o computador como una app, con su ícono, sin abrir el navegador.":"Have it on your phone or computer as an app, with its icon, without opening the browser.",
  "Instalar app":"Install app",
  "En iPhone: toca":"On iPhone: tap",
  "(el cuadro con la flecha) y luego":"(the square with the arrow) and then",
  "Agregar a inicio":"Add to Home Screen",
  "Respeta a los demás. Todo lo que publicas es público. Lee las":"Respect others. Everything you post is public. Read the",
  "Reglas de la comunidad":"Community rules",
  "Droppit © 2026. Suelta tu gota, haz crecer el mar.":"Droppit © 2026. Drop your drop, grow the sea.",
  "Mostrar cuando estoy activo":"Show when I'm active",
  "Si lo apagas, nadie ve tu puntico verde. Tú sí sigues viendo el de los demás.":"If you turn it off, nobody sees your green dot. You still see everyone else's.",
  "tu@correo.com":"you@email.com",
  "Mínimo 6 caracteres":"At least 6 characters",
  "ej. luna_codes":"e.g. luna_codes",
  "ej. Mariana Jiménez":"e.g. Mariana Jiménez",
  "Crear comunidad":"Create community",
  "Nuevo mensaje directo":"New direct message",
  "Buscar chat o persona":"Search chat or person",
  "Buscar chat":"Search chat",
  "Crear servidor":"Create server",
  "Adjuntar imagen, GIF, video o audio":"Attach image, GIF, video or audio",
  "Escribe un mensaje…":"Write a message…",
  "Color del avatar":"Avatar color",
  "Ver posts con esta etiqueta":"See posts with this flair",
  "Ver y escribir comentarios":"See and write comments",
  "Enviar a un DM o servidor":"Send to a DM or server",
  "Ponerle un apodo":"Set a nickname",
  "Reportar perfil":"Report profile",
  "Reportar":"Report",
  "Bloquear":"Block",
  "Desbloquear":"Unblock",
  "Responder":"Reply",
  "Editar":"Edit",
  "Cancelar":"Cancel",
  "Guardar":"Save",
  "Enviar":"Send",
  "Reenviar":"Forward",
  "Notificaciones":"Notifications",
  "Más opciones":"More options",
  "autor":"author",
  "(editado)":"(edited)",
  "Copia este enlace:":"Copy this link:",
  "Se perdió la conexión en vivo. Reintentando…":"Lost the live connection. Retrying…",
  "Abriendo WorkOS…":"Opening WorkOS…",
  "El usuario debe tener 3–20 caracteres: letras minúsculas, números, punto o guion bajo.":"Username must be 3–20 characters: lowercase letters, numbers, dot or underscore.",
  "Elige una imagen (JPG, PNG o GIF).":"Choose an image (JPG, PNG or GIF).",
  "La foto pesa más de 8 MB.":"The photo is larger than 8 MB.",
  "Video de YouTube":"YouTube video",
  "Ver post en Droppit →":"See post on Droppit →",
  "Mensaje de una persona que bloqueaste":"Message from someone you blocked",
  "Mensaje original borrado":"Original message deleted",
  "Sin leer":"Unread",
  "En línea":"Online",
  "Cambiar el nombre del servidor":"Rename server",
  "Agregar personas":"Add people",
  "Volver a la lista":"Back to the list",
  "Los mensajes aún no están activados":"Messages aren't enabled yet",
  "Cargando tus chats…":"Loading your chats…",
  "Tus mensajes":"Your messages",
  "Escríbele a alguien, crea un servidor con tus amigos o reenvía posts del feed.":"Message someone, create a server with your friends or forward posts from the feed.",
  "Nuevo mensaje":"New message",
  "Cargando mensajes…":"Loading messages…",
  "Editando tu mensaje · Enter para guardar · Esc para cancelar":"Editing your message · Enter to save · Esc to cancel",
  "Cancelar edición":"Cancel editing",
  "Respondiendo a":"Replying to",
  "Cancelar respuesta":"Cancel reply",
  "Enviando archivo…":"Sending file…",
  "Solo se pueden enviar imágenes, GIF, video o audio.":"You can only send images, GIFs, video or audio.",
  "No se pudo enviar esa imagen.":"That image couldn't be sent.",
  "No hay más personas para agregar.":"There's nobody else to add.",
  "Buscar persona":"Search person",
  "Abrir chat":"Open chat",
  "Elige a una persona.":"Choose a person.",
  "Nombre del servidor":"Server name",
  "¿A quién invitas?":"Who are you inviting?",
  "Ponle un nombre al servidor.":"Give the server a name.",
  "Nuevo nombre":"New name",
  "Nombre cambiado":"Name changed",
  "Solo tú ves este nombre. Déjalo vacío para usar su nombre:":"Only you see this name. Leave it empty to use their name:",
  "Elige al menos a una persona.":"Choose at least one person.",
  "Los mensajes aún no están activados en esta página.":"Messages aren't enabled on this page yet.",
  "Todavía no tienes chats.":"You don't have chats yet.",
  "Agrega un mensaje (opcional)":"Add a message (optional)",
  "¿Qué opinas?":"What do you think?",
  "Elige al menos un chat o una persona.":"Choose at least one chat or person.",
  "Ese sticker ya está en tu colección":"That sticker is already in your collection",
  "Guardar este sticker":"Save this sticker",
  "Creando sticker…":"Creating sticker…",
  "Elige una foto o un GIF":"Choose a photo or a GIF",
  "Enviar sticker":"Send sticker",
  "Quitar de mi colección":"Remove from my collection",
  "Crear sticker desde una foto":"Create a sticker from a photo",
  "Desde una foto":"From a photo",
  "Suelta encima de un chat de la lista, o abre uno primero.":"Drop it on a chat in the list, or open one first.",
  "Bloqueaste a la persona que publicó esto. Desbloquéala desde su perfil para verlo.":"You blocked the person who posted this. Unblock them from their profile to see it.",
  "Solo se pueden adjuntar imágenes, GIF, video o MP3.":"You can only attach images, GIFs, video or MP3.",
  "Adjuntar imagen, GIF, video o MP3":"Attach image, GIF, video or MP3",
  "Imagen, GIF, video o MP3":"Image, GIF, video or MP3",
  "Nadie ha comentado todavía. ¡Sé el primero!":"Nobody has commented yet. Be the first!",
  "Cargando comentarios…":"Loading comments…",
  "Escribe tu respuesta…":"Write your reply…",
  "Escribe un comentario… (también puedes arrastrar o pegar una imagen)":"Write a comment… (you can also drag or paste an image)",
  "Escribe tu respuesta… (también puedes arrastrar o pegar una imagen)":"Write your reply… (you can also drag or paste an image)",
  "Guardar cambios":"Save changes",
  "El post necesita un título.":"The post needs a title.",
  "Post editado":"Post edited",
  "La persona reportada no sabrá que fuiste tú. El equipo de Droppit lo revisa según las":"The reported person won't know it was you. The Droppit team reviews it according to the",
  "Cuéntanos más (opcional)":"Tell us more (optional)",
  "Enviar reporte":"Send report",
  "Gracias por avisar. El equipo de Droppit lo va a revisar.":"Thanks for letting us know. The Droppit team will review it.",
  "Ya no verás sus posts, comentarios ni mensajes, y no podrá escribirte por mensaje directo. No le avisamos que lo bloqueaste.":"You won't see their posts, comments or messages anymore, and they can't DM you. We don't tell them you blocked them.",
  "Puedes desbloquearlo cuando quieras desde su perfil.":"You can unblock them anytime from their profile.",
  "Aquí te avisamos cuando alguien comente tus posts, responda tus comentarios o empiece a seguirte.":"Here we let you know when someone comments on your posts, replies to your comments or starts following you.",
  "El mensaje no puede quedar vacío. Si quieres quitarlo, bórralo.":"The message can't be empty. If you want to remove it, delete it.",
  "Nombre corto (va en el enlace)":"Short name (goes in the link)",
  "De 3 a 21 letras minúsculas, números o guion bajo. No se puede cambiar después.":"3 to 21 lowercase letters, numbers or underscore. Can't be changed later.",
  "Descripción (opcional)":"Description (optional)",
  "¿De qué se habla aquí?":"What is this place about?",
  "Salir de la comunidad":"Leave community",
  "Unirse":"Join",
  "Volver al inicio":"Back to home",
  "¡Droppit quedó instalada!":"Droppit is installed!",
  "No se pudo conectar el inicio de sesión. Usando modo demo.":"Couldn't connect the login. Using demo mode.",
  "Acoso o bullying":"Harassment or bullying",
  "Odio o discriminación":"Hate or discrimination",
  "Violencia o amenazas":"Violence or threats",
  "Contenido sexual":"Sexual content",
  "Spam o estafa":"Spam or scam",
  "Publica datos personales de alguien":"Shares someone's personal data",
  "Se hace pasar por otra persona":"Impersonates someone",
  "Otra cosa":"Something else",
  "Motivo":"Reason",
  "Motivo del reporte":"Reason for the report",
  "Suelta para adjuntar al post":"Drop to attach to the post",
  "Suelta para adjuntar al comentario":"Drop to attach to the comment",
  "Archivo adjuntado al post":"File attached to the post",
  "Archivo adjuntado al comentario":"File attached to the comment",
  "Esa página no deja copiar el archivo. Guárdalo en tu computador y arrástralo desde ahí.":"That site doesn't allow copying the file. Save it to your computer and drag it from there.",
  "Idioma: español. El lector también habla en español.":"Language: Spanish. The reader speaks Spanish too.",
  "Idioma: inglés. El lector también habla en inglés.":"Language: English. The reader speaks English too.",
  "Español":"Español",
  "English":"English",
  "Responder:":"Reply:"};
const CH_EN = {"general":"General","preguntas":"Questions","tecnologia":"Technology","gaming":"Gaming","musica":"Music","deportes":"Sports","cine":"Movies and TV","memes":"Memes","futbol":"Soccer","anime":"Anime and manga","programacion":"Programming","ciencia":"Science","noticias":"News","arte":"Art and design","fotografia":"Photography","libros":"Books","comida":"Food","viajes":"Travel","mascotas":"Pets","fitness":"Fitness","autos":"Cars and bikes","moda":"Fashion","estudio":"Study","random":"Random"};

// Frases que llevan un dato al final ("No se pudo guardar: …")
const EN_PREFIX = {
  'No se pudo guardar el voto:': 'Couldn’t save the vote:', 'No se pudo guardar:': 'Couldn’t save:', 'No se pudo publicar:': 'Couldn’t post:',
  'No se pudo enviar:': 'Couldn’t send:', 'No se pudo borrar:': 'Couldn’t delete:', 'No se pudo editar:': 'Couldn’t edit:',
  'No se pudo guardar el comentario:': 'Couldn’t save the comment:', 'No se pudieron cargar los comentarios:': 'Couldn’t load the comments:',
  'No se pudieron cargar los mensajes:': 'Couldn’t load the messages:', 'No se pudo abrir el chat:': 'Couldn’t open the chat:',
  'No se pudo cargar el feed:': 'Couldn’t load the feed:', 'No se pudo subir la foto:': 'Couldn’t upload the photo:',
  'No se pudo reaccionar:': 'Couldn’t react:', 'No se pudo desbloquear:': 'Couldn’t unblock:', 'Error:': 'Error:', 'Post:': 'Post:', 'Dictado:': 'Dictation:',
};
const EN_UNITS = { segundo: 'second', minuto: 'minute', hora: 'hour', día: 'day', semana: 'week', mes: 'month', año: 'year' };
const EN_PLACES = { Inicio: 'Home', Popular: 'Popular', Siguiendo: 'Following', Mensajes: 'Messages' };
function enOf(t) {
  if (EN_DICT[t]) return EN_DICT[t];
  let m;
  if ((m = t.match(/^hace (\d+) (segundo|minuto|hora|día|semana|mes|año)(s|es)?$/))) return `${m[1]} ${EN_UNITS[m[2]]}${m[1] === '1' ? '' : 's'} ago`;
  if ((m = t.match(/^(\d+) comentarios?$/))) return `${m[1]} comment${m[1] === '1' ? '' : 's'}`;
  if ((m = t.match(/^(.*) · (\d+) posts?$/))) return `${m[1].split(' · ').map((x) => EN_PLACES[x] || x).join(' · ')} · ${m[2]} post${m[2] === '1' ? '' : 's'}`;
  if (t === 'ayer') return 'yesterday';
  if ((m = t.match(/^(\d+) miembros?$/))) return `${m[1]} member${m[1] === '1' ? '' : 's'}`;
  if ((m = t.match(/^Te uniste a (d\/\S+)$/))) return `You joined ${m[1]}`;
  if ((m = t.match(/^Saliste de (d\/\S+)$/))) return `You left ${m[1]}`;
  for (const k in EN_PREFIX) if (t.startsWith(k + ' ')) return EN_PREFIX[k] + t.slice(k.length);
  return null;
}
const langIsEN = () => (localStorage.getItem('droppit-lang') || 'es') === 'en';
const ORIG_TXT = new WeakMap();
const TR_ATTRS = ['placeholder', 'title', 'aria-label'];
// Traduce un trozo de la página y guarda el original para volver al español
function trNode(n) {
  if (n.nodeType === 3) {
    const orig = ORIG_TXT.has(n) ? ORIG_TXT.get(n) : n.nodeValue;
    const key = orig.trim();
    const en = key && enOf(key);
    if (!en && !ORIG_TXT.has(n)) return;
    if (!ORIG_TXT.has(n)) ORIG_TXT.set(n, orig);
    const next = langIsEN() && en ? orig.replace(key, en) : orig;
    if (n.nodeValue !== next) n.nodeValue = next;
    return;
  }
  if (n.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(n.tagName)) return;
  for (const a of TR_ATTRS) {
    if (!n.hasAttribute(a)) continue;
    const keep = 'data-o-' + a;
    const orig = n.getAttribute(keep) ?? n.getAttribute(a);
    const en = enOf(orig.trim());
    if (!en && !n.hasAttribute(keep)) continue;
    if (!n.hasAttribute(keep)) n.setAttribute(keep, orig);
    const next = langIsEN() && en ? en : orig;
    if (n.getAttribute(a) !== next) n.setAttribute(a, next);
  }
  if (n.tagName !== 'TEXTAREA') n.childNodes.forEach(trNode);
}
// Lo que se dibuja después (posts, avisos, comentarios, chats) también se traduce
new MutationObserver((muts) => {
  if (!langIsEN()) return;
  muts.forEach((m) => {
    if (m.type === 'attributes') { trNode(m.target); return; }
    m.addedNodes.forEach(trNode);
  });
}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: TR_ATTRS });

function setLang(lang) {
  localStorage.setItem('droppit-lang', lang);
  document.documentElement.lang = lang;
  stopSpeech();
  try { renderAll(); } catch { /* la página aún no ha cargado */ }
  trNode(document.body);
  toast(lang === 'en' ? 'Language: English. The reader speaks English too.' : 'Idioma: español. El lector también habla en español.');
}

// ---------- Menú de idiomas en la barra de arriba ----------
(function setupLangMenu() {
  const btn = $('#lang-btn'), menu = $('#lang-menu');
  if (!btn) return;
  const mark = () => $$('[data-lang]', menu).forEach((b) => { const on = b.dataset.lang === (langIsEN() ? 'en' : 'es'); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  btn.addEventListener('click', (e) => { e.stopPropagation(); mark(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); });
  menu.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (!b) return; menu.hidden = true; setLang(b.dataset.lang); });
  document.addEventListener('click', (e) => { if (!e.target.closest('#lang-wrap')) menu.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.hidden = true; });
})();
if (langIsEN()) trNode(document.body);

// ---------- Arrastrar y soltar en el post o en un comentario ----------
// Sirve con archivos del computador y con imágenes o videos arrastrados desde otra pestaña.
// Si sueltas en cualquier parte del feed, va al "Crear post" con la vista previa al instante.
async function fileFromDrop(dt) {
  const f = [...(dt.files || [])].find((x) => mediaKind(x)) || dt.files?.[0];
  if (f) return f;
  let src = null, tag = null;
  const html = dt.getData('text/html');
  if (html) {
    const el = new DOMParser().parseFromString(html, 'text/html').querySelector('img[src], video[src], video source[src], audio[src]');
    if (el) { src = el.getAttribute('src'); tag = el.tagName; }
  }
  const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && !l.startsWith('#'));
  const url = [src, uri].find((v) => v && /^(https?:|data:image\/)/i.test(v));
  if (!url) return null;
  const kind = guessKind(url, url === src ? tag : null);
  if (!kind) return null;
  try { const file = await urlToFile(url, kind); if (mediaKind(file)) return file; } catch { /* el otro sitio no deja copiar */ }
  toast('Esa página no deja copiar el archivo. Guárdalo en tu computador y arrástralo desde ahí.', 'error');
  return null;
}
(function setupDropZones() {
  let internal = false, target = null;
  document.addEventListener('dragstart', () => { internal = true; });
  document.addEventListener('dragend', () => { internal = false; });
  const inChat = () => document.body.classList.contains('in-chat');
  const visible = (el) => el && !el.hidden && el.offsetParent !== null;
  const zoneOf = (e) => {
    const cf = e.target.closest?.('.c-form');
    if (cf && cf.dataset.cform !== 'edit') return cf;
    if (visible($('#composer'))) return $('#composer');
    const nc = $('.c-form[data-cform="new"]');
    return visible(nc) ? nc : null;
  };
  const accepts = (e) => !internal && [...(e.dataTransfer?.types || [])].some((t) => t === 'Files' || t === 'text/uri-list');
  const mark = (z) => {
    if (target === z) return;
    target?.classList.remove('drop-on'); target = z; z?.classList.add('drop-on');
    document.body.dataset.dropTo = z ? (z.id === 'composer' ? 'post' : 'comment') : '';
  };
  const clear = () => { mark(null); document.body.classList.remove('dragging-file'); };
  document.addEventListener('dragover', (e) => {
    if (!accepts(e) || inChat()) return;
    e.preventDefault();
    const z = zoneOf(e);
    e.dataTransfer.dropEffect = z ? 'copy' : 'none';
    mark(z); document.body.classList.add('dragging-file');
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget || !document.contains(e.relatedTarget)) clear(); });
  document.addEventListener('drop', async (e) => {
    if (!accepts(e) || inChat()) return;
    e.preventDefault();
    const z = zoneOf(e);
    clear();
    if (!z) return;
    if (!state.user) { toast('Inicia sesión para publicar archivos.', 'error'); return; }
    const f = await fileFromDrop(e.dataTransfer);
    if (!f) return;
    if (z.id === 'composer') {
      setFile(f);
      if (state.file) {
        z.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (!$('#post-title').value) $('#post-title').focus({ preventScroll: true });
        toast('Archivo adjuntado al post');
      }
    } else {
      setCommentFile(z.dataset.ckey, f);
      toast('Archivo adjuntado al comentario');
    }
  });
})();

// ---------- Instalar la app desde cualquier pantalla (también en celular) ----------
// Chrome y Edge avisan cuando se puede instalar; en iPhone, o si el link se abrió dentro de
// WhatsApp o Instagram, se muestran los pasos para hacerlo a mano.
(function setupInstallAnywhere() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const btns = [$('#install-top'), $('#install-menu')].filter(Boolean);
  if (standalone || !btns.length) return;
  btns.forEach((b) => { b.hidden = false; });
  let evt = null;
  addEventListener('beforeinstallprompt', (e) => { evt = e; });
  addEventListener('appinstalled', () => { evt = null; btns.forEach((b) => { b.hidden = true; }); });
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Line\/|TikTok|Snapchat|; wv\)/i.test(ua);
  const iosSafari = ios && !/CriOS|FxiOS|EdgiOS/i.test(ua) && !inApp;
  function steps() {
    if (ios && !iosSafari) return ['Este navegador no deja instalar apps.', 'Toca los tres puntos o el botón de compartir y elige <b>Abrir en Safari</b>.', 'Ya en Safari, toca <b>Compartir</b> (el cuadro con la flecha hacia arriba).', 'Elige <b>Agregar a inicio</b> y toca <b>Agregar</b>.'];
    if (ios) return ['Toca <b>Compartir</b> (el cuadro con la flecha hacia arriba), abajo en Safari.', 'Baja y elige <b>Agregar a inicio</b>.', 'Toca <b>Agregar</b>. Droppit queda con su ícono en tu pantalla.'];
    return ['Si abriste el link desde WhatsApp, Instagram u otra app, toca los <b>tres puntos ⋮</b> de arriba a la derecha y elige <b>Abrir en Chrome</b>.', 'Ya en Chrome, toca los <b>tres puntos ⋮</b>.', 'Elige <b>Instalar app</b> o <b>Agregar a la pantalla principal</b> y confirma.'];
  }
  function showHelp() {
    $('#install-help')?.remove();
    const m = document.createElement('section');
    m.id = 'install-help'; m.className = 'ih-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="ih-card">
      <img src="icons/icon-192.png" alt="" class="ih-icon">
      <h2>Instalar Droppit</h2>
      <p class="ih-sub">Queda como una app en tu celular, con su ícono y sin la barra del navegador. Es gratis y no pasa por ninguna tienda.</p>
      <ol class="ih-steps">${steps().map((s) => `<li>${s}</li>`).join('')}</ol>
      <button type="button" class="btn btn-primary btn-block" data-ih-close>Entendido</button></div>`;
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-ih-close]')) m.remove(); });
    document.body.appendChild(m);
  }
  btns.forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    $('#user-dropdown') && ($('#user-dropdown').hidden = true);
    if (evt) {
      const p = evt; evt = null;
      p.prompt();
      const r = await p.userChoice.catch(() => null);
      if (r?.outcome === 'accepted') btns.forEach((x) => { x.hidden = true; });
      return;
    }
    showHelp();
  }));
})();

// En iPhone, pellizcar la pantalla no agranda la página (como en las apps)
['gesturestart', 'gesturechange'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
})();

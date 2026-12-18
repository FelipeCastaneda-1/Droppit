// =====================================================================
//  Configuración de Droppit
//  - Supabase guarda posts, votos y seguidores, y manda el feed en vivo.
//  - WorkOS (AuthKit) se encarga del inicio de sesión.
//  Si SUPABASE_URL queda vacío, Droppit arranca en MODO DEMO (datos locales).
//  Todas estas claves son públicas: es seguro tenerlas en el navegador.
// =====================================================================
window.DROPPIT_CONFIG = {
  SUPABASE_URL: 'https://tnvhufwayghlngasglyd.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable__5PvRGFK9JaS8qK35--S-Q_u0V4KnuY',
  WORKOS_CLIENT_ID: 'client_01M9S3RH7SV40DP9S3YMS1CWGB',
};

import { ErrorApi, comoJson, pedir } from './supabase.js';

/*
 * La sesión de las administradoras (Supabase Auth, con correo y contraseña). Se guarda en este
 * navegador y se renueva sola antes de vencer. Las cuentas las crea la academia desde el panel de
 * Supabase (no hay registro público).
 */

const CLAVE = 'meraki-admin-sesion';
const CLAVE_USO = 'meraki-admin-uso'; // cuándo se usó por última vez (ver inactividad.js)
let uso = 0; // por si el navegador no deja guardar
let sesion = leer();
let renovando = null;

function leer() {
  try { return JSON.parse(localStorage.getItem(CLAVE)) ?? null; } catch { return null; }
}
function guardar(s) {
  sesion = s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600), user: s.user } : null;
  try {
    if (sesion) localStorage.setItem(CLAVE, JSON.stringify(sesion));
    else localStorage.removeItem(CLAVE);
  } catch { /* modo privado: la sesión dura mientras la pestaña esté abierta */ }
}

export const usuario = () => sesion?.user ?? null;

export function marcarUso() {
  uso = Date.now();
  try { localStorage.setItem(CLAVE_USO, String(uso)); } catch { /* queda en memoria */ }
}
export function ultimoUso() {
  try { return Number(localStorage.getItem(CLAVE_USO)) || uso; } catch { return uso; }
}

/** Cuando otra pestaña entra o sale, esta toma lo mismo y llama a fn. */
export function alCambiarSesion(fn) {
  window.addEventListener('storage', (e) => {
    if (e.key !== CLAVE && e.key !== null) return;
    const antes = sesion?.user?.id;
    sesion = leer();
    if (antes && sesion?.user?.id !== antes) fn();
  });
}

const MENSAJES = {
  invalid_credentials: 'El correo o la contraseña no coinciden.',
  email_not_confirmed: 'Esa cuenta todavía no está confirmada. Revise su correo.',
  over_request_rate_limit: 'Demasiados intentos. Espere unos minutos y vuelva a probar.',
  over_email_send_rate_limit: 'Ya le enviamos un correo hace poquito. Espere unos minutos.',
  weak_password: 'La contraseña es muy débil: use al menos 8 caracteres, con letras y números.',
  same_password: 'La contraseña nueva tiene que ser distinta de la anterior.',
};
const traducir = (e) => {
  if (e instanceof ErrorApi && MENSAJES[e.codigo]) return new ErrorApi(MENSAJES[e.codigo], e.estado, e.codigo);
  return e;
};

export async function entrar(correo, clave) {
  try {
    guardar(await pedir('/auth/v1/token?grant_type=password', {
      metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ email: correo.trim(), password: clave }),
    }));
    marcarUso();
  } catch (e) { throw traducir(e); }
}

/** alcance 'local': solo este equipo; 'global': todos donde entró. */
export async function salir(alcance = 'global') {
  const t = sesion?.access_token;
  guardar(null);
  if (t) await pedir(`/auth/v1/logout?scope=${alcance}`, { metodo: 'POST', token: t }).catch(() => {});
}

/** El token vigente (lo renueva si está por vencer). null si no hay sesión. */
export async function token() {
  if (!sesion) return null;
  if (sesion.expires_at - Date.now() / 1000 > 60) return sesion.access_token;
  renovando ??= pedir('/auth/v1/token?grant_type=refresh_token', {
    metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ refresh_token: sesion.refresh_token }),
  }).then((s) => { if (sesion) guardar(s); }, (e) => { // si mientras tanto se salió, no la revive
    if (e.estado >= 400 && e.estado < 500) guardar(null); // la sesión ya no sirve: hay que entrar otra vez
    throw e;
  }).finally(() => { renovando = null; });
  await renovando;
  return sesion?.access_token ?? null;
}

/** Manda el correo para crear una contraseña nueva; el enlace vuelve a esta misma página. */
export async function recuperar(correo) {
  const volver = encodeURIComponent(location.origin + location.pathname);
  try {
    await pedir(`/auth/v1/recover?redirect_to=${volver}`, {
      metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ email: correo.trim() }),
    });
  } catch (e) { throw traducir(e); }
}

/**
 * Si se llegó desde el enlace de un correo (invitación o recuperar contraseña), toma esa sesión.
 * Devuelve el tipo ('invite' | 'recovery' | …), o un error si el enlace ya no sirve.
 */
export async function desdeEnlace() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('access_token') && !p.has('error')) return null;
  history.replaceState(null, '', location.pathname + location.search); // que el token no quede en la barra
  if (p.has('error')) return { error: p.get('error_code') === 'otp_expired' ? 'El enlace ya venció. Pida uno nuevo.' : p.get('error_description') || 'El enlace no sirve.' };
  const s = { access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Number(p.get('expires_at')) || undefined, expires_in: Number(p.get('expires_in')) || 3600 };
  s.user = await pedir('/auth/v1/user', { token: s.access_token });
  guardar(s);
  marcarUso();
  return { tipo: p.get('type') };
}

export async function cambiarClave(clave) {
  try {
    const user = await pedir('/auth/v1/user', {
      metodo: 'PUT', token: await token(), encabezados: comoJson, cuerpo: JSON.stringify({ password: clave }),
    });
    guardar({ ...sesion, user });
  } catch (e) { throw traducir(e); }
}

import { SUPABASE } from './config.js';

/*
 * Cliente chiquito de Supabase (sin librerías): la página de matrícula y la de administración hablan
 * con la API REST, el almacenamiento y el inicio de sesión con fetch. La llave es la "publicable":
 * se puede ver en el navegador sin problema, porque lo que cada quien puede hacer lo deciden las
 * reglas de la base de datos (supabase/migrations).
 */

export const backendListo = () => Boolean(SUPABASE.url && SUPABASE.llave);

/** Un error de la API con su mensaje y estado HTTP. */
export class ErrorApi extends Error {
  constructor(mensaje, estado, codigo) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
  }
}

/**
 * Hace una petición a Supabase. token: el de la sesión (administración); sin token va como público.
 * Devuelve el JSON de la respuesta (o null si viene vacía).
 */
export async function pedir(ruta, { metodo = 'GET', cuerpo, token, encabezados = {} } = {}) {
  let r;
  try {
    r = await fetch(SUPABASE.url + ruta, {
      method: metodo,
      headers: { apikey: SUPABASE.llave, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...encabezados },
      body: cuerpo,
    });
  } catch {
    throw new ErrorApi('No hay conexión a internet.', 0, 'red');
  }
  const texto = await r.text();
  let json = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { json = texto; }
  if (!r.ok) {
    const msg = json?.message || json?.msg || json?.error_description || json?.error || r.statusText;
    throw new ErrorApi(msg, r.status, json?.code ?? json?.error_code);
  }
  return json;
}

const comoJson = { 'Content-Type': 'application/json' };

/** Llama a una función de la base de datos (POST /rest/v1/rpc/…). */
export const rpc = (funcion, args = {}, token) =>
  pedir(`/rest/v1/rpc/${funcion}`, { metodo: 'POST', cuerpo: JSON.stringify(args), token, encabezados: comoJson });

/** Sube un archivo al almacenamiento (sin reemplazar si ya existe). */
export const subirArchivo = (bucket, nombre, blob, token) =>
  pedir(`/storage/v1/object/${bucket}/${encodeURIComponent(nombre)}`, {
    metodo: 'POST', cuerpo: blob, token, encabezados: { 'Content-Type': blob.type || 'application/octet-stream' },
  });

export { comoJson };

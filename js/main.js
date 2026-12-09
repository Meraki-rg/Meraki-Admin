import { PROPUESTA, SUPABASE } from './config.js';
import { crc, esc } from './formato.js';
import { icono } from './iconos.js';
import { cambiarClave, desdeEnlace, entrar, recuperar, salir, token, usuario } from './sesion.js';
import { ErrorApi, backendListo, comoJson, pedir } from './supabase.js';
import { hojasOficiales } from './oficial.js';
import { FILTROS, avisosHtml, cedulaCoincide, hojasPorGrupos, ocupacion, ordenSedes, paraGrupos, pasaFiltros, vistaGrupos } from './propuesta.js';
import { crearXlsx } from './xlsx.js';

/*
 * Administración de matrículas de Meraki: entrar, ver y filtrar las matrículas,
 * revisar el comprobante, confirmar o anular, dejar una nota y descargar el Excel.
 */

const app = document.getElementById('admin');
// descargar.html: la versión chiquita (entrar y bajar el Excel oficial, nada más)
const SOLO_DESCARGA = app.dataset.modo === 'descarga';
const ESTADOS = {
  pendiente: { nombre: 'Por revisar', clase: 'pendiente' },
  confirmada: { nombre: 'Pago confirmado', clase: 'confirmada' },
  anulada: { nombre: 'Anulada', clase: 'anulada' },
};
const SECCIONES = [
  ['Pago', ['Código de pago', 'Matrícula', 'Mensualidad', 'Total pagado']],
  ['Grupo', ['Sede', 'Modalidad', 'Modalidad grupal', 'Grupo', 'Días', 'Cantidad de días', 'Horario']],
  ['Atleta', ['Atleta', 'Fecha de nacimiento', 'Edad', 'Cédula', 'Enfermedad o condición', 'Lesiones o quebraduras']],
  ['Familia', ['Mamá', 'Teléfono mamá', 'Papá', 'Teléfono papá', 'Encargado(a)', 'Parentesco', 'Teléfono encargado(a)', 'Grupo de WhatsApp']],
  ['Quién matriculó', ['Correo', 'Llena la matrícula', 'Cédula de quien llena', 'Acepta el reglamento', 'Autoriza fotos']],
];
const DINERO = new Set(['Matrícula', 'Mensualidad', 'Total pagado']);

const estado = {
  matriculas: [],
  administradoras: {},
  filtro: { sede: '', estado: '', modalidad: '', grupo: '', q: '', nueva: '', grupal: '', salud: '', fotos: '' },
  vista: 'lista', // o 'grupos' (solo con PROPUESTA)
  cargando: false,
  ultimaCarga: 0,
  abierta: null,
};

// ── utilidades ─────────────────────────────────────────────────────────────────────────────
const zona = { timeZone: 'America/Costa_Rica' };
const fecha = (iso) => new Date(iso).toLocaleDateString('es-CR', { ...zona, day: 'numeric', month: 'short', year: 'numeric' });
const fechaHora = (iso) => new Date(iso).toLocaleString('es-CR', { ...zona, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
// los nombres de sede, modalidad y grupo vienen guardados en cada matrícula (como los vio la familia)
const nombreSede = (m) => m.datos?.Sede || m.sede;
const nombreModalidad = (m) => m.datos?.Modalidad || m.modalidad;
const nombreGrupo = (m) => m.datos?.Grupo || m.grupo;

/** Las opciones [id, nombre] que aparecen en las matrículas, sin repetir y en orden alfabético. */
function distintos(lista, campo, nombre) {
  const vistos = new Map();
  for (const m of lista) if (!vistos.has(m[campo])) vistos.set(m[campo], nombre(m));
  return [...vistos].sort((a, b) => a[1].localeCompare(b[1], 'es'));
}

const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Cómo se ve un dato en el detalle: plata con ₡ y las fechas (AAAA-MM-DD) en palabras. */
function valor(v, k) {
  if (DINERO.has(k) && typeof v === 'number') return crc(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return new Date(`${v}T12:00:00`).toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  return String(v);
}

/** El primer teléfono de la familia, listo para WhatsApp (506 + 8 dígitos). */
function telefono(m) {
  const d = m.datos ?? {};
  const texto = [d['Grupo de WhatsApp'], d['Teléfono mamá'], d['Teléfono papá'], d['Teléfono encargado(a)']].find(Boolean) ?? '';
  const digitos = (String(texto).match(/\(([^)]+)\)/)?.[1] ?? String(texto)).replace(/\D/g, '');
  if (digitos.length === 8) return `506${digitos}`;
  return digitos.length > 8 ? digitos : '';
}

function aviso(texto, tipo = 'ok') {
  const t = document.createElement('div');
  t.className = `ad-toast ${tipo}`;
  t.setAttribute('role', tipo === 'error' ? 'alert' : 'status');
  t.textContent = texto;
  document.body.append(t);
  setTimeout(() => t.classList.add('fuera'), 3200);
  setTimeout(() => t.remove(), 3700);
}

async function api(ruta, opciones = {}) {
  try {
    return await pedir(ruta, { ...opciones, token: await token() });
  } catch (e) {
    if (e instanceof ErrorApi && (e.estado === 401 || (e.estado >= 400 && !usuario()))) {
      await salir();
      pintarEntrar('Su sesión venció. Entre otra vez.');
    }
    throw e;
  }
}

// ── pantallas de entrada ───────────────────────────────────────────────────────────────────
const marca = `<img class="ad-logo" src="assets/img/logo.webp" alt="Meraki" width="720" height="252">`;

function tarjeta(contenido) {
  app.innerHTML = `<main class="ad-entrada"><section class="ad-tarjeta">${marca}${contenido}</section></main>`;
  app.querySelector('input')?.focus();
}

function pintarEntrar(mensaje = '') {
  tarjeta(`
    <h1>Matrículas</h1>
    <p class="ad-sub">Entre con su cuenta de la academia.</p>
    <form data-form="entrar" novalidate>
      <label>Correo<input type="email" name="correo" autocomplete="username" required></label>
      <label>Contraseña<input type="password" name="clave" autocomplete="current-password" required></label>
      <p class="ad-error" role="alert">${esc(mensaje)}</p>
      <button class="btn ad-ancho" type="submit">Entrar</button>
      <button class="ad-enlace" type="button" data-a="olvido">¿Olvidó su contraseña?</button>
    </form>`);
}

function pintarOlvido() {
  tarjeta(`
    <h1>Recuperar contraseña</h1>
    <p class="ad-sub">Le enviamos un correo con un enlace para crear una contraseña nueva.</p>
    <form data-form="olvido" novalidate>
      <label>Correo<input type="email" name="correo" autocomplete="username" required></label>
      <p class="ad-error" role="alert"></p>
      <button class="btn ad-ancho" type="submit">Enviar el correo</button>
      <button class="ad-enlace" type="button" data-a="volverEntrar">Volver</button>
    </form>`);
}

function pintarClaveNueva(bienvenida) {
  tarjeta(`
    <h1>${bienvenida ? '¡Bienvenida!' : 'Contraseña nueva'}</h1>
    <p class="ad-sub">${bienvenida ? 'Cree su contraseña para entrar a las matrículas.' : 'Escriba su contraseña nueva.'}</p>
    <form data-form="clave" novalidate>
      <label>Contraseña nueva<input type="password" name="clave" autocomplete="new-password" minlength="8" required></label>
      <label>Repítala<input type="password" name="clave2" autocomplete="new-password" minlength="8" required></label>
      <p class="ad-pista">Al menos 8 caracteres, con letras y números.</p>
      <p class="ad-error" role="alert"></p>
      <button class="btn ad-ancho" type="submit">Guardar y entrar</button>
    </form>`);
}

function pintarSinPermiso() {
  tarjeta(`
    <h1>Sin permiso</h1>
    <p class="ad-sub">La cuenta ${esc(usuario()?.email ?? '')} todavía no tiene acceso a las matrículas. Pídale a la academia que la agregue.</p>
    <button class="btn ghost ad-ancho" type="button" data-a="salir">Salir</button>`);
}

// ── descargar.html: solo el botón del Excel oficial ────────────────────────────────────────
function pintarDescarga() {
  const yo = estado.administradoras[usuario()?.id] ?? '';
  tarjeta(`
    <h1>${yo ? `¡Hola, ${esc(yo.split(' ')[0])}!` : 'Matrículas'}</h1>
    <p class="ad-sub">Descargue el Excel con todas las matrículas, igual al del formulario de Google: una hoja por sede, de la más vieja a la más nueva, sin las anuladas.</p>
    <button class="btn ad-ancho" type="button" data-a="bajarOficial">${icono('descargar')} Descargar Excel</button>
    <p class="ad-pista" data-cuantas></p>
    <button class="ad-enlace" type="button" data-a="salir">Salir</button>`);
}

/** Trae las matrículas de nuevo cada vez (así el Excel siempre sale al día) y baja el oficial. */
async function bajarOficial(b) {
  b.disabled = true;
  b.setAttribute('aria-busy', 'true');
  await cargar();
  b.disabled = false;
  b.removeAttribute('aria-busy');
  if (!estado.ultimaCarga) return;
  descargarOficial();
  const n = estado.matriculas.filter((m) => m.estado !== 'anulada').length;
  const p = app.querySelector('[data-cuantas]');
  if (p) p.textContent = `Última descarga: ${n} matrícula${n === 1 ? '' : 's'}, ${fechaHora(new Date().toISOString())}`;
}

// ── el panel ───────────────────────────────────────────────────────────────────────────────
function filtradas() {
  const f = estado.filtro;
  const q = sinTildes(f.q.trim());
  return estado.matriculas.filter((m) =>
    (!f.sede || m.sede === f.sede)
    && (!f.estado || m.estado === f.estado)
    && (!f.modalidad || m.modalidad === f.modalidad)
    && (!f.grupo || m.grupo === f.grupo)
    && (!q || sinTildes(`${m.atleta} ${m.correo} ${m.codigo_pago} ${Object.values(m.datos ?? {}).join(' ')}`).includes(q)
      || (PROPUESTA && cedulaCoincide(m, f.q)))
    && (!PROPUESTA || pasaFiltros(m, f)));
}

function cuenta(lista) {
  const c = { total: lista.length, pendiente: 0, confirmada: 0, anulada: 0 };
  for (const m of lista) c[m.estado]++;
  return c;
}

function opciones(lista, elegido, todas) {
  return `<option value="">${todas}</option>${lista.map(([v, t]) => `<option value="${esc(v)}" ${v === elegido ? 'selected' : ''}>${esc(t)}</option>`).join('')}`;
}

function pintarPanel() {
  const yo = estado.administradoras[usuario()?.id] ?? usuario()?.email ?? '';
  app.innerHTML = `
    <header class="ad-barra">
      ${marca}
      <span class="ad-titulo">Matrículas</span>
      <span class="ad-yo">${esc(yo)}</span>
      <button class="btn ghost btn-chico" type="button" data-a="salir">Salir</button>
    </header>
    <main class="ad-panel">
      <section class="ad-resumen" data-resumen aria-label="Resumen"></section>
      <section class="ad-filtros" aria-label="Filtros">
        <div class="ad-fila-filtros">
          <div class="ad-sedes" role="group" aria-label="Sede" data-sedes></div>
          ${PROPUESTA ? `<div class="ad-sedes" role="group" aria-label="Vista" data-vistas></div>` : ''}
          <div class="ad-botones">
            <button class="btn ghost btn-chico" type="button" data-a="actualizar">${icono('cambiar')} Actualizar</button>
            <button class="btn ghost btn-chico" type="button" data-a="excel" title="Lo que está filtrado, con todos los datos">${icono('descargar')} Descargar Excel</button>
            ${PROPUESTA ? `<button class="btn ghost btn-chico" type="button" data-a="excelGrupos" title="Una hoja por sede, por grupos, con lo que está filtrado">${icono('descargar')} Excel por grupos</button>` : ''}
            <button class="btn btn-chico" type="button" data-a="excelOficial" title="Igual a la hoja «INSCRIPCION OFICIAL» de Google: todas las sedes, sin las anuladas">${icono('descargar')} Descargar Excel oficial</button>
          </div>
        </div>
        <div class="ad-fila-filtros ad-campos">
          <label class="ad-buscar">${icono('buscar')}<input type="search" placeholder="Buscar atleta, correo, cédula o código" value="${esc(estado.filtro.q)}" data-filtro="q" aria-label="Buscar"></label>
          <select data-filtro="modalidad" aria-label="Modalidad"></select>
          <select data-filtro="grupo" aria-label="Grupo"></select>
          <select data-filtro="estado" aria-label="Estado"></select>
        </div>
        ${PROPUESTA ? `<div class="ad-fila-filtros ad-campos ad-campos-extra">${Object.entries(FILTROS).map(([k, x]) => `<select data-filtro="${k}" aria-label="${esc(x.nombre)}"></select>`).join('')}</div>` : ''}
      </section>
      <section class="ad-lista" data-lista aria-live="polite"></section>
    </main>
    <dialog class="ad-detalle" data-detalle aria-labelledby="ad-detalle-titulo"></dialog>`;
  pintarDatos();
}

/** Vuelve a pintar el resumen, los filtros y la lista (sin tocar el buscador, para no perder el foco). */
function pintarDatos() {
  const f = estado.filtro;
  const enSede = estado.matriculas.filter((m) => !f.sede || m.sede === f.sede);
  const c = cuenta(enSede);
  app.querySelector('[data-resumen]').innerHTML = [
    ['', 'Matrículas', c.total],
    ['pendiente', 'Por revisar', c.pendiente],
    ['confirmada', 'Pago confirmado', c.confirmada],
    ['anulada', 'Anuladas', c.anulada],
  ].map(([e, t, n]) => `
    <button class="ad-cifra ${e || 'todas'} ${f.estado === e ? 'activa' : ''}" type="button" data-a="estado" data-estado="${e}" aria-pressed="${f.estado === e}">
      <b>${n}</b><span>${t}</span>
    </button>`).join('');

  app.querySelector('[data-sedes]').innerHTML = [['', 'Todas'], ...distintos(estado.matriculas, 'sede', nombreSede)].map(([id, n]) => `
    <button type="button" class="ad-pill ${f.sede === id ? 'activa' : ''}" data-a="sede" data-sede="${id}" aria-pressed="${f.sede === id}">${esc(n)}</button>`).join('');

  const ocup = PROPUESTA ? ocupacion(estado.matriculas) : {};
  const grupos = distintos(estado.matriculas.filter((m) => (!f.sede || m.sede === f.sede) && (!f.modalidad || m.modalidad === f.modalidad)),
    'grupo', (m) => `${f.sede ? nombreGrupo(m) : `${nombreGrupo(m)} · ${nombreSede(m)}`}${PROPUESTA ? ` (${ocup[m.grupo] ?? 0})` : ''}`);
  if (f.grupo && !grupos.some(([id]) => id === f.grupo)) f.grupo = '';
  app.querySelector('[data-filtro=modalidad]').innerHTML = opciones(distintos(estado.matriculas, 'modalidad', nombreModalidad), f.modalidad, 'Todas las modalidades');
  app.querySelector('[data-filtro=grupo]').innerHTML = opciones(grupos, f.grupo, 'Todos los grupos');
  app.querySelector('[data-filtro=estado]').innerHTML = opciones(Object.entries(ESTADOS).map(([k, v]) => [k, v.nombre]), f.estado, 'Todos los estados');
  if (PROPUESTA) {
    for (const [k, x] of Object.entries(FILTROS)) app.querySelector(`[data-filtro=${k}]`).innerHTML = opciones(x.opciones, f[k], x.todas);
    app.querySelector('[data-vistas]').innerHTML = [['lista', 'Lista'], ['grupos', 'Por grupos']].map(([v, t]) => `
      <button type="button" class="ad-pill ${estado.vista === v ? 'activa' : ''}" data-a="vista" data-vista="${v}" aria-pressed="${estado.vista === v}">${t}</button>`).join('');
  }

  const lista = filtradas();
  const caja = app.querySelector('[data-lista]');
  if (estado.cargando && !estado.matriculas.length) {
    caja.innerHTML = `<p class="ad-vacio">Cargando matrículas…</p>`;
    return;
  }
  if (PROPUESTA && estado.vista === 'grupos' && estado.matriculas.length) {
    const sedes = f.sede ? [f.sede] : ordenSedes(estado.matriculas.map((m) => m.sede));
    caja.innerHTML = vistaGrupos({ lista: paraGrupos(lista, f.estado), todas: estado.matriculas, sedes, nombreSede: (id) => nombreSede(estado.matriculas.find((m) => m.sede === id)), estados: ESTADOS });
    return;
  }
  if (!lista.length) {
    caja.innerHTML = `<p class="ad-vacio">${estado.matriculas.length ? 'Ninguna matrícula coincide con los filtros.' : 'Todavía no hay matrículas. Cuando una familia matricule, aparece aquí.'}</p>`;
    return;
  }
  caja.innerHTML = `
    <div class="ad-cabeza" aria-hidden="true"><span>Atleta</span><span>Grupo</span><span>Contacto</span><span>Total</span><span>Estado</span></div>
    ${lista.map((m) => {
      const d = m.datos ?? {};
      const quien = d['Mamá'] || d['Papá'] || d['Encargado(a)'] || d['Llena la matrícula'] || '';
      return `
      <button class="ad-fila ${m.estado}" type="button" data-a="abrir" data-id="${m.id}">
        <span class="ad-atleta"><b>${esc(m.atleta)}</b><small>${fecha(m.creada_en)} · ${esc(m.codigo_pago)}</small>${PROPUESTA ? avisosHtml(m) : ''}</span>
        <span class="ad-grupo"><b>${esc(nombreGrupo(m))}</b><small>${esc(nombreSede(m))} · ${esc(nombreModalidad(m))}</small></span>
        <span class="ad-contacto"><b>${esc(quien)}</b><small>${esc(m.correo)}</small></span>
        <span class="ad-total">${m.total != null ? crc(m.total) : ''}</span>
        <span class="ad-estado ${m.estado}">${ESTADOS[m.estado].nombre}</span>
      </button>`;
    }).join('')}
    <p class="ad-pie">${lista.length} de ${estado.matriculas.length} matrículas</p>`;
}

// ── el detalle de una matrícula ──────────────────────────────────────────────────────────────
function pintarDetalle(m) {
  const d = m.datos ?? {};
  const usadas = new Set();
  const bloque = (titulo, llaves) => {
    const filas = llaves.filter((k) => d[k] !== undefined && d[k] !== '' && d[k] !== null).map((k) => {
      usadas.add(k);
      return `<div><dt>${esc(k)}</dt><dd>${esc(valor(d[k], k))}</dd></div>`;
    });
    return filas.length ? `<section><h3>${titulo}</h3><dl>${filas.join('')}</dl></section>` : '';
  };
  const secciones = SECCIONES.map(([t, ll]) => bloque(t, ll)).join('');
  const resto = bloque('Otros datos', Object.keys(d).filter((k) => !usadas.has(k)));
  const tel = telefono(m);
  const revisada = m.revisada_en ? `${ESTADOS[m.estado].nombre} por ${esc(estado.administradoras[m.revisada_por] ?? 'la academia')} · ${fechaHora(m.revisada_en)}` : '';

  const dlg = app.querySelector('[data-detalle]');
  dlg.innerHTML = `
    <form method="dialog" class="ad-cerrar"><button class="btn ghost ad-redondo" aria-label="Cerrar">${icono('cerrar')}</button></form>
    <header>
      <span class="ad-estado ${m.estado}">${ESTADOS[m.estado].nombre}</span>
      <h2 id="ad-detalle-titulo">${esc(m.atleta)}</h2>
      <p>Matriculada el ${fechaHora(m.creada_en)}${revisada ? `<br><small>${revisada}</small>` : ''}</p>
    </header>
    <div class="ad-detalle-cuerpo">
      <div class="ad-columna">
        <section class="ad-comprobante" data-comprobante><h3>Comprobante del SINPE</h3><p class="ad-pista">Cargando…</p></section>
        <section class="ad-acciones">
          <h3>Revisión</h3>
          <div class="ad-botones">
            ${m.estado !== 'confirmada' ? `<button class="btn btn-chico" type="button" data-a="cambiarEstado" data-estado="confirmada">${icono('check')} Confirmar pago</button>` : ''}
            ${m.estado !== 'pendiente' ? `<button class="btn ghost btn-chico" type="button" data-a="cambiarEstado" data-estado="pendiente">Volver a «por revisar»</button>` : ''}
            ${m.estado !== 'anulada' ? `<button class="btn ghost btn-chico ad-peligro" type="button" data-a="anular">Anular</button>` : ''}
            ${tel ? `<a class="btn btn-whatsapp btn-chico" href="https://wa.me/${tel}" target="_blank" rel="noopener">${icono('whatsapp')} WhatsApp</a>` : ''}
            <a class="btn ghost btn-chico" href="mailto:${esc(m.correo)}">${icono('correo')} Correo</a>
          </div>
          <label class="ad-nota">Nota de la academia (solo la ven ustedes)
            <textarea rows="3" maxlength="2000" data-nota>${esc(m.nota ?? '')}</textarea>
          </label>
          <button class="btn ghost btn-chico" type="button" data-a="guardarNota">Guardar nota</button>
        </section>
      </div>
      <div class="ad-columna ad-datos">${secciones}${resto}</div>
    </div>`;
  if (!dlg.open) dlg.showModal();
  estado.abierta = m.id;
  cargarComprobante(m);
}

async function cargarComprobante(m) {
  const caja = app.querySelector('[data-comprobante]');
  if (!m.comprobante) {
    caja.querySelector('.ad-pista').textContent = 'Esta matrícula no tiene comprobante.';
    return;
  }
  try {
    const r = await api(`/storage/v1/object/sign/comprobantes/${encodeURIComponent(m.comprobante)}`, {
      metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ expiresIn: 600 }),
    });
    if (estado.abierta !== m.id) return;
    const url = `${SUPABASE.url}/storage/v1${r.signedURL}`;
    const pdf = m.comprobante.endsWith('.pdf');
    caja.innerHTML = `<h3>Comprobante del SINPE</h3>
      ${pdf ? `<p class="ad-pista">Es un PDF.</p>` : `<a href="${esc(url)}" target="_blank" rel="noopener"><img src="${esc(url)}" alt="Comprobante del SINPE de ${esc(m.atleta)}"></a>`}
      <a class="btn ghost btn-chico" href="${esc(url)}" target="_blank" rel="noopener">Abrir ${pdf ? 'el PDF' : 'en grande'}</a>`;
  } catch {
    if (estado.abierta === m.id) caja.querySelector('.ad-pista').textContent = 'No se pudo cargar el comprobante.';
  }
}

async function actualizarMatricula(id, cambios) {
  const [m] = await api(`/rest/v1/matriculas?id=eq.${id}&select=*`, {
    metodo: 'PATCH', encabezados: { ...comoJson, Prefer: 'return=representation' }, cuerpo: JSON.stringify(cambios),
  });
  const i = estado.matriculas.findIndex((x) => x.id === id);
  if (m && i >= 0) estado.matriculas[i] = m;
  return m;
}

// ── cargar ─────────────────────────────────────────────────────────────────────────────────
async function cargar() {
  estado.cargando = true;
  app.querySelector('[data-a=actualizar]')?.setAttribute('aria-busy', 'true');
  try {
    const todas = [];
    for (let desde = 0; ; desde += 1000) {
      const lote = await api(`/rest/v1/matriculas?select=*&order=creada_en.desc&offset=${desde}&limit=1000`);
      todas.push(...lote);
      if (lote.length < 1000) break;
    }
    estado.matriculas = todas;
    estado.ultimaCarga = Date.now();
  } catch (e) {
    if (usuario()) aviso(`No se pudieron cargar las matrículas: ${e.message}`, 'error');
  } finally {
    estado.cargando = false;
    app.querySelector('[data-a=actualizar]')?.removeAttribute('aria-busy');
    if (app.querySelector('[data-lista]')) pintarDatos();
  }
}

async function arrancarPanel() {
  try {
    const admins = await api('/rest/v1/administradoras?select=user_id,nombre');
    if (!admins.some((a) => a.user_id === usuario()?.id)) return pintarSinPermiso();
    estado.administradoras = Object.fromEntries(admins.map((a) => [a.user_id, a.nombre]));
  } catch (e) {
    if (!usuario()) return;
    return tarjeta(`<h1>Sin conexión</h1><p class="ad-sub">${esc(e.message)}</p><button class="btn ad-ancho" type="button" data-a="reintentar">Reintentar</button>`);
  }
  if (SOLO_DESCARGA) return pintarDescarga();
  estado.cargando = true;
  pintarPanel();
  await cargar();
}

// ── Excel ──────────────────────────────────────────────────────────────────────────────────
function descargarExcel() {
  const lista = filtradas();
  if (!lista.length) return aviso('No hay matrículas para descargar con estos filtros.', 'error');
  const columnas = [];
  for (const m of [...lista].reverse()) for (const k of Object.keys(m.datos ?? {})) if (!columnas.includes(k)) columnas.push(k);
  const fila = (m) => [
    fechaHora(m.creada_en),
    ESTADOS[m.estado].nombre,
    ...columnas.map((k) => m.datos?.[k] ?? ''),
    m.nota ?? '',
  ];
  const encabezado = ['Fecha de matrícula', 'Estado', ...columnas, 'Nota de la academia'];
  const sedes = [...new Set(lista.map((m) => m.sede))];
  const hojas = sedes.map((s) => ({
    nombre: nombreSede(lista.find((m) => m.sede === s)),
    filas: [encabezado, ...lista.filter((m) => m.sede === s).reverse().map(fila)], // de la más vieja a la más nueva
  }));
  bajar(hojas, 'Matrículas Meraki', lista.length);
}

/** Excel "Por grupos" (propuesta): lo filtrado, sin anuladas salvo que se filtre por ellas. */
function descargarGrupos() {
  const lista = paraGrupos(filtradas(), estado.filtro.estado);
  if (!lista.length) return aviso('No hay matrículas para descargar con estos filtros.', 'error');
  bajar(hojasPorGrupos(lista, estado.matriculas, nombreSede, ESTADOS), 'Matrícula Meraki - Por grupos', lista.length);
}

/** Excel oficial: igual a la hoja «INSCRIPCION OFICIAL» de Google (ver oficial.js). */
function descargarOficial() {
  const hojas = hojasOficiales(estado.matriculas, nombreSede);
  const n = hojas.reduce((s, h) => s + h.filas.length - 1, 0);
  if (!n) return aviso('Todavía no hay matrículas (sin contar las anuladas).', 'error');
  bajar(hojas, 'Matrícula Meraki - Inscripción oficial', n);
}

function bajar(hojas, nombre, n) {
  const blob = crearXlsx(hojas);
  const hoy = new Date().toLocaleDateString('en-CA', zona);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${nombre} ${hoy}.xlsx`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  aviso(`Listo: ${n} matrícula${n === 1 ? '' : 's'} en el Excel.`);
}

// ── eventos ────────────────────────────────────────────────────────────────────────────────
const errorDe = (form, msg) => { form.querySelector('.ad-error').textContent = msg; };
const ocupado = (form, si) => {
  const b = form.querySelector('[type=submit]');
  b.disabled = si;
  b.setAttribute('aria-busy', String(si));
};

app.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  ocupado(form, true);
  try {
    if (form.dataset.form === 'entrar') {
      if (!d.correo || !d.clave) throw new Error('Escriba su correo y su contraseña.');
      await entrar(d.correo, d.clave);
      await arrancarPanel();
    } else if (form.dataset.form === 'olvido') {
      if (!/^\S+@\S+\.\S+$/.test(d.correo)) throw new Error('Escriba su correo.');
      await recuperar(d.correo);
      tarjeta(`<h1>Revise su correo</h1><p class="ad-sub">Si ${esc(d.correo)} tiene una cuenta, le llegó un enlace para crear su contraseña nueva.</p><button class="btn ghost ad-ancho" type="button" data-a="volverEntrar">Volver</button>`);
    } else if (form.dataset.form === 'clave') {
      if (d.clave.length < 8) throw new Error('Use al menos 8 caracteres.');
      if (d.clave !== d.clave2) throw new Error('Las dos contraseñas no coinciden.');
      await cambiarClave(d.clave);
      aviso('Contraseña guardada.');
      await arrancarPanel();
    }
  } catch (err) {
    if (form.isConnected) {
      errorDe(form, err.message);
      ocupado(form, false);
    }
  }
});

const acciones = {
  olvido: pintarOlvido,
  volverEntrar: () => pintarEntrar(),
  reintentar: arrancarPanel,
  async salir() {
    await salir();
    estado.matriculas = [];
    pintarEntrar();
  },
  actualizar: cargar,
  excel: descargarExcel,
  excelOficial: descargarOficial,
  bajarOficial,
  excelGrupos: descargarGrupos,
  vista(b) { estado.vista = b.dataset.vista; pintarDatos(); },
  sede(b) { estado.filtro.sede = b.dataset.sede; pintarDatos(); },
  estado(b) { estado.filtro.estado = b.dataset.estado; pintarDatos(); },
  abrir(b) {
    const m = estado.matriculas.find((x) => x.id === b.dataset.id);
    if (m) pintarDetalle(m);
  },
  async cambiarEstado(b) {
    b.disabled = true;
    try {
      const m = await actualizarMatricula(estado.abierta, { estado: b.dataset.estado });
      aviso(`${m.atleta}: ${ESTADOS[m.estado].nombre.toLowerCase()}.`);
      pintarDatos();
      pintarDetalle(m);
    } catch (e) {
      b.disabled = false;
      aviso(`No se pudo guardar: ${e.message}`, 'error');
    }
  },
  anular(b) {
    // sin ventanita del navegador: el botón pide que lo toquen otra vez para confirmar
    // (dataset es de solo lectura: no se puede reemplazar, solo cambiar sus claves)
    if (b.dataset.seguro) return acciones.cambiarEstado(b);
    b.dataset.seguro = '1';
    b.dataset.estado = 'anulada';
    b.textContent = '¿Seguro? Tocar otra vez para anular';
    setTimeout(() => { if (b.isConnected) { delete b.dataset.seguro; b.textContent = 'Anular'; } }, 4000);
  },
  async guardarNota(b) {
    const nota = app.querySelector('[data-nota]').value.trim();
    b.disabled = true;
    try {
      await actualizarMatricula(estado.abierta, { nota: nota || null });
      aviso('Nota guardada.');
    } catch (e) {
      aviso(`No se pudo guardar la nota: ${e.message}`, 'error');
    } finally {
      b.disabled = false;
    }
  },
};

app.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b && acciones[b.dataset.a]) acciones[b.dataset.a](b);
  // tocar fuera del detalle lo cierra
  if (e.target.matches('dialog[data-detalle]')) e.target.close();
});
// las filas de "Por grupos" son filas de tabla: también se abren con Enter
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('tr[data-a=abrir]')) acciones.abrir(e.target);
});
app.addEventListener('close', (e) => {
  if (e.target.matches('[data-detalle]')) estado.abierta = null;
}, true);

let tBuscar = 0;
app.addEventListener('input', (e) => {
  const k = e.target.dataset.filtro;
  if (!k) return;
  estado.filtro[k] = e.target.value;
  if (k === 'q') {
    clearTimeout(tBuscar);
    tBuscar = setTimeout(pintarDatos, 150);
  } else pintarDatos();
});

// al volver a la pestaña, trae lo nuevo (si pasó más de un minuto)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && app.querySelector('[data-lista]') && Date.now() - estado.ultimaCarga > 60000) cargar();
});

// ── arrancar ───────────────────────────────────────────────────────────────────────────────
async function iniciar() {
  if (!backendListo()) return tarjeta('<h1>Falta configurar</h1><p class="ad-sub">Ponga la dirección y la llave de Supabase en js/config.js.</p>');
  try {
    const enlace = await desdeEnlace();
    if (enlace?.error) return pintarEntrar(enlace.error);
    if (enlace?.tipo === 'invite' || enlace?.tipo === 'recovery') return pintarClaveNueva(enlace.tipo === 'invite');
  } catch {
    return pintarEntrar('El enlace no sirve o ya venció. Pida uno nuevo.');
  }
  if (!usuario()) return pintarEntrar();
  try {
    await token();
  } catch {
    if (!usuario()) return pintarEntrar('Su sesión venció. Entre otra vez.');
  }
  return arrancarPanel();
}

iniciar();

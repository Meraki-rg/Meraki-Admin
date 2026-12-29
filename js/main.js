import { SUPABASE } from './config.js';
import { DIAS, GRUPOS } from './datos/grupos.js';
import { codigoAlAzar, datosParaGuardar, errorCodigo, formularioCodigo, mensajeCodigo } from './codigos.js';
import { crc, esc } from './formato.js';
import { cuposCambiados, moduloCupos, ponerCupos } from './cupos.js';
import { cuadroHermanas } from './hermanas.js';
import { icono } from './iconos.js';
import {
  BASES, ESTADOS, MODALIDADES, PESTANAS, SEDES, codigoFiltro, filtrar, moduloGrupos, moduloInicio, moduloLista, nombreSede, ventanaGrupo,
} from './modulos.js';
import { hojasOficiales } from './oficial.js';
import { conCuales, cruces, errorPromo, estadoPromo, formularioPromo, mensajeSugerido, moduloPromociones, vistaPrevia } from './promociones.js';
import { ocupacion } from './propuesta.js';
import { PALABRA, moduloReiniciar, paraBorrar, tituloGrupo, ventanaBorrar } from './reiniciar.js';
import { cambiarClave, desdeEnlace, entrar, recuperar, salir, token, usuario } from './sesion.js';
import { MINUTOS, vencida, vigilarInactividad } from './inactividad.js';
import { ErrorApi, backendListo, comoJson, pedir } from './supabase.js';
import { crearXlsx } from './xlsx.js';

/*
 * Administración de matrículas de Meraki, por módulos:
 *   #/inicio      gráficos, lo que falta revisar, cumpleaños y cupos
 *   #/revision    las matrículas por revisar (con filtros por sede, modalidad y grupo)
 *   #/filtrar     las confirmadas, con los mismos filtros; desde el detalle se cambian de grupo
 *   #/grupos      las listas oficiales por grupo (Grupos ✓)
 *   #/anuladas    las anuladas
 *   #/promociones promociones por temporada, beca de hermanas y becas con código (crear, editar, apagar y encender)
 *   #/cupos       el máximo de atletas de cada grupo (lo usa la página de matrícula)
 *   #/reiniciar   borrar para siempre todas las matrículas o las de un grupo
 *   #/bitacora, #/horarios  llegan en las fases 2 y 3
 * descargar.html usa este mismo archivo en modo "solo descargar" (entrar y bajar el Excel oficial).
 */

const app = document.getElementById('admin');
// descargar.html: la versión chiquita (entrar y bajar el Excel oficial, nada más)
const SOLO_DESCARGA = app.dataset.modo === 'descarga';
const SECCIONES = [
  ['Pago', ['Código de pago', 'Matrícula', 'Mensualidad', 'Promoción', 'Código', 'Descuento', 'Total pagado']],
  ['Grupo', ['Sede', 'Modalidad', 'Modalidad grupal', 'Grupo', 'Nueva o ya entrena', 'Días', 'Cantidad de días', 'Horario']],
  ['Atleta', ['Atleta', 'Fecha de nacimiento', 'Edad', 'Nacionalidad', 'Tipo de documento', 'Cédula', 'Dirección', 'Dirección exacta', 'Tipo de sangre', 'Mano predominante', 'Centro educativo', 'Enfermedad o condición', 'Lesiones o quebraduras']],
  ['Familia', ['Mamá', 'Teléfono mamá', 'Papá', 'Teléfono papá', 'Encargado(a)', 'Parentesco', 'Teléfono encargado(a)', 'Grupo de WhatsApp']],
  ['Quién matriculó', ['Correo', 'Llena la matrícula', 'Cédula de quien llena', 'Acepta el reglamento', 'Autoriza fotos']],
];
const SOLO_FICHA = new Set(['Dirección exacta']); // se ven en la ficha de la atleta, pero no van en el Excel
const DINERO = new Set(['Matrícula', 'Mensualidad', 'Descuento', 'Total pagado']);
const FILTRO_VACIO = { sede: '', modalidad: '', grupo: '', estado: '', fotos: '', q: '' };
const TABLET = matchMedia('(min-width: 761px) and (max-width: 1100px)');

const estado = {
  matriculas: [],
  administradoras: {},
  filtro: { ...FILTRO_VACIO },
  ruta: { mod: 'inicio', tab: 'sede', params: new URLSearchParams() },
  pasos: 0, // cuántas pantallas lleva dentro del panel (para el botón Volver)
  animado: false, // el inicio se anima solo la primera vez
  // lo que se escogió en el inicio: estado de la dona, escala de las líneas, día abierto, cumpleaños
  inicio: { serie: '', escala: 'dias', dia: '', cumples: {}, rango: {}, menuCumples: '', animarLinea: false },
  grupoSolo: '', // Grupos ✓: ver solo un grupo
  promos: { pestana: 'promos', lista: null, error: '', avisoEn: null }, // Promociones: se cargan al entrar al módulo
  cambio: false, // el filtro acaba de cambiar (las etiquetas y la lista lo marcan)
  cargando: false,
  ultimaCarga: 0,
  abierta: null,
  cupos: { listos: false, error: '' }, // el máximo de cada grupo, de la base de datos
  borrar: null, // Reiniciar: { grupo, lista } de lo que se está por borrar
};

// ── utilidades ─────────────────────────────────────────────────────────────────────────────
const zona = { timeZone: 'America/Costa_Rica' };
const fechaHora = (iso) => new Date(iso).toLocaleString('es-CR', { ...zona, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    <h1>Admin - Meraki</h1>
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

// ── el panel: menú, barra de arriba y rutas ────────────────────────────────────────────────
const MENU = [
  { mod: 'inicio', texto: 'Inicio', icono: 'inicio' },
  { mod: 'revision', texto: 'Revisión', icono: 'revision', burbuja: true, sub: true },
  { mod: 'filtrar', texto: 'Filtrar', icono: 'filtro', sub: true },
  { mod: 'grupos', texto: 'Grupos ✓', icono: 'grupos' },
  { mod: 'cupos', texto: 'Cupos', icono: 'cupos' },
  { mod: 'anuladas', texto: 'Anuladas', icono: 'anuladas', sub: true },
  { mod: 'promociones', texto: 'Promociones', icono: 'promociones' },
  { mod: 'bitacora', texto: 'Bitácora', icono: 'bitacora', pronto: true },
  { mod: 'horarios', texto: 'Horarios', icono: 'horarios', pronto: true },
  { mod: 'reiniciar', texto: 'Reiniciar', icono: 'basura' },
];
const TITULOS = { inicio: 'Inicio', revision: 'Revisión', filtrar: 'Filtrar', grupos: 'Grupos ✓', anuladas: 'Anuladas', promociones: 'Promociones y becas', bitacora: 'Bitácora', horarios: 'Horarios', reiniciar: 'Reiniciar', cupos: 'Cupos' };

/** "#/filtrar/grupo?sede=naranjo" → { mod: 'filtrar', tab: 'grupo', params }. */
function leerRuta() {
  const [camino, q = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [mod, tab] = camino.split('/');
  return {
    mod: TITULOS[mod] ? mod : 'inicio',
    tab: PESTANAS[tab] ? tab : 'sede',
    params: new URLSearchParams(q),
  };
}

function pintarPanel() {
  const yo = estado.administradoras[usuario()?.id] ?? usuario()?.email ?? '';
  app.innerHTML = `
    <div class="pn">
      <aside class="nv" id="menu" aria-label="Menú">
        <a class="nv-marca" href="#/inicio" aria-label="Meraki, ir al inicio">${marca}</a>
        <nav class="nv-lista" data-menu></nav>
        <div class="nv-pie">
          <button class="nv-plegar" type="button" data-a="plegar" aria-controls="menu" aria-expanded="true" title="Guardar el menú">${icono('plegar')}<span>Guardar el menú</span></button>
          <span class="nv-yo"><span class="in-avatar">${esc((yo || '?')[0].toUpperCase())}</span><span><b>${esc(yo)}</b><small>Administradora</small></span></span>
          <button class="btn ghost btn-chico ad-ancho" type="button" data-a="salir">${icono('salir')} Salir</button>
        </div>
      </aside>
      <div class="nv-velo" data-a="cerrarMenu" aria-hidden="true"></div>
      <div class="pn-lado">
        <header class="tb">
          <a class="bar-volver" href="#/inicio" data-a="volver" data-volver>${icono('izquierda')}<span>Volver</span></a>
          <a class="tb-marca" href="#/inicio" aria-label="Meraki, ir al inicio">${marca}</a>
          <span class="tb-titulo" data-titulo></span>
          <button class="btn ghost btn-chico tb-menu" type="button" data-a="abrirMenu" aria-controls="menu" aria-expanded="false">${icono('menu')}<span>Menú</span></button>
        </header>
        <main class="pn-contenido" id="contenido" tabindex="-1"></main>
      </div>
    </div>
    <dialog class="ad-detalle" data-detalle aria-labelledby="ad-detalle-titulo"></dialog>
    <dialog class="ad-detalle pr-ventana" data-promo aria-labelledby="t-promo"></dialog>
    <dialog class="ad-mini ad-grupo-ventana" data-ventana-grupo aria-labelledby="t-grupo"></dialog>
    <dialog class="ad-mini rn-ventana" data-borrar aria-labelledby="t-borrar"></dialog>
    <dialog class="ad-mini" data-rango aria-labelledby="t-rango">
      <form data-form="rango" novalidate>
        <h2 id="t-rango">Cumpleaños entre dos fechas</h2>
        <p class="in-sub" data-rango-sede></p>
        <label>Desde<input type="date" name="desde" required></label>
        <label>Hasta<input type="date" name="hasta" required></label>
        <p class="ad-error" role="alert"></p>
        <div class="ad-botones"><button class="btn ghost btn-chico" type="button" data-a="cerrarRango">Cancelar</button><button class="btn btn-chico" type="submit">Ver cumpleañeras</button></div>
      </form>
    </dialog>`;
  aplicarPlegado();
  pintarRuta();
}

/** El menú: en Revisión, Filtrar y Anuladas se abre el submenú de filtros, con el código del filtro puesto (SR, Comp, N1…). */
function pintarMenu() {
  const pend = estado.matriculas.filter((m) => m.estado === 'pendiente').length;
  const { mod, tab } = estado.ruta;
  const f = estado.filtro;
  app.querySelector('[data-menu]').innerHTML = MENU.map((it) => {
    const activo = it.mod === mod;
    const pestanas = it.sub ? BASES[it.mod].pestanas : [];
    const puestos = pestanas.filter((k) => codigoFiltro(k, f)).length;
    return `
      <a class="nv-item ${activo ? 'activo' : ''} ${it.pronto ? 'pronto' : ''}" href="#/${it.mod}${it.sub ? `/${pestanas.includes(tab) ? tab : 'sede'}` : ''}" ${activo ? 'aria-current="page"' : ''} title="${esc(it.texto)}">
        ${icono(it.icono)}<span>${it.texto}</span>
        ${it.burbuja && pend ? `<em class="nv-burbuja">${pend}</em>` : ''}${it.pronto ? '<em class="nv-pronto">pronto</em>' : ''}
        ${it.sub && !activo && puestos ? `<em class="nv-filtros" title="${puestos} filtro${puestos === 1 ? '' : 's'} puesto${puestos === 1 ? '' : 's'}">${icono('filtro')}</em>` : ''}
      </a>
      ${it.sub && activo ? `<div class="nv-sub">${pestanas.map((k) => {
        const cod = codigoFiltro(k, f);
        return `<a class="${tab === k ? 'activo' : ''}" href="#/${it.mod}/${k}" ${tab === k ? 'aria-current="true"' : ''}>${PESTANAS[k]}${cod ? `<em class="nv-codigo">${esc(cod)}</em>` : ''}</a>`;
      }).join('')}</div>` : ''}`;
  }).join('');
}

/** Menú plegado (riel de íconos): por gusto en la compu, y solito en la tablet. */
function aplicarPlegado() {
  const pn = app.querySelector('.pn');
  if (!pn) return;
  const gusto = localStorage.getItem('meraki-menu');
  const plegado = !matchMedia('(max-width: 760px)').matches && (gusto ? gusto === 'plegado' : TABLET.matches);
  pn.classList.toggle('plegado', plegado);
  const b = app.querySelector('[data-a=plegar]');
  b?.setAttribute('aria-expanded', String(!plegado));
  b?.setAttribute('title', plegado ? 'Abrir el menú' : 'Guardar el menú');
  b?.querySelector('span')?.replaceChildren(plegado ? 'Abrir el menú' : 'Guardar el menú');
}
TABLET.addEventListener('change', aplicarPlegado);
matchMedia('(max-width: 760px)').addEventListener('change', aplicarPlegado);

/** Pinta el módulo de la ruta actual (y el menú y la barra). */
function pintarRuta({ conservarFoco = false } = {}) {
  const cont = app.querySelector('#contenido');
  if (!cont) return;
  const { mod, tab, params } = estado.ruta;
  pintarMenu();
  app.querySelector('[data-titulo]').textContent = TITULOS[mod];
  app.querySelector('[data-volver]').hidden = mod === 'inicio';

  const enfocado = conservarFoco && document.activeElement?.dataset?.filtro;
  const cursor = enfocado ? document.activeElement.selectionStart : null;

  let html;
  if (mod === 'inicio') {
    html = moduloInicio(estado.matriculas, { yo: estado.administradoras[usuario()?.id] ?? '', cargando: estado.cargando, administradoras: estado.administradoras, ui: estado.inicio });
    estado.inicio.animarLinea = false;
  } else if (BASES[mod]) {
    html = moduloLista(estado.matriculas, mod, estado.filtro, tab, { cargando: estado.cargando, cambio: estado.cambio });
    estado.cambio = false;
  } else if (mod === 'grupos') {
    html = moduloGrupos(estado.matriculas, params.get('sede'), estado.grupoSolo);
  } else if (mod === 'promociones') {
    html = moduloPromociones(estado.promos, estado.administradoras, estado.matriculas);
  } else if (mod === 'cupos') {
    html = moduloCupos(estado.matriculas, { ...estado.cupos, cargando: estado.cargando });
  } else if (mod === 'reiniciar') {
    html = moduloReiniciar(estado.matriculas, { cargando: estado.cargando });
  } else {
    html = moduloPronto(mod);
  }
  const animar = mod === 'inicio' && !estado.animado && estado.matriculas.length && !sinMovimiento();
  cont.classList.toggle('anima', Boolean(animar));
  cont.innerHTML = html;
  if (animar) {
    estado.animado = true;
    contar(cont);
  }
  if (enfocado) {
    const campo = cont.querySelector(`[data-filtro="${enfocado}"]`);
    campo?.focus();
    if (cursor != null) campo?.setSelectionRange?.(cursor, cursor);
  }
}

function moduloPronto(mod) {
  const que = {
    bitacora: ['Bitácora', 'Va a anotar solita cada cambio: quién confirmó, anuló, movió de grupo o escribió una nota, y cuándo.', 'fase 2'],
    horarios: ['Horarios', 'Aquí van a subir el Excel de horarios, precios y grupos (con una plantilla). La página de matrícula los va a leer de aquí, así no dependen de nadie para publicar los horarios nuevos.', 'fase 3'],
  }[mod];
  return `
    <header class="md-cabeza"><div><h1>${que[0]}</h1><p>${que[1]}</p></div></header>
    <section class="tarjeta md-pronto"><span aria-hidden="true">🛠️</span><b>Estamos construyendo este módulo</b><p>Llega en la ${que[2]}.</p>
    <a class="btn ghost btn-chico" href="#/inicio">${icono('izquierda')} Volver al inicio</a></section>`;
}

/** Los números del inicio suben de 0 a su valor. */
function contar(raiz) {
  const nums = raiz.querySelectorAll('.gr-num');
  const t0 = performance.now();
  const dur = 1100;
  const paso = (t) => {
    const p = Math.min(1, (t - t0) / dur);
    const e = 1 - (1 - p) ** 3;
    for (const n of nums) n.textContent = Math.round(+n.dataset.hasta * e);
    if (p < 1) requestAnimationFrame(paso);
  };
  for (const n of nums) n.textContent = '0';
  requestAnimationFrame(paso);
}

function irA(hash) {
  if (location.hash === hash) pintarRuta();
  else location.hash = hash;
}

window.addEventListener('hashchange', () => {
  if (!app.querySelector('#contenido')) return;
  app.querySelector('[data-ventana-grupo][open]')?.close();
  app.querySelector('[data-promo][open]')?.close();
  app.querySelector('[data-borrar][open]')?.close();
  const antes = estado.ruta;
  estado.ruta = leerRuta();
  if (antes.mod !== estado.ruta.mod || antes.params.get('sede') !== estado.ruta.params.get('sede')) estado.grupoSolo = '';
  estado.inicio.dia = '';
  estado.inicio.menuCumples = '';
  aplicarParams();
  estado.pasos = estado.ruta.mod === 'inicio' ? 0 : estado.pasos + 1;
  cerrarMenu();
  estado.promos.avisoEn = null;
  pintarRuta();
  if (antes.mod !== estado.ruta.mod) {
    if (estado.ruta.mod === 'promociones') cargarPromos();
    window.scrollTo({ top: 0 });
    app.querySelector('#contenido')?.focus({ preventScroll: true });
  }
});

/** Los enlaces del inicio traen el filtro en la dirección (?sede=naranjo). */
function aplicarParams() {
  const p = estado.ruta.params;
  for (const k of ['sede', 'modalidad', 'grupo', 'estado', 'fotos']) if (p.has(k)) estado.filtro[k] = p.get(k);
}

function abrirMenu() {
  app.querySelector('.pn')?.classList.add('menu-abierto');
  app.querySelector('[data-a=abrirMenu]')?.setAttribute('aria-expanded', 'true');
  app.querySelector('.nv-item.activo, .nv-item')?.focus();
}
function cerrarMenu() {
  app.querySelector('.pn')?.classList.remove('menu-abierto');
  app.querySelector('[data-a=abrirMenu]')?.setAttribute('aria-expanded', 'false');
}

// ── el detalle de una matrícula ──────────────────────────────────────────────────────────────
const nombresDias = (dias) => {
  const n = dias.map((d, i) => (i ? DIAS[d][2].toLowerCase() : DIAS[d][2]));
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0] ?? '';
};
const horaDelDia = (g, d) => g.tramos?.find((t) => t.dias.includes(d))?.hora ?? g.hora;
const horarioDias = (g, dias) => dias.map((d) => `${DIAS[d][1]} ${horaDelDia(g, d)}`).join(' · ');

/** Las opciones para cambiar de grupo: los grupos de la misma sede (y en los de "uno o ambos días", cada combinación). */
function opcionesMover(m) {
  const ocup = ocupacion(estado.matriculas);
  return GRUPOS.filter((g) => g.sede === m.sede).flatMap((g) => {
    const combos = g.o ? [g.dias, ...g.dias.map((d) => [d])] : [g.dias];
    return combos.map((dias) => {
      const valorOp = `${g.id}|${dias.join(',')}`;
      const actual = m.grupo === g.id && (m.datos?.['Días'] ?? '') === nombresDias(dias);
      const n = ocup[g.id] ?? 0;
      return `<option value="${esc(valorOp)}" ${actual ? 'selected' : ''}>${esc(`${g.nombre} · ${nombresDias(dias)} · ${n}/${g.cupo}${n >= g.cupo ? ' (lleno)' : ''}${actual ? ' — actual' : ''}`)}</option>`;
    });
  }).join('');
}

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
  const sinGrupo = !GRUPOS.some((g) => g.id === m.grupo);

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
        ${cuadroHermanas(estado.matriculas, m)}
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
        ${m.estado !== 'anulada' ? `
        <section class="ad-acciones ad-mover">
          <h3>Cambiar de grupo</h3>
          ${sinGrupo ? `<p class="ad-pista">Su grupo («${esc(d.Grupo ?? m.grupo)}») ya no está en los horarios de ahora.</p>` : ''}
          <label class="ad-nota">Grupo de ${esc(nombreSede(m))} (matriculadas / cupo)
            <select data-mover>${sinGrupo ? '<option value="" selected>Escoja el grupo nuevo</option>' : ''}${opcionesMover(m)}</select>
          </label>
          <p class="ad-pista">El pago no cambia: si la mensualidad del grupo nuevo es distinta, arréglelo con la familia.</p>
          <button class="btn ghost btn-chico" type="button" data-a="mover">${icono('mover')} Mover a este grupo</button>
        </section>` : ''}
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
  return ponerMatricula(m);
}

/** La cambia de grupo con mover_de_grupo(): la base solo deja cambiar lo que depende del grupo. */
async function moverDeGrupo(id, { grupo, modalidad, datos }) {
  const [m] = await api('/rest/v1/rpc/mover_de_grupo', {
    metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ p_id: id, p_grupo: grupo, p_modalidad: modalidad, p_datos: datos }),
  });
  if (!m) throw new Error('no se encontró la matrícula.');
  return ponerMatricula(m);
}

/** Deja en la lista la versión que devolvió la base. */
function ponerMatricula(m) {
  const i = estado.matriculas.findIndex((x) => x.id === m?.id);
  if (i >= 0) estado.matriculas[i] = m;
  return m;
}

/** Lo que cambia en la matrícula al moverla de grupo (los datos quedan como si la familia lo hubiera escogido). */
function cambiosDeGrupo(m, g, dias) {
  const d = { ...m.datos };
  d.Grupo = g.nombre;
  d.Modalidad = MODALIDADES[g.modalidad] ?? g.modalidad;
  d['Días'] = nombresDias(dias);
  d['Cantidad de días'] = dias.length;
  d.Horario = horarioDias(g, dias);
  if (g.modalidad !== 'competitiva') {
    d['Modalidad grupal'] = 'No aplica';
    d['Nueva o ya entrena'] = 'No aplica';
  } else if (m.modalidad !== 'competitiva') {
    d['Modalidad grupal'] = 'Sin indicar';
    d['Nueva o ya entrena'] = g.ingreso === false ? 'Ya entrena (nivel de la entrenadora)' : 'Sin indicar (escogió el grupo en Horarios)';
  }
  return { grupo: g.id, modalidad: g.modalidad, datos: d };
}

// ── cargar ─────────────────────────────────────────────────────────────────────────────────
async function cargar() {
  estado.cargando = true;
  app.querySelector('[data-a=actualizar]')?.setAttribute('aria-busy', 'true');
  try {
    const cupos = cargarCupos();
    const todas = [];
    for (let desde = 0; ; desde += 1000) {
      const lote = await api(`/rest/v1/matriculas?select=*&order=creada_en.desc&offset=${desde}&limit=1000`);
      todas.push(...lote);
      if (lote.length < 1000) break;
    }
    await cupos;
    if (usuario()) estado.matriculas = todas; // si mientras tanto se cerró la sesión, no quedan en la página
    estado.ultimaCarga = Date.now();
  } catch (e) {
    if (usuario()) aviso(`No se pudieron cargar las matrículas: ${e.message}`, 'error');
  } finally {
    estado.cargando = false;
    app.querySelector('[data-a=actualizar]')?.removeAttribute('aria-busy');
    if (!editandoCupos()) pintarRuta();
  }
}

/** ¿Hay números sin guardar en Cupos? (para no pisarlos al traer lo nuevo) */
const editandoCupos = () => [...app.querySelectorAll('[data-form=cupos] input')].some((i) => i.value !== i.defaultValue);

/** Los máximos de cada grupo. Si no se pueden leer, el panel sigue con los que tenía y lo avisa en Cupos. */
async function cargarCupos() {
  try {
    ponerCupos(await api('/rest/v1/cupos?select=grupo,maximo'));
    estado.cupos = { listos: true, error: '' };
  } catch (e) {
    estado.cupos.error = e.message;
  }
}

// ── reiniciar ──────────────────────────────────────────────────────────────────────────────
/** Abre la ventana con la lista recién traída: se borra eso y nada más, aunque entre otra mientras tanto. */
async function abrirBorrar(b) {
  const { grupo } = b.dataset;
  const antes = estado.ultimaCarga;
  b.disabled = true;
  await cargar();
  if (estado.ultimaCarga === antes || estado.ruta.mod !== 'reiniciar') return; // sin la lista al día no se borra nada
  const lista = paraBorrar(estado.matriculas, grupo);
  if (!lista.length) return aviso('Ya no hay matrículas para borrar ahí.');
  estado.borrar = { grupo, lista };
  const dlg = app.querySelector('[data-borrar]');
  dlg.innerHTML = ventanaBorrar(estado.matriculas, grupo);
  dlg.showModal();
  dlg.querySelector('[name=palabra]').focus();
}

/** Borra las matrículas y después sus comprobantes. Devuelve cuántas borró y cuántos comprobantes no se pudieron borrar. */
async function borrarMatriculas({ grupo, lista }) {
  const r = await api('/rest/v1/rpc/borrar_matriculas', {
    metodo: 'POST', encabezados: comoJson, cuerpo: JSON.stringify({ p_ids: lista.map((m) => m.id), p_grupo: grupo || null }),
  });
  let faltan = r.comprobantes.length;
  try {
    for (let i = 0; i < r.comprobantes.length; i += 100) {
      const hechos = await api('/storage/v1/object/comprobantes', {
        metodo: 'DELETE', encabezados: comoJson, cuerpo: JSON.stringify({ prefixes: r.comprobantes.slice(i, i + 100) }),
      });
      faltan -= hechos?.length ?? 0;
    }
  } catch { /* las matrículas ya se borraron: se avisa cuántos comprobantes quedaron */ }
  return { borradas: r.borradas, faltan };
}

// ── promociones ────────────────────────────────────────────────────────────────────────────
async function cargarPromos() {
  const p = estado.promos;
  p.error = '';
  try {
    // la beca de hermanas y los códigos van aparte: si no se pueden leer, las promociones se ven igual
    [p.lista, p.beca, p.codigos] = await Promise.all([
      api('/rest/v1/promociones?select=*&order=desde.desc'),
      api('/rest/v1/beca_hermanas?select=porcentaje,desde_la').then((r) => r?.[0] ?? null, () => null),
      api('/rest/v1/codigos?select=*&order=creada_en.desc').catch(() => null),
    ]);
  } catch (e) {
    p.error = e.message;
    if (usuario() && p.lista) aviso(`No se pudieron actualizar las promociones: ${e.message}`, 'error');
  }
  if (estado.ruta.mod === 'promociones') pintarRuta();
}

/** Crea (sin id) o cambia una promoción. Si la base no la deja por un cruce, dice con cuál. */
async function guardarPromo(id, cambios) {
  try {
    const [p] = await api(`/rest/v1/promociones?${id ? `id=eq.${id}&` : ''}select=*`, {
      metodo: id ? 'PATCH' : 'POST', encabezados: { ...comoJson, Prefer: 'return=representation' }, cuerpo: JSON.stringify(cambios),
    });
    if (!p) throw new Error('No se encontró la promoción.');
    const { lista } = estado.promos;
    const i = lista.findIndex((x) => x.id === p.id);
    if (i >= 0) lista[i] = p;
    else lista.push(p);
    estado.promos.avisoEn = null;
    return p;
  } catch (e) {
    if (e.codigo !== '23P01') throw e;
    // otra administradora guardó una con esas fechas mientras tanto: se trae la lista para poder nombrarla
    await cargarPromos();
    const otras = cruces(estado.promos.lista, { ...estado.promos.lista.find((x) => x.id === id), ...cambios });
    throw new Error(`Las fechas se cruzan con ${otras.length ? conCuales(otras) : 'otra promoción'}. Cambie las fechas o apague la otra promoción.`);
  }
}

function abrirPromo(p) {
  const dlg = app.querySelector('[data-promo]');
  dlg.innerHTML = formularioPromo(p, estado.promos.lista);
  dlg.dataset.id = p?.id ?? '';
  // mientras el mensaje sea el sugerido, se va actualizando solo; si lo cambian, ya no se toca
  dlg.dataset.sugerido = p && p.mensaje !== mensajeSugerido(p) ? '' : '1';
  dlg.showModal();
  dlg.scrollTop = 0;
  dlg.querySelector('[name=nombre]').focus();
}

/** Lo que hay escrito en el formulario (con el id y si está apagada, cuando se edita). */
function datosPromo(form) {
  const { id } = form.closest('dialog').dataset;
  const guardada = estado.promos.lista.find((x) => x.id === id);
  return { ...Object.fromEntries(new FormData(form)), id, apagada: guardada?.apagada ?? false };
}

function alLlenarPromo(form, campo) {
  const dlg = form.closest('dialog');
  let p = datosPromo(form);
  if (campo === 'mensaje') {
    dlg.dataset.sugerido = !p.mensaje.trim() || p.mensaje === mensajeSugerido(p) ? '1' : '';
  } else if (dlg.dataset.sugerido) {
    form.elements.mensaje.value = mensajeSugerido(p);
    p = datosPromo(form);
  }
  errorDe(form, '');
  form.querySelector('[data-previa]').innerHTML = vistaPrevia(p, estado.promos.lista);
}

/** Apaga o enciende; si no se puede, el porqué queda escrito en la fila. */
async function ponerApagada(b, apagada) {
  const p = estado.promos.lista.find((x) => x.id === b.dataset.id);
  if (!p) return;
  const otras = apagada ? [] : cruces(estado.promos.lista, p);
  b.disabled = true;
  try {
    if (otras.length) throw new Error(`No se puede encender: las fechas se cruzan con ${conCuales(otras)}. Edite las fechas o apague la otra promoción.`);
    const nueva = await guardarPromo(p.id, { apagada });
    aviso(apagada ? `«${nueva.nombre}» quedó apagada.`
      : `«${nueva.nombre}» está encendida${{ activa: ' y activa hoy', programada: ': empieza sola en su fecha', terminada: ', pero sus fechas ya pasaron' }[estadoPromo(nueva)]}.`);
  } catch (e) {
    estado.promos.avisoEn = { id: p.id, texto: e.message };
  }
  if (estado.ruta.mod === 'promociones') pintarRuta();
}

// ── becas y ofertas con código ─────────────────────────────────────────────────────────────
const codigoDe = (b) => estado.promos.codigos?.find((x) => x.id === b.dataset.id);

/** Crea (sin id) o cambia un código. */
async function guardarCodigo(id, cambios) {
  try {
    const [c] = await api(`/rest/v1/codigos?${id ? `id=eq.${id}&` : ''}select=*`, {
      metodo: id ? 'PATCH' : 'POST', encabezados: { ...comoJson, Prefer: 'return=representation' }, cuerpo: JSON.stringify(cambios),
    });
    if (!c) throw new Error('No se encontró el código.');
    estado.promos.codigos = [c, ...estado.promos.codigos.filter((x) => x.id !== c.id)];
    estado.promos.avisoEn = null;
    return c;
  } catch (e) {
    if (e.codigo === '23505') throw new Error('Ese código ya existe. Escoja otro.');
    throw e;
  }
}

function abrirCodigo(c) {
  const dlg = app.querySelector('[data-promo]');
  dlg.innerHTML = formularioCodigo(c);
  dlg.dataset.id = c?.id ?? '';
  dlg.showModal();
  dlg.scrollTop = 0;
  dlg.querySelector('[name=nombre]').focus();
}

async function ponerCodigoApagado(b, apagada) {
  const { id } = b.dataset;
  b.disabled = true;
  try {
    const c = await guardarCodigo(id, { apagada });
    aviso(apagada ? `El código ${c.codigo} quedó apagado.` : `El código ${c.codigo} está encendido.`);
  } catch (e) {
    estado.promos.avisoEn = { id, texto: e.message };
  }
  if (estado.ruta.mod === 'promociones') pintarRuta();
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
  estado.ruta = leerRuta();
  aplicarParams();
  pintarPanel();
  if (estado.ruta.mod === 'promociones') cargarPromos();
  await cargar();
}

// ── Excel ──────────────────────────────────────────────────────────────────────────────────
/** Excel de la lista que se ve (Revisión, Filtrar o Anuladas), con todos los datos. */
function descargarExcel() {
  const mod = BASES[estado.ruta.mod] ? estado.ruta.mod : 'filtrar';
  const lista = filtrar(estado.matriculas, mod, estado.filtro);
  if (!lista.length) return aviso('No hay matrículas para descargar con estos filtros.', 'error');
  bajarLista(lista, `Matrícula Meraki - ${BASES[mod].titulo}`);
}

/** Un Excel con todos los datos de esas matrículas, una hoja por sede. */
function bajarLista(lista, nombre) {
  const columnas = [];
  for (const m of [...lista].reverse()) for (const k of Object.keys(m.datos ?? {})) if (!SOLO_FICHA.has(k) && !columnas.includes(k)) columnas.push(k);
  const fila = (m) => [fechaHora(m.creada_en), ESTADOS[m.estado].nombre, ...columnas.map((k) => m.datos?.[k] ?? ''), m.nota ?? ''];
  const encabezado = ['Fecha de matrícula', 'Estado', ...columnas, 'Nota de la academia'];
  const sedes = [...new Set(lista.map((m) => m.sede))];
  const hojas = sedes.map((s) => ({
    nombre: nombreSede(lista.find((m) => m.sede === s)),
    filas: [encabezado, ...lista.filter((m) => m.sede === s).reverse().map(fila)], // de la más vieja a la más nueva
  }));
  bajar(hojas, nombre, lista.length);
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
  if (form.dataset.form === 'rango') {
    if (!d.desde || !d.hasta) return errorDe(form, 'Escoja las dos fechas.');
    if (d.hasta < d.desde) return errorDe(form, 'La fecha de fin va después de la de inicio.');
    const sede = form.closest('dialog').dataset.sede;
    estado.inicio.cumples[sede] = 'rango';
    estado.inicio.rango[sede] = { desde: d.desde, hasta: d.hasta };
    estado.inicio.menuCumples = '';
    form.closest('dialog').close();
    return pintarRuta();
  }
  if (form.dataset.form === 'borrar' && d.palabra.trim().toUpperCase() !== PALABRA) return errorDe(form, `Escriba ${PALABRA} para confirmar.`);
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
    } else if (form.dataset.form === 'promo') {
      const p = datosPromo(form);
      const falta = errorPromo(p, estado.promos.lista);
      if (falta) throw new Error(falta);
      const guardada = await guardarPromo(p.id, {
        nombre: p.nombre.trim(), mensaje: p.mensaje.trim(), porcentaje: +p.porcentaje, aplica_a: p.aplica_a, desde: p.desde, hasta: p.hasta,
      });
      form.closest('dialog').close();
      aviso(p.id ? `Cambios guardados en «${guardada.nombre}».` : `«${guardada.nombre}» quedó creada.`);
      pintarRuta();
    } else if (form.dataset.form === 'codigo') {
      const { id } = form.closest('dialog').dataset;
      const falta = errorCodigo(d, estado.promos.codigos, id);
      if (falta) throw new Error(falta);
      const c = await guardarCodigo(id, datosParaGuardar(d));
      form.closest('dialog').close();
      aviso(id ? `Cambios guardados en ${c.codigo}.` : `El código ${c.codigo} quedó listo para usarse.`);
      pintarRuta();
    } else if (form.dataset.form === 'cupos') {
      const cambios = cuposCambiados(d);
      if (!cambios.length) throw new Error('No cambió ningún número.');
      const guardados = await api('/rest/v1/cupos?on_conflict=grupo&select=grupo,maximo', {
        metodo: 'POST', encabezados: { ...comoJson, Prefer: 'resolution=merge-duplicates,return=representation' }, cuerpo: JSON.stringify(cambios),
      });
      ponerCupos(guardados);
      aviso(`Listo: ${guardados.length === 1 ? 'se cambió el cupo de 1 grupo' : `se cambiaron los cupos de ${guardados.length} grupos`}. La página de matrícula ya lo usa.`);
      pintarRuta();
    } else if (form.dataset.form === 'borrar') {
      const { borradas, faltan } = await borrarMatriculas(estado.borrar);
      form.closest('dialog').close();
      aviso(`Listo: se borr${borradas === 1 ? 'ó 1 matrícula' : `aron ${borradas} matrículas`}.`);
      if (faltan > 0) aviso(`Las matrículas se borraron, pero quedó sin borrar ${faltan === 1 ? '1 comprobante' : `${faltan} comprobantes`}.`, 'error');
      await cargar();
    } else if (form.dataset.form === 'beca') {
      if (!/^\d{1,3}$/.test(d.porcentaje) || +d.porcentaje > 100) throw new Error('El porcentaje tiene que ser un número entero de 0 a 100.');
      const [b] = await api('/rest/v1/beca_hermanas?unica=is.true&select=porcentaje,desde_la', {
        metodo: 'PATCH', encabezados: { ...comoJson, Prefer: 'return=representation' }, cuerpo: JSON.stringify({ porcentaje: +d.porcentaje, desde_la: +d.desde_la }),
      });
      if (!b) throw new Error('No se pudo guardar la beca.');
      estado.promos.beca = b;
      aviso(b.porcentaje ? `Listo: la beca de hermanas es del ${b.porcentaje}%.` : 'Listo: ya no se da la beca de hermanas.');
      pintarRuta();
    }
  } catch (err) {
    if (form.isConnected) {
      errorDe(form, err.message);
      ocupado(form, false);
    }
  }
});

/** Después de confirmar o anular desde una lista, la fila se va con una animación. */
function salirDeLista(id) {
  const fila = app.querySelector(`.ad-fila[data-id="${CSS.escape(id)}"]`);
  if (!fila || sinMovimiento()) return pintarRuta();
  fila.classList.add('sale');
  setTimeout(pintarRuta, 380);
}

/** Quita de la página los datos de las familias (al salir o al cerrarse la sesión). */
function olvidarDatos() {
  estado.matriculas = [];
  estado.abierta = null;
  estado.borrar = null;
  estado.promos = { pestana: 'promos', lista: null, error: '', avisoEn: null };
  estado.animado = false;
  estado.filtro = { ...FILTRO_VACIO };
}

const acciones = {
  olvido: pintarOlvido,
  volverEntrar: () => pintarEntrar(),
  reintentar: arrancarPanel,
  async salir() {
    await salir();
    olvidarDatos();
    pintarEntrar();
  },
  actualizar: cargar,
  excel: descargarExcel,
  excelOficial: descargarOficial,
  bajarOficial,
  abrirMenu,
  cerrarMenu,
  volver(b, e) {
    e.preventDefault();
    if (estado.pasos > 0) history.back();
    else irA('#/inicio');
  },
  // ── inicio ──
  serie(b) {
    const k = b.dataset.serie;
    estado.inicio.serie = estado.inicio.serie === k ? '' : k;
    estado.inicio.animarLinea = !sinMovimiento();
    pintarRuta();
  },
  escala(b) {
    if (estado.inicio.escala === b.dataset.escala) return;
    estado.inicio.escala = b.dataset.escala;
    estado.inicio.animarLinea = !sinMovimiento();
    pintarRuta();
  },
  dia(b) {
    const k = b.dataset.dia;
    estado.inicio.dia = estado.inicio.dia === k ? '' : k;
    pintarRuta();
    if (!estado.inicio.dia) app.querySelector(`.gr-col[data-dia="${k}"]`)?.focus();
    else app.querySelector('.gr-pop-cerrar')?.focus({ preventScroll: true });
  },
  menuCumples(b) {
    const sede = b.dataset.sede;
    estado.inicio.menuCumples = estado.inicio.menuCumples === sede ? '' : sede;
    pintarRuta();
    app.querySelector('.in-menu button')?.focus({ preventScroll: true });
  },
  cumples(b) {
    const { sede, modo } = b.dataset;
    estado.inicio.menuCumples = '';
    if (modo === 'rango') {
      const dlg = app.querySelector('[data-rango]');
      const hoy = new Date().toLocaleDateString('en-CA', zona);
      dlg.dataset.sede = sede;
      dlg.querySelector('[data-rango-sede]').textContent = `Sede ${SEDES[sede]?.nombre ?? sede}`;
      dlg.querySelector('[name=desde]').value = estado.inicio.rango[sede]?.desde ?? hoy;
      dlg.querySelector('[name=hasta]').value = estado.inicio.rango[sede]?.hasta ?? hoy;
      dlg.querySelector('.ad-error').textContent = '';
      pintarRuta();
      return dlg.showModal();
    }
    estado.inicio.cumples[sede] = modo;
    pintarRuta();
  },
  cupoGrupo(b) {
    const dlg = app.querySelector('[data-ventana-grupo]');
    dlg.innerHTML = ventanaGrupo(estado.matriculas, b.dataset.grupo);
    dlg.showModal();
  },
  cerrarRango: () => app.querySelector('[data-rango]')?.close(),
  // ── reiniciar ──
  abrirBorrar,
  cerrarBorrar: () => app.querySelector('[data-borrar]')?.close(),
  respaldo() {
    const { grupo, lista } = estado.borrar;
    bajarLista(lista, `Matrícula Meraki - Respaldo${grupo ? ` ${tituloGrupo(lista, grupo).replace(/[\\/:*?"<>|·]+/g, '-')}` : ''}`);
  },
  // ── Grupos ✓ ──
  grupoSolo(b) {
    estado.grupoSolo = estado.grupoSolo === b.dataset.grupo ? '' : b.dataset.grupo;
    pintarRuta();
  },
  plegar() {
    const plegado = app.querySelector('.pn')?.classList.contains('plegado');
    localStorage.setItem('meraki-menu', plegado ? 'abierto' : 'plegado');
    aplicarPlegado();
  },
  // ── filtros ──
  filtro(b) {
    const { campo, valor: v } = b.dataset;
    estado.filtro[campo] = estado.filtro[campo] === v && v ? '' : v;
    estado.cambio = true;
    if (campo === 'sede' || campo === 'modalidad') {
      const g = GRUPOS.find((x) => x.id === estado.filtro.grupo);
      if (g && ((estado.filtro.sede && g.sede !== estado.filtro.sede) || (estado.filtro.modalidad && g.modalidad !== estado.filtro.modalidad))) estado.filtro.grupo = '';
    }
    pintarRuta();
  },
  limpiar() {
    estado.filtro = { ...FILTRO_VACIO };
    estado.cambio = true;
    pintarRuta();
  },
  abrir(b) {
    app.querySelector('[data-ventana-grupo][open]')?.close(); // desde la ventana de un grupo
    const m = estado.matriculas.find((x) => x.id === b.dataset.id);
    if (m) pintarDetalle(m);
  },
  async cambiarEstado(b) {
    b.disabled = true;
    try {
      const antes = estado.matriculas.find((x) => x.id === estado.abierta)?.estado;
      const m = await actualizarMatricula(estado.abierta, { estado: b.dataset.estado });
      aviso(`${m.atleta}: ${ESTADOS[m.estado].nombre.toLowerCase()}.`);
      const base = BASES[estado.ruta.mod];
      if (base && antes === base.estado && m.estado !== base.estado) {
        app.querySelector('[data-detalle]').close();
        salirDeLista(m.id);
      } else {
        pintarRuta();
        pintarDetalle(m);
      }
    } catch (e) {
      b.disabled = false;
      aviso(`No se pudo guardar: ${e.message}`, 'error');
    }
  },
  /** Sí o no son hermanas: queda anotado en todas las que se matricularon juntas. */
  async revisarHermanas(b) {
    const m = estado.matriculas.find((x) => x.id === estado.abierta);
    b.disabled = true;
    try {
      const cambiadas = await api(`/rest/v1/matriculas?familia=eq.${m.familia}&select=*`, {
        metodo: 'PATCH', encabezados: { ...comoJson, Prefer: 'return=representation' }, cuerpo: JSON.stringify({ beca_estado: b.dataset.estado }),
      });
      estado.matriculas = estado.matriculas.map((x) => cambiadas.find((c) => c.id === x.id) ?? x);
      aviso(b.dataset.estado === 'aprobada' ? 'Beca de hermanas aprobada.' : 'Anotado: no son hermanas.');
      pintarRuta();
      pintarDetalle(estado.matriculas.find((x) => x.id === m.id));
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
  async mover(b) {
    const m = estado.matriculas.find((x) => x.id === estado.abierta);
    const [id, dias] = (app.querySelector('[data-mover]')?.value ?? '').split('|');
    const g = GRUPOS.find((x) => x.id === id);
    if (!m || !g) return aviso('Escoja el grupo nuevo.', 'error');
    const cambios = cambiosDeGrupo(m, g, dias.split(','));
    if (cambios.grupo === m.grupo && cambios.datos['Días'] === m.datos?.['Días']) return aviso('Ya está en ese grupo.', 'error');
    if (!b.dataset.seguro) {
      b.dataset.seguro = '1';
      b.textContent = `¿Mover a ${g.nombre}? Tocar otra vez`;
      setTimeout(() => { if (b.isConnected) { delete b.dataset.seguro; b.innerHTML = `${icono('mover')} Mover a este grupo`; } }, 4000);
      return;
    }
    b.disabled = true;
    try {
      const nueva = await moverDeGrupo(m.id, cambios);
      aviso(`${nueva.atleta} ahora está en ${g.nombre} (${nombresDias(dias.split(','))}).`);
      pintarRuta();
      pintarDetalle(nueva);
    } catch (e) {
      b.disabled = false;
      aviso(`No se pudo mover: ${e.message}`, 'error');
    }
  },
  // ── promociones ──
  cargarPromos,
  crearPromo: () => abrirPromo(null),
  editarPromo(b) {
    const p = estado.promos.lista.find((x) => x.id === b.dataset.id);
    if (p) abrirPromo(p);
  },
  cerrarPromo: () => app.querySelector('[data-promo]')?.close(),
  sugerirMensaje(b) {
    const form = b.closest('form');
    const texto = mensajeSugerido(datosPromo(form));
    if (!texto) return errorDe(form, 'Escriba primero el nombre de la promoción.');
    form.elements.mensaje.value = texto;
    alLlenarPromo(form, 'mensaje');
  },
  apagarPromo(b) {
    // igual que Anular: el botón pide que lo toquen otra vez para confirmar
    if (b.dataset.seguro) return ponerApagada(b, true);
    b.dataset.seguro = '1';
    b.textContent = '¿Seguro? Tocar otra vez para apagar';
    setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.seguro; b.innerHTML = `${icono('encender')} Apagar`; } }, 4000);
  },
  encenderPromo: (b) => ponerApagada(b, false),
  pestanaPromo(b) {
    estado.promos.pestana = b.dataset.pestana;
    estado.promos.avisoEn = null;
    pintarRuta();
    app.querySelector(`[data-pestana="${estado.promos.pestana}"]`)?.focus({ preventScroll: true });
  },
  crearCodigo: () => abrirCodigo(null),
  editarCodigo(b) {
    const c = codigoDe(b);
    if (c) abrirCodigo(c);
  },
  codigoAlAzar(b) {
    b.closest('form').elements.codigo.value = codigoAlAzar();
  },
  copiarCodigo(b) {
    navigator.clipboard.writeText(mensajeCodigo(codigoDe(b))).then(
      () => aviso('Mensaje copiado: péguelo en el WhatsApp de la familia.'),
      () => aviso('No se pudo copiar el mensaje.', 'error'),
    );
  },
  apagarCodigo(b) {
    if (b.dataset.seguro) return ponerCodigoApagado(b, true);
    b.dataset.seguro = '1';
    b.textContent = '¿Seguro? Tocar otra vez para apagar';
    setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.seguro; b.innerHTML = `${icono('encender')} Apagar`; } }, 4000);
  },
  encenderCodigo: (b) => ponerCodigoApagado(b, false),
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
  // tocar fuera de la ventanita del día o del menú de cumpleaños los cierra
  const ui = estado.inicio;
  if ((ui.dia && !e.target.closest('.gr-pop, .gr-col')) || (ui.menuCumples && !e.target.closest('.in-desplegable'))) {
    const accion = b?.dataset.a;
    if (accion !== 'dia' && accion !== 'menuCumples' && accion !== 'cumples') {
      ui.dia = '';
      ui.menuCumples = '';
      if (!b) return pintarRuta();
    }
  }
  if (b && acciones[b.dataset.a]) acciones[b.dataset.a](b, e);
  // tocar fuera del detalle lo cierra
  if (e.target.matches('dialog[data-detalle], dialog[data-ventana-grupo], dialog[data-rango]')) e.target.close();
});
// las filas de "Grupos ✓" son filas de tabla: también se abren con Enter
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('tr[data-a=abrir]')) acciones.abrir(e.target);
  if (e.key === 'Escape' && app.querySelector('.pn.menu-abierto')) cerrarMenu();
  if (e.key === 'Escape' && (estado.inicio.dia || estado.inicio.menuCumples)) {
    estado.inicio.dia = '';
    estado.inicio.menuCumples = '';
    pintarRuta();
  }
});
app.addEventListener('close', (e) => {
  if (e.target.matches('[data-detalle]')) estado.abierta = null;
  if (e.target.matches('[data-borrar]')) estado.borrar = null;
}, true);

let tBuscar = 0;
app.addEventListener('input', (e) => {
  const promo = e.target.closest('[data-form=promo]');
  if (promo) return alLlenarPromo(promo, e.target.name);
  const k = e.target.dataset.filtro;
  if (!k) return;
  estado.filtro[k] = e.target.value;
  if (k === 'q') {
    clearTimeout(tBuscar);
    tBuscar = setTimeout(() => pintarRuta({ conservarFoco: true }), 180);
  } else {
    estado.cambio = true;
    pintarRuta();
  }
});

// ── globito de los gráficos (data-tip) ─────────────────────────────────────────────────────
const tip = document.createElement('div');
tip.className = 'gr-tip';
tip.setAttribute('role', 'tooltip');
tip.hidden = true;
document.body.append(tip);
const ponerTip = (el, x, y) => {
  tip.textContent = el.dataset.tip;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.min(innerWidth - r.width - 8, Math.max(8, x - r.width / 2))}px`;
  tip.style.top = `${Math.max(8, y - r.height - 14)}px`;
};
app.addEventListener('pointermove', (e) => {
  const el = e.target.closest?.('[data-tip]');
  if (el) ponerTip(el, e.clientX, e.clientY);
  else tip.hidden = true;
});
app.addEventListener('pointerleave', () => { tip.hidden = true; });
app.addEventListener('focusin', (e) => {
  const el = e.target.closest?.('[data-tip]');
  if (!el) return;
  const r = el.getBoundingClientRect();
  ponerTip(el, r.left + r.width / 2, r.top);
});
app.addEventListener('focusout', () => { tip.hidden = true; });

// 30 minutos sin uso: se cierra sola (va antes que lo de abajo, para no pedir datos con la sesión vencida)
const MENSAJE_INACTIVA = `Por seguridad, la sesión se cierra después de ${MINUTOS} minutos sin uso. Entre otra vez.`;
vigilarInactividad((porTiempo) => {
  olvidarDatos();
  tip.hidden = true;
  pintarEntrar(porTiempo ? MENSAJE_INACTIVA : '');
});

// al volver a la pestaña, trae lo nuevo (si pasó más de un minuto)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && app.querySelector('#contenido') && Date.now() - estado.ultimaCarga > 60000) {
    cargar();
    if (estado.ruta.mod === 'promociones') cargarPromos();
  }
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
  if (vencida()) {
    salir('local');
    return pintarEntrar(MENSAJE_INACTIVA);
  }
  try {
    await token();
  } catch {
    if (!usuario()) return pintarEntrar('Su sesión venció. Entre otra vez.');
  }
  return arrancarPanel();
}

iniciar();

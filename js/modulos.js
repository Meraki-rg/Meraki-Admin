import { GRUPOS } from './datos/grupos.js';
import { crc, esc } from './formato.js';
import { COLOR_ESTADO, cifra, cupos, dona, lineas, porDia, sedesModalidad } from './graficos.js';
import { chipHermanas } from './hermanas.js';
import { icono } from './iconos.js';
import { avisosHtml, edad, edadesGrupo, horarioGrupo, ocupacion, ordenSedes, secciones, vistaGrupos } from './propuesta.js';

/*
 * El HTML de cada módulo del panel: Inicio (gráficos), Revisión, Filtrar, Anuladas y Grupos ✓.
 * Funciones puras: reciben las matrículas y el estado de la pantalla y devuelven HTML;
 * main.js las pinta y maneja los toques.
 */

export const ESTADOS = {
  pendiente: { nombre: 'Por revisar', clase: 'pendiente', corto: 'Rev' },
  confirmada: { nombre: 'Pago confirmado', clase: 'confirmada', corto: '✓' },
  anulada: { nombre: 'Anulada', clase: 'anulada', corto: 'Anul' },
};
const NOMBRE_ESTADO = { pendiente: 'Por revisar', confirmada: 'Pago confirmado', anulada: 'Anuladas' };

export const SEDES = {
  naranjo: { nombre: 'Naranjo', corto: 'NAR', logo: 'logo-sede-morado.webp', clase: 'morado' },
  'san-ramon': { nombre: 'San Ramón', corto: 'SR', logo: 'logo-sede-verde.webp', clase: 'verde' },
};
export const MODALIDADES = { recreativa: 'Recreativa', competitiva: 'Competitiva' };
const MOD_ICONO = { recreativa: '🤸', competitiva: '🏆' };
const MOD_CORTO = { recreativa: 'Rec', competitiva: 'Comp' };

const zona = { timeZone: 'America/Costa_Rica' };
const diaCR = (d) => new Date(d).toLocaleDateString('en-CA', zona); // AAAA-MM-DD en Costa Rica
const mediodia = (clave) => new Date(`${clave}T12:00:00-06:00`); // Costa Rica no cambia de hora
const plural = (n, s, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;
const logoDe = (s) => SEDES[s]?.logo ?? 'logo-sede-morado.webp';
export const nombreSede = (m) => m.datos?.Sede || SEDES[m.sede]?.nombre || m.sede;
export const nombreGrupo = (m) => m.datos?.Grupo || GRUPOS.find((g) => g.id === m.grupo)?.nombre || m.grupo;
export const nombreModalidad = (m) => m.datos?.Modalidad || MODALIDADES[m.modalidad] || m.modalidad;
export const fecha = (iso) => new Date(iso).toLocaleDateString('es-CR', { ...zona, day: 'numeric', month: 'short', year: 'numeric' });
const sinTildes = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const sedesEnOrden = (matriculas) => ordenSedes([...GRUPOS.map((g) => g.sede), ...matriculas.map((m) => m.sede)]);

// ── filtro compartido de Revisión, Filtrar y Anuladas ────────────────────────────────────────────
export const PESTANAS = { sede: 'Por sede', modalidad: 'Por modalidad', grupo: 'Por grupo', estado: 'Por estado' };
export const BASES = {
  revision: { estado: 'pendiente', pestanas: ['sede', 'modalidad', 'grupo'], titulo: 'Revisión', sub: 'Matrículas por revisar: abra cada una, vea el comprobante y confirme el pago o anule.' },
  filtrar: { estado: null, pestanas: ['sede', 'modalidad', 'grupo', 'estado'], titulo: 'Filtrar', sub: 'Todas las matrículas. Filtre por sede, modalidad, grupo o estado; desde cada una puede cambiarla de grupo.' },
  anuladas: { estado: 'anulada', pestanas: ['sede', 'modalidad', 'grupo'], titulo: 'Anuladas', sub: 'Las matrículas anuladas. Si alguna fue un error, ábrala y vuélvala a «por revisar».' },
};

const FOTOS = { si: 'Autoriza fotos', no: 'No autoriza fotos' };
const autorizaFotos = (m) => /^s[ií]/i.test(m.datos?.['Autoriza fotos'] ?? '');
const grupoCorto = (g) => (g.cod === 'BG' ? `BG${g.nombre.slice(-1)}` : g.cod);

/** El código chiquito de un filtro para el menú (SR, Comp, N1, ✓…); '' si no está puesto. */
export function codigoFiltro(campo, f) {
  const v = f[campo];
  if (!v) return '';
  if (campo === 'sede') return SEDES[v]?.corto ?? v;
  if (campo === 'modalidad') return MOD_CORTO[v] ?? v;
  if (campo === 'grupo') { const g = GRUPOS.find((x) => x.id === v); return g ? grupoCorto(g) : '•'; }
  if (campo === 'estado') return ESTADOS[v]?.corto ?? v;
  return '';
}

/** Las matrículas del módulo que pasan el filtro (sin contar el filtro `sin`, para los conteos de cada opción). */
export function filtrar(matriculas, modulo, f, sin = '') {
  const fijo = BASES[modulo].estado;
  const q = sinTildes(f.q.trim());
  const qd = f.q.replace(/[\s-]/g, '');
  return matriculas.filter((m) => (fijo ? m.estado === fijo : sin === 'estado' || !f.estado || m.estado === f.estado)
    && (sin === 'sede' || !f.sede || m.sede === f.sede)
    && (sin === 'modalidad' || !f.modalidad || m.modalidad === f.modalidad)
    && (sin === 'grupo' || !f.grupo || m.grupo === f.grupo)
    && (!f.fotos || (f.fotos === 'si') === autorizaFotos(m))
    && (!q || sinTildes(`${m.atleta} ${m.correo} ${m.codigo_pago} ${Object.values(m.datos ?? {}).join(' ')}`).includes(q)
      || (/^\d{3,}$/.test(qd) && String(m.datos?.['Cédula'] ?? '').replace(/\D/g, '').includes(qd))));
}

const contar = (lista, campo) => lista.reduce((o, m) => ((o[m[campo]] = (o[m[campo]] ?? 0) + 1), o), {});

/** Las etiquetas de los filtros puestos (arriba de las pestañas), con logo, emoji o color. */
function etiquetas(matriculas, modulo, f, cambio) {
  const g = GRUPOS.find((x) => x.id === f.grupo);
  const lista = [
    f.sede && ['sede', `<img src="assets/img/${logoDe(f.sede)}" alt="" width="18" height="26">`, SEDES[f.sede]?.nombre ?? f.sede],
    f.modalidad && ['modalidad', `<span aria-hidden="true">${MOD_ICONO[f.modalidad] ?? '•'}</span>`, MODALIDADES[f.modalidad] ?? f.modalidad],
    f.grupo && ['grupo', '<span aria-hidden="true">🎀</span>', g ? `${g.nombre}${f.sede ? '' : ` · ${SEDES[g.sede]?.corto ?? ''}`}` : nombreGrupo({ grupo: f.grupo, datos: matriculas.find((m) => m.grupo === f.grupo)?.datos })],
    !BASES[modulo].estado && f.estado && ['estado', `<i class="fl-punto" style="background:${COLOR_ESTADO[f.estado]}"></i>`, NOMBRE_ESTADO[f.estado]],
    f.fotos && ['fotos', `<span aria-hidden="true">${f.fotos === 'si' ? '📸' : '🚫'}</span>`, FOTOS[f.fotos]],
    f.q.trim() && ['q', '<span aria-hidden="true">🔎</span>', `«${f.q.trim()}»`],
  ].filter(Boolean);
  if (!lista.length) return `<div class="fl-etiquetas vacio ${cambio ? 'cambio' : ''}"><span aria-hidden="true">✨</span> Sin filtros: está viendo ${modulo === 'filtrar' ? 'todas las matrículas' : 'toda la lista'}.</div>`;
  return `
    <div class="fl-etiquetas ${cambio ? 'cambio' : ''}" aria-live="polite">
      <span class="fl-etiquetas-titulo">Filtros puestos</span>
      ${lista.map(([k, ic, t], i) => `
        <button type="button" class="fl-etiqueta ${k}" style="--i:${i}" data-a="filtro" data-campo="${k}" data-valor="" aria-label="Quitar el filtro ${esc(t)}">
          ${ic}<span>${esc(t)}</span>${icono('cerrar')}
        </button>`).join('')}
      ${lista.length > 1 ? '<button type="button" class="ad-enlace" data-a="limpiar">Quitar todos</button>' : ''}
    </div>`;
}

/** Pestañas Por sede / Por modalidad / Por grupo (/ Por estado) con sus botones grandes, más búsqueda y fotos. */
function panelFiltro(matriculas, modulo, f, tab, cambio) {
  const conteos = (campo) => contar(filtrar(matriculas, modulo, f, campo), campo);
  const totalDe = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const pestanas = BASES[modulo].pestanas;
  if (!pestanas.includes(tab)) tab = pestanas[0];
  const sedes = sedesEnOrden(matriculas);

  const marca = (activa) => (activa ? `<i class="fl-check">${icono('check')}</i>` : '');
  let opciones = '';
  if (tab === 'sede') {
    const c = conteos('sede');
    const tarjeta = (id, n) => {
      const activa = f.sede === id;
      return `
      <button type="button" class="fl-sede ${id ? SEDES[id]?.clase ?? '' : 'todas'} ${activa ? 'activa' : ''}" data-a="filtro" data-campo="sede" data-valor="${esc(id)}" aria-pressed="${activa}">
        ${id ? `<img src="assets/img/${logoDe(id)}" alt="" width="44" height="64" decoding="async">` : '<img class="fl-meraki" src="assets/img/logo.webp" alt="" width="120" height="42" decoding="async">'}
        <span><b>${id ? esc(SEDES[id]?.nombre ?? id) : 'Todas'}</b><small>${plural(n, 'matrícula')}</small></span>${marca(activa)}
      </button>`;
    };
    opciones = `<div class="fl-sedes">${tarjeta('', totalDe(c))}${sedes.map((s) => tarjeta(s, c[s] ?? 0)).join('')}</div>`;
  } else if (tab === 'modalidad') {
    const c = conteos('modalidad');
    const tarjeta = (id, n) => {
      const activa = f.modalidad === id;
      return `
      <button type="button" class="fl-mod ${id || 'todas'} ${activa ? 'activa' : ''}" data-a="filtro" data-campo="modalidad" data-valor="${esc(id)}" aria-pressed="${activa}">
        <span class="fl-mod-icono" aria-hidden="true">${MOD_ICONO[id] ?? '✨'}</span>
        <span><b>${id ? MODALIDADES[id] : 'Todas'}</b><small>${plural(n, 'matrícula')}</small></span>${marca(activa)}
      </button>`;
    };
    opciones = `<div class="fl-mods">${tarjeta('', totalDe(c))}${Object.keys(MODALIDADES).map((k) => tarjeta(k, c[k] ?? 0)).join('')}</div>`;
  } else if (tab === 'estado') {
    const c = conteos('estado');
    const tarjeta = (id, n) => {
      const activa = f.estado === id;
      return `
      <button type="button" class="fl-mod fl-estado ${id || 'todas'} ${activa ? 'activa' : ''}" data-a="filtro" data-campo="estado" data-valor="${esc(id)}" aria-pressed="${activa}">
        <span class="fl-mod-icono" aria-hidden="true">${id ? `<i class="fl-punto grande" style="background:${COLOR_ESTADO[id]}"></i>` : '✨'}</span>
        <span><b>${id ? NOMBRE_ESTADO[id] : 'Todas'}</b><small>${plural(n, 'matrícula')}</small></span>${marca(activa)}
      </button>`;
    };
    opciones = `<div class="fl-mods fl-estados">${tarjeta('', totalDe(c))}${Object.keys(ESTADOS).map((k) => tarjeta(k, c[k] ?? 0)).join('')}</div>`;
  } else {
    const paraGrupos = filtrar(matriculas, modulo, f, 'grupo');
    const c = contar(paraGrupos, 'grupo');
    const bloques = sedes.filter((s) => !f.sede || s === f.sede).map((s) => {
      const gs = GRUPOS.filter((g) => g.sede === s && (!f.modalidad || g.modalidad === f.modalidad));
      const extra = [...new Set(paraGrupos.filter((m) => m.sede === s && !gs.some((g) => g.id === m.grupo)).map((m) => m.grupo))];
      if (!gs.length && !extra.length) return '';
      const chip = (id, nombre, detalle) => `
        <button type="button" class="fl-grupo ${f.grupo === id ? 'activa' : ''} ${(c[id] ?? 0) ? '' : 'cero'}" data-a="filtro" data-campo="grupo" data-valor="${esc(id)}" aria-pressed="${f.grupo === id}">
          <b>${esc(nombre)}</b><small>${esc(detalle)}</small><em>${c[id] ?? 0}</em>
        </button>`;
      return `
        <div class="fl-grupos-sede ${SEDES[s]?.clase ?? ''}">
          <h4><img src="assets/img/${logoDe(s)}" alt="" width="20" height="29">${esc(SEDES[s]?.nombre ?? s)}</h4>
          <div class="fl-grupos">${gs.map((g) => chip(g.id, g.nombre, horarioGrupo(g))).join('')}${extra.map((id) => chip(id, nombreGrupo(paraGrupos.find((m) => m.grupo === id)), 'grupo anterior')).join('')}</div>
        </div>`;
    }).join('');
    opciones = `<div class="fl-grupos-caja">
      <button type="button" class="fl-grupo todos ${!f.grupo ? 'activa' : ''}" data-a="filtro" data-campo="grupo" data-valor="" aria-pressed="${!f.grupo}"><b>Todos los grupos</b><em>${paraGrupos.length}</em></button>
      ${bloques || '<p class="ad-pista">No hay grupos con estos filtros.</p>'}</div>`;
  }

  return `
    <section class="fl-panel tarjeta">
      ${etiquetas(matriculas, modulo, f, cambio)}
      <div class="fl-pestanas" role="tablist" aria-label="Cómo filtrar">
        ${pestanas.map((k) => {
          const cod = codigoFiltro(k, f);
          return `<a role="tab" class="fl-pestana ${tab === k ? 'activa' : ''}" aria-selected="${tab === k}" href="#/${modulo}/${k}">${PESTANAS[k]}${cod ? ` <em class="fl-codigo">${esc(cod)}</em>` : ''}</a>`;
        }).join('')}
      </div>
      <div class="fl-opciones" role="tabpanel">${opciones}</div>
      <div class="fl-abajo">
        <label class="ad-buscar">${icono('buscar')}<input type="search" placeholder="Buscar atleta, correo, cédula o código" value="${esc(f.q)}" data-filtro="q" aria-label="Buscar"></label>
        <select data-filtro="fotos" aria-label="Fotos">
          <option value="">📷 Fotos: todas</option>
          ${Object.entries(FOTOS).map(([k, t]) => `<option value="${k}" ${f.fotos === k ? 'selected' : ''}>${t}</option>`).join('')}
        </select>
      </div>
    </section>`;
}

/** La lista de matrículas (filas que se abren con el detalle). */
export function filas(lista) {
  return lista.map((m, i) => {
    const d = m.datos ?? {};
    const quien = d['Mamá'] || d['Papá'] || d['Encargado(a)'] || d['Llena la matrícula'] || '';
    return `
      <button class="ad-fila ${m.estado}" type="button" data-a="abrir" data-id="${esc(m.id)}" style="--i:${Math.min(i, 12)}">
        <span class="ad-atleta"><b>${esc(m.atleta)}</b><small>${fecha(m.creada_en)} · ${esc(m.codigo_pago)}</small>${chipHermanas(m)}${avisosHtml(m)}</span>
        <span class="ad-grupo"><b>${esc(nombreGrupo(m))}</b><small>${esc(nombreSede(m))} · ${esc(nombreModalidad(m))}</small></span>
        <span class="ad-contacto"><b>${esc(quien)}</b><small>${esc(m.correo)}</small></span>
        <span class="ad-total">${m.total != null ? crc(m.total) : ''}</span>
        <span class="ad-estado ${m.estado}">${ESTADOS[m.estado].nombre}</span>
      </button>`;
  }).join('');
}

/** Revisión, Filtrar o Anuladas: encabezado, panel de filtro y lista. */
export function moduloLista(matriculas, modulo, f, tab, { cargando, cambio }) {
  const b = BASES[modulo];
  const base = b.estado ? matriculas.filter((m) => m.estado === b.estado) : matriculas;
  const lista = filtrar(matriculas, modulo, f);
  let cuerpo;
  if (cargando && !matriculas.length) cuerpo = '<p class="ad-vacio">Cargando matrículas…</p>';
  else if (!lista.length) {
    cuerpo = `<div class="ad-vacio">${base.length ? 'Ninguna matrícula coincide con los filtros.'
      : modulo === 'revision' ? '<span class="ad-fiesta" aria-hidden="true">🎉</span><b>¡Todo al día!</b><br>No hay matrículas por revisar.' : 'Todavía no hay matrículas aquí.'}</div>`;
  } else {
    cuerpo = `
      <div class="ad-cabeza" aria-hidden="true"><span>Atleta</span><span>Grupo</span><span>Contacto</span><span>Total</span><span>Estado</span></div>
      ${filas(lista)}
      <p class="ad-pie">${lista.length} de ${plural(base.length, 'matrícula')}</p>`;
  }
  return `
    <header class="md-cabeza">
      <div><h1>${b.titulo}${modulo === 'revision' && base.length ? ` <span class="md-burbuja">${base.length}</span>` : ''}</h1><p>${b.sub}</p></div>
      <div class="ad-botones">
        <button class="btn ghost btn-chico" type="button" data-a="excel" title="Lo que se ve en la lista, con todos los datos">${icono('descargar')} Excel de esta lista</button>
      </div>
    </header>
    ${panelFiltro(matriculas, modulo, f, tab, cambio)}
    <section class="ad-lista ${cambio ? 'cambio' : ''}" data-lista aria-live="polite">${cuerpo}</section>`;
}

// ── Grupos ✓ ───────────────────────────────────────────────────────────────────────────────────
export function moduloGrupos(matriculas, sede, solo) {
  const confirmadas = matriculas.filter((m) => m.estado === 'confirmada');
  const sedes = sedesEnOrden(matriculas);
  const elegida = sede && sedes.includes(sede) ? sede : sedes[0];
  const botones = sedes.map((s) => `
    <a class="fl-sede ${SEDES[s]?.clase ?? ''} ${s === elegida ? 'activa' : ''}" href="#/grupos?sede=${esc(s)}" aria-current="${s === elegida}">
      <img src="assets/img/${logoDe(s)}" alt="" width="44" height="64" decoding="async">
      <span><b>${esc(SEDES[s]?.nombre ?? s)}</b><small>${plural(confirmadas.filter((m) => m.sede === s).length, 'confirmada')}</small></span>
      ${s === elegida ? `<i class="fl-check">${icono('check')}</i>` : ''}
    </a>`).join('');
  return `
    <header class="md-cabeza">
      <div><h1>Grupos <span class="md-check" aria-hidden="true">✓</span></h1>
      <p>Las listas oficiales: solo las matrículas con el pago confirmado, por grupo y de la más pequeña a la mayor. Los cupos cuentan también las que están por revisar.</p></div>
      <div class="ad-botones">
        <button class="btn btn-chico" type="button" data-a="excelOficial">${icono('descargar')} Excel oficial</button>
      </div>
    </header>
    <div class="fl-sedes fl-sedes-grupos">${botones}</div>
    <section class="ad-lista">${vistaGrupos({ lista: confirmadas, todas: matriculas, sedes: [elegida], nombreSede: (id) => SEDES[id]?.nombre ?? id, estados: ESTADOS, solo })}</section>`;
}

// ── Inicio ─────────────────────────────────────────────────────────────────────────────────────
const saludo = () => {
  const h = +new Date().toLocaleString('en-US', { ...zona, hour: 'numeric', hour12: false });
  return h < 12 ? 'Buenos días' : h < 18 ? 'Buenas tardes' : 'Buenas noches';
};
const corto = (d, o) => d.toLocaleDateString('es-CR', { ...zona, ...o }).replace('.', '');

/** Puntos de las líneas: por día (30), por semana (12, de lunes a domingo) o por mes (6). */
function serieTiempo(matriculas, escala) {
  const hoy = diaCR(Date.now());
  const base = mediodia(hoy);
  const lunes = (d) => new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 864e5);
  const claveDe = escala === 'meses' ? (k) => k.slice(0, 7) : escala === 'semanas' ? (k) => diaCR(lunes(mediodia(k))) : (k) => k;
  const cuenta = {};
  for (const m of matriculas) {
    const k = claveDe(diaCR(m.creada_en));
    (cuenta[k] ??= { pendiente: 0, confirmada: 0, anulada: 0 })[m.estado]++;
  }
  let puntos;
  if (escala === 'meses') {
    const [y, mm] = hoy.split('-').map(Number);
    puntos = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(y, mm - 1 - (5 - i), 15, 18));
      return { clave: d.toISOString().slice(0, 7), etiqueta: corto(d, { month: 'short' }), largo: corto(d, { month: 'long', year: 'numeric' }) };
    });
  } else if (escala === 'semanas') {
    const l = lunes(base);
    puntos = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(l.getTime() - (11 - i) * 7 * 864e5);
      return { clave: diaCR(d), etiqueta: corto(d, { day: 'numeric', month: 'short' }), largo: `Semana del ${corto(d, { day: 'numeric', month: 'long' })}` };
    });
  } else {
    puntos = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(base.getTime() - (29 - i) * 864e5);
      return { clave: diaCR(d), etiqueta: corto(d, { day: 'numeric', month: 'short' }), largo: corto(d, { weekday: 'long', day: 'numeric', month: 'long' }) };
    });
  }
  return puntos.map((p) => ({ ...p, pendiente: 0, confirmada: 0, anulada: 0, ...cuenta[p.clave] }));
}

/** Matrículas de los últimos `n` días, por día (para las columnas). */
function serieDias(matriculas, n = 21) {
  const cuenta = contar(matriculas.map((m) => ({ k: diaCR(m.creada_en) })), 'k');
  const hoy = diaCR(Date.now());
  const base = mediodia(hoy);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(base.getTime() - (n - 1 - i) * 864e5);
    const clave = diaCR(d);
    return { clave, n: cuenta[clave] ?? 0, hoy: clave === hoy, corto: corto(d, { day: 'numeric', month: 'short' }), largo: corto(d, { weekday: 'long', day: 'numeric', month: 'long' }) };
  });
}

/** La ventanita con las que se matricularon un día (solo informativa). */
function ventanaDia(matriculas, clave, serie) {
  const i = serie.findIndex((d) => d.clave === clave);
  if (i < 0) return '';
  const del = matriculas.filter((m) => diaCR(m.creada_en) === clave).sort((a, b) => a.creada_en.localeCompare(b.creada_en));
  const hora = (iso) => new Date(iso).toLocaleTimeString('es-CR', { ...zona, hour: 'numeric', minute: '2-digit' });
  const x = ((i + .5) / serie.length) * 100;
  return `
    <div class="gr-pop ${x > 60 ? 'izq' : x < 40 ? 'der' : ''}" style="--x:${x}%" role="dialog" aria-label="Matrículas del ${esc(serie[i].largo)}">
      <header><span><b>${esc(serie[i].largo)}</b><small>${plural(del.length, 'matrícula')}</small></span>
        <button type="button" class="gr-pop-cerrar" data-a="dia" data-dia="" aria-label="Cerrar">${icono('cerrar')}</button></header>
      <ul>${del.map((m) => `
        <li><i class="fl-punto" style="background:${COLOR_ESTADO[m.estado]}" title="${esc(ESTADOS[m.estado].nombre)}"></i>
          <span><b>${esc(m.atleta)}</b><small>${esc(nombreGrupo(m))} · ${esc(SEDES[m.sede]?.corto ?? nombreSede(m))} · ${hora(m.creada_en)}</small></span></li>`).join('')}</ul>
    </div>`;
}

// cumpleaños ─────────────────────────────────────────────
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MODOS_CUMPLE = { pronto: 'Más pronto', semana: 'Esta semana', mes: 'Este mes', rango: 'Entre fechas' };

/** Las cumpleañeras según el modo: más pronto, próximos 7 días, este mes o entre dos fechas (AAAA-MM-DD). */
function cumpleaneras(vivas, modo, rango) {
  const [hy, hm, hd] = diaCR(Date.now()).split('-').map(Number);
  const hoy = Date.UTC(hy, hm - 1, hd);
  const lista = [];
  for (const m of vivas) {
    const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.datos?.['Fecha de nacimiento'] ?? '');
    if (!r) continue;
    const [ny, nm, nd] = [+r[1], +r[2], +r[3]];
    let cuando = null;
    if (modo === 'mes') {
      if (nm === hm) cuando = Date.UTC(hy, nm - 1, nd);
    } else if (modo === 'rango') {
      if (!rango?.desde || !rango?.hasta) continue;
      const d0 = Date.parse(`${rango.desde}T00:00:00Z`), d1 = Date.parse(`${rango.hasta}T00:00:00Z`);
      for (let y = +rango.desde.slice(0, 4); y <= +rango.hasta.slice(0, 4) && cuando == null; y++) {
        const t = Date.UTC(y, nm - 1, nd);
        if (t >= d0 && t <= d1) cuando = t;
      }
    } else {
      cuando = Date.UTC(hy, nm - 1, nd);
      if (cuando < hoy) cuando = Date.UTC(hy + 1, nm - 1, nd);
      if (modo === 'semana' && cuando - hoy > 6 * 864e5) cuando = null;
    }
    if (cuando == null) continue;
    const anos = new Date(cuando).getUTCFullYear() - ny;
    const faltan = Math.round((cuando - hoy) / 864e5);
    const el = `${nd} ${MESES[nm - 1]}`;
    const texto = faltan === 0 ? `Cumple ${anos} hoy 🎉` : faltan === 1 ? `Cumple ${anos} mañana`
      : faltan < 0 ? `Cumplió ${anos} el ${el}` : `Cumple ${anos} el ${el}${faltan <= 30 ? ` · en ${faltan} días` : ''}`;
    lista.push({ m, cuando, faltan, texto });
  }
  return lista.sort((a, b) => a.cuando - b.cuando);
}

/** La tarjeta de cumpleaños de una sede; cada sede escoge su periodo (ui.cumples[sede], ui.rango[sede]). */
function tarjetaCumples(vivas, sede, ui) {
  const modo = MODOS_CUMPLE[ui.cumples[sede]] ? ui.cumples[sede] : 'pronto';
  const rango = ui.rango[sede];
  let lista = cumpleaneras(vivas.filter((m) => m.sede === sede), modo, rango);
  if (modo === 'pronto') lista = lista.slice(0, 30);
  const titulo = modo === 'rango' && rango
    ? `${corto(mediodia(rango.desde), { day: 'numeric', month: 'short' })} – ${corto(mediodia(rango.hasta), { day: 'numeric', month: 'short' })}`
    : MODOS_CUMPLE[modo];
  const abierto = ui.menuCumples === sede;
  const id = `t-cumples-${sede}`;
  const menu = abierto ? `
    <div class="in-menu" role="menu">
      ${Object.entries(MODOS_CUMPLE).map(([k, t]) => `<button type="button" role="menuitemradio" aria-checked="${modo === k}" class="${modo === k ? 'activo' : ''}" data-a="cumples" data-sede="${esc(sede)}" data-modo="${k}">
        <span aria-hidden="true">${{ pronto: '⏳', semana: '📅', mes: '🗓️', rango: '↔️' }[k]}</span> ${t}${k === 'rango' ? '…' : ''}</button>`).join('')}
    </div>` : '';
  return `
    <h2 id="${id}" class="in-sede-titulo ${SEDES[sede]?.clase ?? ''}"><img src="assets/img/${logoDe(sede)}" alt="" width="22" height="32">Cumpleaños ${esc(SEDES[sede]?.nombre ?? sede)} <span aria-hidden="true">🎂</span></h2>
    <div class="in-titulo-fila in-cumples-fila">
      <p class="in-sub">${plural(lista.length, 'cumpleañera')}${modo === 'pronto' && lista.length ? ', la más cercana primero' : ''}.</p>
      <div class="in-desplegable">
        <button type="button" class="in-elegir" data-a="menuCumples" data-sede="${esc(sede)}" aria-haspopup="menu" aria-expanded="${abierto}">${esc(titulo)} ${icono('abajo')}</button>
        ${menu}
      </div>
    </div>
    <div class="in-cumples-lista">
      ${lista.length ? `<ul class="in-mini">${lista.map(({ m, texto, faltan }) => `
          <li><button type="button" class="${faltan === 0 ? 'hoy' : ''}" data-a="abrir" data-id="${esc(m.id)}"><b>${esc(m.atleta)}</b><small>${esc(texto)} · ${esc(nombreGrupo(m))}</small></button></li>`).join('')}</ul>`
      : `<p class="in-sub">Nadie cumple años ${modo === 'semana' ? 'en los próximos 7 días' : modo === 'mes' ? 'este mes' : 'en esas fechas'}.</p>`}
    </div>`;
}

/** La ventana de un grupo: quiénes están (sin anuladas, de la más pequeña a la mayor) y cómo va su pago. */
export function ventanaGrupo(matriculas, id) {
  const g = GRUPOS.find((x) => x.id === id);
  if (!g) return '';
  const vivas = matriculas.filter((m) => m.estado !== 'anulada');
  const lista = secciones(vivas, g.sede).find((s) => s.id === id)?.matriculas ?? [];
  const pend = lista.filter((m) => m.estado === 'pendiente').length;
  return `
    <form method="dialog" class="ad-cerrar"><button class="btn ghost ad-redondo" aria-label="Cerrar">${icono('cerrar')}</button></form>
    <header class="vg-cabeza ${SEDES[g.sede]?.clase ?? ''}">
      <img src="assets/img/${logoDe(g.sede)}" alt="" width="34" height="50">
      <div><h2 id="t-grupo">${esc(g.nombre)}</h2>
      <p>${esc(SEDES[g.sede]?.nombre ?? g.sede)} · ${esc(MODALIDADES[g.modalidad] ?? g.modalidad)}<br>${esc(horarioGrupo(g))} · ${esc(edadesGrupo(g))}</p></div>
      <span class="vg-cupo ${lista.length >= g.cupo ? 'lleno' : ''}"><b>${lista.length} / ${g.cupo}</b><small>${lista.length >= g.cupo ? 'Lleno' : `quedan ${g.cupo - lista.length}`}</small></span>
    </header>
    ${pend ? `<p class="vg-nota">${plural(pend, 'matrícula')} de este grupo ${pend === 1 ? 'está' : 'están'} por revisar.</p>` : ''}
    ${lista.length ? `<ul class="vg-lista">${lista.map((m) => `
      <li><button type="button" data-a="abrir" data-id="${esc(m.id)}">
        <span><b>${esc(m.atleta)}</b><small>${edad(m) ?? '?'} años${m.datos?.['Días'] ? ` · ${esc(m.datos['Días'])}` : ''}</small></span>
        <span class="ad-estado ${m.estado}">${ESTADOS[m.estado].nombre}</span>
      </button></li>`).join('')}</ul>` : '<p class="ad-vacio">Todavía nadie se ha matriculado en este grupo.</p>'}
    <div class="ad-botones vg-pie"><a class="btn ghost btn-chico" href="#/filtrar/grupo?sede=${esc(g.sede)}&grupo=${esc(g.id)}">${icono('filtro')} Ver en Filtrar</a><a class="btn ghost btn-chico" href="#/cupos">${icono('cupos')} Cambiar el máximo</a></div>`;
}

const AVATARES = [['Joss', 'lima'], ['Val', 'turquesa'], ['Steph', 'lila']];
const ESCALAS = { dias: 'Días', semanas: 'Semanas', meses: 'Meses' };

/** ui: { serie, escala, dia, cumples: {sede: modo}, rango: {sede: {desde, hasta}}, menuCumples: sede, animarLinea } (lo que se escogió en el inicio). */
export function moduloInicio(matriculas, { yo, cargando, administradoras, ui }) {
  if (cargando && !matriculas.length) return '<p class="ad-vacio">Cargando matrículas…</p>';
  const c = { total: matriculas.length, pendiente: 0, confirmada: 0, anulada: 0 };
  for (const m of matriculas) c[m.estado]++;
  const vivas = matriculas.filter((m) => m.estado !== 'anulada');
  const escala = ESCALAS[ui.escala] ? ui.escala : 'dias';
  const tiempo = serieTiempo(matriculas, escala);
  const dias = serieDias(matriculas);
  const semana = dias.slice(-7).reduce((s, d) => s + d.n, 0);
  const hoyN = dias.at(-1).n;
  const sedes = sedesEnOrden(vivas);
  const ocup = ocupacion(matriculas);
  const nombre = (yo || '').split(' ')[0];
  const hoyLargo = new Date().toLocaleDateString('es-CR', { ...zona, weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (l) => l.toUpperCase());
  const equipo = Object.values(administradoras ?? {});
  const enSerie = ui.serie ? c[ui.serie] : c.total;

  return `
    <header class="md-cabeza in-cabeza">
      <div><p class="in-fecha">${esc(hoyLargo)}</p><h1>${saludo()}${nombre ? `, ${esc(nombre)}` : ''} <span aria-hidden="true">👋</span></h1></div>
      <div class="ad-botones">
        <button class="btn ghost btn-chico" type="button" data-a="actualizar">${icono('cambiar')} Actualizar</button>
        <button class="btn btn-chico" type="button" data-a="excelOficial">${icono('descargar')} Excel oficial</button>
      </div>
    </header>

    <div class="in-grilla in-arriba">
      <section class="tarjeta in-tiempo" style="--i:0" aria-labelledby="t-tiempo">
        <div class="in-titulo-fila">
          <div><h2 id="t-tiempo" class="in-titulo">Matrículas en el tiempo</h2>
          <p class="in-sub">${ui.serie ? `Solo <b>${esc(NOMBRE_ESTADO[ui.serie].toLowerCase())}</b>. Toque la dona otra vez para ver todas.` : 'Cuántas llegaron, según cómo están ahorita.'}</p></div>
          <div class="in-escalas" role="group" aria-label="Agrupar por">${Object.entries(ESCALAS).map(([k, t]) => `
            <button type="button" class="${escala === k ? 'activa' : ''}" data-a="escala" data-escala="${k}" aria-pressed="${escala === k}">${t}</button>`).join('')}</div>
        </div>
        <div class="in-tiempo-cuerpo">
          <div class="in-kpis">
            <div><b>${cifra(enSerie)}</b><span>${ui.serie ? esc(NOMBRE_ESTADO[ui.serie]) : 'Matrículas en total'}</span></div>
            <div><b>${cifra(semana)}</b><span>En los últimos 7 días</span></div>
            <div><b>${cifra(hoyN)}</b><span>Hoy</span></div>
            ${c.pendiente ? `<a class="btn btn-chico" href="#/revision/sede">Revisar ${c.pendiente} ${icono('derecha')}</a>` : ''}
          </div>
          <div class="in-lineas ${ui.animarLinea ? 'redibuja' : ''}">${lineas(tiempo, ui.serie, NOMBRE_ESTADO)}</div>
        </div>
      </section>

      <section class="tarjeta in-dona" style="--i:1" aria-labelledby="t-dona">
        <h2 id="t-dona" class="in-titulo">Cómo están ahorita</h2>
        <p class="in-sub">Toque una parte para verla sola en el gráfico.</p>
        ${dona(c, ui.serie, NOMBRE_ESTADO)}
      </section>
    </div>

    <div class="in-grilla">
      <section class="tarjeta in-dias" style="--i:2" aria-labelledby="t-dias">
        <div class="in-titulo-fila"><h2 id="t-dias" class="in-titulo">Matrículas por día</h2><span class="in-dato"><b>${semana}</b> en los últimos 7 días</span></div>
        <p class="in-sub">Últimos 21 días (también las anuladas). Toque una barra para ver quiénes se matricularon.</p>
        <div class="gr-dias-caja">${porDia(dias, ui.dia)}${ui.dia ? ventanaDia(matriculas, ui.dia, dias) : ''}</div>
      </section>

      <section class="tarjeta in-tareas" style="--i:3" aria-labelledby="t-tareas">
        <h2 id="t-tareas" class="in-titulo">Tareas</h2>
        <div class="in-equipo">${AVATARES.map(([n, t]) => `<span class="in-avatar tono-${t}" title="${n}">${n[0]}</span>`).join('')}</div>
        <p class="in-sub">Aquí van a estar las tareas de Joss, Val y Steph: una escribe la tarea, se la asigna a otra y la marca cuando está hecha.</p>
        <p class="in-pronto">Llega en la fase 2</p>
        ${equipo.length ? `<p class="in-sub in-chico">Con acceso: ${esc(equipo.join(', '))}</p>` : ''}
      </section>
    </div>

    <div class="in-grilla in-abajo">
      <section class="tarjeta in-sedes" style="--i:4" aria-labelledby="t-sedes">
        <h2 id="t-sedes" class="in-titulo">Atletas por sede y modalidad</h2>
        <p class="in-sub">Sin contar las anuladas. Toque una sede para ver sus matrículas.</p>
        ${sedesModalidad(sedes.map((s) => ({
          sede: s, nombre: SEDES[s]?.nombre ?? s, logo: logoDe(s),
          recreativa: vivas.filter((m) => m.sede === s && m.modalidad === 'recreativa').length,
          competitiva: vivas.filter((m) => m.sede === s && m.modalidad === 'competitiva').length,
        })))}
      </section>
      ${['san-ramon', 'naranjo'].map((sd, k) => `<section class="tarjeta in-cumples ${SEDES[sd].clase}" style="--i:${5 + k}" aria-labelledby="t-cumples-${sd}">${tarjetaCumples(vivas, sd, ui)}</section>`).join('')}
    </div>

    <section class="tarjeta in-cupos" style="--i:7" aria-labelledby="t-cupos">
      <div class="in-titulo-fila"><h2 id="t-cupos" class="in-titulo">Cupos por grupo</h2>
      <span class="gr-leyenda"><span><i style="background:#A2B81B"></i>Recreativa</span><span><i style="background:#7B4BB0"></i>Competitiva</span></span></div>
      <p class="in-sub">Matriculadas sin contar las anuladas (igual que la página de matrícula).</p>
      <div class="in-cupos-sedes">${sedes.filter((s) => GRUPOS.some((g) => g.sede === s)).map((s) => {
        const gs = GRUPOS.filter((g) => g.sede === s);
        const n = gs.reduce((t, g) => t + (ocup[g.id] ?? 0), 0);
        const cupo = gs.reduce((t, g) => t + g.cupo, 0);
        return `
        <div class="in-cupo-sede ${SEDES[s]?.clase ?? ''}">
          <h3><img src="assets/img/${logoDe(s)}" alt="" width="30" height="44">${esc(SEDES[s]?.nombre ?? s)}<small>${n} de ${cupo} cupos</small></h3>
          ${cupos(gs.map((g) => ({ id: g.id, nombre: g.nombre, modalidad: g.modalidad, n: ocup[g.id] ?? 0, cupo: g.cupo })))}
        </div>`;
      }).join('')}</div>
    </section>`;
}

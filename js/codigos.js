import { crc, esc } from './formato.js';
import { icono } from './iconos.js';

/*
 * Becas y ofertas con código (la beca de limpieza, por ejemplo): la academia escoge el código y se lo da
 * a la familia, que lo canjea en la matrícula. Funciones puras, igual que promociones.js; main.js las
 * pinta, guarda y maneja los toques. Quién puede usarlo lo decide la base de datos
 * (20261224010000_codigos.sql en Matricula-Meraki).
 */

const zona = { timeZone: 'America/Costa_Rica' };
const hoyCR = () => new Date().toLocaleDateString('en-CA', zona);
const dia = (clave) => new Date(`${clave}T12:00:00-06:00`).toLocaleDateString('es-CR', { ...zona, day: 'numeric', month: 'short', year: 'numeric' });
const EN = { matricula: 'en la matrícula', mensualidad: 'en la primera mensualidad', ambas: 'en la matrícula y en la primera mensualidad' };
const APLICA = { matricula: 'La matrícula', mensualidad: 'La primera mensualidad', ambas: 'Las dos' };
const ESTADOS = { activo: ['Se puede usar', 'activa'], usado: ['Ya se usó', 'terminada'], vencido: ['Venció', 'terminada'], apagado: ['Apagado', 'apagada'] };
const ORDEN = Object.keys(ESTADOS);

/** Como se guarda: en mayúsculas, sin tildes y con guiones en vez de espacios (igual que en Matricula-Meraki, js/services/promocion.js). */
export const limpiarCodigo = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().trim()
  .replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');

/** Un código al azar fácil de dictar (sin letras ni números que se confundan): «BECA-7KQM». */
export function codigoAlAzar() {
  const letras = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return `BECA-${[...crypto.getRandomValues(new Uint32Array(4))].map((n) => letras[n % letras.length]).join('')}`;
}

/** Las matrículas donde se usó (las anuladas devuelven el uso). */
export const usosDe = (c, matriculas) => matriculas.filter((m) => m.codigo === c.id && m.estado !== 'anulada');

export function estadoCodigo(c, usos) {
  if (c.apagada) return 'apagado';
  if (c.hasta && hoyCR() > c.hasta) return 'vencido';
  return c.usos_max != null && usos >= c.usos_max ? 'usado' : 'activo';
}

/** Lo del formulario, listo para guardar. */
export const datosParaGuardar = (d) => ({
  codigo: limpiarCodigo(d.codigo),
  nombre: d.nombre.trim(),
  nota: d.nota.trim() || null,
  porcentaje: Number(d.porcentaje),
  aplica_a: d.aplica_a,
  usos_max: d.usos === 'sin' ? null : d.usos === 'uno' ? 1 : Number(d.usos_max),
  hasta: d.hasta || null,
});

/** Lo que falta o está mal, en palabras; '' si se puede guardar. */
export function errorCodigo(d, lista, id) {
  const c = datosParaGuardar(d);
  const entero = (t, max) => /^\d{1,3}$/.test(String(t).trim()) && +t >= 1 && +t <= max;
  if (c.nombre.length < 2) return 'Escriba el nombre de la beca u oferta.';
  if (!/^[A-Z0-9][A-Z0-9-]{2,18}[A-Z0-9]$/.test(c.codigo)) return 'El código tiene que llevar de 4 a 20 letras o números (puede llevar guiones en medio).';
  const otro = lista.find((x) => x.codigo === c.codigo && x.id !== id);
  if (otro) return `El código ${c.codigo} ya existe («${otro.nombre}»). Escoja otro.`;
  if (!entero(d.porcentaje, 100)) return 'El porcentaje tiene que ser un número entero de 1 a 100.';
  if (!APLICA[d.aplica_a]) return 'Escoja a qué se aplica el descuento.';
  if (d.usos === 'varias' && !entero(d.usos_max, 500)) return 'Escriba en cuántas matrículas se puede usar (de 1 a 500).';
  return '';
}

/** El mensaje para mandarle el código a la familia. */
export const mensajeCodigo = (c) => `¡Hola! Su código para la matrícula de Meraki es ${c.codigo} (${c.nombre}: ${c.porcentaje}% ${EN[c.aplica_a]}). Escríbalo en «Canjear código», en la pantalla «Lo que va a pagar».${c.hasta ? ` Se puede usar hasta el ${dia(c.hasta)}.` : ''}`;

// ── la pestaña ─────────────────────────────────────────────────────────────────────────────────
function fila(c, { matriculas, administradoras, avisoEn }) {
  const usadas = usosDe(c, matriculas);
  const e = estadoCodigo(c, usadas.length);
  const [texto, clase] = ESTADOS[e];
  const autora = administradoras[c.creada_por];
  const id = esc(c.id);
  return `
    <li class="pr-fila ${clase}">
      <span class="pr-fila-porc">${c.porcentaje}%</span>
      <div class="pr-fila-datos">
        <div class="pr-fila-titulo"><h3>${esc(c.nombre)}</h3><span class="pr-estado ${clase}">${texto}</span></div>
        <p class="cd-codigo"><code>${esc(c.codigo)}</code><button class="ad-enlace" type="button" data-a="copiarCodigo" data-id="${id}">Copiar mensaje</button></p>
        <p>${APLICA[c.aplica_a]}${c.aplica_a === 'ambas' ? ' (matrícula y primera mensualidad)' : ''} · ${c.usos_max == null ? `usado ${usadas.length} ${usadas.length === 1 ? 'vez' : 'veces'}, sin límite` : `usado ${usadas.length} de ${c.usos_max}`} · ${c.hasta ? `hasta el ${dia(c.hasta)}` : 'no vence'}</p>
        ${c.nota ? `<p class="pr-fila-mensaje">Para ustedes: ${esc(c.nota)}</p>` : ''}
        ${usadas.length ? `<p class="cd-usos">${usadas.map((m) => `<button class="ad-enlace" type="button" data-a="abrir" data-id="${esc(m.id)}">${esc(m.atleta)}</button> <small>(− ${crc(m.codigo_monto ?? 0)})</small>`).join(' · ')}</p>` : ''}
        ${autora ? `<small>Creado por ${esc(autora)}</small>` : ''}
      </div>
      <div class="ad-botones pr-fila-botones">
        <button class="btn ghost btn-chico" type="button" data-a="editarCodigo" data-id="${id}">${icono('editar')} Editar</button>
        ${c.apagada
          ? `<button class="btn ghost btn-chico" type="button" data-a="encenderCodigo" data-id="${id}">${icono('encender')} Volver a encender</button>`
          : `<button class="btn ghost btn-chico ad-peligro" type="button" data-a="apagarCodigo" data-id="${id}">${icono('encender')} Apagar</button>`}
      </div>
      ${avisoEn?.id === c.id ? `<p class="vg-nota pr-fila-aviso" role="alert">${esc(avisoEn.texto)}</p>` : ''}
    </li>`;
}

/** codigos: la lista, o null si no se pudo cargar. */
export function pestanaCodigos(codigos, datos) {
  if (!codigos) return `<div class="ad-vacio" role="alert"><b>No se pudieron cargar los códigos</b><br><br><button class="btn ghost btn-chico" type="button" data-a="cargarPromos">${icono('cambiar')} Reintentar</button></div>`;
  const orden = (c) => ORDEN.indexOf(estadoCodigo(c, usosDe(c, datos.matriculas).length));
  const lista = [...codigos].sort((a, b) => orden(a) - orden(b) || b.creada_en.localeCompare(a.creada_en));
  return `
    <section class="pr-todas" aria-labelledby="t-codigos">
      <div class="cd-cabeza">
        <div><h2 id="t-codigos" class="in-titulo">Becas y ofertas con código</h2>
        <p class="in-sub">Para una atleta en especial, como la beca de limpieza: ustedes escogen el código, se lo pasan a la familia y ella lo canjea al matricular.</p></div>
        <button class="btn btn-chico" type="button" data-a="crearCodigo">${icono('mas')} Crear código</button>
      </div>
      ${lista.length ? `<ul class="pr-lista">${lista.map((c) => fila(c, datos)).join('')}</ul>` : '<p class="ad-vacio">Todavía no hay códigos. El primero que cree va a salir aquí.</p>'}
      <p class="ad-pista cd-pista">No se suma con otros descuentos: en la matrícula, y aparte en la primera mensualidad, queda el que más rebaja. Si anulan la matrícula, el código se puede volver a usar.</p>
    </section>`;
}

// ── el formulario ──────────────────────────────────────────────────────────────────────────────
/** c: el código que se edita, o null para uno nuevo. */
export function formularioCodigo(c) {
  const v = c ?? { codigo: '', nombre: '', nota: '', porcentaje: '', aplica_a: 'mensualidad', usos_max: 1, hasta: '' };
  const usos = v.usos_max == null ? 'sin' : v.usos_max === 1 ? 'uno' : 'varias';
  const opciones = (nombre, ops, sel) => Object.entries(ops).map(([k, t]) => `<label class="pr-opcion"><input type="radio" name="${nombre}" value="${k}" ${sel === k ? 'checked' : ''}><span>${t}</span></label>`).join('');
  return `
    <form method="dialog" class="ad-cerrar"><button class="btn ghost ad-redondo" aria-label="Cerrar sin guardar">${icono('cerrar')}</button></form>
    <header><h2 id="t-promo">${c ? 'Editar código' : 'Crear código'}</h2><p>${c ? esc(c.nombre) : 'Una beca u oferta que solo se aplica con su código.'}</p></header>
    <form class="pr-form cd-form" data-form="codigo" novalidate>
      <section class="pr-campos">
        <label>Nombre (lo lee la familia)<input type="text" name="nombre" maxlength="80" autocomplete="off" placeholder="Por ejemplo: Beca especial" value="${esc(v.nombre)}"></label>
        <label>Código<input class="cd-campo" type="text" name="codigo" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="El que ustedes quieran" value="${esc(v.codigo)}"></label>
        <button class="ad-enlace pr-sugerir" type="button" data-a="codigoAlAzar">Inventar uno difícil de adivinar</button>
        <label>¿Para quién es? (solo lo ven ustedes)<input type="text" name="nota" maxlength="300" autocomplete="off" placeholder="Opcional" value="${esc(v.nota ?? '')}"></label>
      </section>
      <section class="pr-campos">
        <label>Porcentaje de descuento<span class="pr-porc-campo"><input type="number" name="porcentaje" min="1" max="100" step="1" inputmode="numeric" placeholder="50" value="${esc(v.porcentaje)}"><span aria-hidden="true">%</span></span></label>
        <fieldset><legend>¿A qué se aplica?</legend>${opciones('aplica_a', APLICA, v.aplica_a)}</fieldset>
        <fieldset><legend>¿Cuántas veces se puede usar?</legend>${opciones('usos', { uno: 'Una sola vez', varias: 'Varias', sin: 'Sin límite' }, usos)}</fieldset>
        <label class="cd-cuantas">¿En cuántas matrículas?<input type="number" name="usos_max" min="1" max="500" step="1" inputmode="numeric" value="${usos === 'varias' ? esc(v.usos_max) : ''}"></label>
        <label>Último día para usarlo (opcional)<input type="date" name="hasta" value="${esc(v.hasta ?? '')}"></label>
      </section>
      <div class="pr-pie">
        <p class="ad-error" role="alert"></p>
        <div class="ad-botones"><button class="btn ghost btn-chico" type="button" data-a="cerrarPromo">Cancelar</button><button class="btn btn-chico" type="submit">${icono('check')} ${c ? 'Guardar cambios' : 'Crear código'}</button></div>
      </div>
    </form>`;
}

import { crc, esc } from './formato.js';
import { icono } from './iconos.js';
import { ESTADOS, nombreGrupo, nombreSede } from './modulos.js';

/*
 * Las hermanas que se matricularon juntas (misma "familia" y un solo comprobante): el distintivo de las
 * listas, el cuadro del detalle para revisar que de verdad sean hermanas, y el porcentaje de la beca.
 * Funciones puras, igual que modulos.js; main.js las pinta, guarda y maneja los toques.
 */

export const BECA = {
  'por-revisar': 'Hermanas: falta revisar',
  aprobada: 'Hermanas: beca aprobada',
  rechazada: 'No son hermanas',
};

/** Las que se matricularon junto con esta (ella incluida), en orden. */
export const hermanasDe = (matriculas, m) => (m.familia
  ? matriculas.filter((x) => x.familia === m.familia).sort((a, b) => a.hermana_n - b.hermana_n) : [m]);

/** El distintivo de las listas (nada si se matriculó sola). */
export const chipHermanas = (m) => (m.familia
  ? `<span class="hm-chip ${m.beca_estado ?? ''}">${icono('hermanas')} ${BECA[m.beca_estado] ?? 'Hermanas'}</span>` : '');

/** Los apellidos (las últimas dos palabras del nombre), sin tildes ni mayúsculas. */
const apellidos = (m) => m.atleta.trim().split(/\s+/).slice(1).slice(-2).join(' ');
const plano = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** El cuadro del detalle: quiénes son, si calzan los apellidos, cuánto pagaron juntas y los botones. */
export function cuadroHermanas(matriculas, m) {
  const todas = hermanasDe(matriculas, m);
  if (!m.familia) return '';
  const iguales = todas.every((x) => apellidos(x) && plano(apellidos(x)) === plano(apellidos(todas[0])));
  const suma = (k) => todas.reduce((s, x) => s + (x[k] ?? 0), 0);
  const e = m.beca_estado;
  const sinPalabra = (c) => c.replace(/ Matricula$/, '');
  return `
    <section class="ad-acciones hm-cuadro ${e ?? ''}">
      <h3>${icono('hermanas')} Se matricularon juntas</h3>
      <ul class="hm-lista">${todas.map((x) => `
        <li class="${x.id === m.id ? 'esta' : ''}"><button type="button" data-a="abrir" data-id="${esc(x.id)}" ${x.id === m.id ? 'disabled' : ''}>
          <span><b>${esc(x.atleta)}</b><small>${esc(nombreGrupo(x))} · ${esc(nombreSede(x))} · pagó ${crc(x.total ?? 0)}${x.beca ? ` (beca − ${crc(x.beca)})` : ''}</small></span>
          <span class="ad-estado ${x.estado}">${ESTADOS[x.estado].nombre}</span>
        </button></li>`).join('')}</ul>
      <p class="hm-pago">El SINPE es uno solo, por <b>${crc(suma('total'))}</b><small>Detalle: ${esc(todas.map((x) => sinPalabra(x.codigo_pago)).join(' y '))} Matricula</small></p>
      ${e ? `
      <p class="hm-pista ${iguales ? 'si' : 'no'}">${iguales
        ? `${icono('check')} Tienen los mismos apellidos: ${esc(apellidos(m))}.`
        : 'Los apellidos no son iguales. Puede ser normal, pero confírmelo con la familia.'}</p>
      ${e === 'rechazada' ? `<p class="vg-nota">La beca no les tocaba: la familia debe <b>${crc(suma('beca'))}</b>.</p>` : ''}
      <div class="ad-botones">
        ${e !== 'aprobada' ? `<button class="btn btn-chico" type="button" data-a="revisarHermanas" data-estado="aprobada">${icono('check')} Sí son hermanas</button>` : `<span class="hm-chip aprobada">${icono('check')} Beca aprobada</span>`}
        ${e !== 'rechazada' ? '<button class="btn ghost btn-chico ad-peligro" type="button" data-a="revisarHermanas" data-estado="rechazada">No son hermanas</button>' : ''}
      </div>` : ''}
    </section>`;
}

/** Promociones: el porcentaje de la beca (b: { porcentaje, desde_la }, o null si no se pudo cargar). */
export const tarjetaBeca = (b) => (b ? `
  <section class="tarjeta hm-ajuste" aria-labelledby="t-beca">
    <div><h2 id="t-beca" class="in-titulo">${icono('hermanas')} Beca de hermanas</h2>
    <p class="in-sub">Se aplica sola, todo el año, cuando una familia matricula a varias hermanas de una vez. Es sobre todas las mensualidades y ustedes la aprueban en cada matrícula. Aquí se rebaja sola en la primera, que es la que se paga al matricular; en las que siguen la aplican ustedes.</p></div>
    <form data-form="beca" novalidate>
      <label>Porcentaje<span class="pr-porc-campo"><input type="number" name="porcentaje" min="0" max="100" step="1" inputmode="numeric" value="${esc(b.porcentaje)}"><span aria-hidden="true">%</span></span></label>
      <label>¿A quién se le aplica?<select name="desde_la">
        <option value="2" ${b.desde_la === 2 ? 'selected' : ''}>De la segunda hermana en adelante</option>
        <option value="1" ${b.desde_la === 1 ? 'selected' : ''}>A todas las hermanas</option></select></label>
      <button class="btn btn-chico" type="submit">Guardar</button>
      <p class="ad-error" role="alert"></p>
    </form>
    <p class="ad-pista">Con 0% no se da beca. Si hay una promoción o un código sobre la mensualidad, no se suman: queda el que más rebaja.</p>
  </section>` : '');

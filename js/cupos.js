import { GRUPOS } from './datos/grupos.js';
import { esc } from './formato.js';
import { icono } from './iconos.js';
import { SEDES } from './modulos.js';
import { horarioGrupo, ocupacion, ordenSedes } from './propuesta.js';

/*
 * Cupos: el máximo de atletas de cada grupo. Vive en la tabla cupos de Supabase; la página de matrícula
 * lo lee de ahí y la base no deja entrar una matrícula nueva en un grupo lleno.
 */

export const TOPE = 200;

/** Pone en GRUPOS los máximos de la base (todo el panel lee g.cupo). */
export function ponerCupos(lista) {
  for (const { grupo, maximo } of lista) {
    const g = GRUPOS.find((x) => x.id === grupo);
    if (g) g.cupo = maximo;
  }
}

/** Los máximos que cambiaron en el formulario ({ id: texto }); lanza un error si alguno no sirve. */
export function cuposCambiados(d) {
  return GRUPOS.filter((g) => g.id in d).flatMap((g) => {
    if (!/^\d{1,3}$/.test(d[g.id].trim()) || +d[g.id] > TOPE) throw new Error(`${g.nombre} de ${SEDES[g.sede].nombre}: escriba un número entero de 0 a ${TOPE}.`);
    return +d[g.id] === g.cupo ? [] : [{ grupo: g.id, maximo: +d[g.id] }];
  });
}

export function moduloCupos(matriculas, { listos, error, cargando }) {
  const cabeza = `
    <header class="md-cabeza"><div><h1>Cupos</h1>
      <p>Cuántas atletas caben en cada grupo. La página de matrícula usa estos números: cuando un grupo se llena, ya no deja matricular en él.</p></div></header>`;
  if (!listos) {
    return `${cabeza}<section class="tarjeta">${error ? `<p class="ad-error" role="alert">No se pudieron cargar los cupos: ${esc(error)}</p>
      <button class="btn ghost btn-chico" type="button" data-a="actualizar">Reintentar</button>` : `<p class="ad-vacio">${cargando ? 'Cargando cupos…' : ''}</p>`}</section>`;
  }
  const ocup = ocupacion(matriculas);
  const fila = (g) => {
    const n = ocup[g.id] ?? 0;
    const como = g.cupo === 0 ? 'cerrado' : n > g.cupo ? `se pasa por ${n - g.cupo}` : n === g.cupo ? 'lleno' : `quedan ${g.cupo - n}`;
    return `
      <li><span><b>${esc(g.nombre)}</b><small>${esc(horarioGrupo(g))}<br>${n} matriculada${n === 1 ? '' : 's'} · ${como}</small></span>
        <input type="number" name="${esc(g.id)}" value="${g.cupo}" min="0" max="${TOPE}" step="1" inputmode="numeric" required aria-label="Máximo de ${esc(g.nombre)}, ${esc(SEDES[g.sede].nombre)}"></li>`;
  };
  return `${cabeza}
    <form class="tarjeta cp-forma" data-form="cupos" novalidate>
      <div class="rn-sedes">${ordenSedes([...new Set(GRUPOS.map((g) => g.sede))]).map((s) => `
        <div><h2 class="cp-sede"><span>${esc(SEDES[s].nombre)}</span><small>Máximo</small></h2><ul class="rn-grupos">${GRUPOS.filter((g) => g.sede === s).map(fila).join('')}</ul></div>`).join('')}</div>
      <p class="ad-pista">Con 0 el grupo queda cerrado. Si pone menos de las que ya están, no se saca a nadie: solo no entran más.</p>
      <p class="ad-error" role="alert"></p>
      <div class="ad-botones"><button class="btn btn-chico" type="submit">${icono('check')} Guardar cupos</button></div>
    </form>`;
}

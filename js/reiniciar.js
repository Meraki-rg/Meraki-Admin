import { GRUPOS } from './datos/grupos.js';
import { esc } from './formato.js';
import { icono } from './iconos.js';
import { SEDES, nombreGrupo } from './modulos.js';
import { horarioGrupo, ordenSedes } from './propuesta.js';

/*
 * Reiniciar: borrar para siempre todas las matrículas que hay, o solo las de un grupo.
 * Funciones puras, igual que modulos.js; main.js las pinta, borra y maneja los toques.
 */

export const PALABRA = 'BORRAR';
const plural = (n) => `${n} matrícula${n === 1 ? '' : 's'}`;

/** Las que se borrarían: todas, o las de un grupo (también las anuladas). */
export const paraBorrar = (matriculas, grupo) => (grupo ? matriculas.filter((m) => m.grupo === grupo) : matriculas);

/** "3 confirmadas, 2 por revisar y 1 anulada" (solo las que hay). */
function reparto(lista) {
  const n = (e) => lista.filter((m) => m.estado === e).length;
  const partes = [[n('confirmada'), 'confirmada', 'confirmadas'], [n('pendiente'), 'por revisar', 'por revisar'], [n('anulada'), 'anulada', 'anuladas']]
    .filter(([c]) => c).map(([c, uno, varios]) => `${c} ${c === 1 ? uno : varios}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] ?? '';
}

/** El nombre de un grupo con su sede: "Nivel 1 · Naranjo". */
export function tituloGrupo(matriculas, id) {
  const g = GRUPOS.find((x) => x.id === id);
  const m = matriculas.find((x) => x.grupo === id);
  const sede = g?.sede ?? m?.sede;
  return `${g?.nombre ?? (m ? nombreGrupo(m) : id)} · ${SEDES[sede]?.nombre ?? sede ?? ''}`;
}

export function moduloReiniciar(matriculas, { cargando }) {
  if (cargando && !matriculas.length) return '<p class="ad-vacio">Cargando matrículas…</p>';
  const sedeDe = (id) => GRUPOS.find((g) => g.id === id)?.sede ?? matriculas.find((m) => m.grupo === id)?.sede;
  const ids = [...new Set([...GRUPOS.map((g) => g.id), ...matriculas.map((m) => m.grupo)])];
  const fila = (id) => {
    const g = GRUPOS.find((x) => x.id === id);
    const lista = paraBorrar(matriculas, id);
    const nombre = g?.nombre ?? nombreGrupo(lista[0]);
    return `
      <li><span><b>${esc(nombre)}</b><small>${g ? `${esc(horarioGrupo(g))}<br>` : ''}${lista.length ? `${plural(lista.length)}: ${reparto(lista)}` : 'Sin matrículas'}</small></span>
        <button class="btn ghost btn-chico ad-peligro" type="button" data-a="abrirBorrar" data-grupo="${esc(id)}" aria-label="Borrar las matrículas de ${esc(nombre)}" ${lista.length ? '' : 'disabled'}>${icono('basura')} Borrar</button></li>`;
  };
  return `
    <header class="md-cabeza"><div><h1>Reiniciar</h1>
      <p>Para empezar de cero. Lo que se borra aquí <b>no se puede recuperar</b>. Si solo quiere quitar a una atleta, ábrala y anúlela.</p></div></header>
    <section class="tarjeta rn-todas" aria-labelledby="t-rn-todas">
      <div><h2 id="t-rn-todas" class="in-titulo">Borrar todas las matrículas</h2>
      <p class="in-sub">${matriculas.length ? `Ahora mismo hay ${plural(matriculas.length)}: ${reparto(matriculas)}.` : 'No hay ninguna matrícula: ya está en cero.'}</p></div>
      <button class="btn btn-chico rn-borrar" type="button" data-a="abrirBorrar" data-grupo="" ${matriculas.length ? '' : 'disabled'}>${icono('basura')} Borrar todas</button>
    </section>
    <section class="tarjeta" aria-labelledby="t-rn-grupo">
      <h2 id="t-rn-grupo" class="in-titulo">Borrar por grupo</h2>
      <p class="in-sub">Se borran las matrículas de ese grupo y sus campos quedan libres. El grupo sigue saliendo en la página de matrícula.</p>
      <div class="rn-sedes">${ordenSedes([...new Set(ids.map(sedeDe))]).map((s) => `
        <div><h3>${esc(SEDES[s]?.nombre ?? s)}</h3><ul class="rn-grupos">${ids.filter((id) => sedeDe(id) === s).map(fila).join('')}</ul></div>`).join('')}</div>
    </section>`;
}

/** La ventana para confirmar: cuántas son, bajar el respaldo y escribir la palabra. */
export function ventanaBorrar(matriculas, grupo) {
  const lista = paraBorrar(matriculas, grupo);
  // hermanas de estas que se quedan (matriculadas juntas, pero en otro grupo)
  const familias = new Set(lista.map((m) => m.familia).filter(Boolean));
  const quedan = grupo ? matriculas.filter((m) => m.grupo !== grupo && familias.has(m.familia)).length : 0;
  return `
    <form data-form="borrar" novalidate>
      <h2 id="t-borrar">${grupo ? `¿Borrar ${plural(lista.length)} de este grupo?` : `¿Borrar ${lista.length === 1 ? 'la única matrícula' : `las ${plural(lista.length)}`}?`}</h2>
      ${grupo ? `<p class="rn-grupo">${esc(tituloGrupo(matriculas, grupo))}</p>` : ''}
      <p class="in-sub">Son ${reparto(lista)}. Se borran con sus datos y sus comprobantes, <b>para siempre</b>.${quedan ? ` ${quedan === 1 ? 'Una hermana matriculada en otro grupo se queda' : `${quedan} hermanas matriculadas en otros grupos se quedan`}, con su comprobante.` : ''}</p>
      <p class="ad-pista">Las filas que ya están en el Excel de Google no se quitan solas.</p>
      <button class="btn ghost btn-chico" type="button" data-a="respaldo">${icono('descargar')} Bajar antes un Excel de respaldo</button>
      <label>Para confirmar, escriba ${PALABRA}<input name="palabra" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label>
      <p class="ad-error" role="alert"></p>
      <div class="ad-botones"><button class="btn ghost btn-chico" type="button" data-a="cerrarBorrar">Cancelar</button><button class="btn btn-chico rn-borrar" type="submit">Borrar para siempre</button></div>
    </form>`;
}

import { pestanaCodigos } from './codigos.js';
import { crc, esc } from './formato.js';
import { tarjetaBeca } from './hermanas.js';
import { icono } from './iconos.js';

/*
 * El HTML del módulo Promociones y becas (tres pestañas: las promociones por temporada, la beca de
 * hermanas de hermanas.js y las becas con código de codigos.js) y las reglas de las promociones: el estado que sale de las
 * fechas, los cruces y el mensaje sugerido. Funciones puras, igual que modulos.js; main.js las pinta,
 * guarda y maneja los toques. Lo que de verdad impide los cruces es la base de datos
 * (20261223000000_promociones.sql en Matricula-Meraki); aquí se avisa antes, con el nombre de la otra.
 */

const MATRICULA = 12000; // el monto de la matrícula, igual que en Matricula-Meraki (js/config/constants.js)

export const ESTADOS_PROMO = { activa: 'Activa', programada: 'Programada', terminada: 'Terminada', apagada: 'Apagada' };
const ORDEN = ['activa', 'programada', 'apagada', 'terminada'];
export const APLICA = {
  matricula: { nombre: 'La matrícula', en: 'en la matrícula' },
  mensualidad: { nombre: 'La primera mensualidad', en: 'en la primera mensualidad' },
  ambas: { nombre: 'Las dos', en: 'en la matrícula y en la primera mensualidad' },
};

const zona = { timeZone: 'America/Costa_Rica' };
const hoyCR = () => new Date().toLocaleDateString('en-CA', zona); // AAAA-MM-DD en Costa Rica
const dia = (clave, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(`${clave}T12:00:00-06:00`).toLocaleDateString('es-CR', { ...zona, ...o });
const entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const fechas = (p) => (p.desde === p.hasta ? `Solo el ${dia(p.desde)}` : `Del ${dia(p.desde)} al ${dia(p.hasta)}`);

export function estadoPromo(p) {
  if (p.apagada) return 'apagada';
  const hoy = hoyCR();
  return hoy < p.desde ? 'programada' : hoy > p.hasta ? 'terminada' : 'activa';
}

/** Las promociones encendidas que tienen algún día en común con esta (sin contarse ella misma). */
export const cruces = (lista, p) => (p.desde && p.hasta && p.hasta >= p.desde
  ? lista.filter((x) => x.id !== p.id && !x.apagada && x.desde <= p.hasta && p.desde <= x.hasta) : []);

/** "«San Valentín» (del 10 feb 2027 al 18 feb 2027)", para decir con cuál se cruza. */
export const conCuales = (otras) => otras.map((x) => `«${x.nombre}» (${fechas(x).replace(/^./, (l) => l.toLowerCase())})`).join(' y con ');

export const mensajeSugerido = (p) => (p.nombre?.trim()
  ? `Por hacer su matrícula en la temporada de ${p.nombre.trim()}, se le aplica un ${porcentajeValido(p.porcentaje) ? p.porcentaje : '…'}% de descuento ${APLICA[p.aplica_a]?.en ?? ''}.`
  : '');

const porcentajeValido = (n) => /^\d{1,3}$/.test(String(n).trim()) && +n >= 1 && +n <= 100;
const fechaValida = (f) => /^20\d\d-\d\d-\d\d$/.test(f);

/** Lo que falta o está mal en el formulario, en palabras; '' si se puede guardar. */
export function errorPromo(p, lista) {
  if (p.nombre.trim().length < 2) return 'Escriba el nombre de la promoción.';
  if (!porcentajeValido(p.porcentaje)) return 'El porcentaje tiene que ser un número entero de 1 a 100.';
  if (!APLICA[p.aplica_a]) return 'Escoja a qué se aplica el descuento.';
  if (!fechaValida(p.desde) || !fechaValida(p.hasta)) return 'Escoja las dos fechas: desde y hasta.';
  if (p.hasta < p.desde) return 'La fecha «hasta» no puede ser antes que «desde».';
  if (p.mensaje.trim().length < 2) return 'Escriba el mensaje para las familias.';
  const otras = p.apagada ? [] : cruces(lista, p);
  return otras.length ? `Las fechas se cruzan con ${conCuales(otras)}. Cambie las fechas o apague la otra promoción.` : '';
}

// ── la pantalla ────────────────────────────────────────────────────────────────────────────────
function queda(p) {
  const faltan = entre(hoyCR(), p.hasta);
  return faltan === 0 ? 'Hoy es el último día' : `Quedan ${faltan + 1} días, contando hoy`;
}

const botones = (p) => `
  <button class="btn ghost btn-chico" type="button" data-a="editarPromo" data-id="${esc(p.id)}">${icono('editar')} Editar</button>
  ${p.apagada
    ? `<button class="btn ghost btn-chico" type="button" data-a="encenderPromo" data-id="${esc(p.id)}">${icono('encender')} Volver a encender</button>`
    : `<button class="btn ghost btn-chico ad-peligro" type="button" data-a="apagarPromo" data-id="${esc(p.id)}">${icono('encender')} Apagar</button>`}`;

function destacada(lista) {
  const p = lista.find((x) => estadoPromo(x) === 'activa');
  if (p) {
    return `
      <section class="pr-activa" aria-labelledby="t-activa">
        <span class="pr-porcentaje"><b>${p.porcentaje}%</b><small>de descuento</small></span>
        <div class="pr-activa-datos">
          <span class="pr-estado activa">Activa ahora</span>
          <h2 id="t-activa">${esc(p.nombre)}</h2>
          <p>Se aplica ${APLICA[p.aplica_a].en}.</p>
          <p class="pr-queda">${icono('bitacora')} ${queda(p)} <small>(hasta el ${dia(p.hasta)})</small></p>
        </div>
      </section>`;
  }
  const proxima = lista.filter((x) => estadoPromo(x) === 'programada').sort((a, b) => a.desde.localeCompare(b.desde))[0];
  return `
    <section class="tarjeta pr-nada">
      <span aria-hidden="true">🎁</span>
      <b>Hoy no hay ninguna promoción activa</b>
      <p>${proxima ? `La próxima es «${esc(proxima.nombre)}» y empieza sola el ${dia(proxima.desde)}.` : 'Cuando quiera dar un descuento por temporada, créelo aquí: empieza y termina solo, según las fechas.'}</p>
      <button class="btn" type="button" data-a="crearPromo">${icono('mas')} Crear promoción</button>
    </section>`;
}

const PESTANAS = { promos: 'Para todas', hermanas: 'Hermanas', codigos: 'Con código' };

/** ui: { pestana, lista (null si no ha cargado), error, avisoEn: { id, texto }, beca (la de hermanas), codigos }. */
export function moduloPromociones({ pestana, lista, error, avisoEn, beca, codigos }, administradoras, matriculas) {
  let cuerpo;
  if (!lista) {
    cuerpo = error
      ? `<div class="ad-vacio" role="alert"><b>No se pudieron cargar las promociones</b><br>${esc(error)}<br><br><button class="btn ghost btn-chico" type="button" data-a="cargarPromos">${icono('cambiar')} Reintentar</button></div>`
      : '<p class="ad-vacio">Cargando promociones…</p>';
  } else if (pestana === 'hermanas') {
    cuerpo = tarjetaBeca(beca) || '<p class="ad-vacio" role="alert">No se pudo cargar la beca de hermanas. Vuelva a entrar en un ratito.</p>';
  } else if (pestana === 'codigos') {
    cuerpo = pestanaCodigos(codigos, { matriculas, administradoras, avisoEn });
  } else {
    const orden = [...lista].sort((a, b) => {
      const [ea, eb] = [estadoPromo(a), estadoPromo(b)];
      return ORDEN.indexOf(ea) - ORDEN.indexOf(eb) || (ea === 'programada' ? a.desde.localeCompare(b.desde) : b.desde.localeCompare(a.desde));
    });
    cuerpo = `
      ${destacada(lista)}
      <section class="pr-todas" aria-labelledby="t-promos">
        <h2 id="t-promos" class="in-titulo">Todas las promociones</h2>
        <p class="in-sub">El estado sale solo de las fechas. No se borran, para que quede el historial.</p>
        ${orden.length ? `<ul class="pr-lista">${orden.map((p) => {
          const e = estadoPromo(p);
          const autora = administradoras[p.creada_por];
          return `
          <li class="pr-fila ${e}">
            <span class="pr-fila-porc">${p.porcentaje}%</span>
            <div class="pr-fila-datos">
              <div class="pr-fila-titulo"><h3>${esc(p.nombre)}</h3><span class="pr-estado ${e}">${ESTADOS_PROMO[e]}</span></div>
              <p><b>${fechas(p)}</b> · ${APLICA[p.aplica_a].nombre}${p.aplica_a === 'ambas' ? ' (matrícula y primera mensualidad)' : ''}</p>
              <p class="pr-fila-mensaje">${esc(p.mensaje)}</p>
              ${autora ? `<small>Creada por ${esc(autora)}</small>` : ''}
            </div>
            <div class="ad-botones pr-fila-botones">${botones(p)}</div>
            ${avisoEn?.id === p.id ? `<p class="vg-nota pr-fila-aviso" role="alert">${esc(avisoEn.texto)}</p>` : ''}
          </li>`;
        }).join('')}</ul>` : '<p class="ad-vacio">Todavía no hay promociones. La primera que cree va a salir aquí.</p>'}
      </section>`;
  }
  return `
    <header class="md-cabeza">
      <div><h1>Promociones y becas</h1><p>Los descuentos de la matrícula: para todas las familias, para hermanas y con código.</p></div>
      ${pestana === 'promos' && lista?.some((p) => estadoPromo(p) === 'activa') ? `<div class="ad-botones"><button class="btn btn-chico" type="button" data-a="crearPromo">${icono('mas')} Crear promoción</button></div>` : ''}
    </header>
    <div class="cd-pestanas" role="group" aria-label="Tipo de descuento">
      ${Object.entries(PESTANAS).map(([k, t]) => `<button type="button" data-a="pestanaPromo" data-pestana="${k}" aria-pressed="${pestana === k}">${t}</button>`).join('')}
    </div>
    ${cuerpo}`;
}

// ── el formulario ──────────────────────────────────────────────────────────────────────────────
/** El formulario en su ventana; p: la promoción que se edita, o null para una nueva. */
export function formularioPromo(p, lista) {
  const v = p ?? { nombre: '', porcentaje: '', aplica_a: 'matricula', desde: '', hasta: '', mensaje: '' };
  return `
    <form method="dialog" class="ad-cerrar"><button class="btn ghost ad-redondo" aria-label="Cerrar sin guardar">${icono('cerrar')}</button></form>
    <header><h2 id="t-promo">${p ? 'Editar promoción' : 'Crear promoción'}</h2><p>${p ? esc(p.nombre) : 'Llene los datos y mire a la par cómo queda.'}</p></header>
    <form class="pr-form" data-form="promo" novalidate>
      <section class="pr-campos">
        <label>Nombre<input type="text" name="nombre" maxlength="80" autocomplete="off" placeholder="Por ejemplo: San Valentín" value="${esc(v.nombre)}"></label>
        <label>Porcentaje de descuento<span class="pr-porc-campo"><input type="number" name="porcentaje" min="1" max="100" step="1" inputmode="numeric" placeholder="25" value="${esc(v.porcentaje)}"><span aria-hidden="true">%</span></span></label>
        <fieldset><legend>¿A qué se aplica?</legend>
          ${Object.entries(APLICA).map(([k, a]) => `<label class="pr-opcion"><input type="radio" name="aplica_a" value="${k}" ${v.aplica_a === k ? 'checked' : ''}><span>${a.nombre}</span></label>`).join('')}
        </fieldset>
        <div class="pr-fechas">
          <label>Desde<input type="date" name="desde" value="${esc(v.desde)}"></label>
          <label>Hasta<input type="date" name="hasta" value="${esc(v.hasta)}"></label>
        </div>
        <p class="ad-pista">Los dos días cuentan: empieza el primero y termina al final del último.</p>
        <label>Mensaje para las familias<textarea name="mensaje" rows="4" maxlength="500">${esc(v.mensaje)}</textarea></label>
        <button class="ad-enlace pr-sugerir" type="button" data-a="sugerirMensaje">Usar el mensaje sugerido</button>
      </section>
      <section class="pr-previa" data-previa>${vistaPrevia(v, lista)}</section>
      <div class="pr-pie">
        <p class="ad-error" role="alert"></p>
        <div class="ad-botones"><button class="btn ghost btn-chico" type="button" data-a="cerrarPromo">Cancelar</button><button class="btn btn-chico" type="submit">${icono('check')} ${p ? 'Guardar cambios' : 'Crear promoción'}</button></div>
      </div>
    </form>`;
}

/** Cómo va quedando: el aviso, el ejemplo con la matrícula y si las fechas sirven. */
export function vistaPrevia(p, lista) {
  const bien = porcentajeValido(p.porcentaje);
  const conMatricula = p.aplica_a !== 'mensualidad';
  const descuento = bien ? Math.round((MATRICULA * +p.porcentaje) / 100) : 0;
  const ordenadas = fechaValida(p.desde) && fechaValida(p.hasta) && p.hasta >= p.desde;
  const otras = ordenadas ? cruces(lista, p) : [];
  const notaFechas = !ordenadas ? ''
    : otras.length ? `<p class="vg-nota" role="status">Estas fechas se cruzan con ${esc(conCuales(otras))}. ${p.apagada ? 'Puede guardarla porque está apagada, pero así no va a poder encenderla.' : 'Cambie las fechas o apague la otra.'}</p>`
      : `<p class="ad-pista">Al guardarla queda: <span class="pr-estado ${estadoPromo(p)}">${ESTADOS_PROMO[estadoPromo(p)]}</span></p>`;
  return `
    <h3>Vista previa del aviso</h3>
    <div class="pr-aviso">
      <span class="pr-aviso-porc">${bien ? +p.porcentaje : '…'}%</span>
      <div><b>${esc(p.nombre?.trim() || 'Nombre de la promoción')}</b>
      <p>${esc(p.mensaje?.trim() || 'Aquí va el mensaje para las familias.')}</p>
      ${ordenadas ? `<small>Hasta el ${dia(p.hasta, { day: 'numeric', month: 'long', year: 'numeric' })}</small>` : ''}</div>
    </div>
    <h3>Ejemplo</h3>
    ${conMatricula ? `
    <dl class="pr-ejemplo">
      <div><dt>Matrícula</dt><dd>${crc(MATRICULA)}</dd></div>
      <div><dt>Descuento${bien ? ` (${+p.porcentaje}%)` : ''}</dt><dd>${bien ? `− ${crc(descuento)}` : '…'}</dd></div>
      <div class="total"><dt>Pagaría de matrícula</dt><dd>${bien ? crc(MATRICULA - descuento) : '…'}</dd></div>
    </dl>` : `<p class="ad-pista">La matrícula se sigue pagando completa: ${crc(MATRICULA)}.</p>`}
    ${p.aplica_a !== 'matricula' ? `<p class="ad-pista">${conMatricula ? 'También se rebaja' : 'Se rebaja'} ${bien ? `un ${+p.porcentaje}% de` : ''} la primera mensualidad. El monto depende del grupo, porque no todos cuestan lo mismo.</p>` : ''}
    ${notaFechas}`;
}

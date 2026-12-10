import { DIAS, GRUPOS } from './datos/grupos.js';
import { esc } from './formato.js';
import { ENCABEZADOS_OFICIAL, fechaCorta, filaOficial } from './oficial.js';

/*
 * Ayudas de los módulos: la vista "Por grupos" (Grupos ✓ y su Excel),
 * los filtros de más, los cupos por grupo y los avisos de cumpleaños y de edad.
 */

// ── fechas y edad (en Costa Rica) ─────────────────────────────────────────────────────────────
const hoyCR = () => {
  const [y, m, d] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' }).split('-').map(Number);
  return { y, m, d };
};
const nacimiento = (m) => {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(m.datos?.['Fecha de nacimiento'] ?? '');
  return r ? { y: +r[1], m: +r[2], d: +r[3] } : null;
};
/** Edad al día de hoy (igual que el formulario de matrícula). */
export function edad(m, hoy = hoyCR()) {
  const n = nacimiento(m);
  if (!n) return null;
  return hoy.y - n.y - (hoy.m < n.m || (hoy.m === n.m && hoy.d < n.d) ? 1 : 0);
}

const grupoDe = (m) => GRUPOS.find((g) => g.id === m.grupo);
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Avisos de una matrícula: cumpleaños en los próximos 7 días y edad que no calza con el grupo. */
export function avisos(m, hoy = hoyCR()) {
  const lista = [];
  const n = nacimiento(m);
  if (n) {
    const base = Date.UTC(hoy.y, hoy.m - 1, hoy.d);
    let cumple = Date.UTC(hoy.y, n.m - 1, n.d);
    if (cumple < base) cumple = Date.UTC(hoy.y + 1, n.m - 1, n.d);
    const faltan = Math.round((cumple - base) / 864e5);
    if (faltan <= 7) {
      const anos = new Date(cumple).getUTCFullYear() - n.y;
      lista.push({ tipo: 'cumple', texto: faltan === 0 ? `Cumple ${anos} hoy` : `Cumple ${anos} el ${n.d} ${MESES[n.m - 1]}` });
    }
  }
  const g = grupoDe(m);
  const e = edad(m, hoy);
  if (g && g.min != null && e != null && (e < g.min || e > g.max)) {
    lista.push({ tipo: 'edad', texto: `Tiene ${e} años; ${g.nombre} es para ${g.max >= 99 ? `${g.min} o más` : `${g.min}–${g.max}`}` });
  }
  return lista;
}

export const avisosHtml = (m) => avisos(m)
  .map((a) => `<span class="ad-aviso ${a.tipo}" title="${esc(a.texto)}">${a.tipo === 'cumple' ? '🎂' : '⚠'} ${esc(a.texto)}</span>`).join('');

// ── filtros de más ────────────────────────────────────────────────────────────────────────────
const empieza = (v, ...pre) => pre.some((p) => String(v ?? '').toLowerCase().startsWith(p));
export const FILTROS = {
  nueva: {
    nombre: 'Nueva o ya entrena', todas: 'Nuevas y las que ya entrenan',
    opciones: [['nueva', 'Nueva en competitiva'], ['ya', 'Ya entrena'], ['sin', 'Sin indicar'], ['na', 'Recreativa (no aplica)']],
    cumple: (m, v) => empieza(m.datos?.['Nueva o ya entrena'], { nueva: 'nueva', ya: 'ya entrena', sin: 'sin indicar', na: 'no aplica' }[v]),
  },
  grupal: {
    nombre: 'Interés en grupal', todas: 'Grupal: todas',
    opciones: [['si', 'Quiere grupal'], ['no', 'No quiere grupal']],
    cumple: (m, v) => m.modalidad === 'competitiva' && empieza(m.datos?.['Modalidad grupal'], ...(v === 'si' ? ['sí', 'si'] : ['no'])),
  },
  salud: {
    nombre: 'Salud', todas: 'Salud: todas',
    opciones: [['si', 'Con condición o lesión'], ['no', 'Sin condición ni lesión']],
    cumple: (m, v) => {
      const tiene = empieza(m.datos?.['Enfermedad o condición'], 'sí', 'si') || empieza(m.datos?.['Lesiones o quebraduras'], 'sí', 'si');
      return v === 'si' ? tiene : !tiene;
    },
  },
  fotos: {
    nombre: 'Fotos', todas: 'Fotos: todas',
    opciones: [['si', 'Autoriza fotos'], ['no', 'No autoriza fotos']],
    cumple: (m, v) => empieza(m.datos?.['Autoriza fotos'], ...(v === 'si' ? ['sí', 'si'] : ['no'])),
  },
};

/** ¿Pasa los filtros de más? filtro: { nueva, grupal, salud, fotos } ('' = todas). */
export const pasaFiltros = (m, filtro) => Object.entries(FILTROS).every(([k, f]) => !filtro[k] || f.cumple(m, filtro[k]));

/** La búsqueda por cédula, con o sin guiones ni espacios. */
export function cedulaCoincide(m, q) {
  const qd = String(q).replace(/[\s-]/g, '');
  return /^\d{3,}$/.test(qd) && String(m.datos?.['Cédula'] ?? '').replace(/\D/g, '').includes(qd);
}

// ── grupos: orden, colores, horario y cupos ───────────────────────────────────────────────────
/** Color de la franja según la familia del grupo (paleta de Meraki). */
export function tono(g) {
  if (!g) return { clase: 'tono-morado', franja: 'DDDBDB', fila: 'F2F2F2' };
  if (g.cod === 'BG') return { clase: 'tono-lila', franja: 'BC9BC7', fila: 'F1EAF4' };
  if (g.modalidad === 'recreativa') return { clase: 'tono-menta', franja: '9BD1C8', fila: 'E3F2EF' };
  if (g.ingreso === false) return { clase: 'tono-turquesa', franja: '50BBB8', fila: 'F2F2F2' };
  return { clase: 'tono-lima', franja: 'C3D86F', fila: 'EEF4D4' };
}

const diasCortos = (dias) => {
  const n = dias.map((d) => DIAS[d][1]);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0];
};
/** "Lun 6:30 – 7:30 pm" o "Mar y Jue 6:00 – 8:20 pm · Sáb 12:30 – 2:30 pm". */
export const horarioGrupo = (g) => (g.tramos
  ? g.tramos.map((t) => `${diasCortos(t.dias)} ${t.hora}`).join(' · ')
  : `${diasCortos(g.dias)}${g.o ? ' (uno o ambos)' : ''} ${g.hora}`);
export const edadesGrupo = (g) => (g.min == null ? 'según nivel' : g.max >= 99 ? `${g.min} años o más` : `${g.min}–${g.max} años`);

/** Matriculadas (sin las anuladas) por id de grupo, contando todas las matrículas. */
export function ocupacion(todas) {
  const c = {};
  for (const m of todas) if (m.estado !== 'anulada') c[m.grupo] = (c[m.grupo] ?? 0) + 1;
  return c;
}

const porEdad = (a, b) => { // de la más pequeña (nació después) a la mayor; sin fecha, al final
  const fa = a.datos?.['Fecha de nacimiento'] ?? '';
  const fb = b.datos?.['Fecha de nacimiento'] ?? '';
  if (!fa || !fb) return fa ? -1 : fb ? 1 : 0;
  return fb.localeCompare(fa) || String(a.atleta).localeCompare(String(b.atleta), 'es');
};

/** Secciones de una sede en el orden de grupos.js: [{ g, id, matriculas }]; los grupos sin datos van al final. */
export function secciones(lista, sede) {
  const deSede = lista.filter((m) => m.sede === sede);
  const conocidas = GRUPOS.filter((g) => g.sede === sede)
    .map((g) => ({ g, id: g.id, matriculas: deSede.filter((m) => m.grupo === g.id).sort(porEdad) }));
  const otras = [...new Set(deSede.filter((m) => !grupoDe(m) || grupoDe(m).sede !== sede).map((m) => m.grupo))]
    .map((id) => ({ g: null, id, matriculas: deSede.filter((m) => m.grupo === id).sort(porEdad) }));
  return [...conocidas, ...otras];
}

/** Las sedes en el orden de grupos.js (las que no estén ahí, al final). */
export function ordenSedes(ids) {
  const orden = [...new Set(GRUPOS.map((g) => g.sede))];
  return [...new Set(ids)].sort((a, b) => (orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99));
}

/** Para "Por grupos": sin las anuladas, salvo que se esté filtrando justo por anuladas. */
export const paraGrupos = (lista, filtroEstado) => (filtroEstado === 'anulada' ? lista : lista.filter((m) => m.estado !== 'anulada'));

// ── la vista en la página ─────────────────────────────────────────────────────────────────────
/**
 * El HTML de "Por grupos". lista: las matrículas filtradas; todas: todas (para los cupos);
 * sedes: las sedes a mostrar; nombreSede(id); estados: { id: { nombre } }.
 */
export function vistaGrupos({ lista, todas, sedes, nombreSede, estados, solo = '' }) {
  const ocup = ocupacion(todas);
  return sedes.map((sede) => {
    const secs = secciones(lista, sede);
    // las tarjetas de cupo se tocan para ver solo ese grupo (las demás se ponen en gris)
    const cupos = GRUPOS.filter((g) => g.sede === sede).map((g, i) => {
      const n = ocup[g.id] ?? 0;
      const elegido = solo === g.id;
      return `<button type="button" class="ad-cupo ${tono(g).clase} ${n >= g.cupo ? 'lleno' : ''} ${elegido ? 'elegido' : ''} ${solo && !elegido ? 'apagado' : ''}"
        data-a="grupoSolo" data-grupo="${esc(g.id)}" aria-pressed="${elegido}" style="--i:${i}" title="${esc(g.nombre)}: ${n} matriculadas de ${g.cupo} cupos${elegido ? ' · toque otra vez para ver todos' : ' · toque para ver solo este grupo'}">
        <b>${esc(g.cod === 'BG' ? g.nombre.replace('Baby gimnasia', 'Baby') : g.nombre)}</b><span>${n} / ${g.cupo}</span></button>`;
    }).join('');
    const llenas = secs.filter((s) => (solo ? s.id === solo : s.matriculas.length));
    const n = llenas.reduce((s, x) => s + x.matriculas.length, 0);
    return `
    <section class="ad-sede-grupos">
      <h2>${esc(nombreSede(sede))} <small>${n} atleta${n === 1 ? '' : 's'}${solo ? ' en este grupo' : ''}</small></h2>
      <p class="ad-pista">${solo ? 'Viendo solo un grupo. Toque la tarjeta otra vez para ver todos.' : 'Toque un grupo para ver solo ese.'}</p>
      <div class="ad-cupos" aria-label="Cupos por grupo (matriculadas / cupo, sin contar anuladas)">${cupos}</div>
      ${llenas.length && llenas.some((s) => s.matriculas.length) ? llenas.map(({ g, id, matriculas }) => `
      <section class="ad-seccion ${tono(g).clase}">
        <header>
          <b>${esc(g?.nombre ?? matriculas[0].datos?.Grupo ?? id)}</b>
          <span>${g ? `${esc(horarioGrupo(g))} · ${esc(edadesGrupo(g))}` : 'Grupo que ya no está en grupos.js'}</span>
          ${g ? `<span class="ad-cuenta ${(ocup[g.id] ?? 0) >= g.cupo ? 'lleno' : ''}">${ocup[g.id] ?? 0} / ${g.cupo}</span>` : ''}
        </header>
        <div class="ad-tabla-caja"><table class="ad-tabla">
          <thead><tr><th>Atleta</th><th>Nacimiento</th><th>Días</th><th>Nueva o ya entrena</th><th>Contacto</th><th>Avisos</th><th>Pago</th></tr></thead>
          <tbody>${matriculas.map((m) => {
            const d = m.datos ?? {};
            const quien = d['Mamá'] ? ['Mamá', d['Mamá'], d['Teléfono mamá']] : d['Papá'] ? ['Papá', d['Papá'], d['Teléfono papá']] : [d['Encargado(a)'] ? 'Encargado(a)' : '', d['Encargado(a)'], d['Teléfono encargado(a)']];
            const salud = [d['Enfermedad o condición'], d['Lesiones o quebraduras']].filter((v) => empieza(v, 'sí', 'si'));
            return `
            <tr class="${m.estado}" data-a="abrir" data-id="${esc(m.id)}" tabindex="0">
              <td><b>${esc(m.atleta)}</b><small>${esc(d['Cédula'] ?? '')}</small></td>
              <td>${esc(fechaCorta(d['Fecha de nacimiento']))}<small>${edad(m) ?? ''} años</small></td>
              <td>${esc(d['Días'] ?? '')}</td>
              <td>${esc(d['Nueva o ya entrena'] ?? '')}</td>
              <td>${esc(quien[1] ?? '')}<small>${esc(quien[2] ?? '')}</small></td>
              <td>${avisosHtml(m)}${salud.map((s) => `<span class="ad-aviso salud" title="${esc(s)}">✚ ${esc(s.replace(/^sí:\s*/i, ''))}</span>`).join('')}</td>
              <td><span class="ad-estado ${m.estado}">${esc(estados[m.estado].nombre)}</span></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
      </section>`).join('') : `<p class="ad-vacio">${solo ? 'Este grupo todavía no tiene matrículas con el pago confirmado.' : 'Ninguna matrícula en esta sede con estos filtros.'}</p>`}
    </section>`;
  }).join('');
}

// ── el Excel "Por grupos" ─────────────────────────────────────────────────────────────────────
// Las columnas de la hoja oficial menos marca temporal, correo, reglamento y responsable (0 a 3), y cinco más.
const QUITAR = 4;
export const ENCABEZADOS_GRUPOS = [...ENCABEZADOS_OFICIAL.slice(QUITAR), 'Días', 'Horario', 'Nueva o ya entrena', 'Estado del pago', 'Nota'];

/**
 * Una hoja por sede: franja de color por grupo, atletas de la más pequeña a la mayor, TOTAL al final.
 * lista: lo que se descarga; todas: todas las matrículas (para los cupos).
 */
export function hojasPorGrupos(lista, todas, nombreSede, estados) {
  const ocup = ocupacion(todas);
  return ordenSedes(lista.map((m) => m.sede)).map((sede) => {
    const filas = [ENCABEZADOS_GRUPOS];
    const estilos = {};
    let total = 0;
    for (const { g, id, matriculas } of secciones(lista, sede)) {
      if (!matriculas.length) continue;
      const t = tono(g);
      const titulo = g
        ? `${g.nombre.toUpperCase()}  ·  ${horarioGrupo(g)}  ·  ${edadesGrupo(g)}  ·  ${ocup[g.id] ?? 0} / ${g.cupo}`
        : `${String(matriculas[0].datos?.Grupo ?? id).toUpperCase()}  ·  ${matriculas.length}`;
      estilos[filas.length] = { relleno: t.franja, negrita: true, combinar: true };
      filas.push([titulo]);
      for (const m of matriculas) {
        const d = m.datos ?? {};
        estilos[filas.length] = { relleno: t.fila };
        filas.push([...filaOficial(m).slice(QUITAR), d['Días'] ?? '', d.Horario ?? '', d['Nueva o ya entrena'] ?? '', estados[m.estado].nombre, m.nota ?? '']);
      }
      total += matriculas.length;
    }
    estilos[filas.length] = { relleno: 'DDDBDB', negrita: true };
    filas.push(['TOTAL:', total]);
    return { nombre: nombreSede(lista.find((m) => m.sede === sede)), filas, estilos, filtros: false };
  });
}

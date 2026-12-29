import { esc } from './formato.js';

/*
 * Gráficos del inicio, en SVG/HTML hechos a mano (sin librerías). Colores revisados con el validador
 * de paletas (contraste y daltonismo); cada color va siempre con su nombre escrito al lado y las
 * anuladas llevan además rayas o línea punteada (no solo color).
 *   Estados:   Por revisar #F2922B · Pago confirmado #1FA89F · Anuladas #7A7475 (punteada)
 *   Modalidad: Recreativa #A2B81B (lima) · Competitiva #7B4BB0 (morado), los de los logos de sede
 * Los números van siempre en tinta de texto, nunca en el color de la serie.
 */
export const COLOR_ESTADO = { pendiente: '#F2922B', confirmada: '#1FA89F', anulada: '#7A7475' };
export const COLOR_MODALIDAD = { recreativa: '#A2B81B', competitiva: '#7B4BB0' };
export const ORDEN_ESTADOS = ['pendiente', 'confirmada', 'anulada'];
const UNA_SERIE = '#5E348B';

const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);
const plural = (n, s, p = `${s}s`) => `${n} ${n === 1 ? s : p}`;

/** Número que sube de 0 a su valor al entrar (main.js lo anima; sin movimiento queda el valor). */
export const cifra = (n) => `<span class="gr-num" data-hasta="${n}">${n}</span>`;

/** Tope "redondo" del eje y. */
const topeDe = (max) => (max <= 4 ? 4 : max <= 10 ? Math.ceil(max / 2) * 2 : Math.ceil(max / 5) * 5);

/** Curva suave que no se pasa de los puntos (monótona, como d3.curveMonotoneX). */
function curva(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  const n = pts.length;
  const d = [];
  const m = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let p = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (pts[i + 1][0] - pts[i][0]) / 3;
    p += ` C${pts[i][0] + h},${pts[i][1] + m[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - m[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return p;
}

// ── matrículas en el tiempo (líneas con área, una por estado) ────────────────────────────────────
/**
 * puntos: [{ etiqueta, largo, pendiente, confirmada, anulada }]; serie: '' (las tres) o un estado;
 * nombres: { estado: 'Por revisar'… }. Se estira al ancho (las líneas no se deforman: non-scaling-stroke).
 */
export function lineas(puntos, serie, nombres) {
  const W = 600, H = 220;
  const visibles = serie ? [serie] : ORDEN_ESTADOS;
  const tope = topeDe(Math.max(1, ...puntos.flatMap((p) => visibles.map((k) => p[k]))));
  const x = (i) => (puntos.length < 2 ? W / 2 : (i / (puntos.length - 1)) * W);
  const y = (v) => H - (v / tope) * (H - 8);
  const capas = [...visibles].reverse().map((k) => {
    const pts = puntos.map((p, i) => [+x(i).toFixed(1), +y(p[k]).toFixed(1)]);
    const linea = curva(pts);
    return `
      <path class="gr-area" d="${linea} L${W},${H} L0,${H} Z" fill="url(#gr-deg-${k})"/>
      <path class="gr-trazo ${k}" d="${linea}" pathLength="1" fill="none" stroke="${COLOR_ESTADO[k]}" stroke-width="${k === 'anulada' ? 2 : 3}" ${k === 'anulada' ? 'stroke-dasharray="6 5"' : ''} vector-effect="non-scaling-stroke"/>`;
  }).join('');
  const grad = ORDEN_ESTADOS.map((k) => `
    <linearGradient id="gr-deg-${k}" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="${COLOR_ESTADO[k]}" stop-opacity="${serie ? '.42' : '.26'}"/>
      <stop offset="1" stop-color="${COLOR_ESTADO[k]}" stop-opacity="0"/>
    </linearGradient>`).join('');
  const cada = Math.max(1, Math.ceil(puntos.length / 7));
  const etiquetas = puntos.map((p, i) => ((puntos.length - 1 - i) % cada === 0 ? `<span style="left:${(x(i) / W) * 100}%">${esc(p.etiqueta)}</span>` : '')).join('');
  const zonas = puntos.map((p) => {
    const txt = `${p.largo}: ${visibles.map((k) => `${p[k]} ${nombres[k].toLowerCase()}`).join(' · ')}`;
    return `<span class="gr-zona" data-tip="${esc(txt)}" tabindex="-1"></span>`;
  }).join('');
  const lineasY = [0, .5, 1].map((f) => `<div class="gr-linea" style="bottom:${f * (H - 8) / H * 100}%"><span>${Math.round(tope * f)}</span></div>`).join('');
  return `
    <div class="gr-tiempo">
      <div class="gr-lienzo">
        ${lineasY}
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs>${grad}</defs>${capas}</svg>
        <div class="gr-zonas" style="--n:${puntos.length}">${zonas}</div>
      </div>
      <div class="gr-ejex" aria-hidden="true">${etiquetas}</div>
    </div>
    <p class="sr">${esc(puntos.map((p) => `${p.largo}: ${visibles.map((k) => `${p[k]} ${nombres[k].toLowerCase()}`).join(', ')}`).join('. '))}</p>`;
}

// ── la dona ─────────────────────────────────────────────────────────────────────────────────────
/** Dona de los tres estados; tocar una parte (o su botón de abajo) muestra solo ese estado en las líneas. */
export function dona(c, serie, nombres) {
  const R = 46, C = 2 * Math.PI * R, GAP = c.total ? 2.2 : 0;
  let inicio = 0;
  const partes = ORDEN_ESTADOS.filter((k) => c[k]).map((k, i) => {
    const largo = (c[k] / c.total) * C;
    const p = `
      <circle class="gr-parte ${k} ${serie && serie !== k ? 'apagada' : ''}" r="${R}" cx="60" cy="60" fill="none" stroke="${k === 'anulada' ? 'url(#gr-rayas)' : COLOR_ESTADO[k]}"
        stroke-width="${serie === k ? 18 : 14}" stroke-dasharray="${Math.max(0.1, largo - GAP)} ${C}" stroke-dashoffset="${-inicio}" style="--largo:${Math.max(0.1, largo - GAP)};--c:${C};--i:${i}"
        data-a="serie" data-serie="${k}" data-tip="${esc(`${nombres[k]}: ${c[k]} (${pct(c[k], c.total)} %)`)}"/>`;
    inicio += largo;
    return p;
  }).join('');
  const centro = serie ? [c[serie], nombres[serie]] : [c.total, 'Matrículas'];
  const botones = ORDEN_ESTADOS.map((k) => `
    <button type="button" class="gr-boton ${k} ${serie === k ? 'activo' : ''} ${serie && serie !== k ? 'apagado' : ''}" data-a="serie" data-serie="${k}" aria-pressed="${serie === k}">
      <b>${cifra(c[k])}</b><span><i aria-hidden="true"></i>${esc(nombres[k])}</span><small>${pct(c[k], c.total)} %</small>
    </button>`).join('');
  return `
    <div class="gr-dona">
      <svg viewBox="0 0 120 120" role="img" aria-label="${esc(ORDEN_ESTADOS.map((k) => `${nombres[k]} ${c[k]}`).join(', '))}">
        <defs><pattern id="gr-rayas" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="${COLOR_ESTADO.anulada}"/><line x1="0" y1="0" x2="0" y2="5" stroke="#fff" stroke-width="1.8"/></pattern></defs>
        <circle r="${R}" cx="60" cy="60" fill="none" stroke="var(--gris-claro)" stroke-width="14"/>
        <g transform="rotate(-90 60 60)">${partes}</g>
      </svg>
      <div class="gr-dona-centro"><b>${cifra(centro[0])}</b><span>${esc(centro[1])}</span>${serie ? '<small>Toque otra vez para ver todas</small>' : ''}</div>
    </div>
    <div class="gr-botones">${botones}</div>`;
}

// ── matrículas por día ─────────────────────────────────────────────────────────────────────────
/** Columnas de los últimos días; cada una se toca para ver quiénes se matricularon. serie: [{ clave, n, hoy, corto, largo }]. */
export function porDia(serie, abierto) {
  const max = Math.max(1, ...serie.map((d) => d.n));
  const tope = topeDe(max);
  const lineasY = [0, .5, 1].map((f) => `<div class="gr-linea" style="bottom:${f * 100}%"><span>${Math.round(tope * f)}</span></div>`).join('');
  const cols = serie.map((d, i) => `
    <button type="button" class="gr-col ${d.hoy ? 'hoy' : ''} ${abierto === d.clave ? 'abierta' : ''}" data-a="dia" data-dia="${d.clave}" ${d.n ? '' : 'disabled'}
      data-tip="${esc(`${d.largo}: ${plural(d.n, 'matrícula')}${d.n ? ' · toque para ver' : ''}`)}" aria-label="${esc(`${d.largo}: ${plural(d.n, 'matrícula')}`)}">
      <span class="gr-col-barra" style="height:${(d.n / tope) * 100}%; --i:${i}; background:${UNA_SERIE}"></span>
      <small>${(serie.length - 1 - i) % 4 === 0 ? esc(d.corto) : ''}</small>
    </button>`).join('');
  return `<div class="gr-columnas">${lineasY}<div class="gr-cols">${cols}</div></div>`;
}

// ── sede × modalidad ───────────────────────────────────────────────────────────────────────────
/** Una barra por sede partida en recreativa y competitiva. filas: [{ sede, nombre, logo, recreativa, competitiva }]. */
export function sedesModalidad(filas) {
  const max = Math.max(1, ...filas.map((f) => f.recreativa + f.competitiva));
  const leyenda = Object.entries({ recreativa: 'Recreativa', competitiva: 'Competitiva' })
    .map(([k, t]) => `<span><i style="background:${COLOR_MODALIDAD[k]}"></i>${t}</span>`).join('');
  return `
    <div class="gr-leyenda">${leyenda}</div>
    <div class="gr-sedes">${filas.map((f, i) => {
      const total = f.recreativa + f.competitiva;
      const seg = (k) => (f[k] ? `<span class="gr-seg" style="flex:${f[k]}; background:${COLOR_MODALIDAD[k]}" data-tip="${esc(`${f.nombre} · ${k === 'recreativa' ? 'Recreativa' : 'Competitiva'}: ${f[k]}`)}"><em>${f[k]}</em></span>` : '');
      return `
      <a class="gr-sede" href="#/filtrar/sede?sede=${esc(f.sede)}" style="--i:${i}">
        <img src="assets/img/${f.logo}" alt="" width="40" height="58" decoding="async">
        <span class="gr-sede-nombre"><b>${esc(f.nombre)}</b><small>${plural(total, 'atleta')}</small></span>
        <span class="gr-pista" style="--ancho:${(total / max) * 100}%">${seg('recreativa')}${seg('competitiva')}</span>
      </a>`;
    }).join('')}</div>`;
}

// ── cupos por grupo ────────────────────────────────────────────────────────────────────────────
/** Cupos de los grupos de una sede: barra de matriculadas sobre el cupo. grupos: [{ id, nombre, modalidad, n, cupo }]. */
export function cupos(grupos) {
  return `<ul class="gr-cupos">${grupos.map((g, i) => {
    const lleno = g.n >= g.cupo;
    return `
    <li><button type="button" class="gr-cupo-fila" data-a="cupoGrupo" data-grupo="${esc(g.id)}" data-tip="${esc(`${g.nombre}: ${g.n} de ${g.cupo} cupos${lleno ? ' (lleno)' : ` (quedan ${g.cupo - g.n})`} · toque para ver el grupo`)}">
      <span class="gr-cupo-nombre">${esc(g.nombre)}</span>
      <span class="gr-cupo-pista"><span style="width:${g.cupo ? Math.min(100, (g.n / g.cupo) * 100) : 100}%; --i:${i}; background:${COLOR_MODALIDAD[g.modalidad] ?? UNA_SERIE}"></span></span>
      <span class="gr-cupo-n ${lleno ? 'lleno' : ''}">${lleno ? '● Lleno' : `${g.n} / ${g.cupo}`}</span>
    </button></li>`;
  }).join('')}</ul>`;
}

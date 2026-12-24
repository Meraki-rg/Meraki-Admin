import { GRUPOS } from './datos/grupos.js';

/*
 * El "Excel oficial": igual a la hoja «INSCRIPCION OFICIAL» que llenaba el formulario de Google.
 * Las mismas 20 columnas y los mismos formatos, y al final las nuevas del formulario 2027 (nacionalidad,
 * documento, dirección, sangre, mano y centro educativo). Una hoja por sede, de la matrícula más vieja a la
 * más nueva, sin las anuladas.
 */

// las columnas nuevas del formulario 2027, con el mismo nombre que manda la página de matrícula
const NUEVAS = ['Nacionalidad', 'Tipo de documento', 'Dirección', 'Tipo de sangre', 'Mano predominante', 'Centro educativo'];

export const ENCABEZADOS_OFICIAL = [
  'Marca temporal',
  'Dirección de correo electrónico',
  'He leído y comprendido el reglamento de la Academia de Gimnasia Rítmica Meraki y con seguridad puedo indicar que:',
  'Nombre completo y número de cédula de la persona que completa el formulario:',
  'Modalidad:',
  'Grupo en que desea matricular: (Para los grupos que tienen * las atletas deben ser previamente niveladas por la entrenadora.)',
  'Si escogieron modalidad competitiva, indíquenos si desea que la atleta sea tomada en cuenta para la modalidad grupal: (Esto solo indica el interés de la atleta en participar, no asegura su participación en esta modalidad.)',
  'Nombre completo:',
  'Fecha de nacimiento: 00/00/0000',
  'Número de cédula: Sin guiones',
  'Padece de alguna enfermedad o condición? SI / NO. Indique cuál, si toma medicamento o debe tener alguna precaución durante el entrenamiento.',
  'Ha sufrido lesiones o quebraduras? Si/No. Indique cuáles.',
  'Nombre de la madre:',
  'Número de teléfono: (madre)',
  'Nombre del padre:',
  'Número de teléfono: (padre)',
  'Nombre de encargado: (Solamente si es distinto a la madre o padre)',
  'Parentesco con la atleta:',
  'Número de teléfono: (encargado)',
  'Indicar cual o cuales números de teléfono agregar al chat de WhatsApp de la academia:',
  'Columna 20', // sin título en Google: ahí va la autorización de fotos
  // lo nuevo del formulario 2027 (no estaba en el de Google): va al final para no mover las 20 de siempre
  ...NUEVAS,
];

// Los compromisos que aceptan las familias en el formulario 2027 (Matricula-Meraki/js/data/contenido.js,
// formulario.reglamento.compromisos). En la matrícula solo se guarda si los aceptó todos.
const COMPROMISOS = [
  'Tengo claras las fechas estipuladas para el pago de la mensualidad.',
  'Me queda claro que los días feriados no hay clase, y las fechas de salida y entrada de vacaciones.',
  'Soy consciente de cómo debe ir la atleta a sus clases y qué debe llevar.',
  'Me comprometo a llevar a la atleta a tiempo y sin falta a sus entrenamientos.',
  'Leí y comprendí el Reglamento Meraki 2027, que incluye las normas de ética y convivencia, y soy consciente de que si lo incumplimos no podremos asistir más a la academia.',
];

const WHATSAPP = { 'Mamá': 'Madre', 'Papá': 'Padre', 'Encargado(a)': 'Encargado' };

const partesCR = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Costa_Rica', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** "15/1/2026 12:33:24", en hora de Costa Rica (como la marca temporal de Google). */
export function marcaTemporal(iso) {
  const p = Object.fromEntries(partesCR.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${p.day}/${p.month}/${p.year} ${Number(p.hour)}:${p.minute}:${p.second}`;
}

/** 'AAAA-MM-DD' → 'd/m/aaaa'. Si no viene así, lo deja como está. */
export function fechaCorta(v) {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? ''));
  return r ? `${Number(r[3])}/${Number(r[2])}/${r[1]}` : String(v ?? '');
}

/** "(6-9 años)", "(9+ años)" o '' si el grupo va según nivel. */
function edades(g) {
  if (!g || g.min == null) return '';
  return g.max >= 99 ? `(${g.min}+ años)` : `(${g.min}-${g.max} años)`;
}

/** "Recreativo 1 (6-9 años) / Lunes"; los niveles que asigna la entrenadora: "Nivel 3 y 4 *". */
export function grupoOficial(m) {
  const d = m.datos ?? {};
  const g = GRUPOS.find((x) => x.id === m.grupo);
  const nombre = g?.nombre ?? d.Grupo ?? m.grupo ?? '';
  if (g?.ingreso === false) return `${nombre} *`;
  const dias = d['Días'] ? ` / ${d['Días']}` : '';
  return `${[nombre, edades(g)].filter(Boolean).join(' ')}${dias}`;
}

/** Una fila de la hoja oficial, en el orden de ENCABEZADOS_OFICIAL. */
export function filaOficial(m) {
  const d = m.datos ?? {};
  const fotos = String(d['Autoriza fotos'] ?? '');
  // 1 o 2 personas por atleta: "Mamá: Ana (8888-8888); Papá: Luis (7777-7777)" → "Madre, Padre"
  const quienWhats = String(d['Grupo de WhatsApp'] ?? '').split(';').map((p) => p.split(':')[0].trim()).filter(Boolean)
    .map((w) => WHATSAPP[w] ?? w).join(', ');
  return [
    marcaTemporal(m.creada_en),
    d.Correo ?? m.correo ?? '',
    d['Acepta el reglamento'] === 'Sí' ? COMPROMISOS.join(', ') : '',
    [d['Llena la matrícula'], d['Cédula de quien llena']].filter(Boolean).join(' '),
    d.Modalidad ?? m.modalidad ?? '',
    grupoOficial(m),
    m.modalidad === 'competitiva' ? (d['Modalidad grupal'] ?? '') : 'NO APLICA',
    d.Atleta ?? m.atleta ?? '',
    fechaCorta(d['Fecha de nacimiento']),
    String(d['Cédula'] ?? '').replace(/[\s-]/g, ''),
    d['Enfermedad o condición'] ?? '',
    d['Lesiones o quebraduras'] ?? '',
    d['Mamá'] ?? '',
    d['Teléfono mamá'] ?? '',
    d['Papá'] ?? '',
    d['Teléfono papá'] ?? '',
    d['Encargado(a)'] ?? '',
    d.Parentesco ?? '',
    d['Teléfono encargado(a)'] ?? '',
    quienWhats,
    /^s[ií]/i.test(fotos) ? 'Si doy consentimiento.' : /^no/i.test(fotos) ? 'No doy consentimiento.' : fotos,
    ...NUEVAS.map((k) => d[k] ?? ''),
  ];
}

/**
 * Las hojas del Excel oficial: una por sede (en el orden de grupos.js), sin las anuladas, de la más
 * vieja a la más nueva. nombreSede(m) da el nombre que se ve en la pestaña.
 */
export function hojasOficiales(matriculas, nombreSede) {
  const vivas = matriculas.filter((m) => m.estado !== 'anulada')
    .sort((a, b) => new Date(a.creada_en) - new Date(b.creada_en) || (a.hermana_n ?? 1) - (b.hermana_n ?? 1));
  const ordenSede = [...new Set(GRUPOS.map((g) => g.sede))];
  const sedes = [...new Set(vivas.map((m) => m.sede))]
    .sort((a, b) => (ordenSede.indexOf(a) + 1 || 99) - (ordenSede.indexOf(b) + 1 || 99));
  return sedes.map((s) => {
    const deSede = vivas.filter((m) => m.sede === s);
    return { nombre: nombreSede(deSede[0]), filas: [ENCABEZADOS_OFICIAL, ...deSede.map(filaOficial)] };
  });
}

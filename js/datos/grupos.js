// COPIA de Matricula-Meraki/js/data/grupos.js (commit 05614cf). Si allá cambian los grupos, copie el archivo de nuevo.
// La página de administración la usa para el nombre del grupo en el Excel, el orden de "Por grupos" y los cupos.

// Grupos 2027 por sede y modalidad (de los Excel «MERAKI HORARIO N 2027» y «MERAKI HORARIO SR 2027»).
// Precios en colones, SIN I.V.A.
//
// Campos:
//   min / max   edades (max: 99 = "en adelante"; null = según nivel)
//   dias        días en que hay clase: 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab'
//   hora        hora de la clase (si todos los días tienen la misma)
//   tramos      [{ dias, hora }] cuando cada día tiene una hora distinta
//   o: true     se escoge uno o ambos días ("miércoles y/o viernes")
//   precio      mensualidad (si hay varias, la más baja)
//   precios     [[etiqueta, monto]] cuando la mensualidad depende de los días
//   horas       horas de entrenamiento a la semana, como las dice la academia (texto de ayuda)
//   cod         código del grupo para el detalle del SINPE (BG, R1…R4, PN, N1, N2, N23, N34, N4, N58)
//   ingreso     false = no es para atletas nuevas: es el nivel que la entrenadora ya le asignó.
//               Las nuevas en competitiva empiezan en Pre Nivel (6 y 7 años) o Nivel 1 (8 años o más).
//   cupo        cupo máximo; el que vale es el de la base de datos (módulo Cupos), este se reemplaza al cargar
export const GRUPOS = [
  // ── Naranjo · Recreativa ────────────────────────────────────────────────
  { id: 'nar-bg-1', cod: 'BG', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Baby gimnasia 1', min: 3,  max: 5,  dias: ['lun'], hora: '4:30 – 5:30 pm',   precio: 20000, cupo: 15, ocup: 0 },
  { id: 'nar-bg-2', cod: 'BG', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Baby gimnasia 2', min: 3,  max: 5,  dias: ['sab'], hora: '8:30 – 9:30 am',   precio: 20000, cupo: 15, ocup: 0 },
  { id: 'nar-r1',   cod: 'R1', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Recreativo 1',    min: 6,  max: 9,  dias: ['lun'], hora: '6:30 – 7:30 pm',   precio: 16000, cupo: 15, ocup: 0 },
  { id: 'nar-r2',   cod: 'R2', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Recreativo 2',    min: 10, max: 15, dias: ['lun'], hora: '7:30 – 8:30 pm',   precio: 16000, cupo: 15, ocup: 0 },
  { id: 'nar-r3',   cod: 'R3', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Recreativo 3',    min: 6,  max: 9,  dias: ['sab'], hora: '9:30 – 10:30 am',  precio: 16000, cupo: 15, ocup: 0 },
  { id: 'nar-r4',   cod: 'R4', sede: 'naranjo', modalidad: 'recreativa', nombre: 'Recreativo 4',    min: 10, max: 15, dias: ['sab'], hora: '10:30 – 11:30 am', precio: 16000, cupo: 15, ocup: 0 },

  // ── Naranjo · Competitiva ───────────────────────────────────────────────
  { id: 'nar-pn', cod: 'PN', sede: 'naranjo', modalidad: 'competitiva', nombre: 'Pre Nivel', min: 6, max: 7, dias: ['lun'], hora: '5:30 – 6:30 pm', horas: '1 hora a la semana', precio: 20000, cupo: 15, ocup: 0 },
  { id: 'nar-n1', cod: 'N1', sede: 'naranjo', modalidad: 'competitiva', nombre: 'Nivel 1', min: 8, max: 15, dias: ['mie', 'vie'], o: true, hora: '5:30 – 7:00 pm', horas: '1 hora y media por día',
    precio: 22000, precios: [['1 día', 22000], ['2 días', 28000]], cupo: 15, ocup: 0 },
  { id: 'nar-n2', cod: 'N2', sede: 'naranjo', modalidad: 'competitiva', nombre: 'Nivel 2', min: null, max: null, dias: ['mie', 'vie'], hora: '7:00 – 8:20 pm', horas: '3 horas a la semana', precio: 28000, ingreso: false, cupo: 15, ocup: 0 },
  { id: 'nar-n3-4', cod: 'N34', sede: 'naranjo', modalidad: 'competitiva', nombre: 'Nivel 3 y 4', min: null, max: null, dias: ['mar', 'jue', 'sab'],
    tramos: [{ dias: ['mar', 'jue'], hora: '6:00 – 8:20 pm' }, { dias: ['sab'], hora: '12:30 – 2:30 pm' }], horas: '7 horas a la semana disponibles (mínimo 5)', precio: 35000, ingreso: false, cupo: 15, ocup: 0 },
  { id: 'nar-n5-8', cod: 'N58', sede: 'naranjo', modalidad: 'competitiva', nombre: 'Nivel 5 a 8', min: null, max: null, dias: ['mar', 'mie', 'jue', 'vie', 'sab'],
    tramos: [{ dias: ['mar', 'jue'], hora: '2:30 – 6:00 pm' }, { dias: ['mie', 'vie'], hora: '2:30 – 5:30 pm' }, { dias: ['sab'], hora: '12:30 – 2:30 pm' }],
    horas: '15 horas a la semana disponibles (mínimo 10). Atletas seleccionadas', precio: 45000, ingreso: false, cupo: 15, ocup: 0 },

  // ── San Ramón · Recreativa ──────────────────────────────────────────────
  { id: 'sr-bg-1', cod: 'BG', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Baby gimnasia 1', min: 3, max: 4,  dias: ['lun'], hora: '4:30 – 5:30 pm',   precio: 18000, cupo: 8, ocup: 0 },
  { id: 'sr-bg-2', cod: 'BG', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Baby gimnasia 2', min: 3, max: 4,  dias: ['sab'], hora: '8:00 – 9:00 am',   precio: 18000, cupo: 8, ocup: 0 },
  { id: 'sr-r1',   cod: 'R1', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Recreativo 1',    min: 5, max: 8,  dias: ['lun'], hora: '5:30 – 6:30 pm',   precio: 15000, cupo: 12, ocup: 0 },
  { id: 'sr-r2',   cod: 'R2', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Recreativo 2',    min: 9, max: 15, dias: ['lun'], hora: '6:30 – 7:30 pm',   precio: 15000, cupo: 15, ocup: 0 },
  { id: 'sr-r3',   cod: 'R3', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Recreativo 3',    min: 5, max: 8,  dias: ['sab'], hora: '9:00 – 10:00 am',  precio: 15000, cupo: 12, ocup: 0 },
  { id: 'sr-r4',   cod: 'R4', sede: 'san-ramon', modalidad: 'recreativa', nombre: 'Recreativo 4',    min: 9, max: 15, dias: ['sab'], hora: '10:00 – 11:00 am', precio: 15000, cupo: 15, ocup: 0 },

  // ── San Ramón · Competitiva ─────────────────────────────────────────────
  { id: 'sr-pn', cod: 'PN', sede: 'san-ramon', modalidad: 'competitiva', nombre: 'Pre Nivel', min: 6, max: 7, dias: ['mar'], hora: '5:30 – 7:00 pm', horas: '1 hora y media a la semana', precio: 20000, cupo: 10, ocup: 0 },
  { id: 'sr-n1', cod: 'N1', sede: 'san-ramon', modalidad: 'competitiva', nombre: 'Nivel 1', min: 8, max: 99, dias: ['jue', 'sab'], o: true,
    tramos: [{ dias: ['jue'], hora: '5:30 – 7:00 pm' }, { dias: ['sab'], hora: '11:00 am – 12:30 md' }], horas: '1 hora y media por día',
    precio: 20000, precios: [['1 día', 20000], ['2 días', 25000]], cupo: 15, ocup: 0 },
  { id: 'sr-n2-3', cod: 'N23', sede: 'san-ramon', modalidad: 'competitiva', nombre: 'Nivel 2 y 3', min: null, max: null, dias: ['mie', 'vie'], hora: '5:00 – 7:00 pm', horas: '4 horas a la semana', precio: 30000, ingreso: false, cupo: 15, ocup: 0 },
  { id: 'sr-n4', cod: 'N4', sede: 'san-ramon', modalidad: 'competitiva', nombre: 'Nivel 4 o más', min: null, max: null, dias: ['mar', 'mie', 'jue', 'vie'],
    tramos: [{ dias: ['mar', 'jue'], hora: '2:30 – 5:30 pm' }, { dias: ['mie', 'vie'], hora: '2:00 – 5:00 pm' }], horas: '12 horas a la semana', precio: 38000, ingreso: false, cupo: 15, ocup: 0 },
];

/*
 * Conjuntos y tríos (competencia grupal): no se matriculan, la entrenadora convoca. Las convocadas
 * entrenan además en estos horarios y pagan un adicional sobre su mensualidad.
 * TODO: confirmar con la academia el horario de Naranjo (su Excel no trae bloque de grupales).
 */
export const GRUPALES = {
  naranjo: { tramos: [], adicional: 5000 },
  'san-ramon': { tramos: [{ dias: ['lun'], hora: '2:00 – 4:30 pm' }, { dias: ['sab'], hora: '1:00 – 3:30 pm' }], adicional: 5000 },
};

/** Etiquetas de los días: [inicial, abreviatura, nombre completo]. */
export const DIAS = {
  lun: ['L', 'Lun', 'Lunes'],
  mar: ['K', 'Mar', 'Martes'],
  mie: ['M', 'Mié', 'Miércoles'],
  jue: ['J', 'Jue', 'Jueves'],
  vie: ['V', 'Vie', 'Viernes'],
  sab: ['S', 'Sáb', 'Sábado'],
};

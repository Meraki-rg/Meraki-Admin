/*
 * Arma un archivo de Excel (.xlsx) de verdad, sin librerías: un .xlsx es un .zip con unos XML
 * adentro. Cada hoja lleva la primera fila en negrita sobre morado (los títulos largos se ajustan),
 * fija al bajar, con filtros y el ancho de cada columna según lo que tiene.
 *
 *   const blob = crearXlsx([{ nombre: 'San Ramón', filas: [['Atleta', 'Edad'], ['Ana', 7]] }]);
 *
 * Opcional en cada hoja:
 *   estilos: { [n.º de fila, desde 0]: { relleno: 'BC9BC7', negrita: true, combinar: true } }
 *            pinta la fila entera de ese color; combinar une sus celdas en una sola (una franja).
 *   filtros: false  quita los filtros de la primera fila (para hojas con franjas).
 */

const enc = new TextEncoder();

// ── zip sin comprimir ──────────────────────────────────────────────────────────────────────
const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (const b of bytes) c = TABLA_CRC[(c ^ b) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function zip(archivos) {
  const partes = [];
  const centro = [];
  let pos = 0;
  const ahora = new Date();
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
  const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  for (const { nombre, texto } of archivos) {
    const n = enc.encode(nombre);
    const datos = enc.encode(texto);
    const crc = crc32(datos);
    const cab = new DataView(new ArrayBuffer(30));
    cab.setUint32(0, 0x04034B50, true);
    cab.setUint16(4, 20, true);
    cab.setUint16(6, 0x0800, true); // nombres en UTF-8
    cab.setUint16(8, 0, true); // sin comprimir
    cab.setUint16(10, hora, true);
    cab.setUint16(12, fecha, true);
    cab.setUint32(14, crc, true);
    cab.setUint32(18, datos.length, true);
    cab.setUint32(22, datos.length, true);
    cab.setUint16(26, n.length, true);
    partes.push(new Uint8Array(cab.buffer), n, datos);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014B50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, fecha, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, datos.length, true);
    c.setUint32(24, datos.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, pos, true);
    centro.push(new Uint8Array(c.buffer), n);
    pos += 30 + n.length + datos.length;
  }
  const largoCentro = centro.reduce((s, p) => s + p.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054B50, true);
  fin.setUint16(8, archivos.length, true);
  fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, largoCentro, true);
  fin.setUint32(16, pos, true);
  return new Blob([...partes, ...centro, new Uint8Array(fin.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

// ── las hojas ──────────────────────────────────────────────────────────────────────────────
const xml = (v) => String(v)
  .replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '') // caracteres que Excel no acepta
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const columna = (i) => {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Nombre de hoja válido para Excel (máx. 31 letras, sin []:*?/\) y sin repetir. */
function nombresHojas(hojas) {
  const usados = new Set();
  return hojas.map(({ nombre }) => {
    const base = (String(nombre).replace(/[[\]:*?/\\]/g, ' ').trim() || 'Hoja').slice(0, 31);
    let n = base;
    for (let k = 2; usados.has(n.toLowerCase()); k++) n = `${base.slice(0, 28)} ${k}`;
    usados.add(n.toLowerCase());
    return n;
  });
}

const claveEstilo = (e) => `${e.relleno ?? ''}|${e.negrita ? 1 : 0}`;

function hojaXml({ filas, estilos = {}, filtros = true }, xfDe) {
  const ancho = filas.reduce((m, f) => Math.max(m, f.length), 1);
  const paraMedir = filas.slice(0, 500).filter((_, r) => !estilos[r]?.combinar); // las franjas no ensanchan la columna A
  const largos = Array.from({ length: ancho }, (_, c) =>
    Math.min(60, Math.max(8, ...paraMedir.map((f) => String(f[c] ?? '').split('\n')[0].length + 2))));
  const cuerpo = filas.map((fila, r) => {
    const e = estilos[r];
    const s = e ? xfDe.get(claveEstilo(e)) : null;
    const celdas = e ? Array.from({ length: ancho }, (_, c) => fila[c]) : fila; // con color: la fila entera
    return `<row r="${r + 1}">${celdas.map((v, c) => {
      const ref = `${columna(c)}${r + 1}`;
      if (v === null || v === undefined || v === '') return s != null ? `<c r="${ref}" s="${s}"/>` : '';
      if (r > 0 && typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${s ?? 2}"><v>${v}</v></c>`;
      const estilo = s != null ? ` s="${s}"` : r === 0 ? ' s="1"' : '';
      return `<c r="${ref}" t="inlineStr"${estilo}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
    }).join('')}</row>`;
  }).join('');
  const rango = `A1:${columna(ancho - 1)}${Math.max(1, filas.length)}`;
  const unidas = Object.keys(estilos).filter((r) => estilos[r]?.combinar && ancho > 1)
    .map((r) => `<mergeCell ref="A${+r + 1}:${columna(ancho - 1)}${+r + 1}"/>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${largos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${cuerpo}</sheetData>${filtros ? `<autoFilter ref="${rango}"/>` : ''}${unidas.length ? `<mergeCells count="${unidas.length}">${unidas.join('')}</mergeCells>` : ''}<ignoredErrors><ignoredError sqref="${rango}" numberStoredAsText="1"/></ignoredErrors></worksheet>`; // cédulas y teléfonos van como texto a propósito
}

/** styles.xml: los 3 estilos de siempre (0 normal, 1 encabezado morado, 2 número) y después los de colores. */
function estilosXml(extra) {
  const rellenos = [...new Set(extra.map((e) => e.relleno).filter(Boolean))];
  const xfs = extra.map((e) => `<xf numFmtId="0" fontId="${e.negrita ? 2 : 0}" fillId="${e.relleno ? 3 + rellenos.indexOf(e.relleno) : 0}" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF2A2627"/><name val="Calibri"/></font></fonts><fills count="${3 + rellenos.length}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5E348B"/><bgColor indexed="64"/></patternFill></fill>${rellenos.map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c.toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${3 + xfs.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

/** hojas: [{ nombre, filas: [[encabezados…], [valores…], …] }] → Blob .xlsx */
export function crearXlsx(hojas) {
  const nombres = nombresHojas(hojas);
  const extra = new Map(); // claveEstilo → estilo, en el orden en que aparecen
  for (const h of hojas) for (const e of Object.values(h.estilos ?? {})) if (e && !extra.has(claveEstilo(e))) extra.set(claveEstilo(e), e);
  const xfDe = new Map([...extra.keys()].map((k, i) => [k, 3 + i]));
  const conFiltro = hojas.map((h, i) => (h.filtros === false ? -1 : i)).filter((i) => i >= 0);
  const rangos = hojas.map(({ filas }) => {
    const ancho = filas.reduce((m, f) => Math.max(m, f.length), 1);
    return `$A$1:$${columna(ancho - 1)}$${Math.max(1, filas.length)}`;
  });
  return zip([
    { nombre: '[Content_Types].xml', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { nombre: '_rels/.rels', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nombre: 'xl/workbook.xml', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nombres.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${conFiltro.length ? `<definedNames>${conFiltro.map((i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(nombres[i].replace(/'/g, "''"))}'!${rangos[i]}</definedName>`).join('')}</definedNames>` : ''}</workbook>` },
    { nombre: 'xl/_rels/workbook.xml.rels', texto: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nombre: 'xl/styles.xml', texto: estilosXml([...extra.values()]) },
    ...hojas.map((h, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, texto: hojaXml(h, xfDe) })),
  ]);
}

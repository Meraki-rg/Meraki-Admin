// Íconos de línea (24×24, heredan el color del texto).
const P = {
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  cambiar: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  whatsapp: '<path d="M4 20l1.3-4A8.5 8.5 0 1 1 8.4 19L4 20Z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8a5 5 0 0 1-2.2-2.2l.8-1-1-2L9.5 8"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  correo: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7 7.5 6 7.5-6"/>',
  buscar: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  descargar: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
};

export const icono = (nombre, clase = '') =>
  `<svg class="ic ${clase}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[nombre] ?? ''}</svg>`;

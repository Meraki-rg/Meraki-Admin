// Íconos de línea (24×24, heredan el color del texto).
const P = {
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  cambiar: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  whatsapp: '<path d="M4 20l1.3-4A8.5 8.5 0 1 1 8.4 19L4 20Z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8a5 5 0 0 1-2.2-2.2l.8-1-1-2L9.5 8"/>',
  cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
  correo: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7 7.5 6 7.5-6"/>',
  buscar: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  descargar: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  izquierda: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  derecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  inicio: '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/>',
  revision: '<path d="M9 4.5H7A2.5 2.5 0 0 0 4.5 7v11A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5V7A2.5 2.5 0 0 0 17 4.5h-2"/><rect x="9" y="3" width="6" height="3.5" rx="1.5"/><path d="m8.5 13 2.5 2.5 4.5-5"/>',
  filtro: '<path d="M4 5.5h16l-6 7.5v5l-4 2v-7z"/>',
  grupos: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2a4.5 4.5 0 0 1 5 4.3"/>',
  anuladas: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  bitacora: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8.5"/>',
  horarios: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  salir: '<path d="M14 4.5h3.5A2.5 2.5 0 0 1 20 7v10a2.5 2.5 0 0 1-2.5 2.5H14M10 16l-4-4 4-4M6 12h10"/>',
  abajo: '<path d="m6 9 6 6 6-6"/>',
  plegar: '<path d="M15 6l-6 6 6 6"/><path d="M5 5v14"/>',
  hermanas: '<circle cx="8" cy="8" r="3.2"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M2.5 20c.4-4 2.6-6 5.5-6s5.1 2 5.5 6M14.8 15c3.4-.9 6 1 6.4 5"/>',
  promociones: '<path d="M12.5 3.5h6a2 2 0 0 1 2 2v6L12 20a2 2 0 0 1-2.8 0L4 14.8A2 2 0 0 1 4 12z"/><circle cx="16" cy="8" r="1.2"/>',
  editar: '<path d="M4.5 19.5l1-4.5L16 4.5 19.5 8 9 18.5z"/><path d="M13.5 7 17 10.5"/>',
  encender: '<path d="M12 3.5v8"/><path d="M7 6.5a7.5 7.5 0 1 0 10 0"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  cupos: '<rect x="3.5" y="14" width="4" height="6.5" rx="1.2"/><rect x="10" y="9" width="4" height="11.5" rx="1.2"/><rect x="16.5" y="3.5" width="4" height="17" rx="1.2"/>',
  basura: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  mover: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
};

export const icono = (nombre, clase = '') =>
  `<svg class="ic ${clase}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[nombre] ?? ''}</svg>`;

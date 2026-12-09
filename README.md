# Matrículas · Meraki (administración)

Página para que la academia vea, revise y descargue en Excel las matrículas que llegan desde la página de matrícula de las familias (repo **Matricula-Meraki**). Las dos páginas no están conectadas entre sí: las dos hablan con el mismo proyecto de Supabase, cada una con sus permisos.

- **Entrar:** con el correo y la contraseña de una cuenta de la academia. Solo funcionan las cuentas anotadas en la tabla `administradoras` de Supabase (ver `supabase/LEEME.md` en Matricula-Meraki).
- **Qué se puede hacer:** filtrar por sede, modalidad, grupo y estado; buscar; ver todo lo que llenó la familia y el comprobante del SINPE; **confirmar el pago** o **anular**; dejar una nota interna; **descargar Excel** (una hoja por sede, con lo que esté filtrado).
- **Excel oficial:** botón "Descargar Excel oficial", igual a la hoja «INSCRIPCION OFICIAL» del formulario de Google (mismas 20 columnas y formatos, una hoja por sede, sin anuladas). Ver `js/oficial.js`.
- **Solo descargar** (`descargar.html`): la misma entrada (correo y contraseña, recuperar contraseña), pero después solo sale el botón del Excel oficial. Es lo acordado con la academia para empezar; el panel completo (`index.html`) sigue igual.
- **Propuesta** (se prende o apaga con `PROPUESTA` en `js/config.js`): vista "Por grupos" en la página y en Excel (franja de color por grupo, de la más pequeña a la mayor, TOTAL), filtros de más (nueva o ya entrena, grupal, salud, fotos), cupos por grupo y avisos de cumpleaños y de edad. Ver `js/propuesta.js`.
- **Grupos:** `js/datos/grupos.js` es una copia del de Matricula-Meraki: si allá cambian los grupos o los cupos, hay que copiarlo de nuevo.
- **Seguridad:** la llave de `js/config.js` es la publicable de Supabase (hecha para ir en la página). Lo que cada quien puede ver o cambiar lo deciden las reglas de la base de datos, no esta página.

Sin dependencias ni compilación: HTML, CSS y JavaScript con módulos ES. Para probarla en la compu hay que abrirla con un servidor local (por ejemplo `npx serve .`).

```
├── index.html           # el panel completo
├── descargar.html       # solo entrar y bajar el Excel oficial
├── css/estilos.css      # colores, letras y botones de Meraki + la página
├── js/
│   ├── main.js          # pantallas, lista, detalle, filtros
│   ├── sesion.js        # entrar, salir, recuperar contraseña
│   ├── supabase.js      # cliente chiquito (fetch)
│   ├── xlsx.js          # arma el Excel sin librerías
│   ├── oficial.js       # el Excel oficial (como la hoja de Google)
│   ├── propuesta.js     # "Por grupos", filtros de más, cupos y avisos
│   ├── datos/grupos.js  # copia de los grupos 2027 de Matricula-Meraki
│   └── config.js        # dirección y llave publicable de Supabase
└── assets/              # logo, favicon y letras Mont
```

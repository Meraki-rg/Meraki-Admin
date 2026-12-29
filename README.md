# Admin - Meraki

Página para que la academia vea, revise y descargue en Excel las matrículas que llegan desde la página de matrícula de las familias (repo **Matricula-Meraki**). Las dos páginas no están conectadas entre sí: las dos hablan con el mismo proyecto de Supabase, cada una con sus permisos.

- **Entrar:** con el correo y la contraseña de una cuenta de la academia. Solo funcionan las cuentas anotadas en la tabla `administradoras` de Supabase (ver `supabase/LEEME.md` en Matricula-Meraki).
- **Cierre automático:** después de 30 minutos sin uso la sesión se cierra sola en ese equipo, con un aviso un minuto antes (`js/inactividad.js`, `MINUTOS`).
- **Módulos** (`index.html`): **Inicio** con gráficos (el total repartido en por revisar / confirmadas / anuladas, matrículas por día, sedes y modalidad, cupos por grupo, cumpleaños de la semana); **Revisión** (las por revisar); **Filtrar** (las confirmadas, por sede, modalidad o grupo; desde el detalle se cambian de grupo); **Grupos ✓** (listas oficiales por grupo); **Anuladas**. Bitácora y Horarios llegan en las fases 2 y 3. El logo lleva al inicio y "Volver" a la pantalla anterior; en tablet el menú es un riel de íconos y en el cel se abre desde la barra.
- **Promociones:** descuentos por temporada. Se crean, editan, apagan y vuelven a encender (no se borran). El estado sale de las fechas y la base de datos no deja que dos encendidas se crucen; la tabla está en las migraciones de Matricula-Meraki.
- **Cupos:** el máximo de atletas de cada grupo (tabla `cupos`). La página de matrícula lo lee de ahí y la base no deja entrar una matrícula nueva en un grupo lleno.
- **Reiniciar:** borra para siempre todas las matrículas, o solo las de un grupo, con sus comprobantes. Pide escribir BORRAR y deja bajar antes un Excel de respaldo. Usa `borrar_matriculas()` (migraciones de Matricula-Meraki); no toca los Excel de Google.
- **Excel oficial:** botón "Descargar Excel oficial", igual a la hoja «INSCRIPCION OFICIAL» del formulario de Google (mismas 20 columnas y formatos, más al final las nuevas del formulario 2027: nacionalidad, tipo de documento, dirección, tipo de sangre, mano predominante y centro educativo; una hoja por sede, sin anuladas). Ver `js/oficial.js`.
- **Solo descargar** (`descargar.html`): la misma entrada (correo y contraseña, recuperar contraseña), pero después solo sale el botón del Excel oficial. Es lo acordado con la academia para empezar; el panel completo (`index.html`) sigue igual.
- **Gráficos:** SVG y HTML hechos a mano (`js/graficos.js`), sin librerías. Colores revisados para daltonismo y contraste; cada color va con su nombre escrito.
- **Grupos:** `js/datos/grupos.js` es una copia del de Matricula-Meraki: si allá cambian los grupos, hay que copiarlo de nuevo (los cupos no: salen de la base de datos).
- **Seguridad:** la llave de `js/config.js` es la publicable de Supabase (hecha para ir en la página). Lo que cada quien puede ver o cambiar lo deciden las reglas de la base de datos, no esta página.

Sin dependencias ni compilación: HTML, CSS y JavaScript con módulos ES. Para probarla en la compu hay que abrirla con un servidor local (por ejemplo `npx serve .`).

```
├── index.html           # el panel completo
├── descargar.html       # solo entrar y bajar el Excel oficial
├── css/estilos.css      # colores, letras y botones de Meraki + la página
├── js/
│   ├── main.js          # entrar, menú y rutas, detalle (confirmar, anular, cambiar de grupo), Excel
│   ├── modulos.js       # el HTML de Inicio, Revisión, Filtrar, Anuladas y Grupos ✓
│   ├── promociones.js   # el HTML y las reglas de Promociones
│   ├── cupos.js         # el máximo de cada grupo
│   ├── reiniciar.js     # el HTML de Reiniciar (borrar todas o por grupo)
│   ├── graficos.js      # los gráficos del inicio
│   ├── sesion.js        # entrar, salir, recuperar contraseña
│   ├── inactividad.js   # cierra la sesión después de 30 minutos sin uso
│   ├── supabase.js      # cliente chiquito (fetch)
│   ├── xlsx.js          # arma el Excel sin librerías
│   ├── oficial.js       # el Excel oficial (como la hoja de Google)
│   ├── propuesta.js     # "Por grupos" (Grupos ✓ y su Excel), cupos y avisos
│   ├── datos/grupos.js  # copia de los grupos 2027 de Matricula-Meraki
│   └── config.js        # dirección y llave publicable de Supabase
└── assets/              # logo, favicon y letras Mont
```

# Matrículas · Meraki (administración)

Página para que la academia vea, revise y descargue en Excel las matrículas que llegan desde la página de matrícula de las familias (repo **Matricula-Meraki**). Las dos páginas no están conectadas entre sí: las dos hablan con el mismo proyecto de Supabase, cada una con sus permisos.

- **Entrar:** con el correo y la contraseña de una cuenta de la academia. Solo funcionan las cuentas anotadas en la tabla `administradoras` de Supabase (ver `supabase/LEEME.md` en Matricula-Meraki).
- **Qué se puede hacer:** filtrar por sede, modalidad, grupo y estado; buscar; ver todo lo que llenó la familia y el comprobante del SINPE; **confirmar el pago** o **anular**; dejar una nota interna; **descargar Excel** (una hoja por sede, con lo que esté filtrado).
- **Seguridad:** la llave de `js/config.js` es la publicable de Supabase (hecha para ir en la página). Lo que cada quien puede ver o cambiar lo deciden las reglas de la base de datos, no esta página.

Sin dependencias ni compilación: HTML, CSS y JavaScript con módulos ES. Para probarla en la compu hay que abrirla con un servidor local (por ejemplo `npx serve .`).

```
├── index.html
├── css/estilos.css      # colores, letras y botones de Meraki + la página
├── js/
│   ├── main.js          # pantallas, lista, detalle, filtros
│   ├── sesion.js        # entrar, salir, recuperar contraseña
│   ├── supabase.js      # cliente chiquito (fetch)
│   ├── xlsx.js          # arma el Excel sin librerías
│   └── config.js        # dirección y llave publicable de Supabase
└── assets/              # logo, favicon y letras Mont
```

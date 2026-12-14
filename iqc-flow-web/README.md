# Panel IQC Flow (iqc-flow-web)

Panel interno de IQC Perú e IQC LATAM para certificados, clientes y seguimientos. Lo usa el personal de IQC, sobre todo en computadora de oficina. Usa la API Spring Boot (`iqc-flow-api`) con sesión por cookie y CSRF.

Comparte el sistema de diseño con el portal público de consultas: [`../iqc-flow-diseno`](../iqc-flow-diseno/README.md).

## Espacios por rol

Cada rol entra a su propio espacio, con su inicio, solo las secciones de su área y sus gráficos. Está definido en `src/app/App.tsx` (`SPACES`).

| Rol | Espacio | Inicio | Gráficos del inicio |
|---|---|---|---|
| MASTER, ADMINISTRADOR | Dirección | Hoy | Vencimientos por mes · emitidos · vigentes por norma · cartera · seguimientos por prioridad |
| CERTIFICADOS | Certificados | Resumen | Vencimientos · emitidos · personales · vigentes por norma · por acreditación |
| RESPONSABLE_CERTIFICACIONES | Jefatura técnica | Resumen | (igual que Certificados) |
| COORDINADOR_AUDITORIAS | Operaciones | Hoy | Vencimientos · seguimientos abiertos por tipo · por prioridad · completados por semana |
| COMERCIAL | Comercial | Hoy | Cartera · clientes nuevos por mes · vencimientos · seguimientos por prioridad |
| ADMINISTRACION_LOGISTICA | Administración | Hoy | Emitidos · vencimientos · vigentes por acreditación |

**De dónde salen los datos:**
- Vienen de `GET /api/v1/indicadores`. La API solo entrega cada sección si el usuario tiene el permiso de esa área (`certificados:leer`, `seguimientos:leer` o `clientes:leer`).
- **Seguimientos:** sin `seguimientos:leer-todos`, se cuentan solo los propios.
- **Clientes nuevos:** no cuentan los importados del panel anterior.
- **Qué gráficos ve cada espacio:** se configura en `src/features/indicators/Indicators.tsx` (`POR_VISTA`).

**Qué forma tiene cada gráfico:** columnas para los vencimientos por mes, línea con área para las tendencias (emitidos, personales, clientes nuevos, completados), barras ordenadas para comparar categorías, barra segmentada para la cartera y medidores para las prioridades. El criterio está en `DESIGN.md` (Gráficos).

## Armazón

- **Disposición fija:** la ventana no se desplaza; solo lo hace el contenido (`#contenido`), así el carril y la cabecera quedan siempre quietos.
- **Carril negro** con las secciones del espacio de cada rol. En escritorio se oculta y se vuelve a mostrar con el botón de la cabecera (se recuerda en el navegador).
- **Cabecera** (`src/app/cabecera/`): saludo según la hora con el nombre, fecha y espacio; campana de **notificaciones** con el número sin leer (ya no están en el carril) y menú de **perfil** (datos de la cuenta, apariencia Claro / Oscuro / Sistema, cambio de contraseña y cerrar sesión). El cajón del perfil se monta en `document.body`. En el celular es la barra negra con el menú y el título de la pantalla.
- **Tarjetas de cifra** (`components/cifras/TarjetaCifra.tsx`): todas con el mismo fondo blanco y la cifra en tinta de texto; el tono solo tiñe el ícono. La seleccionada lleva borde azul. En Hoy y Seguimientos llevan a la vista correspondiente; en Empresariales, Personales y Clientes funcionan como filtros.
- **Gráficos:** al pulsar una tarjeta se abre su detalle (gráfico grande, resumen y tabla con participación y variación). Las fechas se escriben con el mes y el año completo cuando cambia («Nov / 2026»).

- **Apariencia:** Claro por defecto; Oscuro y Sistema se eligen en el menú de perfil y se recuerdan en el navegador.
- **Olvidé mi contraseña** (acceso): mientras no hay correo configurado, la solicitud (`POST /autenticacion/olvido-contrasena`, pública, limitada por IP y con la misma respuesta exista o no la cuenta) avisa en Notificaciones a quienes tienen `usuarios:gestionar`. Ellos asignan una contraseña temporal en Usuarios → Editar (`POST /usuarios/{id}/contrasena-temporal`); al ingresar, el sistema obliga a cambiarla. Cuando haya correo, se puede sumar el enlace por correo.
- **Temática de temporada:** MASTER la elige en Configuración (parámetro `TEMATICA`): Ninguna, Automática (según el calendario de Perú: Navidad 1–26 dic, Año Nuevo 27 dic–6 ene, Fiestas Patrias 15–31 jul, Día de la Madre y del Padre la semana de su domingo) o una fija. Fechas: Año Nuevo, San Valentín (7–14 feb), Día de la Mujer (1–8 mar), Día de la Madre, Día del Padre, Fiestas Patrias (con la bandera del Perú, `app/tematica/iconosPropios.tsx`), Primavera (20–23 set), Halloween (24–31 oct) y Navidad. Para agregar una: su clave en `TEMATICA` (API), su entrada en `TEMATICAS` y, si es automática, su rango en `tematicaDeFecha`. Pone el papel en blanco con íconos de la fecha detrás del contenido (`app/tematica/`) y un saludo en la cabecera, para todos.

## Rendimiento y navegación (10/12/2026)

El servidor está en Alemania y los usuarios en Perú y LATAM: cada llamada cuesta ~200 ms de ida y vuelta, aunque la API
responda en ~15 ms. Por eso:
- **Caché de lecturas** (`lib/api.ts`, `request`): un GET repetido en 60 s se responde de memoria; dos GET iguales a la vez
  comparten la llamada; si la respuesta no cambió se devuelve el mismo objeto, para que React no vuelva a pintar. Cualquier
  POST, PUT, PATCH o DELETE que termina bien vacía la caché (`vaciarCache`). No se guardan la sesión, el contador de
  notificaciones ni los correos. Los datos de la caché son compartidos: no se modifican en el sitio.
- **Dirección por pantalla** (`app/App.tsx`, `RUTAS`): `/cotizaciones`, `/empresariales?pais=PE&vigencia=POR_VENCER`, sin `#` desde el 10/12/2026. Recargar vuelve a la misma pantalla y atrás / adelante del navegador funcionan. Apache devuelve `index.html` en cualquier ruta que no sea un archivo (`public/.htaccess`; `/api`, `/assets` y `/.well-known` quedan fuera), y los marcadores viejos `/#/…` se convierten al abrir. **Al desplegar**, el `.htaccess` de la carpeta pública de cPanel no se copia (lleva el bloque de PHP de cPanel): su bloque `mod_rewrite` se agrega a mano una sola vez.
- **Búsquedas:** espera de 200 ms en las listas; el buscador de clientes de los formularios espera 150 ms, filtra al instante lo
  que ya encontró mientras llega la respuesta y dice «Buscando…» en lugar de «Sin coincidencias».
- **Apache** (`/etc/apache2/conf.d/userdata/ssl/2_4/{iqc,iqclatam}/<dominio>/rendimiento.conf`, panel y los dos portales):
  compresión de HTML, CSS, JS y JSON (también la API) y caché de un año, `immutable`, para `/assets/`, que lleva huella en el
  nombre. El JS del panel pasó de 625 KB a ~183 KB por la red.

## Certificados: espacio de trabajo con el PDF

Registrar, corregir y ver un certificado abre un cajón dividido: los datos a la izquierda y el PDF a la derecha (`components/pdf/VistaPdf.tsx`, `Drawer` con `vista`). El PDF se ve antes de guardar, se puede arrastrar al visor (en modo Automatizado se lee al soltarlo) y, con varias normas, cada una tiene su pestaña. En el detalle se ven la versión vigente, las anteriores y la nueva antes de subirla. Los documentos de la API se muestran desde una copia local (`api.documentBlob`) porque la API responde con `X-Frame-Options: DENY`. En celulares Android el navegador no muestra PDF dentro de la página: queda el botón para abrirlo en otra pestaña.

## Cotizaciones

Primer paso del proceso comercial (`docs/analisis/PROCESO COMERCIAL.xlsx`): pantalla `features/quotes/` (permiso `cotizaciones:leer`; crear y cambiar con `cotizaciones:gestionar`, que tienen Comercial, Administrador y MASTER; Administración y logística la consulta).
- **Flujo:** borrador → enviada (fecha y destinatarios) → aceptada o rechazada (con motivo); también anular. Solo se edita el borrador. Una enviada se **corrige** (borrador con número nuevo y la original anulada como «Reemplazada por COT-…») y una cerrada se **cotiza de nuevo** sin tocarla (ADR-062).
- **Número correlativo** `COT-AAAA-0001` por organización y año (tabla `correlativos`, reutilizable para contratos y cartas).
- **Montos:** una línea por norma (o servicio) con días auditor y monto sin impuesto; con tarifa por día el monto se propone solo (días × tarifa) y se puede cambiar. Moneda e impuesto del país del cliente (catálogo de países: PEN e IGV 18 % en Perú).
- **Alerta sin respuesta:** si una enviada no tiene respuesta en N días (Configuración → Comercial; 7 por defecto) se crea una tarea «Recordatorio de cotización» a su responsable, una sola vez; si el cliente responde o se anula, la tarea se cierra sola.
- **Cifras de la pantalla:** borradores, enviadas sin respuesta, aceptadas del mes y conversión (aceptadas sobre respondidas, 12 meses).
- **Evidencias** (`Evidencias.tsx`, `CampoArchivo.tsx`, `evidencias.ts`; ADR-060): los documentos e imágenes que respaldan la cotización en una auditoría a IQC. La solicitud analizada se guarda sola al crear; «Marcar como enviada» y «Registrar respuesta» ofrecen adjuntar la suya, y se agregan en cualquier estado. Avisa de lo que falta sin bloquear. Se retiran con motivo, no se borran. Si el paso se guarda y su evidencia no, la pantalla lo dice.
- **Detalle** (`DetalleCotizacion.tsx`): cajón con tres pestañas (`ResumenCotizacion`, `Evidencias`, `HistorialCotizacion`) y las acciones fijas al pie; editar y cada paso (`PasoCotizacion`: enviar, responder, anular, corregir) ocupan el cuerpo del cajón. Las pestañas son el componente compartido `components/PestanasCajon.tsx` y el `Drawer` las recibe en `pestanas` y el pie en `pie`.
- **Varios roles:** quien tiene Comercial y Administración ve un solo espacio que une las secciones de ambos.
- **Partir de la solicitud del cliente** (`NuevaCotizacion.tsx`, `PanelSolicitud.tsx`): se suelta el correo guardado (.eml de Gmail «Descargar mensaje» u Outlook web; .msg de Outlook), un PDF, un Word (.docx) o texto, o se pega el correo. Del correo se leen remitente, fecha, asunto, cuerpo y el texto de los adjuntos PDF/Word/correo; en un reenvío, el contacto es el remitente original (el último «De:»), no quien reenvió. La API devuelve el texto leído (`texto`) y el panel lo muestra a la derecha cuando no es PDF. Con todo eso, y `POST /api/v1/cotizaciones/analisis-solicitud` devuelve una propuesta: empresa (RUC + SUNAT, y si ya es cliente), contacto, tipo de servicio, normas del catálogo, sedes, trabajadores, puntos clave y lo que falta pedir al cliente (con botón Copiar). El formulario se abre ya completado y a la derecha queda la solicitud original para comparar. Si la empresa no es cliente, «Registrar como prospecto y usarla». Nada se guarda hasta pulsar «Crear cotización».
- **IA:** sin clave funciona con reglas (expresiones regulares + SUNAT). Con `ANTHROPIC_API_KEY` en `/etc/iqc-flow/api.env` y la opción `IA_HABILITADA` activa para esa persona (Configuración → Funciones / Por persona), la API pide además a Claude (`claude-opus-5-5`, salida estructurada) un resumen y los puntos clave. El texto de la solicitud se envía a Anthropic.

Pendiente del proceso comercial: contrato desde la cotización aceptada, pagos, panel comercial con todos los indicadores y el documento Word/PDF de la cotización con envío por correo.

## Satisfacción del cliente

Pantalla `features/satisfaccion/` (permiso `encuestas:leer`; crear, enviar y anular con `encuestas:gestionar`; ADR-061), en Dirección, Comercial y Administración.
- **Flujo:** «Nueva encuesta» (cliente, servicio y año) → enviar el correo propuesto o copiar el enlace → el cliente responde en el portal de consultas. Una por empresa, servicio y año, y se responde una sola vez.
- **Resultados** (`Resultados.tsx`, `Medidores.tsx`): satisfechos, recomendación neta, promedio por pregunta, y por servicio y norma, siempre con cuántas respuestas hay detrás. Los filtros de año, servicio y norma valen también para la lista y el Excel.
- **Requiere atención:** alguna nota de 1 o 2, o recomendación de 6 o menos. La API crea una tarea de llamada a quien la envió.
- **Una respuesta no se edita ni se borra.** Solo se anulan, con motivo, las que no tienen respuesta.

## Procesos de certificación

Pantalla `features/procesos/` (permiso `procesos:leer`; cambios con `procesos:gestionar`; ADR-065).
- **Lista** agrupada por empresa: acreditadora, normas, paso, a quién se espera, próximo plazo, IQC Core e IAF. Las tarjetas filtran la lista.
- **Ficha** en tres pestañas: pasos y documentos, pagos y publicación, e historial.
- **Desde una cotización aceptada:** «Abrir proceso» usa el mismo `NuevoProceso.tsx`, ya completado (`cotizacion.ts`; ADR-066).
- **«Formatos»** (`CatalogoFormatos.tsx`) edita códigos y versiones; solo la ve quien tiene `organizacion:configurar`.

## Datos de SUNAT para completar formularios

La API consulta el padrón de SUNAT (`GET /api/v1/padron/ruc/{ruc}` y `/padron/dni/{dni}`, módulo `padron`, con caché de 12 h y tiempo límite de 8 s; el navegador no puede llamarlo directo porque SUNAT no tiene CORS). Se usa en:
- **Clientes → Nuevo cliente:** el formulario empieza por el RUC; el botón azul «Buscar» con la lupa (o Enter) completa la razón social y la dirección fiscal (dirección, distrito, provincia, departamento), editables. Al crear el cliente, esa dirección se guarda como su dirección FISCAL. Al editar solo se actualiza la razón social.
- **Registrar certificado personal:** con un DNI de Perú que no está en IQC Flow, se completan los nombres («Nombres Apellidos», partículas en minúscula). Hay que revisar tildes: SUNAT los da en mayúsculas.
- **Registrar certificado empresarial:** si se busca el titular por un RUC que no es cliente, se muestra qué empresa es según SUNAT.

No es una API oficial de SUNAT: si cambia o se cae, los formularios siguen funcionando a mano y la API responde «SUNAT no respondió».

## Configuración de MASTER

Pantalla `features/settings/` (permiso `organizacion:configurar`), organizada en secciones con un índice a la izquierda: **Funciones** (funciones generales, registro de certificados, Administración y logística, firma), **Personas** (opciones por persona) y **Apariencia** (temática de temporada). Las opciones se aplican en dos niveles:

- **Toda la organización:** cada interruptor enciende o apaga la opción para todos. Si a alguien se le apagó, la fila lo dice («Apagada para …»).
- **Por persona:** se elige a alguien y se le apagan las opciones que no debe usar, sin tocar al resto. Una opción vale para una persona solo si está encendida en las dos vistas; si está apagada para toda la organización, aquí aparece bloqueada.

Se pueden apagar por persona la IA, las automatizaciones y cada modo de registro (Manual, Automatizado, Desde plantilla) de certificados empresariales y personales. Las herramientas de Administración son del rol: a una persona se le apagan desde sus modos. API: `PUT /api/v1/organizacion/parametros/{clave}/personas/{usuarioId}` con `{"habilitado": false}`; cada cambio queda en la bitácora (`PARAMETRO_PERSONA_CAMBIADO`).

## Estructura

```
src/
├── app/App.tsx            Sesión, espacios por rol, carril de navegación y pantallas
│   └── cabecera/          Cabecera (saludo, notificaciones, perfil) y PerfilDialogo
├── lib/                   api.ts (contrato con la API), format.ts
├── components/            BrandMark, SimboloIqc, Drawer, Pagination, SearchField…
│   ├── cifras/            TarjetaCifra, FilaCifras
│   └── charts/            GraficoColumnas, GraficoArea, GraficoBarras, BarraSegmentada, ListaMedidores, PanelGrafico, escala.ts
├── features/              Una carpeta por área: auth, overview, indicators, certificates, personal, clients, tasks, settings…
└── styles/                tokens.css (trae el sistema compartido) · base · shell · components · screens · certificates · charts
```

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173 — /api se reenvía a la API en :8080
```

Entra por `http://localhost:5173`. En desarrollo el proxy de Vite quita la cabecera `Origin`, porque la API solo admite los orígenes de producción.

## Compilar y publicar

```bash
VITE_API_URL=https://api.iqcperu.com npm run build    # → dist/ (zip para BanaHosting: /home/iqc/iqc-flow-dist/panel.zip)
```

El demo interno, protegido con contraseña de Apache, se compila con `VITE_API_URL=` vacío, porque la API está en el mismo dominio.

## Diseño

- **Claro, oscuro o Sistema:** se elige en el carril y se guarda en `localStorage`.
- **Carril:** negro de marca liso, sin degradado. El degradado del logo queda solo para la pantalla de acceso.
- **Acceso:** en el negro de marca, con el símbolo IQC.
- **Área de trabajo:** en papel.
- **Tokens:** todos los colores vienen del sistema compartido. Un color nuevo se agrega ahí, para claro y oscuro, no en `src/styles`.
- **Gráficos:** siguen la skill de visualización. Una serie por gráfico, con tooltip al pasar el mouse o con el teclado y vista de tabla en cada uno.
- **Detalle de diseño:** en `DESIGN.md`.
- **Botones:** se usan `Boton` y `BotonIcono` de `src/components/ui/Boton.tsx`, no `<button className="primary">` a mano. `BotonIcono` exige `etiqueta`, así que ningún botón de solo ícono queda sin nombre accesible. Los botones de intención propia (filas de tabla, pestañas, tarjetas de cifra, navegación) siguen siendo elementos con su clase, a propósito.
- **Íconos:** un ícono por concepto del negocio en `src/lib/iconos.ts` (empresarial, personal, cliente, cartera, prospecto…). El mismo ícono en el carril, las cifras y los resúmenes. Librería: lucide, un solo trazo.
- **Colores sin tokens:** no se escriben `#hex` ni `rgb()` en `src/styles` ni en los componentes. Si falta un color, se agrega como token semántico en `iqc-flow-diseno/css/tokens.css` (claro y oscuro). Excepciones: las banderas de las temáticas de temporada.
- **Vista previa en vivo:** en el modo «Desde plantilla», `useVistaPreviaEnVivo` pide a la API el PDF de lo escrito en el formulario (700 ms después de la última pulsación, cancelando la petición anterior). La API no guarda nada: `POST /certificados/vista-previa-borrador` y `POST /certificados-personales/vista-previa-borrador`.
- **Correos (`src/features/correos`):** la bandeja como una app de correo. `Correos.tsx` coordina; `PanelCarpetas`, `ListaCorreos` y `LecturaCorreo`/`LecturaEnviado` son las
  tres columnas; `Compositor` sirve para responder y, dentro de `VentanaRedactar`, para un correo nuevo, con `VistaPrevia` del diseño real. `carpetas.ts` define qué correos van en cada carpeta;
  `hooks.ts`, la lista continua y la memoria de correos leídos; `useAtajos.ts`, el teclado; `borradores.ts`, los borradores (se pierden al cerrar la pestaña). `PreguntarBandeja.tsx` es la consulta a la IA.
  `adjuntos.ts` revisa los archivos al elegirlos (mismos topes que la API) y `ElegirCarta` adjunta el PDF de una carta emitida. Al recargar la página, del borrador quedan el texto y los nombres de los adjuntos, no los archivos.
  El contador del carril se renueva cada minuto y solo con la pestaña visible. Un correo recibido se ve con su formato en `MensajeConFormato` (HTML limpiado por la API, en un marco aislado sin scripts); si no trae formato o es sospechoso, `TextoCorreo` pinta su texto. La IA solo propone (resumen, borrador, consulta):
  nada se envía sin que una persona lo revise, y sin asistente disponible los botones se muestran apagados con el motivo. Desde un correo se abren los formularios que ya existen: `NuevaCotizacion` (con el `.eml` cargado) y `NewTask` (con título y cliente sugeridos).
- **Elegir sin guardar, y elegir guardando:** `Segmentado` (radios) es solo para filtros y formularios: mover el foco con una flecha ya cambia el valor. Cuando elegir GUARDA un dato (estado de un correo), se usa `GrupoBotones`, que se activa con Enter o clic y nunca con una flecha; y un cambio con efecto que no es una simple opción (el tipo de un correo) va con un botón «Aplicar».

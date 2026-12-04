# Pendiente: correo de la empresa al dar de alta a una persona

**Estado al 30/11/2026:** la función está hecha, probada y desplegada en la demo, pero **apagada**: falta la forma de crear
buzones en el servidor donde vive `iqcperu.net`. Se espera la respuesta de BanaHosting.

## Lo que ya está

- Módulo `buzones` de la API (`BuzonesCorporativos`, adaptador `BuzonesCpanel` para la API UAPI de cPanel) y `POST
  /api/v1/usuarios/con-buzon`: crea el buzón `nombre@iqcperu.net` y luego el usuario del panel con ese correo; si el usuario
  falla, borra el buzón. Contraseña de 18 caracteres mostrada una sola vez y no guardada. Permiso `buzones:crear` (V23, solo
  MASTER). Bitácora `BUZON_CREADO`.
- Panel: en «Nuevo usuario», lista «Correo» → «Crear su correo @iqcperu.net», con propuesta del nombre del buzón
  («Ana María Ríos Pérez» → `ana.rios`) y la ventana «Correo creado».
- Pruebas: `BuzonesCpanelTest` (cPanel falso por HTTP) y `AltaConBuzonIT`. Se probó de punta a punta en la demo con un cPanel
  simulado (sin tocar el real).
- Sin configuración, la opción no aparece en el panel.

## Dónde vive el correo de `iqcperu.net`

- El dominio se compró en BanaHosting **y su hosting de correo también está en BanaHosting**: servidor
  `single-4788.banahosting.com` (216.246.47.165), cPanel en `https://iqcperu.net:2083`. **No** está en el servidor de Contabo
  (75.119.140.58), que solo aloja `iqcperu.com` (la demo, la API y las consultas; su correo está en Google Workspace).
- En ese cPanel **no aparece «Administrar tokens de API»**: BanaHosting lo tiene desactivado en el plan.

## Opciones (decisión pendiente)

**A. Dejar el correo en BanaHosting.** Pedir a soporte que habilite los tokens de API. Texto del ticket:

> En la cuenta de hosting del dominio iqcperu.net (servidor single-4788.banahosting.com) no aparece la opción «Administrar
> tokens de API» (Manage API Tokens) en cPanel. ¿Pueden habilitarla en nuestro plan? La necesitamos para crear cuentas de
> correo de forma automática desde nuestra aplicación interna.

Con el token: en `/etc/iqc-flow/api.env` poner `IQC_BUZONES_URL=https://iqcperu.net:2083`, `IQC_BUZONES_USUARIO=<usuario
cPanel>` e `IQC_BUZONES_TOKEN=<token>`, reiniciar `iqc-flow-prueba` y probar creando y borrando un buzón real.

**B. Pasar el correo de `iqcperu.net` a Contabo.** Crear el dominio en el cPanel de Contabo, copiar los buzones actuales con
`imapsync` (lista de cuentas y contraseñas), cambiar MX y A en el DNS de BanaHosting (Gestión de registros de host DNS),
ajustar SPF y poner DKIM. Hacerlo fuera de horario y repetir la copia al final para no perder correos. Ventaja: el servidor es
propio (API local de cPanel/WHM) y reduce la dependencia de BanaHosting.

**No recomendado:** usar el usuario y la contraseña del cPanel en lugar de un token: esa contraseña da acceso a todo el hosting.

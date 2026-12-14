# Propuesta: tablero de procesos de certificación (de la solicitud al IAF)

**Origen:** conocimiento de una persona de Operaciones que deja IQC, recibido el 14/12/2026. **Estado:** etapa 1 construida y probada en la demo
(14/12/2026, ADR-065); sin publicar en producción. De la etapa 2 está hecha la conexión con Cotizaciones; la etapa 3, sin empezar.
Lo marcado con (?) es una interpretación que hay que confirmar con Operaciones. Los códigos, versiones y áreas de la sección 4 salen de los
formatos, los procedimientos y los expedientes reales recibidos ese mismo día (en `docs/insumos`, fuera de GitHub).

## 1. Qué se pide

Un tablero por empresa (razón social) con sus normas y acreditadoras, para saber en qué paso está cada proceso, desde la solicitud
hasta el certificado emitido y subido a IQC Core y al IAF.

## 2. Qué existe ya (14/12/2026)

- **API:** el módulo `auditorias` tiene expedientes con cliente, esquema, normas, auditorías, equipo, conflicto de intereses, decisión,
  emisión y entrega, y dos recorridos en `FlujoExpediente`: PROPIO (SAE, INACAL) e INDIA.
- **Panel:** no hay ninguna pantalla de expedientes. Por eso no se usan: los 541 de producción son importados o de registro directo, todos
  en `ENTREGADO`.
- **Falta en el modelo:** solicitud, cotización y contrato antes de la auditoría; a quién se espera; el control de documentos; los
  borradores cuando India no manda paquete; la publicación en el IAF.
- **Formatos:** la solicitud, la cotización, el contrato y el anexo de requisitos (GCO-FRM-008, 003, 004 y 005) están en `plantillas/`,
  en Word y sin campos. Están desfasadas la solicitud (10; vigente 12) y la cotización (06; vigente 07).
- **Usuarios:** nadie tiene el rol `COORDINADOR_AUDITORIAS` (Operaciones).

## 3. Regla base

**Un proceso = una empresa + una acreditadora**, con una o varias normas. Si una empresa va con SAE y con India, tiene dos procesos, cada uno
con su avance, agrupados bajo la empresa. Coincide con el expediente actual.

| Acreditadora | Normas | Quién decide y emite |
|---|---|---|
| SAE | ISO 14001, ISO 37001:2025 | IQC, con el sello de SAE; SAE audita a IQC cada cierto tiempo |
| India (IQC Global) | ISO 9001, 14001, 45001, 27001 | India; IQC prepara y traduce |

## 4. Flujo SAE

| Paso | Área | Termina cuando | Documentos (versión vigente) |
|---|---|---|---|
| 1. Solicitud | Comercial; **Operaciones la acepta o rechaza** | Solicitud llena, debida diligencia «apto» y solicitud aceptada | 0.00 DDC-FRM-011 Debida diligencia (02) · 00.0 DDC-FRM-012 Matriz de prohibiciones (05) · 01.0 GCO-FRM-008 Solicitud (12) |
| 2. Cotización y contrato | Comercial; Operaciones aprueba los días y Gerencia la cotización y el contrato | El cliente devuelve el contrato firmado | 02.0 GCO-FRM-015 Cálculo de días (07) · GCO-FRM-002 Tarifas por días auditor (01, uso interno) · 03.0 GCO-FRM-004 Contrato (10) · 03.1 GCO-FRM-003 Cotización (07) · 03.2 GCO-FRM-005 Requisitos (05) |
| 3. Programa y equipo auditor | Operaciones (Comercial prepara el programa y escribe al cliente) | El cliente devuelve firmados la aprobación y el estudio de conflicto | 02.1 PDA-FRM-008 Programa (09) · 04.0 PDA-FRM-003 Conflicto de intereses (03) · 05.0 PDA-FRM-002 Asignación (03) · 05.1 PDA-FRM-006 Aprobación (03) · 05.2 PDA-FRM-009 Pruebas técnicas, solo si es remota (04) |
| 4. Fase 1 | Operaciones | Se envía el informe de fase 1 | 06.0 PDA-FRM-004 Plan (05) · 06.1 EDA-FRM-003 Informe (06) |
| 5. Fase 2 | Operaciones | Se envía el informe de fase 2 | 07.0 PDA-FRM-007 Plan (06) · 07.01 EDA-FRM-011 Nivel de integración, solo si es integrada (02) · 07.1 EDA-FRM-005 Informe (08) · 08.0 EDA-FRM-006 Lista de verificación (07) |
| 6. No conformidades (si las hay) | Operaciones | Se cierran las acciones correctivas | 08.1 EDA-FRM-007 Plan de acción correctivo (04) |
| 7. Decisión | Jefatura técnica | Decisión registrada | 09.0 DDC-FRM-008 Decisión (04) · 09.1 DDC-FRM-007 Orden de emisión (07) |
| 8. Emisión | Jefatura técnica | Firmado por Gerencia General o Jefatura técnica | 10.0 DDC-FRM-015 Certificado (08) · 10.1 DDC-FRM-013 Matriz de cumplimiento (03) · DDC-FRM-018 Checklist de emisión (1) |
| 9. Entrega | Administración, tras comprobar pagos y encuesta | El cliente confirma la recepción | 11.0 Carta de entrega · 12.0 EDA-FRM-009 Evaluación del equipo auditor (2) · EDA-FRM-010 Evaluación del experto técnico (1) · GCO-FRM-12 Encuesta de satisfacción (5) |
| 10. Publicación | (?) | Está en IQC Core **y** en el IAF | Fecha y enlace de cada uno |

Con el informe de fase 2 se envían también el plan de acción correctivo, si hay no conformidades, y los enlaces para evaluar al equipo auditor y
al experto técnico.

**Pagos y plazos que fijan los formatos.** El tablero debe mostrarlos:

| Momento | Regla | Origen |
|---|---|---|
| Firma del contrato | Factura del 50 %; el cliente paga en 7 días para separar las fechas | Cotización |
| Fin de la fase 1 | Factura del otro 50 %; debe estar pagada 5 días antes de la fase 2 | Cotización |
| Equipo auditor | El cliente tiene 1 día para objetar | PDA-FRM-006 |
| Entre fase 1 y fase 2 | 90 días como máximo | EDA-PRO-001 |
| Informe de fase 2 | Se entrega en 5 días útiles como máximo | Contrato |
| No conformidades | El cliente tiene 15 días para el plan de acción y 15 para las evidencias | EDA-PRO-001 |
| Vigilancia | Una sola factura, pagada para separar fechas o una semana antes | Cotización |

**La decisión revisa el expediente completo:** DDC-FRM-008 pide, una por una, la solicitud, el cálculo de días, el contrato, el programa, los
informes firmados y el cierre de las no conformidades. La ficha debe mostrar lo que falta antes de llegar al paso 7.

**Otros recorridos:**
- *Transferencia* desde otra certificadora: entre los pasos 1 y 2 se añaden el checklist previo (lo firma Operaciones) y DDC-FRM-017 (02).
- *Vigilancia* (SDC-PRO-001 y un expediente real): Comercial llama 90, 60 y 30 días antes. Sigue los pasos 1, 2, 3, 5, 6 y 7, sin fase 1 salvo
  cambios importantes en el cliente. **No se emite certificado nuevo:** termina con una carta de continuidad firmada por Gerencia. La API no
  contempla este final; hay que añadirlo. Debe hacerse antes de cumplir un año de la decisión; el cliente puede pedir una prórroga de
  hasta 90 días con aprobación. Se suman 0,5 días auditor por cada 4 no conformidades menores de la auditoría anterior.
- *Renovación:* PDA-PRO-001 prevé fase 1 y fase 2, y termina en certificado nuevo. La API permite saltar la fase 1.
- *Suspensión:* tiene su propio checklist (Anexo 1). Se aplica a un certificado ya emitido, por lo que queda fuera de este tablero.

## 5. Flujo India

| Paso | Área | Termina cuando |
|---|---|---|
| 1. Solicitud | Comercial | El cliente la devuelve llena |
| 2. Application | Operaciones la prepara, Comercial la envía | Enviada a India |
| 3. Proposal | India lo manda, Comercial lo llena | Devuelto a India |
| 4. Paquete o borrador | Operaciones | Paquete de India completado y enviado. Si India aún no lo mandó, se trabaja con borradores y queda marcado |
| 5. Observaciones (si las hay) | Operaciones | India las da por resueltas |
| 6. Certificado recibido | Operaciones (?) | India manda el certificado |
| 7. Traducción y entrega | Certificados (?) | El cliente lo recibe |
| 8. Publicación | Certificados (?) | Está en IQC Core **y** en el IAF |

## 6. Qué se construiría

**Etapa 1, el tablero (lo pedido).** Pantalla «Procesos»:
- lista agrupada por empresa, con acreditadora, normas, paso actual, **a quién se espera** (Comercial, Operaciones, cliente, India) y días sin
  avanzar; filtros por área, acreditadora, paso y empresa;
- ficha con los pasos en orden y, en cada uno, sus documentos: pendiente, enviado, recibido firmado o no aplica, con fecha, persona y archivo;
- los dos pagos, con su fecha límite;
- avisa de lo que falta al avanzar; solo bloquea lo que ya bloquea la API (decisión, firma y pagos);
- dos casillas finales separadas, IQC Core e IAF. La primera se marca sola al publicar el certificado; la del IAF, a mano.

**Etapa 2, que avance solo.** El proceso nace de la cotización aceptada (**hecho el 14/12/2026 en la demo, ADR-066**), recordatorios si algo se detiene y exportación del paquete SAE completo
para la auditoría de SAE.

**Etapa 3, documentos y correos.** Generar los formatos con los datos del proceso y enviarlos por correo desde la ficha.

**Cómo quedó la etapa 1:** en un módulo propio (`procesos`, V33) y no dentro del expediente, como se proponía; el motivo está en ADR-065. Los
expedientes existentes no cambian y no aparecen en el tablero. La vigilancia con India no se ofrece hasta confirmar su recorrido.

## 7. Por confirmar

1. ~~¿INACAL sigue abierto?~~ **Resuelto (14/12/2026): INACAL ya no se usa.** No se ofrece para procesos nuevos; sus certificados vigentes no se tocan.
2. ~~Quién emite y firma el certificado SAE.~~ **Resuelto** (DDC-PRO-003): emite Jefatura técnica, firma ella o Gerencia General, y entrega
   Administración. Falta quién hace los pasos finales de India.
3. Qué documentos forman el paquete de India, por fase.
4. ~~Versiones repetidas del plan de fase 2 y del anexo de requisitos.~~ **Resuelto:** valen la 06 y la 05.
5. La encuesta de satisfacción es condición para entregar (DDC-PRO-003), pero en el sistema es opcional (ADR-061). Además hay una V.5 del
   formato y sus preguntas pueden no ser las del sistema.
6. Quién sube al IAF, con qué cuenta y en qué momento. **Ningún procedimiento recibido lo dice.**
7. ~~Vigilancia y renovación.~~ **Resuelto:** ver «Otros recorridos».
8. ~~Evaluación del experto técnico.~~ **Resuelto:** tiene formato propio, EDA-FRM-010. Falta el archivo.
9. ISO 14001:2026: una cotización y un programa de 2026 ya la nombran, pero el certificado salió con la 2015. El sistema solo tiene la 2015.

## 8. Formatos que IQC debería corregir

No impiden construir el tablero, pero SAE podría observarlos:
- **Datos reales en formatos en blanco.** El plan de fase 1, el plan de fase 2, la medición de integración y las pruebas técnicas llevan
  nombres de clientes o de personas; los planes, además, enlaces de reuniones.
- **INACAL sigue apareciendo** en la solicitud (opción para marcar), el cálculo de días y la orden de emisión (código `-INA-`). India figura
  en la solicitud como JAS-ANZ.
- **ISO 37001:2016** sigue en el plan de fase 1, las pruebas técnicas y la lista del cálculo de días.
- **Versión distinta en el nombre y dentro:** PDA-FRM-009 se llama v.03 y por dentro dice 04.
- **Decisión premarcada:** DDC-FRM-008 ya trae «Conforme», «se otorga» y un motivo escrito. Debería estar vacío.
- **Lista maestra V.15 atrasada:** aún indica solicitud 11, cotización 06, programa 08, orden de emisión 06 y certificado 06. No sirve para cargar
  el catálogo sin corregirla.

/**
 * Origen de la API. Vacío: misma URL que el panel (desarrollo con el proxy de Vite).
 * En producción el panel vive en BanaHosting y la API en otro servidor: VITE_API_URL=https://api.iqcperu.com
 */
const API_ORIGIN = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? '';
const BASE = `${API_ORIGIN}/api/v1`;
/** La sesión es una cookie del servidor de la API: se envía también entre dominios */
const CREDENTIALS: RequestCredentials = API_ORIGIN ? 'include' : 'same-origin';

export interface CurrentUser {
  id: string;
  correo: string;
  nombre: string;
  organizacion: { id: string; nombre: string; codigo: string };
  roles: string[];
  permisos: string[];
  debeCambiarContrasena: boolean;
}
export type ClientStatus = 'PROSPECTO' | 'ACTIVO' | 'INACTIVO';
export interface ClientSummary {
  id: string; codigo: string; razonSocial: string; nombreComercial: string | null;
  tipoDocumento: string | null; numeroDocumento: string | null; estado: ClientStatus; codigoPais: string;
  responsable: { id: string; nombre: string }; archivado: boolean; actualizadoEn: string;
}
export interface ClientDetail extends ClientSummary {
  sector: string | null; sitioWeb: string | null; origen: string | null; notas: string | null;
  contactos: Contact[];
  direcciones: Address[];
  version: number; puedeEditar: boolean;
}
export interface Page<T> { contenido: T[]; pagina: number; tamano: number; totalElementos: number; totalPaginas: number }
export type TaskView = 'ABIERTAS' | 'HOY' | 'ATRASADAS' | 'PROXIMAS' | 'EN_ESPERA' | 'CERRADAS';
export type TaskState = 'PENDIENTE' | 'EN_CURSO' | 'EN_ESPERA' | 'COMPLETADA' | 'CANCELADA';
export type TaskPriority = 'BAJA' | 'NORMAL' | 'ALTA' | 'URGENTE';
export interface TaskSummary {
  id: string; titulo: string; tipo: string; tipoNombre: string; prioridad: TaskPriority;
  estado: TaskState; fechaLimite: string; horaLimite: string | null; vencida: boolean;
  cliente: { id: string; codigo: string; razonSocial: string } | null;
  responsable: { id: string; nombre: string }; version: number;
}
export interface TaskDetail extends TaskSummary {
  descripcion: string | null; resultado: string | null; notasResultado: string | null;
  reprogramaciones: number; creadoEn: string; puedeGestionar: boolean; origen?: 'MANUAL' | 'AUTOMATIZACION' | 'IA';
  historial: Array<{ evento: string; motivo: string | null; actor: { nombre: string }; ocurridoEn: string }>;
}
export interface TaskType { codigo: string; nombre: string; prioridadPorDefecto: TaskPriority }
export interface TaskCounts { hoy: number; atrasadas: number; proximas: number; enEspera: number }
export interface Activity {
  id: string; clienteId: string; tipo: 'LLAMADA' | 'CORREO' | 'REUNION' | 'WHATSAPP' | 'VISITA' | 'NOTA';
  direccion: 'ENTRANTE' | 'SALIENTE' | 'INTERNA' | null; ocurridaEn: string;
  resumen: string; resultado: string | null; registradaPor: { id: string; nombre: string };
}
/** Un punto de un gráfico: clave estable (mes «2026-11», código), etiqueta legible y cantidad */
export interface Punto { clave: string; etiqueta: string; cantidad: number }
/** Series para los gráficos del inicio de cada rol; cada sección llega solo si el usuario tiene permiso para su área */
export interface Indicadores {
  calculadoAl: string;
  certificados: { vencimientosPorMes: Punto[]; emisionesPorMes: Punto[]; personalesPorMes: Punto[]; vigentesPorNorma: Punto[]; vigentesPorEsquema: Punto[] } | null;
  seguimientos: { deTodos: boolean; abiertasPorTipo: Punto[]; abiertasPorPrioridad: Punto[]; completadasPorSemana: Punto[] } | null;
  clientes: { porEstado: Punto[]; altasPorMes: Punto[] } | null;
}
export interface Notice { id: string; titulo: string; cuerpo: string; tipo: string; sujetoTipo: string; sujetoId: string | null; leida: boolean; creadoEn: string }
export interface AppUser {
  id: string; correo: string; nombre: string; estado: 'ACTIVO' | 'DESHABILITADO';
  roles: string[]; debeCambiarContrasena: boolean; mfaHabilitado: boolean;
  ultimoAccesoEn: string | null; creadoEn: string; version: number;
}
export interface AppRole { codigo: string; nombre: string; descripcion: string; permisos: string[] }
export interface Contact {
  id: string; nombreCompleto: string; cargo: string | null; correo: string | null;
  telefono: string | null; roles: string[]; esPrincipal: boolean; activo: boolean;
  notas: string | null; version: number;
}
export interface Address {
  id: string; tipo: 'FISCAL' | 'SEDE' | 'CORRESPONDENCIA'; nombre: string | null;
  direccion: string; distrito: string | null; provincia: string | null;
  departamento: string | null; codigoPais: string | null; ubigeo: string | null;
  referencia: string | null; version: number;
}
export type CertificateState = 'BORRADOR' | 'REVISADO' | 'EMITIDO' | 'SUSPENDIDO' | 'RETIRADO' | 'CANCELADO' | 'REEMPLAZADO';
export type Validity = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'SIN_FECHA';
export interface Certificate {
  id: string; expedienteId: string; codigo: string; norma: string; designacion: string; esquema: string;
  emitidoPorIndia: boolean; estado: CertificateState; vigencia: Validity;
  cliente: { id: string; razonSocial: string; tipoDocumento: string | null; numeroDocumento: string | null; codigoPais: string };
  paisMarca: string; marcaManual: boolean; alcance: string | null;
  fechaOtorgamiento: string | null; fechaEmision: string | null; fechaExpiracion: string | null;
  tienePdf: boolean; documentoPdfId: string | null; urlDocumentoLegado: string | null;
  /** Solo el certificado de IQC Global los lleva; nulos en los demás esquemas */
  subdivision: string | null; clase: string | null; procesosNoAplicables: string | null; anexos: string | null; version: number;
}
export interface PdfVersion { numero: number; documentoId: string; nombre: string; tamanoBytes: number; motivo: string | null; subidoPor: { id: string; nombre: string } | null; subidoEn: string; vigente: boolean }
export interface ConsultLink { certificadoId: string; codigo: string; token: string; url: string; paisMarca: string; marca: string }
/** Una cuenta de correo del servidor y si tiene credenciales, sin su contraseña */
export interface MailAccount { cuenta: string; configurado: boolean; remitente: string | null; servidor: string | null }
/* Bandeja de correo */
export type MailType = 'COTIZACION' | 'PAGO' | 'AUDITORIA' | 'CERTIFICADO' | 'RECLAMO' | 'APELACION' | 'PUBLICIDAD' | 'REBOTE' | 'SOSPECHOSO' | 'OTRO';
/** Correo no deseado: no entra en la bandeja ni en sus contadores; se ve aparte, en «No deseado» */
export const NO_DESEADOS: readonly MailType[] = ['PUBLICIDAD', 'REBOTE', 'SOSPECHOSO'];
export type MailState = 'NUEVO' | 'EN_CURSO' | 'ATENDIDO' | 'DESCARTADO';
export interface MailSummary {
  id: string; cuenta: string; remitenteCorreo: string; remitenteNombre: string | null; asunto: string; fecha: string; extracto: string;
  tipo: MailType; origenTipo: 'REGLA' | 'MANUAL' | 'IA'; estado: MailState; responsableId: string | null; clienteId: string | null;
  adjuntos: number; version: number;
}
export interface MailAttachment { indice: number; nombre: string; tipo: string; tamano: number }
export interface MailSent {
  id: string; cuenta: string; para: string; asunto: string; texto: string; messageId: string | null;
  correoRecibidoId: string | null; enviadoPor: string | null; enviadoEn: string; adjuntos: MailAttachment[];
}
/** Una fila de «Todos»: un correo recibido o uno enviado. `id` es el del correo que lleva dentro */
export interface MailItem { id: string; sentido: 'RECIBIDO' | 'ENVIADO'; fecha: string; recibido: MailSummary | null; enviado: MailSent | null }
export interface MailThreadItem { id: string; asunto: string; remitenteCorreo: string; fecha: string }
export interface MailDetail extends Omit<MailSummary, 'extracto' | 'adjuntos' | 'clienteId'> {
  para: string | null; cc: string | null; texto: string; textoTruncado: boolean; motivoTipo: string | null;
  cliente: { id: string; razonSocial: string } | null; tieneEml: boolean;
  adjuntos: MailAttachment[]; hilo: MailThreadItem[]; respuestas: MailSent[];
}
/** El correo con su formato, ya limpio por el servidor; `html` nulo si se muestra como texto. `incrustados`: adjuntos que ya se ven en el mensaje */
export interface MailContent { html: string | null; imagenesExternas: number; incrustados: number[] }
export interface MailCounters { nuevos: number; enCurso: number; publicidad: number; nuevosPorCuenta: Record<string, number>; nuevosPorTipo: Partial<Record<MailType, number>> }
export interface MailSyncAccount { cuenta: string; sincronizable: boolean; ultimaPasada: string | null; nuevosUltimaPasada: number; error: string | null }
export interface MailSyncRun { enCurso: boolean; cuentas: Array<{ cuenta: string; nuevos: number; error: string | null }> }
export interface MailQuery {
  cuenta?: string; tipo?: MailType; estado?: MailState; texto?: string; desde?: string; hasta?: string;
  sinAtender?: boolean; incluirPublicidad?: boolean; soloNoDeseados?: boolean; pagina?: number; tamano?: number;
}
/** Asistente de correo (IA): siempre propone, nunca envía ni cambia nada por su cuenta */
export interface MailAssistantStatus { disponible: boolean; motivo?: string | null }
export interface MailAiSummary { resumen: string; puntosClave: string[]; accionSugerida?: string | null; tipoSugerido?: MailType | null }
export interface MailAiDraft { asunto: string; cuerpo: string }
export interface MailAiAnswer { respuesta: string; correos: Array<{ id: string; asunto: string; remitenteCorreo: string; fecha: string }> }
export interface DirectRegistration { expedienteId: string; expedienteCodigo: string; certificados: Certificate[]; vigilancias: number; tareas: number }
/** normasPermitidas: las que emite el esquema (p. ej. SAE: ISO 14001:2015 y 37001:2016/2025); vacía = cualquiera del catálogo */
export interface Scheme { codigo: string; nombre: string; organismoAcreditador: string; prefijoCertificado: string; normasPermitidas?: Array<{ norma: string; edicion: string }> }
export interface Standard { codigo: string; nombreCorto: string; titulo: string; ediciones: Array<{ edicion: string; designacion: string; vigente: boolean }> }
export interface Country { codigo: string; nombre: string; moneda: string; nombreImpuesto: string; tasaImpuesto: number }
export interface Brand {
  codigoPais: string; nombrePais: string; nombre: string; urlConsulta: string; sitioWeb: string | null; correo: string | null;
  telefono: string | null; direccion: string | null; logoDocumentoId: string | null; predeterminada: boolean; actualizadoEn: string | null; version: number | null;
}
export interface PublicationRun { habilitada: boolean; ejecutada: boolean; revisados: number; publicados: number; sinCambios: number; fallidos: number; ejecutadaEn: string }
export interface PublicationStatus {
  habilitada: boolean; paises: string[]; publicados: number;
  errores: Array<{ certificadoId: string; intentos: number; error: string; ultimoIntentoEn: string }>; ultimaPasada: PublicationRun | null;
}
export interface StoredDocument { id: string; nombreOriginal: string; tipoContenido: string; tamanoBytes: number }
export interface BrandSummary { codigoPais: string; vigentes: number; porVencer: number; vencidos: number; suspendidos: number; retirados: number }
export interface PersonalSummary { codigoPais: string; emitidos: number; anulados: number }
export type PersonalState = 'EMITIDO' | 'ANULADO';
export interface Person { id: string; codigoPais: string; tipoDocumento: string; numeroDocumento: string; nombres: string; correo: string | null; telefono: string | null }
export interface PersonalCertificate {
  id: string; codigo: string; estado: PersonalState; persona: Person | null; curso: string; normaReferencia: string | null;
  normaAnio: string | null; subtitulo: string | null; descripcion: string | null; duracionHoras: number | null; modalidad: string | null;
  fechaInicio: string | null; fechaFin: string | null; fechaEmision: string; entrenador: string | null; motivoAnulacion: string | null;
  documentoPdfId: string | null; urlDocumentoLegado: string | null; tienePdf: boolean; urlConsulta: string; actualizadoEn: string; version: number;
  /** anulado por error de registro: no se muestra en la consulta pública y se puede eliminar */
  anuladoPorError: boolean;
}
export interface DocumentType { codigo: string; etiqueta: string; ayuda: string; /** regla del número (expresión regular), la misma que aplica la API */ patron?: string }
export type RegistrationMode = 'MANUAL' | 'AUTOMATIZADO' | 'PLANTILLA';
export interface Tools { modosEmpresarial: RegistrationMode[]; modosPersonal: RegistrationMode[]; autocompletado: boolean; generacionPdf: boolean; ia: boolean; automatizaciones: boolean }
export interface BusinessReading { codigo: string | null; esquema: string | null; titular: string | null; direccion: string | null; normaTexto: string | null; normaNombre: string | null; edicion: string | null; alcance: string | null; ciclo: number | null; fechaOtorgamiento: string | null; fechaEmision: string | null; limiteVigilancia1: string | null; limiteVigilancia2: string | null; fechaExpiracion: string | null; subdivision: string | null; clase: string | null; procesosNoAplicables: string | null; anexos: string | null }
export interface PersonalReading { codigo: string | null; nombres: string | null; tipoDocumento: string | null; numeroDocumento: string | null; curso: string | null; normaReferencia: string | null; normaAnio: string | null; subtitulo: string | null; descripcion: string | null; duracionHoras: number | null; modalidad: string | null; fechaInicio: string | null; fechaFin: string | null; fechaEmision: string | null; entrenador: string | null }
export interface PdfReading { formato: 'INACAL_SAE' | 'IQC_GLOBAL' | 'PERSONAL' | 'DESCONOCIDO'; origen: 'LOCAL' | 'IA'; empresarial: BusinessReading | null; normaCodigo: string | null; edicionValida: boolean; personal: PersonalReading | null; advertencias: string[] }
export interface OrgParameter {
  clave: string; valor: string; porDefecto: boolean; admitidos: string[]; actualizadoEn: string | null;
  /** Si MASTER puede apagarla a una persona concreta, y a quiénes se la apagó */
  porPersona: boolean; desactivadoPara: string[];
}
export interface DatosRuc { ruc: string; razonSocial: string; direccion: string; distrito: string; provincia: string; departamento: string }
export interface DatosDni { dni: string; nombres: string; apellidos: string; nombreCompleto: string }
export type QuoteState = 'BORRADOR' | 'ENVIADA' | 'ACEPTADA' | 'RECHAZADA' | 'ANULADA';
export type QuoteService = 'CERTIFICACION_INICIAL' | 'RECERTIFICACION' | 'AMPLIACION' | 'VIGILANCIA' | 'OTRO';
export interface QuoteClient { id: string; razonSocial: string; tipoDocumento: string | null; numeroDocumento: string | null; codigoPais: string | null }
export interface QuoteItem { id: string; normaCodigo: string | null; normaNombre: string | null; edicion: string | null; descripcion: string; diasAuditor: number; monto: number }
export interface QuoteSummary {
  id: string; numero: string; cliente: QuoteClient; tipoServicio: QuoteService; normas: string[]; moneda: string; total: number;
  estado: QuoteState; fechaEmision: string; enviadaEn: string | null; respondidaEn: string | null; diasSinRespuesta: number | null;
  responsable: { id: string; nombre: string };
  /** Cuántas evidencias se esperan según el estado y aún no están */
  evidenciasFaltantes: number; version: number;
}
export interface Quote {
  id: string; numero: string; cliente: QuoteClient; contactoNombre: string | null; contactoCorreo: string | null; esquemaCodigo: string | null;
  tipoServicio: QuoteService; alcance: string | null; numeroSedes: number; sedesDetalle: string | null; moneda: string; nombreImpuesto: string;
  tasaImpuesto: number; tarifaDia: number | null; subtotal: number; impuesto: number; total: number; diasAuditorTotal: number;
  validezDias: number; validaHasta: string; condicionesPago: string | null; notas: string | null; estado: QuoteState; fechaEmision: string;
  enviadaEn: string | null; destinatarios: string | null; respondidaEn: string | null; motivoRespuesta: string | null;
  diasSinRespuesta: number | null; responsable: { id: string; nombre: string }; creadoPor: { id: string; nombre: string } | null;
  items: QuoteItem[]; /** los procesos que se abrieron desde ella, uno por acreditadora */ procesos: QuoteProcess[]; version: number;
}
export interface QuoteProcess { id: string; esquema: string; acreditadora: string; estado: ProcessState; paso: string; normas: string[]; llevaContrato: boolean }
export type EvidenceType = 'SOLICITUD' | 'CALCULO_DIAS' | 'PROPUESTA' | 'RESPUESTA' | 'CONTRATO' | 'OTRO';
export interface QuoteEvidence {
  id: string; tipo: EvidenceType; nombre: string; tipoContenido: string; tamano: number; sha256: string; descripcion: string | null;
  subidaPor: { id: string; nombre: string } | null; subidaEn: string; retiradaPor: { id: string; nombre: string } | null; retiradaEn: string | null; motivoRetiro: string | null;
}
export interface QuoteEvidences { evidencias: QuoteEvidence[]; faltantes: EvidenceType[] }
export type SurveyService = 'CERTIFICACION' | 'VIGILANCIA' | 'RECERTIFICACION' | 'OTRO';
export type SurveyQuestion = 'ATENCION' | 'PLANIFICACION' | 'EQUIPO_AUDITOR' | 'INFORME' | 'PLAZOS' | 'SATISFACCION';
export interface Survey {
  id: string; cliente: { id: string; nombre: string }; documentoCliente: string | null; servicio: SurveyService; servicioNombre: string; anio: number; normas: string[];
  estado: 'PENDIENTE' | 'VENCIDA' | 'RESPONDIDA' | 'ANULADA'; enlace: string | null; venceEn: string; creadaPor: string | null; creadaEn: string; enviadaEn: string | null; enviadaA: string | null; motivoAnulacion: string | null;
  /** Calificaciones de 1 a 5; las que el cliente marcó «No aplica» no vienen */
  respuesta: { en: string; nombre: string; cargo: string | null; calificaciones: Partial<Record<SurveyQuestion, number>>; recomendacion: number; comentario: string | null; requiereAtencion: boolean } | null;
}
export interface SurveyGroup { clave: string; nombre: string; respuestas: number; satisfechos: number }
export interface SurveyResults {
  encuestas: number; respondidas: number; requierenAtencion: number; satisfechos: number | null; recomendacionNeta: number | null;
  preguntas: Array<{ pregunta: SurveyQuestion; titulo: string; promedio: number | null; respuestas: number }>; distribucion: number[];
  porServicio: SurveyGroup[]; porNorma: SurveyGroup[]; anios: number[]; normas: Array<{ codigo: string; nombre: string }>;
}
export interface SurveySendingProposal {
  cuentas: Array<{ cuenta: string; remitente: string }>; cuentaSugerida: string | null; contactos: Array<{ nombre: string; cargo: string | null; correo: string; principal: boolean }>; asunto: string; texto: string;
}
export interface QuoteCounts { borradores: number; enviadas: number; enviadasSinRespuesta: number; aceptadasMes: number; emitidasMes: number; conversion12Meses: number | null; diasSinRespuesta: number;
  /** Todas las de cada estado; un estado sin ninguna no viene */
  porEstado: Partial<Record<QuoteState, number>> }
export interface RequestAnalysis {
  origen: 'LOCAL' | 'IA'; resumen: string | null; puntosClave: string[]; faltantes: string[]; advertencias: string[];
  empresa: { ruc: string | null; razonSocial: string | null; direccion: string | null; distrito: string | null; provincia: string | null; departamento: string | null; clienteId: string | null; clienteRazonSocial: string | null };
  contacto: { nombre: string | null; cargo: string | null; correo: string | null; telefono: string | null };
  tipoServicio: QuoteService; normas: Array<{ codigo: string; nombre: string; edicion: string | null }>;
  alcance: string | null; numeroSedes: number | null; sedesDetalle: string | null; numeroTrabajadores: number | null; plazo: string | null;
  /** Lo que la API leyó del archivo y del texto pegado (con remitente, fecha y asunto si era un correo) */
  texto: string;
}
export type LetterType = 'CERTIFICACION' | 'CONTINUIDAD' | 'SUSPENSION_PAGO' | 'LIBRE';
export interface LetterTypeInfo { codigo: LetterType; nombre: string; descripcion: string; requiereCertificados: boolean }
export interface LetterCertificate { id: string; codigo: string; norma: string; sistema: string; alcance: string | null; estado: string; fechaExpiracion: string | null }
export interface LetterSigner { usuarioId: string; nombre: string; cargo: string }
export interface MySignature { tieneFirma: boolean; nombreUsuario: string | null; nombreMostrado: string | null; cargo: string | null; actualizadoEn: string | null }
export interface LetterSummary {
  id: string; numero: string; tipo: LetterType; tipoNombre: string; cliente: { id: string; nombre: string | null }; asunto: string;
  fecha: string; firmante: string | null; creadoPor: string | null; creadoEn: string;
  /** último envío por correo; nulos si nunca se envió */
  enviadaEn: string | null; enviadaA: string | null;
}
export interface LetterSending { id: string; cuenta: string; para: string; asunto: string; enviadoPor: string | null; enviadoEn: string }
/** Lo que el panel propone al enviar una carta por correo */
export interface LetterSendingProposal {
  cuentas: { cuenta: string; remitente: string }[]; cuentaSugerida: string | null;
  contactos: { nombre: string; cargo: string | null; correo: string; principal: boolean }[];
  asunto: string; texto: string; envios: LetterSending[];
}
/** Pedido de vista previa o de emisión de una carta; los campos que no usa el tipo se ignoran */
export interface LetterRequest {
  tipo: LetterType; clienteId: string; certificadoIds: string[]; fecha: string | null; ciudad: string | null; firmanteId: string | null;
  tipoServicio: string | null; etapa: string | null; alcance: string | null; asunto: string | null; cuerpo: string | null;
}
/** Tablero de procesos de certificación (ADR-065): de la solicitud al IAF, por empresa y acreditadora */
export type ProcessType = 'INICIAL' | 'VIGILANCIA_1' | 'VIGILANCIA_2' | 'RENOVACION';
export type ProcessState = 'ABIERTO' | 'TERMINADO' | 'RECHAZADO' | 'CANCELADO';
export type ProcessArea = 'COMERCIAL' | 'OPERACIONES' | 'JEFATURA_TECNICA' | 'CERTIFICADOS' | 'ADMINISTRACION' | 'CLIENTE' | 'INDIA';
export type StepState = 'PENDIENTE' | 'ACTUAL' | 'HECHO' | 'OMITIDO';
export type FormState = 'PENDIENTE' | 'ENVIADO' | 'LISTO' | 'NO_APLICA';
export interface ProcessStandard {
  codigo: string; nombre: string; edicion: string; designacion: string;
  /** Cuándo se publicó en IQC Core el certificado de este proceso (lo detecta la API) y cuándo se subió al IAF (a mano) */
  iqcCoreEn: string | null; certificado: string | null; iafEn: string | null; iafEnlace: string | null;
}
export interface ProcessDeadline { texto: string; fecha: string }
export interface ProcessSummary {
  id: string; cliente: { id: string; nombre: string; documento: string | null; codigoPais: string | null }; esquema: string; esquemaNombre: string; tipo: ProcessType; tipoNombre: string;
  estado: ProcessState; normas: ProcessStandard[]; paso: string; pasoNombre: string; posicion: number; total: number; pasoDesde: string; dias: number; esperaA: ProcessArea; esperaNombre: string;
  faltantes: number; pagosPendientes: number; pagoAtrasado: boolean; plazo: ProcessDeadline | null; atrasado: boolean; iniciadoEn: string; cerradoEn: string | null; motivoCierre: string | null;
}
export interface ProcessFile { id: string; nombre: string; tamano: number; subidoPor: string; subidoEn: string; retiradoPor: string | null; retiradoEn: string | null; motivoRetiro: string | null;
  deCotizacion: boolean; /** lleva precios y esta persona no puede ver cotizaciones */ reservado: boolean }
export interface ProcessForm {
  id: string; codigo: string | null; nombre: string; version: string | null; firmaCliente: boolean; condicion: 'REMOTA' | 'INTEGRADA' | 'OPCIONAL' | null; estado: FormState; falta: boolean; nota: string | null;
  actualizadoPor: string | null; actualizadoEn: string | null; archivos: ProcessFile[];
}
export interface ProcessStep { paso: string; nombre: string; estado: StepState; desde: string | null; hasta: string | null; hechoPor: string | null; omitible: boolean; formatos: ProcessForm[] }
export interface ProcessPayment { numero: number; concepto: string; venceEn: string | null; /** la fecha sale de la regla de la cotización */ calculado: boolean; pagadoEn: string | null; atrasado: boolean }
export interface ProcessDetail {
  resumen: ProcessSummary; pasos: ProcessStep[]; pagos: ProcessPayment[]; plazos: ProcessDeadline[]; /** lo que falta para completar el paso actual */ faltan: string[];
  /** por qué no se puede completar todavía; nulo si se puede */ bloqueo: string | null; remota: boolean; fase1En: string | null; fase2En: string | null; fase2Fin: string | null; limiteEn: string | null;
  notas: string | null; decididoPor: string | null; decididoEn: string | null; creadoPor: string; creadoEn: string; cotizacion: { id: string; numero: string } | null; historial: { en: string; por: string; hecho: string; motivo: string | null }[];
}
export interface ProcessOption { codigo: string; nombre: string }
export interface ProcessScheme {
  codigo: string; nombre: string; tipos: { codigo: ProcessType; nombre: string; pasos: ProcessOption[] }[]; normas: { codigo: string; nombre: string; ediciones: string[] }[];
}
export interface ProcessOptions { esquemas: ProcessScheme[]; areas: { codigo: ProcessArea; nombre: string }[] }
export interface ProcessCertificate { codigo: string; norma: string; edicion: string; designacion: string; expiracion: string | null; primeraVigilancia: string | null; segundaVigilancia: string | null }
export interface CatalogForm {
  id: string; esquema: string; esquemaNombre: string; paso: string; pasoNombre: string; tipos: ProcessType[]; codigo: string | null; nombre: string; version: string | null; firmaCliente: boolean;
  condicion: ProcessForm['condicion']; activo: boolean;
}
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

/** Token CSRF que exige la API en toda solicitud que cambia algo (y en las vistas previas, que son POST) */
async function csrfToken(): Promise<string> {
  let csrf: Response;
  try { csrf = await fetch(`${BASE}/autenticacion/csrf`, { credentials: CREDENTIALS }); }
  catch { throw new ApiError('No se pudo conectar con la API. Verifica que el servidor esté iniciado.', 0); }
  if (!csrf.ok) throw new ApiError('No se pudo preparar la solicitud. Intenta de nuevo.', csrf.status);
  return ((await csrf.json()) as { token: string }).token;
}
/**
 * Caché de lecturas (10/12/2026). El servidor está en Alemania y cada llamada cuesta ~200 ms de ida y vuelta desde Perú:
 * - Un GET repetido dentro de `VIGENCIA_MS` se responde de memoria (volver a una pantalla, repetir una búsqueda, paginar atrás).
 * - Dos GET iguales a la vez comparten la misma llamada.
 * - Si la respuesta nueva es igual a la guardada, se devuelve el mismo objeto: React no vuelve a pintar lo que no cambió.
 * - Cualquier cambio que se haga (POST, PUT, PATCH, DELETE que termina bien) vacía la caché, para no mostrar datos viejos.
 * No se guardan la sesión, el contador de notificaciones ni los correos, que se renuevan solos y tienen su propia memoria, ni los
 *   procesos: los mueven varias áreas a la vez y hay que ver el paso real antes de avanzarlos.
 * Quien use estos datos no debe modificarlos en el sitio: son compartidos entre pantallas.
 */
const VIGENCIA_MS = 60_000;
const SIN_CACHE = [/^\/autenticacion\//, /^\/notificaciones\/contador/, /^\/correos\//, /^\/procesos(\?|\/[0-9a-f-]{36}$)/];
const guardadas = new Map<string, { en: number; texto: string; datos: unknown }>();
const enCurso = new Map<string, Promise<unknown>>();
/** Sube con cada vaciado: una lectura que salió antes de un cambio no se guarda al volver */
let generacion = 0;
/** Olvida todo lo leído; también al cerrar o iniciar sesión, que son POST */
export function vaciarCache() { guardadas.clear(); enCurso.clear(); generacion++; }

function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const lectura = (options.method ?? 'GET') === 'GET' && !SIN_CACHE.some(r => r.test(path));
  if (!lectura) return pedir<T>(path, options, false);
  const guardada = guardadas.get(path);
  if (guardada && Date.now() - guardada.en < VIGENCIA_MS) return Promise.resolve(guardada.datos as T);
  const pendiente = enCurso.get(path);
  if (pendiente) return pendiente as Promise<T>;
  const llamada: Promise<T> = pedir<T>(path, options, true).finally(() => { if (enCurso.get(path) === llamada) enCurso.delete(path); });
  enCurso.set(path, llamada);
  return llamada;
}

async function pedir<T>(path: string, options: RequestInit, guardar: boolean): Promise<T> {
  const turno = generacion;
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof URLSearchParams) && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (options.method && options.method !== 'GET') headers.set('X-XSRF-TOKEN', await csrfToken());
  let response: Response;
  try { response = await fetch(`${BASE}${path}`, { ...options, headers, credentials: CREDENTIALS }); }
  catch { throw new ApiError('No se pudo conectar con la API. Verifica que el servidor esté iniciado.', 0); }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as { detail?: string; title?: string };
    throw new ApiError(problem.detail || problem.title || `La solicitud falló (${response.status}).`, response.status);
  }
  const cambio = !!options.method && options.method !== 'GET';
  if (cambio) vaciarCache();
  // Sin contenido (204, o 202 sin cuerpo): no hay JSON que leer
  if (response.status === 204 || response.headers.get('content-length') === '0' || !response.headers.get('content-type')?.includes('json')) return undefined as T;
  if (!guardar) return response.json() as Promise<T>;
  const texto = await response.text(), anterior = guardadas.get(path);
  const datos = anterior && anterior.texto === texto ? anterior.datos : JSON.parse(texto);
  if (turno === generacion) guardadas.set(path, { en: Date.now(), texto, datos });
  return datos as T;
}
/** El cuerpo de un envío: JSON solo, o JSON (`datos`) y archivos juntos */
function conArchivos(data: object, archivos: File[]) {
  if (!archivos.length) return JSON.stringify(data);
  const body = new FormData();
  body.append('datos', new Blob([JSON.stringify(data)], { type: 'application/json' }));
  archivos.forEach(a => body.append('archivos', a, a.name));
  return body;
}
/** PDF dibujado por la API a partir de lo escrito en un formulario; no guarda nada. `señal` cancela la petición anterior */
async function previewPdf(path: string, body: object, signal: AbortSignal): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { method: 'POST', body: JSON.stringify(body), signal, credentials: CREDENTIALS,
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': await csrfToken() } });
  } catch (e) { if (signal.aborted) throw e; throw new ApiError('No se pudo conectar con la API. Verifica que el servidor esté iniciado.', 0); }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as { detail?: string; title?: string };
    throw new ApiError(problem.detail || problem.title || `La solicitud falló (${response.status}).`, response.status);
  }
  return response.blob();
}
export const api = {
  previewPdf,
  processes: (abiertos: boolean) => request<ProcessSummary[]>(`/procesos?abiertos=${abiertos}`),
  process: (id: string) => request<ProcessDetail>(`/procesos/${id}`),
  processOptions: () => request<ProcessOptions>('/procesos/opciones'),
  processCertificates: (clienteId: string, esquema: string) => request<ProcessCertificate[]>(`/procesos/certificados?${new URLSearchParams({ clienteId, esquema })}`),
  createProcess: (data: object) => request<ProcessDetail>('/procesos', { method: 'POST', body: JSON.stringify(data) }),
  updateProcess: (id: string, data: object) => request<ProcessDetail>(`/procesos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  processWaiting: (id: string, esperaA: ProcessArea) => request<ProcessDetail>(`/procesos/${id}/espera`, { method: 'PUT', body: JSON.stringify({ esperaA }) }),
  advanceProcess: (id: string, data: { paso: string; omitir?: boolean; favorable?: boolean; motivo?: string }) => request<ProcessDetail>(`/procesos/${id}/avance`, { method: 'POST', body: JSON.stringify(data) }),
  rewindProcess: (id: string, paso: string, motivo: string) => request<ProcessDetail>(`/procesos/${id}/retroceso`, { method: 'POST', body: JSON.stringify({ paso, motivo }) }),
  cancelProcess: (id: string, motivo: string) => request<ProcessDetail>(`/procesos/${id}/cancelacion`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  reopenProcess: (id: string, motivo: string) => request<ProcessDetail>(`/procesos/${id}/reapertura`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  addProcessForm: (id: string, data: object) => request<ProcessDetail>(`/procesos/${id}/documentos`, { method: 'POST', body: JSON.stringify(data) }),
  /** Cambia el estado de un documento del proceso y guarda sus archivos en la misma acción */
  saveProcessForm: (id: string, formato: string, estado: FormState, nota: string, archivos: File[]) => {
    const body = new FormData();
    body.append('estado', estado); if (nota) body.append('nota', nota);
    archivos.forEach(a => body.append('archivos', a, a.name));
    return request<ProcessDetail>(`/procesos/${id}/documentos/${formato}`, { method: 'POST', body });
  },
  withdrawProcessFile: (id: string, archivo: string, motivo: string) => request<ProcessDetail>(`/procesos/${id}/archivos/${archivo}/retiro`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  processFileUrl: (id: string, archivo: string) => `${BASE}/procesos/${id}/archivos/${archivo}/contenido`,
  processPayment: (id: string, numero: number, data: { venceEn: string | null; pagadoEn: string | null }) => request<ProcessDetail>(`/procesos/${id}/pagos/${numero}`, { method: 'PUT', body: JSON.stringify(data) }),
  processIaf: (id: string, norma: string, data: { en: string | null; enlace: string }) => request<ProcessDetail>(`/procesos/${id}/normas/${norma}/iaf`, { method: 'PUT', body: JSON.stringify(data) }),
  processCatalog: () => request<CatalogForm[]>('/procesos/catalogo'),
  updateCatalogForm: (id: string, data: object) => request<CatalogForm[]>(`/procesos/catalogo/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  mailAccounts: () => request<MailAccount[]>('/correos/estado'),
  sendTestMail: (cuenta: string, para: string) => request<void>('/correos/prueba', { method: 'POST', body: JSON.stringify({ cuenta, para }) }),
  /** Las cuentas desde las que se puede escribir: la ve quien responde correos, no solo quien configura el servidor */
  mailSendAccounts: () => request<MailAccount[]>('/correos/cuentas'),
  mailSentList: (q: { cuenta?: string; texto?: string; pagina: number; tamano: number }) =>
    request<Page<MailSent>>(`/correos/enviados?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`),
  mailPreview: (cuenta: string, cuerpo: string) => request<{ html: string }>('/correos/vista-previa', { method: 'POST', body: JSON.stringify({ cuenta, cuerpo }) }),
  mailInbox: (q: MailQuery) => request<Page<MailSummary>>(`/correos/bandeja?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`),
  mailAll: async (q: { cuenta?: string; texto?: string; desde?: string; hasta?: string; pagina: number; tamano: number }) => {
    const p = await request<Page<Omit<MailItem, 'id'>>>(`/correos/todos?${new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))}`);
    return { ...p, contenido: p.contenido.map(e => ({ ...e, id: (e.recibido ?? e.enviado)!.id })) } as Page<MailItem>;
  },
  mailMessage: (id: string) => request<MailDetail>(`/correos/bandeja/${id}`),
  mailContent: (id: string) => request<MailContent>(`/correos/bandeja/${id}/contenido`),
  updateMailMessage: (id: string, data: object) => request<MailDetail>(`/correos/bandeja/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  mailCounters: () => request<MailCounters>('/correos/bandeja/contadores'),
  mailSyncStatus: () => request<MailSyncAccount[]>('/correos/bandeja/sincronizacion'),
  mailSyncNow: () => request<MailSyncRun>('/correos/bandeja/sincronizacion', { method: 'POST' }),
  replyMail: (id: string, data: object, archivos: File[] = []) => request<MailSent>(`/correos/bandeja/${id}/respuestas`, { method: 'POST', body: conArchivos(data, archivos) }),
  composeMail: (data: object, archivos: File[] = []) => request<MailSent>('/correos/enviados', { method: 'POST', body: conArchivos(data, archivos) }),
  mailSentAttachmentUrl: (id: string, indice: number) => `${BASE}/correos/enviados/${id}/adjuntos/${indice}`,
  discardMailAds: () => request<{ descartados: number }>('/correos/bandeja/descartar-publicidad', { method: 'POST' }),
  reclassifyMail: () => request<{ revisados: number; cambiaron: number }>('/correos/bandeja/reclasificacion', { method: 'POST' }),
  mailAttachmentUrl: (id: string, indice: number) => `${BASE}/correos/bandeja/${id}/adjuntos/${indice}`,
  mailEmlUrl: (id: string) => `${BASE}/correos/bandeja/${id}/eml`,
  /** El .eml original como archivo, para que «Crear cotización» lo analice igual que uno soltado a mano */
  mailEmlFile: async (id: string, nombre: string) => {
    const r = await fetch(`${BASE}/correos/bandeja/${id}/eml`, { credentials: CREDENTIALS });
    if (!r.ok) throw new ApiError(`No se pudo abrir el correo original (${r.status}).`, r.status);
    return new File([await r.blob()], nombre, { type: 'message/rfc822' });
  },
  mailAssistantStatus: () => request<MailAssistantStatus>('/correos/asistente/estado'),
  mailAiSummary: (id: string) => request<MailAiSummary>(`/correos/bandeja/${id}/resumen`, { method: 'POST' }),
  mailAiDraft: (id: string, data: object) => request<MailAiDraft>(`/correos/bandeja/${id}/borrador-respuesta`, { method: 'POST', body: JSON.stringify(data) }),
  mailAiAsk: (data: object) => request<MailAiAnswer>('/correos/asistente/consulta', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<CurrentUser>('/autenticacion/yo'),
  login: (correo: string, contrasena: string) => request<void>('/autenticacion/inicio-sesion', { method: 'POST', body: new URLSearchParams({ correo, contrasena }) }),
  logout: () => request<void>('/autenticacion/cierre-sesion', { method: 'POST' }),
  forgotPassword: (correo: string) => request<void>('/autenticacion/olvido-contrasena', { method: 'POST', body: JSON.stringify({ correo }) }),
  setTemporaryPassword: (id: string, contrasenaTemporal: string, version: number) =>
    request<AppUser>(`/usuarios/${id}/contrasena-temporal`, { method: 'POST', body: JSON.stringify({ contrasenaTemporal, version }) }),
  changePassword: (contrasenaActual: string, contrasenaNueva: string) => request<void>('/autenticacion/cambio-contrasena', { method: 'POST', body: JSON.stringify({ contrasenaActual, contrasenaNueva }) }),
  clients: (query: URLSearchParams) => request<Page<ClientSummary>>(`/clientes?${query}`),
  client: (id: string) => request<ClientDetail>(`/clientes/${id}`),
  createClient: (data: object) => request<ClientDetail>('/clientes', { method: 'POST', body: JSON.stringify(data) }),
  updateClient: (id: string, data: object) => request<ClientDetail>(`/clientes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  archiveClient: (id: string, version: number) => request<ClientDetail>(`/clientes/${id}/archivo`, { method: 'POST', body: JSON.stringify({ version }) }),
  restoreClient: (id: string, version: number) => request<ClientDetail>(`/clientes/${id}/restauracion`, { method: 'POST', body: JSON.stringify({ version }) }),
  addContact: (clientId: string, data: object) => request<Contact>(`/clientes/${clientId}/contactos`, { method: 'POST', body: JSON.stringify(data) }),
  updateContact: (clientId: string, contactId: string, data: object) => request<Contact>(`/clientes/${clientId}/contactos/${contactId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteContact: (clientId: string, contactId: string) => request<void>(`/clientes/${clientId}/contactos/${contactId}`, { method: 'DELETE' }),
  addAddress: (clientId: string, data: object) => request<Address>(`/clientes/${clientId}/direcciones`, { method: 'POST', body: JSON.stringify(data) }),
  updateAddress: (clientId: string, addressId: string, data: object) => request<Address>(`/clientes/${clientId}/direcciones/${addressId}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteAddress: (clientId: string, addressId: string) => request<void>(`/clientes/${clientId}/direcciones/${addressId}`, { method: 'DELETE' }),
  taskCounts: () => request<TaskCounts>('/seguimientos/resumen'),
  indicators: () => request<Indicadores>('/indicadores'),
  activities: (clientId: string, page = 0) => request<Page<Activity>>(`/seguimientos/actividades?${new URLSearchParams({ clienteId: clientId, pagina: String(page), tamano: '10' })}`),
  addActivity: (data: object) => request<Activity>('/seguimientos/actividades', { method: 'POST', body: JSON.stringify(data) }),
  tasks: (query: URLSearchParams) => request<Page<TaskSummary>>(`/seguimientos/tareas?${query}`),
  task: (id: string) => request<TaskDetail>(`/seguimientos/tareas/${id}`),
  taskTypes: () => request<TaskType[]>('/seguimientos/tipos-tarea'),
  createTask: (data: object) => request<TaskDetail>('/seguimientos/tareas', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id: string, data: object) => request<TaskDetail>(`/seguimientos/tareas/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  completeTask: (id: string, data: object) => request<TaskDetail>(`/seguimientos/tareas/${id}/completado`, { method: 'POST', body: JSON.stringify(data) }),
  rescheduleTask: (id: string, data: object) => request<TaskDetail>(`/seguimientos/tareas/${id}/reprogramacion`, { method: 'POST', body: JSON.stringify(data) }),
  cancelTask: (id: string, data: object) => request<TaskDetail>(`/seguimientos/tareas/${id}/cancelacion`, { method: 'POST', body: JSON.stringify(data) }),
  notices: (query: URLSearchParams) => request<Page<Notice>>(`/notificaciones?${query}`),
  unreadNotices: () => request<{ noLeidas: number }>('/notificaciones/contador'),
  readNotice: (id: string) => request<Notice>(`/notificaciones/${id}/lectura`, { method: 'POST' }),
  readAllNotices: () => request<{ marcadas: number }>('/notificaciones/lectura', { method: 'POST' }),
  users: (query: URLSearchParams) => request<Page<AppUser>>(`/usuarios?${query}`),
  roles: () => request<AppRole[]>('/roles'),
  createUser: (data: object) => request<AppUser>('/usuarios', { method: 'POST', body: JSON.stringify(data) }),
  /** Si MASTER puede crear el buzón de correo de la empresa al dar de alta a alguien, y en qué dominio */
  mailboxStatus: () => request<{ disponible: boolean; dominio: string }>('/usuarios/buzones/estado'),
  /** Crea el buzón @dominio y el usuario con ese correo; la contraseña del buzón llega una sola vez */
  createUserWithMailbox: (data: object) => request<{ usuario: AppUser; correo: string; contrasenaBuzon: string }>('/usuarios/con-buzon', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id: string, data: object) => request<AppUser>(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  certificates: (query: URLSearchParams) => request<Page<Certificate>>(`/certificados?${query}`),
  certificate: (id: string) => request<Certificate>(`/certificados/${id}`),
  certificateExportUrl: (query: URLSearchParams) => `${BASE}/certificados/exportacion?${query}`,
  registerCertificates: (data: object) => request<DirectRegistration>('/certificados/registro-directo', { method: 'POST', body: JSON.stringify(data) }),
  /** Genera el PDF del certificado emitido con la plantilla y lo guarda como versión vigente */
  generateCertificatePdf: (id: string) => request<{ certificadoId: string; documentoId: string; nombreArchivo: string; tamanoBytes: number }>(`/certificados/${id}/pdf-plantilla`, { method: 'POST' }),
  setCertificatePdf: (id: string, data: object) => request<Certificate>(`/certificados/${id}/pdf`, { method: 'PUT', body: JSON.stringify(data) }),
  pdfVersions: (id: string) => request<PdfVersion[]>(`/certificados/${id}/pdf/versiones`),
  setCertificateState: (id: string, data: object) => request<Certificate>(`/certificados/${id}/estado`, { method: 'PUT', body: JSON.stringify(data) }),
  /** Elimina el certificado: sale del panel y de la consulta pública (motivo obligatorio, queda en la bitácora) */
  deleteCertificate: (id: string, data: { motivo: string; version: number }) =>
    request<void>(`/certificados/${id}/eliminacion`, { method: 'POST', body: JSON.stringify(data) }),
  setCertificateBrand: (id: string, data: object) => request<Certificate>(`/certificados/${id}/marca`, { method: 'PUT', body: JSON.stringify(data) }),
  consultLink: (id: string) => request<ConsultLink>(`/certificados/${id}/consulta`),
  qrUrl: (id: string, logo = true, tamano = 600) => `${BASE}/certificados/${id}/qr?${new URLSearchParams({ tamano: String(tamano), logo: String(logo) })}`,
  /** Padrón de SUNAT (vía la API): para completar formularios */
  padronRuc: (ruc: string) => request<DatosRuc>(`/padron/ruc/${encodeURIComponent(ruc)}`),
  padronDni: (dni: string) => request<DatosDni>(`/padron/dni/${encodeURIComponent(dni)}`),
  analyzeRequest: (data: FormData) => request<RequestAnalysis>('/cotizaciones/analisis-solicitud', { method: 'POST', body: data }),
  quotes: (query: URLSearchParams) => request<Page<QuoteSummary>>(`/cotizaciones?${query}`),
  letterTypes: () => request<LetterTypeInfo[]>('/cartas/tipos'),
  letters: (query: URLSearchParams) => request<Page<LetterSummary>>(`/cartas?${query}`),
  letterCertificates: (clienteId: string) => request<LetterCertificate[]>(`/cartas/clientes/${clienteId}/certificados`),
  letterSigners: () => request<LetterSigner[]>('/cartas/firmantes'),
  issueLetter: (data: LetterRequest) => request<LetterSummary>('/cartas', { method: 'POST', body: JSON.stringify(data) }),
  /** PDF o Word de una carta emitida, con la sesión (la API no se deja mostrar en marcos) */
  letterFile: async (id: string, formato: 'pdf' | 'word') => {
    const r = await fetch(`${BASE}/cartas/${id}/${formato}`, { credentials: CREDENTIALS });
    if (!r.ok) throw new ApiError(r.status === 404 ? 'La carta ya no existe.' : `No se pudo abrir la carta (${r.status}).`, r.status);
    return r.blob();
  },
  letterSendingProposal: (id: string) => request<LetterSendingProposal>(`/cartas/${id}/envio`),
  sendLetter: (id: string, data: { cuenta: string; para: string; asunto: string; texto: string }) =>
    request<LetterSending>(`/cartas/${id}/envios`, { method: 'POST', body: JSON.stringify(data) }),
  deleteLetter: (id: string) => request<void>(`/cartas/${id}`, { method: 'DELETE' }),
  mySignature: () => request<MySignature>('/cartas/mi-firma'),
  saveMySignature: (data: FormData) => request<MySignature>('/cartas/mi-firma', { method: 'PUT', body: data }),
  deleteMySignature: () => request<void>('/cartas/mi-firma', { method: 'DELETE' }),
  quoteCounts: () => request<QuoteCounts>('/cotizaciones/resumen'),
  quote: (id: string) => request<Quote>(`/cotizaciones/${id}`),
  /** Con la solicitud del cliente (archivo, texto pegado o ambos), que queda como su primera evidencia */
  createQuote: (data: object, solicitud?: { archivo: File | null; texto: string }) => {
    if (!solicitud?.archivo && !solicitud?.texto) return request<Quote>('/cotizaciones', { method: 'POST', body: JSON.stringify(data) });
    const body = new FormData();
    body.append('datos', new Blob([JSON.stringify(data)], { type: 'application/json' }));
    if (solicitud.archivo) body.append('archivo', solicitud.archivo, solicitud.archivo.name);
    if (solicitud.texto) body.append('texto', solicitud.texto);
    return request<Quote>('/cotizaciones', { method: 'POST', body });
  },
  surveys: (query: URLSearchParams) => request<Page<Survey>>(`/encuestas?${query}`),
  surveyResults: (query: URLSearchParams) => request<SurveyResults>(`/encuestas/resultados?${query}`),
  surveysExcelUrl: (query: URLSearchParams) => `${BASE}/encuestas/excel?${query}`,
  createSurvey: (data: { clienteId: string; servicio: SurveyService; anio: number }) => request<Survey>('/encuestas', { method: 'POST', body: JSON.stringify(data) }),
  surveySendingProposal: (id: string) => request<SurveySendingProposal>(`/encuestas/${id}/envio`),
  sendSurvey: (id: string, data: { cuenta: string; para: string; asunto: string; texto: string }) => request<Survey>(`/encuestas/${id}/envios`, { method: 'POST', body: JSON.stringify(data) }),
  voidSurvey: (id: string, motivo: string) => request<Survey>(`/encuestas/${id}/anulacion`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  quoteEvidences: (id: string) => request<QuoteEvidences>(`/cotizaciones/${id}/evidencias`),
  addQuoteEvidence: (id: string, tipo: EvidenceType, archivo: File, descripcion = '') => {
    const body = new FormData();
    body.append('tipo', tipo); body.append('archivo', archivo, archivo.name);
    if (descripcion) body.append('descripcion', descripcion);
    return request<QuoteEvidences>(`/cotizaciones/${id}/evidencias`, { method: 'POST', body });
  },
  withdrawQuoteEvidence: (id: string, evidencia: string, motivo: string) => request<QuoteEvidences>(`/cotizaciones/${id}/evidencias/${evidencia}/retiro`, { method: 'POST', body: JSON.stringify({ motivo }) }),
  quoteEvidenceUrl: (id: string, evidencia: string) => `${BASE}/cotizaciones/${id}/evidencias/${evidencia}/contenido`,
  quoteEvidencesZipUrl: (id: string) => `${BASE}/cotizaciones/${id}/evidencias/zip`,
  updateQuote: (id: string, data: object) => request<Quote>(`/cotizaciones/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  sendQuote: (id: string, data: object) => request<Quote>(`/cotizaciones/${id}/envio`, { method: 'POST', body: JSON.stringify(data) }),
  answerQuote: (id: string, data: object) => request<Quote>(`/cotizaciones/${id}/respuesta`, { method: 'POST', body: JSON.stringify(data) }),
  voidQuote: (id: string, data: object) => request<Quote>(`/cotizaciones/${id}/anulacion`, { method: 'POST', body: JSON.stringify(data) }),
  /** «Cotizar de nuevo»: borrador nuevo a partir de una aceptada, rechazada o anulada; la original no cambia */
  duplicateQuote: (id: string) => request<Quote>(`/cotizaciones/${id}/duplicado`, { method: 'POST' }),
  /** «Corregir» una enviada: borrador nuevo y la original anulada como «Reemplazada por COT-…» (ADR-062) */
  /** Solo un borrador (ADR-064); una enviada se anula */
  deleteQuote: (id: string, version: number) => request<void>(`/cotizaciones/${id}?version=${version}`, { method: 'DELETE' }),
  correctQuote: (id: string, version: number) => request<Quote>(`/cotizaciones/${id}/correccion`, { method: 'POST', body: JSON.stringify({ version }) }),
  documentUrl: (id: string) => `${BASE}/documentos/${id}/contenido`,
  /** El documento como Blob, con la sesión: la API no se deja mostrar en marcos (X-Frame-Options), su copia local sí */
  documentBlob: async (id: string) => {
    const r = await fetch(`${BASE}/documentos/${id}/contenido`, { credentials: CREDENTIALS });
    if (!r.ok) throw new ApiError(r.status === 404 ? 'El documento ya no existe.' : `No se pudo abrir el documento (${r.status}).`, r.status);
    return r.blob();
  },
  uploadDocument: (categoria: string, file: File) => { const body = new FormData(); body.append('archivo', file); return request<StoredDocument>(`/documentos?${new URLSearchParams({ categoria })}`, { method: 'POST', body }); },
  schemes: () => request<Scheme[]>('/catalogos/esquemas-acreditacion'),
  standards: () => request<Standard[]>('/catalogos/normas'),
  countries: () => request<Country[]>('/catalogos/paises'),
  brands: () => request<Brand[]>('/marcas'),
  saveBrand: (pais: string, data: object) => request<Brand>(`/marcas/${pais}`, { method: 'PUT', body: JSON.stringify(data) }),
  publication: () => request<PublicationStatus>('/publicacion'),
  publish: (forzar: boolean) => request<PublicationRun>(`/publicacion?forzar=${forzar}`, { method: 'POST' }),
  certificateSummary: () => request<BrandSummary[]>('/certificados/resumen'),
  personalCertificates: (query: URLSearchParams) => request<Page<PersonalCertificate>>(`/certificados-personales?${query}`),
  personalCertificate: (id: string) => request<PersonalCertificate>(`/certificados-personales/${id}`),
  personalSummary: () => request<PersonalSummary[]>('/certificados-personales/resumen'),
  documentTypes: () => request<Record<string, DocumentType[]>>('/certificados-personales/tipos-documento'),
  personByDocument: (pais: string, tipo: string, numero: string) => request<Person>(`/certificados-personales/personas?${new URLSearchParams({ pais, tipo, numero })}`),
  registerPersonal: (data: object) => request<PersonalCertificate>('/certificados-personales', { method: 'POST', body: JSON.stringify(data) }),
  correctPersonal: (id: string, data: object) => request<PersonalCertificate>(`/certificados-personales/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePersonal: (id: string, version: number) => request<void>(`/certificados-personales/${id}?version=${version}`, { method: 'DELETE' }),
  voidPersonal: (id: string, data: object) => request<PersonalCertificate>(`/certificados-personales/${id}/anulacion`, { method: 'POST', body: JSON.stringify(data) }),
  generatePersonalPdf: (id: string) => request<PersonalCertificate>(`/certificados-personales/${id}/pdf-plantilla`, { method: 'POST' }),
  setPersonalPdf: (id: string, data: object) => request<PersonalCertificate>(`/certificados-personales/${id}/pdf`, { method: 'PUT', body: JSON.stringify(data) }),
  tools: () => request<Tools>('/certificados/herramientas'),
  readPdf: (tipo: 'EMPRESARIAL' | 'PERSONAL', documentoId: string) => request<PdfReading>('/certificados/lectura', { method: 'POST', body: JSON.stringify({ tipo, documentoId }) }),
  parameters: () => request<OrgParameter[]>('/organizacion/parametros'),
  setParameter: (clave: string, valor: string) => request<OrgParameter>(`/organizacion/parametros/${clave}`, { method: 'PUT', body: JSON.stringify({ valor }) }),
  setParameterForPerson: (clave: string, usuarioId: string, habilitado: boolean) =>
    request<OrgParameter>(`/organizacion/parametros/${clave}/personas/${usuarioId}`, { method: 'PUT', body: JSON.stringify({ habilitado }) }),
  assignRoles: (id: string, data: object) => request<AppUser>(`/usuarios/${id}/roles`, { method: 'PUT', body: JSON.stringify(data) }),
};

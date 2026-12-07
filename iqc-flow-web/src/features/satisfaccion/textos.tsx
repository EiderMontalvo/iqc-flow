import type { Survey, SurveyQuestion, SurveyService } from '../../lib/api';
import { day } from '../../lib/format';

export const SERVICIOS: Record<SurveyService, string> = {
  CERTIFICACION: 'Certificación inicial', VIGILANCIA: 'Auditoría de vigilancia', RECERTIFICACION: 'Recertificación', OTRO: 'Otro servicio',
};
/** En el orden en que las responde el cliente */
export const PREGUNTAS: Record<SurveyQuestion, string> = {
  ATENCION: 'Atención de IQC', PLANIFICACION: 'Planificación del servicio', EQUIPO_AUDITOR: 'Equipo auditor', INFORME: 'Informe de auditoría',
  PLAZOS: 'Cumplimiento de plazos', SATISFACCION: 'Satisfacción general',
};

/** Estado en palabra y tinta. «Requiere atención» manda sobre «Respondida»: es lo que hay que hacer */
export function EstadoEncuesta({ encuesta: e }: { encuesta: Survey }) {
  if (e.estado === 'RESPONDIDA') return <span className={`cert-tag ${e.respuesta?.requiereAtencion ? 'cot-rechazada' : 'cot-aceptada'}`}>{e.respuesta?.requiereAtencion ? 'Requiere atención' : 'Respondida'}</span>;
  if (e.estado === 'ANULADA') return <span className="cert-tag cot-anulada">Anulada</span>;
  if (e.estado === 'VENCIDA') return <span className="cert-tag cot-anulada">Venció el {day(e.venceEn)}</span>;
  return <span className={`cert-tag ${e.enviadaEn ? 'cot-enviada' : 'cot-borrador'}`}>{e.enviadaEn ? 'Esperando respuesta' : 'Sin enviar'}</span>;
}

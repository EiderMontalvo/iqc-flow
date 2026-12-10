import type { Quote } from '../../lib/api';
import { day } from '../../lib/format';

/** Pestaña «Historial»: los hitos de la cotización en orden (emitida, enviada, respuesta o anulación) */
export function HistorialCotizacion({ q }: { q: Quote }) {
  return <ol className="cot-historial">
    <li><strong>Emitida</strong><span>{day(q.fechaEmision)}{q.creadoPor ? ` · ${q.creadoPor.nombre}` : ''}</span></li>
    {q.enviadaEn && <li><strong>Enviada</strong><span>{day(q.enviadaEn)}{q.destinatarios ? ` · ${q.destinatarios}` : ''}</span></li>}
    {q.respondidaEn && <li><strong>{q.estado === 'ANULADA' ? 'Anulada' : q.estado === 'ACEPTADA' ? 'Aceptada por el cliente' : 'Rechazada por el cliente'}</strong>
      <span>{day(q.respondidaEn)}{q.motivoRespuesta ? ` · ${q.motivoRespuesta}` : ''}</span></li>}
  </ol>;
}

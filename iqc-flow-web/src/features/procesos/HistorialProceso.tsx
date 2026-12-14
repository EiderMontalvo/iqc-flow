import type { ProcessDetail } from '../../lib/api';
import { stamp } from '../../lib/format';

/** Todo lo que pasó, lo último primero, con quién lo hizo y su motivo */
export function HistorialProceso({ p }: { p: ProcessDetail }) {
  return <ol className="cot-historial">{p.historial.map((h, i) => <li key={`${h.en}-${i}`}><strong>{h.hecho}</strong>{h.motivo && <span>Motivo: {h.motivo}</span>}<span>{h.por}, {stamp(h.en)}</span></li>)}</ol>;
}

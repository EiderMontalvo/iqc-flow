import type { ProcessOptions, ProcessType, Quote, QuoteService } from '../../lib/api';

/** Qué proceso abre cada servicio cotizado. Una ampliación u otro servicio no dicen cuál, así que se elige a mano */
export const TIPO_DE_SERVICIO: Partial<Record<QuoteService, ProcessType>> = { CERTIFICACION_INICIAL: 'INICIAL', RECERTIFICACION: 'RENOVACION', VIGILANCIA: 'VIGILANCIA_1' };

/** Las normas cotizadas que aún no tienen proceso: una cotización abre uno por acreditadora */
export function normasSinProceso(q: Quote) {
  const abiertas = new Set(q.procesos.flatMap(p => p.normas));
  return q.items.filter((i, n) => i.normaCodigo && !abiertas.has(i.normaCodigo) && q.items.findIndex(x => x.normaCodigo === i.normaCodigo) === n);
}

/** «Otro servicio» (p. ej. un curso) no lleva proceso de certificación */
export const admiteProceso = (q: Quote) => q.estado === 'ACEPTADA' && q.tipoServicio !== 'OTRO' && normasSinProceso(q).length > 0;

/** Las acreditadoras, solo con las normas de la cotización que les faltan; sin las que no emiten ninguna */
export function opcionesPara(q: Quote, o: ProcessOptions): ProcessOptions {
  const libres = normasSinProceso(q).map(i => i.normaCodigo);
  return { ...o, esquemas: o.esquemas.map(e => ({ ...e, normas: e.normas.filter(n => libres.includes(n.codigo)) })).filter(e => e.normas.length) };
}

/** La edición cotizada si todavía se emite; si no, la vigente */
export const edicionDe = (q: Quote, norma: string, ediciones: string[]) => {
  const cotizada = q.items.find(i => i.normaCodigo === norma)?.edicion;
  return cotizada && ediciones.includes(cotizada) ? cotizada : ediciones[0];
};

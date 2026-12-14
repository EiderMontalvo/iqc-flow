import type { Quote } from '../../lib/api';
import { Boton } from '../../components/ui/Boton';
import { admiteProceso, normasSinProceso } from '../procesos/cotizacion';
import { ESTADOS as ESTADOS_PROCESO } from '../procesos/textos';

/** Qué pasó después de aceptarla: los procesos que abrió y las normas que aún no tienen uno */
export function ProcesosCotizacion({ q, alVer }: { q: Quote; alVer: (id: string) => void }) {
  if (!q.procesos.length && !admiteProceso(q)) return null;
  const nombre = (codigo: string) => q.items.find(i => i.normaCodigo === codigo)?.normaNombre ?? codigo;
  const sueltas = admiteProceso(q) ? normasSinProceso(q).map(i => i.normaNombre ?? i.normaCodigo).join(', ') : '';
  return <section className="ficha-seccion"><h3>Proceso de certificación</h3>
    {q.procesos.length > 0 && <ul className="cotizacion-procesos">{q.procesos.map(p => <li key={p.id}>
      <div><strong>{p.acreditadora}: {p.normas.map(nombre).join(', ')}</strong><small>{p.estado === 'ABIERTO' ? `En «${p.paso}»` : ESTADOS_PROCESO[p.estado]}</small></div>
      <Boton variante="texto" aria-label={`Ver el proceso con ${p.acreditadora}`} onClick={() => alVer(p.id)}>Ver proceso</Boton></li>)}</ul>}
    {sueltas && <p className="field-help">{q.procesos.length ? `Sin proceso todavía: ${sueltas}.` : 'El cliente aceptó. Al abrir el proceso pasan a él la empresa, las normas y los archivos de esta cotización.'}</p>}
  </section>;
}

import { useState } from 'react';
import { Check, ChevronRight, Minus, Plus } from 'lucide-react';
import type { ProcessDetail, ProcessStep } from '../../lib/api';
import { day } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import type { Ejecutar } from './DetalleProceso';
import { DocumentoExtra } from './DocumentoExtra';
import { DocumentoProceso } from './DocumentoProceso';

/** Los pasos en orden; el actual, abierto. Cada uno se despliega para ver y actualizar sus documentos, también los ya hechos */
export function PasosProceso({ p, editable, ocupado, ejecutar }: { p: ProcessDetail; editable: boolean; ocupado: boolean; ejecutar: Ejecutar }) {
  return <ol className="proceso-pasos" aria-label="Pasos del proceso">{p.pasos.map((x, i) => <Paso key={x.paso} x={x} numero={i + 1} procesoId={p.resumen.id} editable={editable} ocupado={ocupado} ejecutar={ejecutar} />)}</ol>;
}

function Paso({ x, numero, procesoId, editable, ocupado, ejecutar }: { x: ProcessStep; numero: number; procesoId: string; editable: boolean; ocupado: boolean; ejecutar: Ejecutar }) {
  const [agregando, setAgregando] = useState(false);
  const cuentan = x.formatos.filter(f => f.estado !== 'NO_APLICA' && f.condicion !== 'OPCIONAL'), listos = cuentan.filter(f => f.estado === 'LISTO').length;
  const cuando = x.estado === 'OMITIDO' ? 'No hizo falta' : x.estado === 'ACTUAL' ? 'En curso' : x.estado === 'PENDIENTE' ? '' : x.hasta ? `${day(x.hasta)}${x.hechoPor ? `, ${x.hechoPor}` : ''}` : 'Hecho antes de registrarlo aquí';
  return <li className={`proceso-paso ${x.estado.toLowerCase()}`}>
    <details open={x.estado === 'ACTUAL'}>
      <summary aria-current={x.estado === 'ACTUAL' ? 'step' : undefined}>
        <span className="paso-marca" aria-hidden>{x.estado === 'HECHO' ? <Check size={14} /> : x.estado === 'OMITIDO' ? <Minus size={14} /> : numero}</span>
        <span className="paso-nombre"><strong>{x.nombre}</strong>{cuando && <small>{cuando}</small>}</span>
        {cuentan.length > 0 && x.estado !== 'OMITIDO' && <span className={`paso-cuenta ${x.estado !== 'PENDIENTE' && listos < cuentan.length ? 'falta' : ''}`}>{listos} de {cuentan.length}<span className="sr-only"> documentos listos</span></span>}
        <ChevronRight size={16} aria-hidden className="paso-flecha" />
      </summary>
      <div className="paso-cuerpo">
        {x.formatos.length > 0 ? <ul className="evidencias-lista">{x.formatos.map(f => <DocumentoProceso key={f.id} f={f} procesoId={procesoId} editable={editable} ocupado={ocupado} ejecutar={ejecutar} />)}</ul>
          : <p className="field-help">{x.paso === 'PUBLICACION' ? 'Se completa en la pestaña «Pagos y publicación».' : 'Este paso no lleva documentos.'}</p>}
        {editable && (agregando ? <DocumentoExtra paso={x.paso} procesoId={procesoId} ocupado={ocupado} ejecutar={ejecutar} alCerrar={() => setAgregando(false)} />
          : <div><Boton variante="texto" icono={Plus} onClick={() => setAgregando(true)}>Agregar otro documento</Boton></div>)}
      </div>
    </details>
  </li>;
}

import { CalendarClock } from 'lucide-react';
import type { ProcessArea, ProcessDetail } from '../../lib/api';
import { day, isoDay } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { ESTADOS, TONO_ESTADO, dias, normasDe } from './textos';

/** Lo primero que se busca al abrir la ficha: en qué paso va, a quién se espera y qué plazo corre */
export function ResumenProceso({ p, areas, editable, ocupado, verCotizacion, alEsperar }: {
  p: ProcessDetail; areas: { codigo: ProcessArea; nombre: string }[]; editable: boolean; ocupado: boolean; verCotizacion?: (id: string) => void; alEsperar: (a: ProcessArea) => void;
}) {
  const r = p.resumen, hoy = isoDay(new Date()), auditoria = p.fase2En && `${day(p.fase2En)}${p.fase2Fin && p.fase2Fin !== p.fase2En ? ` al ${day(p.fase2Fin)}` : ''}`;
  return <>
    <dl className="ficha-datos">
      <div><dt>Normas</dt><dd>{normasDe(r)}</dd></div>
      {r.estado === 'ABIERTO' ? <>
        <div><dt><label htmlFor="proceso-espera">Se espera a</label></dt><dd>{editable && areas.length
          ? <select id="proceso-espera" value={r.esperaA} disabled={ocupado} onChange={e => alEsperar(e.target.value as ProcessArea)}>{areas.filter(a => a.codigo !== 'INDIA' || r.esquema !== 'SAE').map(a => <option key={a.codigo} value={a.codigo}>{a.nombre}</option>)}</select>
          : r.esperaNombre}</dd></div>
        <div><dt>En este paso</dt><dd>{dias(r.dias)}</dd></div></>
        : <div><dt>Cierre</dt><dd><span className={`cert-tag ${TONO_ESTADO[r.estado]}`}>{ESTADOS[r.estado]}</span> el {day(r.cerradoEn)}{r.motivoCierre && `: ${r.motivoCierre}`}</dd></div>}
      <div><dt>Inicio</dt><dd>{day(r.iniciadoEn)}</dd></div>
      {p.cotizacion && <div><dt>Cotización</dt><dd>{verCotizacion ? <Boton variante="texto" onClick={() => verCotizacion(p.cotizacion!.id)}>{p.cotizacion.numero}</Boton> : p.cotizacion.numero}</dd></div>}
      {p.fase1En && <div><dt>Fase 1</dt><dd>{day(p.fase1En)}</dd></div>}
      {auditoria && <div><dt>{r.tipo.startsWith('VIGILANCIA') ? 'Auditoría' : 'Fase 2'}</dt><dd>{auditoria}{p.remota && ', remota'}</dd></div>}
      {p.decididoEn && <div><dt>Decisión</dt><dd>{day(p.decididoEn)}, {p.decididoPor}</dd></div>}
    </dl>
    {p.plazos.length > 0 && <ul className="proceso-plazos" aria-label="Plazos">{p.plazos.map(x => <li key={x.texto} className={x.fecha < hoy ? 'mal' : undefined}><CalendarClock size={16} aria-hidden /><span>{x.texto}</span><strong>{x.fecha < hoy ? 'Venció el ' : ''}{day(x.fecha)}</strong></li>)}</ul>}
    {p.notas && <section className="ficha-seccion"><h3>Notas</h3><p className="detail-notes">{p.notas}</p></section>}
  </>;
}

import { Check, ChevronRight, Minus } from 'lucide-react';
import type { ProcessSummary } from '../../lib/api';
import { day } from '../../lib/format';
import { ESTADOS, TONO_ESTADO, dias, publica } from './textos';

/** La tabla por empresa: el nombre una sola vez y una fila por proceso. En el celular, una tarjeta por proceso */
export function ListaProcesos({ empresas, cerrados, alAbrir }: { empresas: ProcessSummary[][]; cerrados: boolean; alAbrir: (id: string) => void }) {
  return <>
    <div className="table-wrap"><table className="tabla-procesos">
      <thead><tr><th>Empresa</th><th>Proceso</th><th>Paso</th><th>{cerrados ? 'Cierre' : 'Se espera a'}</th>{!cerrados && <th>Próximo plazo</th>}<th>IQC Core</th><th>IAF</th><th><span className="sr-only">Abrir</span></th></tr></thead>
      {empresas.map(procesos => <tbody key={procesos[0].cliente.id}>{procesos.map((p, i) => <tr key={p.id} className="fila-clic" onClick={() => alAbrir(p.id)}>
        {i === 0 && <td rowSpan={procesos.length} className="celda-empresa" onClick={e => { if (procesos.length > 1) e.stopPropagation(); }}><strong>{p.cliente.nombre}</strong><small>{p.cliente.documento || 'sin documento'}</small></td>}
        <td><strong>{p.esquemaNombre}</strong><small>{p.tipoNombre}</small>{p.normas.map(n => <small key={n.codigo} className="norma">{n.designacion}</small>)}</td>
        <td><Avance proceso={p} /></td>
        {cerrados ? <td><span className={`cert-tag ${TONO_ESTADO[p.estado]}`}>{ESTADOS[p.estado]}</span><small>{day(p.cerradoEn)}</small>{p.motivoCierre && <small>{p.motivoCierre}</small>}</td>
          : <td>{p.esperaNombre}<small>{dias(p.dias)}</small></td>}
        {!cerrados && <td><Plazo proceso={p} /></td>}
        <td><Publicado proceso={p} donde="IQC Core" /></td>
        <td><Publicado proceso={p} donde="IAF" /></td>
        <td><button className="row-link" onClick={e => { e.stopPropagation(); alAbrir(p.id); }} aria-label={`Abrir el proceso de ${p.cliente.nombre} con ${p.esquemaNombre}`}><ChevronRight size={16} aria-hidden /></button></td>
      </tr>)}</tbody>)}
    </table></div>
    <div className="mobile-list">{empresas.flat().map(p => <button className="mobile-row" key={p.id} onClick={() => alAbrir(p.id)}>
      <span className="mobile-row-main"><strong>{p.cliente.nombre}</strong>{cerrados && <span className={`cert-tag ${TONO_ESTADO[p.estado]}`}>{ESTADOS[p.estado]}</span>}</span>
      <span className="mobile-row-meta">{p.esquemaNombre}, {p.tipoNombre.toLowerCase()}: {p.normas.map(n => n.designacion).join(', ')}</span>
      <Avance proceso={p} />
      {!cerrados && <span className="mobile-row-meta">Se espera a {p.esperaNombre}, {dias(p.dias)}</span>}
      {!cerrados && p.plazo && <Plazo proceso={p} />}
    </button>)}</div>
  </>;
}

function Avance({ proceso: p }: { proceso: ProcessSummary }) {
  const hechos = p.estado === 'TERMINADO' ? p.total : p.posicion - 1;
  return <span className="proceso-avance"><span>{p.pasoNombre}</span>
    <span className="proceso-pista" aria-hidden>{Array.from({ length: p.total }, (_, i) => <i key={i} className={i < hechos ? 'hecho' : i === hechos ? 'actual' : undefined} />)}</span>
    <small>Paso {p.posicion} de {p.total}{p.estado === 'ABIERTO' && p.faltantes > 0 ? `, faltan ${p.faltantes}` : ''}</small></span>;
}

function Plazo({ proceso: p }: { proceso: ProcessSummary }) {
  if (!p.plazo) return <span className="apagado">Sin plazo</span>;
  return <span className={`proceso-plazo ${p.atrasado ? 'mal' : ''}`}><span>{p.atrasado ? 'Venció el' : 'Hasta el'} {day(p.plazo.fecha)}</span><small>{p.plazo.texto}</small></span>;
}

/** Con varias normas, cuántas de ellas ya están */
function Publicado({ proceso: p, donde }: { proceso: ProcessSummary; donde: 'IQC Core' | 'IAF' }) {
  if (!publica(p)) return <span className="apagado">No aplica</span>;
  const listas = p.normas.filter(n => donde === 'IAF' ? n.iafEn : n.iqcCoreEn).length;
  if (listas === p.normas.length) return <span className="proceso-publicado"><Check size={16} aria-hidden /> Sí</span>;
  return listas ? <span>{listas} de {p.normas.length}</span> : <span className="apagado"><Minus size={16} aria-hidden /><span className="sr-only">Aún no</span></span>;
}

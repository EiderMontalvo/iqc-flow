import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, CircleCheck, FilePen, Hourglass, Plus, Send } from 'lucide-react';
import { api, type Page, type QuoteCounts, type QuoteState, type QuoteSummary } from '../../lib/api';
import { day, errorText } from '../../lib/format';
import { Pagination } from '../../components/Pagination';
import { SearchField } from '../../components/SearchField';
import { FilaCifras, TarjetaCifra } from '../../components/cifras/TarjetaCifra';
import { DetalleCotizacion } from './DetalleCotizacion';
import { NuevaCotizacion } from './NuevaCotizacion';
import { ESTADOS, EstadoCotizacion, SERVICIOS, dinero } from './textos';
import { Boton } from '../../components/ui/Boton';

const faltan = (n: number) => n === 1 ? 'Falta 1 evidencia' : `Faltan ${n} evidencias`;
type Filtro = '' | QuoteState | 'SIN_RESPUESTA';

/** Orden del filtro de estado: el del proceso */
const ORDEN: QuoteState[] = ['BORRADOR', 'ENVIADA', 'ACEPTADA', 'RECHAZADA', 'ANULADA'];

/**
 * Cotizaciones: cifras del embudo comercial, búsqueda, lista y el detalle con sus pasos. Las cuatro tarjetas filtran la lista y
 * cuentan lo mismo que ella muestra (10/12/2026): Borradores, Enviadas, Sin respuesta y Aceptadas; la conversión va en el detalle
 * de Aceptadas. El filtro de estado ofrece solo los estados que tienen cotizaciones, con su número, como en Certificados.
 */
export function Cotizaciones({ puedeGestionar, puedeCrearClientes, puedeAbrirProceso, abrirId, verProceso }: {
  puedeGestionar: boolean; puedeCrearClientes: boolean; puedeAbrirProceso: boolean; /** la que pide la dirección (p. ej. desde su proceso) */ abrirId?: string; verProceso: (id: string) => void;
}) {
  const [texto, setTexto] = useState(''), [buscado, setBuscado] = useState(''), [filtro, setFiltro] = useState<Filtro>('');
  const [pagina, setPagina] = useState(0), [recarga, setRecarga] = useState(0);
  const [datos, setDatos] = useState<Page<QuoteSummary> | null>(null), [cifras, setCifras] = useState<QuoteCounts | null>(null);
  const [abierta, setAbierta] = useState<string | null>(abrirId ?? null), [avisoAbierta, setAvisoAbierta] = useState<string>();
  const [creando, setCreando] = useState(false), [error, setError] = useState(''), [hecho, setHecho] = useState('');
  /** Abre un detalle; `aviso` se muestra al abrirlo (p. ej. de dónde salió la cotización nueva) */
  const abrir = (id: string | null, aviso?: string) => { setAbierta(id); setAvisoAbierta(aviso); };
  useEffect(() => { const t = window.setTimeout(() => setBuscado(texto.trim()), 200); return () => window.clearTimeout(t); }, [texto]);
  const consulta = useMemo(() => {
    const q = new URLSearchParams({ pagina: String(pagina), tamano: '20' });
    if (buscado) q.set('texto', buscado);
    if (filtro === 'SIN_RESPUESTA') q.set('sinRespuesta', 'true'); else if (filtro) q.set('estado', filtro);
    return q;
  }, [buscado, filtro, pagina]);
  useEffect(() => {
    let vigente = true;
    api.quotes(consulta).then(d => { if (vigente) { setDatos(d); setError(''); } }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [consulta, recarga]);
  useEffect(() => { api.quoteCounts().then(setCifras).catch(() => {}); }, [recarga]);
  const recargar = () => setRecarga(n => n + 1);
  const elegir = (f: Filtro) => { setFiltro(filtro === f ? '' : f); setPagina(0); };

  return <div className="screen-body">
    <div className="page-heading"><div><h1>Cotizaciones</h1><p>Propuestas a clientes: de borrador a enviada y la respuesta del cliente.</p></div>
      {puedeGestionar && <Boton variante="primario" onClick={() => setCreando(true)}><Plus size={16} aria-hidden /> Nueva cotización</Boton>}</div>
    {error && <div className="notice" role="alert">{error}</div>}
    {hecho && <p className="form-success" role="status"><Check size={14} aria-hidden /> {hecho}</p>}

    <FilaCifras etiqueta="Resumen de cotizaciones">
      <TarjetaCifra icono={FilePen} etiqueta="Borradores" valor={cifras?.borradores} detalle="Por terminar y enviar" activa={filtro === 'BORRADOR'} alPulsar={() => elegir('BORRADOR')} />
      <TarjetaCifra icono={Send} etiqueta="Enviadas" valor={cifras?.enviadas} detalle={cifras ? `Esperando respuesta · ${cifras.emitidasMes} enviadas este mes` : 'Esperando respuesta'}
        activa={filtro === 'ENVIADA'} alPulsar={() => elegir('ENVIADA')} />
      <TarjetaCifra icono={Hourglass} etiqueta="Sin respuesta" valor={cifras?.enviadasSinRespuesta}
        detalle={cifras ? `Enviadas hace ${cifras.diasSinRespuesta} días o más` : 'Enviadas sin respuesta'} tono="alerta" activa={filtro === 'SIN_RESPUESTA'} alPulsar={() => elegir('SIN_RESPUESTA')} />
      <TarjetaCifra icono={CircleCheck} etiqueta="Aceptadas" valor={cifras ? cifras.porEstado.ACEPTADA ?? 0 : undefined}
        detalle={cifras ? `${cifras.aceptadasMes} este mes${cifras.conversion12Meses == null ? '' : ` · conversión ${cifras.conversion12Meses} % en 12 meses`}` : '…'}
        tono="ok" activa={filtro === 'ACEPTADA'} alPulsar={() => elegir('ACEPTADA')} />
    </FilaCifras>

    <section className="list-panel">
      <div className="list-toolbar">
        <SearchField value={texto} onChange={v => { setTexto(v); setPagina(0); }} placeholder="Número, razón social o RUC" label="Buscar cotizaciones" />
        <select aria-label="Estado" value={filtro} onChange={e => { setFiltro(e.target.value as Filtro); setPagina(0); }}>
          <option value="">Todos los estados</option>
          {ORDEN.filter(k => (cifras?.porEstado[k] ?? 0) > 0 || k === filtro).map(k => <option key={k} value={k}>{ESTADOS[k]}{cifras?.porEstado[k] != null ? ` (${cifras.porEstado[k]})` : ''}</option>)}
          {((cifras?.enviadasSinRespuesta ?? 0) > 0 || filtro === 'SIN_RESPUESTA') && <option value="SIN_RESPUESTA">Enviadas sin respuesta ({cifras?.enviadasSinRespuesta ?? 0})</option>}</select>
      </div>
      <div className="table-wrap"><table>
        <thead><tr><th>Cotización</th><th>Cliente</th><th>Normas</th><th className="num">Total</th><th>Estado</th><th><span className="sr-only">Abrir</span></th></tr></thead>
        <tbody>{datos?.contenido.map(c => <tr key={c.id} className="fila-clic" onClick={() => abrir(c.id)}>
          <td><strong className="mono">{c.numero}</strong><small>{day(c.fechaEmision)} · {SERVICIOS[c.tipoServicio]}</small></td>
          <td><strong>{c.cliente.razonSocial}</strong><small>{c.cliente.numeroDocumento || 'sin documento'}</small></td>
          <td>{c.normas.join(', ') || '—'}</td>
          <td className="num tabular">{dinero(c.total, c.moneda)}</td>
          <td><EstadoCotizacion estado={c.estado} dias={c.diasSinRespuesta} />{c.evidenciasFaltantes > 0 && <small>{faltan(c.evidenciasFaltantes)}</small>}</td>
          <td><button className="row-link" onClick={e => { e.stopPropagation(); abrir(c.id); }} aria-label={`Abrir ${c.numero}`}><ChevronRight size={16} aria-hidden /></button></td>
        </tr>)}</tbody></table></div>
      <div className="mobile-list">{datos?.contenido.map(c => <button className="mobile-row" key={c.id} onClick={() => abrir(c.id)}>
        <span className="mobile-row-main"><strong>{c.cliente.razonSocial}</strong><EstadoCotizacion estado={c.estado} dias={c.diasSinRespuesta} /></span>
        <span className="mobile-row-meta">{c.numero} · {dinero(c.total, c.moneda)}{c.evidenciasFaltantes > 0 && ` · ${faltan(c.evidenciasFaltantes)}`}</span></button>)}</div>
      {datos && !datos.contenido.length && <p className="empty-state">{buscado || filtro ? 'Ninguna cotización coincide con la búsqueda.' : 'Aún no hay cotizaciones. Crea la primera con «Nueva cotización».'}</p>}
      <Pagination page={pagina} totalPages={datos?.totalPaginas ?? 1} total={datos?.totalElementos ?? null} noun="cotizaciones" onPage={setPagina} />
    </section>

    {creando && <NuevaCotizacion puedeCrearClientes={puedeCrearClientes} alCerrar={() => setCreando(false)}
      alGuardar={q => { setCreando(false); recargar(); abrir(q.id); }} />}
    {abierta && <DetalleCotizacion key={abierta} id={abierta} avisoInicial={avisoAbierta} puedeGestionar={puedeGestionar} puedeAbrirProceso={puedeAbrirProceso} verProceso={verProceso} alCerrar={() => abrir(null)} alCambiar={recargar} alAbrir={(id, aviso) => { setHecho(''); abrir(id, aviso); }}
      alEliminar={numero => { abrir(null); setHecho(`Borrador ${numero} eliminado.`); }} />}
  </div>;
}

import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Download, MessageSquareWarning, Plus, Reply, Smile, ThumbsUp } from 'lucide-react';
import { api, type Page, type Survey, type SurveyResults, type SurveyService } from '../../lib/api';
import { day, errorText } from '../../lib/format';
import { FilaCifras, TarjetaCifra } from '../../components/cifras/TarjetaCifra';
import { Pagination } from '../../components/Pagination';
import { SearchField } from '../../components/SearchField';
import { Boton } from '../../components/ui/Boton';
import { DetalleEncuesta } from './DetalleEncuesta';
import { NuevaEncuesta } from './NuevaEncuesta';
import { Resultados } from './Resultados';
import { EstadoEncuesta, SERVICIOS } from './textos';

const SITUACIONES = { PENDIENTE: 'Pendientes', VENCIDA: 'Vencidas', RESPONDIDA: 'Respondidas', ATENCION: 'Requieren atención', ANULADA: 'Anuladas' };
type Situacion = keyof typeof SITUACIONES;

/** Satisfacción del cliente: resultados del año, servicio o norma elegidos y la lista de encuestas. Los filtros de arriba valen para todo, también el Excel */
export function Satisfaccion({ puedeGestionar }: { puedeGestionar: boolean }) {
  const [anio, setAnio] = useState(''), [servicio, setServicio] = useState(''), [norma, setNorma] = useState('');
  const [situacion, setSituacion] = useState(''), [texto, setTexto] = useState(''), [buscado, setBuscado] = useState(''), [pagina, setPagina] = useState(0), [recarga, setRecarga] = useState(0);
  const [r, setR] = useState<SurveyResults | null>(null), [general, setGeneral] = useState<SurveyResults | null>(null), [lista, setLista] = useState<Page<Survey> | null>(null), [error, setError] = useState('');
  const [creando, setCreando] = useState(false), [abierta, setAbierta] = useState<{ encuesta: Survey; nueva: boolean } | null>(null);
  useEffect(() => { const t = window.setTimeout(() => setBuscado(texto.trim()), 200); return () => window.clearTimeout(t); }, [texto]);
  const alcance = useMemo(() => new URLSearchParams(Object.entries({ anio, servicio, norma }).filter(([, v]) => v)), [anio, servicio, norma]);
  useEffect(() => {
    let vigente = true;
    api.surveyResults(alcance).then(x => { if (vigente) setR(x); }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [alcance, recarga]);
  // Sin filtros, para fijar el color de cada norma en la dona (la respuesta queda en la caché de lecturas: no se repite)
  useEffect(() => {
    let vigente = true;
    api.surveyResults(new URLSearchParams()).then(x => { if (vigente) setGeneral(x); }).catch(() => undefined);
    return () => { vigente = false; };
  }, [recarga]);
  const ordenNormas = useMemo(() => [...(general ?? r)?.porNorma ?? []].sort((a, b) => b.respuestas - a.respuestas || a.nombre.localeCompare(b.nombre)).map(g => g.clave), [general, r]);
  useEffect(() => {
    let vigente = true;
    const q = new URLSearchParams(alcance);
    q.set('pagina', String(pagina));
    if (situacion) q.set('situacion', situacion);
    if (buscado) q.set('texto', buscado);
    api.surveys(q).then(x => { if (vigente) { setLista(x); setError(''); } }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [alcance, situacion, buscado, pagina, recarga]);
  // Cuántas hay en cada situación con el año, servicio y norma elegidos: el filtro solo ofrece las que tienen encuestas
  const [porSituacion, setPorSituacion] = useState<Record<Situacion, number> | null>(null);
  useEffect(() => {
    let vigente = true;
    const contar = async (s: Situacion) => {
      const q = new URLSearchParams(alcance);
      q.set('situacion', s); q.set('tamano', '1');
      return [s, (await api.surveys(q)).totalElementos] as const;
    };
    Promise.all((Object.keys(SITUACIONES) as Situacion[]).map(contar))
      .then(l => { if (vigente) setPorSituacion(Object.fromEntries(l) as Record<Situacion, number>); }).catch(() => { if (vigente) setPorSituacion(null); });
    return () => { vigente = false; };
  }, [alcance, recarga]);
  const recargar = () => setRecarga(n => n + 1);
  const filtrar = (cambio: () => void) => { cambio(); setPagina(0); };
  const alternar = (s: string) => filtrar(() => setSituacion(situacion === s ? '' : s));
  const hayFiltros = !!(anio || servicio || norma || situacion || buscado);

  return <div className="screen-body">
    <div className="page-heading"><div><h1>Satisfacción</h1><p>Qué opinan los clientes del servicio de IQC, con sus respuestas como evidencia.</p></div>
      <div className="satisfaccion-acciones">
        {!!r?.encuestas && <a className="secondary" href={api.surveysExcelUrl(alcance)} download><Download size={16} aria-hidden /> Excel</a>}
        {puedeGestionar && <Boton icono={Plus} onClick={() => setCreando(true)}>Nueva encuesta</Boton>}</div></div>
    {error && <div className="notice" role="alert">{error}</div>}
    {!!r?.anios.length && <div className="satisfaccion-filtros">
      <select aria-label="Año" value={anio} onChange={e => filtrar(() => setAnio(e.target.value))}><option value="">Todos los años</option>{r.anios.map(a => <option key={a}>{a}</option>)}</select>
      <select aria-label="Servicio" value={servicio} onChange={e => filtrar(() => setServicio(e.target.value))}><option value="">Todos los servicios</option>{(Object.keys(SERVICIOS) as SurveyService[]).map(s => <option key={s} value={s}>{SERVICIOS[s]}</option>)}</select>
      {r.normas.length > 0 && <select aria-label="Norma" value={norma} onChange={e => filtrar(() => setNorma(e.target.value))}><option value="">Todas las normas</option>{r.normas.map(n => <option key={n.codigo} value={n.codigo}>{n.nombre}</option>)}</select>}
    </div>}

    <FilaCifras etiqueta="Resumen de satisfacción">
      <TarjetaCifra icono={Smile} etiqueta="Clientes satisfechos, %" valor={r?.satisfechos} detalle={r?.respondidas ? 'Calificaron con 4 o 5 de 5' : 'Aún sin respuestas'} tono="ok" />
      <TarjetaCifra icono={ThumbsUp} etiqueta="Recomendación (NPS)" valor={r?.recomendacionNeta} detalle={r?.respondidas ? 'De −100 a 100: quienes recomiendan menos quienes no' : 'Aún sin respuestas'} />
      <TarjetaCifra icono={Reply} etiqueta="Respondidas" valor={r?.respondidas} detalle={r ? r.encuestas ? `De ${r.encuestas} encuestas (${Math.round(r.respondidas * 100 / r.encuestas)} %)` : 'Aún no hay encuestas' : '…'} activa={situacion === 'RESPONDIDA'} alPulsar={() => alternar('RESPONDIDA')} />
      <TarjetaCifra icono={MessageSquareWarning} etiqueta="Requieren atención" valor={r?.requierenAtencion} detalle="Alguna nota de 1 o 2, o recomendación de 6 o menos" tono="alerta" activa={situacion === 'ATENCION'} alPulsar={() => alternar('ATENCION')} />
    </FilaCifras>
    {r && <Resultados r={r} orden={ordenNormas} />}

    <section className="list-panel">
      <div className="list-toolbar"><SearchField value={texto} onChange={v => filtrar(() => setTexto(v))} placeholder="Razón social o RUC" label="Buscar encuestas" />
        <select aria-label="Estado" value={situacion} onChange={e => filtrar(() => setSituacion(e.target.value))}><option value="">Todos los estados</option>
          {(Object.keys(SITUACIONES) as Situacion[]).filter(k => !porSituacion || porSituacion[k] > 0 || k === situacion).map(k => <option key={k} value={k}>{SITUACIONES[k]}{porSituacion ? ` (${porSituacion[k]})` : ''}</option>)}</select></div>
      <div className="table-wrap"><table>
        <thead><tr><th>Cliente</th><th>Servicio</th><th className="num">Satisfacción</th><th className="num">Recomienda</th><th>Estado</th><th><span className="sr-only">Abrir</span></th></tr></thead>
        <tbody>{lista?.contenido.map(e => <tr key={e.id} className="fila-clic" onClick={() => setAbierta({ encuesta: e, nueva: false })}>
          <td><strong>{e.cliente.nombre}</strong><small>{e.documentoCliente || 'sin documento'}</small></td>
          <td>{e.servicioNombre}<small>{e.anio}{e.normas.length ? ` · ${e.normas.join(', ')}` : ''}</small></td>
          <td className="num tabular">{e.respuesta ? `${e.respuesta.calificaciones.SATISFACCION} de 5` : '—'}</td>
          <td className="num tabular">{e.respuesta ? `${e.respuesta.recomendacion} de 10` : '—'}</td>
          <td><EstadoEncuesta encuesta={e} />{e.respuesta ? <small>{day(e.respuesta.en)}</small> : e.enviadaEn && <small>Enviada el {day(e.enviadaEn)}</small>}</td>
          <td><button className="row-link" onClick={x => { x.stopPropagation(); setAbierta({ encuesta: e, nueva: false }); }} aria-label={`Abrir la encuesta de ${e.cliente.nombre}`}><ChevronRight size={16} aria-hidden /></button></td>
        </tr>)}</tbody></table></div>
      <div className="mobile-list">{lista?.contenido.map(e => <button className="mobile-row" key={e.id} onClick={() => setAbierta({ encuesta: e, nueva: false })}>
        <span className="mobile-row-main"><strong>{e.cliente.nombre}</strong><EstadoEncuesta encuesta={e} /></span>
        <span className="mobile-row-meta">{e.servicioNombre} {e.anio}{e.respuesta ? ` · ${e.respuesta.calificaciones.SATISFACCION} de 5` : ''}</span></button>)}</div>
      {lista && !lista.contenido.length && <p className="empty-state">{hayFiltros ? 'Ninguna encuesta coincide con los filtros.' : 'Aún no hay encuestas. Crea la primera con «Nueva encuesta» y envíala al cliente.'}</p>}
      <Pagination page={pagina} totalPages={lista?.totalPaginas ?? 1} total={lista?.totalElementos ?? null} noun="encuestas" onPage={setPagina} />
    </section>
    {creando && <NuevaEncuesta alCerrar={() => setCreando(false)} alCrear={e => { setCreando(false); recargar(); setAbierta({ encuesta: e, nueva: true }); }} />}
    {abierta && <DetalleEncuesta key={abierta.encuesta.id} inicial={abierta.encuesta} recienCreada={abierta.nueva} puedeGestionar={puedeGestionar} alCambiar={recargar} alCerrar={() => setAbierta(null)} />}
  </div>;
}

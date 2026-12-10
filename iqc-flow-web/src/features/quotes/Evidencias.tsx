import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, Plus, TriangleAlert } from 'lucide-react';
import { api, type EvidenceType, type QuoteEvidence, type QuoteEvidences } from '../../lib/api';
import { errorText, kb, stamp } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { CampoArchivo } from './CampoArchivo';
import { ORDEN_EVIDENCIA, TIPOS_EVIDENCIA, textoFaltantes, vigentes } from './evidencias';

/**
 * Evidencias de una cotización, para las auditorías que recibe IQC: se agregan en cualquier estado, avisan de lo que falta sin bloquear
 * y no se borran (se retiran con motivo y siguen a la vista). `recarga` cambia cuando un paso de la cotización movió algo.
 * Vive en su pestaña del detalle: `alCargar` le pasa al cajón cuántas hay y qué falta, para rotular la pestaña.
 */
export function Evidencias({ cotizacionId, puedeGestionar, recarga, alCambiar, alCargar }: {
  cotizacionId: string; puedeGestionar: boolean; recarga: number; alCambiar: () => void; alCargar?: (d: QuoteEvidences) => void;
}) {
  const [datos, setDatos] = useState<QuoteEvidences | null>(null), [error, setError] = useState('');
  const [agregando, setAgregando] = useState(false), [verRetiradas, setVerRetiradas] = useState(false);
  useEffect(() => {
    let vigente = true;
    api.quoteEvidences(cotizacionId).then(d => { if (vigente) { setDatos(d); setError(''); } }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [cotizacionId, recarga]);
  const avisar = useRef(alCargar);
  avisar.current = alCargar;
  useEffect(() => { if (datos) avisar.current?.(datos); }, [datos]);
  const actualizar = (d: QuoteEvidences) => { setDatos(d); alCambiar(); };
  const activas = datos ? vigentes(datos.evidencias) : [], retiradas = datos ? datos.evidencias.filter(e => e.retiradaEn) : [];

  return <section className="ficha-seccion evidencias" aria-label="Evidencias">
    <div className="evidencias-cabecera"><p>{!datos ? 'Cargando evidencias…' : activas.length === 1 ? '1 evidencia guardada' : `${activas.length} evidencias guardadas`}</p>
      {activas.length > 0 && <a className="text-button" href={api.quoteEvidencesZipUrl(cotizacionId)} download><Download size={16} aria-hidden /> Descargar todas</a>}</div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {datos && datos.faltantes.length > 0 && <p className="evidencias-faltan"><TriangleAlert size={16} aria-hidden /><span>Falta para auditoría: {textoFaltantes(datos.faltantes)}.</span></p>}
    {datos && !activas.length && !agregando && <p className="field-help">Guarda aquí los documentos e imágenes que respaldan esta cotización.</p>}
    {activas.length > 0 && <ul className="evidencias-lista">{activas.map(e => <Fila key={e.id} evidencia={e} cotizacionId={cotizacionId} puedeRetirar={puedeGestionar} alCambiar={actualizar} />)}</ul>}
    {retiradas.length > 0 && <Boton variante="texto" aria-expanded={verRetiradas} onClick={() => setVerRetiradas(v => !v)}>{verRetiradas ? 'Ocultar retiradas' : `Ver retiradas (${retiradas.length})`}</Boton>}
    {verRetiradas && retiradas.length > 0 && <ul className="evidencias-lista">{retiradas.map(e => <Fila key={e.id} evidencia={e} cotizacionId={cotizacionId} puedeRetirar={false} alCambiar={actualizar} />)}</ul>}
    {puedeGestionar && datos && (agregando
      ? <Agregar cotizacionId={cotizacionId} sugerido={datos.faltantes[0] || 'OTRO'} alSubir={actualizar} alCerrar={() => setAgregando(false)} />
      : <div><Boton variante="secundario" onClick={() => setAgregando(true)}><Plus size={16} aria-hidden /> Agregar evidencia</Boton></div>)}
  </section>;
}

function Fila({ evidencia: e, cotizacionId, puedeRetirar, alCambiar }: { evidencia: QuoteEvidence; cotizacionId: string; puedeRetirar: boolean; alCambiar: (d: QuoteEvidences) => void }) {
  const [retirando, setRetirando] = useState(false), [motivo, setMotivo] = useState(''), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  async function retirar(ev: FormEvent) {
    ev.preventDefault(); setOcupado(true); setError('');
    try { alCambiar(await api.withdrawQuoteEvidence(cotizacionId, e.id, motivo.trim())); }
    catch (x) { setError(errorText(x)); setOcupado(false); }
  }
  return <li>
    <div className="evidencia-fila">
      <div><span className="evidencia-tipo">{TIPOS_EVIDENCIA[e.tipo]}</span>
        <a href={api.quoteEvidenceUrl(cotizacionId, e.id)} download title={`Descargar ${e.nombre}`}>{e.nombre}</a>
        {e.descripcion && <p>{e.descripcion}</p>}
        <small>{kb(e.tamano)} · {e.subidaPor?.nombre || 'Usuario'}, {stamp(e.subidaEn)}</small>
        {e.retiradaEn && <small>Retirada por {e.retiradaPor?.nombre || 'Usuario'}, {stamp(e.retiradaEn)}: {e.motivoRetiro}</small>}</div>
      {puedeRetirar && !retirando && <Boton variante="texto" aria-label={`Retirar ${e.nombre}`} onClick={() => setRetirando(true)}>Retirar</Boton>}
    </div>
    {retirando && <form className="evidencia-retiro" onSubmit={retirar}>
      <label>Motivo del retiro<input required autoFocus pattern=".*\S.*" maxLength={500} value={motivo} onChange={x => setMotivo(x.target.value)} placeholder="Ej.: era de otro cliente" /></label>
      <p className="field-help">El archivo no se borra: queda entre las retiradas, con el motivo.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="evidencias-botones"><Boton variante="secundario" onClick={() => setRetirando(false)} disabled={ocupado}>Volver</Boton><Boton type="submit" variante="peligro" cargando={ocupado}>Retirar evidencia</Boton></div>
    </form>}
  </li>;
}

function Agregar({ cotizacionId, sugerido, alSubir, alCerrar }: { cotizacionId: string; sugerido: EvidenceType; alSubir: (d: QuoteEvidences) => void; alCerrar: () => void }) {
  const [tipo, setTipo] = useState<EvidenceType>(sugerido), [descripcion, setDescripcion] = useState(''), [archivos, setArchivos] = useState<File[]>([]);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  /** De uno en uno: si alguno falla, los anteriores ya quedaron y en el formulario solo siguen los que no */
  async function subir(ev: FormEvent) {
    ev.preventDefault();
    if (!archivos.length) return setError('Elige al menos un archivo.');
    setOcupado(true); setError('');
    const fallidos: File[] = [], errores: string[] = [];
    for (const a of archivos) {
      try { alSubir(await api.addQuoteEvidence(cotizacionId, tipo, a, descripcion.trim())); }
      catch (x) { fallidos.push(a); errores.push(`«${a.name}»: ${errorText(x)}`); }
    }
    if (!fallidos.length) return alCerrar();
    setArchivos(fallidos); setError(`No se guardó ${errores.join(' ')}`); setOcupado(false);
  }
  return <form className="evidencias-agregar" onSubmit={subir}>
    <div className="form-grid">
      <label>Tipo de evidencia<select value={tipo} onChange={e => setTipo(e.target.value as EvidenceType)}>{ORDEN_EVIDENCIA.map(t => <option key={t} value={t}>{TIPOS_EVIDENCIA[t]}</option>)}</select></label>
      <label>Descripción (opcional)<input maxLength={500} value={descripcion} onChange={e => setDescripcion(e.target.value)} placeholder="Ej.: correo del 24/11" /></label>
    </div>
    <CampoArchivo etiqueta="Archivos" archivos={archivos} alCambiar={setArchivos} varios bloqueado={ocupado} />
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="evidencias-botones"><Boton variante="secundario" onClick={alCerrar} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Guardar evidencia</Boton></div>
  </form>;
}

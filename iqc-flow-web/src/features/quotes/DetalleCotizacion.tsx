import { useEffect, useState } from 'react';
import { Ban, Check, CopyPlus, Pencil, Send, SquarePen, Trash2, Workflow } from 'lucide-react';
import { api, type Quote, type QuoteEvidences } from '../../lib/api';
import { day, errorText } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { PestanasCajon, idPanel, idPestana } from '../../components/PestanasCajon';
import { Boton } from '../../components/ui/Boton';
import { NuevoProceso } from '../procesos/NuevoProceso';
import { admiteProceso } from '../procesos/cotizacion';
import { Evidencias } from './Evidencias';
import { textoFaltantes, vigentes } from './evidencias';
import { FormularioCotizacion } from './FormularioCotizacion';
import { HistorialCotizacion } from './HistorialCotizacion';
import { PasoCotizacion, type EjecutarPaso, type Paso } from './PasoCotizacion';
import { ResumenCotizacion } from './ResumenCotizacion';
import { SERVICIOS } from './textos';

type Accion = 'ver' | 'editar' | Paso;
type Vista = 'resumen' | 'evidencias' | 'historial';
const PREFIJO = 'cotizacion';

/**
 * Detalle de una cotización. Tres pestañas (Resumen, Evidencias, Historial) bajo la cabecera fija y las acciones fijas al pie,
 * para que no haga falta desplazarse hasta el final para actuar. Editar y cada paso (enviar, responder, anular) ocupan el
 * cuerpo del cajón en lugar de las pestañas, y «Volver» regresa a la pestaña en la que se estaba.
 * Una enviada se «Corrige» (borrador nuevo y la original anulada como reemplazada); una cerrada se «Cotiza de nuevo» (ADR-062).
 * Aceptada, «Abrir proceso» la lleva al tablero de procesos con sus normas y archivos (ADR-066).
 * Un borrador se «Elimina» (nunca se envió); una enviada se «Anula», para que quede constancia (ADR-064).
 */
export function DetalleCotizacion({ id, avisoInicial, puedeGestionar, puedeAbrirProceso, verProceso, alCerrar, alCambiar, alAbrir, alEliminar }: {
  id: string; avisoInicial?: string; puedeGestionar: boolean; puedeAbrirProceso: boolean; verProceso: (id: string) => void; alCerrar: () => void; alCambiar: () => void; alAbrir: (id: string, aviso?: string) => void;
  /** Tras eliminar el borrador: la lista cierra el cajón y lo dice */
  alEliminar: (numero: string) => void;
}) {
  const [q, setQ] = useState<Quote | null>(null), [accion, setAccion] = useState<Accion>('ver'), [vista, setVista] = useState<Vista>('resumen');
  const [error, setError] = useState(''), [aviso, setAviso] = useState(avisoInicial ?? ''), [ocupado, setOcupado] = useState(false), [abriendo, setAbriendo] = useState(false);
  const [evidencias, setEvidencias] = useState<QuoteEvidences | null>(null), [recarga, setRecarga] = useState(0);
  useEffect(() => { api.quote(id).then(setQ).catch(e => setError(errorText(e))); }, [id]);

  function abrir(a: Accion) { setAccion(a); setError(''); setAviso(''); }
  /** Primero el paso y luego su evidencia: si esta falla, el paso ya quedó y se dice, para que no se repita */
  const ejecutar: EjecutarPaso = async (paso, ok, evidencia) => {
    setOcupado(true); setError(''); setAviso('');
    try {
      const n = await paso();
      if (evidencia) await api.addQuoteEvidence(n.id, evidencia.tipo, evidencia.archivo)
        .catch(e => setError(`El paso quedó registrado, pero la evidencia no se guardó: ${errorText(e)} Agrégala en la pestaña «Evidencias».`));
      setQ(n); setAccion('ver'); setAviso(ok); setRecarga(r => r + 1); alCambiar();
    } catch (e) { setError(errorText(e)); } finally { setOcupado(false); }
  };
  /** Corregir (enviada) o cotizar de nuevo (cerrada): ambas dejan un borrador nuevo, que se abre en lugar de esta */
  async function copiar(corregir: boolean) {
    if (!q) return;
    setOcupado(true); setError('');
    try {
      const n = corregir ? await api.correctQuote(q.id, q.version) : await api.duplicateQuote(q.id);
      alCambiar();
      alAbrir(n.id, corregir ? `Borrador para corregir ${q.numero}, que quedó anulada como reemplazada por ${n.numero}.`
        : `Borrador nuevo a partir de ${q.numero}, que no cambia.`);
    } catch (e) { setError(errorText(e)); setOcupado(false); }
  }

  async function eliminar() {
    if (!q) return;
    setOcupado(true); setError('');
    try { await api.deleteQuote(q.id, q.version); alCambiar(); alEliminar(q.numero); }
    catch (e) { setError(errorText(e)); setOcupado(false); }
  }

  const viendo = !!q && accion === 'ver';
  const activas = evidencias ? vigentes(evidencias.evidencias).length : undefined;
  const pestanas = viendo ? <PestanasCajon prefijo={PREFIJO} etiqueta="Secciones de la cotización" activa={vista} alElegir={setVista} pestanas={[
    { clave: 'resumen', etiqueta: 'Resumen' },
    { clave: 'evidencias', etiqueta: 'Evidencias', cuenta: activas,
      aviso: evidencias?.faltantes.length ? `Falta para auditoría: ${textoFaltantes(evidencias.faltantes)}` : undefined },
    { clave: 'historial', etiqueta: 'Historial' },
  ]} /> : undefined;
  const cerrada = q?.estado === 'ACEPTADA' || q?.estado === 'RECHAZADA' || q?.estado === 'ANULADA';
  const abrirProceso = <Boton icono={Workflow} onClick={() => { setAbriendo(true); setAviso(''); setError(''); }}>{q?.procesos.length ? 'Abrir otro proceso' : 'Abrir proceso'}</Boton>;
  const conProceso = !!q && puedeAbrirProceso && admiteProceso(q);
  const pie = viendo && (puedeGestionar || conProceso) ? puedeGestionar ? <>
    {q.estado === 'BORRADOR' && <Boton variante="secundario" onClick={() => abrir('editar')}><Pencil size={16} aria-hidden /> Editar</Boton>}
    {q.estado === 'ENVIADA' && <Boton variante="secundario" onClick={() => abrir('corregir')}><SquarePen size={16} aria-hidden /> Corregir</Boton>}
    {cerrada && <Boton variante="secundario" onClick={() => copiar(false)} cargando={ocupado}><CopyPlus size={16} aria-hidden /> Cotizar de nuevo</Boton>}
    {q.estado === 'BORRADOR' && <Boton variante="secundario" onClick={() => abrir('eliminar')}><Trash2 size={16} aria-hidden /> Eliminar</Boton>}
    {q.estado === 'ENVIADA' && <Boton variante="secundario" onClick={() => abrir('anular')}><Ban size={16} aria-hidden /> Anular</Boton>}
    <div className="pie-principal">
      {q.estado === 'BORRADOR' && <Boton variante="primario" onClick={() => abrir('enviar')}><Send size={16} aria-hidden /> Marcar como enviada</Boton>}
      {q.estado === 'ENVIADA' && <Boton variante="primario" onClick={() => abrir('responder')}><Check size={16} aria-hidden /> Registrar respuesta</Boton>}
      {conProceso && abrirProceso}
    </div>
  </> : <div className="pie-principal">{abrirProceso}</div> : null;
  const panel = (clave: Vista) => ({ id: idPanel(PREFIJO, clave), role: 'tabpanel', 'aria-labelledby': idPestana(PREFIJO, clave), hidden: vista !== clave, tabIndex: 0 });

  if (abriendo && q) return <NuevoProceso cotizacion={q} alCerrar={() => setAbriendo(false)} alCrear={p => {
    setAbriendo(false); setAviso(`Proceso abierto con ${p.resumen.esquemaNombre}, en «${p.resumen.pasoNombre}».`); setError(''); setVista('resumen'); setRecarga(r => r + 1); alCambiar();
    api.quote(id).then(setQ).catch(e => setError(errorText(e)));
  }} />;
  return <Drawer onClose={alCerrar} wide title={<span className="mono">{q?.numero || 'Cargando…'}</span>}
    subtitle={q ? <>{SERVICIOS[q.tipoServicio]} · emitida el {day(q.fechaEmision)}</> : undefined} pestanas={pestanas} pie={pie}>
    {error && <p className="form-error" role="alert">{error}</p>}
    {aviso && <p className="form-success" role="status"><Check size={14} aria-hidden /> {aviso}</p>}
    {!q ? <div className="skeleton-rows" aria-hidden><span /><span /><span /></div>
      : accion === 'editar' ? <FormularioCotizacion inicial={q} alGuardar={n => { setQ(n); setAccion('ver'); setAviso('Cambios guardados.'); alCambiar(); }} alCancelar={() => setAccion('ver')} />
      : accion !== 'ver' ? <PasoCotizacion paso={accion} q={q} ocupado={ocupado} alEjecutar={ejecutar} alCorregir={() => copiar(true)} alEliminar={eliminar} alVolver={() => abrir('ver')} />
      : null}
    {/* Las pestañas quedan montadas aunque estén ocultas: Evidencias rotula su pestaña y conserva lo que se estaba agregando */}
    {q && <>
      <div {...panel('resumen')} hidden={!viendo || vista !== 'resumen'}><ResumenCotizacion q={q} verProceso={verProceso} /></div>
      <div {...panel('evidencias')} hidden={!viendo || vista !== 'evidencias'}>
        <Evidencias cotizacionId={q.id} puedeGestionar={puedeGestionar && viendo} recarga={recarga} alCambiar={alCambiar} alCargar={setEvidencias} />
      </div>
      <div {...panel('historial')} hidden={!viendo || vista !== 'historial'}><HistorialCotizacion q={q} /></div>
    </>}
  </Drawer>;
}

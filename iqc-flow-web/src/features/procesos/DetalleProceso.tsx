import { useEffect, useState } from 'react';
import { Check, Pencil, RotateCcw, SkipForward, Undo2, X } from 'lucide-react';
import { api, type ProcessArea, type ProcessDetail, type ProcessOptions } from '../../lib/api';
import { errorText } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { PestanasCajon, idPanel, idPestana } from '../../components/PestanasCajon';
import { Boton } from '../../components/ui/Boton';
import { AccionProceso, type Accion } from './AccionProceso';
import { EditarProceso } from './EditarProceso';
import { HistorialProceso } from './HistorialProceso';
import { PagosPublicacion } from './PagosPublicacion';
import { PasosProceso } from './PasosProceso';
import { ResumenProceso } from './ResumenProceso';

type Vista = 'pasos' | 'pagos' | 'historial';
/** Ejecuta un cambio en la API: guarda el proceso que devuelve y avisa. Devuelve si salió bien, para que quien lo pidió cierre su formulario */
export type Ejecutar = (cambio: () => Promise<ProcessDetail>, aviso: string) => Promise<boolean>;
const PREFIJO = 'proceso';

/**
 * Ficha de un proceso: los pasos con sus documentos, los pagos y la publicación, y el historial. Completar, omitir o volver de paso,
 * cancelar, reabrir y editar ocupan el cuerpo del cajón; «Volver» regresa a la pestaña en la que se estaba.
 */
export function DetalleProceso({ id, avisoInicial, puedeGestionar, puedeDecidir, verCotizacion, alCambiar, alCerrar }: {
  id: string; avisoInicial?: string; puedeGestionar: boolean; puedeDecidir: boolean; verCotizacion?: (id: string) => void; alCambiar: () => void; alCerrar: () => void;
}) {
  const [p, setP] = useState<ProcessDetail | null>(null), [opciones, setOpciones] = useState<ProcessOptions | null>(null), [vista, setVista] = useState<Vista>('pasos'), [accion, setAccion] = useState<Accion | 'editar' | null>(null);
  const [aviso, setAviso] = useState(avisoInicial ?? ''), [error, setError] = useState(''), [ocupado, setOcupado] = useState(false);
  useEffect(() => { api.process(id).then(setP).catch(e => setError(errorText(e))); api.processOptions().then(setOpciones).catch(() => undefined); }, [id]);
  const ejecutar: Ejecutar = async (cambio, ok) => {
    setOcupado(true); setError(''); setAviso('');
    try { setP(await cambio()); setAviso(ok); setAccion(null); alCambiar(); return true; }
    catch (e) { setError(errorText(e)); return false; }
    finally { setOcupado(false); }
  };
  const abrir = (a: Accion | 'editar') => { setAccion(a); setError(''); setAviso(''); };
  const r = p?.resumen, abierto = r?.estado === 'ABIERTO', actual = p?.pasos.find(x => x.estado === 'ACTUAL'), decide = r?.paso === 'DECISION';
  const pagosPendientes = p?.pagos.filter(x => !x.pagadoEn).length ?? 0;

  const pie = p && puedeGestionar && !accion ? abierto && actual ? <>
    <Boton variante="texto" icono={X} onClick={() => abrir('cancelar')}>Cancelar proceso</Boton>
    {r!.posicion > 1 && <Boton variante="texto" icono={Undo2} onClick={() => abrir('retroceder')}>Volver a un paso</Boton>}
    <div className="pie-principal">
      <Boton variante="secundario" icono={Pencil} onClick={() => abrir('editar')}>Editar datos</Boton>
      {actual.omitible && <Boton variante="secundario" icono={SkipForward} onClick={() => abrir('omitir')}>No hizo falta</Boton>}
      {(!decide || puedeDecidir) && <Boton icono={Check} onClick={() => abrir('avanzar')}>{decide ? 'Registrar decisión' : r!.posicion === r!.total ? 'Terminar proceso' : 'Completar paso'}</Boton>}
    </div></>
    : <div className="pie-principal"><Boton variante="secundario" icono={RotateCcw} onClick={() => abrir('reabrir')}>Reabrir proceso</Boton></div> : undefined;

  return <Drawer wide onClose={alCerrar} title={r?.cliente.nombre ?? 'Proceso'} subtitle={r ? `${r.tipoNombre} con ${r.esquemaNombre}` : undefined} pie={pie}
    pestanas={p && !accion ? <PestanasCajon<Vista> prefijo={PREFIJO} etiqueta="Secciones del proceso" activa={vista} alElegir={v => { setVista(v); setAviso(''); setError(''); }} pestanas={[
      { clave: 'pasos', etiqueta: 'Pasos y documentos' },
      { clave: 'pagos', etiqueta: r!.tipo.startsWith('VIGILANCIA') ? 'Pago' : 'Pagos y publicación', aviso: p.pagos.some(x => x.atrasado) ? 'Hay un pago vencido' : undefined, cuenta: pagosPendientes || undefined },
      { clave: 'historial', etiqueta: 'Historial' }]} /> : undefined}>
    {aviso && <p className="form-success" role="status">{aviso}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!p && !error && <div className="skeleton-rows" aria-busy="true"><span /><span /><span /></div>}
    {p && accion === 'editar' && opciones && <EditarProceso p={p} opciones={opciones} ocupado={ocupado} alGuardar={datos => ejecutar(() => api.updateProcess(id, datos), 'Datos actualizados.')} alVolver={() => { setAccion(null); setError(''); }} />}
    {p && accion && accion !== 'editar' && <AccionProceso accion={accion} p={p} ocupado={ocupado} ejecutar={ejecutar} alVolver={() => { setAccion(null); setError(''); }} alIrAPagos={() => { setAccion(null); setError(''); setVista('pagos'); }} />}
    {p && !accion && <div className="detail-body ficha" id={idPanel(PREFIJO, vista)} role="tabpanel" aria-labelledby={idPestana(PREFIJO, vista)}>
      {vista === 'pasos' && <>
        <ResumenProceso p={p} areas={opciones?.areas ?? []} editable={puedeGestionar && abierto} ocupado={ocupado} verCotizacion={verCotizacion} alEsperar={(a: ProcessArea) => ejecutar(() => api.processWaiting(id, a), 'Cambiado a quién se espera.')} />
        {abierto && decide && puedeGestionar && !puedeDecidir && <p className="field-help">La decisión la registra Jefatura técnica.</p>}
        <PasosProceso key={r!.paso + r!.estado} p={p} editable={puedeGestionar && abierto} ocupado={ocupado} ejecutar={ejecutar} />
      </>}
      {vista === 'pagos' && <PagosPublicacion p={p} editable={puedeGestionar && abierto} ocupado={ocupado} ejecutar={ejecutar} />}
      {vista === 'historial' && <HistorialProceso p={p} />}
    </div>}
  </Drawer>;
}

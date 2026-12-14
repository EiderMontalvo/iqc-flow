import { useState, type FormEvent } from 'react';
import { TriangleAlert } from 'lucide-react';
import { api, type ProcessDetail } from '../../lib/api';
import { Boton } from '../../components/ui/Boton';
import { Segmentado } from '../../components/ui/Segmentado';
import type { Ejecutar } from './DetalleProceso';

export type Accion = 'avanzar' | 'omitir' | 'retroceder' | 'cancelar' | 'reabrir';

/**
 * Confirmación de cada movimiento del proceso. Si falta algo lo enumera y pide un motivo; solo los pagos impiden seguir.
 * La decisión desfavorable cierra el proceso.
 */
export function AccionProceso({ accion, p, ocupado, ejecutar, alVolver, alIrAPagos }: { accion: Accion; p: ProcessDetail; ocupado: boolean; ejecutar: Ejecutar; alVolver: () => void; alIrAPagos: () => void }) {
  const r = p.resumen, decide = r.paso === 'DECISION', siguiente = p.pasos[r.posicion], anteriores = p.pasos.slice(0, r.posicion - 1);
  const [motivo, setMotivo] = useState(''), [favorable, setFavorable] = useState<'' | 'SI' | 'NO'>(''), [destino, setDestino] = useState(anteriores.at(-1)?.paso ?? '');
  const volver = <Boton variante="secundario" onClick={alVolver} disabled={ocupado}>Volver</Boton>;
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const texto = motivo.trim();
    const cerrado = 'Proceso cerrado con decisión desfavorable.', sigue = siguiente ? `Ahora está en «${siguiente.nombre}».` : 'Proceso terminado.';
    if (accion === 'avanzar') ejecutar(() => api.advanceProcess(r.id, { paso: r.paso, motivo: texto, ...decide && { favorable: favorable === 'SI' } }), favorable === 'NO' ? cerrado : sigue);
    if (accion === 'omitir') ejecutar(() => api.advanceProcess(r.id, { paso: r.paso, omitir: true, motivo: texto }), sigue);
    if (accion === 'retroceder') ejecutar(() => api.rewindProcess(r.id, destino, texto), 'El proceso volvió al paso elegido.');
    if (accion === 'cancelar') ejecutar(() => api.cancelProcess(r.id, texto), 'Proceso cancelado.');
    if (accion === 'reabrir') ejecutar(() => api.reopenProcess(r.id, texto), 'Proceso reabierto.');
  };
  const campoMotivo = (etiqueta: string, obligatorio: boolean, ejemplo: string) => <label>{etiqueta}<input maxLength={500} required={obligatorio} pattern=".*\S.*" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={ejemplo} /></label>;
  const contexto = <p className="paso-contexto">{r.cliente.nombre} · {r.esquemaNombre}, {r.tipoNombre.toLowerCase()}</p>;

  if (accion === 'avanzar') {
    if (p.bloqueo) return <div className="paso-cotizacion"><div><h3>Completar «{r.pasoNombre}»</h3>{contexto}</div>
      <p className="paso-texto">{p.bloqueo}</p><div className="form-actions">{volver}<Boton onClick={alIrAPagos}>Ir a los pagos</Boton></div></div>;
    const rechaza = decide && favorable === 'NO', faltan = !rechaza && p.faltan.length > 0;
    return <form className="paso-cotizacion" onSubmit={enviar}>
      <div><h3>{decide ? 'Registrar la decisión' : siguiente ? `Completar «${r.pasoNombre}»` : 'Terminar el proceso'}</h3>{contexto}</div>
      {decide && <Segmentado etiqueta="Resultado" valor={favorable} onChange={setFavorable} opciones={[{ valor: 'SI', etiqueta: 'Favorable' }, { valor: 'NO', etiqueta: 'Desfavorable' }]} ayuda={rechaza ? 'El proceso se cerrará como rechazado.' : undefined} />}
      {(!decide || favorable) && <>
        {faltan && <div className="proceso-faltan"><p><TriangleAlert size={16} aria-hidden /> {decide ? 'La decisión revisa el expediente completo y falta:' : 'Todavía falta:'}</p><ul>{p.faltan.map(f => <li key={f}>{f}</li>)}</ul></div>}
        {!faltan && !rechaza && <p className="paso-texto">{siguiente ? `Todo está al día. El proceso pasará a «${siguiente.nombre}».` : 'Todo está al día. El proceso quedará cerrado como terminado.'}</p>}
        {campoMotivo(rechaza ? 'Motivo de la decisión' : faltan ? 'Motivo para continuar sin eso' : 'Comentario (opcional)', rechaza || faltan, rechaza ? 'Ej.: no conformidad mayor sin cerrar' : faltan ? 'Ej.: el cliente lo envía el lunes' : '')}
        <div className="form-actions">{volver}<Boton type="submit" variante={rechaza ? 'peligro' : 'primario'} cargando={ocupado}>{rechaza ? 'Cerrar como rechazado' : faltan ? 'Continuar igualmente' : siguiente ? 'Completar paso' : 'Terminar proceso'}</Boton></div></>}
      {decide && !favorable && <div className="form-actions">{volver}</div>}
    </form>;
  }
  if (accion === 'omitir') return <form className="paso-cotizacion" onSubmit={enviar}>
    <div><h3>«{r.pasoNombre}» no hizo falta</h3>{contexto}</div>
    <p className="paso-texto">Sus documentos pendientes quedan como «No aplica» y el proceso pasa a «{siguiente?.nombre}».</p>
    {campoMotivo(r.paso === 'FASE1' ? 'Por qué no necesita fase 1' : 'Comentario (opcional)', r.paso === 'FASE1', r.paso === 'FASE1' ? 'Ej.: sin cambios importantes en el sistema de gestión' : '')}
    <div className="form-actions">{volver}<Boton type="submit" cargando={ocupado}>Seguir sin este paso</Boton></div>
  </form>;
  if (accion === 'retroceder') return <form className="paso-cotizacion" onSubmit={enviar}>
    <div><h3>Volver a un paso anterior</h3>{contexto}</div>
    <label>Volver a<select value={destino} onChange={e => setDestino(e.target.value)}>{anteriores.map(x => <option key={x.paso} value={x.paso}>{x.nombre}</option>)}</select></label>
    <p className="field-help">Ese paso y los que siguen quedan sin completar. Los documentos y sus archivos no se pierden.</p>
    {campoMotivo('Motivo', true, 'Ej.: el cliente pidió cambiar el contrato')}
    <div className="form-actions">{volver}<Boton type="submit" cargando={ocupado}>Volver a ese paso</Boton></div>
  </form>;
  return <form className="paso-cotizacion" onSubmit={enviar}>
    <div><h3>{accion === 'cancelar' ? 'Cancelar el proceso' : 'Reabrir el proceso'}</h3>{contexto}</div>
    <p className="paso-texto">{accion === 'cancelar' ? 'Sale de la lista de procesos en curso. No se borra nada: queda en «Cerrados» con su motivo y se puede reabrir.' : `Vuelve a la lista de procesos en curso, en el paso «${r.pasoNombre}».`}</p>
    {campoMotivo('Motivo', true, accion === 'cancelar' ? 'Ej.: el cliente desistió' : 'Ej.: el cliente retomó la certificación')}
    <div className="form-actions">{volver}<Boton type="submit" variante={accion === 'cancelar' ? 'peligro' : 'primario'} cargando={ocupado}>{accion === 'cancelar' ? 'Cancelar proceso' : 'Reabrir proceso'}</Boton></div>
  </form>;
}

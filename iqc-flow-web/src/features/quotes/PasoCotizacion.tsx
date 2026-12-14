import { useState, type FormEvent } from 'react';
import { api, type EvidenceType, type Quote } from '../../lib/api';
import { isoDay } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { CampoArchivo } from './CampoArchivo';
import { dinero } from './textos';

export type Paso = 'enviar' | 'responder' | 'anular' | 'corregir' | 'eliminar';

/** Lo que el detalle ejecuta: el paso en la API, el mensaje al terminar y, si se adjuntó, la evidencia del paso */
export type EjecutarPaso = (paso: () => Promise<Quote>, ok: string, evidencia?: { tipo: EvidenceType; archivo: File }) => void;

/**
 * Un paso de la cotización (enviar, registrar la respuesta, anular o corregir una enviada, eliminar un borrador).
 * «Corregir» y «Eliminar» no se ejecutan aquí: confirman y llaman a `alCorregir` (abre la cotización nueva) o `alEliminar` (cierra el cajón). Ocupa el cuerpo del cajón en lugar de las pestañas,
 * con una línea que recuerda a qué cotización se aplica, y pide solo lo necesario.
 */
export function PasoCotizacion({ paso, q, ocupado, alEjecutar, alCorregir, alEliminar, alVolver }: {
  paso: Paso; q: Quote; ocupado: boolean; alEjecutar: EjecutarPaso; alCorregir: () => void; alEliminar: () => void; alVolver: () => void;
}) {
  const hoy = isoDay(new Date());
  const [fecha, setFecha] = useState(hoy), [destinatarios, setDestinatarios] = useState(q.contactoCorreo || '');
  const [aceptada, setAceptada] = useState('SI'), [motivo, setMotivo] = useState(''), [prueba, setPrueba] = useState<File[]>([]);
  const con = (tipo: EvidenceType) => prueba[0] ? { tipo, archivo: prueba[0] } : undefined;

  function enviar(e: FormEvent) {
    e.preventDefault();
    alEjecutar(() => api.sendQuote(q.id, { fecha, destinatarios, version: q.version }),
      'Cotización marcada como enviada. Si no hay respuesta, se creará una tarea de seguimiento.', con('PROPUESTA'));
  }
  function responder(e: FormEvent) {
    e.preventDefault();
    alEjecutar(() => api.answerQuote(q.id, { aceptada: aceptada === 'SI', fecha, motivo, version: q.version }),
      aceptada === 'SI' ? 'Respuesta registrada: aceptada.' : 'Respuesta registrada: rechazada.', con('RESPUESTA'));
  }
  function anular(e: FormEvent) {
    e.preventDefault();
    alEjecutar(() => api.voidQuote(q.id, { motivo, version: q.version }), 'Cotización anulada.');
  }

  const contexto = <p className="paso-contexto">{q.cliente.razonSocial} · {dinero(q.total, q.moneda)}</p>;
  const volver = <Boton type="button" variante="secundario" onClick={alVolver} disabled={ocupado}>Volver</Boton>;

  if (paso === 'enviar') return <form className="paso-cotizacion" onSubmit={enviar}>
    <div><h3>Marcar como enviada</h3>{contexto}</div>
    <div className="form-grid corto-largo">
      <label>Fecha de envío<input type="date" required max={hoy} value={fecha} onChange={e => setFecha(e.target.value)} /></label>
      <label>Destinatarios<input maxLength={1000} value={destinatarios} onChange={e => setDestinatarios(e.target.value)} placeholder="Correos o nombres, separados por comas" /></label>
    </div>
    <CampoArchivo etiqueta="Propuesta enviada, como evidencia (opcional)" archivos={prueba} alCambiar={setPrueba} bloqueado={ocupado} />
    <div className="form-actions">{volver}<Boton type="submit" variante="primario" cargando={ocupado}>Marcar como enviada</Boton></div>
  </form>;

  if (paso === 'responder') return <form className="paso-cotizacion" onSubmit={responder}>
    <div><h3>Respuesta del cliente</h3>{contexto}</div>
    <div className="form-grid">
      <label>Respuesta<select value={aceptada} onChange={e => setAceptada(e.target.value)}><option value="SI">Aceptó la cotización</option><option value="NO">Rechazó la cotización</option></select></label>
      <label>Fecha<input type="date" required max={hoy} value={fecha} onChange={e => setFecha(e.target.value)} /></label>
    </div>
    <label>{aceptada === 'SI' ? 'Comentario (opcional)' : 'Motivo del rechazo'}<input required={aceptada === 'NO'} maxLength={1000} value={motivo} onChange={e => setMotivo(e.target.value)}
      placeholder={aceptada === 'SI' ? 'Ej.: aceptó por correo el 24/11' : 'Ej.: eligió otra certificadora por precio'} /></label>
    <CampoArchivo etiqueta="Correo o documento del cliente, como evidencia (opcional)" archivos={prueba} alCambiar={setPrueba} bloqueado={ocupado} />
    <div className="form-actions">{volver}<Boton type="submit" variante="primario" cargando={ocupado}>Registrar respuesta</Boton></div>
  </form>;

  if (paso === 'corregir') return <form className="paso-cotizacion" onSubmit={e => { e.preventDefault(); alCorregir(); }}>
    <div><h3>Corregir cotización</h3>{contexto}</div>
    <p className="paso-texto">Una cotización enviada no se edita, para que quede lo que recibió el cliente. Se creará un borrador
      con número nuevo y los mismos datos para que lo corrijas y lo envíes, y {q.numero} quedará anulada como «Reemplazada por»
      el nuevo número: su recordatorio se cancela y deja de contar como sin respuesta.</p>
    <div className="form-actions">{volver}<Boton type="submit" variante="primario" cargando={ocupado}>Crear el borrador corregible</Boton></div>
  </form>;

  if (paso === 'eliminar') return <form className="paso-cotizacion" onSubmit={e => { e.preventDefault(); alEliminar(); }}>
    <div><h3>Eliminar borrador</h3>{contexto}</div>
    <p className="paso-texto">El borrador {q.numero} nunca se envió, así que se puede eliminar del todo: desaparece de la lista con sus
      líneas y sus evidencias. El número {q.numero} no se vuelve a usar y la bitácora guarda qué cotización era. No se puede deshacer.</p>
    <div className="form-actions">{volver}<Boton type="submit" variante="peligro" cargando={ocupado}>Eliminar borrador</Boton></div>
  </form>;

  return <form className="paso-cotizacion" onSubmit={anular}>
    <div><h3>Anular cotización</h3>{contexto}</div>
    <label>Motivo<input required maxLength={1000} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: se emitió con datos equivocados" /></label>
    <div className="form-actions">{volver}<Boton type="submit" variante="peligro" cargando={ocupado}>Confirmar anulación</Boton></div>
  </form>;
}

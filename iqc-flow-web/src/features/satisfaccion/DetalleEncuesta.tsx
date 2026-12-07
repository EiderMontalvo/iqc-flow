import { useState, type FormEvent } from 'react';
import { Ban, Check, Copy, Mail } from 'lucide-react';
import { api, type Survey, type SurveyQuestion } from '../../lib/api';
import { day, errorText, stamp } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { Boton } from '../../components/ui/Boton';
import { EnviarEncuesta } from './EnviarEncuesta';
import { Medidores } from './Medidores';
import { EstadoEncuesta, PREGUNTAS } from './textos';

/** Una encuesta: lo que respondió el cliente (no se puede cambiar) o, si falta, su enlace para enviarlo */
export function DetalleEncuesta({ inicial, recienCreada, puedeGestionar, alCambiar, alCerrar }: { inicial: Survey; recienCreada: boolean; puedeGestionar: boolean; alCambiar: () => void; alCerrar: () => void }) {
  const [e, setE] = useState(inicial), [paso, setPaso] = useState<'ver' | 'enviar' | 'anular'>(recienCreada ? 'enviar' : 'ver');
  const [motivo, setMotivo] = useState(''), [ocupado, setOcupado] = useState(false), [error, setError] = useState(''), [aviso, setAviso] = useState('');
  const abierta = e.estado === 'PENDIENTE' || e.estado === 'VENCIDA', r = e.respuesta;
  function listo(n: Survey, texto: string) { setE(n); setPaso('ver'); setError(''); setAviso(texto); alCambiar(); }
  async function copiar() {
    try { await navigator.clipboard.writeText(e.enlace!); setAviso('Enlace copiado.'); setError(''); }
    catch { setError('El navegador no dejó copiar. Selecciona el enlace y cópialo a mano.'); }
  }
  async function anular(ev: FormEvent) {
    ev.preventDefault(); setOcupado(true); setError('');
    try { listo(await api.voidSurvey(e.id, motivo.trim()), 'Encuesta anulada. Su enlace ya no funciona.'); }
    catch (x) { setError(errorText(x)); } finally { setOcupado(false); }
  }
  return <Drawer onClose={alCerrar} title={e.cliente.nombre} subtitle={`${e.servicioNombre} · ${e.anio}`}>
    {aviso && <p className="form-success" role="status"><Check size={14} aria-hidden /> {aviso}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="detail-body ficha">
      <dl className="ficha-datos">
        <div><dt>Estado</dt><dd><EstadoEncuesta encuesta={e} /></dd></div>
        <div><dt>Normas certificadas</dt><dd>{e.normas.join(', ') || 'Ninguna al crearla'}</dd></div>
        <div><dt>Creada</dt><dd>{stamp(e.creadaEn)}{e.creadaPor ? ` · ${e.creadaPor}` : ''}</dd></div>
        <div><dt>Último envío</dt><dd>{e.enviadaEn ? `${stamp(e.enviadaEn)} · ${e.enviadaA}` : 'Sin enviar por correo'}</dd></div>
        {e.motivoAnulacion && <div className="span-2"><dt>Motivo de la anulación</dt><dd>{e.motivoAnulacion}</dd></div>}
      </dl>

      {r && <>
        <section className="ficha-seccion"><h3>Calificaciones</h3>
          <Medidores tope={5} medidas={(Object.keys(PREGUNTAS) as SurveyQuestion[]).map(p => ({ clave: p, nombre: PREGUNTAS[p], valor: r.calificaciones[p] ?? null, cifra: r.calificaciones[p] ? String(r.calificaciones[p]) : '—', detalle: r.calificaciones[p] ? 'de 5' : 'no aplica' }))} />
          <p>Recomendaría IQC: <strong>{r.recomendacion} de 10</strong></p></section>
        <section className="ficha-seccion"><h3>Comentario</h3><p className="detail-notes">{r.comentario || 'No dejó comentario.'}</p></section>
        <p className="field-help">Respondió {r.nombre}{r.cargo ? `, ${r.cargo}` : ''} ({stamp(r.en)}). La respuesta no se puede modificar.{r.requiereAtencion && ' Se creó una tarea en Seguimientos para llamar al cliente.'}</p>
      </>}

      {e.enlace && paso === 'ver' && <section className="ficha-seccion"><h3>Enlace para responder</h3>
        <div className="encuesta-enlace"><input readOnly aria-label="Enlace de la encuesta" value={e.enlace} onFocus={x => x.target.select()} /><Boton variante="secundario" icono={Copy} onClick={copiar}>Copiar</Boton></div>
        <p className="field-help">Vale hasta el {day(e.venceEn)} y se responde una sola vez. Puedes mandarlo también por WhatsApp.</p></section>}
      {e.estado === 'VENCIDA' && paso === 'ver' && <p className="field-help">El plazo terminó sin respuesta. Al enviarla de nuevo se amplía.</p>}

      {paso === 'enviar' && <EnviarEncuesta encuesta={e} alVolver={() => setPaso('ver')} alEnviar={n => listo(n, `Encuesta enviada a ${n.enviadaA}.`)} />}
      {paso === 'anular' && <form className="paso-cotizacion" onSubmit={anular}><h3>Anular encuesta</h3>
        <label>Motivo<input required autoFocus pattern=".*\S.*" maxLength={500} value={motivo} onChange={x => setMotivo(x.target.value)} placeholder="Ej.: se eligió otro servicio" /></label>
        <div className="form-actions"><Boton variante="secundario" onClick={() => setPaso('ver')}>Volver</Boton><Boton type="submit" variante="peligro" cargando={ocupado}>Anular encuesta</Boton></div></form>}
      {puedeGestionar && abierta && paso === 'ver' && <div className="form-actions">
        <Boton variante="secundario" icono={Ban} onClick={() => { setAviso(''); setPaso('anular'); }}>Anular</Boton>
        <Boton icono={Mail} onClick={() => { setAviso(''); setPaso('enviar'); }}>{e.enviadaEn ? 'Enviar de nuevo' : 'Enviar por correo'}</Boton></div>}
    </div>
  </Drawer>;
}

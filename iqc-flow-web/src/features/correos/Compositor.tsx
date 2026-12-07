import { useEffect, useId, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
import { Eye, FileText, Image, Paperclip, PenLine, Send, Trash2, X } from 'lucide-react';
import type { MailAccount, MailAssistantStatus } from '../../lib/api';
import { errorText, kb } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { Segmentado } from '../../components/ui/Segmentado';
import { pesoTotal, sumarAdjuntos } from './adjuntos';
import type { Borrador } from './borradores';
import { ElegirCarta } from './ElegirCarta';
import { nombreCuenta } from './etiquetas';
import { VistaPrevia } from './VistaPrevia';

export interface DatosEnvio { cuenta: string; para: string; asunto: string; cuerpo: string; marcarAtendido: boolean; adjuntos: File[] }
export type TonoIa = 'FORMAL' | 'CERCANO';

/**
 * Redactar un correo: la respuesta a uno recibido (el destinatario es quien escribió, solo se muestra) o uno nuevo. Cada cambio sube
 * a quien guarda el borrador. La IA solo propone (`alGenerar`): lo que genera cae en el borrador para que una persona lo revise y lo
 * envíe, y si ya había texto, antes se pregunta si se reemplaza. La firma la pone el servidor: se ve en «Vista previa».
 * Los archivos se adjuntan con el botón, arrastrándolos o pegando una captura; una carta ya emitida se elige de la lista.
 */
export function Compositor({ modo, cuentas, borrador, cuentaPorDefecto, ia, puedeCartas, alGenerar, alCambiar, alEnviar, alDescartar }: {
  modo: 'respuesta' | 'nuevo'; cuentas: MailAccount[] | null; borrador: Borrador; cuentaPorDefecto: string;
  puedeCartas: boolean; ia?: MailAssistantStatus | null; alGenerar?: (tono: TonoIa, instrucciones: string) => Promise<{ asunto: string; cuerpo: string }>;
  alCambiar: (b: Borrador) => void; alEnviar: (d: DatosEnvio) => Promise<void>; alDescartar: () => void;
}) {
  const id = useId(), listas = (cuentas ?? []).filter(c => c.configurado);
  const [b, setB] = useState<Borrador>(borrador), [error, setError] = useState(''), [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState<'descartar' | 'reemplazar' | null>(null), [previa, setPrevia] = useState(false), [conIa, setConIa] = useState(false);
  const [tono, setTono] = useState<TonoIa>('FORMAL'), [instrucciones, setInstrucciones] = useState(''), [generando, setGenerando] = useState(false), [errorIa, setErrorIa] = useState('');
  const seguir = useRef<HTMLButtonElement>(null), formulario = useRef<HTMLFormElement>(null);
  useEffect(() => { if (confirmando) seguir.current?.focus(); }, [confirmando]);
  const cuenta = listas.some(c => c.cuenta === b.cuenta) ? b.cuenta! : listas.some(c => c.cuenta === cuentaPorDefecto) ? cuentaPorDefecto : listas[0]?.cuenta ?? '';
  // Lo último escrito, también para lo que termina después (una carta que se descarga, un texto de la IA)
  const ultimo = useRef(b), vivo = useRef(true), archivo = useRef<HTMLInputElement>(null);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const cambiar = (parte: Partial<Borrador>) => { if (!vivo.current) return; ultimo.current = { ...ultimo.current, ...parte }; setB(ultimo.current); alCambiar(ultimo.current); };
  const [conCartas, setConCartas] = useState(false), [arrastrando, setArrastrando] = useState(false), [errorAdjunto, setErrorAdjunto] = useState(''), [bajandoCarta, setBajandoCarta] = useState(false);
  const adjuntos = b.adjuntos ?? [];
  function adjuntar(nuevos: File[]) {
    if (enviando || !nuevos.length) return;
    const r = sumarAdjuntos(ultimo.current.adjuntos ?? [], nuevos), nombres = new Set(r.archivos.map(a => a.name));
    setErrorAdjunto(r.error); cambiar({ adjuntos: r.archivos, perdidos: ultimo.current.perdidos?.filter(n => !nombres.has(n)) });
  }
  const traeArchivos = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  const soltar = (e: DragEvent) => { if (!traeArchivos(e)) return; e.preventDefault(); setArrastrando(false); adjuntar([...e.dataTransfer.files]); };
  // Al copiar de Word o Excel viene el texto y además su imagen: ahí manda el texto
  const pegar = (e: ClipboardEvent) => { if (e.clipboardData.files.length && !e.clipboardData.types.includes('text/plain')) { e.preventDefault(); adjuntar([...e.clipboardData.files]); } };
  const hayTexto = !!b.cuerpo.trim(), iaDisponible = !!ia?.disponible && !!alGenerar;

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (enviando || bajandoCarta || !hayTexto || !cuenta) return;
    setEnviando(true); setError('');
    try { await alEnviar({ cuenta, para: (b.para ?? '').trim(), asunto: b.asunto.trim(), cuerpo: b.cuerpo.trim(), marcarAtendido: !!b.marcarAtendido, adjuntos }); }
    catch (e) { setError(errorText(e)); setEnviando(false); }
  }
  async function generar() {
    if (!alGenerar) return;
    setConfirmando(null); setGenerando(true); setErrorIa('');
    try { const r = await alGenerar(tono, instrucciones.trim()); cambiar({ asunto: r.asunto.trim() || b.asunto, cuerpo: r.cuerpo, deIa: true }); setConIa(false); setPrevia(false); }
    catch (e) { setErrorIa(errorText(e)); } finally { setGenerando(false); }
  }
  const teclas = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); formulario.current?.requestSubmit(); } };

  return <form ref={formulario} className="redactar" onSubmit={enviar} onKeyDown={teclas} onPaste={pegar} onDrop={soltar}
    onDragOver={e => { if (traeArchivos(e)) { e.preventDefault(); setArrastrando(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastrando(false); }} aria-label={modo === 'respuesta' ? 'Responder el correo' : 'Correo nuevo'}>
    {cuentas && listas.length === 0 && <p className="form-error" role="alert">Ninguna cuenta de correo está lista para enviar. Pide a quien administra IQC Core que la configure.</p>}
    <div className="redactar-campo"><label htmlFor={`${id}-de`}>De</label>
      <select id={`${id}-de`} value={cuenta} onChange={e => cambiar({ cuenta: e.target.value })} required disabled={listas.length === 0}>
        {listas.map(c => <option key={c.cuenta} value={c.cuenta}>{nombreCuenta(c.cuenta)} · {c.remitente}</option>)}</select></div>
    <div className="redactar-campo"><label htmlFor={`${id}-para`}>Para</label>
      <input id={`${id}-para`} type="email" required maxLength={254} readOnly={modo === 'respuesta'} value={b.para ?? ''} onChange={e => cambiar({ para: e.target.value })} autoComplete="off" autoFocus={modo === 'nuevo' && !b.para} /></div>
    <div className="redactar-campo"><label htmlFor={`${id}-asunto`}>Asunto</label>
      <input id={`${id}-asunto`} required maxLength={200} value={b.asunto} onChange={e => cambiar({ asunto: e.target.value })} /></div>
    {b.deIa && <p className="correo-aviso-ia" role="note"><Icono.ia size={16} aria-hidden /> Este texto lo redactó la IA. Léelo y corrígelo antes de enviarlo.</p>}

    {previa && cuenta ? <VistaPrevia cuenta={cuenta} cuerpo={b.cuerpo} />
      : <textarea className="redactar-mensaje" aria-label="Mensaje" required maxLength={20000} value={b.cuerpo} onChange={e => cambiar({ cuerpo: e.target.value })} placeholder="Escribe tu mensaje"
        autoFocus={modo === 'respuesta' || !!b.para} />}

    {arrastrando && <div className="redactar-soltar" aria-hidden><Paperclip size={20} /> Suelta aquí para adjuntar</div>}

    {conCartas && <ElegirCarta alOcupar={setBajandoCarta} alElegir={pdf => { adjuntar([pdf]); setConCartas(false); }} />}
    {!!b.perdidos?.length && <p className="redactar-perdidos" role="note"><span>Al recargar la página se quitaron estos adjuntos: {b.perdidos.join(', ')}. Vuelve a elegirlos si hacen falta.</span>
      <Boton variante="texto" pequeno onClick={() => cambiar({ perdidos: [] })}>Entendido</Boton></p>}
    {adjuntos.length > 0 && <div className="redactar-adjuntos"><ul aria-label="Adjuntos">{adjuntos.map((a, i) => { const Dibujo = a.type.startsWith('image/') ? Image : FileText; return <li key={`${a.name}-${i}`}>
      <Dibujo size={16} aria-hidden /><span title={a.name}>{a.name}</span><small>{kb(a.size)}</small>
      <BotonIcono etiqueta={`Quitar ${a.name}`} icono={X} tamano={14} disabled={enviando} onClick={() => { setErrorAdjunto(''); cambiar({ adjuntos: adjuntos.filter((_, j) => j !== i) }); }} /></li>; })}</ul>
      {adjuntos.length > 1 && <small>{adjuntos.length} adjuntos, {kb(pesoTotal(adjuntos))} de 15 MB</small>}</div>}
    {errorAdjunto && <p className="form-error" role="alert">{errorAdjunto}</p>}

    {conIa && <div className="redactar-ia">
      <Segmentado etiqueta="Tono" valor={tono} onChange={setTono} opciones={[{ valor: 'FORMAL', etiqueta: 'Formal' }, { valor: 'CERCANO', etiqueta: 'Cercano' }]} />
      <div className="campo"><label htmlFor={`${id}-ia`}>Qué debe decir (opcional)</label>
        <textarea id={`${id}-ia`} rows={2} maxLength={1000} value={instrucciones} onChange={e => setInstrucciones(e.target.value)} placeholder="Confirmar la reunión del jueves y pedir el RUC" /></div>
      {confirmando === 'reemplazar'
        ? <div className="correos-confirmar" role="alert"><span>Ya escribiste un texto. ¿Reemplazarlo?</span>
          <Boton variante="peligro" pequeno onClick={generar}>Reemplazarlo</Boton><Boton variante="secundario" pequeno ref={seguir} onClick={() => setConfirmando(null)}>Conservar el mío</Boton></div>
        : <Boton variante="secundario" pequeno icono={Icono.ia} cargando={generando} onClick={() => hayTexto ? setConfirmando('reemplazar') : void generar()}>Generar borrador</Boton>}
      {errorIa && <p className="form-error" role="alert">{errorIa}</p>}
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}

    <div className="redactar-barra">
      {confirmando === 'descartar'
        ? <div className="correos-confirmar" role="alert"><span>¿Descartar el borrador? Se pierde lo escrito y lo adjuntado.</span>
          <Boton variante="peligro" pequeno onClick={alDescartar}>Descartarlo</Boton><Boton variante="secundario" pequeno ref={seguir} onClick={() => setConfirmando(null)}>Seguir editando</Boton></div>
        : <>
          <Boton type="submit" variante="primario" icono={Send} cargando={enviando} disabled={!cuenta || !hayTexto || bajandoCarta} title="Ctrl + Entrar">Enviar</Boton>
          <input ref={archivo} type="file" multiple hidden onChange={e => { adjuntar([...(e.target.files ?? [])]); e.target.value = ''; }} />
          <Boton variante="texto" pequeno icono={Paperclip} disabled={enviando} title="PDF, imágenes u otros archivos, hasta 15 MB. También puedes arrastrarlos aquí" onClick={() => archivo.current?.click()}>Adjuntar</Boton>
          {puedeCartas && <Boton variante="texto" pequeno icono={Icono.carta} disabled={enviando} aria-expanded={conCartas} title="Adjuntar una carta ya emitida" onClick={() => setConCartas(v => !v)}>Carta</Boton>}
          <Boton variante="texto" pequeno icono={previa ? PenLine : Eye} disabled={!cuenta || (!previa && !hayTexto)} onClick={() => setPrevia(v => !v)}>{previa ? 'Seguir escribiendo' : 'Vista previa'}</Boton>
          {alGenerar && <Boton variante="texto" pequeno icono={Icono.ia} aria-expanded={conIa} disabled={!iaDisponible} title={iaDisponible ? undefined : ia?.motivo ?? 'El asistente de IA está apagado'} onClick={() => setConIa(v => !v)}>Redactar con IA</Boton>}
          {modo === 'respuesta' && <label className="check-row redactar-atendido"><input type="checkbox" checked={!!b.marcarAtendido} onChange={e => cambiar({ marcarAtendido: e.target.checked })} /> Marcar como atendido</label>}
          <BotonIcono etiqueta="Descartar el borrador" icono={Trash2} tamano={17} className="redactar-descartar" disabled={enviando} onClick={() => hayTexto || adjuntos.length ? setConfirmando('descartar') : alDescartar()} /></>}
    </div>
  </form>;
}

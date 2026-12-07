import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Archive, ArrowLeft, Check, Download, Undo2 } from 'lucide-react';
import { api, NO_DESEADOS, type MailContent, type MailAccount, type MailAiSummary, type MailAssistantStatus, type MailDetail, type MailSent, type MailState, type MailSummary, type MailType } from '../../lib/api';
import { errorText, initials, stamp } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { BuscadorCliente } from '../../components/BuscadorCliente';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import type { Borrador } from './borradores';
import { Compositor, type DatosEnvio, type TonoIa } from './Compositor';
import { EtiquetaTipo, ESTADOS, TIPOS, nombreCuenta, quienEscribe } from './etiquetas';
import { ListaAdjuntos } from './ListaAdjuntos';
import { MensajeConFormato } from './MensajeConFormato';
import { TextoCorreo } from './TextoCorreo';

const ESTADOS_LISTA = Object.keys(ESTADOS) as MailState[];
const respuestaDe = (asunto: string) => /^re:/i.test(asunto.trim()) ? asunto.trim() : `Re: ${asunto.trim()}`;

/** Por qué tiene ese tipo, en una línea: «Clasificado por IA: SUNAT solicita…» (el motivo de la IA ya viene con «IA: », que no se repite) */
function origenDelTipo(d: MailDetail) {
  const motivo = d.motivoTipo ? `: ${d.motivoTipo.replace(/^IA:\s*/, '').replace(/\.$/, '')}` : '';
  return d.origenTipo === 'MANUAL' ? 'Tipo elegido por una persona' : `Clasificado por ${d.origenTipo === 'IA' ? 'IA' : 'reglas'}${motivo}`;
}

interface Props {
  /** Nulo mientras llega */
  contenido: MailContent | null;
  detalle: MailDetail; guardando: boolean; puedeResponder: boolean; puedeCotizar: boolean; puedeSeguimiento: boolean; puedeCartas: boolean; ia: MailAssistantStatus | null;
  cuentasEnvio: MailAccount[] | null; borrador: Borrador | undefined;
  /** Sube cada vez que se pide responder con el teclado */
  pedidoRespuesta: number;
  alCambiarBorrador: (b: Borrador | null) => void; alActualizar: (parche: object) => Promise<void>;
  alEnviado: (enviado: MailSent, atendido: boolean) => void; alAbrirOtro: (id: string) => void; alVolver: () => void; alCambiarEstado: (e: MailState) => void;
  alCotizar: () => void; alSeguimiento: () => void; alIrAClientes: () => void;
}

/** Asunto y remitente: salen de la fila de la lista, así se ven al instante mientras llega el texto */
export function CabeceraCorreo({ correo: c, children }: { correo: MailSummary | MailDetail; children?: ReactNode }) {
  const para = 'para' in c ? c.para : null, cc = 'cc' in c ? c.cc : null;
  return <header className="correo-cabecera">
    <h2 id="correo-asunto" tabIndex={-1}>{c.asunto || '(sin asunto)'}</h2>
    <div className="correo-remite">
      <span className="correo-avatar" aria-hidden>{initials(quienEscribe(c))}</span>
      <div className="correo-remite-datos">
        <p><strong>{quienEscribe(c)}</strong>{c.remitenteNombre && <> <span className="correo-direccion">{c.remitenteCorreo}</span></>}</p>
        <p className="correo-meta">Para {nombreCuenta(c.cuenta)}{/[,;]/.test(para ?? '') && <> · {para}</>}{cc && <> · Cc {cc}</>}</p>
      </div>
      <time className="correo-meta" dateTime={c.fecha}>{stamp(c.fecha)}</time>
    </div>
    {children}
  </header>;
}

/** Lectura de un correo: la barra de acciones fija arriba y, debajo, quién escribe, el mensaje (con su formato si lo trae), los adjuntos, lo respondido y la respuesta */
export function LecturaCorreo(p: Props) {
  const d = p.detalle, sospechoso = d.tipo === 'SOSPECHOSO', html = sospechoso ? null : p.contenido?.html;
  // Los logos de la firma ya se ven en el mensaje: no se repiten como adjuntos
  const adjuntos = html ? d.adjuntos.filter(a => !p.contenido!.incrustados.includes(a.indice)) : d.adjuntos;
  const [respondiendo, setRespondiendo] = useState(!!p.borrador), [vinculando, setVinculando] = useState(false);
  const [resumen, setResumen] = useState<MailAiSummary | null>(null), [resumiendo, setResumiendo] = useState(false), [errorIa, setErrorIa] = useState('');
  const compositor = useRef<HTMLElement>(null), respuestasPrevias = useRef(d.respuestas.length), esperaFoco = useRef(false);
  const iaLista = !!p.ia?.disponible, abierto = d.estado === 'NUEVO' || d.estado === 'EN_CURSO';
  useEffect(() => { if (p.pedidoRespuesta) setRespondiendo(true); }, [p.pedidoRespuesta]);
  // El texto se muestra sin las rachas de líneas vacías que dejan los correos con plantilla
  // y sin las marcas de imágenes incrustadas («[cid:image002.png@…]»), que no se pueden mostrar y solo estorban
  const texto = useMemo(() => d.texto.replace(/\[cid:[^\]\s]+\]/g, '').replace(/(?:\r?\n[ \t]*){3,}/g, '\n\n').trim(), [d.texto]);
  useEffect(() => { if (respondiendo) compositor.current?.scrollIntoView({ block: 'start' }); }, [respondiendo]);
  // Tras enviar, el foco pasa al encabezado de las respuestas enviadas (si no, caería al principio de la página)
  useEffect(() => {
    if (d.respuestas.length > respuestasPrevias.current) { document.getElementById('correo-resp-t')?.focus(); esperaFoco.current = false; }
    respuestasPrevias.current = d.respuestas.length;
  }, [d.respuestas.length]);

  const borradorBase: Borrador = p.borrador ?? { asunto: respuestaDe(d.asunto), cuerpo: '', para: d.remitenteCorreo, cuenta: d.cuenta, marcarAtendido: true };
  async function resumir() {
    setResumiendo(true); setErrorIa('');
    try { setResumen(await api.mailAiSummary(d.id)); } catch (e) { setErrorIa(errorText(e)); } finally { setResumiendo(false); }
  }
  const generar = (tono: TonoIa, instrucciones: string) => api.mailAiDraft(d.id, { tono, ...(instrucciones ? { instrucciones } : {}) });
  async function enviar(datos: DatosEnvio) {
    const enviado = await api.replyMail(d.id, { cuenta: datos.cuenta, asunto: datos.asunto, cuerpo: datos.cuerpo, marcarAtendido: datos.marcarAtendido }, datos.adjuntos);
    p.alCambiarBorrador(null); setRespondiendo(false); p.alEnviado(enviado, datos.marcarAtendido);
    // Red de seguridad: si la lista de respuestas no llega a tiempo, el foco no se queda perdido en el cuerpo de la página
    esperaFoco.current = true;
    window.setTimeout(() => { if (esperaFoco.current && document.activeElement === document.body) document.getElementById('correo-asunto')?.focus(); esperaFoco.current = false; }, 2000);
  }
  const quitarBorrador = () => { p.alCambiarBorrador(null); setRespondiendo(false); };

  return <article className="correo-lectura" aria-labelledby="correo-asunto">
    <div className="correo-acciones" role="toolbar" aria-label="Qué hacer con este correo">
      <BotonIcono etiqueta="Volver a la lista" icono={ArrowLeft} className="solo-una-columna" onClick={p.alVolver} />
      {p.puedeResponder && <>
        <Boton variante="secundario" pequeno icono={Icono.responder} title="R" onClick={() => setRespondiendo(true)} disabled={respondiendo}>Responder</Boton>
        {abierto ? <>
          <Boton variante="secundario" pequeno icono={Check} title="E" disabled={p.guardando} onClick={() => p.alCambiarEstado('ATENDIDO')}>Atendido</Boton>
          <BotonIcono etiqueta="Descartar (Supr)" icono={Archive} disabled={p.guardando} onClick={() => p.alCambiarEstado('DESCARTADO')} /></>
          : <Boton variante="secundario" pequeno icono={Undo2} disabled={p.guardando} onClick={() => p.alCambiarEstado('NUEVO')}>Volver a pendientes</Boton>}
      </>}
      <span className="correo-acciones-resto">
        {p.puedeCotizar && <Boton variante="texto" pequeno icono={Icono.cotizacion} onClick={p.alCotizar} aria-label="Crear cotización" title="Crear cotización"><span className="correo-accion-texto">Cotizar</span></Boton>}
        {p.puedeSeguimiento && <Boton variante="texto" pequeno icono={Icono.seguimiento} onClick={p.alSeguimiento} aria-label="Crear seguimiento" title="Crear seguimiento"><span className="correo-accion-texto">Seguimiento</span></Boton>}
        {p.puedeResponder && <Boton variante="texto" pequeno icono={Icono.ia} onClick={resumir} cargando={resumiendo} disabled={!iaLista || resumiendo || !!resumen}
          aria-label="Resumir con IA" title={iaLista ? 'Resumir con IA' : p.ia?.motivo ?? 'El asistente de IA está apagado'}><span className="correo-accion-texto">Resumir</span></Boton>}
        {d.tieneEml && <a className="icon-button" href={api.mailEmlUrl(d.id)} aria-label="Descargar el correo original" title="Descargar el correo original (.eml)"><Download size={17} aria-hidden /></a>}
      </span>
    </div>
    <div className="correo-hoja">
    <CabeceraCorreo correo={d} />

    {/* La ficha: tipo, estado y cliente en una sola línea. Tipo y estado se guardan al elegir (sin «Aplicar») */}
    <div className="correo-ficha">
      <label className="correo-ficha-campo" title={origenDelTipo(d)}><span>Tipo</span>
        <select value={d.tipo} disabled={!p.puedeResponder || p.guardando} onChange={e => void p.alActualizar({ tipo: e.target.value as MailType })}>
          {(Object.keys(TIPOS) as MailType[]).map(t => <option key={t} value={t}>{TIPOS[t].etiqueta}</option>)}</select></label>
      <label className="correo-ficha-campo"><span>Estado</span>
        <select value={d.estado} disabled={!p.puedeResponder || p.guardando} onChange={e => void p.alActualizar({ estado: e.target.value as MailState })}>
          {ESTADOS_LISTA.map(e => <option key={e} value={e}>{e === 'NUEVO' ? 'Nuevo (sin tratar)' : ESTADOS[e]}</option>)}</select></label>
      <div className="correo-ficha-campo correo-cliente"><span>Cliente</span>
        {d.cliente
          ? <span className="correo-cliente-fila"><Icono.cliente size={16} aria-hidden /><BotonEnlaceCliente nombre={d.cliente.razonSocial} alIr={p.alIrAClientes} />
            {p.puedeResponder && <Boton variante="texto" pequeno className="danger" disabled={p.guardando} onClick={() => void p.alActualizar({ quitarCliente: true })}>Quitar</Boton>}</span>
          : p.puedeResponder ? <Boton variante="texto" pequeno onClick={() => setVinculando(v => !v)} aria-expanded={vinculando}>{vinculando ? 'Cancelar' : 'Vincular a un cliente'}</Boton>
          : <span className="correo-direccion">Sin vincular</span>}
      </div>
    </div>
    {vinculando && !d.cliente && <BuscadorCliente etiqueta="Buscar cliente" value={null} onChange={c => { if (c) { setVinculando(false); void p.alActualizar({ clienteId: c.id }); } }} />}

    {/* La región existe siempre: un lector de pantalla solo anuncia lo que aparece en una región que ya estaba en la página */}
    <div className="correo-resumen-zona" aria-live="polite">
      {errorIa && <p className="form-error" role="alert">{errorIa}</p>}
      {resumen && <div className="correo-resumen" role="region" aria-label="Resumen generado por IA">
        <p className="correo-aviso-ia"><Icono.ia size={14} aria-hidden /> Resumen generado por IA. Confirma con el texto del correo.</p>
        <p>{resumen.resumen}</p>
        {resumen.puntosClave.length > 0 && <ul>{resumen.puntosClave.map(k => <li key={k}>{k}</li>)}</ul>}
        {resumen.accionSugerida && <p><strong>Acción sugerida:</strong> {resumen.accionSugerida}</p>}
        {resumen.tipoSugerido && resumen.tipoSugerido !== d.tipo && <p>Tipo sugerido: <EtiquetaTipo tipo={resumen.tipoSugerido} />{' '}
          <Boton variante="texto" onClick={() => void p.alActualizar({ tipo: resumen.tipoSugerido })}>Aplicar</Boton></p>}
      </div>}
    </div>

    <section className="correo-texto-zona" aria-label="Mensaje" aria-busy={!p.contenido}>
      {sospechoso && <p className="notice" role="note">Marcado como sospechoso: se muestra solo el texto, sin enlaces ni imágenes. Si es de confianza, cámbiale el tipo.</p>}
      {html ? <MensajeConFormato contenido={{ ...p.contenido!, html }} imagenesAlAbrir={!NO_DESEADOS.includes(d.tipo)} /> : !p.contenido && !sospechoso ? <div className="correo-formato-espera" /> : <>
      {d.textoTruncado && <p className="notice" role="note">El correo es muy largo y aquí se muestra solo el principio. El mensaje completo está en el original (.eml).</p>}
      {texto ? <TextoCorreo texto={texto} sinEnlaces={sospechoso} /> : <p className="correo-sin-texto">Sin texto: el correo solo trae adjuntos o imágenes.</p>}</>}
    </section>

    {adjuntos.length > 0 && <section aria-labelledby="correo-adjuntos-t">
      <h3 id="correo-adjuntos-t">{adjuntos.length === 1 ? '1 adjunto' : `${adjuntos.length} adjuntos`}</h3>
      <ListaAdjuntos adjuntos={adjuntos} url={i => api.mailAttachmentUrl(d.id, i)} />
      <p className="field-help">Ábrelos solo si confías en quien los envía.</p>
    </section>}

    {d.respuestas.length > 0 && <section aria-labelledby="correo-resp-t"><h3 id="correo-resp-t" tabIndex={-1}>{d.respuestas.length === 1 ? 'Respuesta enviada' : `${d.respuestas.length} respuestas enviadas`}</h3>
      {d.respuestas.map(r => <article className="correo-respuesta" key={r.id}>
        <p className="correo-respuesta-meta">De {nombreCuenta(r.cuenta)} a <span className="correo-direccion">{r.para}</span> · <time dateTime={r.enviadoEn}>{stamp(r.enviadoEn)}</time></p>
        <TextoCorreo texto={r.texto} />{r.adjuntos.length > 0 && <ListaAdjuntos adjuntos={r.adjuntos} url={i => api.mailSentAttachmentUrl(r.id, i)} />}</article>)}</section>}

    {p.puedeResponder && (respondiendo
      ? <section ref={compositor} className="correo-responder" aria-label="Tu respuesta">
        <Compositor modo="respuesta" cuentas={p.cuentasEnvio} cuentaPorDefecto={d.cuenta} borrador={borradorBase} puedeCartas={p.puedeCartas} ia={p.ia} alGenerar={generar}
          alCambiar={p.alCambiarBorrador} alEnviar={enviar} alDescartar={quitarBorrador} /></section>
      : <button type="button" className="correo-responder-entrada" onClick={() => setRespondiendo(true)}><Icono.responder size={16} aria-hidden />Responder a {quienEscribe(d)}</button>)}

    {d.hilo.length > 0 && <section aria-labelledby="correo-hilo-t"><h3 id="correo-hilo-t">En la misma conversación</h3>
      <ul className="correo-hilo">{d.hilo.map(h => <li key={h.id}><Boton variante="texto" onClick={() => p.alAbrirOtro(h.id)}>{h.asunto || '(sin asunto)'}</Boton>
        <span>{h.remitenteCorreo} · <time dateTime={h.fecha}>{stamp(h.fecha)}</time></span></li>)}</ul></section>}
    </div>
  </article>;
}

/** El nombre del cliente vinculado, que lleva a su ficha en Clientes */
function BotonEnlaceCliente({ nombre, alIr }: { nombre: string; alIr: () => void }) {
  return <Boton variante="texto" pequeno className="correo-cliente-nombre" onClick={alIr} title="Ver en Clientes">{nombre}</Boton>;
}

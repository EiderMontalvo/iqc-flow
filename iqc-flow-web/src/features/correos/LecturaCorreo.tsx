import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Download, FileText, Paperclip } from 'lucide-react';
import { api, type MailAccount, type MailAiSummary, type MailAssistantStatus, type MailDetail, type MailSent, type MailState, type MailType } from '../../lib/api';
import { errorText, kb, stamp } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { BuscadorCliente } from '../../components/BuscadorCliente';
import { Boton, BotonEnlace } from '../../components/ui/Boton';
import type { Borrador } from './borradores';
import { Compositor, type DatosEnvio, type TonoIa } from './Compositor';
import { EtiquetaTipo, ESTADOS, TIPOS, nombreCuenta, quienEscribe } from './etiquetas';

const ESTADOS_LISTA = Object.keys(ESTADOS) as MailState[];
const respuestaDe = (asunto: string) => /^re:/i.test(asunto.trim()) ? asunto.trim() : `Re: ${asunto.trim()}`;

/** Por qué tiene ese tipo, en una línea: «Clasificado por IA: SUNAT solicita…» (el motivo de la IA ya viene con «IA: », que no se repite) */
function origenDelTipo(d: MailDetail) {
  const motivo = d.motivoTipo ? `: ${d.motivoTipo.replace(/^IA:\s*/, '').replace(/\.$/, '')}` : '';
  return d.origenTipo === 'MANUAL' ? 'Tipo elegido por una persona' : `Clasificado por ${d.origenTipo === 'IA' ? 'IA' : 'reglas'}${motivo}`;
}

/** Iniciales para el círculo del remitente: «Veit Rodriguez» → «VR»; un correo sin nombre, su primera letra */
const iniciales = (nombre: string) => nombre.replace(/<.*?>|["']/g, '').split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('') || '?';

type Bloque = { clase: 'texto'; texto: string } | { clase: 'reenvio'; filas: Array<[string, string]> } | { clase: 'cita'; texto: string };
const CABECERA_REENVIO = /^\s*(De|From|Enviado(?: el)?|Sent|Fecha|Date|Para|To|CC|Cc|CCO|Asunto|Subject|Importancia|Importance)\s*:\s*(.*)$/;
const SEPARADOR_REENVIO = /^\s*-{3,}\s*(Original Message|Mensaje original|Forwarded message|Mensaje reenviado)?\s*-{0,}\s*$/i;

/**
 * Parte el texto plano en bloques para leerlo mejor: las cabeceras de un reenvío («De: / Enviado el: / Para: / Asunto:») se ven como una
 * ficha aparte y lo citado con «>» como cita; el resto es el mensaje. Solo cambia cómo se ve: el texto es el mismo
 */
function bloques(texto: string): Bloque[] {
  const lineas = texto.split(/\r?\n/), salida: Bloque[] = [];
  let i = 0, suelto: string[] = [];
  const cerrar = () => { const t = suelto.join('\n').replace(/^\n+|\n+$/g, ''); if (t) salida.push({ clase: 'texto', texto: t }); suelto = []; };
  while (i < lineas.length) {
    let j = i; const filas: Array<[string, string]> = [];
    if (SEPARADOR_REENVIO.test(lineas[j])) j++;
    for (let m; j < lineas.length && (m = CABECERA_REENVIO.exec(lineas[j])); j++) filas.push([m[1], m[2]]);
    if (filas.length >= 2) { cerrar(); salida.push({ clase: 'reenvio', filas }); i = j; continue; }
    if (/^\s*>/.test(lineas[i])) {
      cerrar(); const citadas: string[] = [];
      for (; i < lineas.length && /^\s*>/.test(lineas[i]); i++) citadas.push(lineas[i].replace(/^\s*>\s?/, ''));
      salida.push({ clase: 'cita', texto: citadas.join('\n') }); continue;
    }
    suelto.push(lineas[i]); i++;
  }
  cerrar();
  return salida;
}

function TextoCorreo({ texto }: { texto: string }) {
  const partes = useMemo(() => bloques(texto), [texto]);
  return <div className="correo-texto">{partes.map((b, i) => b.clase === 'reenvio'
    ? <dl key={i} className="correo-reenvio">{b.filas.map(([k, v], j) => <div key={j}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    : b.clase === 'cita' ? <blockquote key={i}>{b.texto}</blockquote>
    : <p key={i}>{b.texto}</p>)}</div>;
}

interface Props {
  detalle: MailDetail; guardando: boolean; puedeResponder: boolean; puedeCotizar: boolean; puedeSeguimiento: boolean; ia: MailAssistantStatus | null;
  cuentasEnvio: MailAccount[]; borrador: Borrador | undefined;
  alCambiarBorrador: (b: Borrador | null) => void; alActualizar: (parche: object) => Promise<void>;
  alEnviado: (enviado: MailSent, atendido: boolean) => void; alAbrirOtro: (id: string) => void; alVolver: () => void;
  alCotizar: () => void; alSeguimiento: () => void; alIrAClientes: () => void;
}

/** Lectura de un correo: quién lo escribió, qué hacer con él, el texto (siempre texto plano), y debajo la respuesta, los adjuntos y el hilo */
export function LecturaCorreo(p: Props) {
  const d = p.detalle;
  const [respondiendo, setRespondiendo] = useState(!!p.borrador), [vinculando, setVinculando] = useState(false);
  const [resumen, setResumen] = useState<MailAiSummary | null>(null), [resumiendo, setResumiendo] = useState(false), [errorIa, setErrorIa] = useState('');
  const compositor = useRef<HTMLElement>(null), respuestasPrevias = useRef(d.respuestas.length), esperaFoco = useRef(false);
  const iaLista = !!p.ia?.disponible;
  // El texto se muestra sin las rachas de líneas vacías que dejan los correos con plantilla
  // y sin las marcas de imágenes incrustadas («[cid:image002.png@…]»), que no se pueden mostrar y solo estorban
  const texto = useMemo(() => d.texto.replace(/\[cid:[^\]\s]+\]/g, '').replace(/(?:\r?\n[ \t]*){3,}/g, '\n\n').trim(), [d.texto]);
  useEffect(() => { if (respondiendo) compositor.current?.scrollIntoView({ block: 'nearest' }); }, [respondiendo]);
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
    const enviado = await api.replyMail(d.id, { cuenta: datos.cuenta, asunto: datos.asunto, cuerpo: datos.cuerpo, marcarAtendido: datos.marcarAtendido });
    p.alCambiarBorrador(null); setRespondiendo(false); p.alEnviado(enviado, datos.marcarAtendido);
    // Red de seguridad: si la lista de respuestas no llega a tiempo, el foco no se queda perdido en el cuerpo de la página
    esperaFoco.current = true;
    window.setTimeout(() => { if (esperaFoco.current && document.activeElement === document.body) document.getElementById('correo-asunto')?.focus(); esperaFoco.current = false; }, 2000);
  }
  const quitarBorrador = () => { p.alCambiarBorrador(null); setRespondiendo(false); };
  const motivoIa = iaLista ? undefined : 'correos-ia-motivo';

  return <article className="correo-lectura-cuerpo" aria-labelledby="correo-asunto">
    <Boton variante="texto" icono={ArrowLeft} className="solo-movil" onClick={p.alVolver}>Volver a la lista</Boton>
    <header className="correo-cabecera">
      <h2 id="correo-asunto" tabIndex={-1}>{d.asunto || '(sin asunto)'}</h2>
      <div className="correo-remite">
        <span className="correo-avatar" aria-hidden>{iniciales(quienEscribe(d))}</span>
        <div className="correo-remite-datos">
          <p><strong>{quienEscribe(d)}</strong>{d.remitenteNombre && <> <span className="correo-direccion">{d.remitenteCorreo}</span></>}</p>
          <p className="correo-meta"><time dateTime={d.fecha}>{stamp(d.fecha)}</time> · Llegó a {nombreCuenta(d.cuenta)}
            {(d.cc || /[,;]/.test(d.para ?? '')) && <> · Para {d.para}{d.cc && <> · Cc {d.cc}</>}</>}</p>
        </div>
        {d.tieneEml && <BotonEnlace variante="texto" icono={Download} href={api.mailEmlUrl(d.id)} title="Descargar el correo original (.eml)">Original</BotonEnlace>}
      </div>
    </header>

    <div className="correo-acciones" role="group" aria-label="Qué hacer con este correo">
      {p.puedeResponder && <Boton variante="primario" pequeno icono={Icono.responder} onClick={() => setRespondiendo(true)} disabled={respondiendo}>Responder</Boton>}
      {p.puedeCotizar && <Boton variante="secundario" pequeno icono={Icono.cotizacion} onClick={p.alCotizar}>Crear cotización</Boton>}
      {p.puedeSeguimiento && <Boton variante="secundario" pequeno icono={Icono.seguimiento} onClick={p.alSeguimiento}>Crear seguimiento</Boton>}
      {p.puedeResponder && <Boton variante="texto" pequeno icono={Icono.ia} className="correo-accion-ia" onClick={resumir} cargando={resumiendo} disabled={!iaLista || resumiendo || !!resumen}
        aria-describedby={motivoIa}>Resumir con IA</Boton>}
    </div>

    {/* La ficha: tipo, estado y cliente en una sola línea. Tipo y estado se guardan al elegir (sin «Aplicar») */}
    <div className="correo-ficha">
      <label className="correo-ficha-campo"><span>Tipo</span>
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
    <p className="correo-motivo">{origenDelTipo(d)}</p>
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

    <section className="correo-texto-zona" aria-label="Texto del correo">
      {d.textoTruncado && <p className="notice" role="note">El correo es muy largo y aquí se muestra solo el principio. El mensaje completo está en el original (.eml).</p>}
      {texto ? <TextoCorreo texto={texto} /> : <p className="correo-sin-texto">Sin texto: el correo solo trae adjuntos o imágenes.</p>}
    </section>

    {p.puedeResponder && respondiendo && <section ref={compositor} aria-labelledby="correo-resp-nueva-t" className="correo-compositor-zona">
      <h3 id="correo-resp-nueva-t">Tu respuesta</h3>
      <Compositor modo="respuesta" cuentas={p.cuentasEnvio} cuentaPorDefecto={d.cuenta} borrador={borradorBase} ia={p.ia} alGenerar={generar}
        alCambiar={p.alCambiarBorrador} alEnviar={enviar} alCancelar={quitarBorrador} />
    </section>}

    {d.adjuntos.length > 0 && <section aria-labelledby="correo-adjuntos-t">
      <h3 id="correo-adjuntos-t"><Paperclip size={14} aria-hidden /> Adjuntos ({d.adjuntos.length})</h3>
      <ul className="correo-adjuntos">{d.adjuntos.map(a => <li key={a.indice}>
        <a href={api.mailAttachmentUrl(d.id, a.indice)} download><FileText size={14} aria-hidden />{a.nombre}</a><span>{a.tipo} · {kb(a.tamano)}</span></li>)}</ul>
      <p className="field-help">Los adjuntos se descargan sin abrirse. Ábrelos solo si confías en quien los envía.</p>
    </section>}

    {d.respuestas.length > 0 && <section aria-labelledby="correo-resp-t"><h3 id="correo-resp-t" tabIndex={-1}>Respuestas enviadas ({d.respuestas.length})</h3>
      {d.respuestas.map(r => <article className="correo-respuesta" key={r.id}>
        <p className="correo-respuesta-meta">De {nombreCuenta(r.cuenta)} a <span className="correo-direccion">{r.para}</span> · <time dateTime={r.enviadoEn}>{stamp(r.enviadoEn)}</time></p>
        <TextoCorreo texto={r.texto} /></article>)}</section>}

    {d.hilo.length > 0 && <section aria-labelledby="correo-hilo-t"><h3 id="correo-hilo-t">En la misma conversación</h3>
      <ul className="correo-hilo">{d.hilo.map(h => <li key={h.id}><Boton variante="texto" onClick={() => p.alAbrirOtro(h.id)}>{h.asunto || '(sin asunto)'}</Boton>
        <span>{h.remitenteCorreo} · <time dateTime={h.fecha}>{stamp(h.fecha)}</time></span></li>)}</ul></section>}
  </article>;
}

/** El nombre del cliente vinculado, que lleva a su ficha en Clientes */
function BotonEnlaceCliente({ nombre, alIr }: { nombre: string; alIr: () => void }) {
  return <Boton variante="texto" pequeno className="correo-cliente-nombre" onClick={alIr} title="Ver en Clientes">{nombre}</Boton>;
}

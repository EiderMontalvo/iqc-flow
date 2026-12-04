import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Download, FileDown, Mail, Paperclip, Send, Trash2, UserPlus } from 'lucide-react';
import { api, type LetterSending, type LetterSendingProposal, type LetterSummary } from '../../lib/api';
import { day, errorText, stamp } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { VistaPdf } from '../../components/pdf/VistaPdf';
import { Boton } from '../../components/ui/Boton';
import { Campo } from '../../components/ui/Campo';

type Modo = 'ver' | 'enviar' | 'eliminar';

/** direcciones escritas en «Para», separadas por comas, punto y coma o espacios */
function direcciones(texto: string) { return texto.split(/[,;\s]+/).map(d => d.trim()).filter(Boolean); }

/**
 * Una carta emitida: su PDF a la derecha y, a la izquierda, sus datos, sus envíos por correo y las acciones: enviarla al
 * cliente con el PDF adjunto, descargarla (el Word, para corregirla a mano) o eliminarla.
 */
export function VerCarta({ carta, puedeGestionar, alCambiar, alCerrar }: {
  carta: LetterSummary; puedeGestionar: boolean; alCambiar: () => void; alCerrar: () => void;
}) {
  const [pdf, setPdf] = useState<File | null>(null), [error, setError] = useState(''), [bajando, setBajando] = useState('');
  const [modo, setModo] = useState<Modo>('ver'), [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState('');
  const [propuesta, setPropuesta] = useState<LetterSendingProposal | null>(null), [envios, setEnvios] = useState<LetterSending[] | null>(null);
  const [cuenta, setCuenta] = useState(''), [para, setPara] = useState(''), [asunto, setAsunto] = useState(''), [texto, setTexto] = useState('');

  useEffect(() => {
    let vigente = true;
    api.letterFile(carta.id, 'pdf').then(b => { if (vigente) setPdf(new File([b], `${carta.numero}.pdf`, { type: 'application/pdf' })); })
      .catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [carta.id, carta.numero]);

  // Los envíos y la propuesta (cuentas, contactos, texto) vienen juntos; solo quien gestiona cartas los ve
  useEffect(() => {
    if (!puedeGestionar) return;
    let vigente = true;
    api.letterSendingProposal(carta.id).then(p => {
      if (!vigente) return;
      setPropuesta(p); setEnvios(p.envios);
      setCuenta(p.cuentaSugerida || ''); setAsunto(p.asunto); setTexto(p.texto);
      const principal = p.contactos.find(c => c.principal) || p.contactos[0];
      setPara(principal ? principal.correo : '');
    }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [carta.id, puedeGestionar]);

  async function descargar(formato: 'pdf' | 'word') {
    setBajando(formato); setError('');
    try {
      const b = formato === 'pdf' && pdf ? pdf : await api.letterFile(carta.id, formato);
      const url = URL.createObjectURL(b), a = document.createElement('a');
      a.href = url; a.download = `${carta.numero}.${formato === 'pdf' ? 'pdf' : 'docx'}`; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(errorText(e)); } finally { setBajando(''); }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!direcciones(para).length) return setError('Escribe al menos un correo de destino.');
    setOcupado(true); setError(''); setAviso('');
    try {
      const enviado = await api.sendLetter(carta.id, { cuenta, para, asunto, texto });
      setEnvios(prev => [enviado, ...(prev || [])]);
      setAviso(`Carta enviada a ${enviado.para}.`); setModo('ver'); alCambiar();
    } catch (err) { setError(errorText(err)); } finally { setOcupado(false); }
  }

  async function eliminar() {
    setOcupado(true); setError('');
    try { await api.deleteLetter(carta.id); alCambiar(); alCerrar(); }
    catch (err) { setError(errorText(err)); setOcupado(false); }
  }

  function agregar(correo: string) {
    const actuales = direcciones(para);
    if (!actuales.includes(correo)) setPara([...actuales, correo].join(', '));
  }

  const elegidos = direcciones(para);
  const sinCuentas = propuesta !== null && !propuesta.cuentas.length;

  return <Drawer onClose={alCerrar} title={<span className="mono">{carta.numero}</span>} subtitle={carta.asunto}
    vista={<VistaPdf fuente={pdf ? { tipo: 'archivo', archivo: pdf } : null} titulo="Carta emitida" vacio={error || 'Cargando la carta…'} />}>
    <div className="client-form">
      <dl className="ficha-datos">
        <div><dt>Cliente</dt><dd>{carta.cliente.nombre || '—'}</dd></div>
        <div><dt>Tipo</dt><dd>{carta.tipoNombre}</dd></div>
        <div><dt>Fecha de la carta</dt><dd>{day(carta.fecha)}</dd></div>
        <div><dt>Firma</dt><dd>{carta.firmante || '—'}</dd></div>
        <div><dt>Emitida</dt><dd>{stamp(carta.creadoEn)}{carta.creadoPor ? ` · ${carta.creadoPor}` : ''}</dd></div>
      </dl>

      {aviso && <p className="form-success" role="status"><CheckCircle2 size={14} aria-hidden /> {aviso}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {modo === 'ver' && <>
        <div className="form-actions carta-acciones">
          {puedeGestionar && <Boton variante="secundario" icono={FileDown} cargando={bajando === 'word'} onClick={() => descargar('word')}>Word</Boton>}
          <Boton variante={puedeGestionar ? 'secundario' : 'primario'} icono={Download} cargando={bajando === 'pdf'} disabled={!pdf} onClick={() => descargar('pdf')}>PDF</Boton>
          {puedeGestionar && <Boton variante="primario" icono={Mail} disabled={!propuesta} onClick={() => { setError(''); setAviso(''); setModo('enviar'); }}>Enviar por correo</Boton>}
        </div>
        {puedeGestionar && <p className="field-help">El Word sirve para corregir la carta a mano. Si la corriges, guarda el PDF que envíes al cliente.</p>}
      </>}

      {modo === 'enviar' && propuesta && <form className="task-action-form carta-envio" onSubmit={enviar}>
        <h3>Enviar al cliente</h3>
        {sinCuentas
          ? <p className="field-help">Ninguna cuenta de correo del servidor está configurada para enviar. Pide a quien administra que la configure en Correos.</p>
          : <>
            <Campo etiqueta="Desde">{a => <select {...a} value={cuenta} onChange={e => setCuenta(e.target.value)} required>
              {propuesta.cuentas.map(c => <option key={c.cuenta} value={c.cuenta}>{c.remitente}</option>)}</select>}</Campo>
            <Campo etiqueta="Para" obligatorio ayuda="Varios correos separados por comas.">{a =>
              <input {...a} type="text" inputMode="email" autoComplete="off" value={para} maxLength={1000} onChange={e => setPara(e.target.value)} required />}</Campo>
            {propuesta.contactos.some(c => !elegidos.includes(c.correo)) && <div className="carta-contactos" aria-label="Contactos del cliente">
              {propuesta.contactos.filter(c => !elegidos.includes(c.correo)).map(c =>
                <button type="button" key={c.correo} className="chip-contacto" onClick={() => agregar(c.correo)}>
                  <UserPlus size={14} aria-hidden /> <span>{c.nombre}{c.cargo ? ` · ${c.cargo}` : ''}</span> <small>{c.correo}</small>
                </button>)}
            </div>}
            {!propuesta.contactos.length && <p className="field-help">El cliente no tiene contactos con correo; escribe la dirección a mano.</p>}
            <Campo etiqueta="Asunto" obligatorio>{a => <input {...a} value={asunto} maxLength={300} onChange={e => setAsunto(e.target.value)} required />}</Campo>
            <Campo etiqueta="Mensaje" obligatorio>{a => <textarea {...a} rows={9} value={texto} maxLength={20000} onChange={e => setTexto(e.target.value)} required />}</Campo>
            <p className="carta-adjunto"><Paperclip size={14} aria-hidden /> <span className="mono">{carta.numero}.pdf</span> va adjunto.</p>
          </>}
        <div className="form-actions">
          <Boton type="button" variante="secundario" onClick={() => { setError(''); setModo('ver'); }}>Volver</Boton>
          {!sinCuentas && <Boton type="submit" variante="primario" icono={Send} cargando={ocupado}>{ocupado ? 'Enviando…' : 'Enviar'}</Boton>}
        </div>
      </form>}

      {puedeGestionar && envios !== null && modo !== 'enviar' && <section className="carta-envios" aria-labelledby="carta-envios-titulo">
        <h3 id="carta-envios-titulo">Envíos por correo</h3>
        {envios.length
          ? <ul>{envios.map(e => <li key={e.id}>
              <strong>{e.para}</strong>
              <span>{stamp(e.enviadoEn)}{e.enviadoPor ? ` · ${e.enviadoPor}` : ''} · desde {e.cuenta}</span>
            </li>)}</ul>
          : <p className="field-help">Aún no se ha enviado por correo.</p>}
      </section>}

      {puedeGestionar && modo === 'ver' && <div className="form-actions carta-eliminar">
        <Boton variante="peligro" icono={Trash2} onClick={() => { setError(''); setAviso(''); setModo('eliminar'); }}>Eliminar carta</Boton>
      </div>}
      {modo === 'eliminar' && <div className="task-action-form" role="alert">
        <h3>¿Eliminar {carta.numero}?</h3>
        <p>{envios?.length
          ? `Ya se envió por correo ${envios.length === 1 ? 'una vez' : `${envios.length} veces`}: el cliente la conserva aunque la elimines aquí. `
          : ''}Se borra de la lista de cartas y su número no se vuelve a usar. Queda en la bitácora quién la eliminó. No se puede deshacer.</p>
        <div className="form-actions"><Boton type="button" variante="secundario" onClick={() => setModo('ver')}>Volver</Boton>
          <Boton variante="peligro" cargando={ocupado} onClick={eliminar}>Sí, eliminar</Boton></div>
      </div>}
    </div>
  </Drawer>;
}

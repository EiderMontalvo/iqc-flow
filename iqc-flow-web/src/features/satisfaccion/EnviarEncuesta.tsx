import { useEffect, useState, type FormEvent } from 'react';
import { Send, UserPlus } from 'lucide-react';
import { api, type Survey, type SurveySendingProposal } from '../../lib/api';
import { errorText } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { Campo } from '../../components/ui/Campo';

const direcciones = (texto: string) => texto.split(/[,;\s]+/).filter(Boolean);

/** Correo con el enlace, ya redactado: se revisa y se envía. El servidor no lo acepta si se borró el enlace */
export function EnviarEncuesta({ encuesta, alEnviar, alVolver }: { encuesta: Survey; alEnviar: (e: Survey) => void; alVolver: () => void }) {
  const [p, setP] = useState<SurveySendingProposal | null>(null), [cuenta, setCuenta] = useState(''), [para, setPara] = useState(''), [asunto, setAsunto] = useState(''), [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    let vigente = true;
    api.surveySendingProposal(encuesta.id).then(x => {
      if (!vigente) return;
      setP(x); setCuenta(x.cuentaSugerida || ''); setAsunto(x.asunto); setTexto(x.texto);
      setPara(encuesta.enviadaA || (x.contactos.find(c => c.principal) || x.contactos[0])?.correo || '');
    }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [encuesta.id, encuesta.enviadaA]);
  async function enviar(e: FormEvent) {
    e.preventDefault(); setOcupado(true); setError('');
    try { alEnviar(await api.sendSurvey(encuesta.id, { cuenta, para, asunto, texto })); }
    catch (x) { setError(errorText(x)); setOcupado(false); }
  }
  const libres = p?.contactos.filter(c => !direcciones(para).includes(c.correo)) || [];
  return <form className="paso-cotizacion" onSubmit={enviar}>
    <h3>{encuesta.enviadaEn ? 'Enviar de nuevo' : 'Enviar por correo'}</h3>
    {!p && !error && <p className="field-help">Preparando el correo…</p>}
    {p && !p.cuentas.length && <p className="field-help">Ninguna cuenta de correo puede enviar. Copia el enlace y mándalo por otro medio.</p>}
    {p && p.cuentas.length > 0 && <>
      <Campo etiqueta="Desde">{a => <select {...a} value={cuenta} onChange={e => setCuenta(e.target.value)} required>{p.cuentas.map(c => <option key={c.cuenta} value={c.cuenta}>{c.remitente}</option>)}</select>}</Campo>
      <Campo etiqueta="Para" obligatorio ayuda={p.contactos.length ? 'Varios correos separados por comas. Responde solo la primera persona que abra el enlace y lo envíe.' : 'El cliente no tiene contactos con correo: escribe la dirección.'}>{a =>
        <input {...a} inputMode="email" autoComplete="off" value={para} maxLength={1000} onChange={e => setPara(e.target.value)} required />}</Campo>
      {libres.length > 0 && <div className="carta-contactos" aria-label="Contactos del cliente">{libres.map(c => <button type="button" key={c.correo} className="chip-contacto" onClick={() => setPara([...direcciones(para), c.correo].join(', '))}>
        <UserPlus size={14} aria-hidden /> <span>{c.nombre}</span> <small>{c.correo}</small></button>)}</div>}
      <Campo etiqueta="Asunto" obligatorio>{a => <input {...a} value={asunto} maxLength={300} onChange={e => setAsunto(e.target.value)} required />}</Campo>
      <Campo etiqueta="Mensaje" obligatorio>{a => <textarea {...a} rows={14} value={texto} maxLength={20000} onChange={e => setTexto(e.target.value)} required />}</Campo>
    </>}
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions"><Boton variante="secundario" onClick={alVolver} disabled={ocupado}>Volver</Boton>{p && p.cuentas.length > 0 && <Boton type="submit" icono={Send} cargando={ocupado}>Enviar</Boton>}</div>
  </form>;
}

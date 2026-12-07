import { ArrowLeft, Mail } from 'lucide-react';
import { api, type MailSent } from '../../lib/api';
import { initials, stamp } from '../../lib/format';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { nombreCuenta } from './etiquetas';
import { ListaAdjuntos } from './ListaAdjuntos';
import { TextoCorreo } from './TextoCorreo';

/** Un correo enviado: solo se lee; si respondía a uno recibido, se puede ir a él */
export function LecturaEnviado({ enviado: e, alVolver, alAbrirRecibido }: { enviado: MailSent; alVolver: () => void; alAbrirRecibido: (id: string) => void }) {
  return <article className="correo-lectura" aria-labelledby="correo-asunto">
    <div className={`correo-acciones ${e.correoRecibidoId ? '' : 'solo-volver'}`} role="toolbar" aria-label="Acciones">
      <BotonIcono etiqueta="Volver a la lista" icono={ArrowLeft} className="solo-una-columna" onClick={alVolver} />
      {e.correoRecibidoId && <Boton variante="secundario" pequeno icono={Mail} onClick={() => alAbrirRecibido(e.correoRecibidoId!)}>Ver el correo que respondía</Boton>}
    </div>
    <div className="correo-hoja">
      <header className="correo-cabecera">
        <h2 id="correo-asunto" tabIndex={-1}>{e.asunto || '(sin asunto)'}</h2>
        <div className="correo-remite"><span className="correo-avatar" aria-hidden>{initials(e.para)}</span>
          <div className="correo-remite-datos"><p>Para <strong>{e.para}</strong></p><p className="correo-meta">Desde {nombreCuenta(e.cuenta)}</p></div>
          <time className="correo-meta" dateTime={e.enviadoEn}>{stamp(e.enviadoEn)}</time></div>
      </header>
      <TextoCorreo texto={e.texto} />
      {e.adjuntos.length > 0 && <section aria-labelledby="enviado-adjuntos-t"><h3 id="enviado-adjuntos-t">{e.adjuntos.length === 1 ? '1 adjunto' : `${e.adjuntos.length} adjuntos`}</h3>
        <ListaAdjuntos adjuntos={e.adjuntos} url={i => api.mailSentAttachmentUrl(e.id, i)} /></section>}
    </div>
  </article>;
}

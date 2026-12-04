import { useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { Boton, BotonIcono } from '../../components/ui/Boton';

/**
 * Se muestra una sola vez al crear el buzón: el correo y su contraseña (IQC Core no la guarda). Hay que entregarla a la
 * persona por un medio seguro; podrá cambiarla desde su webmail.
 */
export function BuzonCreado({ correo, contrasena, alCerrar }: { correo: string; contrasena: string; alCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const dominio = correo.split('@')[1];
  async function copiar() {
    try { await navigator.clipboard.writeText(`Correo: ${correo}\nContraseña: ${contrasena}`); setCopiado(true); window.setTimeout(() => setCopiado(false), 1800); }
    catch { /* el texto queda visible para copiarlo a mano */ }
  }
  return <div className="dialog-backdrop">
    <section className="dialog buzon-creado" role="dialog" aria-modal="true" aria-labelledby="buzon-titulo">
      <div className="dialog-header"><div><h2 id="buzon-titulo">Correo creado</h2><p className="dialog-subtitle">El usuario ya puede entrar al panel con este correo.</p></div>
        <BotonIcono etiqueta="Cerrar" icono={X} tamano={18} type="button" onClick={alCerrar} /></div>
      <div className="client-form">
        <dl className="ficha-datos">
          <div className="span-2"><dt>Correo</dt><dd className="mono">{correo}</dd></div>
          <div className="span-2"><dt>Contraseña del correo</dt><dd className="mono buzon-clave">{contrasena}</dd></div>
        </dl>
        <p className="field-help">Esta contraseña no se vuelve a mostrar: cópiala y entrégala a la persona por un medio seguro. Puede leer su
          correo en {dominio}/webmail y cambiar la contraseña desde ahí. Para Outlook o el celular: servidor mail.{dominio} (IMAP 993 y
          SMTP 587, con SSL).</p>
        <p className="field-help">La contraseña del panel es la inicial que escribiste; se le pedirá cambiarla al entrar.</p>
        <div className="form-actions">
          <Boton variante="secundario" icono={copiado ? Check : Copy} onClick={copiar}>{copiado ? 'Copiado' : 'Copiar correo y contraseña'}</Boton>
          <Boton variante="primario" onClick={alCerrar}>Listo</Boton>
        </div>
      </div>
    </section>
  </div>;
}

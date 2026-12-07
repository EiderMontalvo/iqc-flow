import { useEffect, useRef, useState } from 'react';
import { ChevronUp, Minus, X } from 'lucide-react';
import type { MailAccount } from '../../lib/api';
import { BotonIcono } from '../../components/ui/Boton';
import type { Borrador } from './borradores';
import { Compositor, type DatosEnvio } from './Compositor';

/**
 * El correo nuevo en una ventana sobre la esquina: no tapa la bandeja, así se puede leer o copiar de otro correo mientras se escribe.
 * Minimizar la deja como una pestaña al pie; cerrar guarda el borrador, que vuelve al pulsar «Redactar».
 */
export function VentanaRedactar({ cuentas, cuentaPorDefecto, puedeCartas, borrador, alCambiar, alEnviar, alDescartar, alCerrar }: {
  cuentas: MailAccount[] | null; cuentaPorDefecto: string; puedeCartas: boolean; borrador: Borrador; alCambiar: (b: Borrador) => void; alEnviar: (d: DatosEnvio) => Promise<void>; alDescartar: () => void; alCerrar: () => void;
}) {
  const [minimizada, setMinimizada] = useState(false), [asunto, setAsunto] = useState(borrador.asunto), previo = useRef<HTMLElement | null>(null);
  useEffect(() => { previo.current = document.activeElement as HTMLElement | null; }, []);
  const cerrar = () => { alCerrar(); previo.current?.focus?.(); };
  return <section className={`ventana-redactar ${minimizada ? 'minimizada' : ''}`} role="dialog" aria-label="Correo nuevo" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } }}>
    <header><button type="button" onClick={() => setMinimizada(v => !v)} aria-expanded={!minimizada}>{asunto.trim() || 'Correo nuevo'}</button>
      <BotonIcono etiqueta={minimizada ? 'Abrir' : 'Minimizar'} icono={minimizada ? ChevronUp : Minus} tamano={16} onClick={() => setMinimizada(v => !v)} />
      <BotonIcono etiqueta="Cerrar y guardar el borrador" icono={X} tamano={16} onClick={cerrar} /></header>
    <div className="ventana-cuerpo" hidden={minimizada}>
      <Compositor modo="nuevo" cuentas={cuentas} cuentaPorDefecto={cuentaPorDefecto} puedeCartas={puedeCartas} borrador={borrador} alCambiar={b => { setAsunto(b.asunto); alCambiar(b); }} alEnviar={alEnviar} alDescartar={alDescartar} />
    </div>
  </section>;
}

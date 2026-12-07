import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { BotonIcono } from '../../components/ui/Boton';

export interface Aviso { tipo: 'ok' | 'error'; texto: string; deshacer?: () => void }

/** Lo que acaba de pasar, al pie y sin mover la pantalla. El de éxito se va solo (no mientras se señala o se enfoca); el de error se queda */
export function AvisoFlotante({ aviso, alCerrar }: { aviso: Aviso | null; alCerrar: () => void }) {
  const encima = useRef(false), cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;
  useEffect(() => {
    encima.current = false;
    if (aviso?.tipo !== 'ok') return;
    let t = 0;
    const intentar = () => { if (encima.current) t = window.setTimeout(intentar, 1500); else cerrar.current(); };
    t = window.setTimeout(intentar, aviso.deshacer ? 8000 : 5000);
    return () => window.clearTimeout(t);
  }, [aviso]);
  return <div className="buzon-avisos" aria-live="polite">{aviso && <div className={`buzon-aviso ${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : undefined}
    onMouseEnter={() => { encima.current = true; }} onMouseLeave={() => { encima.current = false; }} onFocus={() => { encima.current = true; }} onBlur={() => { encima.current = false; }}>
    <span>{aviso.texto}</span>
    {aviso.deshacer && <button type="button" className="buzon-deshacer" onClick={aviso.deshacer}>Deshacer</button>}
    <BotonIcono etiqueta="Cerrar el aviso" icono={X} tamano={15} onClick={alCerrar} /></div>}</div>;
}

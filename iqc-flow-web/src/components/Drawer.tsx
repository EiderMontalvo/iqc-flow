import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { BotonIcono } from '../components/ui/Boton';
import { FondoTematico } from '../app/tematica/FondoTematico';
import { useTematica } from '../app/tematica/contexto';

/** Panel lateral con foco protegido: Escape o el fondo lo cierran y el foco vuelve a donde estaba */
export function Drawer({ title, subtitle, onClose, wide, vista, pestanas, pie, children }: {
  title: ReactNode; subtitle?: ReactNode; onClose: () => void; wide?: boolean;
  /** Panel a la derecha (p. ej. el PDF): el cajón pasa a espacio de trabajo dividido, cada lado con su desplazamiento */
  vista?: ReactNode;
  /** Pestañas bajo el título: quedan fijas con la cabecera mientras el contenido se desplaza */
  pestanas?: ReactNode;
  /** Acciones fijas al pie del cajón, siempre a la vista */
  pie?: ReactNode;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null), tematica = useTematica();
  // En temporada, los íconos de la fecha también van detrás del formulario (fijos mientras se desplaza)
  const fondo = tematica ? <div className="fondo-cajon" aria-hidden><FondoTematico clave={tematica} enCajon /></div> : null;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    window.addEventListener('keydown', key);
    document.body.classList.add('drawer-open');
    return () => { window.removeEventListener('keydown', key); document.body.classList.remove('drawer-open'); previous?.focus?.(); };
  }, []);
  return <div className="dialog-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={panel} tabIndex={-1} className={`dialog ${vista ? 'dialog-espacio' : wide ? 'dialog-wide' : ''}${pie !== undefined || pestanas ? ' dialog-armado' : ''}`}
      role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <header className={`dialog-header${pestanas ? ' con-pestanas' : ''}`}>
        <div className="dialog-titulo">
          <div><h2 id="drawer-title">{title}</h2>{subtitle && <p className="dialog-subtitle">{subtitle}</p>}</div>
          <BotonIcono etiqueta="Cerrar" icono={X} tamano={18} type="button" onClick={onClose} />
        </div>
        {pestanas}
      </header>
      {vista ? <div className="espacio-trabajo"><div className="espacio-formulario">{fondo}{children}</div><aside className="espacio-vista" aria-label="Vista previa">{vista}</aside></div>
        : pie !== undefined || pestanas ? <><div className="dialog-cuerpo">{fondo}{children}</div>{pie && <footer className="dialog-pie">{pie}</footer>}</>
        : <>{fondo}{children}</>}
    </section>
  </div>;
}

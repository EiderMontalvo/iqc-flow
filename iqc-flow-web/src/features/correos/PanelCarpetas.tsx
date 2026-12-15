import { useEffect, useState } from 'react';
import { ChevronRight, Keyboard, PenLine, RefreshCw } from 'lucide-react';
import type { MailCounters, MailSyncAccount } from '../../lib/api';
import { relativa } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { CARPETAS, carpetasDe, type Carpeta } from './carpetas';
import { nombreCuenta } from './etiquetas';

/**
 * Columna de navegación de la bandeja, como en Outlook: cada buzón es un grupo plegable con sus carpetas debajo, y «Todos los buzones»
 * junta los de todas las cuentas. Así «Comercial → Enviados» es un solo clic. Al pie, el asistente y la última revisión.
 */
export function PanelCarpetas({ carpeta, cuenta, cuentas, contadores, ultima, sincronizando, puedeResponder, iaDisponible, motivoIa, alElegir, alRedactar, alPreguntar, alRevisar, alVerAtajos }: {
  carpeta: Carpeta; cuenta: string; cuentas: MailSyncAccount[]; contadores: MailCounters | null; ultima: string | undefined; sincronizando: boolean;
  puedeResponder: boolean; iaDisponible: boolean; motivoIa: string | null; alElegir: (cuenta: string, carpeta: Carpeta) => void;
  alRedactar: () => void; alPreguntar: () => void; alRevisar: () => void; alVerAtajos: () => void;
}) {
  // Abierto de entrada solo el buzón que se está viendo; elegir una carpeta de otro lo abre también
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set([cuenta]));
  useEffect(() => { setAbiertos(a => a.has(cuenta) ? a : new Set(a).add(cuenta)); }, [cuenta]);
  const alternar = (c: string) => setAbiertos(a => { const n = new Set(a); if (n.has(c)) n.delete(c); else n.add(c); return n; });

  const pendientes = (c: string) => c ? contadores?.nuevosPorCuenta[c] : contadores?.nuevos;
  const lista = (c: string) => carpetasDe(c).map(k => {
    const { nombre, icono: Icon } = CARPETAS[k], n = k === 'PENDIENTES' ? pendientes(c) : k === 'NO_DESEADO' ? contadores?.publicidad : undefined;
    const actual = k === carpeta && c === cuenta;
    return <button key={k} type="button" className="buzon-carpeta" aria-current={actual || undefined} onClick={() => alElegir(c, k)}>
      <Icon size={17} aria-hidden /><span>{nombre}</span>{!!n && <span className={`buzon-cuenta ${k === 'PENDIENTES' ? 'fuerte' : ''}`}>{n}<span className="sr-only"> sin tratar</span></span>}</button>;
  });

  return <>
    {puedeResponder && <Boton variante="primario" ancho icono={PenLine} onClick={alRedactar}>Redactar</Boton>}
    {cuentas.length <= 1
      ? <nav className="buzon-nav" aria-label="Carpetas">{lista('')}</nav>
      : <nav className="buzon-nav buzon-arbol" aria-label="Buzones y carpetas">
        {['', ...cuentas.map(c => c.cuenta)].map(c => {
          const abierto = abiertos.has(c), n = pendientes(c), falla = cuentas.find(x => x.cuenta === c)?.error, id = `buzon-grupo-${c || 'todos'}`;
          return <div key={c} className="buzon-grupo-cuenta">
            <button type="button" className="buzon-carpeta buzon-cabeza-cuenta" aria-expanded={abierto} aria-controls={id} onClick={() => alternar(c)} title={falla ?? undefined}>
              <ChevronRight size={15} aria-hidden className="buzon-flecha" /><span>{c ? nombreCuenta(c) : 'Todos los buzones'}</span>
              {falla ? <span className="buzon-falla">Sin conexión</span> : !abierto && !!n && <span className="buzon-cuenta">{n}<span className="sr-only"> sin tratar</span></span>}
            </button>
            {abierto && <div id={id} className="buzon-sub">{lista(c)}</div>}
          </div>;
        })}
      </nav>}
    <div className="buzon-pie">
      {puedeResponder && <button type="button" className="buzon-carpeta" onClick={alPreguntar} disabled={!iaDisponible} title={motivoIa ?? undefined}><Icono.ia size={17} aria-hidden /><span>Preguntar con IA</span></button>}
      <button type="button" className="buzon-carpeta buzon-atajos" onClick={alVerAtajos}><Keyboard size={17} aria-hidden /><span>Atajos de teclado</span></button>
      <p className="buzon-revision"><span>{sincronizando ? 'Revisando los buzones…' : ultima ? <>Revisado <time dateTime={ultima} title={new Date(ultima).toLocaleString('es-PE')}>{relativa(ultima)}</time></> : 'Sin revisar aún'}</span>
        {puedeResponder && <BotonIcono etiqueta="Revisar los buzones ahora" icono={RefreshCw} tamano={15} className={sincronizando ? 'girando' : ''} disabled={sincronizando} onClick={alRevisar} />}</p>
    </div>
  </>;
}

import { Keyboard, PenLine, RefreshCw } from 'lucide-react';
import type { MailCounters, MailSyncAccount } from '../../lib/api';
import { relativa } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { CARPETAS, ORDEN_CARPETAS, type Carpeta } from './carpetas';
import { nombreCuenta } from './etiquetas';

/** Columna de navegación de la bandeja: redactar, carpetas, buzones y, al pie, el asistente y la última revisión */
export function PanelCarpetas({ carpeta, cuenta, cuentas, contadores, ultima, sincronizando, puedeResponder, iaDisponible, motivoIa, alElegirCarpeta, alElegirCuenta, alRedactar, alPreguntar, alRevisar, alVerAtajos }: {
  carpeta: Carpeta; cuenta: string; cuentas: MailSyncAccount[]; contadores: MailCounters | null; ultima: string | undefined; sincronizando: boolean;
  puedeResponder: boolean; iaDisponible: boolean; motivoIa: string | null; alElegirCarpeta: (c: Carpeta) => void; alElegirCuenta: (c: string) => void;
  alRedactar: () => void; alPreguntar: () => void; alRevisar: () => void; alVerAtajos: () => void;
}) {
  const cuantos: Partial<Record<Carpeta, number>> = { PENDIENTES: contadores?.nuevos, NO_DESEADO: contadores?.publicidad };
  return <>
    {puedeResponder && <Boton variante="primario" ancho icono={PenLine} onClick={alRedactar}>Redactar</Boton>}
    <nav className="buzon-nav" aria-label="Carpetas">
      {ORDEN_CARPETAS.map(c => {
        const { nombre, icono: Icon } = CARPETAS[c], n = cuantos[c];
        return <button key={c} type="button" className="buzon-carpeta" aria-current={c === carpeta || undefined} onClick={() => alElegirCarpeta(c)}>
          <Icon size={17} aria-hidden /><span>{nombre}</span>{!!n && <span className={`buzon-cuenta ${c === 'PENDIENTES' ? 'fuerte' : ''}`}>{n}<span className="sr-only"> sin tratar</span></span>}</button>;
      })}
    </nav>
    {cuentas.length > 1 && <nav className="buzon-nav" aria-labelledby="buzon-cuentas-t">
      <h2 id="buzon-cuentas-t">Buzones</h2>
      {['', ...cuentas.map(c => c.cuenta)].map(c => {
        const n = c ? contadores?.nuevosPorCuenta[c] : 0, falla = cuentas.find(x => x.cuenta === c)?.error;
        return <button key={c} type="button" className="buzon-carpeta" aria-current={c === cuenta || undefined} onClick={() => alElegirCuenta(c)} title={falla ?? undefined}>
          <span>{c ? nombreCuenta(c) : 'Todos los buzones'}</span>{falla ? <span className="buzon-falla">Sin conexión</span> : !!n && <span className="buzon-cuenta">{n}<span className="sr-only"> sin tratar</span></span>}</button>;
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

import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Archive, Check, Paperclip, Undo2, type LucideIcon } from 'lucide-react';
import type { MailState, MailSummary } from '../../lib/api';
import { initials, stamp } from '../../lib/format';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { EtiquetaEstado, EtiquetaTipo, nombreCuenta, quienEscribe } from './etiquetas';
import { fechaDeLista, porFecha } from './fechas';

/** Lo mínimo que una fila necesita para dibujarse: sirve igual para un correo recibido y para uno enviado */
export interface FilaLista { id: string; quien: string; fecha: string; asunto: string; extracto: string; destacada?: boolean; marcas?: ReactNode; acciones?: Array<{ etiqueta: string; icono: LucideIcon; alPulsar: () => void }> }

/**
 * Lista continua con el patrón de lista de opciones: una sola parada de tabulación, flechas para recorrerla y Enter (o clic) para abrir.
 * Al llegar al final carga más. Las acciones que salen al pasar el mouse tienen su atajo de teclado, por eso no son paradas del tabulador.
 */
export function ListaCorreos({ etiqueta, filas, error, seleccionId, cargandoMas, hayMas, vacio, alAbrir, alMover, alReintentar, alLlegarAlFinal }: {
  etiqueta: string; filas: FilaLista[] | null; error: string; seleccionId: string | null; cargandoMas: boolean; hayMas: boolean; vacio: ReactNode;
  alAbrir: (id: string) => void; alMover: (pasos: number) => void; alReintentar: () => void; alLlegarAlFinal: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null), final = useRef<HTMLDivElement>(null), llegar = useRef(alLlegarAlFinal);
  llegar.current = alLlegarAlFinal;
  useEffect(() => {
    if (!final.current || !hayMas) return;
    const vigia = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) llegar.current(); }, { root: caja.current, rootMargin: '400px' });
    vigia.observe(final.current);
    return () => vigia.disconnect();
  }, [hayMas, filas?.length]);
  useEffect(() => { if (seleccionId) caja.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [seleccionId]);

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    const pasos = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6, Home: -Infinity, End: Infinity }[e.key];
    if (pasos === undefined) return;
    e.preventDefault(); alMover(pasos);
  }
  if (error && !filas) return <div className="buzon-vacio" role="alert"><p>{error}</p><Boton variante="secundario" pequeno onClick={alReintentar}>Reintentar</Boton></div>;
  if (!filas) return <div className="buzon-esqueleto" aria-busy="true" aria-label="Cargando correos">{Array.from({ length: 8 }, (_, i) => <div key={i}><span /><span /><span /></div>)}</div>;
  if (!filas.length) return <div className="buzon-vacio">{vacio}</div>;
  const parada = filas.some(f => f.id === seleccionId) ? seleccionId : filas[0].id;
  return <div ref={caja} className="buzon-filas">
    <div role="listbox" aria-label={etiqueta} onKeyDown={teclas}>
      {porFecha(filas, f => f.fecha).map(g => <div key={g.titulo} role="group" aria-label={g.titulo}>
        <div className="buzon-grupo" aria-hidden>{g.titulo}</div>
        {g.filas.map(f => <div key={f.id} role="presentation" className={`correo-fila ${f.destacada ? 'nuevo' : ''}`} data-elegida={f.id === seleccionId || undefined}>
          <button type="button" role="option" data-correo={f.id} aria-selected={f.id === seleccionId} tabIndex={f.id === parada ? 0 : -1} onClick={() => alAbrir(f.id)}>
            <span className="correo-avatar" aria-hidden>{initials(f.quien)}</span>
            <span className="correo-fila-cabeza"><span className="correo-remitente">{f.quien}</span><time dateTime={f.fecha} title={stamp(f.fecha)}>{fechaDeLista(f.fecha)}</time></span>
            <span className="correo-asunto">{f.destacada && <span className="sr-only">Sin tratar: </span>}{f.asunto || '(sin asunto)'}</span>
            {f.extracto && <span className="correo-extracto">{f.extracto}</span>}
            {f.marcas && <span className="correo-fila-pie">{f.marcas}</span>}
          </button>
          {!!f.acciones?.length && <span className="correo-fila-acciones">{f.acciones.map(a => <BotonIcono key={a.etiqueta} etiqueta={a.etiqueta} icono={a.icono} tamano={16} tabIndex={-1} onClick={a.alPulsar} />)}</span>}
        </div>)}
      </div>)}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {hayMas && <div ref={final} className="buzon-mas" aria-live="polite">{cargandoMas && 'Cargando más…'}</div>}
  </div>;
}

/** Un correo recibido como fila: negrita y punto si nadie lo ha tratado; las etiquetas, solo cuando aportan */
export function filaRecibido(m: MailSummary, { mostrarCuenta, borrador, alCambiarEstado }: { mostrarCuenta: boolean; borrador: boolean; alCambiarEstado?: (m: MailSummary, e: MailState) => void }): FilaLista {
  const abierto = m.estado === 'NUEVO' || m.estado === 'EN_CURSO', hayMarcas = m.tipo !== 'OTRO' || m.estado !== 'NUEVO' || m.adjuntos > 0 || borrador || mostrarCuenta;
  return {
    id: m.id, quien: quienEscribe(m), fecha: m.fecha, asunto: m.asunto, extracto: m.extracto, destacada: m.estado === 'NUEVO',
    marcas: hayMarcas && <>{borrador && <span className="correo-borrador">Borrador</span>}{m.tipo !== 'OTRO' && <EtiquetaTipo tipo={m.tipo} />}{m.estado !== 'NUEVO' && <EtiquetaEstado estado={m.estado} />}
      {mostrarCuenta && <span>{nombreCuenta(m.cuenta)}</span>}
      <MarcaAdjuntos n={m.adjuntos} /></>,
    acciones: !alCambiarEstado ? [] : abierto
      ? [{ etiqueta: 'Marcar como atendido (E)', icono: Check, alPulsar: () => alCambiarEstado(m, 'ATENDIDO') }, { etiqueta: 'Descartar (Supr)', icono: Archive, alPulsar: () => alCambiarEstado(m, 'DESCARTADO') }]
      : [{ etiqueta: 'Volver a pendientes', icono: Undo2, alPulsar: () => alCambiarEstado(m, 'NUEVO') }],
  };
}

/** El clip con cuántos adjuntos lleva; nada si no lleva */
export function MarcaAdjuntos({ n }: { n: number }) {
  return n > 0 ? <span className="correo-adjunto"><Paperclip size={13} aria-hidden />{n}<span className="sr-only"> {n === 1 ? 'adjunto' : 'adjuntos'}</span></span> : null;
}

import { useState, type DragEvent } from 'react';
import { Paperclip, X } from 'lucide-react';
import { kb } from '../../lib/format';
import { BotonIcono } from '../../components/ui/Boton';
import { ACEPTA_EVIDENCIA, problemaDe } from './evidencias';

/** Elegir o soltar archivos de evidencia, con su revisión de formato y tamaño. Lo usan la sección de evidencias y los pasos de la cotización */
export function CampoArchivo({ etiqueta, archivos, alCambiar, varios, bloqueado }: {
  etiqueta: string; archivos: File[]; alCambiar: (archivos: File[]) => void; varios?: boolean; bloqueado?: boolean;
}) {
  const [encima, setEncima] = useState(false), [error, setError] = useState('');
  function sumar(nuevos: File[]) {
    if (!nuevos.length || bloqueado) return;
    const buenos = nuevos.filter(a => !problemaDe(a));
    setError(nuevos.map(problemaDe).filter(Boolean).join(' '));
    if (!buenos.length) return;
    alCambiar(varios ? [...archivos, ...buenos.filter(n => !archivos.some(a => a.name === n.name && a.size === n.size && a.lastModified === n.lastModified))] : [buenos[0]]);
  }
  const soltar = (e: DragEvent) => { e.preventDefault(); setEncima(false); sumar([...e.dataTransfer.files]); };
  return <div className="campo-archivo">
    <span className="campo-archivo-etiqueta">{etiqueta}</span>
    {(varios || !archivos.length) && <label className={`campo-archivo-soltar ${encima ? 'encima' : ''}`}
      onDragOver={e => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)} onDrop={soltar}>
      <Paperclip size={16} aria-hidden /><span><strong>Elegir archivo</strong> o arrastrarlo aquí</span>
      <input type="file" className="sr-only" aria-label={etiqueta} accept={ACEPTA_EVIDENCIA} multiple={varios} disabled={bloqueado} onChange={e => { sumar([...(e.target.files || [])]); e.target.value = ''; }} />
    </label>}
    {archivos.length > 0 && <ul>{archivos.map(a => <li key={`${a.name}-${a.size}-${a.lastModified}`}><span>{a.name}</span><small>{kb(a.size)}</small>
      <BotonIcono etiqueta={`Quitar ${a.name}`} icono={X} tamano={16} type="button" disabled={bloqueado} onClick={() => alCambiar(archivos.filter(x => x !== a))} /></li>)}</ul>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}

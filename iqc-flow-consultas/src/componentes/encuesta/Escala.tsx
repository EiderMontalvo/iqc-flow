import { useId, type ReactNode } from 'react';

/**
 * Una pregunta con respuesta en escala. Son radios nativos: el teclado y el lector de pantalla funcionan sin código extra.
 * Los extremos van escritos siempre, para que el número no sea la única pista.
 */
export function Escala({ titulo, ayuda, valores, nombres, extremos, valor, alElegir, noAplica, error, numero }: {
  titulo: string; ayuda?: string; valores: number[];
  /** Nombre de cada valor para el lector de pantalla («Muy satisfecho») */
  nombres?: Record<number, string>;
  extremos: [string, string]; valor: number | null | undefined; alElegir: (v: number | null) => void;
  /** Ofrece «No aplica», que se guarda como sin calificar */
  noAplica?: boolean; error?: string; numero: ReactNode;
}) {
  const id = useId();
  return <fieldset className={`escala ${valores.length > 6 ? 'larga' : ''}`} aria-describedby={error ? `${id}-error` : undefined} data-error={error ? '' : undefined}>
    <legend><span className="escala-numero" aria-hidden>{numero}</span><span>{titulo}{ayuda && <small>{ayuda}</small>}</span></legend>
    <div className="escala-opciones">{valores.map(v => <label key={v}>
      <input type="radio" name={id} checked={valor === v} onChange={() => alElegir(v)} aria-label={nombres ? `${v}, ${nombres[v]}` : String(v)} /><span aria-hidden>{v}</span></label>)}</div>
    <div className="escala-pie"><span>{extremos[0]}</span><span>{extremos[1]}</span></div>
    {noAplica && <label className="escala-no-aplica"><input type="radio" name={id} checked={valor === null} onChange={() => alElegir(null)} /> No aplica</label>}
    {error && <p className="escala-error" id={`${id}-error`}>{error}</p>}
  </fieldset>;
}

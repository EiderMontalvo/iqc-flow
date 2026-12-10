import { useRef, type KeyboardEvent } from 'react';

export interface Pestana<K extends string> {
  clave: K;
  etiqueta: string;
  /** Cifra junto al nombre (p. ej. cuántas evidencias hay) */
  cuenta?: number;
  /** Punto ámbar con su texto para lectores de pantalla: algo pendiente dentro de la pestaña */
  aviso?: string;
}

/**
 * Pestañas de un cajón (patrón de pestañas WAI-ARIA): flechas, Inicio y Fin recorren las pestañas y las activan.
 * Cada panel lleva `id={idPanel(prefijo, clave)}`, `role="tabpanel"` y `aria-labelledby={idPestana(prefijo, clave)}`.
 */
export function PestanasCajon<K extends string>({ prefijo, etiqueta, pestanas, activa, alElegir }: {
  prefijo: string; etiqueta: string; pestanas: Pestana<K>[]; activa: K; alElegir: (clave: K) => void;
}) {
  const lista = useRef<HTMLDivElement>(null);
  function teclas(evento: KeyboardEvent) {
    const i = pestanas.findIndex(p => p.clave === activa), n = pestanas.length;
    const destino = evento.key === 'ArrowRight' ? (i + 1) % n : evento.key === 'ArrowLeft' ? (i - 1 + n) % n
      : evento.key === 'Home' ? 0 : evento.key === 'End' ? n - 1 : -1;
    if (destino < 0) return;
    evento.preventDefault();
    alElegir(pestanas[destino].clave);
    lista.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[destino]?.focus();
  }
  return <div ref={lista} className="cajon-pestanas" role="tablist" aria-label={etiqueta} onKeyDown={teclas}>
    {pestanas.map(p => <button key={p.clave} type="button" role="tab" id={idPestana(prefijo, p.clave)} aria-controls={idPanel(prefijo, p.clave)}
      aria-selected={p.clave === activa} tabIndex={p.clave === activa ? 0 : -1} onClick={() => alElegir(p.clave)}>
      {p.etiqueta}
      {p.cuenta !== undefined && <span className="pestana-cuenta">{p.cuenta}</span>}
      {p.aviso && <><span className="pestana-aviso" aria-hidden /><span className="sr-only">{p.aviso}</span></>}
    </button>)}
  </div>;
}

export const idPestana = (prefijo: string, clave: string) => `${prefijo}-pestana-${clave}`;
export const idPanel = (prefijo: string, clave: string) => `${prefijo}-panel-${clave}`;

import { useEffect, useRef } from 'react';

export const ATAJOS: Array<{ teclas: string[]; hace: string }> = [
  { teclas: ['↓', 'J'], hace: 'Correo siguiente' }, { teclas: ['↑', 'K'], hace: 'Correo anterior' }, { teclas: ['R'], hace: 'Responder' },
  { teclas: ['E'], hace: 'Marcar como atendido' }, { teclas: ['Supr'], hace: 'Descartar' }, { teclas: ['Z'], hace: 'Deshacer lo último' },
  { teclas: ['C'], hace: 'Redactar un correo' }, { teclas: ['/'], hace: 'Buscar' }, { teclas: ['Esc'], hace: 'Cerrar el correo' },
  { teclas: ['Ctrl', 'Entrar'], hace: 'Enviar lo que escribes' }, { teclas: ['?'], hace: 'Ver estos atajos' },
];

const escribiendo = (e: EventTarget | null) => e instanceof HTMLElement && !!e.closest('input, textarea, select, [contenteditable="true"]');

/** Atajos de una sola tecla. No actúan mientras se escribe, con un cajón abierto ni con Ctrl, Alt o Cmd (esos son del navegador) */
export function useAtajos(acciones: Record<string, () => void>) {
  const actuales = useRef(acciones);
  actuales.current = acciones;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e.target) || document.body.classList.contains('drawer-open')) return;
      const accion = actuales.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!accion || (e.repeat && !/^(Arrow|j$|k$)/i.test(e.key))) return;
      e.preventDefault(); accion();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
}

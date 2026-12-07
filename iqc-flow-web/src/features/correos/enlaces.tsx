import type { ReactNode } from 'react';

const ENLACE = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+\.[^\s<>"]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi;

/** El texto con sus direcciones web y de correo como enlaces. La puntuación final («…/pagina).») no es parte de la dirección */
export function conEnlaces(texto: string): ReactNode[] {
  return texto.split(ENLACE).map((parte, i) => {
    if (i % 2 === 0) return parte;
    const url = parte.replace(/[.,;:!?)\]}'»*]+$/, ''), resto = parte.slice(url.length);
    const destino = /^https?:/i.test(url) ? url : /^www\./i.test(url) ? `https://${url}` : `mailto:${url}`;
    return <span key={i}><a href={destino} target="_blank" rel="noopener noreferrer nofollow">{url}</a>{resto}</span>;
  });
}

import { Fragment, useMemo } from 'react';
import { conEnlaces } from './enlaces';

type Bloque = { clase: 'texto'; texto: string } | { clase: 'reenvio'; filas: Array<[string, string]> } | { clase: 'cita'; texto: string };
const CABECERA_REENVIO = /^\s*(De|From|Enviado(?: el)?|Sent|Fecha|Date|Para|To|CC|Cc|CCO|Asunto|Subject|Importancia|Importance)\s*:\s*(.*)$/;
const SEPARADOR_REENVIO = /^\s*-{3,}\s*(Original Message|Mensaje original|Forwarded message|Mensaje reenviado)?\s*-{0,}\s*$/i;

/**
 * Parte el texto plano en bloques para leerlo mejor: las cabeceras de un reenvío («De: / Enviado el: / Para: / Asunto:») se ven como una
 * ficha aparte y lo citado con «>» como cita; el resto es el mensaje. Solo cambia cómo se ve: el texto es el mismo
 */
function bloques(texto: string): Bloque[] {
  const lineas = texto.split(/\r?\n/), salida: Bloque[] = [];
  let i = 0, suelto: string[] = [];
  const cerrar = () => { const t = suelto.join('\n').replace(/^\n+|\n+$/g, ''); if (t) salida.push({ clase: 'texto', texto: t }); suelto = []; };
  while (i < lineas.length) {
    let j = i; const filas: Array<[string, string]> = [];
    if (SEPARADOR_REENVIO.test(lineas[j])) j++;
    for (let m; j < lineas.length && (m = CABECERA_REENVIO.exec(lineas[j])); j++) filas.push([m[1], m[2]]);
    if (filas.length >= 2) { cerrar(); salida.push({ clase: 'reenvio', filas }); i = j; continue; }
    if (/^\s*>/.test(lineas[i])) {
      cerrar(); const citadas: string[] = [];
      for (; i < lineas.length && /^\s*>/.test(lineas[i]); i++) citadas.push(lineas[i].replace(/^\s*>\s?/, ''));
      salida.push({ clase: 'cita', texto: citadas.join('\n') }); continue;
    }
    suelto.push(lineas[i]); i++;
  }
  cerrar();
  return salida;
}

/** `sinEnlaces`: para un correo sospechoso, donde un clic de más es justo lo que se busca */
export function TextoCorreo({ texto, sinEnlaces }: { texto: string; sinEnlaces?: boolean }) {
  const ver = sinEnlaces ? (t: string) => t : conEnlaces;
  const partes = useMemo(() => bloques(texto), [texto]);
  return <div className="correo-texto">{partes.map((b, i) => <Fragment key={i}>{b.clase === 'reenvio'
    ? <dl className="correo-reenvio">{b.filas.map(([k, v], j) => <div key={j}><dt>{k}</dt><dd>{ver(v)}</dd></div>)}</dl>
    : b.clase === 'cita' ? <details className="correo-cita"><summary>Mostrar el texto citado</summary><blockquote>{ver(b.texto)}</blockquote></details>
    : <p>{ver(b.texto)}</p>}</Fragment>)}</div>;
}

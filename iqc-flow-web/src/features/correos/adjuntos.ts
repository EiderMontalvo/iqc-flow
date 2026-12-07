import { kb } from '../../lib/format';

/** Los mismos topes que revisa el servidor: aquí se avisa al elegir el archivo, no después de escribir todo el correo */
const MAXIMOS = 10, TOTAL = 15 * 1024 * 1024;
const PROGRAMAS = /\.(exe|bat|cmd|com|scr|pif|msi|jar|jse?|vb[se]|ws[fh]|ps1|hta|cpl|dll|lnk|reg|apk|iso)$/i;

export const pesoTotal = (archivos: File[]) => archivos.reduce((n, a) => n + a.size, 0);

/** Suma archivos a los que ya hay; los que no entran se dejan fuera y se explica por qué */
export function sumarAdjuntos(previos: File[], nuevos: File[]): { archivos: File[]; error: string } {
  const archivos = [...previos], errores: string[] = [];
  for (const n of nuevos) {
    if (archivos.some(a => a.name === n.name && a.size === n.size && a.lastModified === n.lastModified)) continue;
    if (!n.size) errores.push(`«${n.name}» está vacío o es una carpeta.`);
    else if (PROGRAMAS.test(n.name)) errores.push(`«${n.name}» es un programa: los servidores de correo lo rechazan.`);
    else if (archivos.length >= MAXIMOS) { errores.push(`Un correo lleva como máximo ${MAXIMOS} adjuntos.`); break; }
    else if (pesoTotal(archivos) + n.size > TOTAL) errores.push(`«${n.name}» (${kb(n.size)}) no entra: los adjuntos pueden sumar hasta ${TOTAL / 1024 / 1024} MB.`);
    else archivos.push(n);
  }
  return { archivos, error: errores.join(' ') };
}

/**
 * Propuesta de buzón a partir del nombre: primer nombre y primer apellido, sin tildes ni ñ, en minúsculas.
 * «Ana María Ríos Pérez» → «ana.rios»; «Luis Paz» → «luis.paz»; «Diego de la Cruz» → «diego.cruz».
 */
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'van', 'von']);

const simple = (p: string) => p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function proponerBuzon(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).map(simple).filter(p => p && !PARTICULAS.has(p));
  if (!partes.length) return '';
  if (partes.length === 1) return partes[0];
  // con 4 o más palabras se asume «dos nombres + dos apellidos»: el apellido es la tercera
  const apellido = partes.length >= 4 ? partes[2] : partes[1];
  return `${partes[0]}.${apellido}`.slice(0, 40);
}

/** Lo que se escribe a mano: sin tildes, en minúsculas y solo letras, números y . _ - */
export const limpiarBuzon = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);

export const BUZON_VALIDO = /^[a-z0-9](?:[a-z0-9._-]{0,38}[a-z0-9])?$/;

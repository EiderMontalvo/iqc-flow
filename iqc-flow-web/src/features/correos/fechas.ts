const hora = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false });
const diaMes = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short' });
const diaMesAnio = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit' });
const mesAnio = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' });
const inicioDelDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const diasAtras = (fecha: Date, ahora: Date) => Math.round((inicioDelDia(ahora) - inicioDelDia(fecha)) / 86_400_000);

/** La hora si es de hoy, el día si es de este año y, si no, la fecha completa: como en cualquier programa de correo */
export function fechaDeLista(valor: string, ahora = new Date()) {
  const f = new Date(valor);
  return diasAtras(f, ahora) <= 0 ? hora.format(f) : f.getFullYear() === ahora.getFullYear() ? diaMes.format(f).replace('.', '') : diaMesAnio.format(f);
}

export function grupoDeFecha(valor: string, ahora = new Date()) {
  const f = new Date(valor), dias = diasAtras(f, ahora);
  if (dias <= 0) return 'Hoy';
  if (dias === 1) return 'Ayer';
  if (dias < 7) return 'Últimos 7 días';
  const mes = mesAnio.format(f);
  return mes.charAt(0).toUpperCase() + mes.slice(1);
}

/** Agrupa una lista ya ordenada por fecha, conservando el orden */
export function porFecha<T>(lista: T[], fecha: (x: T) => string) {
  const grupos: Array<{ titulo: string; filas: T[] }> = [], ahora = new Date();
  for (const x of lista) {
    const titulo = grupoDeFecha(fecha(x), ahora), ultimo = grupos[grupos.length - 1];
    if (ultimo?.titulo === titulo) ultimo.filas.push(x); else grupos.push({ titulo, filas: [x] });
  }
  return grupos;
}

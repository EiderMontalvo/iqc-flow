import type { SurveyGroup, SurveyResults } from '../../lib/api';
import { GraficoDona, type ParteDona } from '../../components/charts/GraficoDona';
import { Medidores } from './Medidores';

const nota = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const respuestas = (n: number) => n === 1 ? '1 resp.' : `${n} resp.`;
const NIVELES = ['Muy insatisfecho', 'Insatisfecho', 'Neutral', 'Satisfecho', 'Muy satisfecho'];
const deGrupos = (g: SurveyGroup[]) => g.map(x => ({ clave: x.clave, nombre: x.nombre, valor: x.satisfechos, cifra: `${x.satisfechos} %`, detalle: respuestas(x.respuestas) }));

/**
 * Reparto de las respuestas por norma para la dona. Las cuatro normas con más respuestas en `orden` (calculado sin filtros)
 * llevan su color fijo; las demás comparten el gris de «Otras». Así una norma conserva su color al filtrar por año o servicio.
 */
function porNorma(grupos: SurveyGroup[], orden: string[]) {
  const serie = (clave: string): ParteDona['serie'] => { const i = orden.indexOf(clave); return i >= 0 && i < 4 ? (i + 1) as 1 | 2 | 3 | 4 : 'otras'; };
  const leyenda: ParteDona[] = grupos.map(g => ({ clave: g.clave, nombre: g.nombre, valor: g.respuestas, serie: serie(g.clave), detalle: `${g.satisfechos} % satisf. · ${respuestas(g.respuestas)}` }))
    .sort((a, b) => (a.serie === 'otras' ? 9 : a.serie) - (b.serie === 'otras' ? 9 : b.serie) || b.valor - a.valor);
  const conColor = leyenda.filter(p => p.serie !== 'otras'), resto = leyenda.filter(p => p.serie === 'otras');
  const partes = resto.length ? [...conColor, { clave: 'otras', nombre: resto.length === 1 ? resto[0].nombre : 'Otras normas', valor: resto.reduce((t, p) => t + p.valor, 0), serie: 'otras' as const }] : conColor;
  return { partes, leyenda };
}

/** Qué opinan los clientes. Cada cifra va con cuántas respuestas la sostienen: con pocas, un porcentaje engaña */
export function Resultados({ r, orden }: { r: SurveyResults; orden: string[] }) {
  if (!r.respondidas) return null;
  return <div className="satisfaccion-resultados">
    <section className="panel" aria-label="Promedio por pregunta"><div className="panel-title"><div><h2>Promedio por pregunta</h2><p>De 1 (muy insatisfecho) a 5 (muy satisfecho)</p></div></div>
      <Medidores tope={5} medidas={r.preguntas.map(p => ({ clave: p.pregunta, nombre: p.titulo, valor: p.promedio, cifra: p.promedio == null ? '—' : nota.format(p.promedio), detalle: respuestas(p.respuestas) }))} /></section>
    <section className="panel" aria-label="Satisfacción general"><div className="panel-title"><div><h2>Satisfacción general</h2><p>Cuántos clientes eligieron cada nivel</p></div></div>
      <Medidores tope={r.respondidas} medidas={r.distribucion.map((n, i) => ({ clave: String(i), nombre: NIVELES[i], valor: n, cifra: String(n), detalle: `${Math.round(n * 100 / r.respondidas)} %` })).reverse()} /></section>
    <section className="panel" aria-label="Por servicio"><div className="panel-title"><div><h2>Por servicio</h2><p>Clientes satisfechos: 4 o 5 en satisfacción general</p></div></div>
      <Medidores tope={100} medidas={deGrupos(r.porServicio)} /></section>
    {r.porNorma.length > 0 && <section className="panel" aria-label="Por norma"><div className="panel-title"><div><h2>Por norma</h2><p>Respuestas según las normas certificadas (un cliente con dos normas cuenta en ambas) y cuántos quedaron satisfechos</p></div></div>
      <GraficoDona {...porNorma(r.porNorma, orden)} unidad={['respuesta', 'respuestas']} etiqueta="Respuestas por norma" /></section>}
  </div>;
}

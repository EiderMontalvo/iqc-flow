import type { SurveyGroup, SurveyResults } from '../../lib/api';
import { Medidores } from './Medidores';

const nota = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const respuestas = (n: number) => n === 1 ? '1 resp.' : `${n} resp.`;
const NIVELES = ['Muy insatisfecho', 'Insatisfecho', 'Neutral', 'Satisfecho', 'Muy satisfecho'];
const deGrupos = (g: SurveyGroup[]) => g.map(x => ({ clave: x.clave, nombre: x.nombre, valor: x.satisfechos, cifra: `${x.satisfechos} %`, detalle: respuestas(x.respuestas) }));

/** Qué opinan los clientes. Cada cifra va con cuántas respuestas la sostienen: con pocas, un porcentaje engaña */
export function Resultados({ r }: { r: SurveyResults }) {
  if (!r.respondidas) return null;
  return <div className="satisfaccion-resultados">
    <section className="panel" aria-label="Promedio por pregunta"><div className="panel-title"><div><h2>Promedio por pregunta</h2><p>De 1 (muy insatisfecho) a 5 (muy satisfecho)</p></div></div>
      <Medidores tope={5} medidas={r.preguntas.map(p => ({ clave: p.pregunta, nombre: p.titulo, valor: p.promedio, cifra: p.promedio == null ? '—' : nota.format(p.promedio), detalle: respuestas(p.respuestas) }))} /></section>
    <section className="panel" aria-label="Satisfacción general"><div className="panel-title"><div><h2>Satisfacción general</h2><p>Cuántos clientes eligieron cada nivel</p></div></div>
      <Medidores tope={r.respondidas} medidas={r.distribucion.map((n, i) => ({ clave: String(i), nombre: NIVELES[i], valor: n, cifra: String(n), detalle: `${Math.round(n * 100 / r.respondidas)} %` })).reverse()} /></section>
    <section className="panel" aria-label="Por servicio"><div className="panel-title"><div><h2>Por servicio</h2><p>Clientes satisfechos: 4 o 5 en satisfacción general</p></div></div>
      <Medidores tope={100} medidas={deGrupos(r.porServicio)} /></section>
    {r.porNorma.length > 0 && <section className="panel" aria-label="Por norma"><div className="panel-title"><div><h2>Por norma</h2><p>Clientes satisfechos, según las normas que tenían certificadas</p></div></div>
      <Medidores tope={100} medidas={deGrupos(r.porNorma)} /></section>}
  </div>;
}

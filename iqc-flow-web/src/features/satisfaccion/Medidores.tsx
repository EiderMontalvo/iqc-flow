/** Filas con nombre, barra y cifra. La barra parte de cero y `tope` es la escala completa (5 para notas, 100 para porcentajes) */
export interface Medida { clave: string; nombre: string; valor: number | null; cifra: string; detalle: string }

export function Medidores({ medidas, tope }: { medidas: Medida[]; tope: number }) {
  return <ul className="lista-medidores">{medidas.map(m => <li key={m.clave} className="medidor serie">
    <span className="nombre">{m.nombre}</span>
    <span className="pista" aria-hidden><span style={{ width: `${((m.valor ?? 0) / tope) * 100}%` }} /></span>
    <span className="cifra"><strong>{m.cifra}</strong><small>{m.detalle}</small></span>
  </li>)}</ul>;
}

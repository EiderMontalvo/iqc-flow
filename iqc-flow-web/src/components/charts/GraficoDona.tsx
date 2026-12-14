import { useState } from 'react';
import { formatoNumero } from './escala';

/** Una parte de la dona. `serie` es el color fijo de la categoría (1–4) u `otras` (gris), nunca su tamaño */
export interface ParteDona { clave: string; nombre: string; valor: number; serie: 1 | 2 | 3 | 4 | 'otras'; detalle?: string }

const R_FUERA = 70, R_DENTRO = 46, CENTRO = 80;
const punto = (r: number, a: number) => `${CENTRO + r * Math.sin(a)} ${CENTRO - r * Math.cos(a)}`;
/** Sector de anillo entre dos ángulos (radianes, desde las 12 en sentido horario) */
function sector(a0: number, a1: number) {
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${punto(R_FUERA, a0)} A ${R_FUERA} ${R_FUERA} 0 ${grande} 1 ${punto(R_FUERA, a1)} L ${punto(R_DENTRO, a1)} A ${R_DENTRO} ${R_DENTRO} 0 ${grande} 0 ${punto(R_DENTRO, a0)} Z`;
}

/**
 * Dona de partes de un total (≤ 5 sectores: cuatro con color y «Otras» en gris). Orden fijo alrededor del anillo
 * (1-2-3-4-otras): cada par vecino, también el cierre otras↔1, pasó la validación de daltonismo de la skill de visualización.
 * Los sectores se separan con 2 px del color de la superficie. Al pasar o enfocar un sector (o su fila de la leyenda),
 * el centro muestra su parte y los demás se atenúan. La leyenda lleva el nombre y las cifras: el color nunca va solo.
 */
export function GraficoDona({ partes, leyenda, unidad, etiqueta }: {
  partes: ParteDona[];
  /** Filas de la leyenda (pueden ser más que los sectores: varias normas comparten el gris de «Otras») */
  leyenda: ParteDona[];
  unidad: [string, string];
  etiqueta: string;
}) {
  const [activa, setActiva] = useState<string | null>(null);
  const total = partes.reduce((t, p) => t + p.valor, 0);
  if (!total) return null;
  const pct = (v: number) => Math.round((v / total) * 100);
  const serieDe = (clave: string) => partes.find(p => p.clave === clave)?.serie ?? leyenda.find(p => p.clave === clave)?.serie;
  // Una fila de la leyenda que cae en «Otras» enciende el sector gris
  const sectorActivo = activa == null ? null : partes.find(p => p.clave === activa) ? activa : serieDe(activa) === 'otras' ? partes.find(p => p.serie === 'otras')?.clave ?? null : null;
  const enCentro = activa ? leyenda.find(p => p.clave === activa) ?? partes.find(p => p.clave === activa) : null;
  const eventos = (clave: string) => ({ onPointerEnter: () => setActiva(clave), onPointerLeave: () => setActiva(null), onFocus: () => setActiva(clave), onBlur: () => setActiva(null) });

  let angulo = 0;
  const sectores = partes.filter(p => p.valor > 0).map(p => {
    const a0 = angulo, a1 = angulo + (p.valor / total) * Math.PI * 2;
    angulo = a1;
    return { ...p, a0, a1 };
  });

  return <div className="grafico-dona">
    <div className="dona">
      <svg viewBox="0 0 160 160" role="img" aria-label={`${etiqueta}: ${partes.map(p => `${p.nombre} ${pct(p.valor)} %`).join(', ')}`}>
        {sectores.length === 1
          ? <circle className={`sector serie-${sectores[0].serie}`} cx={CENTRO} cy={CENTRO} r={(R_FUERA + R_DENTRO) / 2} strokeWidth={R_FUERA - R_DENTRO} fill="none" />
          : sectores.map(s => <path key={s.clave} d={sector(s.a0, s.a1)}
            className={`sector serie-${s.serie}${sectorActivo && sectorActivo !== s.clave ? ' atenuado' : ''}`} {...eventos(s.clave)} />)}
      </svg>
      <div className="dona-centro" aria-live="polite">
        {enCentro
          ? <><strong>{pct(enCentro.valor)} %</strong><span>{enCentro.nombre}</span></>
          : <><strong>{formatoNumero.format(total)}</strong><span>{total === 1 ? unidad[0] : unidad[1]}</span></>}
      </div>
    </div>
    <ul className="dona-leyenda">{leyenda.filter(p => p.valor > 0).map(p => <li key={p.clave} tabIndex={0} className={activa === p.clave ? 'activa' : undefined} {...eventos(p.clave)}
      aria-label={`${p.nombre}: ${formatoNumero.format(p.valor)} ${p.valor === 1 ? unidad[0] : unidad[1]} (${pct(p.valor)} %)${p.detalle ? `, ${p.detalle}` : ''}`}>
      <i className={`muestra serie-${p.serie}`} aria-hidden />
      <span className="nombre">{p.nombre}</span>
      <span className="parte" aria-hidden>{pct(p.valor)} %</span>
      {p.detalle && <span className="detalle" aria-hidden>{p.detalle}</span>}
    </li>)}</ul>
  </div>;
}

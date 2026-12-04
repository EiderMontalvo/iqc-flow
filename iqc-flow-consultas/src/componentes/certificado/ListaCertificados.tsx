import { ChevronRight } from 'lucide-react';
import type { Empresarial, Personal, Titular } from '../../api/tipos';
import { fecha } from '../../lib/fechas';
import { situacion } from '../../lib/situaciones';

/** Una fila: lo que hace falta para reconocer el certificado y saber si sirve, sin abrirlo */
export type Fila = { id: string; norma: string; detalle: string; codigo: string; estado: string; linea: string };

const normaLegible = (norma: string | null) => norma && /^\d/.test(norma) ? `ISO ${norma}` : norma;

export function filaEmpresarial(c: Empresarial): Fila {
  return { id: c.id, norma: c.norma, detalle: c.organismoAcreditador, codigo: c.codigo, estado: c.situacion,
    linea: situacion(c.situacion).linea(fecha(c.fechaExpiracion)) };
}

export function filaPersonal(c: Personal): Fila {
  return { id: c.id, norma: c.curso, detalle: [normaLegible(c.norma), c.modalidad].filter(Boolean).join(' · '), codigo: c.codigo,
    estado: c.estado, linea: situacion(c.estado).linea(fecha(c.fechaEmision)) };
}

/**
 * Todos los certificados del titular: su nombre (en la serif de los documentos, como en la hoja), el documento y un resumen,
 * y una fila por certificado con la norma, el código y el estado en su tinta y con su palabra (el color nunca va solo).
 * Vigentes primero (orden de la API). Elegir una fila abre la hoja oficial.
 */
export function ListaCertificados({ titular, alElegir }: { titular: Titular; alElegir: (id: string) => void }) {
  // Normalmente un documento es de empresa o de persona; si hubiera de ambos, primero los de la empresa
  const filas = [...titular.empresariales.map(filaEmpresarial), ...titular.personales.map(filaPersonal)];
  const validos = filas.filter(f => situacion(f.estado).tono === 'ok').length;
  const etiquetaDoc = titular.tipo === 'EMPRESA' ? 'RUC' : 'Documento';
  return <section className="titular" aria-labelledby="titular-nombre">
    <header className="titular-cabecera">
      <h2 id="titular-nombre">{titular.nombre}</h2>
      <p>{etiquetaDoc} <span className="cifra">{titular.documento}</span> · {filas.length} {filas.length === 1 ? 'certificado' : 'certificados'}
        {filas.length > 1 && <> · <strong>{validos} {validos === 1 ? (titular.tipo === 'EMPRESA' ? 'vigente' : 'válido') : (titular.tipo === 'EMPRESA' ? 'vigentes' : 'válidos')}</strong></>}</p>
    </header>
    <ul className="lista-certificados">
      {filas.map(f => { const s = situacion(f.estado);
        return <li key={f.id}>
          <button type="button" className={`fila-certificado ${s.tono}`} onClick={() => alElegir(f.id)}>
            <span className="fila-principal">
              <strong className="fila-norma">{f.norma}</strong>
              <span className="fila-detalle">{f.detalle}</span>
              <span className="fila-codigo codigo">{f.codigo}</span>
            </span>
            <span className="fila-estado"><strong>{s.palabra}</strong><span>{f.linea}</span></span>
            <ChevronRight size={20} aria-hidden className="fila-ir" />
          </button>
        </li>; })}
    </ul>
  </section>;
}

import type { Quote } from '../../lib/api';
import { day } from '../../lib/format';
import { ProcesosCotizacion } from './ProcesosCotizacion';
import { EstadoCotizacion, dinero } from './textos';

/** Pestaña «Resumen» del detalle: a quién va, qué se cotiza y en qué condiciones. Bloques separados por filetes, sin cajas */
export function ResumenCotizacion({ q, verProceso }: { q: Quote; verProceso: (id: string) => void }) {
  return <div className="detail-body ficha">
    <section className="ficha-titular" aria-label="Cliente">
      <div className="ficha-estado"><EstadoCotizacion estado={q.estado} dias={q.diasSinRespuesta} /><span>Responsable: {q.responsable.nombre}</span></div>
      <h3 className="titular">{q.cliente.razonSocial}</h3>
      <p>{[q.cliente.numeroDocumento ? `${q.cliente.tipoDocumento || 'Documento'} ${q.cliente.numeroDocumento}` : null, q.contactoNombre, q.contactoCorreo].filter(Boolean).join(' · ')}</p>
    </section>

    <ProcesosCotizacion q={q} alVer={verProceso} />
    <section className="ficha-seccion"><h3>Normas y montos</h3>
      <div className="table-wrap cot-montos"><table className="cot-tabla">
        <thead><tr><th>Concepto</th><th className="num">Días auditor</th><th className="num">Monto</th></tr></thead>
        <tbody>{q.items.map(i => <tr key={i.id}><td>{i.descripcion}</td><td className="num tabular">{i.diasAuditor.toLocaleString('es-PE')}</td><td className="num tabular">{dinero(i.monto, q.moneda)}</td></tr>)}</tbody>
        <tfoot>
          <tr><td>Subtotal</td><td className="num tabular">{q.diasAuditorTotal.toLocaleString('es-PE')}</td><td className="num tabular">{dinero(q.subtotal, q.moneda)}</td></tr>
          <tr><td>{q.nombreImpuesto} {q.tasaImpuesto} %</td><td /><td className="num tabular">{dinero(q.impuesto, q.moneda)}</td></tr>
          <tr className="total"><td>Total</td><td /><td className="num tabular">{dinero(q.total, q.moneda)}</td></tr>
        </tfoot>
      </table></div>
      {q.tarifaDia != null && <p className="field-help">Tarifa por día auditor: {dinero(q.tarifaDia, q.moneda)}</p>}
    </section>

    <dl className="ficha-datos">
      <div><dt>Acreditación</dt><dd>{q.esquemaCodigo || 'Sin definir'}</dd></div>
      <div><dt>Sedes</dt><dd>{q.numeroSedes}{q.sedesDetalle ? ` · ${q.sedesDetalle}` : ''}</dd></div>
      <div><dt>Válida hasta</dt><dd className="tabular">{day(q.validaHasta)} ({q.validezDias} días)</dd></div>
      <div><dt>Condiciones de pago</dt><dd>{q.condicionesPago || '—'}</dd></div>
    </dl>
    {q.alcance && <section className="ficha-seccion"><h3>Alcance</h3><p className="detail-notes">{q.alcance}</p></section>}
    {q.notas && <section className="ficha-seccion"><h3>Notas internas</h3><p className="detail-notes">{q.notas}</p></section>}
  </div>;
}

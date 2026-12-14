import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { api, type ProcessDetail, type ProcessPayment, type ProcessStandard } from '../../lib/api';
import { day, isoDay } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import type { Ejecutar } from './DetalleProceso';
import { publica } from './textos';

interface Props { p: ProcessDetail; editable: boolean; ocupado: boolean; ejecutar: Ejecutar }

/** Los pagos (condición para entregar) y los dos sitios donde debe quedar el certificado: IQC Core, que se marca solo, y el IAF, a mano */
export function PagosPublicacion({ p, ...resto }: Props) {
  return <>
    <section className="ficha-seccion"><h3>{p.pagos.length > 1 ? 'Pagos' : 'Pago'}</h3>
      <p className="field-help">{p.resumen.tipo.startsWith('VIGILANCIA') ? 'Debe estar conforme para entregar la carta de continuidad.' : 'Deben estar conformes para entregar el certificado.'}</p>
      <ul className="evidencias-lista">{p.pagos.map(x => <Pago key={x.numero} x={x} p={p} {...resto} />)}</ul></section>
    {publica(p.resumen) && <section className="ficha-seccion"><h3>Publicación del certificado</h3>
      <ul className="evidencias-lista">{p.resumen.normas.map(n => <Norma key={n.codigo} n={n} p={p} {...resto} />)}</ul></section>}
  </>;
}

function Pago({ x, p, editable, ocupado, ejecutar }: Props & { x: ProcessPayment }) {
  const hoy = isoDay(new Date()), id = p.resumen.id;
  const [abierto, setAbierto] = useState(false), [pagado, setPagado] = useState(x.pagadoEn ?? hoy), [vence, setVence] = useState(x.calculado ? '' : x.venceEn ?? '');
  const guardar = async (pagadoEn: string | null, venceEn: string | null, aviso: string) => { if (await ejecutar(() => api.processPayment(id, x.numero, { venceEn, pagadoEn }), aviso)) setAbierto(false); };
  const manual = x.calculado ? null : x.venceEn;
  return <li><div className="evidencia-fila"><div><strong className="documento-nombre">{x.concepto}</strong>
    <small>{x.pagadoEn ? `Conforme el ${day(x.pagadoEn)}` : x.venceEn ? `${x.atrasado ? 'Venció' : 'Vence'} el ${day(x.venceEn)}${x.calculado ? ', según la cotización' : ''}` : 'Su fecha se calcula con la firma del contrato o la fecha de la auditoría'}</small></div>
    <div className="documento-estado"><span className={`cert-tag ${x.pagadoEn ? 'cot-aceptada' : x.atrasado ? 'cot-rechazada' : 'cot-borrador'}`}>{x.pagadoEn ? 'Conforme' : x.atrasado ? 'Vencido' : 'Pendiente'}</span>
      {editable && !abierto && <Boton variante="texto" aria-label={`Actualizar ${x.concepto}`} onClick={() => setAbierto(true)}>Actualizar</Boton>}</div></div>
    {abierto && <form className="evidencias-agregar documento-formulario" onSubmit={(e: FormEvent) => { e.preventDefault(); guardar(pagado, manual, 'Pago conforme.'); }}>
      <div className="form-grid alinear-inicio">
        <div className="pago-accion"><label>Fecha del pago<input type="date" required max={hoy} value={pagado} onChange={e => setPagado(e.target.value)} /></label>
          <Boton type="submit" icono={Check} cargando={ocupado}>Marcar conforme</Boton></div>
        {!x.pagadoEn && <div className="pago-accion"><label>Otro vencimiento<input type="date" value={vence} onChange={e => setVence(e.target.value)} /></label>
          <Boton variante="secundario" disabled={ocupado || (vence || null) === manual} onClick={() => guardar(null, vence || null, 'Vencimiento actualizado.')}>Cambiar vencimiento</Boton></div>}
      </div>
      <div className="evidencias-botones">{x.pagadoEn && <Boton variante="texto" disabled={ocupado} onClick={() => guardar(null, manual, 'El pago vuelve a estar pendiente.')}>Marcar como pendiente</Boton>}
        <Boton variante="secundario" onClick={() => setAbierto(false)} disabled={ocupado}>Volver</Boton></div>
    </form>}
  </li>;
}

function Norma({ n, p, editable, ocupado, ejecutar }: Props & { n: ProcessStandard }) {
  const hoy = isoDay(new Date()), id = p.resumen.id;
  const [abierto, setAbierto] = useState(false), [en, setEn] = useState(n.iafEn ?? hoy), [enlace, setEnlace] = useState(n.iafEnlace ?? '');
  const guardar = async (fecha: string | null, aviso: string) => { if (await ejecutar(() => api.processIaf(id, n.codigo, { en: fecha, enlace: enlace.trim() }), aviso)) setAbierto(false); };
  return <li><strong className="documento-nombre">{n.designacion}</strong>
    <dl className="publicacion">
      <div><dt>IQC Core</dt><dd>{n.iqcCoreEn ? <span className="proceso-publicado"><Check size={16} aria-hidden /> Publicado el {day(n.iqcCoreEn)}</span> : 'Se marcará solo al publicar el certificado'}{n.certificado && <small>{n.certificado}</small>}</dd></div>
      <div><dt>IAF</dt><dd>{n.iafEn ? <span className="proceso-publicado"><Check size={16} aria-hidden /> Subido el {day(n.iafEn)}</span> : 'Aún no'}{n.iafEnlace && <a href={n.iafEnlace} target="_blank" rel="noreferrer">Ver en el IAF</a>}
        {editable && !abierto && <Boton variante="texto" aria-label={`${n.iafEn ? 'Cambiar' : 'Marcar'} el IAF de ${n.designacion}`} onClick={() => setAbierto(true)}>{n.iafEn ? 'Cambiar' : 'Marcar como subido'}</Boton>}</dd></div>
    </dl>
    {abierto && <form className="evidencias-agregar documento-formulario" onSubmit={(e: FormEvent) => { e.preventDefault(); guardar(en, 'Marcado en el IAF.'); }}>
      <div className="form-grid corto-largo"><label>Fecha<input type="date" required max={hoy} value={en} onChange={e => setEn(e.target.value)} /></label>
        <label>Enlace (opcional)<input type="url" maxLength={500} value={enlace} onChange={e => setEnlace(e.target.value)} placeholder="https://" /></label></div>
      <div className="evidencias-botones">{n.iafEn && <Boton variante="texto" disabled={ocupado} onClick={() => guardar(null, 'Se quitó la marca del IAF.')}>Quitar la marca</Boton>}
        <Boton variante="secundario" onClick={() => setAbierto(false)} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Guardar</Boton></div>
    </form>}
  </li>;
}

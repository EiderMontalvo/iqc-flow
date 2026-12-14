import { useEffect, useState } from 'react';
import { api, type Certificate, type ClientDetail, type Quote, type QuoteSummary, type Standard } from '../../lib/api';
import { day, errorText, isoDay } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { Boton } from '../../components/ui/Boton';
import { FormularioCotizacion, type PropuestaCotizacion } from './FormularioCotizacion';
import { ESTADOS } from './textos';

/** Certificados del mismo cliente y acreditación que vencen con esta diferencia o menos se renuevan juntos (un sistema integrado) */
const DIAS_JUNTOS = 120;
const dias = (a: string, b: string) => Math.abs(new Date(a + 'T12:00:00').getTime() - new Date(b + 'T12:00:00').getTime()) / 86_400_000;

interface Datos { cliente: ClientDetail; propuesta: PropuestaCotizacion; juntos: Certificate[]; posteriores: Certificate[]; abiertas: QuoteSummary[] }

/** Reúne lo que ya se sabe del cliente para que la cotización de la renovación empiece llena */
async function reunir(cert: Certificate): Promise<Datos> {
  const busqueda = cert.cliente.numeroDocumento || cert.cliente.razonSocial;
  const [cliente, normas, certificados, cotizaciones] = await Promise.all([
    api.client(cert.cliente.id), api.standards(),
    api.certificates(new URLSearchParams({ texto: busqueda, estado: 'EMITIDO', tamano: '100' })),
    api.quotes(new URLSearchParams({ clienteId: cert.cliente.id, tamano: '50' })),
  ]);
  const suyos = certificados.contenido.filter(c => c.cliente.id === cert.cliente.id && c.id !== cert.id && c.esquema === cert.esquema);
  const vence = cert.fechaExpiracion;
  // Otro de la misma norma que vence después: quizá ya se renovó
  const posteriores = suyos.filter(c => c.norma === cert.norma && !!c.fechaExpiracion && (!vence || c.fechaExpiracion > vence));
  const juntos = suyos.filter((c, i) => c.norma !== cert.norma && !!vence && !!c.fechaExpiracion && dias(c.fechaExpiracion, vence) <= DIAS_JUNTOS
    // Uno por norma, y solo si esa norma no tiene otro que venza más tarde
    && !suyos.some((o, k) => o.norma === c.norma && k !== i && (o.fechaExpiracion ?? '') >= c.fechaExpiracion! && (o.fechaExpiracion !== c.fechaExpiracion || k < i)));
  const todos = [cert, ...juntos];
  const contacto = cliente.contactos.filter(c => c.activo).sort((a, b) => Number(b.esPrincipal) - Number(a.esPrincipal) || Number(!!b.correo) - Number(!!a.correo))[0];
  return {
    cliente, juntos, posteriores,
    abiertas: cotizaciones.contenido.filter(q => q.estado === 'BORRADOR' || q.estado === 'ENVIADA'),
    propuesta: {
      contacto: contacto ? [contacto.nombreCompleto, contacto.cargo].filter(Boolean).join(', ') : undefined, correo: contacto?.correo || undefined,
      servicio: 'RECERTIFICACION', esquema: cert.esquema, alcance: cert.alcance || undefined,
      normas: todos.map(c => ({ codigo: c.norma, nombre: normas.find(n => n.codigo === c.norma)?.nombreCorto || c.designacion, edicion: edicionParaRenovar(normas, c.norma) })),
      notas: `Renovación de:\n${todos.map(c => `- ${c.codigo} (${c.designacion}), ${c.fechaExpiracion ? `${c.fechaExpiracion < isoDay(new Date()) ? 'venció' : 'vence'} el ${day(c.fechaExpiracion)}` : 'sin fecha de vencimiento'}`).join('\n')}`,
    },
  };
}

/** Se renueva con la edición vigente más nueva (ISO 37001 tiene dos vigentes: 2016 y 2025) */
function edicionParaRenovar(normas: Standard[], codigo: string) {
  return normas.find(n => n.codigo === codigo)?.ediciones.filter(e => e.vigente).map(e => e.edicion).sort().at(-1) ?? null;
}

/**
 * Cotizar la renovación de un certificado, desde su ficha. El formulario empieza con el cliente, su contacto, la acreditación, el
 * alcance y la norma; suma las otras normas del cliente que vencen en las mismas fechas. Avisa si ya hay una cotización en curso
 * o un certificado posterior de la misma norma. No guarda nada hasta «Crear cotización»: faltan los días auditor y los montos.
 */
export function CotizarRenovacion({ certificado, alGuardar, alCerrar }: { certificado: Certificate; alGuardar: (q: Quote) => void; alCerrar: () => void }) {
  const [datos, setDatos] = useState<Datos | null>(null), [error, setError] = useState(''), [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    setError('');
    reunir(certificado).then(d => { if (vigente) setDatos(d); }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [certificado, intento]);
  return <Drawer onClose={alCerrar} title="Cotizar renovación" subtitle={<><span className="mono">{certificado.codigo}</span> · {certificado.cliente.razonSocial}</>} wide>
    {error && <div className="notice" role="alert">{error} <Boton variante="texto" onClick={() => setIntento(n => n + 1)}>Reintentar</Boton></div>}
    {!datos ? !error && <div className="skeleton-rows" aria-hidden="true"><span /><span /><span /></div> : <>
      <div className="detail-body">
      {datos.abiertas.length > 0 && <div className="notice" role="status" style={{ margin: 0 }}>Este cliente ya tiene {datos.abiertas.length === 1 ? 'una cotización' : 'cotizaciones'} en curso: {datos.abiertas.map(q => `${q.numero} (${ESTADOS[q.estado].toLowerCase()}${q.normas.length ? `, ${q.normas.join(', ')}` : ''})`).join('; ')}. Revísala en Cotizaciones antes de crear otra.</div>}
      {datos.posteriores.length > 0 && <div className="notice" role="status" style={{ margin: 0 }}>Quizá ya se renovó: el cliente tiene otro certificado de la misma norma que vence después: {datos.posteriores.map(c => `${c.codigo} (${day(c.fechaExpiracion)})`).join('; ')}.</div>}
      <p className="field-help">Revisa los datos y completa los días auditor y los montos.{datos.juntos.length > 0 && ` Se ${datos.juntos.length === 1 ? 'agregó' : 'agregaron'} también ${datos.juntos.map(c => c.designacion).join(' y ')}, que ${datos.juntos.length === 1 ? 'vence' : 'vencen'} en fechas cercanas; quítala${datos.juntos.length === 1 ? '' : 's'} si no corresponde${datos.juntos.length === 1 ? '' : 'n'}.`}</p>
      </div>
      <FormularioCotizacion propuesta={datos.propuesta} cliente={datos.cliente} alGuardar={alGuardar} alCancelar={alCerrar} />
    </>}
  </Drawer>;
}

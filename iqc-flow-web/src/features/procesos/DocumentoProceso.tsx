import { useState, type FormEvent } from 'react';
import { api, type FormState, type ProcessFile, type ProcessForm } from '../../lib/api';
import { day, kb, stamp } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { Segmentado } from '../../components/ui/Segmentado';
import { CampoArchivo } from '../quotes/CampoArchivo';
import type { Ejecutar } from './DetalleProceso';
import { TONO_FORMATO, codigoDe, estadoDe } from './textos';

/** Un documento del paso: su estado, sus archivos y el formulario que cambia ambos a la vez */
export function DocumentoProceso({ f, procesoId, editable, ocupado, ejecutar }: { f: ProcessForm; procesoId: string; editable: boolean; ocupado: boolean; ejecutar: Ejecutar }) {
  const [abierto, setAbierto] = useState(false), [verRetirados, setVerRetirados] = useState(false);
  const vigentes = f.archivos.filter(a => !a.retiradoEn), retirados = f.archivos.filter(a => a.retiradoEn);
  const porConfirmar = f.estado === 'PENDIENTE' && f.firmaCliente && vigentes.some(a => a.deCotizacion);
  return <li className="documento">
    <div className="evidencia-fila">
      <div><strong className="documento-nombre">{f.nombre}</strong>
        <small>{[codigoDe(f), f.firmaCliente && 'lo firma el cliente', f.condicion === 'OPCIONAL' && 'opcional'].filter(Boolean).join(' · ')}</small>
        {f.nota && <p>{f.nota}</p>}
        {porConfirmar && <p>Llegó de la cotización. Confirma aquí cuando tengas la versión firmada.</p>}
        {f.actualizadoEn && <small>{f.actualizadoPor}, {day(f.actualizadoEn)}</small>}</div>
      <div className="documento-estado"><span className={`cert-tag ${TONO_FORMATO[f.estado]}`}>{estadoDe(f.estado, f.firmaCliente)}</span>
        {editable && !abierto && <Boton variante="texto" aria-label={`Actualizar ${f.nombre}`} onClick={() => setAbierto(true)}>Actualizar</Boton>}</div>
    </div>
    {vigentes.length > 0 && <ul className="documento-archivos">{vigentes.map(a => <Archivo key={a.id} a={a} procesoId={procesoId} editable={editable} ocupado={ocupado} ejecutar={ejecutar} />)}</ul>}
    {retirados.length > 0 && <div><Boton variante="texto" aria-expanded={verRetirados} onClick={() => setVerRetirados(v => !v)}>{verRetirados ? 'Ocultar retirados' : `Ver retirados (${retirados.length})`}</Boton></div>}
    {verRetirados && <ul className="documento-archivos">{retirados.map(a => <Archivo key={a.id} a={a} procesoId={procesoId} editable={false} ocupado={ocupado} ejecutar={ejecutar} />)}</ul>}
    {abierto && <Actualizar f={f} procesoId={procesoId} ocupado={ocupado} ejecutar={ejecutar} alCerrar={() => setAbierto(false)} />}
  </li>;
}

function Actualizar({ f, procesoId, ocupado, ejecutar, alCerrar }: { f: ProcessForm; procesoId: string; ocupado: boolean; ejecutar: Ejecutar; alCerrar: () => void }) {
  // Se propone lo que suele seguir: de pendiente a enviado si lo firma el cliente; si no, a listo
  const [estado, setEstado] = useState<FormState>(f.estado === 'PENDIENTE' && f.firmaCliente ? 'ENVIADO' : f.estado === 'NO_APLICA' ? 'PENDIENTE' : 'LISTO');
  const [nota, setNota] = useState(f.estado === 'NO_APLICA' ? '' : f.nota ?? ''), [archivos, setArchivos] = useState<File[]>([]);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (await ejecutar(() => api.saveProcessForm(procesoId, f.id, estado, nota.trim(), archivos), `${f.nombre}: ${estadoDe(estado, f.firmaCliente).toLowerCase()}.`)) alCerrar();
  }
  return <form className="evidencias-agregar documento-formulario" onSubmit={guardar} aria-label={`Actualizar ${f.nombre}`}>
    <Segmentado etiqueta="Estado" valor={estado} onChange={setEstado} opciones={(['PENDIENTE', 'ENVIADO', 'LISTO', 'NO_APLICA'] as FormState[]).map(valor => ({ valor, etiqueta: estadoDe(valor, f.firmaCliente) }))} />
    <label>{estado === 'NO_APLICA' ? 'Por qué no aplica' : 'Nota (opcional)'}<input maxLength={500} required={estado === 'NO_APLICA'} pattern=".*\S.*" value={nota} onChange={e => setNota(e.target.value)} placeholder={estado === 'ENVIADO' ? 'Ej.: enviado a gerencia por correo' : ''} /></label>
    {estado !== 'NO_APLICA' && <CampoArchivo etiqueta="Archivos (opcional)" archivos={archivos} alCambiar={setArchivos} varios bloqueado={ocupado} />}
    <div className="evidencias-botones"><Boton variante="secundario" onClick={alCerrar} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Guardar</Boton></div>
  </form>;
}

function Archivo({ a, procesoId, editable, ocupado, ejecutar }: { a: ProcessFile; procesoId: string; editable: boolean; ocupado: boolean; ejecutar: Ejecutar }) {
  const [retirando, setRetirando] = useState(false), [motivo, setMotivo] = useState('');
  async function retirar(e: FormEvent) {
    e.preventDefault();
    if (await ejecutar(() => api.withdrawProcessFile(procesoId, a.id, motivo.trim()), 'Archivo retirado. Se conserva con su motivo.')) setRetirando(false);
  }
  return <li>
    <div className="evidencia-fila"><div>{a.reservado ? <span>{a.nombre}</span> : <a href={api.processFileUrl(procesoId, a.id)} download title={`Descargar ${a.nombre}`}>{a.nombre}</a>}
      <small>{kb(a.tamano)} · {a.deCotizacion && 'de la cotización · '}{a.subidoPor}, {stamp(a.subidoEn)}</small>
      {a.reservado && <small>Lleva precios: lo descarga quien puede ver cotizaciones.</small>}
      {a.retiradoEn && <small>Retirado por {a.retiradoPor}, {stamp(a.retiradoEn)}: {a.motivoRetiro}</small>}</div>
      {editable && !retirando && <Boton variante="texto" aria-label={`Retirar ${a.nombre}`} onClick={() => setRetirando(true)}>Retirar</Boton>}</div>
    {retirando && <form className="evidencia-retiro" onSubmit={retirar}>
      <label>Motivo del retiro<input required autoFocus pattern=".*\S.*" maxLength={500} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: era de otra empresa" /></label>
      <div className="evidencias-botones"><Boton variante="secundario" onClick={() => setRetirando(false)} disabled={ocupado}>Volver</Boton><Boton type="submit" variante="peligro" cargando={ocupado}>Retirar archivo</Boton></div>
    </form>}
  </li>;
}

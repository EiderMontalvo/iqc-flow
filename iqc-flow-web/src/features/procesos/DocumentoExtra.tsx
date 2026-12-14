import { useState, type FormEvent } from 'react';
import { api } from '../../lib/api';
import { Boton } from '../../components/ui/Boton';
import type { Ejecutar } from './DetalleProceso';

/** Un documento que el catálogo no prevé, solo para este proceso (p. ej. algo que pidió India) */
export function DocumentoExtra({ paso, procesoId, ocupado, ejecutar, alCerrar }: { paso: string; procesoId: string; ocupado: boolean; ejecutar: Ejecutar; alCerrar: () => void }) {
  const [nombre, setNombre] = useState(''), [firma, setFirma] = useState(false);
  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (await ejecutar(() => api.addProcessForm(procesoId, { paso, nombre: nombre.trim(), firmaCliente: firma }), 'Documento agregado.')) alCerrar();
  }
  return <form className="evidencias-agregar documento-formulario" onSubmit={guardar} aria-label="Agregar otro documento">
    <label>Nombre del documento<input required autoFocus pattern=".*\S.*" maxLength={200} value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej.: Anexo que pidió India" /></label>
    <label className="check-row"><input type="checkbox" checked={firma} onChange={e => setFirma(e.target.checked)} /> Lo firma el cliente</label>
    <div className="evidencias-botones"><Boton variante="secundario" onClick={alCerrar} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Agregar documento</Boton></div>
  </form>;
}

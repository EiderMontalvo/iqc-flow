import { useState, type FormEvent } from 'react';
import type { ProcessDetail, ProcessOptions } from '../../lib/api';
import { isoDay } from '../../lib/format';
import { Boton } from '../../components/ui/Boton';
import { Campo } from '../../components/ui/Campo';
import { CampoNormas, aLista, type Elegidas } from './CampoNormas';

/** Normas, fechas, modalidad y notas. La empresa, la acreditadora y el tipo no cambian: definen el recorrido */
export function EditarProceso({ p, opciones, ocupado, alGuardar, alVolver }: { p: ProcessDetail; opciones: ProcessOptions; ocupado: boolean; alGuardar: (datos: object) => void; alVolver: () => void }) {
  const r = p.resumen, hoy = isoDay(new Date()), esquema = opciones.esquemas.find(e => e.codigo === r.esquema)!, sae = r.esquema === 'SAE', vigilancia = r.tipo.startsWith('VIGILANCIA');
  const [normas, setNormas] = useState<Elegidas>(() => Object.fromEntries(r.normas.map(n => [n.codigo, n.edicion]))), [remota, setRemota] = useState(p.remota), [inicio, setInicio] = useState(r.iniciadoEn);
  const [fase1, setFase1] = useState(p.fase1En ?? ''), [fase2, setFase2] = useState(p.fase2En ?? ''), [fase2Fin, setFase2Fin] = useState(p.fase2Fin ?? '');
  const [limite, setLimite] = useState(p.limiteEn ?? ''), [motivo, setMotivo] = useState(''), [notas, setNotas] = useState(p.notas ?? ''), [intentado, setIntentado] = useState(false);
  const cambiaLimite = !!p.limiteEn && limite !== p.limiteEn, sinNormas = !Object.keys(normas).length;
  function guardar(e: FormEvent) {
    e.preventDefault(); setIntentado(true);
    if (sinNormas) return;
    alGuardar({ esperaA: r.esperaA, normas: aLista(normas), remota, iniciadoEn: inicio, fase1En: fase1 || null, fase2En: fase2 || null, fase2Fin: fase2Fin || null, limiteEn: limite || null, motivoLimite: motivo.trim() || null, notas });
  }
  return <form className="paso-cotizacion" onSubmit={guardar}>
    <div><h3>Editar datos</h3><p className="paso-contexto">{r.cliente.nombre} · {r.esquemaNombre}, {r.tipoNombre.toLowerCase()}</p></div>
    <CampoNormas esquema={esquema} valor={normas} alCambiar={setNormas} error={intentado && sinNormas ? 'Elige al menos una norma.' : undefined} />
    {sae && <label className="check-row"><input type="checkbox" checked={remota} onChange={e => setRemota(e.target.checked)} /> La auditoría es remota</label>}
    <div className="form-grid three alinear-inicio">
      <Campo etiqueta="Inicio del proceso" ayuda="Solo cuentan los certificados emitidos desde esta fecha.">{a => <input {...a} type="date" required max={hoy} value={inicio} onChange={e => setInicio(e.target.value)} />}</Campo>
      <label>{vigilancia ? 'Límite de la vigilancia' : r.tipo === 'RENOVACION' ? 'Vencimiento del certificado actual' : 'Fecha límite (opcional)'}<input type="date" value={limite} onChange={e => setLimite(e.target.value)} /></label>
    </div>
    {cambiaLimite && <label>Por qué cambia la fecha límite<input required pattern=".*\S.*" maxLength={500} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ej.: prórroga de 60 días aprobada" /></label>}
    {sae && <div className="form-grid three">
      {!vigilancia && <label>Fecha de la fase 1<input type="date" value={fase1} onChange={e => setFase1(e.target.value)} /></label>}
      <label>{vigilancia ? 'Auditoría, primer día' : 'Fase 2, primer día'}<input type="date" value={fase2} onChange={e => setFase2(e.target.value)} /></label>
      <label>{vigilancia ? 'Auditoría, último día' : 'Fase 2, último día'}<input type="date" min={fase2} value={fase2Fin} onChange={e => setFase2Fin(e.target.value)} /></label>
    </div>}
    <label>Notas<textarea rows={4} maxLength={4000} value={notas} onChange={e => setNotas(e.target.value)} /></label>
    <div className="form-actions"><Boton variante="secundario" onClick={alVolver} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Guardar datos</Boton></div>
  </form>;
}

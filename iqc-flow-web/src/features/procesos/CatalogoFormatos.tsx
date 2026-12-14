import { useEffect, useState, type FormEvent } from 'react';
import { api, type CatalogForm } from '../../lib/api';
import { errorText } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { Boton } from '../../components/ui/Boton';
import { codigoDe } from './textos';

const CUANDO = { REMOTA: 'solo auditorías remotas', INTEGRADA: 'solo con varias normas', OPCIONAL: 'opcional' };

/** Los formatos que pide cada paso y su versión vigente. Al aprobar una versión nueva se cambia aquí, sin tocar el sistema */
export function CatalogoFormatos({ alCerrar }: { alCerrar: () => void }) {
  const [lista, setLista] = useState<CatalogForm[] | null>(null), [editando, setEditando] = useState(''), [error, setError] = useState(''), [aviso, setAviso] = useState('');
  useEffect(() => { api.processCatalog().then(setLista).catch(e => setError(errorText(e))); }, []);
  const grupos = new Map<string, CatalogForm[]>();
  for (const f of lista ?? []) { const k = `${f.esquemaNombre}: ${f.pasoNombre}`; grupos.set(k, [...grupos.get(k) ?? [], f]); }
  return <Drawer wide onClose={alCerrar} title="Formatos por paso" subtitle="La versión nueva llega a los procesos en curso solo en los documentos que siguen pendientes.">
    <div className="detail-body ficha">
      {aviso && <p className="form-success" role="status">{aviso}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {[...grupos].map(([titulo, formatos]) => <section className="ficha-seccion" key={titulo}><h3>{titulo}</h3>
        <ul className="evidencias-lista">{formatos.map(f => <li key={f.id}>
          <div className="evidencia-fila"><div><strong className="documento-nombre">{f.nombre}</strong><small>{[codigoDe(f) || 'sin código', f.condicion && CUANDO[f.condicion], f.firmaCliente && 'lo firma el cliente'].filter(Boolean).join(' · ')}</small></div>
            <div className="documento-estado">{!f.activo && <span className="cert-tag cot-anulada">Ya no se pide</span>}
              {editando !== f.id && <Boton variante="texto" aria-label={`Editar ${f.nombre}`} onClick={() => { setEditando(f.id); setAviso(''); setError(''); }}>Editar</Boton>}</div></div>
          {editando === f.id && <Editar f={f} alVolver={() => setEditando('')} alGuardar={l => { setLista(l); setEditando(''); setAviso('Formato actualizado.'); }} />}
        </li>)}</ul></section>)}
    </div>
  </Drawer>;
}

function Editar({ f, alVolver, alGuardar }: { f: CatalogForm; alVolver: () => void; alGuardar: (l: CatalogForm[]) => void }) {
  const [nombre, setNombre] = useState(f.nombre), [codigo, setCodigo] = useState(f.codigo ?? ''), [version, setVersion] = useState(f.version ?? ''), [activo, setActivo] = useState(f.activo);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  async function guardar(e: FormEvent) {
    e.preventDefault(); setOcupado(true); setError('');
    try { alGuardar(await api.updateCatalogForm(f.id, { nombre, codigo, version, activo })); }
    catch (x) { setError(errorText(x)); setOcupado(false); }
  }
  return <form className="evidencias-agregar documento-formulario" onSubmit={guardar} aria-label={`Editar ${f.nombre}`}>
    <div className="form-grid three"><label>Nombre<input required pattern=".*\S.*" maxLength={200} value={nombre} onChange={e => setNombre(e.target.value)} /></label>
      <label>Código<input maxLength={30} value={codigo} onChange={e => setCodigo(e.target.value)} /></label><label>Versión vigente<input maxLength={10} value={version} onChange={e => setVersion(e.target.value)} /></label></div>
    <label className="check-row"><input type="checkbox" checked={activo} onChange={e => setActivo(e.target.checked)} /> Pedirlo en los procesos nuevos</label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="evidencias-botones"><Boton variante="secundario" onClick={alVolver} disabled={ocupado}>Volver</Boton><Boton type="submit" cargando={ocupado}>Guardar</Boton></div>
  </form>;
}

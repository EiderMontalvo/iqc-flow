import { Obligatorio } from '../../components/ui/Validacion';
import type { ProcessScheme } from '../../lib/api';

/** Norma → edición elegida */
export type Elegidas = Record<string, string>;

/** Las normas que emite la acreditadora, con su edición si hay más de una vigente (la más nueva primero) */
export function CampoNormas({ esquema, valor, alCambiar, error }: { esquema: ProcessScheme; valor: Elegidas; alCambiar: (v: Elegidas) => void; error?: string }) {
  const marcar = (codigo: string, edicion: string | null) => { const v = { ...valor }; if (edicion) v[codigo] = edicion; else delete v[codigo]; alCambiar(v); };
  return <fieldset className="campo-normas" aria-invalid={!!error}><legend>Normas<Obligatorio /></legend>
    {esquema.normas.map(n => <div key={n.codigo}>
      <label className="check-row"><input type="checkbox" checked={!!valor[n.codigo]} onChange={e => marcar(n.codigo, e.target.checked ? n.ediciones[0] : null)} />{n.nombre}{n.ediciones.length === 1 && `:${n.ediciones[0]}`}</label>
      {n.ediciones.length > 1 && valor[n.codigo] && <select aria-label={`Edición de ${n.nombre}`} value={valor[n.codigo]} onChange={e => marcar(n.codigo, e.target.value)}>
        {/* Una edición ya retirada del catálogo sigue viéndose en el proceso que la usa */}
        {[...new Set([...n.ediciones, valor[n.codigo]])].map(x => <option key={x}>{x}</option>)}</select>}
    </div>)}
    {error && <span className="field-error">{error}</span>}
  </fieldset>;
}

export const aLista = (v: Elegidas) => Object.entries(v).map(([codigo, edicion]) => ({ codigo, edicion }));

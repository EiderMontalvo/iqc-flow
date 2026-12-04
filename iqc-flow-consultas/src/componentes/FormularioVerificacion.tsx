import { useState, type FormEvent } from 'react';
import { LoaderCircle, Search } from 'lucide-react';
import { CAMPOS, LIMITES } from '../config/portal';
import { limpiarValidacion, validarEnEspanol } from '../lib/formulario';

interface Props {
  cargando: boolean;
  /** Recibe el documento (sin espacios, en mayúsculas) y el código, vacío si no se escribió */
  alEnviar: (documento: string, codigo: string) => void;
}

/** Documento: solo letras, dígitos y guiones, sin espacios (RUC, DNI, cédula, pasaporte) */
const limpiarDocumento = (t: string) => t.toUpperCase().replace(/[^0-9A-Z-]/g, '').slice(0, LIMITES.documento.max);

/**
 * Documento del titular y, si se tiene, el código del certificado. Sirve para empresas y personas.
 * - Solo el documento: se listan todos sus certificados.
 * - Documento y código: se abre ese certificado.
 */
export function FormularioVerificacion({ cargando, alEnviar }: Props) {
  const [documento, setDocumento] = useState(''), [codigo, setCodigo] = useState('');
  const enviar = (e: FormEvent) => { e.preventDefault(); alEnviar(documento, codigo.trim()); };

  return <form className="buscador" onSubmit={enviar}>
    <label><span>{CAMPOS.documento}</span>
      <input value={documento} onChange={e => setDocumento(limpiarDocumento(e.target.value))} onInvalid={validarEnEspanol}
        onInput={limpiarValidacion} required minLength={LIMITES.documento.min} maxLength={LIMITES.documento.max} autoComplete="off"
        inputMode="text" autoCapitalize="characters" spellCheck={false} placeholder={CAMPOS.ejemploDocumento} />
    </label>
    <label><span>{CAMPOS.codigo} <span className="opcional">(opcional)</span></span>
      <input value={codigo} onChange={e => setCodigo(e.target.value)} onInvalid={validarEnEspanol} onInput={limpiarValidacion}
        minLength={LIMITES.codigo.min} maxLength={LIMITES.codigo.max} autoComplete="off" autoCapitalize="characters"
        spellCheck={false} placeholder={CAMPOS.ejemploCodigo} aria-describedby="ayuda-busqueda" />
    </label>
    <button className="boton verificar" disabled={cargando}>
      {cargando ? <LoaderCircle size={18} className="gira" aria-hidden /> : <Search size={18} aria-hidden />} {cargando ? 'Consultando…' : 'Verificar'}
    </button>
    <p id="ayuda-busqueda" className="buscador-ayuda">Sin código verás todos los certificados del documento.</p>
  </form>;
}

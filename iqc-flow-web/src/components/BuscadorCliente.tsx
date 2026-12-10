import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { ErrorCampo, Obligatorio } from './ui/Validacion';
import { api, type ClientSummary } from '../lib/api';
import { Boton } from '../components/ui/Boton';

/**
 * Busca un cliente por razón social, código o RUC. Si se busca un RUC que no es cliente, muestra qué empresa es según
 * SUNAT para confirmarla antes de registrarla en Clientes.
 */
/** obligatorio: lleva asterisco; error: el mensaje de validación del formulario (campo en rojo y mensaje debajo) */
export function BuscadorCliente({ etiqueta = 'Cliente', value, onChange, initialQuery = '', obligatorio, error }: {
  etiqueta?: string; value: ClientSummary | null; onChange: (client: ClientSummary | null) => void; initialQuery?: string; obligatorio?: boolean; error?: string;
}) {
  const [query, setQuery] = useState(value?.razonSocial || initialQuery), [matches, setMatches] = useState<ClientSummary[]>([]);
  /** Texto de la última respuesta: mientras llega la siguiente, se filtran al instante las coincidencias que ya hay */
  const [respondido, setRespondido] = useState(''), buscando = !value && query.trim().length >= 2 && respondido !== query.trim();
  useEffect(() => {
    const texto = query.trim();
    if (value || texto.length < 2) { setMatches([]); setRespondido(''); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      api.clients(new URLSearchParams({ texto, tamano: '8' }))
        .then(result => { if (active) { setMatches(result.contenido); setRespondido(texto); } })
        .catch(() => { if (active) { setMatches([]); setRespondido(texto); } });
    }, 150);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, value]);
  // Mientras se escribe, lo ya encontrado que sigue coincidiendo se ve sin esperar a la API
  const visibles = buscando ? matches.filter(c => coincide(c, query)) : matches;
  // Un RUC que no está como cliente: se muestra qué empresa es según SUNAT, para confirmar antes de registrarla
  const [sunat, setSunat] = useState<string | null>(null);
  const rucBuscado = /^(10|15|16|17|20)\d{9}$/.test(query.trim()) ? query.trim() : null;
  useEffect(() => {
    setSunat(null);
    if (!rucBuscado || value || buscando || matches.length) return;
    let active = true;
    api.padronRuc(rucBuscado).then(d => { if (active) setSunat(d.razonSocial); }).catch(() => {});
    return () => { active = false; };
  }, [rucBuscado, value, buscando, matches.length]);
  return <div className="client-picker full">
    <label>{etiqueta}{obligatorio && <Obligatorio />}<input value={query} required aria-invalid={!!error} onChange={event => { setQuery(event.target.value); onChange(null); }} placeholder="Razón social, código o RUC" autoComplete="off" />
      <ErrorCampo mensaje={error} /></label>
    {value && <p className="field-help"><Check size={14} aria-hidden /> {value.codigo} · {value.tipoDocumento || 'Documento'} {value.numeroDocumento || 'sin registrar'} <Boton type="button" variante="texto" onClick={() => { setQuery(''); onChange(null); }}>Cambiar</Boton></p>}
    {!value && visibles.length > 0 && <div className="picker-results" role="listbox" aria-busy={buscando}>{visibles.map(client =>
      <button type="button" role="option" aria-selected="false" key={client.id} onClick={() => { onChange(client); setQuery(client.razonSocial); setMatches([]); }}>
        <strong>{client.razonSocial}</strong><span className="tabular">{client.codigo} · {client.numeroDocumento || 'sin documento'}</span>
      </button>)}</div>}
    {buscando && visibles.length === 0 && <p className="field-help" role="status">Buscando…</p>}
    {!value && !buscando && query.trim().length >= 2 && matches.length === 0 && <p className="field-help">
      {sunat ? <>Ese RUC no está registrado como cliente. Según SUNAT es <strong>{sunat}</strong>: regístralo primero en Clientes.</>
        : 'Sin coincidencias. Si el cliente es nuevo, regístralo primero en Clientes.'}</p>}
  </div>;
}

/** Misma idea que la búsqueda de la API (sin tildes ni mayúsculas), sobre lo que ya se tiene en pantalla */
const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function coincide(c: ClientSummary, texto: string) {
  const buscado = normalizar(texto.trim());
  return [c.razonSocial, c.nombreComercial, c.codigo, c.numeroDocumento].some(v => v && normalizar(v).includes(buscado));
}

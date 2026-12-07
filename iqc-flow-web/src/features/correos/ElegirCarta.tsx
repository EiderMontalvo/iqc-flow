import { useEffect, useState } from 'react';
import { api, type LetterSummary } from '../../lib/api';
import { day, errorText } from '../../lib/format';
import { Icono } from '../../lib/iconos';
import { SearchField } from '../../components/SearchField';

/** Busca una carta ya emitida y entrega su PDF como un adjunto más */
export function ElegirCarta({ alElegir, alOcupar }: { alElegir: (pdf: File) => void; alOcupar: (bajando: boolean) => void }) {
  const [texto, setTexto] = useState(''), [cartas, setCartas] = useState<LetterSummary[] | null>(null), [error, setError] = useState(''), [bajando, setBajando] = useState<string | null>(null);
  useEffect(() => {
    let vigente = true;
    const q = new URLSearchParams({ pagina: '0', tamano: '20' });
    if (texto.trim()) q.set('texto', texto.trim());
    const espera = window.setTimeout(() => api.letters(q).then(p => { if (vigente) { setCartas(p.contenido); setError(''); } }).catch(e => { if (vigente) setError(errorText(e)); }), texto ? 250 : 0);
    return () => { vigente = false; window.clearTimeout(espera); };
  }, [texto]);
  async function elegir(c: LetterSummary) {
    setBajando(c.id); setError(''); alOcupar(true);
    try { alElegir(new File([await api.letterFile(c.id, 'pdf')], `${c.numero}.pdf`, { type: 'application/pdf', lastModified: Date.parse(c.creadoEn) })); }
    catch (e) { setError(errorText(e)); setBajando(null); }
    finally { alOcupar(false); }
  }
  // Entrar en el buscador no envía el correo: el selector vive dentro de su formulario
  return <div className="redactar-cartas" role="group" aria-label="Adjuntar una carta" onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
    <SearchField value={texto} onChange={setTexto} placeholder="Número, razón social o RUC" label="Buscar cartas" />
    {error && <p className="form-error" role="alert">{error}</p>}
    {cartas && !cartas.length && <p className="correo-sin-texto">{texto.trim() ? 'Ninguna carta coincide con la búsqueda.' : 'Aún no se ha emitido ninguna carta.'}</p>}
    {!!cartas?.length && <ul>{cartas.map(c => <li key={c.id}><button type="button" disabled={!!bajando} aria-busy={bajando === c.id} onClick={() => void elegir(c)}>
      <Icono.carta size={18} aria-hidden /><span><strong>{c.cliente.nombre || c.numero}</strong><span>{bajando === c.id ? 'Adjuntando…' : `${c.numero} · ${day(c.fecha)} · ${c.tipoNombre}`}</span></span></button></li>)}</ul>}
  </div>;
}

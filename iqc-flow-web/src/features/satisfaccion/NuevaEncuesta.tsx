import { useState, type FormEvent } from 'react';
import { api, type ClientSummary, type Survey, type SurveyService } from '../../lib/api';
import { errorText } from '../../lib/format';
import { BuscadorCliente } from '../../components/BuscadorCliente';
import { Drawer } from '../../components/Drawer';
import { Boton } from '../../components/ui/Boton';
import { SERVICIOS } from './textos';

/** Prepara la encuesta de una empresa; después se envía por correo o se copia su enlace */
export function NuevaEncuesta({ alCrear, alCerrar }: { alCrear: (e: Survey) => void; alCerrar: () => void }) {
  const actual = new Date().getFullYear();
  const [cliente, setCliente] = useState<ClientSummary | null>(null), [servicio, setServicio] = useState<SurveyService>('CERTIFICACION'), [anio, setAnio] = useState(actual);
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  async function crear(e: FormEvent) {
    e.preventDefault();
    if (!cliente) return setError('Elige el cliente de la lista de coincidencias.');
    setOcupado(true); setError('');
    try { alCrear(await api.createSurvey({ clienteId: cliente.id, servicio, anio })); }
    catch (x) { setError(errorText(x)); setOcupado(false); }
  }
  return <Drawer onClose={alCerrar} title="Nueva encuesta" subtitle="Cada empresa responde una sola vez por servicio y año.">
    <form className="client-form" onSubmit={crear}>
      <BuscadorCliente value={cliente} onChange={setCliente} />
      <div className="form-grid">
        <label>Servicio que recibió<select value={servicio} onChange={e => setServicio(e.target.value as SurveyService)}>{Object.entries(SERVICIOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Año del servicio<select value={anio} onChange={e => setAnio(Number(e.target.value))}>{[actual, actual - 1, actual - 2].map(a => <option key={a}>{a}</option>)}</select></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton><Boton type="submit" cargando={ocupado}>Crear encuesta</Boton></div>
    </form>
  </Drawer>;
}

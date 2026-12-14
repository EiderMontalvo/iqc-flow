import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, FileCog, Hourglass, Plus, Send, Workflow } from 'lucide-react';
import { api, type ProcessArea, type ProcessSummary } from '../../lib/api';
import { errorText } from '../../lib/format';
import { FilaCifras, TarjetaCifra } from '../../components/cifras/TarjetaCifra';
import { SearchField } from '../../components/SearchField';
import { Boton } from '../../components/ui/Boton';
import { Segmentado } from '../../components/ui/Segmentado';
import { CatalogoFormatos } from './CatalogoFormatos';
import { DetalleProceso } from './DetalleProceso';
import { ListaProcesos } from './ListaProcesos';
import { NuevoProceso } from './NuevoProceso';
import { SIN_FILTROS, coincide, contar, porEmpresa, type Filtros } from './textos';

type Vista = 'abiertos' | 'cerrados';

/**
 * Tablero de procesos: en qué paso está cada empresa con cada acreditadora y a quién se espera, de la solicitud al IAF.
 * La API los manda todos de una vez (son decenas), así que filtrar y contar es inmediato y las tarjetas cuentan lo mismo que filtran.
 */
export function Procesos({ puedeGestionar, puedeDecidir, puedeConfigurar, abrirId, verCotizacion }: {
  puedeGestionar: boolean; puedeDecidir: boolean; puedeConfigurar: boolean; /** el que pide la dirección (p. ej. desde su cotización) */ abrirId?: string;
  /** nulo si la persona no puede ver cotizaciones */ verCotizacion?: (id: string) => void;
}) {
  const [vista, setVista] = useState<Vista>('abiertos'), [lista, setLista] = useState<ProcessSummary[] | null>(null), [error, setError] = useState(''), [recarga, setRecarga] = useState(0);
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS), [abierto, setAbierto] = useState<{ id: string; aviso?: string } | null>(abrirId ? { id: abrirId } : null), [creando, setCreando] = useState(false), [catalogo, setCatalogo] = useState(false);
  useEffect(() => {
    let vigente = true;
    api.processes(vista === 'abiertos').then(l => { if (vigente) { setLista(l); setError(''); } }).catch(e => { if (vigente) setError(errorText(e)); });
    return () => { vigente = false; };
  }, [vista, recarga]);
  const recargar = () => setRecarga(n => n + 1);
  const cambiar = (c: Partial<Filtros>) => setFiltros(f => ({ ...f, ...c }));
  const visibles = useMemo(() => (lista ?? []).filter(p => coincide(p, filtros)), [lista, filtros]);
  const empresas = useMemo(() => porEmpresa(visibles), [visibles]);
  const opciones = (clave: 'esquema' | 'espera' | 'paso', de: (p: ProcessSummary) => [string, string]) => contar((lista ?? []).filter(p => coincide(p, filtros, clave)), de);
  const pasos = useMemo(() => opciones('paso', p => [p.paso, p.pasoNombre]), [lista, filtros]); // eslint-disable-line react-hooks/exhaustive-deps
  const hayFiltros = filtros !== SIN_FILTROS && JSON.stringify(filtros) !== JSON.stringify(SIN_FILTROS);
  const cuantos = (f: Partial<Filtros>) => lista?.filter(p => coincide(p, { ...SIN_FILTROS, ...f })).length;
  const alternar = (c: Partial<Filtros>) => setFiltros(f => Object.entries(c).every(([k, v]) => f[k as keyof Filtros] === v) ? SIN_FILTROS : { ...SIN_FILTROS, ...c });
  const todos = cuantos({}), distintas = new Set(lista?.map(p => p.cliente.id)).size;

  return <div className="screen-body">
    <div className="page-heading"><div><h1>Procesos</h1><p>En qué paso está cada certificación y a quién se espera, de la solicitud hasta IQC Core y el IAF.</p></div>
      <div className="satisfaccion-acciones">
        {puedeConfigurar && <Boton variante="secundario" icono={FileCog} onClick={() => setCatalogo(true)}>Formatos</Boton>}
        {puedeGestionar && <Boton icono={Plus} onClick={() => setCreando(true)}>Nuevo proceso</Boton>}</div></div>
    {error && <div className="notice" role="alert">{error}</div>}
    {vista === 'abiertos' && <FilaCifras etiqueta="Resumen de procesos en curso">
      <TarjetaCifra icono={Workflow} etiqueta="En curso" valor={todos} detalle={todos ? `De ${distintas} ${distintas === 1 ? 'empresa' : 'empresas'}` : 'Aún no hay procesos'} activa={!hayFiltros} alPulsar={() => setFiltros(SIN_FILTROS)} />
      <TarjetaCifra icono={CalendarClock} etiqueta="Con plazo vencido" valor={cuantos({ atrasados: true })} detalle="Un pago, informe o límite ya pasó su fecha" tono="mal" activa={filtros.atrasados} alPulsar={() => alternar({ atrasados: true })} />
      <TarjetaCifra icono={Hourglass} etiqueta="Esperan al cliente" valor={cuantos({ espera: 'CLIENTE' })} detalle="Firma, respuesta o plan de acción" tono="alerta" activa={filtros.espera === 'CLIENTE'} alPulsar={() => alternar({ espera: 'CLIENTE' })} />
      <TarjetaCifra icono={Send} etiqueta="Por publicar" valor={cuantos({ paso: 'PUBLICACION' })} detalle="Falta IQC Core, el IAF o ambos" activa={filtros.paso === 'PUBLICACION'} alPulsar={() => alternar({ paso: 'PUBLICACION' })} />
    </FilaCifras>}

    <section className="list-panel">
      <div className="list-toolbar procesos-barra">
        <SearchField value={filtros.texto} onChange={texto => cambiar({ texto })} placeholder="Razón social o RUC" label="Buscar procesos" />
        <select aria-label="Acreditadora" value={filtros.esquema} onChange={e => cambiar({ esquema: e.target.value })}><option value="">Todas las acreditadoras</option>
          {opciones('esquema', p => [p.esquema, p.esquemaNombre]).map(o => <option key={o.codigo} value={o.codigo}>{o.nombre} ({o.total})</option>)}</select>
        {vista === 'abiertos' && <select aria-label="Se espera a" value={filtros.espera} onChange={e => cambiar({ espera: e.target.value as ProcessArea | '' })}><option value="">Se espera a cualquiera</option>
          {opciones('espera', p => [p.esperaA, p.esperaNombre]).map(o => <option key={o.codigo} value={o.codigo}>{o.nombre} ({o.total})</option>)}</select>}
        <select aria-label="Paso" value={filtros.paso} onChange={e => cambiar({ paso: e.target.value })}><option value="">Todos los pasos</option>
          {pasos.map(o => <option key={o.codigo} value={o.codigo}>{o.nombre} ({o.total})</option>)}</select>
        <Segmentado etiqueta="Procesos" ocultarEtiqueta valor={vista} opciones={[{ valor: 'abiertos', etiqueta: 'En curso' }, { valor: 'cerrados', etiqueta: 'Cerrados' }]}
          onChange={v => { setVista(v); setLista(null); setFiltros(f => ({ ...SIN_FILTROS, texto: f.texto })); }} />
      </div>
      {!lista && !error && <p className="empty-state" role="status">Cargando procesos…</p>}
      {!!empresas.length && <ListaProcesos empresas={empresas} cerrados={vista === 'cerrados'} alAbrir={id => setAbierto({ id })} />}
      {lista && !visibles.length && <p className="empty-state">{hayFiltros ? <>Ningún proceso coincide con los filtros. <Boton variante="texto" onClick={() => setFiltros(SIN_FILTROS)}>Quitar filtros</Boton></>
        : vista === 'cerrados' ? 'Aún no hay procesos cerrados.' : puedeGestionar ? 'Aún no hay procesos. Con «Nuevo proceso» también puedes registrar los que ya están en marcha, en el paso en que van.' : 'Aún no hay procesos.'}</p>}
    </section>
    {creando && <NuevoProceso alCerrar={() => setCreando(false)} alCrear={p => { setCreando(false); setVista('abiertos'); recargar(); setAbierto({ id: p.resumen.id, aviso: 'Proceso abierto.' }); }} />}
    {catalogo && <CatalogoFormatos alCerrar={() => setCatalogo(false)} />}
    {abierto && <DetalleProceso key={abierto.id} id={abierto.id} avisoInicial={abierto.aviso} puedeGestionar={puedeGestionar} puedeDecidir={puedeDecidir} verCotizacion={verCotizacion} alCambiar={recargar} alCerrar={() => setAbierto(null)} />}
  </div>;
}

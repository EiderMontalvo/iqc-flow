import { useEffect, useState, type FormEvent } from 'react';
import { api, type ClientSummary, type ProcessCertificate, type ProcessDetail, type ProcessOptions, type ProcessScheme, type ProcessType, type Quote } from '../../lib/api';
import { day, errorText, isoDay } from '../../lib/format';
import { BuscadorCliente } from '../../components/BuscadorCliente';
import { Drawer } from '../../components/Drawer';
import { Boton } from '../../components/ui/Boton';
import { Campo } from '../../components/ui/Campo';
import { Seccion } from '../../components/ui/Seccion';
import { Segmentado } from '../../components/ui/Segmentado';
import { CampoNormas, aLista, type Elegidas } from './CampoNormas';
import { TIPO_DE_SERVICIO, edicionDe, normasSinProceso, opcionesPara } from './cotizacion';

/** La primera vigilancia venció hace más de seis meses: lo cotizado es la segunda */
const tocaLaSegunda = (c: ProcessCertificate[]) => !!c[0]?.primeraVigilancia && new Date(c[0].primeraVigilancia).getTime() < Date.now() - 182 * 86_400_000;

/**
 * Abre un proceso, o registra uno que ya está en marcha: se elige en qué paso va y los anteriores quedan hechos.
 * En una vigilancia o renovación propone las normas y la fecha límite a partir del certificado vigente de la empresa.
 * Desde una cotización aceptada ya vienen la empresa, las normas y las fechas, y empieza en el paso siguiente a la solicitud.
 */
export function NuevoProceso({ cotizacion: q, alCrear, alCerrar }: { cotizacion?: Quote; alCrear: (p: ProcessDetail) => void; alCerrar: () => void }) {
  const hoy = isoDay(new Date());
  const [opciones, setOpciones] = useState<ProcessOptions | null>(null), [cliente, setCliente] = useState<Pick<ClientSummary, 'id'> | ClientSummary | null>(q?.cliente ?? null), [esquema, setEsquema] = useState('SAE');
  const [tipo, setTipo] = useState<ProcessType>(q && TIPO_DE_SERVICIO[q.tipoServicio] || 'INICIAL'), [normas, setNormas] = useState<Elegidas>({}), [remota, setRemota] = useState(false), [certificados, setCertificados] = useState<ProcessCertificate[]>([]);
  const [enMarcha, setEnMarcha] = useState<'NO' | 'SI'>(q ? 'SI' : 'NO'), [paso, setPaso] = useState(''), [inicio, setInicio] = useState(q?.fechaEmision ?? hoy), [desde, setDesde] = useState(q?.respondidaEn ?? hoy);
  const [limite, setLimite] = useState(''), [fase1, setFase1] = useState(''), [fase2, setFase2] = useState(''), [fase2Fin, setFase2Fin] = useState('');
  const [intentado, setIntentado] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState('');
  useEffect(() => { 
    api.processOptions().then(todas => {
      if (!q) return setOpciones(todas);
      const o = opcionesPara(q, todas), inicial = o.esquemas.find(e => e.codigo === q.esquemaCodigo) ?? [...o.esquemas].sort((a, b) => b.normas.length - a.normas.length)[0];
      setOpciones(o);
      if (inicial) { setEsquema(inicial.codigo); setNormas(cotizadas(inicial)); }
      else setError('Ni SAE ni India emiten las normas de esta cotización que faltan por abrir.');
    }).catch(e => setError(errorText(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cotizadas = (e: ProcessScheme): Elegidas => Object.fromEntries(e.normas.map(n => [n.codigo, edicionDe(q!, n.codigo, n.ediciones)]));
  const acreditadora = opciones?.esquemas.find(e => e.codigo === esquema), recorrido = acreditadora?.tipos.find(t => t.codigo === tipo);
  // Al aceptar la cotización la solicitud ya pasó: se propone el paso que sigue
  const pasoActual = paso || recorrido?.pasos[q ? 1 : 0].codigo || '', posicion = recorrido?.pasos.findIndex(p => p.codigo === pasoActual) ?? 0;
  const vigilancia = tipo.startsWith('VIGILANCIA'), conAuditoria = esquema === 'SAE';

  // Certificados vigentes de la empresa con esa acreditadora: de ahí salen las normas y el límite
  useEffect(() => {
    if (!cliente) { setCertificados([]); return; }
    let vigente = true;
    api.processCertificates(cliente.id, esquema).then(c => { if (!vigente) return; setCertificados(c); if (q?.tipoServicio === 'VIGILANCIA' && tocaLaSegunda(c)) setTipo('VIGILANCIA_2'); }).catch(() => { if (vigente) setCertificados([]); });
    return () => { vigente = false; };
  }, [cliente, esquema]);
  const ultimos = certificados.filter((c, i) => certificados.findIndex(x => x.norma === c.norma) === i);
  const limiteDe = (c: ProcessCertificate) => tipo === 'VIGILANCIA_1' ? c.primeraVigilancia : tipo === 'VIGILANCIA_2' ? c.segundaVigilancia : c.expiracion;
  useEffect(() => {
    if (tipo === 'INICIAL') { setLimite(''); return; }
    const propuestas = ultimos.filter(c => acreditadora?.normas.some(n => n.codigo === c.norma));
    // Al renovar se pasa a la edición vigente; en una vigilancia se audita la del certificado
    if (propuestas.length && !q) setNormas(Object.fromEntries(propuestas.map(c => [c.norma, tipo === 'RENOVACION' ? acreditadora!.normas.find(n => n.codigo === c.norma)!.ediciones[0] : c.edicion])));
    setLimite(propuestas.filter(c => !q || normas[c.norma]).map(limiteDe).filter(Boolean).sort()[0] ?? '');
  }, [certificados, tipo, opciones, q && normas]); // eslint-disable-line react-hooks/exhaustive-deps

  function elegirEsquema(codigo: string) {
    const nuevo = opciones!.esquemas.find(e => e.codigo === codigo)!;
    setEsquema(codigo); setPaso('');
    if (q) return setNormas(cotizadas(nuevo));
    if (!nuevo.tipos.some(t => t.codigo === tipo)) setTipo('INICIAL');
    setNormas(v => Object.fromEntries(Object.entries(v).filter(([c]) => nuevo.normas.some(n => n.codigo === c))));
  }
  async function crear(e: FormEvent) {
    e.preventDefault(); setIntentado(true);
    if (!cliente || !Object.keys(normas).length) return setError('Revisa los campos marcados.');
    setOcupado(true); setError('');
    const marcha = enMarcha === 'SI';
    try {
      alCrear(await api.createProcess({ clienteId: cliente.id, esquema, tipo, normas: aLista(normas), remota, limiteEn: limite || null, cotizacionId: q?.id ?? null,
        ...marcha && { paso: pasoActual, pasoDesde: desde, iniciadoEn: inicio, fase1En: !vigilancia && conAuditoria && fase1 || null, fase2En: conAuditoria && fase2 || null, fase2Fin: conAuditoria && fase2Fin || null } }));
    } catch (x) { setError(errorText(x)); setOcupado(false); }
  }

  return <Drawer wide onClose={alCerrar} title={q ? 'Abrir proceso' : 'Nuevo proceso'} subtitle={q ? `Desde la cotización ${q.numero}` : 'Uno por empresa y acreditadora, con todas sus normas.'}>
    <form className="client-form" onSubmit={crear} noValidate>
      {q && <section className="ficha-titular" aria-label="Cliente"><h3 className="titular">{q.cliente.razonSocial}</h3>
        <p>Pasan al proceso los archivos guardados en la cotización. Si más adelante agregas otro allí, también llegará.</p></section>}
      {!q && <BuscadorCliente value={cliente as ClientSummary | null} onChange={setCliente} obligatorio error={intentado && !cliente ? 'Elige la empresa de la lista de coincidencias.' : undefined} />}
      {opciones && acreditadora && <>
        <div className="form-grid alinear-inicio">
          <Campo etiqueta="Acreditadora" obligatorio>{a => <select {...a} value={esquema} onChange={e => elegirEsquema(e.target.value)}>{opciones.esquemas.map(e => <option key={e.codigo} value={e.codigo}>{e.nombre}</option>)}</select>}</Campo>
          <Campo etiqueta="Tipo de proceso" obligatorio ayuda={esquema !== 'SAE' ? 'Las vigilancias con India se agregarán cuando se confirme su recorrido.' : vigilancia ? 'Termina con la carta de continuidad, sin certificado nuevo.' : undefined}>
            {a => <select {...a} value={tipo} onChange={e => { setTipo(e.target.value as ProcessType); setPaso(''); }}>{!recorrido && <option value={tipo}>Vigilancia</option>}{acreditadora.tipos.map(t => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}</select>}</Campo>
        </div>
        {q && opciones.esquemas.length > 1 && <p className="field-help">Esta cotización puede abrir un proceso por acreditadora: abre este y después el otro.</p>}
        {q && !TIPO_DE_SERVICIO[q.tipoServicio] && <p className="field-help">Se cotizó una ampliación: elige si se atiende en una certificación, una vigilancia o una renovación.</p>}
        {recorrido && <><CampoNormas esquema={acreditadora} valor={normas} alCambiar={setNormas} error={intentado && !Object.keys(normas).length ? 'Elige al menos una norma.' : undefined} />
        {cliente && ultimos.length > 0 && <p className="field-help">Certificados vigentes con {acreditadora.nombre}: {ultimos.map(c => `${c.designacion}, vence el ${day(c.expiracion)}`).join('; ')}.</p>}
        {cliente && tipo !== 'INICIAL' && !ultimos.length && <p className="field-help">La empresa no tiene certificados vigentes con {acreditadora.nombre} en IQC Core: elige las normas y escribe la fecha límite a mano.</p>}
        {tipo !== 'INICIAL' && <div className="form-grid"><Campo etiqueta={vigilancia ? 'Límite de la vigilancia' : 'Vencimiento del certificado actual'} ayuda={limite && ultimos.length ? 'Sale del certificado vigente.' : undefined}>
          {a => <input {...a} type="date" value={limite} onChange={e => setLimite(e.target.value)} />}</Campo></div>}
        {conAuditoria && <label className="check-row"><input type="checkbox" checked={remota} onChange={e => setRemota(e.target.checked)} /> La auditoría es remota (pide además las pruebas técnicas)</label>}

        {!q && <Segmentado etiqueta="¿Ya está en marcha?" valor={enMarcha} opciones={[{ valor: 'NO', etiqueta: 'No, empieza ahora' }, { valor: 'SI', etiqueta: 'Sí, va en un paso posterior' }]} onChange={setEnMarcha} />}
        {enMarcha === 'SI' && <Seccion titulo="En qué punto está" ayuda={`${q ? 'La solicitud ya se atendió al cotizar. ' : ''}Los pasos anteriores quedan hechos. Sus documentos siguen pendientes hasta que los marques.`}>
          <div className="form-grid three alinear-inicio">
            <label>Paso actual<select value={pasoActual} onChange={e => setPaso(e.target.value)}>{recorrido.pasos.map((p, i) => <option key={p.codigo} value={p.codigo}>{i + 1}. {p.nombre}</option>)}</select></label>
            <label>En ese paso desde<input type="date" max={hoy} value={desde} onChange={e => setDesde(e.target.value || hoy)} /></label>
            <Campo etiqueta="Inicio del proceso" ayuda="Solo cuentan los certificados emitidos desde esta fecha.">{a => <input {...a} type="date" max={hoy} value={inicio} onChange={e => setInicio(e.target.value || hoy)} />}</Campo>
          </div>
          {conAuditoria && (!q || posicion > 1) && <div className="form-grid three">
            {!vigilancia && <label>Fecha de la fase 1<input type="date" value={fase1} onChange={e => setFase1(e.target.value)} /></label>}
            <label>{vigilancia ? 'Auditoría, primer día' : 'Fase 2, primer día'}<input type="date" value={fase2} onChange={e => setFase2(e.target.value)} /></label>
            <label>{vigilancia ? 'Auditoría, último día' : 'Fase 2, último día'}<input type="date" min={fase2} value={fase2Fin} onChange={e => setFase2Fin(e.target.value)} /></label>
          </div>}
        </Seccion>}</>}
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton><Boton type="submit" cargando={ocupado} disabled={!recorrido}>Abrir proceso</Boton></div>
    </form>
  </Drawer>;
}

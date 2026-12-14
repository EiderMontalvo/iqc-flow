import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Ban, BadgeCheck, Check, ChevronRight, Copy, ExternalLink, FileText, FilterX, Globe2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { Icono } from '../../lib/iconos';
import { Seccion } from '../../components/ui/Seccion';
import { useVistaPreviaEnVivo } from '../../lib/useVistaPreviaEnVivo';
import { FilaCifras, TarjetaCifra } from '../../components/cifras/TarjetaCifra';
import { VistaPdf, type FuentePdf } from '../../components/pdf/VistaPdf';
import { ElegirPdf } from '../../components/pdf/ElegirPdf';
import { api, type Brand, type DocumentType, type Page, type PdfReading, type PersonalCertificate, type PersonalState, type PersonalSummary, type RegistrationMode, type Tools } from '../../lib/api';
import { ModeTabs, PdfReader } from '../../components/RegistrationModes';
import { day, errorText, isoDay } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { Pagination } from '../../components/Pagination';
import { SearchField } from '../../components/SearchField';
import { Boton } from '../../components/ui/Boton';
import { ErrorCampo, Obligatorio, correoValido, enfocarPrimerError, vacio } from '../../components/ui/Validacion';
import { errorDocumento, errorNombre, errorTelefono, limpiarAnio, limpiarCodigo, limpiarDocumento, limpiarTelefono, nombreEnTitulo, normaConFamilia } from '../../lib/sanitizar';

const stateNames: Record<PersonalState, string> = { EMITIDO: 'Emitido', ANULADO: 'Anulado' };
const MODALIDADES = ['Presencial', 'Virtual', 'En línea', 'Semipresencial', 'In company'];

/** «27701» + «2025» → «ISO 27701:2025»; si ya trae la familia (ISO, NTP…) se deja tal cual */
export function normaPersonal(ref: string | null | undefined, anio: string | null | undefined) {
  if (!ref) return '';
  const base = /^\d/.test(ref.trim()) ? `ISO ${ref.trim()}` : ref.trim();
  return anio ? `${base}:${anio}` : base;
}

function PersonalTag({ estado }: { estado: PersonalState }) {
  return <span className={`cert-tag ${estado === 'EMITIDO' ? 'vigente' : 'cancelado'}`}>{stateNames[estado]}</span>;
}

type Datos = { curso: string; normaReferencia: string; normaAnio: string; subtitulo: string; descripcion: string; duracionHoras: string; modalidad: string; fechaInicio: string; fechaFin: string; fechaEmision: string; entrenador: string };
const datosVacios = (): Datos => ({ curso: '', normaReferencia: '', normaAnio: '', subtitulo: '', descripcion: '', duracionHoras: '', modalidad: 'Virtual', fechaInicio: '', fechaFin: '', fechaEmision: isoDay(new Date()), entrenador: '' });
const datosDe = (c: PersonalCertificate): Datos => ({ curso: c.curso, normaReferencia: c.normaReferencia || '', normaAnio: c.normaAnio || '', subtitulo: c.subtitulo || '', descripcion: c.descripcion || '', duracionHoras: c.duracionHoras == null ? '' : String(c.duracionHoras), modalidad: c.modalidad || '', fechaInicio: c.fechaInicio || '', fechaFin: c.fechaFin || '', fechaEmision: c.fechaEmision, entrenador: c.entrenador || '' });
const payload = (d: Datos) => ({
  curso: d.curso.trim(), normaReferencia: d.normaReferencia.trim() || null, normaAnio: d.normaAnio.trim() || null, subtitulo: d.subtitulo.trim() || null,
  descripcion: d.descripcion.trim() || null, duracionHoras: d.duracionHoras ? Number(d.duracionHoras) : null, modalidad: d.modalidad.trim() || null,
  fechaInicio: d.fechaInicio || null, fechaFin: d.fechaFin || null, fechaEmision: d.fechaEmision, entrenador: d.entrenador.trim() || null,
});

/** Errores de los datos del curso: curso y emisión obligatorios; año de 4 dígitos, horas positivas y fin no antes del inicio */
function erroresCurso(d: Datos, completo = false): Record<string, string> {
  const e: Record<string, string> = {};
  if (vacio(d.curso)) e.curso = 'Escribe el sistema de gestión del curso.';
  // El número de la norma va en «Norma»; aquí va el nombre del sistema, como en el certificado original
  else if (/^\s*(ISO|NTP)[\s/-]*(IEC)?[\s-]*\d/i.test(d.curso)) e.curso = 'Aquí va el sistema de gestión (p. ej. «Sistema de Gestión de la Calidad»), no el número de la norma: ese va en «Norma».';
  // Desde plantilla el PDF se dibuja con estos datos: si faltan, el certificado sale con huecos (la API tampoco lo genera)
  if (completo) {
    if (vacio(d.normaReferencia)) e.normaReferencia = 'Elige la norma: sale en el certificado.';
    if (vacio(d.normaAnio)) e.normaAnio = 'Indica el año de la norma.';
    if (!d.duracionHoras) e.duracionHoras = 'Indica las horas del curso.';
    if (vacio(d.modalidad)) e.modalidad = 'Elige la modalidad.';
    if (!d.fechaInicio) e.fechaInicio = 'Indica la fecha de inicio.';
    if (!d.fechaFin) e.fechaFin = 'Indica la fecha de fin.';
    if (vacio(d.entrenador)) e.entrenador = 'Escribe el nombre del entrenador.';
  }
  if (d.normaAnio.trim() && !/^\d{4}$/.test(d.normaAnio.trim())) e.normaAnio = 'El año tiene 4 dígitos, por ejemplo 2016.';
  else if (d.normaAnio && (Number(d.normaAnio) < 1947 || Number(d.normaAnio) > new Date().getFullYear() + 1)) e.normaAnio = 'Revisa el año de la norma.';
  if (d.duracionHoras && !(Number(d.duracionHoras) > 0)) e.duracionHoras = 'Las horas deben ser mayores que 0.';
  if (d.fechaInicio && d.fechaFin && d.fechaFin < d.fechaInicio) e.fechaFin = 'El fin no puede ser antes del inicio.';
  if (!d.fechaEmision) e.fechaEmision = 'Indica la fecha de emisión.';
  return e;
}

const OTRA_NORMA = '__otra';

/** normas: las del catálogo («ISO 37001»…). La norma se elige de la lista para no escribirla mal; «Otra norma» abre un campo */
/** completo: modo «Desde plantilla», donde los datos que imprime la plantilla son obligatorios */
function CourseFields({ value, onChange, normas, completo, errores = {} }: { value: Datos; onChange: (d: Datos) => void; normas: string[]; completo?: boolean; errores?: Record<string, string> }) {
  const ob = completo ? <Obligatorio /> : null;
  const set = (k: keyof Datos) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const [otra, setOtra] = useState(false);
  // La que ya tiene el certificado (p. ej. ISO 27701, que no está en el catálogo) también aparece en la lista
  const opciones = [...new Set([...normas, ...(value.normaReferencia && !otra ? [value.normaReferencia] : [])])];
  // Cada fila se llena de lado a lado: curso, norma con su año, duración, fechas, entrenador y descripción
  return <div className="campos">
    <label>Curso (sistema de gestión)<Obligatorio /><input required aria-invalid={!!errores.curso} maxLength={255} value={value.curso} onChange={set('curso')} placeholder="Ej.: Sistema de Gestión de la Calidad" /><ErrorCampo mensaje={errores.curso} /></label>
    <div className="form-grid largo-corto">
      <div className="campos">
        <label>Norma de referencia{ob}<select aria-invalid={!!errores.normaReferencia} value={otra ? OTRA_NORMA : value.normaReferencia} onChange={e => {
          const v = e.target.value; setOtra(v === OTRA_NORMA); onChange({ ...value, normaReferencia: v === OTRA_NORMA ? '' : v }); }}>
          <option value="">Sin norma</option>
          {opciones.map(n => <option key={n} value={n}>{n}</option>)}
          <option value={OTRA_NORMA}>Otra norma…</option></select><ErrorCampo mensaje={errores.normaReferencia} /></label>
        {otra && <label>Otra norma<input maxLength={120} value={value.normaReferencia} placeholder="ISO 27701" autoFocus
          onChange={set('normaReferencia')} onBlur={() => onChange({ ...value, normaReferencia: normaConFamilia(value.normaReferencia) })} /></label>}
      </div>
      <label>Año de la norma{ob}<input inputMode="numeric" aria-invalid={!!errores.normaAnio} maxLength={4} value={value.normaAnio} onChange={e => onChange({ ...value, normaAnio: limpiarAnio(e.target.value) })} placeholder="2016" /><ErrorCampo mensaje={errores.normaAnio} /></label>
    </div>
    <label>Línea de relación (opcional)<input maxLength={255} value={value.subtitulo} onChange={set('subtitulo')} placeholder="Ej.: En relación con la NTP-ISO/IEC 27701:2026" /></label>
    <div className="form-grid corto-largo">
      <label>Horas{ob}<input type="number" min="0.5" step="0.5" aria-invalid={!!errores.duracionHoras} value={value.duracionHoras} onChange={set('duracionHoras')} /><ErrorCampo mensaje={errores.duracionHoras} /></label>
      <label>Modalidad{ob}<select aria-invalid={!!errores.modalidad} value={value.modalidad} onChange={set('modalidad')}>
        <option value="">Sin indicar</option>
        {[...MODALIDADES, ...(value.modalidad && !MODALIDADES.includes(value.modalidad) ? [value.modalidad] : [])].map(m => <option key={m} value={m}>{m}</option>)}</select><ErrorCampo mensaje={errores.modalidad} /></label>
    </div>
    <div className="form-grid fechas">
      <label>Inicio{ob}<input type="date" aria-invalid={!!errores.fechaInicio} value={value.fechaInicio} onChange={set('fechaInicio')} /><ErrorCampo mensaje={errores.fechaInicio} /></label>
      <label>Fin{ob}<input type="date" aria-invalid={!!errores.fechaFin} value={value.fechaFin} min={value.fechaInicio || undefined} onChange={set('fechaFin')} /><ErrorCampo mensaje={errores.fechaFin} /></label>
      <label>Emisión<Obligatorio /><input type="date" required aria-invalid={!!errores.fechaEmision} value={value.fechaEmision} onChange={set('fechaEmision')} /><ErrorCampo mensaje={errores.fechaEmision} /></label>
    </div>
    <label>Entrenador{ob}<input aria-invalid={!!errores.entrenador} maxLength={255} value={value.entrenador} onChange={set('entrenador')} /><ErrorCampo mensaje={errores.entrenador} /></label>
    <label>Descripción<textarea rows={3} maxLength={4000} value={value.descripcion} onChange={set('descripcion')}
      placeholder={'Curso de interpretación y auditor líder\nEste curso proporciona capacitación sobre la interpretación y aplicación\nde los requisitos de la norma ISO 9001:2015 (QMS).'} />
      <span className="field-help">Primera línea: el tipo de curso. Las siguientes: el texto de abajo, una línea por renglón.</span></label>
  </div>;
}

function RegisterPersonal({ types, brands, tools, normas, onClose, onDone }: { types: Record<string, DocumentType[]>; brands: Brand[]; tools: Tools | null; normas: string[]; onClose: () => void; onDone: (c: PersonalCertificate) => void }) {
  const modes = tools?.modosPersonal ?? ['MANUAL'];
  const [mode, setMode] = useState<RegistrationMode>(modes[0] ?? 'MANUAL'), [readId, setReadId] = useState<string | null>(null), [formKey, setFormKey] = useState(0);
  const countries = Object.keys(types);
  const [pais, setPais] = useState(countries[0] || 'PE'), [tipo, setTipo] = useState(''), [numero, setNumero] = useState('');
  const [nombres, setNombres] = useState(''), [correo, setCorreo] = useState(''), [telefono, setTelefono] = useState('');
  const [known, setKnown] = useState(false), [codigo, setCodigo] = useState(''), [datos, setDatos] = useState<Datos>(datosVacios);
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState('');
  // Vista previa: el PDF leído (automatizado), el soltado para leer y lo que hace el lector
  const [archivoLeido, setArchivoLeido] = useState<File | null>(null), [archivoLectura, setArchivoLectura] = useState<File | null>(null), [leyendo, setLeyendo] = useState('');
  const tiposPais = types[pais] || [];
  // Con el modo plantilla, el certificado se dibuja mientras se escribe (la API acepta todo vacío: lo que falta sale con guion)
  const borrador = { codigoPais: pais, tipoDocumento: tipo, numeroDocumento: numero.trim(), nombres: nombres.trim(), codigo: codigo.trim(),
    ...payload(datos), fechaEmision: datos.fechaEmision || null };
  const enVivo = useVistaPreviaEnVivo('/certificados-personales/vista-previa-borrador', borrador, mode === 'PLANTILLA');
  useEffect(() => { setTipo(t => tiposPais.some(x => x.codigo === t) ? t : tiposPais[0]?.codigo || ''); }, [pais]); // eslint-disable-line react-hooks/exhaustive-deps
  function applyReading(r: PdfReading, documentoId: string, archivo: File) {
    setReadId(documentoId); setArchivoLeido(archivo);
    const p = r.personal;
    if (!p) return;
    const paisCodigo = /^IQC\/([A-Z]{2})\//.exec(p.codigo || '')?.[1];
    if (paisCodigo && types[paisCodigo]) setPais(paisCodigo);
    if (p.tipoDocumento) setTipo(p.tipoDocumento);
    if (p.numeroDocumento) setNumero(p.numeroDocumento);
    if (p.nombres) setNombres(p.nombres);
    if (p.codigo) setCodigo(p.codigo);
    setDatos(d => ({ ...d, curso: p.curso || d.curso, normaReferencia: p.normaReferencia || d.normaReferencia, normaAnio: p.normaAnio || d.normaAnio,
      subtitulo: p.subtitulo || d.subtitulo, descripcion: p.descripcion || d.descripcion, duracionHoras: p.duracionHoras != null ? String(p.duracionHoras) : d.duracionHoras,
      modalidad: p.modalidad || d.modalidad, fechaInicio: p.fechaInicio || d.fechaInicio, fechaFin: p.fechaFin || d.fechaFin, fechaEmision: p.fechaEmision || d.fechaEmision,
      entrenador: p.entrenador || d.entrenador }));
    setFormKey(k => k + 1);
  }
  const tipoDoc = tiposPais.find(t => t.codigo === tipo), ayuda = tipoDoc?.ayuda;
  // Código ya usado por otro certificado: se avisa en el campo antes de enviar (la API también lo rechaza)
  const [codigoUsado, setCodigoUsado] = useState<string | null>(null);
  useEffect(() => {
    const c = codigo.trim(); setCodigoUsado(null);
    if (c.length < 4) return;
    let vigente = true;
    const t = window.setTimeout(() => api.personalCertificates(new URLSearchParams({ texto: c, tamano: '5' })).then(r => {
      const igual = r.contenido.find(x => x.codigo.toUpperCase() === c);
      if (vigente && igual) setCodigoUsado(igual.persona?.nombres || 'otra persona');
    }).catch(() => {}), 400);
    return () => { vigente = false; window.clearTimeout(t); };
  }, [codigo]);
  /** Primero en IQC Core (persona ya registrada); si no está y es un DNI de Perú, se completa el nombre con SUNAT */
  async function lookup() {
    if (!numero.trim() || !tipo) return;
    try { const p = await api.personByDocument(pais, tipo, numero.trim()); setNombres(p.nombres); setCorreo(p.correo || ''); setTelefono(p.telefono || ''); setKnown(true); return; }
    catch { setKnown(false); }
    if (pais === 'PE' && tipo === 'DNI' && /^\d{8}$/.test(numero.trim()) && !nombres.trim()) {
      try { const d = await api.padronDni(numero.trim()); setNombres(nombreEnTitulo(d.nombreCompleto)); } catch { /* se escribe a mano */ }
    }
  }
  const [intentado, setIntentado] = useState(false);
  /** Errores del formulario completo; se muestran desde el primer intento de enviar y se actualizan al corregir */
  function erroresRegistro(): Record<string, string> {
    const e: Record<string, string> = {};
    const doc = errorDocumento(numero, tipoDoc?.patron, ayuda); if (doc) e.numero = doc;
    const nom = errorNombre(nombres); if (nom) e.nombres = nom;
    if (correo.trim() && !correoValido(correo)) e.correo = 'Revisa el correo, por ejemplo ana@empresa.com.';
    const tel = errorTelefono(telefono); if (tel) e.telefono = tel;
    if (vacio(codigo)) e.codigo = 'Escribe el código del certificado.';
    else if (!/^[A-Z0-9][A-Z0-9/._-]{3,63}$/.test(codigo.trim())) e.codigo = 'Usa el formato del código, por ejemplo IQC/PE/ABM6400.';
    else if (codigoUsado) e.codigo = `Ese código ya es de ${codigoUsado}. Cada certificado lleva un código distinto.`;
    return { ...e, ...erroresCurso(datos, mode === 'PLANTILLA') };
  }
  const errores = intentado ? erroresRegistro() : {};
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setIntentado(true);
    if (Object.keys(erroresRegistro()).length) { setError('Revisa los campos marcados en rojo.'); enfocarPrimerError(event.currentTarget); return; }
    try {
      let documentoPdfId: string | undefined = mode === 'AUTOMATIZADO' && readId ? readId : undefined;
      if (!documentoPdfId && file && mode !== 'PLANTILLA') { setBusy('Subiendo PDF…'); documentoPdfId = (await api.uploadDocument('CERTIFICADO_PDF', file)).id; }
      setBusy('Registrando…');
      const creado = await api.registerPersonal({ persona: { codigoPais: pais, tipoDocumento: tipo, numeroDocumento: numero.trim(), nombres: nombreEnTitulo(nombres), correo: correo.trim() || null, telefono: telefono.trim() || null },
        codigo: codigo.trim(), datos: payload(datos), ...(documentoPdfId ? { documentoPdfId } : {}) });
      if (mode !== 'PLANTILLA') return onDone(creado);
      setBusy('Generando el PDF con la plantilla…');
      try { onDone(await api.generatePersonalPdf(creado.id)); }
      catch (e) { setError(`El certificado se registró, pero el PDF no se generó: ${errorText(e)} Ciérralo y genera el PDF desde su ficha.`); }
    } catch (e) { setError(errorText(e)); } finally { setBusy(''); }
  }
  const brandName = (code: string) => brands.find(b => b.codigoPais === code)?.nombre || code;
  const archivoVista = mode === 'AUTOMATIZADO' ? archivoLeido : mode === 'MANUAL' ? file : null;
  const vista = mode === 'PLANTILLA'
    ? <VistaPdf fuente={!enVivo.error && enVivo.archivo ? { tipo: 'archivo', archivo: enVivo.archivo } : null} titulo="Vista previa del certificado" ocupado={enVivo.ocupado ? 'Dibujando…' : undefined}
        vacio={enVivo.error || 'Empieza a llenar el formulario y aquí verás el certificado con la plantilla de IQC.'} />
    : <VistaPdf fuente={archivoVista ? { tipo: 'archivo', archivo: archivoVista } : null} ocupado={leyendo}
        alElegir={f => mode === 'AUTOMATIZADO' ? setArchivoLectura(f) : setFile(f)} />;
  return <Drawer onClose={onClose} title="Registrar certificado personal" subtitle="Curso o competencia de una persona" vista={vista}>
    <form className="client-form" onSubmit={submit} noValidate>
      <ModeTabs modes={modes} value={mode} onChange={m => { setMode(m); setReadId(null); setArchivoLeido(null); }} />
      {mode === 'AUTOMATIZADO' && <PdfReader tipo="PERSONAL" onRead={applyReading} archivoExterno={archivoLectura} alOcupado={setLeyendo} />}
      <Seccion key={formKey} titulo="Persona"><div className="form-grid three">
        <label>País<select value={pais} onChange={e => { setPais(e.target.value); setKnown(false); }}>{countries.map(c => <option key={c} value={c}>{brandName(c)}</option>)}</select></label>
        <label>Documento<select value={tipo} onChange={e => { setTipo(e.target.value); setKnown(false); }}>{tiposPais.map(t => <option key={t.codigo} value={t.codigo}>{t.etiqueta}</option>)}</select></label>
        <label>Número<Obligatorio /><input required aria-invalid={!!errores.numero} inputMode={tipoDoc?.patron?.startsWith('[0-9]') ? 'numeric' : undefined} value={numero}
          onChange={e => { setNumero(limpiarDocumento(e.target.value, tipoDoc?.patron)); setKnown(false); }} onBlur={lookup} autoComplete="off" />{errores.numero ? <ErrorCampo mensaje={errores.numero} /> : ayuda && <span className="field-help">{ayuda}</span>}</label>
        <label className="full">Nombres y apellidos<Obligatorio /><input required aria-invalid={!!errores.nombres} maxLength={120} value={nombres} onChange={e => setNombres(e.target.value)} onBlur={() => setNombres(nombreEnTitulo(nombres))} autoComplete="off" /><ErrorCampo mensaje={errores.nombres} />{known && <span className="field-help"><Check size={14} aria-hidden /> Persona ya registrada: se usarán sus datos y se actualizarán si los cambias.</span>}</label>
        <label className="span-2c">Correo (opcional)<input type="email" aria-invalid={!!errores.correo} maxLength={255} value={correo} onChange={e => setCorreo(e.target.value.trim())} autoComplete="off" /><ErrorCampo mensaje={errores.correo} /></label>
        <label>Teléfono (opcional)<input type="tel" aria-invalid={!!errores.telefono} maxLength={20} value={telefono} onChange={e => setTelefono(limpiarTelefono(e.target.value))} autoComplete="off" /><ErrorCampo mensaje={errores.telefono} /></label>
      </div></Seccion>
      <Seccion titulo="Certificado">
        <div className="form-grid"><label className={mode === 'PLANTILLA' ? 'full' : undefined}>Código<Obligatorio /><input required aria-invalid={!!errores.codigo} maxLength={64} className="mono" value={codigo} onChange={e => setCodigo(limpiarCodigo(e.target.value))} placeholder="IQC/PE/ABM6400" spellCheck={false} autoComplete="off" />
          {errores.codigo ? <ErrorCampo mensaje={errores.codigo} /> : codigoUsado && <ErrorCampo mensaje={`Ese código ya es de ${codigoUsado}.`} />}</label>
          {mode === 'MANUAL' && (file ? <p className="pdf-adjunto viendo"><FileText size={14} aria-hidden /><span>{file.name}</span></p>
            : <ElegirPdf alElegir={setFile} />)}
          {mode === 'AUTOMATIZADO' && <p className="field-help">{readId ? 'Se adjuntará el PDF leído (a la derecha).' : 'Elige o arrastra el PDF para leerlo.'}</p>}
</div>
        <CourseFields value={datos} onChange={setDatos} normas={normas} completo={mode === 'PLANTILLA'} errores={errores} />
      </Seccion>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions"><Boton type="button" variante="secundario" onClick={onClose}>Cancelar</Boton><Boton type="submit" variante="primario" disabled={!!busy}>{busy || 'Registrar certificado'}</Boton></div>
    </form>
  </Drawer>;
}

/** inicial: la fila de la lista; la ficha se muestra con ella al instante y se actualiza con la respuesta de la API */
function PersonalDetail({ id, inicial, brands, normas, canManage, canGeneratePdf, onClose, onChanged }: { id: string; inicial?: PersonalCertificate; brands: Brand[]; normas: string[]; canManage: boolean; canGeneratePdf: boolean; onClose: () => void; onChanged: () => void }) {
  const [cert, setCert] = useState<PersonalCertificate | null>(inicial ?? null), [mode, setMode] = useState<'view' | 'edit' | 'void' | 'delete'>('view'), [porError, setPorError] = useState<boolean | null>(null);
  const [datos, setDatos] = useState<Datos>(() => inicial ? datosDe(inicial) : datosVacios()), [reason, setReason] = useState(''), [file, setFile] = useState<File | null>(null);
  const elegirReemplazo = useRef<HTMLInputElement>(null);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const erroresCorreccion = () => ({ ...erroresCurso(datos), ...(vacio(reason) ? { motivo: 'falta' } : {}) });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState(''), [copied, setCopied] = useState(false);
  const load = () => api.personalCertificate(id).then(c => { setCert(c); setDatos(datosDe(c)); }).catch(e => setError(errorText(e)));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  async function run(action: () => Promise<PersonalCertificate>, ok: string) {
    setBusy(true); setError(''); setNotice('');
    try { const c = await action(); setCert(c); setDatos(datosDe(c)); setMode('view'); setReason(''); setFile(null); setNotice(ok); onChanged(); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }
  const brandName = (code: string) => brands.find(b => b.codigoPais === code)?.nombre || code;
  // La vista previa muestra el PDF nuevo elegido antes de subirlo; si no, el vigente
  const fuente: FuentePdf | null = file ? { tipo: 'archivo', archivo: file } : cert?.documentoPdfId ? { tipo: 'documento', id: cert.documentoPdfId, nombre: `${cert.codigo}.pdf` }
    : cert?.urlDocumentoLegado ? { tipo: 'enlace', url: cert.urlDocumentoLegado, nombre: `${cert.codigo}.pdf` } : null;
  const vista = cert ? <VistaPdf fuente={fuente} titulo={file ? 'PDF nuevo, aún sin subir' : 'PDF del certificado'} vacio="Este certificado no tiene PDF." /> : undefined;
  return <Drawer onClose={onClose} vista={vista} title={<span className="mono">{cert?.codigo || 'Cargando…'}</span>} subtitle={cert ? <>{cert.curso}</> : undefined}>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-success" role="status"><Check size={14} aria-hidden /> {notice}</p>}
    {!cert ? <div className="skeleton-rows" aria-hidden="true"><span /><span /></div> : <div className="detail-body ficha">
      <section className="ficha-titular" aria-label="Persona">
        <div className="ficha-estado"><PersonalTag estado={cert.estado} /><span>{cert.persona ? brandName(cert.persona.codigoPais) : ''}</span>
          {cert.motivoAnulacion && <span>Motivo: {cert.motivoAnulacion}</span>}
          {cert.estado === 'ANULADO' && <span>{cert.anuladoPorError ? 'Error de registro: no se muestra en la consulta pública' : 'La consulta pública lo muestra como anulado'}</span>}</div>
        {cert.persona && <><h3 className="titular">{cert.persona.nombres}</h3>
          <p>{[`${cert.persona.tipoDocumento} ${cert.persona.numeroDocumento}`, cert.persona.correo, cert.persona.telefono].filter(Boolean).join(' · ')}</p></>}
      </section>
      {mode === 'edit' ? <form className="client-form" noValidate onSubmit={e => {
        e.preventDefault(); setCorrigiendo(true);
        if (Object.keys(erroresCorreccion()).length) { enfocarPrimerError(e.currentTarget); return; }
        run(() => api.correctPersonal(cert.id, { datos: payload(datos), motivo: reason.trim(), version: cert.version }), 'Datos corregidos.'); }}>
        <p className="field-help">Corrige los datos mirando el PDF de la derecha.</p>
        <CourseFields value={datos} onChange={setDatos} normas={normas} errores={corrigiendo ? erroresCorreccion() : {}} />
        <label>Motivo de la corrección<Obligatorio /><input required aria-invalid={corrigiendo && vacio(reason)} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="Queda en la bitácora" />
          <ErrorCampo mensaje={corrigiendo && vacio(reason) ? 'Escribe el motivo: queda en la bitácora.' : undefined} /></label>
        <div className="form-actions"><Boton type="button" variante="secundario" onClick={() => { setMode('view'); setDatos(datosDe(cert)); }}>Cancelar</Boton><Boton type="submit" variante="primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar corrección'}</Boton></div>
      </form> : <>
        <dl className="ficha-datos">
          <div className="span-2"><dt>Curso</dt><dd>{cert.curso}{cert.subtitulo ? ` — ${cert.subtitulo}` : ''}</dd></div>
          <div><dt>Norma</dt><dd>{normaPersonal(cert.normaReferencia, cert.normaAnio) || '—'}</dd></div>
          <div><dt>Horas · modalidad</dt><dd>{[cert.duracionHoras != null ? `${cert.duracionHoras} h` : null, cert.modalidad].filter(Boolean).join(' · ') || '—'}</dd></div>
          <div><dt>Fechas del curso</dt><dd className="tabular">{cert.fechaInicio ? `${day(cert.fechaInicio)} – ${day(cert.fechaFin)}` : '—'}</dd></div>
          <div><dt>Emisión</dt><dd className="tabular">{day(cert.fechaEmision)}</dd></div>
          <div className="span-2"><dt>Entrenador</dt><dd>{cert.entrenador || '—'}</dd></div>
        </dl>
        {cert.descripcion && <section className="ficha-seccion"><h3>Descripción</h3><p className="detail-notes">{cert.descripcion}</p></section>}
        <section className="ficha-seccion"><h3>Consulta pública</h3>
          <a className="ficha-enlace mono" href={cert.urlConsulta} target="_blank" rel="noreferrer">{cert.urlConsulta.replace(/^https?:\/\//, '')} <ExternalLink size={12} aria-hidden /></a>
          <div className="qr-actions"><Boton type="button" variante="secundario" pequeno onClick={async () => { try { await navigator.clipboard.writeText(cert.urlConsulta); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { setNotice(cert.urlConsulta); } }}>{copied ? <><Check size={14} aria-hidden /> Copiado</> : <><Copy size={14} aria-hidden /> Copiar enlace</>}</Boton></div>
        </section>
        {canManage && cert.estado === 'EMITIDO' && <section className="ficha-seccion"><h3>Documento PDF</h3>
          <div className="acciones-pdf">
            <input ref={elegirReemplazo} type="file" accept="application/pdf" className="sr-only" onChange={e => setFile(e.target.files?.[0] || null)} />
            {canGeneratePdf && !file && <Boton variante="secundario" pequeno icono={FileText} cargando={busy} onClick={() => run(() => api.generatePersonalPdf(cert.id), 'PDF generado con la plantilla.')}>{cert.tienePdf ? 'Regenerar PDF con la plantilla' : 'Generar PDF con la plantilla'}</Boton>}
            {!file && <Boton variante="secundario" pequeno icono={Upload} onClick={() => elegirReemplazo.current?.click()}>Reemplazar por otro PDF</Boton>}
            {file && <>
              <span className="field-help">{file.name}: revísalo a la derecha antes de subirlo.</span>
              <Boton variante="secundario" pequeno onClick={() => { setFile(null); if (elegirReemplazo.current) elegirReemplazo.current.value = ''; }}>Cancelar</Boton>
              <Boton variante="primario" pequeno icono={Upload} cargando={busy} onClick={() => run(async () => { const doc = await api.uploadDocument('CERTIFICADO_PDF', file); return api.setPersonalPdf(cert.id, { documentoId: doc.id, version: cert.version }); }, 'PDF actualizado.')}>Subir este PDF</Boton>
            </>}
          </div>
        </section>}
        {mode === 'void' && <form className="task-action-form" onSubmit={e => { e.preventDefault(); if (porError === null) return;
          run(() => api.voidPersonal(cert.id, { motivo: reason.trim(), version: cert.version, porError }),
            porError ? 'Certificado anulado por error de registro: ya no se muestra en la consulta pública. Puedes eliminarlo.' : 'Certificado anulado: la consulta pública lo muestra como anulado.'); }}>
          <h3>Anular certificado</h3>
          {/* Dos casos distintos (ADR-054): un error de registro nunca debió existir; uno entregado debe seguir constando como anulado */}
          <fieldset className="anulacion-tipo"><legend>¿Por qué se anula?</legend>
            <label><input type="radio" name="tipo-anulacion" required checked={porError === true} onChange={() => setPorError(true)} />
              <span><strong>Error de registro</strong> — se llenó mal o se emitió por equivocación y no se entregó. Se quita de la consulta pública y se podrá eliminar.</span></label>
            <label><input type="radio" name="tipo-anulacion" checked={porError === false} onChange={() => setPorError(false)} />
              <span><strong>Anulación de un certificado entregado</strong> — la persona ya lo tiene. La consulta pública lo seguirá mostrando como anulado para que nadie lo use.</span></label>
          </fieldset>
          <label>Motivo<input required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ej.: emitido por error" /></label>
          <div className="form-actions"><Boton type="button" variante="secundario" onClick={() => setMode('view')}>Volver</Boton><Boton type="submit" variante="peligro" disabled={busy}>Confirmar anulación</Boton></div>
        </form>}
        {canManage && cert.estado === 'ANULADO' && cert.anuladoPorError && mode === 'view' && <div className="form-actions">
          <Boton variante="peligro" onClick={() => setMode('delete')}><Trash2 size={16} aria-hidden /> Eliminar certificado</Boton>
        </div>}
        {mode === 'delete' && <div className="task-action-form" role="alert">
          <h3>¿Eliminar {cert.codigo}?</h3>
          <p>Se borra del panel y de la consulta pública. Queda registrado en la bitácora quién lo eliminó. No se puede deshacer.</p>
          <div className="form-actions"><Boton type="button" variante="secundario" onClick={() => setMode('view')}>Volver</Boton>
            <Boton variante="peligro" disabled={busy} onClick={async () => { setBusy(true); setError('');
              try { await api.deletePersonal(cert.id, cert.version); onChanged(); onClose(); } catch (e) { setError(errorText(e)); setBusy(false); } }}>Sí, eliminar</Boton></div>
        </div>}
        {canManage && cert.estado === 'EMITIDO' && mode === 'view' && <div className="form-actions">
          <Boton variante="secundario" onClick={() => { setReason(''); setPorError(null); setMode('void'); }}><Ban size={16} aria-hidden /> Anular</Boton>
          <Boton variante="primario" onClick={() => { setReason(''); setMode('edit'); }}><Pencil size={16} aria-hidden /> Corregir datos</Boton>
        </div>}
      </>}
    </div>}
  </Drawer>;
}

export function PersonalCertificates({ canManage, initialCountry = '' }: { canManage: boolean; initialCountry?: string }) {
  const [text, setText] = useState(''), [debounced, setDebounced] = useState(''), [country, setCountry] = useState(initialCountry);
  const [state, setState] = useState(''), [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  // Orden del listado: por defecto lo último que se registró arriba
  const [orden, setOrden] = useState<'RECIENTES' | 'EMISION'>('RECIENTES');
  const [data, setData] = useState<Page<PersonalCertificate> | null>(null), [error, setError] = useState('');
  const [brands, setBrands] = useState<Brand[]>([]), [types, setTypes] = useState<Record<string, DocumentType[]>>({});
  const [open, setOpen] = useState<string | null>(null), [registering, setRegistering] = useState(false);
  const [tools, setTools] = useState<Tools | null>(null), [resumen, setResumen] = useState<PersonalSummary[] | null>(null);
  useEffect(() => { api.personalSummary().then(setResumen).catch(() => {}); }, [refresh]);
  const [normas, setNormas] = useState<string[]>([]);
  useEffect(() => { api.brands().then(setBrands).catch(() => {}); api.documentTypes().then(setTypes).catch(() => {}); api.tools().then(setTools).catch(() => {});
    api.standards().then(l => setNormas(l.map(n => n.nombreCorto))).catch(() => {}); }, []);
  useEffect(() => { const t = window.setTimeout(() => setDebounced(text.trim()), 200); return () => window.clearTimeout(t); }, [text]);
  const query = useMemo(() => { const q = new URLSearchParams(); if (debounced) q.set('texto', debounced); if (country) q.set('pais', country); if (state) q.set('estado', state); if (orden !== 'RECIENTES') q.set('orden', orden); return q; }, [debounced, country, state, orden]);
  useEffect(() => {
    let active = true;
    const q = new URLSearchParams(query); q.set('pagina', String(page)); q.set('tamano', '25');
    api.personalCertificates(q).then(r => { if (active) { setData(r); setError(''); } }).catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [query, page, refresh]);
  const reset = (fn: () => void) => { fn(); setPage(0); };
  const filtered = !!(debounced || country || state);
  const brandName = (code: string) => brands.find(b => b.codigoPais === code)?.nombre || code;
  // Solo los estados con certificados, contados en el país elegido
  const delPais = resumen?.filter(r => !country || r.codigoPais === country);
  const porEstado = delPais && { EMITIDO: delPais.reduce((t, r) => t + r.emitidos, 0), ANULADO: delPais.reduce((t, r) => t + r.anulados, 0) };
  return <div className="screen-body">
    <div className="page-heading"><div><h1>Certificados personales</h1><p>Cursos y competencias de personas, con su PDF y su enlace de consulta.</p></div>
      {canManage && <Boton variante="primario" onClick={() => setRegistering(true)}><Plus size={16} aria-hidden /> Registrar certificado</Boton>}</div>
    <FilaCifras etiqueta="Filtrar por estado">
      <TarjetaCifra icono={Icono.certificadoPersonal} etiqueta="Todos" valor={resumen?.reduce((t, r) => t + r.emitidos + r.anulados, 0)}
        detalle="Registrados de todas las marcas" activa={!state} alPulsar={() => reset(() => setState(''))} />
      <TarjetaCifra icono={BadgeCheck} etiqueta="Emitidos" valor={resumen?.reduce((t, r) => t + r.emitidos, 0)} detalle="Válidos en la consulta pública"
        tono="ok" activa={state === 'EMITIDO'} alPulsar={() => reset(() => setState(state === 'EMITIDO' ? '' : 'EMITIDO'))} />
      <TarjetaCifra icono={Ban} etiqueta="Anulados" valor={resumen?.reduce((t, r) => t + r.anulados, 0)} detalle="Los anulados por error no se muestran en la consulta"
        activa={state === 'ANULADO'} alPulsar={() => reset(() => setState(state === 'ANULADO' ? '' : 'ANULADO'))} />
      <TarjetaCifra icono={Globe2} etiqueta="Marcas con certificados" valor={resumen?.filter(r => r.emitidos + r.anulados > 0).length}
        detalle={resumen ? resumen.filter(r => r.emitidos + r.anulados > 0).map(r => brandName(r.codigoPais)).join(' · ') || 'Ninguna todavía' : '…'} />
    </FilaCifras>
    <section className="list-panel">
      <div className="list-toolbar">
        <SearchField value={text} onChange={v => reset(() => setText(v))} placeholder="Código, curso, nombre o documento" label="Buscar certificados personales" />
        <select aria-label="País" value={country} onChange={e => reset(() => setCountry(e.target.value))}><option value="">País</option>{brands.map(b => <option key={b.codigoPais} value={b.codigoPais}>{b.nombre}</option>)}</select>
        <select aria-label="Estado" value={state} onChange={e => reset(() => setState(e.target.value))}><option value="">Estado</option>
          {([['EMITIDO', 'Emitidos'], ['ANULADO', 'Anulados']] as const).filter(([k]) => !porEstado || porEstado[k] > 0 || k === state).map(([k, nombre]) => <option key={k} value={k}>{nombre}{porEstado ? ` (${porEstado[k]})` : ''}</option>)}</select>
        <label className="orden-listado"><span>Ordenar por</span><select value={orden} onChange={e => reset(() => setOrden(e.target.value as typeof orden))}>
          <option value="RECIENTES">Recién registrados</option><option value="EMISION">Fecha de emisión</option></select></label>
        {filtered && <Boton variante="texto" onClick={() => reset(() => { setText(''); setCountry(''); setState(''); })}><FilterX size={14} aria-hidden /> Limpiar</Boton>}
      </div>
      {error && <div className="notice" role="alert">{error}</div>}
      <div className="table-wrap"><table><thead><tr><th>Código</th><th>Persona</th><th>Curso</th><th>Emisión</th><th>País</th><th>Estado</th><th><span className="sr-only">Abrir</span></th></tr></thead>
        <tbody>{!data && <tr className="skeleton-row"><td colSpan={7}><span /></td></tr>}{data?.contenido.map(c => <tr key={c.id} className="clickable" onClick={() => setOpen(c.id)}>
          <td><span className="mono code">{c.codigo}</span></td>
          <td><strong>{c.persona?.nombres || '—'}</strong><small className="tabular">{c.persona ? `${c.persona.tipoDocumento} ${c.persona.numeroDocumento}` : ''}</small></td>
          <td>{c.curso}{c.normaReferencia && <small>{normaPersonal(c.normaReferencia, c.normaAnio)}</small>}</td>
          <td className="tabular nowrap">{day(c.fechaEmision)}</td><td className="nowrap">{c.persona ? brandName(c.persona.codigoPais) : '—'}</td><td><PersonalTag estado={c.estado} />{!c.tienePdf && <small className="muted">sin PDF</small>}</td>
          <td><button className="row-link" onClick={e => { e.stopPropagation(); setOpen(c.id); }} aria-label={`Abrir ${c.codigo}`}><ChevronRight size={16} aria-hidden /></button></td></tr>)}</tbody></table></div>
      <div className="mobile-list">{data?.contenido.map(c => <button className="mobile-row" key={c.id} onClick={() => setOpen(c.id)}>
        <span className="mobile-row-main"><strong>{c.persona?.nombres || c.codigo}</strong><PersonalTag estado={c.estado} /></span>
        <span className="mobile-row-meta"><span className="mono">{c.codigo}</span> · {c.curso} · {day(c.fechaEmision)}</span></button>)}</div>
      {data && data.contenido.length === 0 && <div className="empty-state"><Icono.certificadoPersonal size={20} aria-hidden /><p>{filtered ? 'Ningún certificado personal coincide con la búsqueda.' : 'Aún no hay certificados personales.'}</p></div>}
      <Pagination page={page} totalPages={data?.totalPaginas || 1} total={data?.totalElementos ?? null} noun="certificados" onPage={setPage} />
    </section>
    {open && <PersonalDetail id={open} inicial={data?.contenido.find(c => c.id === open)} brands={brands} normas={normas} canManage={canManage} canGeneratePdf={!!tools?.generacionPdf} onClose={() => setOpen(null)} onChanged={() => setRefresh(n => n + 1)} />}
    {registering && <RegisterPersonal types={types} brands={brands} tools={tools} normas={normas} onClose={() => setRegistering(false)} onDone={c => { setRegistering(false); setRefresh(n => n + 1); setOpen(c.id); }} />}
  </div>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { PanelLeft, PenLine, SendHorizontal, SlidersHorizontal } from 'lucide-react';
import {
  api, ApiError, NO_DESEADOS, type ClientDetail, type MailAccount, type MailCounters, type MailItem, type MailQuery, type MailSent, type MailState, type MailSummary, type MailSyncAccount, type MailType, type TaskType,
} from '../../lib/api';
import { day, errorText } from '../../lib/format';
import { Drawer } from '../../components/Drawer';
import { SearchField } from '../../components/SearchField';
import { Boton, BotonIcono } from '../../components/ui/Boton';
import { Campo } from '../../components/ui/Campo';
import { NuevaCotizacion } from '../quotes/NuevaCotizacion';
import { NewTask } from '../tasks/Tasks';
import { AvisoFlotante, type Aviso } from './AvisoFlotante';
import { borradores, type Borrador } from './borradores';
import { CARPETAS, consultaDe, encaja, type Carpeta } from './carpetas';
import type { DatosEnvio } from './Compositor';
import { ESTADOS, TIPOS, nombreCuenta, nombreEml, quienEscribe } from './etiquetas';
import { useAsistenteCorreo, useCorreo, useListaContinua } from './hooks';
import { CabeceraCorreo, LecturaCorreo } from './LecturaCorreo';
import { LecturaEnviado } from './LecturaEnviado';
import { ListaCorreos, filaRecibido, type FilaLista, MarcaAdjuntos } from './ListaCorreos';
import { PanelCarpetas } from './PanelCarpetas';
import { PreguntarBandeja } from './PreguntarBandeja';
import { ATAJOS, useAtajos } from './useAtajos';
import { VentanaRedactar } from './VentanaRedactar';

/** Ancho de la bandeja por debajo del cual la lista y la lectura pasan a una sola columna (el mismo valor que en correos.css) */
const UNA_COLUMNA = 760;
const HECHO: Record<MailState, string> = { ATENDIDO: 'Marcado como atendido.', DESCARTADO: 'Correo descartado.', NUEVO: 'Devuelto a pendientes.', EN_CURSO: 'Marcado en curso.' };

/**
 * La bandeja como una app de correo: carpetas, lista continua y lectura, cada columna con su desplazamiento. Se maneja entera con el
 * teclado (useAtajos), los cambios se ven al instante y se pueden deshacer, y lo nuevo entra solo, sin mover lo que se está leyendo.
 */
export function Correos({ contadores, recargarContadores, puedeResponder, puedeCotizar, puedeSeguimiento, puedeCartas, puedeCrearClientes, irAClientes }: {
  contadores: MailCounters | null; recargarContadores: () => void; puedeResponder: boolean; puedeCotizar: boolean; puedeSeguimiento: boolean; puedeCartas: boolean;
  puedeCrearClientes: boolean; irAClientes: () => void;
}) {
  const [carpeta, setCarpeta] = useState<Carpeta>('PENDIENTES'), [cuenta, setCuenta] = useState(''), [tipo, setTipo] = useState<MailType | ''>('');
  const [texto, setTexto] = useState(''), [buscado, setBuscado] = useState(''), [desde, setDesde] = useState(''), [hasta, setHasta] = useState(''), [verFiltros, setVerFiltros] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setBuscado(texto.trim()), 250); return () => window.clearTimeout(t); }, [texto]);
  const enEnviados = carpeta === 'ENVIADOS', enTodos = carpeta === 'TODOS', enRecibidos = !enEnviados && !enTodos;
  const consulta: MailQuery = useMemo(() => carpeta === 'ENVIADOS' || carpeta === 'TODOS' ? {} : {
    ...consultaDe(carpeta), ...(cuenta && { cuenta }), ...(buscado && { texto: buscado }), ...(desde && { desde }), ...(hasta && { hasta }), ...(tipo && { tipo }),
  }, [carpeta, cuenta, buscado, desde, hasta, tipo]);
  // Cada lista solo pide cuando es la que se ve: las otras quedan en una consulta vacía que no sale al servidor
  const nada = { contenido: [], pagina: 0, tamano: 25, totalElementos: 0, totalPaginas: 0 };
  const recibidos = useListaContinua<MailSummary>(enRecibidos ? JSON.stringify(consulta) : '-', (pagina, tamano) => enRecibidos ? api.mailInbox({ ...consulta, pagina, tamano }) : Promise.resolve(nada), m => m.fecha);
  const enviados = useListaContinua<MailSent>(enEnviados ? JSON.stringify([cuenta, buscado]) : '-', (pagina, tamano) => enEnviados ? api.mailSentList({ cuenta, texto: buscado, pagina, tamano }) : Promise.resolve(nada), e => e.enviadoEn);
  const todos = useListaContinua<MailItem>(enTodos ? JSON.stringify([cuenta, buscado, desde, hasta]) : '-',
    (pagina, tamano) => enTodos ? api.mailAll({ cuenta, texto: buscado, desde, hasta, pagina, tamano }) : Promise.resolve(nada), e => e.fecha);
  const lista = enEnviados ? enviados : enTodos ? todos : recibidos;
  /** Los correos recibidos de la lista que se ve: en «Todos» van mezclados con lo enviado, dentro de cada fila */
  const deRecibidos = enTodos ? {
    filas: todos.filas?.flatMap(e => e.recibido ? [e.recibido] : []) ?? null, quitar: todos.quitar, recargar: todos.recargar,
    reemplazar: (id: string, parte: Partial<MailSummary>) => todos.reemplazar(id, e => e.recibido ? { recibido: { ...e.recibido, ...parte } } : {}),
  } : recibidos;

  const [abiertoId, setAbiertoId] = useState<string | null>(null), [leyendo, setLeyendo] = useState(false), [verCarpetas, setVerCarpetas] = useState(false);
  const enviadoAbierto = enEnviados ? enviados.filas?.find(e => e.id === abiertoId) : enTodos ? todos.filas?.find(e => e.id === abiertoId)?.enviado ?? undefined : undefined;
  const correo = useCorreo(enEnviados || enviadoAbierto ? null : abiertoId);
  // La fila del correo abierto se recuerda: al salir de la lista (se atendió, cambió el filtro) la lectura no pierde su cabecera
  const filaAbierta = !enEnviados ? deRecibidos.filas?.find(m => m.id === abiertoId) : undefined;
  const raiz = useRef<HTMLDivElement>(null), hoja = useRef<HTMLDivElement>(null);
  const [sync, setSync] = useState<MailSyncAccount[]>([]), [cuentasEnvio, setCuentasEnvio] = useState<MailAccount[] | null>(null);
  const [sincronizando, setSincronizando] = useState(false), [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState<Aviso | null>(null), [anuncio, setAnuncio] = useState('');
  const [confirmando, setConfirmando] = useState(false), [redactando, setRedactando] = useState(false), [preguntando, setPreguntando] = useState(false), [verAtajos, setVerAtajos] = useState(false);
  const [pedido, setPedido] = useState<{ id: string; n: number } | null>(null);
  const [cotizar, setCotizar] = useState<{ archivo?: File; texto?: string } | null>(null);
  const [tarea, setTarea] = useState<{ tipos: TaskType[]; inicial: { titulo: string; descripcion: string; cliente: ClientDetail | null } } | null>(null), [errorTarea, setErrorTarea] = useState('');
  const ia = useAsistenteCorreo(puedeResponder);

  // Borradores: viven fuera de la pantalla (ver borradores.ts); aquí solo se repinta cuando uno aparece o desaparece
  const [, pintar] = useState(0);
  const cambiarBorrador = (id: string, b: Borrador | null) => {
    const habia = borradores.hay(id);
    if (b) borradores.guardar(id, b); else borradores.borrar(id);
    if (habia !== !!b) pintar(n => n + 1);
  };

  const cargarSync = () => api.mailSyncStatus().then(setSync).catch(() => {});
  useEffect(() => { if (puedeResponder) api.mailSendAccounts().then(setCuentasEnvio).catch(() => setCuentasEnvio([])); }, [puedeResponder]);
  // Los contadores se renuevan cada minuto y tras cada acción: con ellos entra lo nuevo a la lista, sin botón de actualizar
  const recargarLista = lista.recargar;
  useEffect(() => { if (contadores) void recargarLista(); void cargarSync(); }, [contadores, recargarLista]);
  useEffect(() => { hoja.current?.scrollTo({ top: 0 }); }, [abiertoId]);
  useEffect(() => { setConfirmando(false); }, [carpeta]);

  const cuentasSync = sync.filter(c => c.sincronizable), ultima = cuentasSync.map(c => c.ultimaPasada).filter((x): x is string => !!x).sort().pop();
  const conFiltros = !!(tipo || desde || hasta), filtrado = conFiltros || !!buscado;
  const unaColumna = () => (raiz.current?.clientWidth ?? Infinity) <= UNA_COLUMNA;
  const enfocarFila = (id: string) => window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-correo="${id}"]`)?.focus());

  const abrir = (id: string) => {
    setAbiertoId(id); setLeyendo(true); setVerCarpetas(false);
    if (enEnviados) return;
    const filas = deRecibidos.filas ?? [], i = filas.findIndex(m => m.id === id);
    if (i >= 0) { if (filas[i + 1]) correo.adelantar(filas[i + 1].id); setAnuncio(`Abierto: ${filas[i].asunto || 'sin asunto'}.`); }
  };
  const cerrar = () => { const id = abiertoId; setLeyendo(false); if (!unaColumna()) setAbiertoId(null); if (id) enfocarFila(id); };
  /** Ir a una carpeta de un buzón ('' = todos los buzones) */
  const irA = (c: string, k: Carpeta) => {
    setCuenta(c); setCarpeta(k); setTipo(''); setAbiertoId(null); setLeyendo(false); setVerCarpetas(false);
    if (k === 'ENVIADOS') { setDesde(''); setHasta(''); setVerFiltros(false); }
  };
  /** Abre un correo recibido desde fuera de su lista (lo cita la IA, o la respuesta que se ve en Enviados) */
  const abrirRecibido = (id: string) => { if (enEnviados) setCarpeta('TODOS'); setAbiertoId(id); setLeyendo(true); };

  /** Baja o sube por la lista. Con dos columnas abre el correo al pasar, como en un programa de escritorio; con una, solo mueve el foco */
  function mover(pasos: number) {
    const ids = (lista.filas ?? []).map(x => x.id); if (!ids.length) return;
    const foco = (document.activeElement as HTMLElement | null)?.dataset.correo, i = ids.indexOf(foco ?? abiertoId ?? '');
    const j = i < 0 ? 0 : Math.min(Math.max(i + pasos, 0), ids.length - 1), id = ids[j];
    if (unaColumna()) { if (!leyendo) enfocarFila(id); else abrir(id); return; }
    abrir(id);
    if (foco || document.activeElement === document.body) enfocarFila(id);
  }

  async function revisar() {
    if (sincronizando) return;
    setSincronizando(true);
    try {
      const r = await api.mailSyncNow(), nuevos = r.cuentas.reduce((t, c) => t + c.nuevos, 0), conError = r.cuentas.filter(c => c.error);
      setAviso(conError.length ? { tipo: 'error', texto: `No se pudo revisar ${conError.map(c => nombreCuenta(c.cuenta)).join(' ni ')}.${nuevos ? ` Del resto llegaron ${nuevos}.` : ''}` }
        : { tipo: 'ok', texto: nuevos ? `${nuevos === 1 ? 'Llegó 1 correo nuevo' : `Llegaron ${nuevos} correos nuevos`}.` : 'No hay correos nuevos.' });
      recargarContadores();
    } catch (e) { setAviso({ tipo: 'error', texto: errorText(e) }); } finally { setSincronizando(false); void cargarSync(); }
  }

  /**
   * Cambia el estado desde la lista, la barra o el teclado. La fila se va al instante y se abre la siguiente; si el servidor lo rechaza,
   * vuelve. «Deshacer» repone el estado que tenía, con la versión nueva.
   */
  async function cambiarEstado(m: Pick<MailSummary, 'id' | 'estado' | 'tipo' | 'version'>, estado: MailState) {
    if (!puedeResponder || ocupado || m.estado === estado) return;
    setOcupado(true);
    const filas = deRecibidos.filas ?? [], i = filas.findIndex(x => x.id === m.id), seVa = i >= 0 && !encaja(carpeta, estado, m.tipo);
    const vecino = seVa ? filas[i + 1] ?? filas[i - 1] : undefined, eraAbierto = abiertoId === m.id;
    const conFoco = (document.activeElement as HTMLElement | null)?.dataset.correo === m.id;
    if (seVa) {
      deRecibidos.quitar(m.id);
      if (eraAbierto) { if (unaColumna() || !vecino) { setAbiertoId(null); setLeyendo(false); } else abrir(vecino.id); }
      if (conFoco && vecino) enfocarFila(vecino.id);
    } else deRecibidos.reemplazar(m.id, { estado });
    try {
      const d = await api.updateMailMessage(m.id, { estado, version: m.version });
      correo.recordar(d); deRecibidos.reemplazar(m.id, { estado: d.estado, version: d.version });
      setAviso({ tipo: 'ok', texto: HECHO[estado], deshacer: () => void deshacer(m.id, m.estado, d.version) });
      recargarContadores();
    } catch (e) {
      void deRecibidos.recargar(); if (eraAbierto) { setAbiertoId(m.id); correo.recargar(); }
      setAviso({ tipo: 'error', texto: e instanceof ApiError && e.status === 409 ? 'Otra persona cambió este correo mientras lo mirabas. Ya está actualizado.' : errorText(e) });
    } finally { setOcupado(false); }
  }
  async function deshacer(id: string, estado: MailState, version: number) {
    setAviso(null);
    try { correo.recordar(await api.updateMailMessage(id, { estado, version })); await deRecibidos.recargar(); recargarContadores(); setAnuncio('Cambio deshecho.'); }
    catch (e) { setAviso({ tipo: 'error', texto: errorText(e) }); }
  }

  /** Cambia tipo, estado o cliente desde la ficha del correo abierto, con la versión que se vio */
  async function actualizar(parche: object) {
    const d = correo.detalle; if (!d || ocupado) return;
    setOcupado(true);
    try {
      const n = await api.updateMailMessage(d.id, { ...parche, version: d.version });
      correo.recordar(n);
      deRecibidos.reemplazar(d.id, { tipo: n.tipo, estado: n.estado, origenTipo: n.origenTipo, clienteId: n.cliente?.id ?? null, version: n.version });
      recargarContadores(); setAnuncio(`Correo actualizado: ${TIPOS[n.tipo].etiqueta}, ${ESTADOS[n.estado].toLowerCase()}.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { correo.recargar(); void deRecibidos.recargar(); setAviso({ tipo: 'error', texto: 'Otra persona cambió este correo mientras lo mirabas. Ya está actualizado: repite el cambio si sigue haciendo falta.' }); }
      else setAviso({ tipo: 'error', texto: errorText(e) });
    } finally { setOcupado(false); }
  }
  /** Tomar un correo para trabajarlo (cotización o seguimiento creados desde él) lo pasa de «Nuevo» a «En curso» */
  const tomarCorreo = () => { if (correo.detalle?.estado === 'NUEVO') void actualizar({ estado: 'EN_CURSO' }); };

  async function descartarNoDeseado() {
    setConfirmando(false); setOcupado(true);
    try { const r = await api.discardMailAds(); setAviso({ tipo: 'ok', texto: r.descartados === 1 ? 'Se descartó 1 correo.' : `Se descartaron ${r.descartados} correos.` }); setAbiertoId(null); setLeyendo(false); recargarContadores(); }
    catch (e) { setAviso({ tipo: 'error', texto: errorText(e) }); } finally { setOcupado(false); }
  }
  async function enviarNuevo(d: DatosEnvio) {
    await api.composeMail({ cuenta: d.cuenta, para: d.para, asunto: d.asunto, cuerpo: d.cuerpo }, d.adjuntos);
    cambiarBorrador('nuevo', null); setRedactando(false); setAviso({ tipo: 'ok', texto: `Correo enviado a ${d.para}.` });
    if (enEnviados) void enviados.recargar(); else if (enTodos) void todos.recargar();
  }
  async function abrirCotizacion() {
    const d = correo.detalle; if (!d) return;
    try { setCotizar(d.tieneEml ? { archivo: await api.mailEmlFile(d.id, nombreEml(d.asunto)) } : { texto: d.texto }); }
    catch (e) { setAviso({ tipo: 'error', texto: errorText(e) }); }
  }
  async function abrirSeguimiento() {
    const d = correo.detalle; if (!d) return;
    try {
      const [tipos, cliente] = await Promise.all([api.taskTypes(), d.cliente ? api.client(d.cliente.id) : Promise.resolve(null)]);
      setErrorTarea('');
      setTarea({ tipos, inicial: { titulo: `Responder a ${quienEscribe(d)}: ${d.asunto}`.slice(0, 200), descripcion: `Correo recibido el ${day(d.fecha)} en el buzón ${nombreCuenta(d.cuenta)}.`, cliente } });
    } catch (e) { setAviso({ tipo: 'error', texto: errorText(e) }); }
  }
  async function guardarTarea(datos: object) {
    setOcupado(true); setErrorTarea('');
    try { await api.createTask(datos); setTarea(null); setAviso({ tipo: 'ok', texto: 'Seguimiento creado. Lo ves en Seguimientos.' }); setOcupado(false); tomarCorreo(); }
    catch (e) { setErrorTarea(errorText(e)); setOcupado(false); }
  }

  const elegido = correo.detalle ?? filaAbierta;
  const marcar = (e: MailState) => { if (elegido) void cambiarEstado(elegido, e); };
  const redactar = () => { if (puedeResponder) { setRedactando(true); setVerCarpetas(false); } };
  useAtajos({
    ArrowDown: () => mover(1), j: () => mover(1), ArrowUp: () => mover(-1), k: () => mover(-1),
    e: () => marcar('ATENDIDO'), Delete: () => marcar('DESCARTADO'), z: () => aviso?.deshacer?.(),
    r: () => { if (puedeResponder && correo.detalle) setPedido(p => ({ id: correo.detalle!.id, n: (p?.n ?? 0) + 1 })); },
    c: redactar, '/': () => raiz.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus(), '?': () => setVerAtajos(true),
    Escape: () => { if (verCarpetas) setVerCarpetas(false); else if (abiertoId) cerrar(); },
  });

  const mostrarCuenta = cuentasSync.length > 1 && !cuenta;
  /** Un correo enviado como fila; en «Todos» lleva la marca «Enviado» para distinguirlo de lo recibido */
  const filaEnviado = (e: MailSent): FilaLista => ({
    id: e.id, quien: e.para, fecha: e.enviadoEn, asunto: e.asunto, extracto: e.texto.replace(/\s+/g, ' ').slice(0, 160),
    marcas: (enTodos || e.adjuntos.length > 0 || mostrarCuenta) && <>{enTodos && <span className="correo-salida"><SendHorizontal size={13} aria-hidden />Enviado</span>}
      {mostrarCuenta && <span>{nombreCuenta(e.cuenta)}</span>}<MarcaAdjuntos n={e.adjuntos.length} /></>,
  });
  const comoFila = (m: MailSummary) => filaRecibido(m, { mostrarCuenta, borrador: borradores.hay(m.id), alCambiarEstado: puedeResponder ? cambiarEstado : undefined });
  const filas: FilaLista[] | null = enEnviados ? enviados.filas?.map(filaEnviado) ?? null
    : enTodos ? todos.filas?.map(e => e.enviado ? filaEnviado(e.enviado) : comoFila(e.recibido!)) ?? null
    : recibidos.filas?.map(comoFila) ?? null;
  const { nombre, icono: IconoCarpeta, vacio } = CARPETAS[carpeta];
  const tiposDeCarpeta = (Object.keys(TIPOS) as MailType[]).filter(t => NO_DESEADOS.includes(t) === (carpeta === 'NO_DESEADO'));

  // Las ventanas fijas van fuera del marco: un contenedor de consultas las encerraría en su propia capa, debajo de la cabecera
  return <><div className="buzon-marco"><div ref={raiz} className={`buzon ${leyendo && abiertoId ? 'leyendo' : ''} ${verCarpetas ? 'con-carpetas' : ''}`}>
    <p className="sr-only" role="status" aria-live="polite">{anuncio}</p>
    <div className="buzon-carpetas">
      <PanelCarpetas carpeta={carpeta} cuenta={cuenta} cuentas={cuentasSync} contadores={contadores} ultima={ultima} sincronizando={sincronizando} puedeResponder={puedeResponder}
        iaDisponible={!!ia?.disponible} motivoIa={ia && !ia.disponible ? ia.motivo ?? 'El asistente de IA está apagado' : null} alElegir={irA}
        alRedactar={redactar} alPreguntar={() => { setPreguntando(true); setVerCarpetas(false); }} alRevisar={revisar} alVerAtajos={() => setVerAtajos(true)} />
    </div>
    <button type="button" className="buzon-velo" tabIndex={-1} aria-label="Cerrar las carpetas" onClick={() => setVerCarpetas(false)} />

    <section className="buzon-lista" aria-labelledby="buzon-titulo">
      <header className="buzon-lista-cabeza">
        <div className="buzon-titulo">
          <BotonIcono etiqueta="Carpetas y buzones" icono={PanelLeft} className="buzon-abrir-carpetas" aria-expanded={verCarpetas} onClick={() => setVerCarpetas(v => !v)} />
          <h1 id="buzon-titulo">{nombre}{cuenta && <span> · {nombreCuenta(cuenta)}</span>}</h1>
          {lista.total !== null && <span className="buzon-total">{lista.total.toLocaleString('es-PE')}</span>}
          {puedeResponder && <BotonIcono etiqueta="Redactar" icono={PenLine} className="buzon-redactar-corto" onClick={redactar} />}
        </div>
        <div className="buzon-busqueda">
          <SearchField value={texto} onChange={setTexto} placeholder={enEnviados ? 'Buscar en enviados' : enTodos ? 'Buscar en todos' : 'Buscar correos'} label="Buscar por asunto, persona o texto" />
          {!enEnviados && <BotonIcono etiqueta={conFiltros ? 'Filtros (hay filtros puestos)' : 'Filtros'} icono={SlidersHorizontal} className={conFiltros ? 'activo' : ''} aria-expanded={verFiltros} onClick={() => setVerFiltros(v => !v)} />}
        </div>
        {verFiltros && !enEnviados && <div className="buzon-filtros">
          {enRecibidos && <Campo etiqueta="Tipo">{a => <select {...a} value={tipo} onChange={e => setTipo(e.target.value as MailType | '')}><option value="">Todos</option>{tiposDeCarpeta.map(t => <option key={t} value={t}>{TIPOS[t].etiqueta}</option>)}</select>}</Campo>}
          <Campo etiqueta="Desde">{a => <input {...a} type="date" value={desde} max={hasta || undefined} onChange={e => setDesde(e.target.value)} />}</Campo>
          <Campo etiqueta="Hasta">{a => <input {...a} type="date" value={hasta} min={desde || undefined} onChange={e => setHasta(e.target.value)} />}</Campo>
          {conFiltros && <Boton variante="texto" pequeno onClick={() => { setTipo(''); setDesde(''); setHasta(''); }}>Quitar filtros</Boton>}
        </div>}
        {carpeta === 'NO_DESEADO' && <div className="buzon-nota">
          {confirmando ? <div className="correos-confirmar" role="alert"><span>¿Descartar todo lo no deseado sin tratar, de todos los buzones?</span>
            <Boton variante="peligro" pequeno onClick={descartarNoDeseado}>Descartar todo</Boton><Boton variante="secundario" pequeno autoFocus onClick={() => setConfirmando(false)}>Cancelar</Boton></div>
            : <><p>No abras sus enlaces ni respondas con datos. Si un correo es real, cámbiale el tipo.</p>
              {puedeResponder && <Boton variante="texto" pequeno disabled={!contadores?.publicidad || ocupado} onClick={() => setConfirmando(true)}>Descartar todo</Boton>}</>}
        </div>}
      </header>
      <ListaCorreos key={carpeta + cuenta} etiqueta={nombre} filas={filas} error={lista.error} seleccionId={abiertoId} cargandoMas={lista.cargandoMas} hayMas={!!lista.filas && lista.total !== null && lista.filas.length < lista.total}
        vacio={<><IconoCarpeta size={28} aria-hidden /><p>{filtrado ? 'Ningún correo coincide con la búsqueda.' : vacio}</p></>} alAbrir={abrir} alMover={mover} alReintentar={lista.recargar} alLlegarAlFinal={lista.cargarMas} />
    </section>

    <div className="buzon-lectura" ref={hoja}>
      {!abiertoId ? <div className="buzon-vacio"><IconoCarpeta size={28} aria-hidden /><p>Elige un correo para leerlo.</p></div>
        : enviadoAbierto ? <LecturaEnviado key={enviadoAbierto.id} enviado={enviadoAbierto} alVolver={cerrar} alAbrirRecibido={abrirRecibido} />
        : correo.detalle ? <LecturaCorreo key={correo.detalle.id} detalle={correo.detalle} contenido={correo.contenido} guardando={ocupado} puedeResponder={puedeResponder} puedeCotizar={puedeCotizar} puedeSeguimiento={puedeSeguimiento} puedeCartas={puedeCartas}
          ia={ia} cuentasEnvio={cuentasEnvio} borrador={borradores.leer(correo.detalle.id)} pedidoRespuesta={pedido?.id === correo.detalle.id ? pedido.n : 0} alCambiarBorrador={b => cambiarBorrador(correo.detalle!.id, b)}
          alActualizar={actualizar} alCambiarEstado={marcar} alEnviado={(e, atendido) => { setAviso({ tipo: 'ok', texto: `Respuesta enviada a ${e.para}.${atendido ? ' El correo quedó como atendido.' : ''}` }); correo.recargar(); recargarContadores(); }}
          alAbrirOtro={abrirRecibido} alVolver={cerrar} alCotizar={abrirCotizacion} alSeguimiento={abrirSeguimiento} alIrAClientes={irAClientes} />
        : correo.error ? <div className="buzon-vacio" role="alert"><p>{correo.error}</p><Boton variante="secundario" pequeno onClick={correo.recargar}>Reintentar</Boton></div>
        : <article className="correo-lectura" aria-busy="true"><div className="correo-acciones" /><div className="correo-hoja">{filaAbierta && <CabeceraCorreo correo={filaAbierta} />}<div className="correo-esqueleto"><span /><span /><span /><span /></div></div></article>}
    </div>

    </div></div>

    <AvisoFlotante aviso={aviso} alCerrar={() => setAviso(null)} />
    {redactando && <VentanaRedactar cuentas={cuentasEnvio} cuentaPorDefecto={cuenta} puedeCartas={puedeCartas} borrador={borradores.leer('nuevo') ?? { asunto: '', cuerpo: '', para: '' }} alCambiar={b => borradores.guardar('nuevo', b)} alEnviar={enviarNuevo}
      alDescartar={() => { cambiarBorrador('nuevo', null); setRedactando(false); }} alCerrar={() => setRedactando(false)} />}
    {verAtajos && <Drawer title="Atajos de teclado" onClose={() => setVerAtajos(false)}><dl className="detail-body buzon-lista-atajos">{ATAJOS.map(a => <div key={a.hace}><dt>{a.hace}</dt><dd>{a.teclas.map(t => <kbd key={t}>{t}</kbd>)}</dd></div>)}</dl></Drawer>}
    {preguntando && <PreguntarBandeja ia={ia} cuentas={cuentasEnvio ?? []} alCerrar={() => setPreguntando(false)} alAbrirCorreo={id => { setPreguntando(false); abrirRecibido(id); }} />}
    {cotizar && <NuevaCotizacion puedeCrearClientes={puedeCrearClientes} inicial={cotizar} alCerrar={() => setCotizar(null)}
      alGuardar={q => { setCotizar(null); setAviso({ tipo: 'ok', texto: `Cotización ${q.numero} creada. La ves en Cotizaciones.` }); tomarCorreo(); }} />}
    {tarea && <NewTask types={tarea.tipos} onSave={guardarTarea} onClose={() => setTarea(null)} busy={ocupado} error={errorTarea} inicial={tarea.inicial} />}
  </>;
}

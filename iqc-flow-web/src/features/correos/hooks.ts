import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type MailAssistantStatus, type MailContent, type MailCounters, type MailDetail, type Page } from '../../lib/api';
import { errorText } from '../../lib/format';

/** Contadores de la bandeja, renovados cada minuto y solo mientras la pestaña se ve; `recargar` los pide ya (tras una acción) */
export function useContadoresCorreo(habilitado: boolean) {
  const [contadores, setContadores] = useState<MailCounters | null>(null);
  const recargar = useCallback(() => { if (habilitado) api.mailCounters().then(setContadores).catch(() => {}); }, [habilitado]);
  useEffect(() => {
    if (!habilitado) return;
    recargar();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') recargar(); }, 60_000);
    const alVolver = () => { if (document.visibilityState === 'visible') recargar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', alVolver); };
  }, [habilitado, recargar]);
  return { contadores, recargar };
}

const TAMANO = 25, MAXIMO = 100;
interface Tramo<T> { filas: T[]; total: number }

/**
 * Lista continua: carga por tramos al bajar y recuerda lo ya visto de cada carpeta, así volver a una se ve al instante mientras se
 * actualiza por detrás. `recargar` trae lo nuevo sin mover la lista; `quitar` y `reemplazar` cambian una fila sin volver a pedir todo.
 */
export function useListaContinua<T extends { id: string }>(clave: string, pedir: (pagina: number, tamano: number) => Promise<Page<T>>, fecha: (x: T) => string) {
  const recuerdo = useRef(new Map<string, Tramo<T>>()), pedirAhora = useRef(pedir), fechaDe = useRef(fecha), claveActual = useRef(clave), turno = useRef(0);
  pedirAhora.current = pedir; fechaDe.current = fecha; claveActual.current = clave;
  const [, pintar] = useState(0), [error, setError] = useState(''), [cargandoMas, setCargandoMas] = useState(false);
  // Las filas recién quitadas no vuelven con un tramo pedido antes de que el servidor guardara el cambio
  const ocupado = useRef(false), quitados = useRef(new Set<string>());
  const guardar = useCallback((k: string, t: Tramo<T>) => { recuerdo.current.set(k, t); if (claveActual.current === k) pintar(n => n + 1); }, []);

  const recargar = useCallback(async () => {
    const k = claveActual.current, mio = ++turno.current, previas = recuerdo.current.get(k)?.filas ?? [];
    const tamano = Math.min(MAXIMO, Math.max(TAMANO, Math.ceil(previas.length / TAMANO) * TAMANO));
    try {
      const p = await pedirAhora.current(0, tamano);
      if (mio !== turno.current || claveActual.current !== k) return;
      // Lo que ya estaba cargado más abajo de lo que se volvió a pedir se conserva
      const vistos = new Set(p.contenido.map(x => x.id)), corte = p.contenido.length ? fechaDe.current(p.contenido[p.contenido.length - 1]) : '';
      const resto = p.contenido.length < tamano ? [] : previas.filter(x => !vistos.has(x.id) && fechaDe.current(x) < corte);
      quitados.current.clear(); setError(''); guardar(k, { filas: [...p.contenido, ...resto], total: p.totalElementos });
    } catch (e) { if (mio === turno.current && claveActual.current === k) setError(errorText(e)); }
  }, [guardar]);
  useEffect(() => { setError(''); void recargar(); }, [clave, recargar]);

  const cargarMas = useCallback(async () => {
    const k = claveActual.current, t = recuerdo.current.get(k);
    if (!t || ocupado.current || t.filas.length >= t.total) return;
    ocupado.current = true; setCargandoMas(true);
    try {
      // Si entre medio entró o salió algún correo, un tramo puede venir repetido: se sigue con el siguiente hasta hallar algo nuevo o el final
      for (let pagina = Math.floor(t.filas.length / TAMANO); ; pagina++) {
        const p = await pedirAhora.current(pagina, TAMANO), esFinal = p.contenido.length < TAMANO;
        if (claveActual.current !== k) return;
        const base = recuerdo.current.get(k) ?? t, vistos = new Set(base.filas.map(x => x.id)), nuevas = p.contenido.filter(x => !vistos.has(x.id) && !quitados.current.has(x.id));
        if (!nuevas.length && !esFinal) continue;
        const filas = [...base.filas, ...nuevas].sort((x, y) => fechaDe.current(y).localeCompare(fechaDe.current(x)));
        guardar(k, { filas, total: esFinal ? filas.length : p.totalElementos });
        return;
      }
    } catch (e) { if (claveActual.current === k) setError(errorText(e)); } finally { ocupado.current = false; setCargandoMas(false); }
  }, [guardar]);

  const cambiar = (f: (t: Tramo<T>) => Tramo<T>) => { const t = recuerdo.current.get(claveActual.current); if (t) { turno.current++; guardar(claveActual.current, f(t)); } };
  const actual = recuerdo.current.get(clave) ?? null;
  return {
    filas: actual?.filas ?? null, total: actual?.total ?? null, error, cargandoMas, recargar, cargarMas,
    quitar: (id: string) => { quitados.current.add(id); cambiar(t => t.filas.some(x => x.id === id) ? { filas: t.filas.filter(x => x.id !== id), total: t.total - 1 } : t); },
    /** `parte` puede calcularse de la fila como está ahora (útil cuando lo que cambia va anidado) */
    reemplazar: (id: string, parte: Partial<T> | ((x: T) => Partial<T>)) => cambiar(t => ({ ...t, filas: t.filas.map(x => x.id === id ? { ...x, ...(typeof parte === 'function' ? parte(x) : parte) } : x) })),
  };
}

const RECORDADOS = 60, CONTENIDOS = 15; // los contenidos llevan imágenes dentro: se recuerdan menos
const SOLO_TEXTO: MailContent = { html: null, imagenesExternas: 0, incrustados: [] };

/**
 * El correo abierto, siempre por su id: así se puede abrir uno que cita la IA aunque no esté en la lista. Los ya leídos se muestran al
 * instante mientras se comprueba si cambiaron, y `adelantar` trae el siguiente antes de que se pida.
 */
export function useCorreo(id: string | null) {
  const leidos = useRef(new Map<string, MailDetail>()), [, pintar] = useState(0), [error, setError] = useState(''), [recarga, setRecarga] = useState(0);
  const contenidos = useRef(new Map<string, MailContent>()), pidiendo = useRef(new Map<string, object>());
  /** El formato se pide a la vez que el correo; si falla, se muestra el texto, que siempre está */
  const pedirContenido = useCallback((cual: string, denuevo = false) => {
    if (!denuevo && (contenidos.current.has(cual) || pidiendo.current.has(cual))) return;
    const turno = {}, m = contenidos.current;
    pidiendo.current.set(cual, turno);
    if (denuevo) m.delete(cual);
    const guardar = (c: MailContent, recordarlo: boolean) => {
      if (pidiendo.current.get(cual) !== turno) return;
      pidiendo.current.delete(cual); m.set(cual, c);
      if (m.size > CONTENIDOS) m.delete([...m.keys()].find(k => k !== cual && k !== abierto.current)!);
      fallidos.current[recordarlo ? 'delete' : 'add'](cual); pintar(n => n + 1);
    };
    api.mailContent(cual).then(c => guardar(c, true), () => guardar(SOLO_TEXTO, false));
  }, []);
  const abierto = useRef(id), fallidos = useRef(new Set<string>());
  abierto.current = id;
  const recordar = useCallback((d: MailDetail) => {
    const m = leidos.current, previo = m.get(d.id);
    if (previo && previo.version > d.version) return; // una respuesta atrasada no pisa un cambio más reciente
    // Marcarlo como sospechoso (o dejar de hacerlo) cambia si se muestra con formato
    if (previo && (previo.tipo === 'SOSPECHOSO') !== (d.tipo === 'SOSPECHOSO')) pedirContenido(d.id, true);
    m.delete(d.id); m.set(d.id, d);
    if (m.size > RECORDADOS) m.delete(m.keys().next().value!);
    pintar(n => n + 1);
  }, [pedirContenido]);
  useEffect(() => {
    setError('');
    if (!id) return;
    let activo = true;
    pedirContenido(id, fallidos.current.has(id));
    api.mailMessage(id).then(recordar).catch(e => { if (activo) setError(errorText(e)); });
    return () => { activo = false; };
  }, [id, recarga, recordar, pedirContenido]);
  const adelantar = useCallback((otro: string) => { pedirContenido(otro); if (!leidos.current.has(otro)) api.mailMessage(otro).then(recordar).catch(() => {}); }, [recordar, pedirContenido]);
  return { detalle: id ? leidos.current.get(id) ?? null : null, contenido: id ? contenidos.current.get(id) ?? null : null, recordar, adelantar, error, recargar: () => setRecarga(n => n + 1) };
}

/**
 * ¿Hay asistente de IA? Mientras el servidor no lo tenga encendido (o no exista) responde que no, con el motivo: las pantallas
 * muestran los botones apagados y lo explican, en vez de ocultarlos sin decir nada.
 */
export function useAsistenteCorreo(habilitado: boolean) {
  const [estado, setEstado] = useState<MailAssistantStatus | null>(null);
  useEffect(() => {
    if (!habilitado) return;
    let activo = true;
    api.mailAssistantStatus().then(s => { if (activo) setEstado(s); })
      .catch(() => { if (activo) setEstado({ disponible: false, motivo: 'El asistente aún no está activado en el servidor.' }); });
    return () => { activo = false; };
  }, [habilitado]);
  return estado;
}

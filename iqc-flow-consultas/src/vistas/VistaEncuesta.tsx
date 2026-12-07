import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import { ErrorConsulta } from '../api/consultas';
import { responderEncuesta, verEncuesta, type Encuesta } from '../api/encuestas';
import { Aviso } from '../componentes/avisos/Aviso';
import { Escala } from '../componentes/encuesta/Escala';
import { Banda } from '../componentes/estructura/Banda';
import { MARCA } from '../config/portal';

const NIVELES: Record<number, string> = { 1: 'muy insatisfecho', 2: 'insatisfecho', 3: 'neutral', 4: 'satisfecho', 5: 'muy satisfecho' };
const DE_1_A_5 = [1, 2, 3, 4, 5], DE_0_A_10 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const FALTA = 'Elija una opción.';
const mensaje = (e: unknown) => e instanceof ErrorConsulta ? `${e.titulo}. ${e.detalle}` : 'No pudimos continuar. Intente de nuevo en unos minutos.';

/**
 * Encuesta de satisfacción (`/encuesta/<token>`): la abre el cliente con el enlace de su correo y la responde una sola vez. Las preguntas
 * vienen de la API. Una sola página, sin pasos: son pocas y así se ve cuánto falta.
 */
export function VistaEncuesta({ token }: { token: string }) {
  const [encuesta, setEncuesta] = useState<Encuesta | null>(null), [errorCarga, setErrorCarga] = useState('');
  const [notas, setNotas] = useState<Record<string, number | null>>({}), [recomendacion, setRecomendacion] = useState<number | null>(null);
  const [comentario, setComentario] = useState(''), [nombre, setNombre] = useState(''), [cargo, setCargo] = useState('');
  const [revisar, setRevisar] = useState(false), [enviando, setEnviando] = useState(false), [enviada, setEnviada] = useState(false), [error, setError] = useState('');
  const formulario = useRef<HTMLFormElement>(null), final = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = `Encuesta de satisfacción · ${MARCA.nombre}`; verEncuesta(token).then(setEncuesta).catch(e => setErrorCarga(mensaje(e))); }, [token]);
  useEffect(() => { if (enviada) { window.scrollTo({ top: 0 }); final.current?.focus(); } }, [enviada]);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!encuesta) return;
    setRevisar(true); setError('');
    if (encuesta.preguntas.some(p => notas[p.codigo] === undefined) || recomendacion === null || !nombre.trim()) {
      setError('Faltan respuestas. Las marcamos en rojo.');
      // Tras pintar los errores, lleva a la primera que falta
      window.requestAnimationFrame(() => formulario.current?.querySelector<HTMLElement>('[data-error] input, input[aria-invalid="true"]')?.focus());
      return;
    }
    setEnviando(true);
    try {
      await responderEncuesta(token, { calificaciones: Object.fromEntries(Object.entries(notas).filter((x): x is [string, number] => x[1] !== null)), recomendacion, comentario, nombre, cargo });
      setEnviada(true);
    } catch (x) { setError(mensaje(x)); } finally { setEnviando(false); }
  }

  const cierre = enviada ? { titulo: 'Gracias por su respuesta', texto: 'Ya la recibimos. La leeremos para mejorar nuestro servicio.' }
    : encuesta?.estado === 'RESPONDIDA' ? { titulo: 'Esta encuesta ya fue respondida', texto: `Recibimos la respuesta de ${encuesta.empresa}. Cada encuesta se responde una sola vez.` }
    : encuesta?.estado === 'VENCIDA' ? { titulo: 'El plazo para responder terminó', texto: 'Si aún desea darnos su opinión, responda al correo que recibió y le enviaremos el enlace de nuevo.' } : null;

  return <>
    <Banda modo="compacta" titulo="Encuesta de satisfacción" texto={`Su opinión sobre el servicio de ${MARCA.nombre}.`} />
    <main className="contenido encuesta">
      {errorCarga && <Aviso>{errorCarga}</Aviso>}
      {!encuesta && !errorCarga && <p role="status">Abriendo la encuesta…</p>}
      {cierre && <section className="encuesta-final"><CircleCheck size={32} aria-hidden /><h2 ref={final} tabIndex={-1}>{cierre.titulo}</h2><p>{cierre.texto}</p></section>}
      {encuesta && !cierre && <form ref={formulario} onSubmit={enviar} noValidate>
        <div className="encuesta-intro"><h2>¿Cómo fue su experiencia con {MARCA.nombre}?</h2>
          <p><strong>{encuesta.empresa}</strong> · {encuesta.servicio} {encuesta.anio}</p>
          <p>Toma unos 2 minutos. Su empresa puede responderla una sola vez y las respuestas no se pueden cambiar después de enviarlas.</p></div>
        {encuesta.preguntas.map((p, i) => <Escala key={p.codigo} numero={i + 1} titulo={p.titulo} ayuda={p.ayuda} valores={DE_1_A_5} nombres={NIVELES} extremos={['Muy insatisfecho', 'Muy satisfecho']}
          valor={notas[p.codigo]} alElegir={v => setNotas(n => ({ ...n, [p.codigo]: v }))} noAplica={!p.obligatoria} error={revisar && notas[p.codigo] === undefined ? FALTA : undefined} />)}
        <Escala numero={encuesta.preguntas.length + 1} titulo={encuesta.recomendacion} valores={DE_0_A_10} extremos={['Nada probable', 'Muy probable']} valor={recomendacion} alElegir={setRecomendacion}
          error={revisar && recomendacion === null ? FALTA : undefined} />
        <label className="encuesta-campo"><span>{encuesta.comentario} <small>(opcional)</small></span><textarea rows={4} maxLength={4000} value={comentario} onChange={e => setComentario(e.target.value)} /></label>
        <div className="encuesta-persona">
          <label className="encuesta-campo"><span>Su nombre</span><input value={nombre} maxLength={200} autoComplete="name" aria-invalid={revisar && !nombre.trim()} onChange={e => setNombre(e.target.value)} />
            {revisar && !nombre.trim() && <span className="escala-error">Escriba su nombre.</span>}</label>
          <label className="encuesta-campo"><span>Cargo <small>(opcional)</small></span><input value={cargo} maxLength={150} autoComplete="organization-title" onChange={e => setCargo(e.target.value)} /></label>
        </div>
        <p className="encuesta-nota">{MARCA.nombre} guarda sus respuestas con el nombre de su empresa para evaluar y mejorar el servicio, y puede mostrarlas en las auditorías que recibe. No se publican.</p>
        {error && <p className="escala-error" role="alert">{error}</p>}
        <button className="boton encuesta-enviar" disabled={enviando}>{enviando && <LoaderCircle size={18} className="gira" aria-hidden />} {enviando ? 'Enviando…' : 'Enviar respuestas'}</button>
      </form>}
    </main>
  </>;
}

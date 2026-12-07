import { BASE_PUBLICA } from '../config/portal';
import { ErrorConsulta } from './consultas';

export interface PreguntaEncuesta { codigo: string; titulo: string; ayuda: string; obligatoria: boolean }
export interface Encuesta {
  estado: 'PENDIENTE' | 'VENCIDA' | 'RESPONDIDA'; empresa: string; servicio: string; anio: number; venceEn: string;
  preguntas: PreguntaEncuesta[]; recomendacion: string; comentario: string;
}
export interface RespuestaEncuesta { calificaciones: Record<string, number>; recomendacion: number; comentario: string; nombre: string; cargo: string }

async function pedir(ruta: string, opciones?: RequestInit): Promise<Response> {
  let r: Response;
  try { r = await fetch(`${BASE_PUBLICA}/encuestas/${ruta}`, opciones); }
  catch { throw new ErrorConsulta('Sin conexión', 'Revise su conexión a internet e intente de nuevo. Sus respuestas siguen en la página.'); }
  if (r.status === 404) throw new ErrorConsulta('Encuesta no encontrada', 'Abra el enlace completo, tal como llegó en el correo. Si el problema sigue, escríbanos.');
  if (!r.ok) {
    const p = await r.json().catch(() => ({})) as { detail?: string };
    throw new ErrorConsulta('No pudimos continuar', p.detail || 'Intente de nuevo en unos minutos.');
  }
  return r;
}

export const verEncuesta = (token: string) => pedir(encodeURIComponent(token)).then(r => r.json() as Promise<Encuesta>);
export const responderEncuesta = (token: string, respuesta: RespuestaEncuesta) =>
  pedir(`${encodeURIComponent(token)}/respuesta`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(respuesta) }).then(() => undefined);

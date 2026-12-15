import { Archive, CheckCheck, Inbox, Mails, SendHorizontal, ShieldAlert, type LucideIcon } from 'lucide-react';
import { NO_DESEADOS, type MailQuery, type MailState, type MailType } from '../../lib/api';

/**
 * Las carpetas de la bandeja, como en un programa de correo. «Enviados» es lo que salió; «Todos», lo recibido y lo enviado juntos (sin lo no
 * deseado); las demás son vistas sobre el estado y el tipo del correo recibido: mover de carpeta es cambiar el estado
 */
export type Carpeta = 'PENDIENTES' | 'ATENDIDOS' | 'ENVIADOS' | 'TODOS' | 'NO_DESEADO' | 'DESCARTADOS';

export const CARPETAS: Record<Carpeta, { nombre: string; icono: LucideIcon; vacio: string }> = {
  PENDIENTES: { nombre: 'Pendientes', icono: Inbox, vacio: 'Todo al día. Los correos nuevos aparecen aquí solos.' },
  TODOS: { nombre: 'Todos', icono: Mails, vacio: 'No hay correos.' },
  ENVIADOS: { nombre: 'Enviados', icono: SendHorizontal, vacio: 'Aún no se ha enviado ningún correo desde aquí.' },
  ATENDIDOS: { nombre: 'Atendidos', icono: CheckCheck, vacio: 'Aún no hay correos atendidos.' },
  DESCARTADOS: { nombre: 'Descartados', icono: Archive, vacio: 'No hay correos descartados.' },
  NO_DESEADO: { nombre: 'No deseado', icono: ShieldAlert, vacio: 'No hay correo no deseado pendiente.' },
};
export const ORDEN_CARPETAS = Object.keys(CARPETAS) as Carpeta[];
/** Lo no deseado se descarta en bloque para todos los buzones a la vez: su carpeta solo está en «Todos los buzones» */
export const carpetasDe = (cuenta: string) => ORDEN_CARPETAS.filter(c => !cuenta || c !== 'NO_DESEADO');

/** Las carpetas que se leen de la lista de correos recibidos; «Enviados» y «Todos» tienen su propia lista */
export type CarpetaRecibidos = Exclude<Carpeta, 'ENVIADOS' | 'TODOS'>;
const CONSULTA: Record<CarpetaRecibidos, MailQuery> = {
  PENDIENTES: { sinAtender: true }, ATENDIDOS: { estado: 'ATENDIDO' }, NO_DESEADO: { soloNoDeseados: true, sinAtender: true }, DESCARTADOS: { estado: 'DESCARTADO' },
};
export const consultaDe = (c: CarpetaRecibidos): MailQuery => CONSULTA[c];

/** ¿Un correo con ese estado y tipo sigue en la carpeta? Así una fila se va de la lista al instante, sin esperar a recargar */
export function encaja(carpeta: Carpeta, estado: MailState, tipo: MailType) {
  const abierto = estado === 'NUEVO' || estado === 'EN_CURSO', noDeseado = NO_DESEADOS.includes(tipo);
  switch (carpeta) {
    case 'PENDIENTES': return abierto && !noDeseado;
    case 'NO_DESEADO': return abierto && noDeseado;
    case 'ATENDIDOS': return estado === 'ATENDIDO' && !noDeseado;
    case 'DESCARTADOS': return estado === 'DESCARTADO' && !noDeseado;
    case 'TODOS': return !noDeseado;
    case 'ENVIADOS': return false;
  }
}

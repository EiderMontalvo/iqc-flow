import { Archive, CheckCheck, Inbox, Mails, SendHorizontal, ShieldAlert, type LucideIcon } from 'lucide-react';
import { NO_DESEADOS, type MailQuery, type MailState, type MailType } from '../../lib/api';

/** Las carpetas de la bandeja. Salvo «Enviados», son vistas sobre el estado y el tipo del correo: mover de carpeta es cambiar el estado */
export type Carpeta = 'PENDIENTES' | 'ATENDIDOS' | 'ENVIADOS' | 'TODOS' | 'NO_DESEADO' | 'DESCARTADOS';

export const CARPETAS: Record<Carpeta, { nombre: string; icono: LucideIcon; vacio: string }> = {
  PENDIENTES: { nombre: 'Pendientes', icono: Inbox, vacio: 'Todo al día. Los correos nuevos aparecen aquí solos.' },
  ATENDIDOS: { nombre: 'Atendidos', icono: CheckCheck, vacio: 'Aún no hay correos atendidos.' },
  ENVIADOS: { nombre: 'Enviados', icono: SendHorizontal, vacio: 'Aún no se ha enviado ningún correo desde aquí.' },
  TODOS: { nombre: 'Todos', icono: Mails, vacio: 'No hay correos.' },
  NO_DESEADO: { nombre: 'No deseado', icono: ShieldAlert, vacio: 'No hay correo no deseado pendiente.' },
  DESCARTADOS: { nombre: 'Descartados', icono: Archive, vacio: 'No hay correos descartados.' },
};
export const ORDEN_CARPETAS = Object.keys(CARPETAS) as Carpeta[];

const CONSULTA: Record<Exclude<Carpeta, 'ENVIADOS'>, MailQuery> = {
  PENDIENTES: { sinAtender: true }, ATENDIDOS: { estado: 'ATENDIDO' }, TODOS: {}, NO_DESEADO: { soloNoDeseados: true, sinAtender: true }, DESCARTADOS: { estado: 'DESCARTADO' },
};
export const consultaDe = (c: Carpeta): MailQuery => c === 'ENVIADOS' ? {} : CONSULTA[c];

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

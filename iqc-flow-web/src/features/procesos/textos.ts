import type { FormState, ProcessArea, ProcessForm, ProcessState, ProcessSummary } from '../../lib/api';

export const ESTADOS: Record<ProcessState, string> = { ABIERTO: 'En curso', TERMINADO: 'Terminado', RECHAZADO: 'Rechazado', CANCELADO: 'Cancelado' };
export const TONO_ESTADO: Record<ProcessState, string> = { ABIERTO: 'cot-enviada', TERMINADO: 'cot-aceptada', RECHAZADO: 'cot-rechazada', CANCELADO: 'cot-anulada' };

/** «Recibido firmado» solo si ese documento lo firma el cliente */
export const estadoDe = (estado: FormState, firmaCliente: boolean) =>
  ({ PENDIENTE: 'Pendiente', ENVIADO: 'Enviado', LISTO: firmaCliente ? 'Recibido firmado' : 'Listo', NO_APLICA: 'No aplica' })[estado];
export const TONO_FORMATO: Record<FormState, string> = { PENDIENTE: 'cot-borrador', ENVIADO: 'cot-enviada', LISTO: 'cot-aceptada', NO_APLICA: 'cot-anulada' };

export const codigoDe = (f: Pick<ProcessForm, 'codigo' | 'version'>) => [f.codigo, f.version && `versión ${f.version}`].filter(Boolean).join(', ');
export const dias = (n: number) => n === 0 ? 'desde hoy' : n === 1 ? '1 día' : `${n} días`;
export const normasDe = (p: ProcessSummary) => p.normas.map(n => n.designacion).join(', ');
/** Las vigilancias no emiten certificado: no hay nada que publicar */
export const publica = (p: ProcessSummary) => !p.tipo.startsWith('VIGILANCIA');

export interface Filtros { texto: string; esquema: string; espera: ProcessArea | ''; paso: string; atrasados: boolean }
export const SIN_FILTROS: Filtros = { texto: '', esquema: '', espera: '', paso: '', atrasados: false };
const plano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** `sin` deja fuera un filtro, para contar qué opciones de ese mismo filtro tienen procesos */
export function coincide(p: ProcessSummary, f: Filtros, sin?: keyof Filtros) {
  return (sin === 'texto' || plano(f.texto).trim().split(/\s+/).every(t => plano(`${p.cliente.nombre} ${p.cliente.documento ?? ''}`).includes(t)))
    && (sin === 'esquema' || !f.esquema || p.esquema === f.esquema)
    && (sin === 'espera' || !f.espera || p.esperaA === f.espera)
    && (sin === 'paso' || !f.paso || p.paso === f.paso)
    && (sin === 'atrasados' || !f.atrasados || p.atrasado);
}

/** Opciones de un filtro que tienen procesos, con cuántos */
export function contar(lista: ProcessSummary[], clave: (p: ProcessSummary) => [string, string]) {
  const cuenta = new Map<string, { codigo: string; nombre: string; total: number }>();
  for (const p of lista) {
    const [codigo, nombre] = clave(p), previo = cuenta.get(codigo);
    if (previo) previo.total++; else cuenta.set(codigo, { codigo, nombre, total: 1 });
  }
  return [...cuenta.values()];
}

/** Una empresa puede tener varios procesos (uno por acreditadora). Primero las que tienen algo atrasado; luego, por nombre */
export function porEmpresa(lista: ProcessSummary[]) {
  const empresas = new Map<string, ProcessSummary[]>();
  for (const p of lista) empresas.set(p.cliente.id, [...empresas.get(p.cliente.id) ?? [], p]);
  return [...empresas.values()].sort((a, b) => Number(b.some(p => p.atrasado)) - Number(a.some(p => p.atrasado)) || a[0].cliente.nombre.localeCompare(b[0].cliente.nombre));
}

import type { EvidenceType, QuoteEvidence } from '../../lib/api';
import { kb } from '../../lib/format';

/** En el orden del proceso, que es como las pide un auditor */
export const TIPOS_EVIDENCIA: Record<EvidenceType, string> = {
  SOLICITUD: 'Solicitud del cliente', CALCULO_DIAS: 'Cálculo de días', PROPUESTA: 'Propuesta enviada',
  RESPUESTA: 'Respuesta del cliente', CONTRATO: 'Contrato', OTRO: 'Otro',
};
export const ORDEN_EVIDENCIA = Object.keys(TIPOS_EVIDENCIA) as EvidenceType[];

/** Los mismos formatos y el mismo tope que revisa el servidor */
export const ACEPTA_EVIDENCIA = '.pdf,.png,.jpg,.jpeg,.webp,.heic,.docx,.xlsx,.pptx,.doc,.xls,.eml,.msg,.txt,.csv';
const MAXIMO = 15 * 1024 * 1024;

/** Por qué no se puede guardar un archivo, o nada si se puede */
export function problemaDe(archivo: File): string {
  if (!archivo.size) return `«${archivo.name}» está vacío o es una carpeta.`;
  if (archivo.size > MAXIMO) return `«${archivo.name}» pesa ${kb(archivo.size)}: el máximo es 15 MB.`;
  if (!ACEPTA_EVIDENCIA.split(',').some(e => archivo.name.toLowerCase().endsWith(e))) return `«${archivo.name}» no se admite. Usa PDF, imágenes, Word, Excel, PowerPoint, correos (.eml, .msg) o texto.`;
  return '';
}

export const textoFaltantes = (faltantes: EvidenceType[]) => faltantes.map(t => TIPOS_EVIDENCIA[t].toLowerCase()).join(', ');
export const vigentes = (todas: QuoteEvidence[]) => todas.filter(e => !e.retiradaEn);

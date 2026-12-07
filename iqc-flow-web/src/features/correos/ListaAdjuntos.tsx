import { FileText, Image } from 'lucide-react';
import type { MailAttachment } from '../../lib/api';
import { kb } from '../../lib/format';

/** Los adjuntos de un correo, recibido o enviado, para descargarlos */
export function ListaAdjuntos({ adjuntos, url }: { adjuntos: MailAttachment[]; url: (indice: number) => string }) {
  return <ul className="correo-adjuntos">{adjuntos.map(a => { const Dibujo = a.tipo.startsWith('image/') ? Image : FileText; return <li key={a.indice}>
    <a href={url(a.indice)} download title={`Descargar ${a.nombre}`}><Dibujo size={20} aria-hidden /><span><strong>{a.nombre}</strong><span>{kb(a.tamano)}</span></span></a></li>; })}</ul>;
}

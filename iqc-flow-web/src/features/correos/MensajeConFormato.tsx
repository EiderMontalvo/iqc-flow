import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { MailContent } from '../../lib/api';
import { Boton } from '../../components/ui/Boton';

/** Lo que el correo no define. Es una hoja blanca también en el tema oscuro: los colores de una firma están pensados para fondo blanco */
const ESTILO = `html{color-scheme:light}html,body{margin:0;padding:0}body{display:flow-root;overflow-x:auto;overflow-y:hidden;background:#fff;color:#1f2430;font:15px/1.55 Aptos,Calibri,"Segoe UI",system-ui,sans-serif;overflow-wrap:break-word}
a{color:#0b57d0}img{max-width:100%;height:auto}p.MsoNormal,li.MsoNormal,div.MsoNormal{margin-top:0;margin-bottom:0}pre{white-space:pre-wrap}
blockquote{margin:8px 0;padding-left:12px;border-left:1px solid #c9ced8}summary{width:fit-content;margin:12px 0;color:#5a6273;font-size:13px;cursor:pointer}`;

/**
 * El correo con su formato: negritas, enlaces, firma y logos. El servidor ya lo limpió y aquí va además en un marco aislado: sin
 * `allow-scripts` y con una política que no deja cargar nada salvo imágenes. `allow-same-origin` solo sirve para medir su alto.
 */
export function MensajeConFormato({ contenido, imagenesAlAbrir }: { contenido: MailContent & { html: string }; imagenesAlAbrir: boolean }) {
  const marco = useRef<HTMLIFrameElement>(null), [alto, setAlto] = useState(120), [imagenes, setImagenes] = useState(imagenesAlAbrir), [cargas, setCargas] = useState(0);
  const documento = useMemo(() => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${imagenes ? ' https:' : ''}"><meta name="referrer" content="no-referrer"><style>${ESTILO}${imagenes ? '' : 'img[src^="https:"]{display:none}'}</style></head><body>${contenido.html}</body></html>`, [contenido.html, imagenes]);

  // El marco mide lo que mide el mensaje (cambia al llegar una imagen o al desplegar lo citado): se desplaza la lectura, no el marco
  useEffect(() => {
    const doc = marco.current?.contentDocument;
    if (!cargas || !doc?.body) return;
    const medir = () => setAlto(Math.ceil(doc.body.getBoundingClientRect().height) + (doc.body.scrollWidth > doc.body.clientWidth ? 16 : 0));
    // Con el foco dentro del mensaje, los atajos de la bandeja siguen funcionando
    const tecla = (e: KeyboardEvent) => {
      const copia = new KeyboardEvent('keydown', { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, repeat: e.repeat, cancelable: true });
      if (!window.dispatchEvent(copia)) e.preventDefault();
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(doc.body); doc.addEventListener('keydown', tecla);
    return () => { observador.disconnect(); doc.removeEventListener('keydown', tecla); };
  }, [cargas]);

  return <>
    {!imagenes && contenido.imagenesExternas > 0 && <p className="correo-imagenes"><ImageOff size={16} aria-hidden />
      <span>Imágenes externas ocultas por privacidad.</span>
      <Boton variante="texto" pequeno onClick={() => setImagenes(true)}>Mostrar imágenes</Boton></p>}
    <div className="correo-formato"><iframe ref={marco} title="Mensaje" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"
      srcDoc={documento} style={{ height: alto }} onLoad={() => setCargas(n => n + 1)} /></div>
  </>;
}

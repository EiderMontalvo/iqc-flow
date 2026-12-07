import { RAIZ } from './config/portal';
import { tokenDeRuta } from './lib/seguridad';
import { Verificacion } from './vistas/Verificacion';
import { VistaEncuesta } from './vistas/VistaEncuesta';
import { VistaQr } from './vistas/VistaQr';

/**
 * Tres rutas, sin enrutador: la portada (`/`), la encuesta de un cliente (`/encuesta/<token>`) y cualquier otra, que es el
 * identificador de un QR (`/<token>`).
 * Apache sirve `index.html` para todas ellas (el `.htaccess` lo genera vite.config.ts).
 */
export function App() {
  const token = tokenDeRuta(window.location.pathname, RAIZ);
  const encuesta = token?.match(/^encuesta\/([\w-]+)$/)?.[1];
  return <div className="pagina">
    {encuesta ? <VistaEncuesta token={encuesta} /> : token ? <VistaQr token={token} /> : <Verificacion />}
  </div>;
}

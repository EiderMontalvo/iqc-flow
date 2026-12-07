import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { errorText } from '../../lib/format';

/** El correo tal como llegará, con la firma y el logo. Va en un marco aislado (`sandbox`): no ejecuta nada ni toca el panel */
export function VistaPrevia({ cuenta, cuerpo }: { cuenta: string; cuerpo: string }) {
  const [html, setHtml] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    let activo = true;
    api.mailPreview(cuenta, cuerpo).then(r => { if (activo) { setHtml(r.html); setError(''); } }).catch(e => { if (activo) setError(errorText(e)); });
    return () => { activo = false; };
  }, [cuenta, cuerpo]);
  if (error) return <p className="form-error redactar-previa-error" role="alert">{error}</p>;
  return <iframe className="redactar-previa" title="Vista previa del correo" sandbox="" srcDoc={html} aria-busy={!html} />;
}

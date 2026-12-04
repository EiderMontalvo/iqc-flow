import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { MARCA } from './config/portal';
import './estilos/index.css';

document.title = `Validación de certificados · ${MARCA.nombre}`;

// La serif del nombre del titular solo aparece en los resultados, así que el navegador la bajaba recién al mostrarlos y
// el nombre cambiaba de letra a la vista. Se pide al abrir la página para que ya esté lista al consultar
document.fonts?.load('600 1em "Source Serif 4"').catch(() => undefined);

ReactDOM.createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

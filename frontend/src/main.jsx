import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { modo } from './config.js';
import { supabaseAuth } from './services/supabaseAuth.js';
import './index.css';

// Los enlaces de correo de Supabase (confirmación, recuperación, invitación) vuelven con
// #access_token=... en la URL. Se leen antes de montar el enrutador, que también usa el "#".
const retorno = modo.esReal ? supabaseAuth.procesarRetorno() : null;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App retorno={retorno} />
  </React.StrictMode>,
);

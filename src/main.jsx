import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'

const requiredEnvVars = ['VITE_BASE44_APP_ID', 'VITE_BASE44_BACKEND_URL'];
const missingEnvVars = requiredEnvVars.filter((name) => !import.meta.env[name]);

if (missingEnvVars.length > 0) {
  console.error(
    `[Startup] Missing required environment variable(s): ${missingEnvVars.join(', ')}. ` +
    'Configure them in the Vercel project environment settings.'
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  // <React.StrictMode>
  <App />
  // </React.StrictMode>,
)

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:beforeUpdate' }, '*');
  });
  import.meta.hot.on('vite:afterUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:afterUpdate' }, '*');
  });
}




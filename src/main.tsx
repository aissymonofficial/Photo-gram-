import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installGlobalApiRouter } from './utils/apiConfig';
import App from './App.tsx';
import './index.css';

// Route `/api/*` requests and Telegram media streams to VITE_API_BASE_URL when split-deployed
installGlobalApiRouter();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

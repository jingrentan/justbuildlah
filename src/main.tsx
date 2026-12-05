/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__loadDemoGenerator = () =>
    import('./utils/hackathonDemoGenerator');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

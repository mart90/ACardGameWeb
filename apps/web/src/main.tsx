import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/tokens.css';
import './styles/global.css';

// Dev-only scenario loader (`__acgDev.loadScenario('combat')` in the console); not in builds.
if (import.meta.env.DEV) void import('./game/dev');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

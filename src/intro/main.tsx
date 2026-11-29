import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import IntroApp from './IntroApp.tsx';
import './intro.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <IntroApp />
  </StrictMode>,
);

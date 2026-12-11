import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initNative } from './native/sync';
import { initWebPush } from './push/client';
import { isArtifact } from './native/artifactEnv';
import { playIntro } from './intro';
import './index.css';

initNative();
initWebPush();
if (isArtifact()) document.documentElement.classList.add('in-artifact');
// Programs, logs and checks live in this browser's storage: ask it not to clear them when space runs low.
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
playIntro();

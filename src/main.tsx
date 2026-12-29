import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/manrope';
import './styles.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // A newer service worker took over: reload once so the page runs the new bundle.
    if (hadController) window.location.reload();
  });

  window.addEventListener('load', () => {
    const swUrl = new URL('./sw.js', window.location.href).toString();
    navigator.serviceWorker
      .register(swUrl, { scope: './', updateViaCache: 'none' })
      .then((registration) => {
        const checkForUpdate = () => {
          if (navigator.onLine !== false) void registration.update().catch(() => undefined);
        };
        window.addEventListener('online', checkForUpdate);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkForUpdate();
        });
      })
      .catch(() => {
        // Offline caching is an enhancement; the app still works without it.
      });
  });
}

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const NON_BLOCKING_FONT_SHEETS = [
  'https://fontsapi.zeoseven.com/256/main/result.css',
  'https://fontsapi.zeoseven.com/79/main/result.css',
  'https://fontsapi.zeoseven.com/22/main/result.css',
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400;1,600&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500;600;700&display=swap',
];

/**
 * Loads editorial WebFont stylesheets asynchronously after First Paint
 * so external font CDNs (especially Google Fonts on restricted networks)
 * never block initial rendering or cause white-screen timeouts.
 */
function loadWebFontsNonBlocking() {
  if (typeof document === 'undefined') return;
  const inject = () => {
    for (const href of NON_BLOCKING_FONT_SHEETS) {
      if (document.querySelector(`link[data-orca-font="${href}"]`)) continue;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.crossOrigin = 'anonymous';
      link.media = 'print';
      link.dataset.orcaFont = href;
      link.addEventListener('load', () => {
        link.media = 'all';
      });
      document.head.appendChild(link);
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => requestAnimationFrame(inject), {
      once: true,
    });
  } else {
    requestAnimationFrame(inject);
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

loadWebFontsNonBlocking();

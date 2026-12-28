import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ASSETS } from './assets';
import './styles.css';
import { initialTheme, applyTheme } from './theme';
applyTheme(initialTheme(), false);
// Image assets are embedded data URIs (see assets.ts); expose the ones CSS needs as variables.
const rootStyle = document.documentElement.style;
rootStyle.setProperty('--asset-sky', `url("${ASSETS.sky}")`);
rootStyle.setProperty('--asset-bg-field', `url("${ASSETS.bgField}")`);
rootStyle.setProperty('--asset-bg-snow', `url("${ASSETS.bgSnow}")`);
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

// Kill switch: a previous service worker intercepted sprite requests and left
// images pending. Unregister it and clear its caches on every load.
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.getRegistrations()
    .then(regs => Promise.all(regs.map(r => r.unregister())))
    .then(() => {
      // The old worker may still control this load and hang image requests;
      // reload once (guarded) so the page comes back uncontrolled.
      if (hadController && !sessionStorage.getItem('pn-sw-killed')) {
        sessionStorage.setItem('pn-sw-killed', '1');
        location.reload();
      }
    }).catch(() => {});
}
if ('caches' in window) {
  caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).catch(() => {});
}

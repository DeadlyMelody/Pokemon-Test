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

// Any CDN sprite that fails falls back to the raw-GitHub mirror once.
window.addEventListener('error', (e: any) => {
  const img = e.target;
  if (img?.tagName === 'IMG' && String(img.src).includes('cdn.jsdelivr.net/gh/PokeAPI/sprites@master/'))
    img.src = String(img.src).replace('https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/', 'https://raw.githubusercontent.com/PokeAPI/sprites/master/');
}, true);
// Cache-first for sprite CDNs: repeat battles paint instantly, offline-safe.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

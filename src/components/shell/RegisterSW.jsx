'use client';
// Registers the service worker (public/sw.js) in production builds only, so dev reloads stay uncached.
import { useEffect } from 'react';

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const reg = () => navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch((e) => console.warn('Service worker not registered', e));
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg, { once: true });
  }, []);
  return null;
}

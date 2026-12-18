'use client';
// "Install app" chip for phones. Android/Chrome: uses the browser's install prompt.
// iPhone/iPad Safari has no prompt API, so it shows the Share → Add to Home Screen hint instead.
import { useEffect, useState } from 'react';
import { Btn, BrandMark } from '@/components/ui';

const KEY = 'aera-install-dismissed';

export function InstallPrompt() {
  const [evt, setEvt] = useState(null); const [ios, setIos] = useState(false);
  useEffect(() => {
    let dismissed = false; try { dismissed = !!localStorage.getItem(KEY); } catch { /* storage blocked */ }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (dismissed || standalone) return;
    const ua = window.navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
    const t = isIos && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua) ? setTimeout(() => setIos(true), 4000) : null;
    const h = (e) => { e.preventDefault(); setEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => { window.removeEventListener('beforeinstallprompt', h); if (t) clearTimeout(t); };
  }, []);
  const close = () => { setEvt(null); setIos(false); try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };
  if (!evt && !ios) return null;
  return <div className="install" role="dialog" aria-label="Install Aera Bengaluru">
    <BrandMark size={36} />
    <div><b>Install Aera Bengaluru</b><span>{evt ? 'Open it from your home screen, full screen.' : 'Tap Share, then “Add to Home Screen”.'}</span></div>
    {evt && <Btn v="primary" sm onClick={async () => { evt.prompt(); try { await evt.userChoice; } catch { /* ignore */ } close(); }}>Install</Btn>}
    <Btn v="ghost" sm icon="x" aria-label="Dismiss" onClick={close} />
  </div>;
}

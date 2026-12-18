'use client';
import { useEffect } from 'react';

export function OfflineRetry() {
  useEffect(() => { const h = () => window.location.reload(); window.addEventListener('online', h); return () => window.removeEventListener('online', h); }, []);
  return <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Try again</button>;
}

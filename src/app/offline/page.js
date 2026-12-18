import { BrandMark } from '@/components/ui';
import { OfflineRetry } from './retry';

export const metadata = { title: 'Offline' };

// Shown by the service worker when a page can't be loaded because there is no network.
export default function Offline() {
  return <div className="auth"><div className="auth-card">
    <div className="auth-brand"><BrandMark size={36} /><div><b>Aera Bengaluru</b><small>No internet connection</small></div></div>
    <h1>You&apos;re offline</h1>
    <p className="muted">Aera Bengaluru needs the internet to load and save your data. Check your Wi-Fi or mobile data, then try again.</p>
    <OfflineRetry />
  </div></div>;
}

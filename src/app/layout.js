import './globals.css';
import { RegisterSW } from '@/components/shell/RegisterSW';

export const metadata = {
  title: { default: 'ScentDesk', template: '%s · ScentDesk' },
  description: 'Subscription, renewal, billing and accounts for air-freshener service businesses.',
  applicationName: 'ScentDesk',
  robots: { index: false, follow: false },
  // iPhone / iPad: open full screen from the home screen
  appleWebApp: { capable: true, title: 'ScentDesk', statusBarStyle: 'default' },
  formatDetection: { telephone: false, email: false, address: false },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f766e', colorScheme: 'light' };

export default function RootLayout({ children }) {
  return <html lang="en-IN"><body>{children}<RegisterSW /></body></html>;
}

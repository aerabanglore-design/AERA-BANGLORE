// Web app manifest (served at /manifest.webmanifest): lets Android and iPhone install Aera Bengaluru to the home screen.
export default function manifest() {
  return {
    id: '/',
    name: 'Aera Bengaluru',
    short_name: 'Aera',
    description: 'Aera Consumer Products – Bengaluru subscription, renewal, billing and service ERP.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f3f4f6',
    theme_color: '#0f766e',
    categories: ['business', 'productivity', 'finance'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Renewals', url: '/renewals', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Bills', url: '/bills', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}

import { Suspense } from 'react';
import { ErpProvider } from '@/components/shell/ErpProvider';
// Every ERP screen shares one client-side provider: auth/admin gate, company data, sync, sidebar.
export default function ErpLayout({ children }) {
  return <Suspense><ErpProvider>{children}</ErpProvider></Suspense>;
}

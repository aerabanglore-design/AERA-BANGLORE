import Link from 'next/link';
export default function NotFound() {
  return <div className="auth"><div className="auth-card"><h1>Page not found</h1><p className="muted">That address doesn’t exist.</p><Link className="btn btn-primary" href="/dashboard">Go to dashboard</Link></div></div>;
}

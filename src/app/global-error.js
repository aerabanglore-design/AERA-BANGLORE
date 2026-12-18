'use client';
export default function GlobalError({ reset }) {
  return <html lang="en-IN"><body style={{ fontFamily: 'system-ui', padding: 32 }}><h1>Something went wrong</h1><p>Your saved data is safe. Reload the page to continue.</p><button onClick={() => reset()}>Try again</button></body></html>;
}

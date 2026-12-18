import { NextResponse } from 'next/server';
import { DEMO } from '@/lib/env';
import { updateSession } from '@/lib/supabase/proxy';

// Next.js 16 "proxy" (formerly middleware): runs before every page request.
export async function proxy(request) {
  if (DEMO) return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|icons/|sw.js|manifest.webmanifest|offline|robots.txt).*)'],
};

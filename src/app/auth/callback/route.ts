import { NextResponse } from 'next/server';
import { createClient } from '@/server/supabase/server';

export const dynamic = 'force-dynamic';

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Memastikan parameter redirect `next` hanya menuju path relatif same-origin
 * untuk mencegah open redirect (SECURITY.md S-01/S-05).
 */
function sanitizeNextPath(next: string | null, origin: string): string {
  if (!next || typeof next !== 'string') {
    return '/dashboard';
  }
  if (hasControlChar(next)) {
    return '/dashboard';
  }
  const candidate = next.trim();
  if (
    !candidate.startsWith('/') ||
    candidate.startsWith('//') ||
    candidate.includes('\\')
  ) {
    return '/dashboard';
  }
  try {
    const base = new URL(origin);
    const resolved = new URL(candidate, base);
    if (resolved.origin !== base.origin) {
      return '/dashboard';
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return '/dashboard';
  }
}

/**
 * Route handler untuk menerima redirect callback dari Supabase Auth
 * (misalnya konfirmasi email, magic link, atau reset password).
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get('code');
  const origin = requestUrl.origin;
  const next = sanitizeNextPath(requestUrl.searchParams.get('next'), origin);

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch {
      // Abaikan dan alihkan ke login
    }
  }

  return NextResponse.redirect(`${origin}/login?confirmed=true`);
}

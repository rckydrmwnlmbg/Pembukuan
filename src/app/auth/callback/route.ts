import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/server/supabase/server';

export const dynamic = 'force-dynamic';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'invite',
  'signup',
  'recovery',
  'magiclink',
  'email_change',
  'email',
]);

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
  const tokenHash = requestUrl.searchParams.get('token_hash');
  const rawType = requestUrl.searchParams.get('type');
  const origin = requestUrl.origin;

  const rawNext =
    requestUrl.searchParams.get('next') ??
    (rawType === 'invite' || rawType === 'recovery'
      ? '/set-password'
      : '/dashboard');
  const next = sanitizeNextPath(rawNext, origin);

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch {
      // Jatuh ke redirect link_invalid di bawah
    }
  } else if (tokenHash && rawType && ALLOWED_OTP_TYPES.has(rawType as EmailOtpType)) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: rawType as EmailOtpType,
      });
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    } catch {
      // Jatuh ke redirect link_invalid di bawah
    }
  }

  return NextResponse.redirect(`${origin}/login?auth_error=link_invalid`);
}

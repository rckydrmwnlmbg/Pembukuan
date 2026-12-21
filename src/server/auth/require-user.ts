import 'server-only';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { createClient } from '@/server/supabase/server';
import { isDemoModeEnabled } from '@/server/env';
import { HttpError } from '@/server/http/errors';

export interface RequireUserOptions {
  /**
   * Jika true (default untuk halaman / Server Component), lakukan redirect('/login') atau redirect('/login/mfa').
   * Jika false (default untuk Route Handler API), lemparkan HttpError(401) atau HttpError(403).
   */
  redirectOnFailure?: boolean;
}

/**
 * Memastikan sesi pengguna valid (lewat getUser(), BUKAN getSession())
 * dan telah menyelesaikan verifikasi MFA TOTP (AAL2) sesuai SECURITY.md S-01 & OI-02.
 */
export async function requireUser(options: RequireUserOptions = {}) {
  const { redirectOnFailure = true } = options;

  let demoSession: string | undefined;
  try {
    const cookieStore = await cookies();
    demoSession = cookieStore.get('kasdapur_session')?.value;
  } catch {
    demoSession = undefined;
  }

  const isDemoAllowed = isDemoModeEnabled();

  // Prioritaskan sesi Supabase Auth nyata.
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    supabase = undefined;
  }

  if (supabase) {
    let user = null;
    let userError: unknown = null;
    let aalLevel: string | null | undefined = null;

    try {
      const { data, error } = await supabase.auth.getUser();
      user = data?.user ?? null;
      userError = error;

      if (!userError && user) {
        const { data: aal } =
          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        aalLevel = aal?.currentLevel;
      }
    } catch {
      user = null;
      userError = new Error('auth_service_unavailable');
    }

    if (!userError && user) {
      if (aalLevel !== 'aal2') {
        if (!redirectOnFailure) {
          throw new HttpError(
            403,
            'Verifikasi autentikasi dua faktor (MFA AAL2) diperlukan.',
          );
        }
        redirect('/login/mfa');
      }

      return { supabase, user };
    }
  }

  // Fallback ke sesi demo lokal hanya jika mode demo aktif secara eksplisit.
  if (isDemoAllowed && demoSession === 'authenticated') {
    let supabaseClient;
    try {
      supabaseClient = await createClient();
    } catch {
      supabaseClient = {
        auth: {
          getUser: async () => ({
            data: {
              user: {
                id: '00000000-0000-4000-8000-000000000001',
                email: 'maker@sintetis.example',
                app_metadata: {},
                user_metadata: {},
                aud: 'authenticated',
                created_at: '2026-03-01T00:00:00.000Z',
              },
            },
            error: null,
          }),
          mfa: {
            getAuthenticatorAssuranceLevel: async () => ({
              data: { currentLevel: 'aal2', nextLevel: null },
              error: null,
            }),
          },
        },
      } as unknown as Awaited<ReturnType<typeof createClient>>;
    }

    return {
      supabase: supabaseClient,
      user: {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'maker@sintetis.example',
        app_metadata: {},
        user_metadata: {},
        aud: 'authenticated',
        created_at: '2026-03-01T00:00:00.000Z',
      } as unknown as NonNullable<
        Awaited<ReturnType<typeof createClient>>['auth']['getUser']
      > extends { data: { user: infer U } }
        ? NonNullable<U>
        : never,
    };
  }

  if (!redirectOnFailure) {
    throw new HttpError(
      401,
      'Sesi tidak valid atau telah berakhir. Silakan login terlebih dahulu.',
    );
  }
  redirect('/login');
}

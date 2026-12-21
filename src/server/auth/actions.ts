'use server';

import { cookies } from 'next/headers';
import { createClient } from '@/server/supabase/server';
import { isDemoModeEnabled } from '@/server/env';
import { HttpError } from '@/server/http/errors';
import { loginLimiter, mfaLimiter } from '@/server/security/rate-limit';
import { validatePassword } from '@/lib/validation/password';

/**
 * Server action untuk proses login:
 * Otentikasi langsung dengan Supabase Auth pengguna nyata.
 */
export async function signInAction(formData: {
  email: string;
  password: string;
}): Promise<{
  success?: boolean;
  needMfa?: boolean;
  mfaMode?: 'enroll' | 'challenge';
  error?: string;
  isDemo?: boolean;
}> {
  const { email, password } = formData;

  if (!email || !password) {
    return { error: 'Email dan kata sandi wajib diisi.' };
  }

  const cleanEmail = email.trim().toLowerCase();

  const limited = await loginLimiter.limit(`login:${cleanEmail}`);
  if (!limited.success) {
    return {
      error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.',
    };
  }

  // Akun demo lokal hanya aktif jika mode demo diaktifkan secara eksplisit.
  if (
    isDemoModeEnabled() &&
    cleanEmail === 'maker@sintetis.example' &&
    password === 'demo1234'
  ) {
    const cookieStore = await cookies();
    cookieStore.set('kasdapur_session', 'authenticated', {
      path: '/',
      httpOnly: false,
      sameSite: 'lax',
      secure: false,
      maxAge: 60 * 60 * 12,
    });
    return { needMfa: true, mfaMode: 'challenge', isDemo: true };
  }

  try {
    const cookieStore = await cookies();
    cookieStore.delete('kasdapur_session');

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      return { error: 'Email atau kata sandi salah.' };
    }

    if (!data.user) {
      return { error: 'Email atau kata sandi salah.' };
    }

    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
    if (verifiedTotp) {
      return { needMfa: true, mfaMode: 'challenge', isDemo: false };
    }
    return { needMfa: true, mfaMode: 'enroll', isDemo: false };
  } catch {
    return {
      error: 'Gagal menghubungi server autentikasi. Coba lagi beberapa saat lagi.',
    };
  }
}

/**
 * Server action untuk menetapkan kata sandi baru (bagi pengguna undangan atau ubah sandi).
 * Menerapkan batas minimal 12 karakter dan menolak sandi lemah umum (PRD FR-F1.3).
 */
export async function setPasswordAction(formData: {
  password: string;
}): Promise<{
  success?: boolean;
  error?: string;
}> {
  const { password } = formData;
  const validation = validatePassword(password);
  if (!validation.valid) {
    return { error: validation.error };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return {
        error: 'Sesi tidak ditemukan atau telah berakhir. Silakan login kembali.',
      };
    }

    const limited = await loginLimiter.limit(`setpw:${user.id}`);
    if (!limited.success) {
      return {
        error: 'Terlalu banyak percobaan ubah kata sandi. Coba lagi dalam 15 menit.',
      };
    }

    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      return {
        error: 'Gagal memperbarui kata sandi. Pastikan kata sandi memenuhi kebijakan keamanan.',
      };
    }

    return { success: true };
  } catch {
    return {
      error: 'Gagal memperbarui kata sandi di server autentikasi.',
    };
  }
}

export interface MfaSetupResult {
  isDemo?: boolean;
  mode: 'enroll' | 'challenge';
  factorId?: string;
  qrCode?: string;
  secret?: string;
  error?: string;
}

/**
 * Server action untuk mendapatkan status dan data pendaftaran/tantangan MFA TOTP (FR-F1.1).
 * Jika pengguna belum mendaftarkan TOTP, secara otomatis membuat factor baru dan mengembalikan QR + kode rahasia.
 * Jika pengguna sudah memiliki TOTP terverifikasi, mengembalikan mode 'challenge'.
 */
export async function getMfaSetupAction(): Promise<MfaSetupResult> {
  const cookieStore = await cookies();
  const isDemoSession =
    isDemoModeEnabled() &&
    cookieStore.get('kasdapur_session')?.value === 'authenticated';

  if (isDemoSession) {
    return {
      isDemo: true,
      mode: 'challenge',
      factorId: 'demo-totp-factor-id',
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return {
        mode: 'challenge',
        error: 'Sesi tidak ditemukan atau telah berakhir. Silakan login kembali.',
      };
    }

    const { data: factors, error: factorsErr } =
      await supabase.auth.mfa.listFactors();
    if (factorsErr) {
      return { mode: 'challenge', error: factorsErr.message };
    }

    const verifiedTotp = factors?.totp?.find((f) => f.status === 'verified');
    if (verifiedTotp) {
      return {
        isDemo: false,
        mode: 'challenge',
        factorId: verifiedTotp.id,
      };
    }

    const unverifiedList =
      factors?.all?.filter(
        (f) => f.factor_type === 'totp' && f.status === 'unverified',
      ) ?? [];
    for (const unfactor of unverifiedList) {
      await supabase.auth.mfa.unenroll({ factorId: unfactor.id }).catch(() => {});
    }

    const { data: enrollData, error: enrollErr } =
      await supabase.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'Kasdapur',
      });

    if (enrollErr || !enrollData) {
      return {
        mode: 'enroll',
        error: enrollErr ? enrollErr.message : 'Gagal membuat pendaftaran TOTP baru.',
      };
    }

    const rawQr = enrollData.totp.qr_code;
    const utf8Prefix = 'data:image/svg+xml;utf-8,';
    const normalizedQr = rawQr.startsWith(utf8Prefix)
      ? `data:image/svg+xml;base64,${Buffer.from(rawQr.slice(utf8Prefix.length), 'utf8').toString('base64')}`
      : rawQr;

    return {
      isDemo: false,
      mode: 'enroll',
      factorId: enrollData.id,
      qrCode: normalizedQr,
      secret: enrollData.totp.secret,
    };
  } catch (err: unknown) {
    return {
      mode: 'challenge',
      error:
        err instanceof Error
          ? err.message
          : 'Gagal memuat status autentikasi MFA.',
    };
  }
}

/**
 * Server action untuk verifikasi kode MFA (TOTP).
 * Menerapkan penegakan ketat tanpa bypass: jika faktor tidak ditemukan atau kode salah,
 * verifikasi ditolak dan sesi tidak dapat ditingkatkan ke AAL2.
 */
export async function verifyMfaAction(
  params: string | { code: string; factorId?: string },
): Promise<{
  success?: boolean;
  error?: string;
}> {
  const code = typeof params === 'string' ? params : params.code;
  const factorId = typeof params === 'string' ? undefined : params.factorId;

  const cleanCode = (code || '').replace(/\D/g, '').trim();
  if (cleanCode.length !== 6) {
    return { error: 'Kode verifikasi harus berupa 6 digit angka.' };
  }

  const cookieStore = await cookies();
  const isDemoSession =
    isDemoModeEnabled() &&
    cookieStore.get('kasdapur_session')?.value === 'authenticated';

  if (isDemoSession) {
    const limited = await mfaLimiter.limit('mfa:demo');
    if (!limited.success) {
      return {
        error: 'Terlalu banyak percobaan verifikasi. Coba lagi dalam 10 menit.',
      };
    }
    return { success: true };
  }

  try {
    const supabase = await createClient();
    let rateKey = factorId || 'anonymous';
    try {
      const userRes = await supabase.auth.getUser();
      if (userRes?.data?.user?.id) {
        rateKey = userRes.data.user.id;
      }
    } catch {
      // Gunakan factorId atau 'anonymous' bila sesi belum dapat dibaca.
    }

    const limited = await mfaLimiter.limit(`mfa:${rateKey}`);
    if (!limited.success) {
      return {
        error: 'Terlalu banyak percobaan verifikasi. Coba lagi dalam 10 menit.',
      };
    }

    let targetFactorId = factorId;

    if (!targetFactorId) {
      const { data: factors, error: factorsErr } =
        await supabase.auth.mfa.listFactors();
      if (factorsErr) {
        return { error: factorsErr.message };
      }

      const verifiedTotp = factors?.totp?.[0];
      const unverifiedTotp = factors?.all?.find(
        (f) => f.factor_type === 'totp' && f.status === 'unverified',
      );
      targetFactorId = verifiedTotp?.id || unverifiedTotp?.id;
    }

    if (!targetFactorId) {
      return {
        error:
          'Faktor autentikasi TOTP tidak ditemukan. Silakan muat ulang halaman untuk mendaftar kembali.',
      };
    }

    const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
      factorId: targetFactorId,
      code: cleanCode,
    });

    if (verifyErr) {
      return {
        error:
          'Kode autentikator salah atau telah kedaluwarsa. Pastikan jam pada perangkat Anda sinkron.',
      };
    }

    return { success: true };
  } catch (err: unknown) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'Gagal memverifikasi kode MFA pada server Supabase.',
    };
  }
}

/**
 * Server action untuk menghapus sesi dan logout (SECURITY.md S-11).
 */
export async function clearSessionAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete('kasdapur_session');

  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Tetap hapus cookie lokal meski signOut ke Supabase gagal.
  }
}

/**
 * Helper untuk testing unit mode demo.
 */
export async function setDemoSessionAction(): Promise<void> {
  if (!isDemoModeEnabled()) {
    throw new HttpError(403, 'Mode demo tidak aktif.');
  }
  const cookieStore = await cookies();
  cookieStore.set('kasdapur_session', 'authenticated', {
    path: '/',
    httpOnly: false,
    sameSite: 'lax',
    secure: false,
    maxAge: 60 * 60 * 12,
  });
}

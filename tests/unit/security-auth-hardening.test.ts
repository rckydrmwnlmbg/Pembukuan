import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isDemoModeEnabled } from '@/server/env';
import { requireUser } from '@/server/auth/require-user';
import { requireKitchenRole } from '@/server/auth/require-kitchen-role';
import {
  getMfaSetupAction,
  setDemoSessionAction,
  setPasswordAction,
  signInAction,
  verifyMfaAction,
} from '@/server/auth/actions';
import { GET as authCallbackGet } from '@/app/auth/callback/route';
import { middleware } from '@/middleware';
import { HttpError } from '@/server/http/errors';
import {
  InMemorySlidingWindowLimiter,
  loginLimiter,
  mfaLimiter,
} from '@/server/security/rate-limit';

const mockCookiesStore = new Map<string, { value: string; options?: Record<string, unknown> }>();

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => mockCookiesStore.get(name),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      mockCookiesStore.set(name, { value, options });
    },
    delete: (name: string) => {
      mockCookiesStore.delete(name);
    },
    getAll: () =>
      Array.from(mockCookiesStore.entries()).map(([name, { value }]) => ({
        name,
        value,
      })),
  })),
}));

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    const err = new Error(`NEXT_REDIRECT: ${url}`);
    (err as unknown as { digest: string }).digest = `NEXT_REDIRECT;replace;${url};307;;`;
    throw err;
  }),
}));

const mockGetUser = vi.fn();
const mockGetAal = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockListFactors = vi.fn();
const mockChallengeAndVerify = vi.fn();
const mockUpdateUser = vi.fn();
const mockMaybeSingle = vi.fn();

const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();

vi.mock('@/server/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      signInWithPassword: mockSignInWithPassword,
      updateUser: mockUpdateUser,
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
      mfa: {
        getAuthenticatorAssuranceLevel: mockGetAal,
        listFactors: mockListFactors,
        challengeAndVerify: mockChallengeAndVerify,
      },
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: mockMaybeSingle,
    })),
  })),
}));

const DEMO_KITCHEN_ID = '10000000-0000-4000-8000-000000000001';
const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const REAL_USER_ID = '22222222-2222-4222-8222-222222222222';

function resetLimiters() {
  if (loginLimiter instanceof InMemorySlidingWindowLimiter) {
    loginLimiter.resetAll();
  }
  if (mfaLimiter instanceof InMemorySlidingWindowLimiter) {
    mfaLimiter.resetAll();
  }
}

describe('Security Auth Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookiesStore.clear();
    resetLimiters();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('isDemoModeEnabled (fail-closed matrix)', () => {
    it.each([
      { NEXT_PUBLIC_DEMO: 'true', APP_ENV: 'demo', expected: true },
      { NEXT_PUBLIC_DEMO: 'true', APP_ENV: 'local', expected: true },
      { NEXT_PUBLIC_DEMO: 'true', APP_ENV: 'production', expected: false },
      { NEXT_PUBLIC_DEMO: 'true', APP_ENV: 'staging', expected: false },
      { NEXT_PUBLIC_DEMO: 'true', APP_ENV: undefined, expected: false },
      { NEXT_PUBLIC_DEMO: 'false', APP_ENV: 'demo', expected: false },
      { NEXT_PUBLIC_DEMO: 'false', APP_ENV: 'local', expected: false },
      { NEXT_PUBLIC_DEMO: 'false', APP_ENV: 'production', expected: false },
      { NEXT_PUBLIC_DEMO: undefined, APP_ENV: 'demo', expected: false },
      { NEXT_PUBLIC_DEMO: undefined, APP_ENV: 'local', expected: false },
    ])('NEXT_PUBLIC_DEMO=$NEXT_PUBLIC_DEMO APP_ENV=$APP_ENV -> $expected', (tc) => {
      expect(
        isDemoModeEnabled({
          NODE_ENV: 'test',
          NEXT_PUBLIC_DEMO: tc.NEXT_PUBLIC_DEMO,
          APP_ENV: tc.APP_ENV,
        }),
      ).toBe(tc.expected);
    });

    it('membaca process.env secara langsung tanpa cache basi', () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'true');
      vi.stubEnv('APP_ENV', 'demo');
      expect(isDemoModeEnabled()).toBe(true);

      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      expect(isDemoModeEnabled()).toBe(false);

      vi.stubEnv('NEXT_PUBLIC_DEMO', 'true');
      vi.stubEnv('APP_ENV', 'production');
      expect(isDemoModeEnabled()).toBe(false);
    });
  });

  describe('requireUser hardening', () => {
    it('menolak cookie demo palsu saat NEXT_PUBLIC_DEMO=false di local maupun production', async () => {
      mockCookiesStore.set('kasdapur_session', { value: 'authenticated' });
      mockGetUser.mockResolvedValue({ data: { user: null }, error: new Error('No session') });

      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'local');
      await expect(requireUser({ redirectOnFailure: false })).rejects.toMatchObject({
        status: 401,
      });

      vi.stubEnv('APP_ENV', 'production');
      await expect(requireUser({ redirectOnFailure: false })).rejects.toMatchObject({
        status: 401,
      });
    });

    it('mengembalikan 401 (bukan 500) saat getUser melempar error jaringan', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockGetUser.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      await expect(requireUser({ redirectOnFailure: false })).rejects.toMatchObject({
        status: 401,
      });
    });

    it('mengembalikan 401 (bukan 500) saat getAuthenticatorAssuranceLevel melempar error jaringan', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'user@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockRejectedValueOnce(new Error('network timeout'));

      await expect(requireUser({ redirectOnFailure: false })).rejects.toMatchObject({
        status: 401,
      });
    });

    it('tetap melempar HttpError 403 untuk sesi AAL1 (tidak tertelan catch)', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'user@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal1', nextLevel: 'aal2' },
        error: null,
      });

      await expect(requireUser({ redirectOnFailure: false })).rejects.toMatchObject({
        status: 403,
      });
    });

    it('tetap melempar NEXT_REDIRECT ke /login/mfa saat redirectOnFailure=true', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'user@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal1', nextLevel: 'aal2' },
        error: null,
      });

      await expect(requireUser({ redirectOnFailure: true })).rejects.toThrow(
        'NEXT_REDIRECT: /login/mfa',
      );
    });
  });

  describe('requireKitchenRole hardening', () => {
    it('menolak pengguna nyata yang tidak ada di kitchen_members dengan 404 meski kitchenId ada di defaultLedgerStore', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'true');
      vi.stubEnv('APP_ENV', 'demo');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'real@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal2', nextLevel: 'aal2' },
        error: null,
      });
      mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });

      await expect(
        requireKitchenRole(DEMO_KITCHEN_ID, ['admin', 'maker', 'viewer']),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('menolak viewer pada role [admin] dengan 404 meski kitchenId ada di defaultLedgerStore', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'true');
      vi.stubEnv('APP_ENV', 'demo');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'viewer@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal2', nextLevel: 'aal2' },
        error: null,
      });
      mockMaybeSingle.mockResolvedValueOnce({ data: { role: 'viewer' }, error: null });

      await expect(requireKitchenRole(DEMO_KITCHEN_ID, ['admin'])).rejects.toMatchObject({
        status: 404,
      });
    });

    it('menolak pengguna nyata saat query kitchen_members error (tidak fallback ke defaultLedgerStore)', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'true');
      vi.stubEnv('APP_ENV', 'demo');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: REAL_USER_ID, email: 'real@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal2', nextLevel: 'aal2' },
        error: null,
      });
      mockMaybeSingle.mockResolvedValueOnce({
        data: null,
        error: new Error('db unavailable'),
      });

      await expect(
        requireKitchenRole(DEMO_KITCHEN_ID, ['admin', 'maker']),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('menolak DEMO_USER_ID menggunakan defaultLedgerStore saat demo mode nonaktif', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockGetUser.mockResolvedValueOnce({
        data: { user: { id: DEMO_USER_ID, email: 'maker@sintetis.example' } },
        error: null,
      });
      mockGetAal.mockResolvedValueOnce({
        data: { currentLevel: 'aal2', nextLevel: 'aal2' },
        error: null,
      });
      mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null });

      await expect(
        requireKitchenRole(DEMO_KITCHEN_ID, ['admin', 'maker']),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('actions hardening (demo guard, generic errors, rate limits)', () => {
    it('setDemoSessionAction melempar HttpError 403 saat mode demo nonaktif', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');

      await expect(setDemoSessionAction()).rejects.toThrow(HttpError);
      await expect(setDemoSessionAction()).rejects.toMatchObject({
        status: 403,
      });
      expect(mockCookiesStore.get('kasdapur_session')).toBeUndefined();
    });

    it('signInAction mengembalikan pesan generik dan membatasi percobaan (rate limit)', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');

      mockSignInWithPassword.mockResolvedValue({
        data: { user: null },
        error: { message: 'Invalid login credentials leaked detail' },
      });

      for (let i = 0; i < 5; i += 1) {
        const res = await signInAction({
          email: 'brute@sintetis.example',
          password: 'wrong-password-123',
        });
        expect(res.error).toBe('Email atau kata sandi salah.');
      }

      const blocked = await signInAction({
        email: 'brute@sintetis.example',
        password: 'wrong-password-123',
      });
      expect(blocked.error).toBe(
        'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.',
      );
      expect(mockSignInWithPassword).toHaveBeenCalledTimes(5);
    });

    it('signInAction mengabaikan kredensial demo saat mode demo nonaktif', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'local');
      mockSignInWithPassword.mockResolvedValueOnce({
        data: { user: null },
        error: { message: 'Invalid login credentials' },
      });

      const res = await signInAction({
        email: 'maker@sintetis.example',
        password: 'demo1234',
      });
      expect(res.isDemo).toBeUndefined();
      expect(res.error).toBe('Email atau kata sandi salah.');
      expect(mockCookiesStore.get('kasdapur_session')).toBeUndefined();
    });

    it('verifyMfaAction mengabaikan cookie demo saat mode demo nonaktif dan membatasi percobaan', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockCookiesStore.set('kasdapur_session', { value: 'authenticated' });

      mockGetUser.mockResolvedValue({
        data: { user: { id: 'mfa-limit-user' } },
        error: null,
      });
      mockChallengeAndVerify.mockResolvedValue({
        error: { message: 'Invalid TOTP' },
      });

      for (let i = 0; i < 5; i += 1) {
        const res = await verifyMfaAction({ code: '000000', factorId: 'f-1' });
        expect(res.success).toBeUndefined();
        expect(res.error).toContain('salah atau telah kedaluwarsa');
      }

      const blocked = await verifyMfaAction({ code: '000000', factorId: 'f-1' });
      expect(blocked.error).toBe(
        'Terlalu banyak percobaan verifikasi. Coba lagi dalam 10 menit.',
      );
      expect(mockChallengeAndVerify).toHaveBeenCalledTimes(5);
    });

    it('getMfaSetupAction mengabaikan cookie demo saat mode demo nonaktif', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      mockCookiesStore.set('kasdapur_session', { value: 'authenticated' });
      mockGetUser.mockResolvedValueOnce({
        data: { user: null },
        error: new Error('No session'),
      });

      const res = await getMfaSetupAction();
      expect(res.isDemo).toBeUndefined();
      expect(res.error).toContain('Sesi tidak ditemukan');
    });

    it('setPasswordAction membatasi laju per user.id', async () => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'pw-limit-user' } },
        error: null,
      });
      mockUpdateUser.mockResolvedValue({ error: null });

      for (let i = 0; i < 5; i += 1) {
        const res = await setPasswordAction({ password: 'KuatBanget2026!#Aman' });
        expect(res.success).toBe(true);
      }

      const blocked = await setPasswordAction({ password: 'KuatBanget2026!#Aman' });
      expect(blocked.error).toContain('Terlalu banyak percobaan');
      expect(mockUpdateUser).toHaveBeenCalledTimes(5);
    });
  });

  describe('auth callback open-redirect protection (sanitizeNextPath)', () => {
    const ORIGIN = 'http://localhost:3000';

    it.each([
      '//evil.com',
      'https://evil.com',
      'http://evil.com/path',
      '/\\evil.com',
      '@evil.com',
      '/\t/evil.com',
      '/dashboard\r\nSet-Cookie: a=1',
      '',
    ])('menolak target tidak aman %j -> /dashboard', async (input) => {
      mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('code', 'mock-code');
      url.searchParams.set('next', input);

      const res = await authCallbackGet(new Request(url.toString()));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/dashboard`);
    });

    it('menggunakan /dashboard saat parameter next tidak ada', async () => {
      mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
      const res = await authCallbackGet(
        new Request(`${ORIGIN}/auth/callback?code=mock-code`),
      );
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/dashboard`);
    });

    it.each([
      '/set-password',
      '/k/10000000-0000-4000-8000-000000000001/ledger',
      '/k/10000000-0000-4000-8000-000000000001/ledger?period=2026-03',
    ])('mengizinkan path internal valid %s', async (input) => {
      mockExchangeCodeForSession.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('code', 'mock-code');
      url.searchParams.set('next', input);

      const res = await authCallbackGet(new Request(url.toString()));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}${input}`);
    });

    it('memverifikasi token_hash type=invite dan default redirect ke /set-password', async () => {
      mockVerifyOtp.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('token_hash', 'hash-invite-123');
      url.searchParams.set('type', 'invite');

      const res = await authCallbackGet(new Request(url.toString()));
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        token_hash: 'hash-invite-123',
        type: 'invite',
      });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/set-password`);
    });

    it('memverifikasi token_hash type=recovery dan default redirect ke /set-password', async () => {
      mockVerifyOtp.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('token_hash', 'hash-recovery-123');
      url.searchParams.set('type', 'recovery');

      const res = await authCallbackGet(new Request(url.toString()));
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        token_hash: 'hash-recovery-123',
        type: 'recovery',
      });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/set-password`);
    });

    it('memverifikasi token_hash type=signup dengan next=/dashboard', async () => {
      mockVerifyOtp.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('token_hash', 'hash-signup-123');
      url.searchParams.set('type', 'signup');
      url.searchParams.set('next', '/dashboard');

      const res = await authCallbackGet(new Request(url.toString()));
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        token_hash: 'hash-signup-123',
        type: 'signup',
      });
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/dashboard`);
    });

    it('menolak open redirect pada token_hash dengan next=//evil.com', async () => {
      mockVerifyOtp.mockResolvedValueOnce({ error: null });
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('token_hash', 'hash-invite-123');
      url.searchParams.set('type', 'invite');
      url.searchParams.set('next', '//evil.com');

      const res = await authCallbackGet(new Request(url.toString()));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/dashboard`);
    });

    it('menolak type tidak valid tanpa memanggil verifyOtp', async () => {
      const url = new URL('/auth/callback', ORIGIN);
      url.searchParams.set('token_hash', 'hash-123');
      url.searchParams.set('type', 'invalid_type');

      const res = await authCallbackGet(new Request(url.toString()));
      expect(mockVerifyOtp).not.toHaveBeenCalled();
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${ORIGIN}/login?auth_error=link_invalid`);
    });

    it('mengarahkan ke auth_error=link_invalid saat code/verifyOtp gagal atau parameter kosong', async () => {
      mockExchangeCodeForSession.mockResolvedValueOnce({
        error: new Error('expired code'),
      });
      const failedCodeRes = await authCallbackGet(
        new Request(`${ORIGIN}/auth/callback?code=expired`),
      );
      expect(failedCodeRes.status).toBe(307);
      expect(failedCodeRes.headers.get('location')).toBe(
        `${ORIGIN}/login?auth_error=link_invalid`,
      );

      mockVerifyOtp.mockResolvedValueOnce({
        error: new Error('expired token'),
      });
      const failedOtpRes = await authCallbackGet(
        new Request(`${ORIGIN}/auth/callback?token_hash=expired&type=invite`),
      );
      expect(failedOtpRes.status).toBe(307);
      expect(failedOtpRes.headers.get('location')).toBe(
        `${ORIGIN}/login?auth_error=link_invalid`,
      );

      const emptyRes = await authCallbackGet(
        new Request(`${ORIGIN}/auth/callback`),
      );
      expect(emptyRes.status).toBe(307);
      expect(emptyRes.headers.get('location')).toBe(
        `${ORIGIN}/login?auth_error=link_invalid`,
      );
    });
  });

  describe('middleware', () => {
    it('melindungi /api/kitchens dan menolak cookie demo saat demo nonaktif', async () => {
      vi.stubEnv('NEXT_PUBLIC_DEMO', 'false');
      vi.stubEnv('APP_ENV', 'production');
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://sintetis.supabase.co');
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key_for_testing_only_32_bytes');

      const req = new NextRequest('https://kasdapur.sintetis.example/api/kitchens', {
        headers: {
          cookie: 'kasdapur_session=authenticated',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(401);
    });
  });
});

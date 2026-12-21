import { z } from 'zod';

const COMMON_WEAK_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'password1234',
  'password12345',
  'admin1234567',
  'administrator',
  'kasdapur1234',
  'kasdapur12345',
  'qwertyuiopas',
  'qwerty123456',
  'welcome12345',
  'letmein12345',
]);

/**
 * Validasi kekuatan kata sandi (min 12 karakter, non-umum, non-berulang, non-sekuensial; PRD FR-F1.3, S-04).
 */
export function validatePassword(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!password || typeof password !== 'string') {
    return { valid: false, error: 'Kata sandi wajib diisi.' };
  }

  if (password.length < 12) {
    return {
      valid: false,
      error: 'Kata sandi minimal 12 karakter untuk memastikan keamanan pembukuan.',
    };
  }

  const normalized = password.toLowerCase().trim();

  if (COMMON_WEAK_PASSWORDS.has(normalized)) {
    return {
      valid: false,
      error: 'Kata sandi terlalu umum atau mudah ditebak. Gunakan kombinasi kata sandi yang lebih unik.',
    };
  }

  if (/^(.)\1+$/.test(password)) {
    return {
      valid: false,
      error: 'Kata sandi tidak boleh hanya terdiri dari satu karakter yang berulang.',
    };
  }

  if ('01234567890123456789'.includes(normalized) || 'abcdefghijklmnopqrstuvwxyz'.includes(normalized)) {
    return {
      valid: false,
      error: 'Kata sandi tidak boleh berupa urutan angka atau huruf sederhana.',
    };
  }

  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigitOrSymbol = /[\d\W_]/.test(password);
  if (!hasLetter || !hasDigitOrSymbol) {
    return {
      valid: false,
      error: 'Kata sandi harus mengandung kombinasi huruf dan angka atau simbol.',
    };
  }

  return { valid: true };
}

export const PasswordRuleSchema = z
  .string()
  .min(12, 'Kata sandi minimal 12 karakter.')
  .superRefine((val, ctx) => {
    const res = validatePassword(val);
    if (!res.valid && res.error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: res.error,
      });
    }
  });

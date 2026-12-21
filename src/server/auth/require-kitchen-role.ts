import 'server-only';
import { requireUser, type RequireUserOptions } from './require-user';
import { isDemoModeEnabled } from '@/server/env';
import { HttpError } from '@/server/http/errors';
import type { Role } from '@/types/domain';
import { defaultLedgerStore } from '@/server/ledger/service';

export type { Role };

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

/**
 * Memeriksa apakah pengguna yang sedang login memiliki salah satu peran yang diizinkan
 * pada dapur `kitchenId` (SECURITY.md S-01, S-02, S-03).
 * Mengembalikan 404 (bukan 403) bila ditolak agar tidak membocorkan keberadaan dapur.
 */
export async function requireKitchenRole(
  kitchenId: string,
  allowed: Role[],
  options: RequireUserOptions = { redirectOnFailure: false },
) {
  const { supabase, user } = await requireUser(options);

  // Dataset in-memory hanya diizinkan untuk pengguna demo saat mode demo aktif.
  if (isDemoModeEnabled() && user.id === DEMO_USER_ID) {
    try {
      defaultLedgerStore.getKitchen(kitchenId);
    } catch {
      throw new HttpError(404, 'Tidak ditemukan');
    }
    const demoRole: Role = allowed.includes('admin') ? 'admin' : (allowed[0] ?? 'maker');
    return { supabase, user, role: demoRole };
  }

  if (!supabase) {
    throw new HttpError(404, 'Tidak ditemukan');
  }

  let memberRole: Role | undefined;
  try {
    const { data, error } = await supabase
      .from('kitchen_members')
      .select('role')
      .eq('kitchen_id', kitchenId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      throw new HttpError(404, 'Tidak ditemukan');
    }
    memberRole = (data as { role?: string } | null)?.role as Role | undefined;
  } catch (err) {
    if (err instanceof HttpError) {
      throw err;
    }
    throw new HttpError(404, 'Tidak ditemukan');
  }

  if (!memberRole || !allowed.includes(memberRole)) {
    throw new HttpError(404, 'Tidak ditemukan');
  }

  return { supabase, user, role: memberRole };
}

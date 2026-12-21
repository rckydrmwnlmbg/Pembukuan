import 'server-only';
import { z } from 'zod';
import { createAdminClient } from '@/server/supabase/admin';
import { HttpError } from '@/server/http/errors';

/**
 * Service-role only: `auth.admin.mfa.deleteFactor` dipakai dari rute admin dapur (PRD E18)
 * untuk pemulihan perangkat MFA hilang dengan alasan wajib dan pencatatan `audit_logs`.
 */

export const MfaRecoveryInputSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(
      10,
      'Alasan pemulihan wajib diisi minimal 10 karakter (misal: "HP maker hilang dan nomor baru").',
    ),
});

export interface ResetUserMfaParams {
  adminUserId: string;
  targetUserId: string;
  kitchenId: string;
  reason: string;
}

export interface ResetUserMfaResult {
  success: boolean;
  message: string;
  deletedFactorsCount: number;
}

export async function resetUserMfaByAdmin(
  params: ResetUserMfaParams,
): Promise<ResetUserMfaResult> {
  const { adminUserId, targetUserId, kitchenId, reason } = params;

  const validated = MfaRecoveryInputSchema.parse({ reason });

  const adminClient = createAdminClient();

  const { data: membership, error: memErr } = await adminClient
    .from('kitchen_members')
    .select('role')
    .eq('kitchen_id', kitchenId)
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (memErr || !membership) {
    throw new HttpError(404, 'Pengguna target bukan anggota dapur ini.');
  }

  const { data: factorsData, error: listErr } =
    await adminClient.auth.admin.mfa.listFactors({
      userId: targetUserId,
    });

  if (listErr) {
    throw new HttpError(
      500,
      `Gagal memeriksa faktor MFA pengguna: ${listErr.message}`,
    );
  }

  const factors = factorsData?.factors ?? [];
  let deletedCount = 0;

  for (const factor of factors) {
    const { error: delErr } = await adminClient.auth.admin.mfa.deleteFactor({
      id: factor.id,
      userId: targetUserId,
    });
    if (delErr) {
      throw new HttpError(
        500,
        `Gagal menghapus faktor autentikasi ${factor.id}: ${delErr.message}`,
      );
    }
    deletedCount += 1;
  }

  // Append-only audit log wajib per PRD E18 & SECURITY.md S-15.
  const { error: auditErr } = await adminClient.from('audit_logs').insert({
    kitchen_id: kitchenId,
    actor_id: adminUserId,
    action: 'user.mfa_reset',
    entity: 'user_mfa',
    entity_id: targetUserId,
    before: {
      factor_count: factors.length,
      factors: factors.map((f) => ({
        id: f.id,
        factor_type: f.factor_type,
        status: f.status,
      })),
    },
    after: {
      reason: validated.reason,
      reset_by: adminUserId,
      reset_at: new Date().toISOString(),
    },
  });

  if (auditErr) {
    // Laporkan kegagalan pencatatan audit meskipun faktor MFA sudah terhapus.
    throw new HttpError(
      500,
      `Faktor dihapus tetapi gagal mencatat ke audit log: ${auditErr.message}`,
    );
  }

  return {
    success: true,
    message: `Faktor MFA berhasil direset (${deletedCount} faktor dihapus). Pengguna akan diminta mendaftar ulang saat login berikutnya.`,
    deletedFactorsCount: deletedCount,
  };
}

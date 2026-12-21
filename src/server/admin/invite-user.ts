import 'server-only';
import { createAdminClient } from '@/server/supabase/admin';
import { HttpError } from '@/server/http/errors';

/**
 * Service-role only: pendaftaran publik ditutup (FR-F1.3) dan `auth.admin.inviteUserByEmail`
 * wajib dijalankan dari alur server yang telah memverifikasi peran `admin`.
 */

export interface InviteUserResult {
  userId: string;
  email: string;
  invitedAt: string;
}

export interface InviteUserMetadata {
  appName?: string;
  roleLabel?: string;
}

export async function inviteUserByEmail(
  email: string,
  redirectTo?: string,
  metadata?: InviteUserMetadata,
): Promise<InviteUserResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new HttpError(400, 'Alamat email tujuan undangan tidak valid.');
  }

  const adminClient = createAdminClient();

  const options: { redirectTo?: string; data?: Record<string, string> } = {};
  if (redirectTo) {
    options.redirectTo = redirectTo;
  }
  options.data = {
    app_name: metadata?.appName ?? 'Kasdapur',
    ...(metadata?.roleLabel ? { role_label: metadata.roleLabel } : {}),
  };

  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
    cleanEmail,
    options,
  );

  if (error) {
    if (error.message?.includes('already been registered') || error.message?.includes('already exists')) {
      throw new HttpError(409, `Pengguna dengan email ${cleanEmail} sudah terdaftar di sistem.`);
    }
    throw new HttpError(500, `Gagal mengirim undangan ke pengguna: ${error.message}`);
  }

  if (!data?.user) {
    throw new HttpError(500, 'Supabase tidak mengembalikan data pengguna setelah undangan.');
  }

  return {
    userId: data.user.id,
    email: data.user.email ?? cleanEmail,
    invitedAt: data.user.invited_at ?? new Date().toISOString(),
  };
}

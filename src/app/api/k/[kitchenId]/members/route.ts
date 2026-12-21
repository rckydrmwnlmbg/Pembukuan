import { kitchenRoute } from '@/server/http/kitchen-route';
import {
  ListMembersQuerySchema,
  AddMemberBodySchema,
  UpdateMemberBodySchema,
  DeleteMemberBodySchema,
} from '@/lib/schemas/members';
import { createAdminClient } from '@/server/supabase/admin';
import { inviteUserByEmail } from '@/server/admin/invite-user';
import { HttpError } from '@/server/http/errors';
import { isDemoModeEnabled } from '@/server/env';
import { getRoleLabel } from '@/lib/roles';

export const dynamic = 'force-dynamic';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

function buildInviteRedirectUrl(req: Request): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  let origin: string;
  if (configuredUrl) {
    const parsed = new URL(configuredUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new HttpError(500, 'Konfigurasi NEXT_PUBLIC_APP_URL tidak valid.');
    }
    origin = parsed.origin;
  } else {
    origin = new URL(req.url).origin;
  }
  return `${origin}/auth/callback?next=/set-password`;
}

async function findUserIdByEmail(
  adminClient: ReturnType<typeof createAdminClient>,
  cleanEmail: string,
): Promise<string | undefined> {
  const perPage = 200;
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error || !data) {
      throw new HttpError(500, 'Gagal memeriksa data pengguna di sistem autentikasi.');
    }

    const match = data.users.find(
      (u) => (u.email || '').trim().toLowerCase() === cleanEmail,
    );
    if (match) {
      return match.id;
    }

    if (data.users.length < perPage) {
      break;
    }
  }
  return undefined;
}

export const GET = kitchenRoute(
  ['admin'],
  ListMembersQuerySchema,
  async ({ supabase, user, kitchenId }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (isDemoUser) {
      return Response.json({
        members: [
          {
            userId: user.id,
            email: 'maker@sintetis.example',
            role: 'admin',
            createdAt: new Date().toISOString(),
          },
        ],
      });
    }

    const { data: members, error: memErr } = await supabase
      .from('kitchen_members')
      .select('user_id, role, created_at')
      .eq('kitchen_id', kitchenId)
      .order('created_at', { ascending: true });

    if (memErr) {
      throw new HttpError(500, `Gagal memuat anggota: ${memErr.message}`);
    }

    const memberRows = members || [];
    const adminClient = createAdminClient();
    const userEntries = await Promise.all(
      memberRows.map(async (m) => {
        const { data } = await adminClient.auth.admin.getUserById(m.user_id);
        return [m.user_id, data?.user?.email || 'Pengguna Terdaftar'] as const;
      }),
    );
    const userMap = new Map(userEntries);

    const serialized = memberRows.map((m) => ({
      userId: m.user_id,
      email: userMap.get(m.user_id) || 'Pengguna Terdaftar',
      role: m.role,
      createdAt: m.created_at,
    }));

    return Response.json({ members: serialized });
  },
);

export const POST = kitchenRoute(
  ['admin'],
  AddMemberBodySchema,
  async ({ req, supabase, kitchenId, input, user }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (isDemoUser) {
      return Response.json({
        success: true,
        message: 'Pengguna berhasil ditambahkan (simulasi demo).',
      });
    }

    const adminClient = createAdminClient();
    const cleanEmail = input.email.trim().toLowerCase();

    let targetUserId = await findUserIdByEmail(adminClient, cleanEmail);
    let isInvitedNew = false;

    const roleLabel = getRoleLabel(input.role);

    if (!targetUserId) {
      const redirectUrl = buildInviteRedirectUrl(req);
      const inviteRes = await inviteUserByEmail(cleanEmail, redirectUrl, {
        appName: 'Kasdapur',
        roleLabel,
      });
      targetUserId = inviteRes.userId;
      isInvitedNew = true;
    }

    const { error: insErr } = await supabase.from('kitchen_members').upsert(
      {
        kitchen_id: kitchenId,
        user_id: targetUserId,
        role: input.role,
      },
      { onConflict: 'kitchen_id,user_id' },
    );

    if (insErr) {
      throw new HttpError(500, `Gagal menambahkan anggota ke dapur: ${insErr.message}`);
    }

    const { error: auditErr } = await supabase.from('audit_logs').insert({
      kitchen_id: kitchenId,
      actor_id: user.id,
      action: 'kitchen_members.insert',
      entity: 'kitchen_members',
      entity_id: targetUserId,
      after: {
        userId: targetUserId,
        role: input.role,
        invited: isInvitedNew,
      },
    });

    if (auditErr) {
      throw new HttpError(500, `Gagal mencatat jejak audit anggota: ${auditErr.message}`);
    }

    return Response.json({
      success: true,
      message: isInvitedNew
        ? `Undangan resmi telah dikirim ke surel ${input.email} untuk menetapkan kata sandi (sebagai ${roleLabel}).`
        : `Berhasil menambahkan ${input.email} sebagai ${roleLabel}.`,
    });
  },
);

export const PATCH = kitchenRoute(
  ['admin'],
  UpdateMemberBodySchema,
  async ({ supabase, kitchenId, input, user }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (isDemoUser) {
      return Response.json({ success: true, message: 'Peran berhasil diperbarui.' });
    }

    const { error: updErr } = await supabase
      .from('kitchen_members')
      .update({ role: input.role })
      .eq('kitchen_id', kitchenId)
      .eq('user_id', input.userId);

    if (updErr) {
      throw new HttpError(500, `Gagal memperbarui peran: ${updErr.message}`);
    }

    const { error: auditErr } = await supabase.from('audit_logs').insert({
      kitchen_id: kitchenId,
      actor_id: user.id,
      action: 'kitchen_members.update',
      entity: 'kitchen_members',
      entity_id: input.userId,
      after: {
        userId: input.userId,
        role: input.role,
      },
    });

    if (auditErr) {
      throw new HttpError(500, `Gagal mencatat jejak audit perubahan peran: ${auditErr.message}`);
    }

    return Response.json({ success: true, message: 'Peran anggota berhasil diperbarui.' });
  },
);

export const DELETE = kitchenRoute(
  ['admin'],
  DeleteMemberBodySchema,
  async ({ supabase, kitchenId, input, user }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (isDemoUser) {
      return Response.json({ success: true, message: 'Anggota berhasil dihapus.' });
    }

    if (user.id === input.userId) {
      throw new HttpError(400, 'Anda tidak dapat menghapus akun Anda sendiri dari daftar pengelola dapur.');
    }

    const { error: delErr } = await supabase
      .from('kitchen_members')
      .delete()
      .eq('kitchen_id', kitchenId)
      .eq('user_id', input.userId);

    if (delErr) {
      throw new HttpError(500, `Gagal menghapus anggota: ${delErr.message}`);
    }

    const { error: auditErr } = await supabase.from('audit_logs').insert({
      kitchen_id: kitchenId,
      actor_id: user.id,
      action: 'kitchen_members.delete',
      entity: 'kitchen_members',
      entity_id: input.userId,
      after: {
        userId: input.userId,
      },
    });

    if (auditErr) {
      throw new HttpError(500, `Gagal mencatat jejak audit penghapusan anggota: ${auditErr.message}`);
    }

    return Response.json({ success: true, message: 'Anggota berhasil dihapus dari dapur ini.' });
  },
);

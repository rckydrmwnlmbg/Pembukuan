import 'server-only';
import { z } from 'zod';
import { userRoute } from '@/server/http/user-route';
import { defaultLedgerStore } from '@/server/ledger/service';
import { listUserKitchens, createKitchen as createSupabaseKitchen } from '@/server/ledger/supabase-ledger';
import { HttpError } from '@/server/http/errors';
import { isDemoModeEnabled } from '@/server/env';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

const GetKitchensSchema = z.object({});

const ManageKitchenSchema = z.object({
  action: z.enum(['create', 'clear_demo', 'delete']),
  kitchenId: z.string().uuid().optional(),
  name: z.string().min(1).max(100).optional(),
  code: z.string().min(2).max(20).optional(),
  pjName: z.string().min(1).max(100).optional(),
  bankCode: z.string().min(2).max(20).optional(),
  accountNo: z.string().min(4).max(30).optional(),
  openingBalance: z.string().regex(/^\d+$/).optional(),
  adminFeeDefault: z.string().regex(/^\d+$/).optional(),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().min(2020).max(2050).optional(),
});

export const GET = userRoute(GetKitchensSchema, async ({ supabase, user }) => {
  const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

  if (!isDemoUser) {
    if (!supabase) {
      throw new HttpError(500, 'Koneksi database tidak tersedia.');
    }
    const realKitchens = await listUserKitchens(supabase, user.id);
    return Response.json({
      kitchens: realKitchens.map((k) => ({
        id: k.id,
        code: k.code,
        name: k.name,
        pjName: k.pjName,
        bankCode: k.bankCode,
        accountNoLast4: k.accountNoLast4,
        openingBalance: k.openingBalance.toString(),
        adminFeeDefault: k.adminFeeDefault.toString(),
        periodId: k.periodId,
        year: k.year,
        month: k.month,
        periodStatus: k.periodStatus,
        summary: {
          openingBalance: k.summary.openingBalance.toString(),
          totalIncoming: k.summary.totalIncoming.toString(),
          totalOutgoing: k.summary.totalOutgoing.toString(),
          closingBalance: k.summary.closingBalance.toString(),
        },
      })),
    });
  }

  const kitchens = defaultLedgerStore.listKitchenMeta().map((k) => ({
    id: k.id,
    code: k.code,
    name: k.name,
    pjName: k.pjName,
    bankCode: k.bankCode,
    accountNoLast4: k.accountNoLast4,
    openingBalance: k.openingBalance.toString(),
    adminFeeDefault: k.adminFeeDefault.toString(),
    periodId: k.periodId,
    year: k.year,
    month: k.month,
    periodStatus: k.periodStatus,
    summary: {
      openingBalance: k.summary.openingBalance.toString(),
      totalIncoming: k.summary.totalIncoming.toString(),
      totalOutgoing: k.summary.totalOutgoing.toString(),
      closingBalance: k.summary.closingBalance.toString(),
    },
  }));

  return Response.json({ kitchens });
});

export const POST = userRoute(ManageKitchenSchema, async ({ supabase, user, input }) => {
  const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

  if (input.action === 'clear_demo') {
    if (!isDemoModeEnabled()) {
      throw new HttpError(403, 'Aksi ini hanya tersedia pada mode demo.');
    }
    defaultLedgerStore.clearDemoKitchens();
    return Response.json({ success: true, message: 'Data demo telah dibersihkan.' });
  }

  if (input.action === 'delete') {
    if (!input.kitchenId) {
      throw new HttpError(400, 'kitchenId wajib dicantumkan untuk menghapus dapur.');
    }

    if (!isDemoUser) {
      if (!supabase) {
        throw new HttpError(500, 'Koneksi database tidak tersedia.');
      }

      const { data: member, error: memberErr } = await supabase
        .from('kitchen_members')
        .select('role')
        .eq('kitchen_id', input.kitchenId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (memberErr) {
        throw new HttpError(500, 'Gagal memverifikasi akses dapur.');
      }

      if (!member || member.role !== 'admin') {
        throw new HttpError(404, 'Tidak ditemukan');
      }

      const { error: archiveErr } = await supabase
        .from('kitchens')
        .update({ status: 'archived' })
        .eq('id', input.kitchenId);

      if (archiveErr) {
        throw new HttpError(500, 'Gagal mengarsipkan dapur.');
      }
    }

    return Response.json({ success: true, message: 'Dapur berhasil diarsipkan.' });
  }

  if (input.action === 'create') {
    if (!input.name || !input.code || !input.pjName || !input.bankCode || !input.accountNo || !input.openingBalance) {
      throw new HttpError(400, 'Seluruh isian dapur wajib dilengkapi.');
    }

    if (!isDemoUser) {
      if (!supabase) {
        throw new HttpError(500, 'Koneksi database tidak tersedia.');
      }

      const { data: existingMembers, error: memberCheckErr } = await supabase
        .from('kitchen_members')
        .select('role')
        .eq('user_id', user.id);

      if (memberCheckErr) {
        throw new HttpError(500, 'Gagal memverifikasi peran pengguna.');
      }

      if (
        existingMembers &&
        existingMembers.length > 0 &&
        !existingMembers.some((m) => m.role === 'admin')
      ) {
        throw new HttpError(403, 'Hanya Admin (Penuh) yang dapat menambahkan dapur baru.');
      }

      const realCreated = await createSupabaseKitchen(supabase, user.id, {
        name: input.name,
        code: input.code,
        pjName: input.pjName,
        bankCode: input.bankCode,
        accountNo: input.accountNo,
        openingBalance: BigInt(input.openingBalance),
        adminFeeDefault: input.adminFeeDefault ? BigInt(input.adminFeeDefault) : 6_500n,
        month: input.month,
        year: input.year,
      });

      return Response.json({
        success: true,
        kitchen: {
          id: realCreated.id,
          code: input.code.toUpperCase(),
          name: input.name,
          pjName: input.pjName,
          bankCode: input.bankCode.toUpperCase(),
          accountNoLast4: input.accountNo.slice(-4),
          periodId: realCreated.periodId,
        },
      });
    }

    const created = defaultLedgerStore.createKitchen(user.id, {
      name: input.name,
      code: input.code,
      pjName: input.pjName,
      bankCode: input.bankCode,
      accountNoLast4: input.accountNo.slice(-4),
      openingBalance: BigInt(input.openingBalance),
      adminFeeDefault: input.adminFeeDefault ? BigInt(input.adminFeeDefault) : 6_500n,
      month: input.month,
      year: input.year,
    });

    return Response.json({
      success: true,
      kitchen: {
        id: created.id,
        code: input.code.toUpperCase(),
        name: input.name,
        pjName: input.pjName,
        bankCode: input.bankCode.toUpperCase(),
        accountNoLast4: input.accountNo.slice(-4),
        periodId: created.periodId,
      },
    });
  }

  throw new HttpError(400, 'Aksi tidak dikenali.');
});

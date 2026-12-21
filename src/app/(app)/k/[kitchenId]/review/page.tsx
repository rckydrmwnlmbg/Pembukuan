import React from 'react';
import { notFound } from 'next/navigation';
import { formatPeriodLabel } from '@/lib/format';
import { requireUser } from '@/server/auth/require-user';
import { defaultLedgerStore } from '@/server/ledger/service';
import { defaultUploadStore, type UploadRecord } from '@/server/upload/service';
import {
  getKitchenLedger as getSupabaseKitchenLedger,
  listSupabaseUploads,
} from '@/server/ledger/supabase-ledger';
import { ReviewWorkspace } from '@/components/domain/ReviewWorkspace';

export const dynamic = 'force-dynamic';

interface ReviewPageProps {
  params: Promise<{ kitchenId: string }>;
}

interface ReviewKitchenMeta {
  id: string;
  code: string;
  name: string;
  bankCode: string;
  accountNoLast4: string;
  adminFeeDefault: bigint;
  periodId: string;
  year: number;
  month: number;
  periodStatus: 'open' | 'locked';
}

export default async function KitchenReviewPage({ params }: ReviewPageProps) {
  const { kitchenId } = await params;
  const { user, supabase } = await requireUser();

  let kitchenMeta: ReviewKitchenMeta | undefined;
  let uploads: UploadRecord[] = [];
  let currentUserRole: 'admin' | 'maker' | 'approver' | 'viewer' = 'viewer';

  if (supabase && user.id !== '00000000-0000-4000-8000-000000000001') {
    try {
      const { data: memberRow } = await supabase
        .from('kitchen_members')
        .select('role')
        .eq('kitchen_id', kitchenId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (memberRow?.role) {
        currentUserRole = memberRow.role as 'admin' | 'maker' | 'approver' | 'viewer';
      }

      const res = await getSupabaseKitchenLedger(supabase, kitchenId);
      kitchenMeta = res.kitchen;
      uploads = await listSupabaseUploads(supabase, kitchenId, 'reviewable');
    } catch {
      // Gunakan fallback demo jika bukan dapur Supabase
    }
  }

  if (!kitchenMeta) {
    try {
      const ledgerData = defaultLedgerStore.getKitchenLedger(kitchenId);
      kitchenMeta = ledgerData.kitchen;
      uploads = defaultUploadStore.listKitchenUploads(kitchenId, 'reviewable');
      if (user.id === '00000000-0000-4000-8000-000000000001') {
        currentUserRole = 'admin';
      }
    } catch {
      notFound();
    }
  }

  if (!kitchenMeta) {
    notFound();
  }

  return (
    <div className="space-y-5">
      <ReviewWorkspace
        kitchen={{
          id: kitchenMeta.id,
          code: kitchenMeta.code,
          name: kitchenMeta.name,
          bankCode: kitchenMeta.bankCode,
          accountNoLast4: kitchenMeta.accountNoLast4,
          adminFeeDefault: kitchenMeta.adminFeeDefault.toString(),
          periodId: kitchenMeta.periodId,
          periodLabel: formatPeriodLabel(kitchenMeta.year, kitchenMeta.month),
          periodStatus: kitchenMeta.periodStatus,
        }}
        initialUploads={uploads}
        currentUserRole={currentUserRole}
      />
    </div>
  );
}

import { redirect } from 'next/navigation';
import { requireUser } from '@/server/auth/require-user';
import { defaultLedgerStore } from '@/server/ledger/service';
import { listUserKitchens } from '@/server/ledger/supabase-ledger';
import { DashboardSummary, type DashboardKitchenItem } from '@/components/domain/DashboardSummary';
import { formatPeriodLabel } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ view?: string }>;
}) {
  const resolvedParams = searchParams ? await searchParams : {};
  const { user, supabase } = await requireUser();

  let kitchens: DashboardKitchenItem[] = [];

  // Ambil dapur milik pengguna dari Supabase
  if (supabase && user.id !== '00000000-0000-4000-8000-000000000001') {
    try {
      const realKitchens = await listUserKitchens(supabase, user.id);
      kitchens = realKitchens.map((k) => ({
        id: k.id,
        organizationId: '00000000-0000-4000-8000-000000000001',
        code: k.code,
        name: k.name,
        pjName: k.pjName,
        bankCode: k.bankCode,
        accountNo: `****${k.accountNoLast4}`,
        accountNoLast4: k.accountNoLast4,
        adminFeeDefault: k.adminFeeDefault,
        highAmountThreshold: k.highAmountThreshold,
        periodId: k.periodId,
        year: k.year,
        month: k.month,
        openingBalance: k.openingBalance,
        periodStatus: k.periodStatus,
        nextPeriodOpeningBalance: null,
        pendingDraftCount: k.pendingDraftCount,
        needsManualCount: k.needsManualCount,
        lastUploadDate: k.lastUploadDate,
        currentUserRole: k.role,
        summary: k.summary,
      }));
    } catch {
      kitchens = [];
    }
  }

  // Fallback hanya untuk sesi pengujian demo
  if (kitchens.length === 0 && user.id === '00000000-0000-4000-8000-000000000001') {
    kitchens = defaultLedgerStore.listKitchenMeta().map((k) => ({
      ...k,
      currentUserRole: 'admin' as const,
    }));
  }

  // Jika ada dapur dan tidak meminta tampilan daftar ringkasan, langsung buka Buku Kas dapur utama
  const primaryKitchen = kitchens[0];
  if (primaryKitchen && resolvedParams.view !== 'summary') {
    redirect(`/k/${primaryKitchen.id}/ledger`);
  }

  const activePeriodLabel = primaryKitchen
    ? formatPeriodLabel(primaryKitchen.year, primaryKitchen.month)
    : formatPeriodLabel(new Date().getFullYear(), new Date().getMonth() + 1);

  const canCreateKitchen =
    kitchens.length === 0 ||
    kitchens.some((k) => k.currentUserRole === 'admin');
  const canUploadPrimary =
    kitchens.length > 0 &&
    (kitchens[0]?.currentUserRole === 'admin' ||
      kitchens[0]?.currentUserRole === 'maker');

  return (
    <div className="space-y-6">
      <DashboardSummary
        kitchens={kitchens}
        selectedPeriodLabel={activePeriodLabel}
        canCreateKitchen={canCreateKitchen}
        canUploadPrimary={canUploadPrimary}
      />
    </div>
  );
}

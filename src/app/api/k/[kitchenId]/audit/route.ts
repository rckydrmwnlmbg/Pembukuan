import { z } from 'zod';
import { kitchenRoute } from '@/server/http/kitchen-route';
import { defaultLedgerStore } from '@/server/ledger/service';
import { getKitchenAuditLogs as getKitchenAuditLogsSupabase } from '@/server/ledger/supabase-ledger';
import { isDemoModeEnabled } from '@/server/env';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const EmptyQuerySchema = z.object({}).strict();

export const GET = kitchenRoute(
  ['admin', 'maker', 'approver', 'viewer'],
  EmptyQuerySchema,
  async ({ kitchenId, user, supabase }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (!isDemoUser) {
      const logs = await getKitchenAuditLogsSupabase(supabase, kitchenId);
      return Response.json({
        kitchenId,
        logs,
      });
    }

    const logs = defaultLedgerStore.getKitchenAuditLogs(kitchenId);

    return Response.json({
      kitchenId,
      logs,
    });
  },
);

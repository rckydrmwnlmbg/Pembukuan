import { z } from 'zod';
import { kitchenRoute } from '@/server/http/kitchen-route';
import { UuidSchema } from '@/lib/schemas/common';
import { defaultUploadStore } from '@/server/upload/service';
import { deleteSupabaseUpload } from '@/server/ledger/supabase-ledger';
import { isDemoModeEnabled } from '@/server/env';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

const ParamsSchema = z.object({
  uploadId: UuidSchema,
});

const EmptyBodySchema = z.object({}).strict();

export const DELETE = kitchenRoute(
  ['admin', 'maker'],
  EmptyBodySchema,
  async ({ kitchenId, params, user, supabase }) => {
    const { uploadId } = ParamsSchema.parse(params);
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (!isDemoUser) {
      await deleteSupabaseUpload(supabase, kitchenId, uploadId);
      return Response.json({
        success: true,
        uploadId,
        message: 'Berkas berhasil ditolak dan dihapus dari antrean review.',
      });
    }

    defaultUploadStore.deleteUpload(kitchenId, uploadId);
    return Response.json({
      success: true,
      uploadId,
      message: 'Berkas berhasil ditolak dan dihapus dari antrean review.',
    });
  },
);

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError } from '@/server/http/errors';

const { createAdminClientMock, validateAndNormalizeMock } = vi.hoisted(() => ({
  createAdminClientMock: vi.fn(),
  validateAndNormalizeMock: vi.fn(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/server/supabase/admin', () => ({
  createAdminClient: createAdminClientMock,
}));

vi.mock('@/server/extraction/normalize-image', () => ({
  validateAndNormalizeTransferProofBytes: validateAndNormalizeMock,
}));

import {
  voidTransaction,
  updateTransaction,
  createTransaction,
  getSupabaseUploadFileBytes,
  deleteSupabaseUpload,
  processBatchUploadToSupabase,
} from '@/server/ledger/supabase-ledger';
import { defaultUploadStore } from '@/server/upload/service';

interface MockResponse {
  data?: unknown;
  error?: { message: string } | null;
  count?: number | null;
}

interface RecordedQuery {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete';
  payload?: unknown;
  filters: Array<[string, unknown, unknown?]>;
  selectedAfterMutation?: string;
}

function createMockSupabase(
  handler: (q: RecordedQuery) => MockResponse | Promise<MockResponse>,
  storageOverrides?: {
    upload?: ReturnType<typeof vi.fn>;
    download?: ReturnType<typeof vi.fn>;
    remove?: ReturnType<typeof vi.fn>;
  },
): { client: SupabaseClient; queries: RecordedQuery[] } {
  const queries: RecordedQuery[] = [];

  const from = vi.fn((table: string) => {
    const query: RecordedQuery = {
      table,
      op: 'select',
      filters: [],
    };
    queries.push(query);

    const resolve = () => Promise.resolve(handler(query));

    const builder: Record<string, unknown> = {
      select: vi.fn((cols?: string) => {
        if (query.op === 'update' || query.op === 'insert' || query.op === 'delete') {
          query.selectedAfterMutation = cols;
        } else {
          query.op = 'select';
          query.payload = cols;
        }
        return builder;
      }),
      insert: vi.fn((payload: unknown) => {
        query.op = 'insert';
        query.payload = payload;
        return builder;
      }),
      update: vi.fn((payload: unknown) => {
        query.op = 'update';
        query.payload = payload;
        return builder;
      }),
      delete: vi.fn(() => {
        query.op = 'delete';
        return builder;
      }),
      eq: vi.fn((col: string, val: unknown) => {
        query.filters.push(['eq', col, val]);
        return builder;
      }),
      neq: vi.fn((col: string, val: unknown) => {
        query.filters.push(['neq', col, val]);
        return builder;
      }),
      in: vi.fn((col: string, val: unknown) => {
        query.filters.push(['in', col, val]);
        return builder;
      }),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      single: vi.fn(resolve),
      maybeSingle: vi.fn(resolve),
      then: (
        onFulfilled?: (v: MockResponse) => unknown,
        onRejected?: (e: unknown) => unknown,
      ) => resolve().then(onFulfilled, onRejected),
    };

    return builder;
  });

  const storageFrom = vi.fn(() => ({
    upload:
      storageOverrides?.upload ?? vi.fn().mockResolvedValue({ data: { path: 'x' }, error: null }),
    download:
      storageOverrides?.download ?? vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }),
    remove:
      storageOverrides?.remove ?? vi.fn().mockResolvedValue({ data: [], error: null }),
  }));

  return {
    client: { from, storage: { from: storageFrom } } as unknown as SupabaseClient,
    queries,
  };
}

describe('supabase-ledger integrity & fail-closed security', () => {
  const KITCHEN_ID = '10000000-0000-4000-8000-000000000001';
  const PERIOD_ID = '20000000-0000-4000-8000-000000000001';
  const TX_ID = '30000000-0000-4000-8000-000000000001';
  const CHILD_TX_ID = '30000000-0000-4000-8000-000000000002';
  const UPLOAD_ID = '40000000-0000-4000-8000-000000000001';
  const USER_ID = '50000000-0000-4000-8000-000000000001';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('voidTransaction', () => {
    it('menolak pembatalan saat periode transaksi sudah dikunci (409)', async () => {
      const { client, queries } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          return {
            data: { id: TX_ID, period_id: PERIOD_ID, note: '', status: 'posted', version: 2 },
            error: null,
          };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'locked' }, error: null };
        }
        return { data: null, error: null };
      });

      await expect(
        voidTransaction(client, USER_ID, KITCHEN_ID, TX_ID, 'salah input', 2),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Transaksi tidak dapat dibatalkan karena periode buku kas sudah dikunci.',
      });

      expect(queries.some((q) => q.op === 'update')).toBe(false);
    });

    it('menolak expectedVersion yang usang sebelum update (409)', async () => {
      const { client, queries } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          return {
            data: { id: TX_ID, period_id: PERIOD_ID, note: '', status: 'posted', version: 3 },
            error: null,
          };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'open' }, error: null };
        }
        return { data: null, error: null };
      });

      await expect(
        voidTransaction(client, USER_ID, KITCHEN_ID, TX_ID, 'salah input', 2),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Konflik perubahan: transaksi ini telah diubah oleh sesi lain. Muat ulang halaman lalu coba kembali.',
      });

      expect(queries.some((q) => q.op === 'update')).toBe(false);
    });

    it('menolak race condition atomik saat 0 baris ter-update (409)', async () => {
      const { client, queries } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          return {
            data: { id: TX_ID, period_id: PERIOD_ID, note: 'awal', status: 'posted', version: 2 },
            error: null,
          };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'open' }, error: null };
        }
        if (q.table === 'transactions' && q.op === 'update') {
          return { data: [], error: null };
        }
        return { data: null, error: null };
      });

      await expect(
        voidTransaction(client, USER_ID, KITCHEN_ID, TX_ID, 'koreksi', 2),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Konflik perubahan: transaksi ini telah diubah oleh sesi lain. Muat ulang halaman lalu coba kembali.',
      });

      const updateQ = queries.find((q) => q.table === 'transactions' && q.op === 'update');
      expect(updateQ?.filters).toContainEqual(['eq', 'id', TX_ID]);
      expect(updateQ?.filters).toContainEqual(['eq', 'kitchen_id', KITCHEN_ID]);
      expect(updateQ?.filters).toContainEqual(['eq', 'version', 2]);
      expect(updateQ?.selectedAfterMutation).toBe('id');
    });

    it('mengembalikan voidedIds (termasuk admin_fee) dan periodId saat berhasil', async () => {
      let selectTxCall = 0;
      const { client, queries } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          selectTxCall += 1;
          if (selectTxCall === 1) {
            return {
              data: { id: TX_ID, period_id: PERIOD_ID, note: 'transfer', status: 'posted', version: 1 },
              error: null,
            };
          }
          return { data: [{ id: CHILD_TX_ID }], error: null };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'open' }, error: null };
        }
        if (q.table === 'transactions' && q.op === 'update') {
          return { data: [{ id: TX_ID }], error: null };
        }
        return { data: null, error: null };
      });

      const res = await voidTransaction(client, USER_ID, KITCHEN_ID, TX_ID, 'duplikat', 1);
      expect(res).toEqual({
        voidedIds: [TX_ID, CHILD_TX_ID],
        periodId: PERIOD_ID,
      });

      const updateQueries = queries.filter((q) => q.table === 'transactions' && q.op === 'update');
      expect(updateQueries).toHaveLength(2);
      expect(updateQueries[1]?.filters).toContainEqual(['in', 'id', [CHILD_TX_ID]]);
      expect(updateQueries[1]?.filters).toContainEqual(['eq', 'kitchen_id', KITCHEN_ID]);
    });

    it('meneruskan galat saat void biaya admin pasangan gagal (500)', async () => {
      let selectTxCall = 0;
      let updateTxCall = 0;
      const { client } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          selectTxCall += 1;
          if (selectTxCall === 1) {
            return {
              data: { id: TX_ID, period_id: PERIOD_ID, note: '', status: 'posted', version: 1 },
              error: null,
            };
          }
          return { data: [{ id: CHILD_TX_ID }], error: null };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'open' }, error: null };
        }
        if (q.table === 'transactions' && q.op === 'update') {
          updateTxCall += 1;
          if (updateTxCall === 1) {
            return { data: [{ id: TX_ID }], error: null };
          }
          return { data: null, error: { message: 'child update failed' } };
        }
        return { data: null, error: null };
      });

      await expect(
        voidTransaction(client, USER_ID, KITCHEN_ID, TX_ID, 'batal', 1),
      ).rejects.toMatchObject({ status: 500 });
    });
  });

  describe('updateTransaction & createTransaction bigint & optimistic lock', () => {
    it('updateTransaction menolak race condition atomik (0 baris ter-update -> 409) dan mengirim bigint sebagai string', async () => {
      const LARGE_AMOUNT = 9007199254740993n; // > Number.MAX_SAFE_INTEGER
      const { client, queries } = createMockSupabase((q) => {
        if (q.table === 'transactions' && q.op === 'select') {
          return {
            data: {
              id: TX_ID,
              kitchen_id: KITCHEN_ID,
              period_id: PERIOD_ID,
              kind: 'outgoing',
              status: 'posted',
              version: 4,
            },
            error: null,
          };
        }
        if (q.table === 'periods' && q.op === 'select') {
          return { data: { status: 'open' }, error: null };
        }
        if (q.table === 'transactions' && q.op === 'update') {
          return { data: [], error: null };
        }
        return { data: null, error: null };
      });

      await expect(
        updateTransaction(client, USER_ID, KITCHEN_ID, TX_ID, {
          version: 4,
          amount: LARGE_AMOUNT,
        }),
      ).rejects.toMatchObject({ status: 409 });

      const updateQ = queries.find((q) => q.table === 'transactions' && q.op === 'update');
      expect(updateQ?.payload).toMatchObject({
        debit: '0',
        credit: '9007199254740993',
        version: 5,
      });
      expect(updateQ?.filters).toContainEqual(['eq', 'id', TX_ID]);
      expect(updateQ?.filters).toContainEqual(['eq', 'kitchen_id', KITCHEN_ID]);
      expect(updateQ?.filters).toContainEqual(['eq', 'version', 4]);
      expect(updateQ?.selectedAfterMutation).toBe('id');
    });

    it('createTransaction mengirim debit dan credit sebagai string bigint (termasuk admin_fee)', async () => {
      const LARGE_AMOUNT = 9007199254740993n;
      const FEE_AMOUNT = 6500n;
      let insertedRows: Array<Record<string, unknown>> = [];

      const { client } = createMockSupabase((q) => {
        if (q.table === 'periods' && q.op === 'select') {
          return {
            data: [{ id: PERIOD_ID, kitchen_id: KITCHEN_ID, year: 2026, month: 3, opening_balance: '100000', status: 'open' }],
            error: null,
          };
        }
        if (q.table === 'transactions' && q.op === 'insert') {
          insertedRows = q.payload as Array<Record<string, unknown>>;
          return { data: insertedRows, error: null };
        }
        if (q.table === 'transactions' && q.op === 'select') {
          return {
            data: insertedRows.map((r) => ({
              ...r,
              debit: r.debit,
              credit: r.credit,
            })),
            error: null,
          };
        }
        if (q.table === 'kitchens' && q.op === 'select') {
          return {
            data: { id: KITCHEN_ID, code: 'DS-01', name: 'Dapur Uji', pj_name: 'PJ', admin_fee_default: '6500' },
            error: null,
          };
        }
        if (q.table === 'bank_accounts' && q.op === 'select') {
          return { data: { bank_code: 'BCA', account_no_last4: '1234' }, error: null };
        }
        return { data: null, error: null };
      });

      // Handle maybeSingle for ensurePeriodForTxDate returning object instead of array
      const origFrom = client.from.bind(client);
      let periodSelectCount = 0;
      (client as unknown as { from: SupabaseClient['from'] }).from = ((table: string) => {
        const b = origFrom(table) as unknown as Record<string, unknown>;
        if (table === 'periods') {
          periodSelectCount += 1;
          if (periodSelectCount === 1) {
            b.maybeSingle = vi.fn().mockResolvedValue({
              data: { id: PERIOD_ID, status: 'open' },
              error: null,
            });
          }
        }
        return b as unknown as ReturnType<SupabaseClient['from']>;
      }) as SupabaseClient['from'];

      await createTransaction(client, USER_ID, KITCHEN_ID, {
        periodId: PERIOD_ID,
        txDate: '2026-03-10',
        kind: 'outgoing',
        referenceNo: 'REF-BIGINT-01',
        description: 'Pembayaran besar sintetis',
        amount: LARGE_AMOUNT,
        includeAdminFee: true,
        adminFeeAmount: FEE_AMOUNT,
      });

      expect(insertedRows).toHaveLength(2);
      expect(insertedRows[0]?.debit).toBe('0');
      expect(insertedRows[0]?.credit).toBe('9007199254740993');
      expect(typeof insertedRows[0]?.credit).toBe('string');
      expect(insertedRows[1]?.debit).toBe('0');
      expect(insertedRows[1]?.credit).toBe('6500');
      expect(typeof insertedRows[1]?.credit).toBe('string');
    });
  });

  describe('fail-closed storage & upload helpers (no admin fallback)', () => {
    it('getSupabaseUploadFileBytes tidak memanggil createAdminClient atau getUploadFileBytes saat download RLS gagal', async () => {
      const storagePath = `${KITCHEN_ID}/2026/03/missing-file.png`;
      const fallbackSpy = vi.spyOn(defaultUploadStore, 'getUploadFileBytes');
      const cacheSpy = vi.spyOn(defaultUploadStore, 'getCachedFileBytes').mockReturnValue(undefined);

      const { client } = createMockSupabase(
        (q) => {
          if (q.table === 'uploads' && q.op === 'select') {
            return {
              data: {
                id: UPLOAD_ID,
                kitchen_id: KITCHEN_ID,
                storage_path: storagePath,
                mime: 'image/png',
                original_name: 'bukti.png',
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        {
          download: vi.fn().mockResolvedValue({ data: null, error: { message: 'forbidden' } }),
        },
      );

      await expect(
        getSupabaseUploadFileBytes(client, KITCHEN_ID, UPLOAD_ID),
      ).rejects.toMatchObject({
        status: 404,
        message: 'Berkas unggahan tidak dapat dimuat dari penyimpanan.',
      });

      expect(cacheSpy).toHaveBeenCalled();
      expect(createAdminClientMock).not.toHaveBeenCalled();
      expect(fallbackSpy).not.toHaveBeenCalled();

      cacheSpy.mockRestore();
      fallbackSpy.mockRestore();
    });

    it('getSupabaseUploadFileBytes memeriksa cache hanya setelah RLS mengonfirmasi baris milik dapur', async () => {
      const cacheSpy = vi.spyOn(defaultUploadStore, 'getCachedFileBytes');

      const { client } = createMockSupabase((q) => {
        if (q.table === 'uploads' && q.op === 'select') {
          return { data: null, error: { message: 'row not found' } };
        }
        return { data: null, error: null };
      });

      await expect(
        getSupabaseUploadFileBytes(client, KITCHEN_ID, UPLOAD_ID),
      ).rejects.toBeInstanceOf(HttpError);

      expect(cacheSpy).not.toHaveBeenCalled();
      expect(createAdminClientMock).not.toHaveBeenCalled();

      cacheSpy.mockRestore();
    });

    it('deleteSupabaseUpload menandai status failed dan melepas hash SHA-256 via RLS UPDATE tanpa delete/storage.remove/admin', async () => {
      const storageRemove = vi.fn().mockResolvedValue({ data: [], error: null });
      const { client, queries } = createMockSupabase(
        (q) => {
          if (q.table === 'uploads' && q.op === 'select') {
            return {
              data: {
                id: UPLOAD_ID,
                kitchen_id: KITCHEN_ID,
                status: 'needs_manual',
                storage_path: `${KITCHEN_ID}/2026/03/file.png`,
                sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
              },
              error: null,
            };
          }
          if (q.table === 'uploads' && q.op === 'update') {
            return { data: [{ id: UPLOAD_ID }], error: null };
          }
          return { data: null, error: null };
        },
        { remove: storageRemove },
      );

      const res = await deleteSupabaseUpload(client, KITCHEN_ID, UPLOAD_ID);
      expect(res).toEqual({
        uploadId: UPLOAD_ID,
        storagePath: `${KITCHEN_ID}/2026/03/file.png`,
      });

      const updQ = queries.find((q) => q.table === 'uploads' && q.op === 'update');
      expect(updQ).toBeDefined();
      const payload = updQ?.payload as { status: string; sha256: string };
      expect(payload.status).toBe('failed');
      expect(payload.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(payload.sha256).not.toBe('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
      expect(updQ?.filters).toContainEqual(['eq', 'id', UPLOAD_ID]);
      expect(updQ?.filters).toContainEqual(['eq', 'kitchen_id', KITCHEN_ID]);
      expect(updQ?.filters).toContainEqual(['neq', 'status', 'posted']);
      expect(updQ?.selectedAfterMutation).toBe('id');
      expect(queries.some((q) => q.op === 'delete')).toBe(false);
      expect(storageRemove).not.toHaveBeenCalled();
      expect(createAdminClientMock).not.toHaveBeenCalled();
    });

    it('deleteSupabaseUpload menolak dengan 500 saat RLS UPDATE gagal dan 409 saat 0 baris ter-update', async () => {
      const storageRemove = vi.fn();
      const { client: errClient } = createMockSupabase(
        (q) => {
          if (q.table === 'uploads' && q.op === 'select') {
            return {
              data: {
                id: UPLOAD_ID,
                kitchen_id: KITCHEN_ID,
                status: 'needs_manual',
                storage_path: `${KITCHEN_ID}/2026/03/file.png`,
                sha256: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
              },
              error: null,
            };
          }
          if (q.table === 'uploads' && q.op === 'update') {
            return { data: null, error: { message: 'rls denied' } };
          }
          return { data: null, error: null };
        },
        { remove: storageRemove },
      );

      await expect(
        deleteSupabaseUpload(errClient, KITCHEN_ID, UPLOAD_ID),
      ).rejects.toMatchObject({ status: 500 });
      expect(createAdminClientMock).not.toHaveBeenCalled();
      expect(storageRemove).not.toHaveBeenCalled();

      const { client: raceClient } = createMockSupabase(
        (q) => {
          if (q.table === 'uploads' && q.op === 'select') {
            return {
              data: {
                id: UPLOAD_ID,
                kitchen_id: KITCHEN_ID,
                status: 'needs_manual',
                storage_path: `${KITCHEN_ID}/2026/03/file.png`,
                sha256: 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
              },
              error: null,
            };
          }
          if (q.table === 'uploads' && q.op === 'update') {
            return { data: [], error: null };
          }
          return { data: null, error: null };
        },
        { remove: storageRemove },
      );

      await expect(
        deleteSupabaseUpload(raceClient, KITCHEN_ID, UPLOAD_ID),
      ).rejects.toMatchObject({ status: 409 });
      expect(createAdminClientMock).not.toHaveBeenCalled();
      expect(storageRemove).not.toHaveBeenCalled();
    });

    it('processBatchUploadToSupabase memakai upsert: false dan tetap melanjutkan ekstraksi tanpa adminClient bila Storage gagal', async () => {
      const prevMode = process.env.EXTRACTION_MODE;
      process.env.EXTRACTION_MODE = 'manual';
      const storageUpload = vi
        .fn()
        .mockResolvedValue({ data: null, error: { message: 'bucket missing' } });

      validateAndNormalizeMock.mockResolvedValue({
        storagePath: `${KITCHEN_ID}/2026/03/proof.png`,
        displayName: 'proof.png',
        mediaType: 'image/png',
        bytes: new Uint8Array([1, 2, 3, 4]),
        sha256: 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
      });

      const { client, queries } = createMockSupabase(
        (q) => {
          if (q.table === 'kitchens' && q.op === 'select') {
            return {
              data: { id: KITCHEN_ID, code: 'DS-01', name: 'Dapur Uji', pj_name: 'PJ', admin_fee_default: '6500' },
              error: null,
            };
          }
          if (q.table === 'bank_accounts' && q.op === 'select') {
            return { data: { bank_code: 'BCA', account_no_last4: '1234' }, error: null };
          }
          if (q.table === 'periods' && q.op === 'select') {
            return {
              data: [{ id: PERIOD_ID, kitchen_id: KITCHEN_ID, year: 2026, month: 3, opening_balance: '0', status: 'open' }],
              error: null,
            };
          }
          if (q.table === 'transactions' && q.op === 'select') {
            return { data: [], error: null };
          }
          if (q.table === 'uploads' && q.op === 'select') {
            return { data: null, error: null };
          }
          if (q.table === 'uploads' && q.op === 'insert') {
            return { data: q.payload, error: null };
          }
          return { data: null, error: null };
        },
        { upload: storageUpload },
      );

      try {
        const res = await processBatchUploadToSupabase(client, KITCHEN_ID, USER_ID, [
          { name: 'proof.png', bytes: new Uint8Array([1, 2, 3, 4]) },
        ]);

        expect(res).toHaveLength(1);
        expect(res[0]?.status).toBe('needs_manual');
        expect(storageUpload).toHaveBeenCalledTimes(1);
        expect(storageUpload).toHaveBeenCalledWith(
          `${KITCHEN_ID}/2026/03/proof.png`,
          expect.any(Uint8Array),
          expect.objectContaining({ upsert: false, contentType: 'image/png' }),
        );
        expect(queries.some((q) => q.table === 'uploads' && q.op === 'insert')).toBe(true);
        expect(createAdminClientMock).not.toHaveBeenCalled();
      } finally {
        if (prevMode === undefined) {
          delete process.env.EXTRACTION_MODE;
        } else {
          process.env.EXTRACTION_MODE = prevMode;
        }
      }
    });
  });
});

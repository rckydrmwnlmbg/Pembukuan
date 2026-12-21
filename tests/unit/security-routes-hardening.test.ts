import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '@/server/http/errors';

const KITCHEN_ID = '10000000-0000-4000-8000-000000000001';
const PERIOD_ID = '20000000-0000-4000-8000-000000000001';
const PERIOD_ID_2 = '20000000-0000-4000-8000-000000000002';
const TX_ID = '30000000-0000-4000-8000-000000000001';
const REAL_USER_ID = '90000000-0000-4000-8000-000000000099';
const OTHER_USER_ID = '90000000-0000-4000-8000-000000000088';

const mocks = vi.hoisted(() => ({
  demoEnabled: false,
  user: { id: '90000000-0000-4000-8000-000000000099', email: 'admin@sintetis.example' },
  supabase: null as unknown,
  adminListUsers: vi.fn(),
  adminGetUserById: vi.fn(),
  inviteUserByEmail: vi.fn(),
  getKitchenLedger: vi.fn(),
  voidTransaction: vi.fn(),
  listUserKitchens: vi.fn(),
  createKitchen: vi.fn(),
  defaultLedgerGet: vi.fn(),
}));

vi.mock('@/server/env', () => ({
  isDemoModeEnabled: () => mocks.demoEnabled,
  getEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: 'https://sintetis.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key_for_testing_only_32_bytes',
    NEXT_PUBLIC_DEMO: mocks.demoEnabled ? 'true' : 'false',
    SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_service_role_key_for_testing_only',
    FIELD_ENCRYPTION_KEY: 'YmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmJiYmI=',
    FIELD_HASH_KEY: 'YWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWFhYWE=',
    UPSTASH_REDIS_REST_URL: 'https://sintetis-redis.upstash.io',
    UPSTASH_REDIS_REST_TOKEN: 'dummy_upstash_redis_token_demo_minimum_length',
    EXTRACTION_MODE: 'manual',
    LLM_MODEL: 'deepseek-v4.1-flash',
    EXTRACTION_DAILY_LIMIT: 200,
    APP_ENV: mocks.demoEnabled ? 'demo' : 'production',
  }),
}));

vi.mock('@/server/security/rate-limit', () => ({
  apiLimiter: { limit: vi.fn().mockResolvedValue({ success: true, reset: Date.now() + 60_000 }) },
  uploadLimiter: { limit: vi.fn().mockResolvedValue({ success: true, reset: Date.now() + 60_000 }) },
}));

vi.mock('@/server/auth/require-user', () => ({
  requireUser: vi.fn(async () => ({ user: mocks.user, supabase: mocks.supabase })),
}));

vi.mock('@/server/auth/require-kitchen-role', () => ({
  requireKitchenRole: vi.fn(async (_kitchenId: string, allowedRoles: string[]) => {
    const role = (mocks.supabase as { __role?: string })?.__role ?? 'admin';
    if (!allowedRoles.includes(role)) {
      throw new HttpError(404, 'Tidak ditemukan');
    }
    return { user: mocks.user, supabase: mocks.supabase, role };
  }),
}));

vi.mock('@/server/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        listUsers: mocks.adminListUsers,
        getUserById: mocks.adminGetUserById,
      },
    },
  }),
}));

vi.mock('@/server/admin/invite-user', () => ({
  inviteUserByEmail: (...args: unknown[]) => mocks.inviteUserByEmail(...args),
}));

vi.mock('@/server/ledger/supabase-ledger', () => ({
  listUserKitchens: (...args: unknown[]) => mocks.listUserKitchens(...args),
  createKitchen: (...args: unknown[]) => mocks.createKitchen(...args),
  getKitchenLedger: (...args: unknown[]) => mocks.getKitchenLedger(...args),
  voidTransaction: (...args: unknown[]) => mocks.voidTransaction(...args),
  updateTransaction: vi.fn(),
  createTransaction: vi.fn(),
  getKitchenAuditLogs: vi.fn(),
  listSupabaseUploads: vi.fn(),
  processBatchUploadToSupabase: vi.fn(),
  postSupabaseReviewedUpload: vi.fn(),
  deleteSupabaseUpload: vi.fn(),
  getSupabaseUploadFileBytes: vi.fn(),
}));

vi.mock('@/server/ledger/service', () => ({
  defaultLedgerStore: {
    listKitchenMeta: vi.fn(() => {
      throw new Error('should not access demo store');
    }),
    clearDemoKitchens: vi.fn(),
    createKitchen: vi.fn(() => {
      throw new Error('should not access demo store');
    }),
    getKitchenLedger: (...args: unknown[]) => mocks.defaultLedgerGet(...args),
    getKitchen: vi.fn(() => {
      throw new Error('should not access demo store');
    }),
    updateKitchenSettings: vi.fn(() => {
      throw new Error('should not access demo store');
    }),
  },
}));

import { POST as kitchensPost } from '@/app/api/kitchens/route';
import { GET as membersGet, POST as membersPost } from '@/app/api/k/[kitchenId]/members/route';
import { GET as settingsGet, PATCH as settingsPatch } from '@/app/api/k/[kitchenId]/settings/route';
import { PATCH as txPatch } from '@/app/api/k/[kitchenId]/transactions/[txId]/route';
import { GET as txGet } from '@/app/api/k/[kitchenId]/transactions/route';

function makeRequest(url: string, method: string, body?: unknown, extraHeaders?: Record<string, string>) {
  return new Request(url, {
    method,
    headers: {
      host: 'app.kasdapur.example',
      origin: 'https://app.kasdapur.example',
      'content-type': 'application/json',
      ...extraHeaders,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Route hardening security checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.demoEnabled = false;
    mocks.user = { id: REAL_USER_ID, email: 'admin@sintetis.example' };
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_APP_URL;
  });

  it('rejects clear_demo with 403 when demo mode is disabled', async () => {
    mocks.supabase = {};
    const res = await kitchensPost(
      makeRequest('https://app.kasdapur.example/api/kitchens', 'POST', { action: 'clear_demo' }),
    );
    expect(res.status).toBe(403);
  });

  it('rejects kitchen delete with 404 for non-admin user without archiving', async () => {
    const updateSpy = vi.fn();
    mocks.supabase = {
      from: (table: string) => {
        if (table === 'kitchen_members') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { role: 'maker' }, error: null }),
                }),
              }),
            }),
          };
        }
        return { update: updateSpy };
      },
    };

    const res = await kitchensPost(
      makeRequest('https://app.kasdapur.example/api/kitchens', 'POST', {
        action: 'delete',
        kitchenId: KITCHEN_ID,
      }),
    );
    expect(res.status).toBe(404);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('encrypts accountNo, updates only active open periodId with string bigint, and writes redacted audit_logs', async () => {
    const kitchenUpdates: Array<Record<string, unknown>> = [];
    const bankUpdates: Array<Record<string, unknown>> = [];
    const periodUpdates: Array<{ payload: Record<string, unknown>; eqCalls: Array<[string, unknown]> }> = [];
    const auditInserts: Array<Record<string, unknown>> = [];

    mocks.getKitchenLedger.mockResolvedValue({
      kitchen: {
        id: KITCHEN_ID,
        name: 'Dapur Uji',
        code: 'DPR-UJI',
        pjName: 'PJ Uji',
        bankCode: 'BCA',
        accountNoLast4: '4321',
        adminFeeDefault: 6500n,
        openingBalance: 1000000n,
        periodId: PERIOD_ID,
        year: 2026,
        month: 4,
        periodStatus: 'open',
      },
    });

    mocks.supabase = {
      __role: 'admin',
      from: (table: string) => {
        if (table === 'kitchens') {
          return {
            update: (payload: Record<string, unknown>) => {
              kitchenUpdates.push(payload);
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        if (table === 'bank_accounts') {
          return {
            update: (payload: Record<string, unknown>) => {
              bankUpdates.push(payload);
              return { eq: async () => ({ error: null }) };
            },
          };
        }
        if (table === 'periods') {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    order: () => ({
                      limit: () => ({
                        maybeSingle: async () => ({
                          data: { id: PERIOD_ID, year: 2026, month: 4 },
                          error: null,
                        }),
                      }),
                    }),
                  }),
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              const eqCalls: Array<[string, unknown]> = [];
              const chain = {
                eq: (col: string, val: unknown) => {
                  eqCalls.push([col, val]);
                  return Promise.resolve({ error: null });
                },
              };
              periodUpdates.push({ payload, eqCalls });
              return chain;
            },
          };
        }
        if (table === 'audit_logs') {
          return {
            insert: async (payload: Record<string, unknown>) => {
              auditInserts.push(payload);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const rawAccountNo = '12345678904321';
    const res = await settingsPatch(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/settings`, 'PATCH', {
        name: 'Dapur Uji',
        code: 'DPR-UJI',
        pjName: 'PJ Uji',
        bankCode: 'BCA',
        accountNo: rawAccountNo,
        adminFeeDefault: '6500',
        initialOpeningBalance: '1000000',
      }),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );

    expect(res.status).toBe(200);
    expect(kitchenUpdates[0]?.admin_fee_default).toBe('6500');
    expect(bankUpdates[0]?.account_no_last4).toBe('4321');
    expect(bankUpdates[0]?.account_no_enc).toBeTruthy();
    expect(bankUpdates[0]?.account_no_enc).not.toBe(rawAccountNo);
    expect(bankUpdates[0]?.account_no_hash).toBeTruthy();
    expect(periodUpdates[0]?.payload.opening_balance).toBe('1000000');
    expect(periodUpdates[0]?.eqCalls).toEqual([['id', PERIOD_ID]]);
    expect(auditInserts[0]?.action).toBe('kitchens.update');
    expect(JSON.stringify(auditInserts[0]?.after)).not.toContain(rawAccountNo);
  });

  it('propagates 409 period conflict in settings PATCH instead of swallowing error', async () => {
    mocks.supabase = {
      __role: 'admin',
      from: (table: string) => {
        if (table === 'kitchens' || table === 'bank_accounts') {
          return {
            update: () => ({ eq: async () => ({ error: null }) }),
          };
        }
        if (table === 'periods') {
          return {
            select: (cols: string) => {
              if (cols === 'id, year, month') {
                return {
                  eq: () => ({
                    eq: () => ({
                      order: () => ({
                        order: () => ({
                          limit: () => ({
                            maybeSingle: async () => ({
                              data: { id: PERIOD_ID, year: 2026, month: 4 },
                              error: null,
                            }),
                          }),
                        }),
                      }),
                    }),
                  }),
                };
              }
              return {
                eq: () => ({
                  eq: () => ({
                    eq: () => ({
                      neq: () => ({
                        maybeSingle: async () => ({
                          data: { id: PERIOD_ID_2 },
                          error: null,
                        }),
                      }),
                    }),
                  }),
                }),
              };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const res = await settingsPatch(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/settings`, 'PATCH', {
        name: 'Dapur Uji',
        code: 'DPR-UJI',
        pjName: 'PJ Uji',
        bankCode: 'BCA',
        accountNo: '999088001122',
        adminFeeDefault: '6500',
        year: 2026,
        month: 5,
      }),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );

    expect(res.status).toBe(409);
  });

  it('denies viewer on GET members (404) and uses getUserById for admin', async () => {
    mocks.supabase = { __role: 'viewer' };
    const denied = await membersGet(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/members`, 'GET'),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );
    expect(denied.status).toBe(404);

    mocks.supabase = {
      __role: 'admin',
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                { user_id: REAL_USER_ID, role: 'admin', created_at: '2026-01-01T00:00:00Z' },
                { user_id: OTHER_USER_ID, role: 'maker', created_at: '2026-01-02T00:00:00Z' },
              ],
              error: null,
            }),
          }),
        }),
      }),
    };
    mocks.adminGetUserById
      .mockResolvedValueOnce({ data: { user: { email: 'admin@sintetis.example' } } })
      .mockResolvedValueOnce({ data: { user: { email: 'maker@sintetis.example' } } });

    const allowed = await membersGet(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/members`, 'GET'),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );
    expect(allowed.status).toBe(200);
    expect(mocks.adminListUsers).not.toHaveBeenCalled();
    expect(mocks.adminGetUserById).toHaveBeenCalledTimes(2);
    const json = (await allowed.json()) as { members: Array<{ email: string }> };
    expect(json.members.map((m) => m.email)).toEqual([
      'admin@sintetis.example',
      'maker@sintetis.example',
    ]);
  });

  it('ignores spoofed x-forwarded-host header when building invite redirectUrl', async () => {
    process.env.NEXT_PUBLIC_APP_URL = 'https://trusted.kasdapur.example';
    mocks.adminListUsers.mockResolvedValue({ data: { users: [] }, error: null });
    mocks.inviteUserByEmail.mockResolvedValue({
      userId: OTHER_USER_ID,
      email: 'new@sintetis.example',
      invitedAt: '2026-01-01T00:00:00Z',
    });

    const auditInserts: Array<Record<string, unknown>> = [];
    mocks.supabase = {
      __role: 'admin',
      from: (table: string) => {
        if (table === 'kitchen_members') {
          return { upsert: async () => ({ error: null }) };
        }
        if (table === 'audit_logs') {
          return {
            insert: async (payload: Record<string, unknown>) => {
              auditInserts.push(payload);
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const res = await membersPost(
      makeRequest(
        `https://app.kasdapur.example/api/k/${KITCHEN_ID}/members`,
        'POST',
        { email: 'new@sintetis.example', role: 'maker' },
        { 'x-forwarded-host': 'evil.attacker.example' },
      ),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.inviteUserByEmail).toHaveBeenCalledWith(
      'new@sintetis.example',
      'https://trusted.kasdapur.example/auth/callback?next=/set-password',
      { appName: 'Kasdapur', roleLabel: 'Maker (Operasional)' },
    );
    expect(auditInserts[0]?.action).toBe('kitchen_members.insert');
  });

  it('forwards version on void and queries ledger summary by returned periodId', async () => {
    mocks.supabase = { __role: 'maker' };
    mocks.voidTransaction.mockResolvedValue({
      voidedIds: [TX_ID],
      periodId: PERIOD_ID_2,
    });
    mocks.getKitchenLedger.mockResolvedValue({
      summary: {
        openingBalance: 500000n,
        totalIncoming: 0n,
        totalOutgoing: 0n,
        closingBalance: 500000n,
        incomingCount: 0,
        outgoingCount: 0,
      },
    });

    const res = await txPatch(
      makeRequest(
        `https://app.kasdapur.example/api/k/${KITCHEN_ID}/transactions/${TX_ID}`,
        'PATCH',
        { action: 'void', version: 3, reason: 'Koreksi salah input' },
      ),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID, txId: TX_ID }) },
    );

    expect(res.status).toBe(200);
    expect(mocks.voidTransaction).toHaveBeenCalledWith(
      mocks.supabase,
      REAL_USER_ID,
      KITCHEN_ID,
      TX_ID,
      'Koreksi salah input',
      3,
    );
    expect(mocks.getKitchenLedger).toHaveBeenCalledWith(
      mocks.supabase,
      KITCHEN_ID,
      PERIOD_ID_2,
    );
  });

  it('does not fall back to defaultLedgerStore when real user GET transactions fails', async () => {
    mocks.supabase = { __role: 'viewer' };
    mocks.getKitchenLedger.mockRejectedValue(new HttpError(500, 'DB down'));

    const res = await txGet(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/transactions`, 'GET'),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );

    expect(res.status).toBe(500);
    expect(mocks.defaultLedgerGet).not.toHaveBeenCalled();
  });

  it('rejects kitchen create with 403 when user only holds non-admin memberships', async () => {
    mocks.supabase = {
      from: (table: string) => {
        if (table === 'kitchen_members') {
          return {
            select: () => ({
              eq: async () => ({
                data: [{ role: 'maker' }, { role: 'viewer' }],
                error: null,
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const res = await kitchensPost(
      makeRequest('https://app.kasdapur.example/api/kitchens', 'POST', {
        action: 'create',
        name: 'Dapur Baru',
        code: 'DPR-02',
        pjName: 'PJ Baru',
        bankCode: 'BCA',
        accountNo: '1234567890',
        openingBalance: '1000000',
      }),
    );

    expect(res.status).toBe(403);
    expect(mocks.createKitchen).not.toHaveBeenCalled();
  });

  it('allows kitchen create when user has 0 memberships or at least one admin membership', async () => {
    mocks.createKitchen.mockResolvedValue({
      id: KITCHEN_ID,
      periodId: PERIOD_ID,
    });

    mocks.supabase = {
      from: () => ({
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
      }),
    };

    const firstRes = await kitchensPost(
      makeRequest('https://app.kasdapur.example/api/kitchens', 'POST', {
        action: 'create',
        name: 'Dapur Pertama',
        code: 'DPR-01',
        pjName: 'PJ Satu',
        bankCode: 'BCA',
        accountNo: '1234567890',
        openingBalance: '500000',
      }),
    );
    expect(firstRes.status).toBe(200);

    mocks.supabase = {
      from: () => ({
        select: () => ({
          eq: async () => ({
            data: [{ role: 'viewer' }, { role: 'admin' }],
            error: null,
          }),
        }),
      }),
    };

    const adminRes = await kitchensPost(
      makeRequest('https://app.kasdapur.example/api/kitchens', 'POST', {
        action: 'create',
        name: 'Dapur Kedua',
        code: 'DPR-02',
        pjName: 'PJ Dua',
        bankCode: 'BRI',
        accountNo: '0987654321',
        openingBalance: '750000',
      }),
    );
    expect(adminRes.status).toBe(200);
    expect(mocks.createKitchen).toHaveBeenCalledTimes(2);
  });

  it('returns currentUserRole from GET settings', async () => {
    mocks.supabase = { __role: 'viewer' };
    mocks.getKitchenLedger.mockResolvedValue({
      kitchen: {
        id: KITCHEN_ID,
        name: 'Dapur Uji',
        code: 'DPR-UJI',
        pjName: 'PJ Uji',
        bankCode: 'BCA',
        accountNoLast4: '4321',
        adminFeeDefault: 6500n,
        openingBalance: 1000000n,
        periodId: PERIOD_ID,
        year: 2026,
        month: 4,
        periodStatus: 'open',
        pendingDraftCount: 0,
        needsManualCount: 0,
      },
    });

    const res = await settingsGet(
      makeRequest(`https://app.kasdapur.example/api/k/${KITCHEN_ID}/settings`, 'GET'),
      { params: Promise.resolve({ kitchenId: KITCHEN_ID }) },
    );

    expect(res.status).toBe(200);
    const json = (await res.json()) as { currentUserRole?: string };
    expect(json.currentUserRole).toBe('viewer');
  });
});

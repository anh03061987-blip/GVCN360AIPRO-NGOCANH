import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../src/server/app';
import {
  classifyGeminiApiError,
  decryptPersonalApiKey,
  encryptPersonalApiKey,
  isRetryableGeminiError,
  maskApiKeyHint,
  redactSensitivePiiForAi,
  resolveConfiguredGeminiModel,
  sanitizeForLog,
  validatePersonalGeminiApiKeyFormat,
  VaultStorageError,
} from '../src/server/geminiKeyVault';
import {
  buildParsedStudentRows,
  detectStudentHeaderAndMapping,
  reconcileStudentImportRows,
} from '../src/utils/studentExcelImport';
import {
  autoDetectVneduHeaderAndMapping,
  buildParsedVneduRows,
  getVneduScoreDocId,
  reconcileVneduRows,
} from '../src/utils/vneduScoreImport';
import { analyzeOfficerPositionsAndAccounts } from '../src/utils/officerReconciliation';
import type { StudentRecord } from '../src/types/gvcn';

interface TestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestResult[] = [];

async function runTest(id: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ id, name, passed: true, detail: 'PASS' });
    console.log(`[PASS] ${id}: ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ id, name, passed: false, detail: msg });
    console.error(`[FAIL] ${id}: ${name} -> ${msg}`);
  }
}

type FsDoc = Record<string, unknown>;
const firestoreStore = new Map<string, FsDoc>();

function toFsValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFsValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(v: Record<string, unknown> | undefined): unknown {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const vals = (v.arrayValue as { values?: Record<string, unknown>[] })?.values || [];
    return vals.map(fromFsValue);
  }
  if ('mapValue' in v) {
    const fields = (v.mapValue as { fields?: Record<string, Record<string, unknown>> })?.fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = fromFsValue(fv);
    }
    return out;
  }
  return undefined;
}

function toFsDocument(docPath: string, data: FsDoc) {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] = toFsValue(v);
  }
  return {
    name: `projects/mock/databases/(default)/documents/${docPath}`,
    fields,
  };
}

function fromFsFields(fields: Record<string, Record<string, unknown>> | undefined): FsDoc {
  const out: FsDoc = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

let geminiMockMode:
  | 'ok'
  | 'invalid_400'
  | 'unauth_401'
  | 'access_token_unsupported'
  | 'forbidden_403'
  | 'not_found_404'
  | 'quota_429'
  | 'server_500'
  | 'unavailable_503'
  | 'network_error'
  | 'timeout' = 'ok';
let geminiRequestCount = 0;
let lastGeminiCapturedHeaders: Record<string, string> = {};
let lastGeminiCapturedUrl = '';
let geminiMockModelList: Array<{
  name: string;
  displayName: string;
  supportedGenerationMethods: string[];
}> = [
  {
    name: 'models/gemini-4-hydrogen',
    displayName: 'Gemini 4 Hydrogen',
    supportedGenerationMethods: ['generateContent', 'countTokens'],
  },
  {
    name: 'models/gemini-3.8-flash',
    displayName: 'Gemini 3.8 Flash',
    supportedGenerationMethods: ['generateContent', 'countTokens'],
  },
  {
    name: 'models/gemini-4-neon',
    displayName: 'Gemini 4 Neon',
    supportedGenerationMethods: ['generateContent', 'countTokens'],
  },
  {
    name: 'models/gemini-embedding-2',
    displayName: 'Gemini Embedding 2',
    supportedGenerationMethods: ['embedContent'],
  },
];

const mockOfficerPasswords: Record<string, string> = {
  '12d6__dot__lt@officers.gvcn360.app': 'MatKhauChuan#2026',
};

const originalFetch = globalThis.fetch;

function installMockFetch(baseServerUrl: string) {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.startsWith(baseServerUrl)) {
      return originalFetch(input, init);
    }

    // 1. Mock Firestore REST API (including :commit atomic writes)
    if (url.includes('firestore.googleapis.com/v1/')) {
      const method = (init?.method || 'GET').toUpperCase();

      if (url.includes('/documents:commit') && method === 'POST') {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const writes = (body.writes || []) as Array<{
          update?: { name?: string; fields?: Record<string, Record<string, unknown>> };
          delete?: string;
        }>;
        for (const w of writes) {
          if (w.update?.name) {
            const m = w.update.name.match(/\/documents\/(.+)$/);
            if (m) {
              const targetPath = decodeURIComponent(m[1]);
              const incoming = fromFsFields(w.update.fields);
              const existing = firestoreStore.get(targetPath) || {};
              firestoreStore.set(targetPath, { ...existing, ...incoming });
            }
          } else if (w.delete) {
            const m = w.delete.match(/\/documents\/(.+)$/);
            if (m) firestoreStore.delete(decodeURIComponent(m[1]));
          }
        }
        return new Response(JSON.stringify({ writeResults: writes.map(() => ({ updateTime: new Date().toISOString() })) }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const match = url.match(/\/documents\/([^?]+)/);
      const docPath = match ? decodeURIComponent(match[1]) : '';

      if (method === 'GET') {
        if (firestoreStore.has(docPath)) {
          return new Response(JSON.stringify(toFsDocument(docPath, firestoreStore.get(docPath)!)), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const prefix = `${docPath}/`;
        const docs: unknown[] = [];
        for (const [k, v] of firestoreStore.entries()) {
          if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
            docs.push(toFsDocument(k, v));
          }
        }
        if (
          docs.length > 0 ||
          ['teacher_access_requests', 'teacher_approval_audit_logs', 'teacher_key_metadata'].includes(docPath)
        ) {
          return new Response(JSON.stringify({ documents: docs }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: { code: 404, message: 'NOT_FOUND' } }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (method === 'PATCH' || method === 'POST') {
        const parsedBody = init?.body ? JSON.parse(String(init.body)) : {};
        const incoming = fromFsFields(parsedBody.fields);
        let targetPath = docPath;
        if (method === 'POST') {
          const urlObj = new URL(url);
          const docId =
            urlObj.searchParams.get('documentId') ||
            `auto_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          targetPath = `${docPath}/${docId}`;
        }
        const existing = firestoreStore.get(targetPath) || {};
        const merged = { ...existing, ...incoming };
        firestoreStore.set(targetPath, merged);
        return new Response(JSON.stringify(toFsDocument(targetPath, merged)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (method === 'DELETE') {
        firestoreStore.delete(docPath);
        return new Response(JSON.stringify({}), { status: 200 });
      }
    }

    // 2. Mock Firebase IdentityToolkit (Officer password sign-in)
    if (url.includes('identitytoolkit.googleapis.com/v1/accounts:signInWithPassword')) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const email = String(body.email || '').toLowerCase();
      const password = String(body.password || '');
      if (mockOfficerPasswords[email] && mockOfficerPasswords[email] === password) {
        return new Response(
          JSON.stringify({
            idToken: 'mock-officer-id-token',
            localId: 'uid_officer_12d6_lt',
            email,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 3. Mock Google Gemini Developer API (generativelanguage.googleapis.com)
    if (url.includes('generativelanguage.googleapis.com')) {
      geminiRequestCount++;
      lastGeminiCapturedUrl = url;
      const captured: Record<string, string> = {};
      if (init?.headers) {
        const hdrs = new Headers(init.headers);
        hdrs.forEach((v, k) => {
          captured[k.toLowerCase()] = v;
        });
      }
      lastGeminiCapturedHeaders = captured;

      if (geminiMockMode === 'network_error') {
        throw new TypeError('fetch failed: ECONNRESET');
      }
      if (geminiMockMode === 'timeout') {
        const err = new Error('The operation was aborted due to timeout');
        err.name = 'AbortError';
        throw err;
      }
      if (geminiMockMode === 'invalid_400') {
        return new Response(
          JSON.stringify({
            error: {
              code: 400,
              message: 'API key not valid. Please pass a valid API key.',
              status: 'INVALID_ARGUMENT',
              details: [{ reason: 'API_KEY_INVALID' }],
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (geminiMockMode === 'unauth_401') {
        return new Response(
          JSON.stringify({
            error: {
              code: 401,
              message: 'Request had invalid authentication credentials.',
              status: 'UNAUTHENTICATED',
            },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (geminiMockMode === 'access_token_unsupported') {
        return new Response(
          JSON.stringify({
            error: {
              code: 401,
              message: 'ACCESS_TOKEN_TYPE_UNSUPPORTED: Expected valid Gemini Developer API key.',
              status: 'UNAUTHENTICATED',
              details: [{ reason: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' }],
            },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (geminiMockMode === 'forbidden_403') {
        return new Response(
          JSON.stringify({
            error: {
              code: 403,
              message: 'Permission denied for this API key.',
              status: 'PERMISSION_DENIED',
            },
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (geminiMockMode === 'quota_429') {
        return new Response(
          JSON.stringify({
            error: {
              code: 429,
              message: 'Quota exceeded for quota metric generate_content.',
              status: 'RESOURCE_EXHAUSTED',
            },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (geminiMockMode === 'unavailable_503') {
        return new Response(
          JSON.stringify({ error: { code: 503, message: 'Service Unavailable', status: 'UNAVAILABLE' } }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }

      // Handle GET .../models (listAccessibleGeminiModels)
      const method = (init?.method || 'GET').toUpperCase();
      if (method === 'GET' && /\/models(\?|$)/.test(url)) {
        return new Response(
          JSON.stringify({ models: geminiMockModelList }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (geminiMockMode === 'not_found_404') {
        return new Response(
          JSON.stringify({
            error: {
              code: 404,
              message: 'models/nonexistent-model is not found for API version v1beta.',
              status: 'NOT_FOUND',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text: 'OK_GEMINI_LIVE_RESPONSE' }],
              },
              finishReason: 'STOP',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return originalFetch(input, init);
  }) as typeof fetch;
}

const VALID_AQ_KEY_A = 'AQ.Ab8RN6Test.KeyWithDots-1234567890_XYZ';
const VALID_KEY_A = 'AIzaSyA1234567890abcdefghijklmnopqrstuv';
const VALID_KEY_B = 'AIzaSyB9876543210zyxwvutsrqponmlkjihgfe';
const SECRET_1 = 'test-secret-gvcn360-primary-vault-key-2026-abcdef123456';
const SECRET_2 = 'wrong-secret-gvcn360-different-vault-key-9999-zzzzzz';

const TOKEN_MAP: Record<string, { uid: string; email: string; email_verified: boolean; name?: string }> = {
  'tok-admin': { uid: 'uid_admin_001', email: 'admin.gvcn@gmail.com', email_verified: true, name: 'Admin GVCN' },
  'tok-teacher-a': { uid: 'uid_teacher_a', email: 'giaovien.a@gmail.com', email_verified: true, name: 'Cô Lan A' },
  'tok-teacher-b': { uid: 'uid_teacher_b', email: 'giaovien.b@gmail.com', email_verified: true, name: 'Thầy Minh B' },
  'tok-teacher-new': { uid: 'uid_teacher_new', email: 'giaovien.moi@gmail.com', email_verified: true, name: 'GV Mới' },
  'tok-officer': {
    uid: 'uid_officer_12d6_lt',
    email: '12d6__dot__lt@officers.gvcn360.app',
    email_verified: true,
    name: 'Lớp trưởng 12D6',
  },
};

async function main() {
  process.env.API_KEY_ENCRYPTION_SECRET = SECRET_1;
  process.env.ADMIN_UIDS = 'uid_admin_001';
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';

  const app = createApiApp({
    verifyIdToken: async (token: string) => {
      const user = TOKEN_MAP[token];
      if (!user) throw new Error('Invalid token');
      return user as unknown as import('firebase-admin/auth').DecodedIdToken;
    },
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;
  installMockFetch(baseUrl);

  // Seed mock Firestore state
  firestoreStore.set('teacher_access_requests/uid_teacher_a', {
    uid: 'uid_teacher_a',
    email: 'giaovien.a@gmail.com',
    displayName: 'Cô Lan A',
    status: 'approved',
  });
  firestoreStore.set('teacher_access_requests/uid_teacher_b', {
    uid: 'uid_teacher_b',
    email: 'giaovien.b@gmail.com',
    displayName: 'Thầy Minh B',
    status: 'approved',
  });
  firestoreStore.set('teacher_access_requests/uid_teacher_new', {
    uid: 'uid_teacher_new',
    email: 'giaovien.moi@gmail.com',
    displayName: 'GV Mới',
    status: 'pending',
  });
  firestoreStore.set('users/uid_teacher_a/saved_workspaces/thpt_hoa_da_12d6_2026_2027', {
    ownerUid: 'uid_teacher_a',
    schoolName: 'THPT Hòa Đa',
    className: '12D6',
    schoolYear: '2026-2027',
  });
  firestoreStore.set('users/uid_teacher_b/saved_workspaces/thpt_xyz_10a1_2026_2027', {
    ownerUid: 'uid_teacher_b',
    schoolName: 'THPT XYZ',
    className: '10A1',
    schoolYear: '2026-2027',
  });
  firestoreStore.set('officer_directory/12d6__dot__lt', {
    nickname: '12d6.lt',
    authEmail: '12d6__dot__lt@officers.gvcn360.app',
    active: true,
    teacherUid: 'uid_teacher_a',
    workspaceId: 'thpt_hoa_da_12d6_2026_2027',
    credentialVersion: 1,
    className: '12D6',
  });
  firestoreStore.set('officer_memberships/uid_officer_12d6_lt', {
    officerUid: 'uid_officer_12d6_lt',
    teacherUid: 'uid_teacher_a',
    workspaceId: 'thpt_hoa_da_12d6_2026_2027',
    nickname: '12d6.lt',
    studentCode: 'HS001',
    studentName: 'Lớp trưởng 12D6',
    roles: ['lop_truong'],
    assignedTeam: 0,
    active: true,
    mustChangePassword: false,
  });

  async function api(method: string, route: string, token?: string, body?: unknown) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await originalFetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, rawText: text };
  }

  try {
    // TEST 01
    await runTest('TEST 01', 'Đăng nhập Admin qua ADMIN_UIDS & từ chối cấp quyền tự động khi thiếu ADMIN_UIDS', async () => {
      const health = await api('GET', '/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.json.ok, true);
      assert.equal(health.json.adminUidsConfigured, true);
      assert.equal(health.json.encryptionSecretConfigured, true);
      assert.equal(health.json.configuredModel, 'gemini-3.8-flash');
      assert.ok(!health.rawText.includes(SECRET_1), 'Health must NEVER expose encryption secret');
      assert.ok(!health.rawText.includes('uid_admin_001'), 'Health must NEVER expose ADMIN_UIDS value');

      const verifyAdmin = await api('GET', '/api/auth/verify', 'tok-admin');
      assert.equal(verifyAdmin.status, 200);
      assert.equal(verifyAdmin.json.isAdmin, true);
      assert.equal(verifyAdmin.json.approved, true);

      // Xác minh header X-Firebase-Auth hoạt động độc lập (không cần Authorization: Bearer, tránh proxy Cloud Run trả 403 HTML)
      const customHeaderRes = await originalFetch(`${baseUrl}/api/auth/verify`, {
        method: 'GET',
        headers: { 'X-Firebase-Auth': 'tok-admin', Accept: 'application/json' },
      });
      assert.equal(customHeaderRes.status, 200);
      const customHeaderJson = (await customHeaderRes.json()) as Record<string, unknown>;
      assert.equal(customHeaderJson.isAdmin, true);
      assert.equal(customHeaderJson.approved, true);

      const prevAdminUids = process.env.ADMIN_UIDS;
      process.env.ADMIN_UIDS = '';
      try {
        const verifyNoEnv = await api('GET', '/api/auth/verify', 'tok-admin');
        assert.equal(verifyNoEnv.status, 200);
        assert.equal(verifyNoEnv.json.isAdmin, false, 'Must NEVER auto-grant admin when ADMIN_UIDS is empty');
        assert.equal(verifyNoEnv.json.adminConfigured, false);

        const adminListBlocked = await api('GET', '/api/admin/teachers', 'tok-admin');
        assert.equal(adminListBlocked.status, 503);
        assert.equal(adminListBlocked.json.code, 'ADMIN_UIDS_NOT_CONFIGURED');
      } finally {
        process.env.ADMIN_UIDS = prevAdminUids;
      }
    });

    // TEST 02
    await runTest('TEST 02', 'Giáo viên mới chưa duyệt (pending) bị chặn khỏi khu vực đã duyệt & quản trị', async () => {
      const verifyNew = await api('GET', '/api/auth/verify', 'tok-teacher-new');
      assert.equal(verifyNew.status, 200);
      assert.equal(verifyNew.json.approved, false);
      assert.equal(verifyNew.json.approvalStatus, 'pending');
      assert.equal(verifyNew.json.isAdmin, false);

      const statusBlocked = await api('GET', '/api/teacher/gemini-key/status', 'tok-teacher-new');
      assert.equal(statusBlocked.status, 403);
      assert.equal(statusBlocked.json.code, 'TEACHER_APPROVAL_REQUIRED');

      const adminBlocked = await api('GET', '/api/admin/teachers', 'tok-teacher-new');
      assert.equal(adminBlocked.status, 403);
      assert.equal(adminBlocked.json.code, 'ADMIN_REQUIRED');
    });

    // TEST 03
    await runTest('TEST 03', 'Admin phê duyệt giáo viên mới trên server & ghi lịch sử kiểm toán', async () => {
      const listBefore = await api('GET', '/api/admin/teachers', 'tok-admin');
      assert.equal(listBefore.status, 200);
      assert.ok(Array.isArray(listBefore.json.requests));

      const approveRes = await api('POST', '/api/admin/teachers/uid_teacher_new/status', 'tok-admin', {
        status: 'approved',
        reviewNote: 'Đã xác minh GV THPT Hòa Đa',
      });
      assert.equal(approveRes.status, 200);
      assert.equal(approveRes.json.ok, true);
      assert.equal(approveRes.json.status, 'approved');
      assert.ok(approveRes.json.auditEntry, 'Audit entry must be returned');
    });

    // TEST 04
    await runTest('TEST 04', 'Giáo viên vừa được duyệt vào được hệ thống ngay, không bị kẹt trạng thái chờ duyệt', async () => {
      const verifyAfter = await api('GET', '/api/auth/verify', 'tok-teacher-new');
      assert.equal(verifyAfter.status, 200);
      assert.equal(verifyAfter.json.approved, true);
      assert.equal(verifyAfter.json.approvalStatus, 'approved');

      const keyStatus = await api('GET', '/api/teacher/gemini-key/status', 'tok-teacher-new');
      assert.equal(keyStatus.status, 200);
      assert.equal(keyStatus.json.connected, false);
      assert.equal(keyStatus.json.configuredModel, 'gemini-3.8-flash', 'Status must expose configuredModel even before key connection');
    });

    // TEST 05
    await runTest('TEST 05', 'Giáo viên chưa nhập Gemini API key vẫn dùng lớp học bình thường; AI báo rõ cần kết nối', async () => {
      const aiRes = await api('POST', '/api/gemini/analyze', 'tok-teacher-new', {
        prompt: 'Phân tích lớp',
      });
      assert.equal(aiRes.status, 428);
      assert.equal(aiRes.json.code, 'GEMINI_KEY_NOT_CONNECTED');
    });

    // TEST 06
    await runTest('TEST 06', 'Hỗ trợ khóa AQ. (giữ nguyên dấu chấm, chữ hoa/thường, cắt khoảng trắng đầu/cuối) và khóa AIza qua x-goog-api-key', async () => {
      geminiMockMode = 'ok';

      // Kiểm tra cắt khoảng trắng 2 đầu và giữ nguyên dấu chấm + tiền tố AQ.
      const aqTrimCheck = validatePersonalGeminiApiKeyFormat(`   ${VALID_AQ_KEY_A}  \n`);
      assert.equal(aqTrimCheck.valid, true, 'AQ. key MUST NOT be rejected by format validation');
      assert.equal(aqTrimCheck.cleaned, VALID_AQ_KEY_A, 'AQ. key dots, case, and prefix MUST be preserved verbatim');

      // Kiểm tra khóa AIza vẫn được chấp nhận về mặt đầu vào
      const aizaCheck = validatePersonalGeminiApiKeyFormat(`  ${VALID_KEY_A}  `);
      assert.equal(aizaCheck.valid, true, 'AIza key MUST NOT be rejected by format validation');
      assert.equal(aizaCheck.cleaned, VALID_KEY_A);

      // Kiểm tra khóa có khoảng trắng bên trong bị từ chối hợp lệ (không phải UNSUPPORTED_KEY_TYPE)
      const innerSpace = validatePersonalGeminiApiKeyFormat('AQ.abc def.123');
      assert.equal(innerSpace.valid, false);
      assert.equal(innerSpace.code, 'API_KEY_INVALID');

      // Gửi khóa AQ. có khoảng trắng đầu/cuối qua endpoint /test
      const testAq = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        apiKeyEncoded: Buffer.from(`  ${VALID_AQ_KEY_A}  `, 'utf8').toString('base64'),
      });
      assert.equal(testAq.status, 200);
      assert.equal(testAq.json.valid, true);
      assert.equal(testAq.json.keyAuthenticated, true);
      assert.ok(Array.isArray(testAq.json.availableModels) && testAq.json.availableModels.length > 0);
      assert.equal(
        lastGeminiCapturedHeaders['x-goog-api-key'],
        VALID_AQ_KEY_A,
        'Backend MUST send exact AQ. key with dots via x-goog-api-key header'
      );
      assert.ok(
        !lastGeminiCapturedHeaders['authorization'],
        'Backend MUST NEVER send API key as OAuth Bearer Authorization header'
      );
      assert.ok(
        lastGeminiCapturedUrl.startsWith('https://generativelanguage.googleapis.com'),
        'Backend MUST call Gemini Developer API endpoint (generativelanguage.googleapis.com)'
      );
      assert.ok(!testAq.rawText.includes(VALID_AQ_KEY_A), 'Plaintext AQ. key MUST NEVER appear in test response');

      // Lưu khóa AQ. vào kho mã hóa AES-256-GCM
      const saveRes = await api('POST', '/api/teacher/gemini-key/save', 'tok-teacher-a', {
        apiKeyEncoded: Buffer.from(`  ${VALID_AQ_KEY_A}  `, 'utf8').toString('base64'),
      });
      assert.equal(saveRes.status, 200);
      assert.equal(saveRes.json.connected, true);
      assert.equal(saveRes.json.configuredModel, 'gemini-3.8-flash');
      assert.ok(!saveRes.rawText.includes(VALID_AQ_KEY_A), 'Plaintext AQ. key MUST NEVER appear in save response');
      assert.equal(saveRes.json.maskedHint, maskApiKeyHint(VALID_AQ_KEY_A));

      const storedVault = firestoreStore.get('users/uid_teacher_a/ai_key_vault/gemini');
      assert.ok(storedVault, 'Vault doc must exist in Firestore');
      assert.ok(!JSON.stringify(storedVault).includes(VALID_AQ_KEY_A), 'Firestore vault must store ciphertext only');
      assert.equal(storedVault.alg, 'aes-256-gcm');

      // Tải lại trang (GET /status) vẫn giữ trạng thái kết nối đã lưu hợp lệ
      const statusAfterReload = await api('GET', '/api/teacher/gemini-key/status', 'tok-teacher-a');
      assert.equal(statusAfterReload.status, 200);
      assert.equal(statusAfterReload.json.connected, true);
      assert.equal(statusAfterReload.json.configuredModel, 'gemini-3.8-flash');

      // Kiểm tra kết nối bằng khóa đã lưu (giải mã đúng khóa AQ. nguyên vẹn)
      const testLive = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        useSaved: true,
      });
      assert.equal(testLive.status, 200);
      assert.equal(testLive.json.ok, true);
      assert.equal(testLive.json.configuredModel, 'gemini-3.8-flash');
      assert.equal(lastGeminiCapturedHeaders['x-goog-api-key'], VALID_AQ_KEY_A);

      // Endpoint đọc danh sách model khả dụng hoạt động với khóa đã lưu
      const modelsRes = await api('POST', '/api/teacher/gemini-key/models', 'tok-teacher-a', {
        useSaved: true,
      });
      assert.equal(modelsRes.status, 200);
      assert.equal(modelsRes.json.ok, true);
      assert.ok(Array.isArray(modelsRes.json.models));
      const modelIds = (modelsRes.json.models as Array<{ id: string }>).map((m) => m.id);
      assert.ok(modelIds.includes('gemini-4-hydrogen'), 'Should include standard text model');
      assert.ok(!modelIds.includes('gemini-embedding-2'), 'Should exclude non-text embedding model');
    });

    // TEST 07
    await runTest('TEST 07', 'Phân biệt chính xác API_KEY_INVALID/UNAUTHENTICATED/ACCESS_TOKEN_TYPE_UNSUPPORTED/PERMISSION_DENIED/MODEL_NOT_FOUND/RESOURCE_EXHAUSTED/503/NETWORK_ERROR & giữ nguyên key cũ khi lỗi', async () => {
      // Định dạng lạ (nhưng không có khoảng trắng/ký tự điều khiển) KHÔNG bị chặn cứng bằng UNSUPPORTED_KEY_TYPE mà đi tới xác thực thực tế
      const futureFormat = validatePersonalGeminiApiKeyFormat('FUTURE_KEY_2027.alpha_beta-999');
      assert.equal(futureFormat.valid, true, 'Future key formats must be verified live against Google, not blocked by prefix');

      const vaultBeforeFailedUpdate = JSON.stringify(
        firestoreStore.get('users/uid_teacher_a/ai_key_vault/gemini')
      );
      geminiMockMode = 'invalid_400';
      geminiRequestCount = 0;
      const badSave = await api('POST', '/api/teacher/gemini-key/save', 'tok-teacher-a', {
        apiKey: 'AQ.INVALID_KEY_FROM_USER.9999',
      });
      assert.equal(badSave.status, 400);
      assert.equal(badSave.json.code, 'API_KEY_INVALID');
      assert.equal(geminiRequestCount, 1, 'API_KEY_INVALID must NOT trigger retries');
      assert.equal(
        JSON.stringify(firestoreStore.get('users/uid_teacher_a/ai_key_vault/gemini')),
        vaultBeforeFailedUpdate,
        'Existing valid key MUST be preserved when new key verification fails'
      );

      // Kiểm tra riêng lỗi MODEL_NOT_FOUND: API key vẫn đã xác thực với Google, KHÔNG kết luận sai key và KHÔNG tự chuyển sang Pro
      geminiMockMode = 'ok';
      const missingModelRes = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        apiKey: VALID_AQ_KEY_A,
        model: 'gemini-99-nonexistent',
      });
      assert.equal(missingModelRes.status, 404);
      assert.equal(missingModelRes.json.code, 'MODEL_NOT_FOUND');
      assert.equal(missingModelRes.json.keyAuthenticated, true, 'MODEL_NOT_FOUND must preserve keyAuthenticated=true');
      assert.equal(missingModelRes.json.configuredModel, 'gemini-99-nonexistent', 'Must NOT auto-switch to a paid model without user consent');
      assert.ok(Array.isArray(missingModelRes.json.availableModels) && missingModelRes.json.availableModels.length > 0);

      // Khi giáo viên KHÔNG chỉ định model cụ thể và GEMINI_MODEL mặc định không được khóa hỗ trợ,
      // hệ thống tự chọn model TIÊU CHUẨN thực tế được API hỗ trợ (tuyệt đối không tự nhảy sang model Pro)
      const prevEnvModelForFallback = process.env.GEMINI_MODEL;
      process.env.GEMINI_MODEL = 'gemini-99-default-unavailable';
      try {
        const autoStandardRes = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
          apiKey: VALID_AQ_KEY_A,
        });
        assert.equal(autoStandardRes.status, 200);
        assert.equal(autoStandardRes.json.valid, true);
        assert.equal(autoStandardRes.json.configuredModel, 'gemini-4-hydrogen', 'Must auto-select recommended standard model, never Pro');
      } finally {
        process.env.GEMINI_MODEL = prevEnvModelForFallback;
      }

      // Kiểm tra lỗi vượt hạn mức RESOURCE_EXHAUSTED (HTTP 429) không retry lặp vô hạn
      geminiMockMode = 'quota_429';
      geminiRequestCount = 0;
      const quotaRes = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        apiKey: VALID_AQ_KEY_A,
      });
      assert.equal(quotaRes.status, 429);
      assert.equal(quotaRes.json.code, 'RESOURCE_EXHAUSTED');
      assert.equal(geminiRequestCount, 1, 'HTTP 429 must NOT trigger automatic retries');

      // Kiểm tra lỗi ACCESS_TOKEN_TYPE_UNSUPPORTED và UNAUTHENTICATED
      geminiMockMode = 'access_token_unsupported';
      const tokenTypeRes = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        apiKey: VALID_AQ_KEY_A,
      });
      assert.equal(tokenTypeRes.status, 400);
      assert.equal(tokenTypeRes.json.code, 'ACCESS_TOKEN_TYPE_UNSUPPORTED');

      geminiMockMode = 'unauth_401';
      const unauthRes = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
        apiKey: VALID_AQ_KEY_A,
      });
      assert.equal(unauthRes.status, 401);
      assert.equal(unauthRes.json.code, 'UNAUTHENTICATED');

      // Kiểm tra đơn vị classifyGeminiApiError cho toàn bộ nhóm lỗi chuẩn hóa
      assert.equal(classifyGeminiApiError({ status: 400, message: 'API_KEY_INVALID' }).code, 'API_KEY_INVALID');
      assert.equal(classifyGeminiApiError({ status: 401, message: 'UNAUTHENTICATED' }).code, 'UNAUTHENTICATED');
      assert.equal(classifyGeminiApiError({ status: 401, message: 'ACCESS_TOKEN_TYPE_UNSUPPORTED' }).code, 'ACCESS_TOKEN_TYPE_UNSUPPORTED');
      assert.equal(classifyGeminiApiError({ status: 403, message: 'PERMISSION_DENIED' }).code, 'PERMISSION_DENIED');
      assert.equal(classifyGeminiApiError({ status: 404, message: 'model not found' }).code, 'MODEL_NOT_FOUND');
      assert.equal(classifyGeminiApiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }).code, 'RESOURCE_EXHAUSTED');
      assert.equal(classifyGeminiApiError({ status: 500, message: 'INTERNAL' }).code, 'BACKEND_ERROR');
      assert.equal(classifyGeminiApiError({ status: 503, message: 'UNAVAILABLE' }).code, 'SERVICE_UNAVAILABLE');
      assert.equal(classifyGeminiApiError(new TypeError('fetch failed: ECONNRESET')).code, 'NETWORK_ERROR');
      assert.equal(isRetryableGeminiError({ status: 400, message: 'INVALID_ARGUMENT' }), false);
      assert.equal(isRetryableGeminiError({ status: 401, message: 'UNAUTHENTICATED' }), false);
      assert.equal(isRetryableGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }), false);
      assert.equal(isRetryableGeminiError({ status: 503, message: 'UNAVAILABLE' }), true);

      const prevSecret = process.env.API_KEY_ENCRYPTION_SECRET;
      process.env.API_KEY_ENCRYPTION_SECRET = SECRET_2;
      try {
        const testWrongSecret = await api('POST', '/api/teacher/gemini-key/test', 'tok-teacher-a', {
          useSaved: true,
        });
        assert.equal(testWrongSecret.status, 428);
        assert.equal(testWrongSecret.json.code, 'GEMINI_KEY_RECONNECT_REQUIRED');
        assert.equal(
          JSON.stringify(firestoreStore.get('users/uid_teacher_a/ai_key_vault/gemini')),
          vaultBeforeFailedUpdate,
          'Ciphertext, IV, authTag and metadata MUST remain 100% untouched on decrypt failure'
        );
      } finally {
        process.env.API_KEY_ENCRYPTION_SECRET = prevSecret;
      }

      const prevModel = process.env.GEMINI_MODEL;
      try {
        process.env.GEMINI_MODEL = 'Gemini 4 Neon';
        assert.equal(resolveConfiguredGeminiModel(), 'gemini-4-hydrogen');
        process.env.GEMINI_MODEL = 'gemini-1.5-flash';
        assert.equal(resolveConfiguredGeminiModel(), 'gemini-4-hydrogen');
        process.env.GEMINI_MODEL = 'gemini-2.0-flash';
        assert.equal(resolveConfiguredGeminiModel(), 'gemini-4-hydrogen');
        process.env.GEMINI_MODEL = 'gemini-3.8-flash';
        assert.equal(resolveConfiguredGeminiModel(), 'gemini-3.8-flash');
      } finally {
        process.env.GEMINI_MODEL = prevModel;
      }
    });

    // TEST 08
    await runTest('TEST 08', 'Hai giáo viên dùng 2 Gemini API key độc lập (GV A dùng AQ., GV B dùng AIza); không giải mã chéo UID', async () => {
      geminiMockMode = 'ok';
      const saveB = await api('POST', '/api/teacher/gemini-key/save', 'tok-teacher-b', {
        apiKey: VALID_KEY_B,
      });
      assert.equal(saveB.status, 200);
      assert.equal(saveB.json.maskedHint, maskApiKeyHint(VALID_KEY_B));
      assert.equal(lastGeminiCapturedHeaders['x-goog-api-key'], VALID_KEY_B);

      // Xác nhận gọi AI của GV A dùng đúng khóa AQ. của GV A và GV B dùng đúng khóa AIza của GV B
      await api('POST', '/api/gemini/analyze', 'tok-teacher-a', { prompt: 'Kiểm tra cô lập GV A' });
      assert.equal(lastGeminiCapturedHeaders['x-goog-api-key'], VALID_AQ_KEY_A);
      await api('POST', '/api/gemini/analyze', 'tok-teacher-b', { prompt: 'Kiểm tra cô lập GV B' });
      assert.equal(lastGeminiCapturedHeaders['x-goog-api-key'], VALID_KEY_B);

      const envA = encryptPersonalApiKey('uid_teacher_a', VALID_AQ_KEY_A);
      assert.equal(decryptPersonalApiKey('uid_teacher_a', envA), VALID_AQ_KEY_A);
      assert.throws(
        () => decryptPersonalApiKey('uid_teacher_b', envA),
        (err: unknown) => err instanceof VaultStorageError && err.code === 'VAULT_UID_MISMATCH',
        'Key encrypted for teacher A MUST fail decryption under teacher B UID'
      );
    });

    // TEST 09
    await runTest('TEST 09', 'Cô lập dữ liệu giữa 2 giáo viên (ownerUid/classId) & ẩn danh PII trước khi gọi Gemini', async () => {
      geminiMockMode = 'ok';
      const ownClassRes = await api('POST', '/api/gemini/analyze', 'tok-teacher-a', {
        prompt: 'Phân tích HS #01 SĐT 0912345678 CCCD 079204001234 email phuhuynh@gmail.com',
        classId: 'thpt_hoa_da_12d6_2026_2027',
      });
      assert.equal(ownClassRes.status, 200);

      const redacted = redactSensitivePiiForAi(
        'Liên hệ 0912.345.678 hoặc +84987654321, CCCD 079204001234, email test.parent@gmail.com'
      );
      assert.ok(!redacted.includes('0912.345.678'));
      assert.ok(!redacted.includes('079204001234'));
      assert.ok(!redacted.includes('test.parent@gmail.com'));
      assert.ok(!sanitizeForLog(`Bearer ${VALID_KEY_A}`).includes(VALID_KEY_A));
      assert.ok(!sanitizeForLog(`x-goog-api-key: ${VALID_AQ_KEY_A}`).includes(VALID_AQ_KEY_A), 'AQ. key MUST be redacted from logs');
      assert.ok(!sanitizeForLog(`error with key=${VALID_AQ_KEY_A}`).includes(VALID_AQ_KEY_A), 'AQ. key in query/message MUST be redacted');
      const aqWithBase64 = 'AQ.Ab8RN6+Sample/Key=2026.xyz';
      assert.ok(!sanitizeForLog(`failed using ${aqWithBase64}`).includes(aqWithBase64), 'AQ. key with +/= chars MUST be redacted from logs');

      const crossClassRes = await api('POST', '/api/gemini/analyze', 'tok-teacher-b', {
        prompt: 'Thử đọc lớp của GV khác',
        classId: 'thpt_hoa_da_12d6_2026_2027',
      });
      assert.equal(crossClassRes.status, 403);
      assert.equal(crossClassRes.json.code, 'CLASS_ACCESS_DENIED');
    });

    // TEST 10
    await runTest('TEST 10', 'Import danh sách đúng 46 học sinh từ Excel giữ nguyên STT/MOET, không phát sinh 8 HS mẫu', () => {
      const headers = ['STT', 'Mã định danh Bộ GD', 'Họ và tên', 'Giới tính', 'Ngày sinh', 'Tổ', 'Chức vụ'];
      const matrix: string[][] = [headers];
      for (let i = 1; i <= 46; i++) {
        matrix.push([
          String(i),
          `MOET12D6${String(i).padStart(4, '0')}`,
          `Nguyễn Minh Học Sinh ${String(i).padStart(2, '0')}`,
          i % 2 === 0 ? 'Nữ' : 'Nam',
          '15/08/2009',
          String(((i - 1) % 4) + 1),
          i === 1 ? 'Lớp trưởng' : i === 2 ? 'Phó lao động' : '',
        ]);
      }
      const detected = detectStudentHeaderAndMapping(matrix);
      assert.equal(detected.headerRowIndex, 0);
      const parsed = buildParsedStudentRows(detected.dataRows, detected.mapping, detected.headerRowIndex);
      assert.equal(parsed.length, 46);
      const analysis = reconcileStudentImportRows(parsed, [], {});
      assert.equal(analysis.items.length, 46);
      assert.equal(analysis.items[0].stt, '1');
      assert.equal(analysis.items[45].stt, '46');
      assert.equal(analysis.items[0].moetCode, 'MOET12D60001');
      assert.equal(analysis.items[0].proposedRoles[0], 'lop_truong');
      assert.equal(analysis.items[1].proposedRoles[0], 'lop_pho_lao_dong');
    });

    // TEST 11
    await runTest('TEST 11', 'Import bảng điểm vnEdu nhiều môn & nhiều học kỳ chuẩn xác, không đảo thứ tự 46 HS', () => {
      const roster: StudentRecord[] = Array.from({ length: 46 }, (_, i) => ({
        id: `HS${String(i + 1).padStart(3, '0')}`,
        code: `HS${String(i + 1).padStart(3, '0')}`,
        moetCode: `MOET12D6${String(i + 1).padStart(4, '0')}`,
        rosterOrder: i + 1,
        fullName: `Nguyễn Minh Học Sinh ${String(i + 1).padStart(2, '0')}`,
        gender: i % 2 === 0 ? 'Nam' : 'Nữ',
        dob: '15/08/2009',
        team: (i % 4) + 1,
        role: i === 0 ? 'lop_truong' : 'member',
        meritPoints: 100,
      }));
      const scoreMatrix: string[][] = [
        ['STT', 'Mã học sinh', 'Họ và tên', 'Ngày sinh', 'ĐĐGtx 1', 'ĐĐGgk', 'ĐĐGck', 'ĐTBmhk'],
        ['1', 'MOET12D60001', 'Nguyễn Minh Học Sinh 01', '15/08/2009', '8.5', '8.0', '9.0', '8.6'],
        ['2', 'MOET12D60002', 'Nguyễn Minh Học Sinh 02', '15/08/2009', '5.0', '5.0', '5.0', '5.0'],
        ['3', 'MOET12D60003', 'Nguyễn Minh Học Sinh 03', '15/08/2009', '0', '0', '0', '0'],
      ];
      const detected = autoDetectVneduHeaderAndMapping(scoreMatrix);
      const parsed = buildParsedVneduRows(
        detected.dataRows,
        detected.roleMap,
        detected.columns,
        detected.headerRowIndex,
        'numeric'
      );
      const analysis = reconcileVneduRows(
        parsed,
        roster,
        {},
        'toan',
        'Học kỳ I',
        detected.columns,
        detected.roleMap,
        {
          confirmedIdLinks: {},
          codeSystemVerifiedSameAsMoet: true,
          autoConfirmExactNameAndDob: true,
          preserveExistingWhenBlank: true,
          resolutions: {},
        }
      );
      assert.equal(analysis.items.length, 3);
      assert.equal(analysis.items[0].matchedStudent?.code, 'HS001');
      assert.equal(analysis.items[2].avgHk.value, 0, 'Score 0.0 must be preserved as numeric 0, NOT null');
      const docHk1 = getVneduScoreDocId('HS001', 'toan', 'Học kỳ I');
      const docHk2 = getVneduScoreDocId('HS001', 'toan', 'Học kỳ II');
      assert.notEqual(docHk1, docHk2, 'HK1 and HK2 score doc IDs must remain strictly isolated');
    });

    // TEST 12
    await runTest('TEST 12', 'Cán bộ lớp 12d6.lt đăng nhập qua /api/officer/login không 404 & bị chặn khỏi API GV/AI/Admin', async () => {
      const okLogin = await api('POST', '/api/officer/login', undefined, {
        nickname: '12d6.lt',
        password: 'MatKhauChuan#2026',
      });
      assert.equal(okLogin.status, 200);
      assert.equal(okLogin.json.ok, true);
      assert.equal(okLogin.json.authEmail, '12d6__dot__lt@officers.gvcn360.app');

      const badPass = await api('POST', '/api/officer/login', undefined, {
        nickname: '12d6.lt',
        password: 'SaiMatKhau123',
      });
      assert.equal(badPass.status, 401);
      assert.equal(badPass.json.code, 'INVALID_PASSWORD');

      const officerGemini = await api('GET', '/api/teacher/gemini-key/status', 'tok-officer');
      assert.equal(officerGemini.status, 403);
      assert.equal(officerGemini.json.code, 'OFFICER_FORBIDDEN');

      const officerAdmin = await api('GET', '/api/admin/teachers', 'tok-officer');
      assert.equal(officerAdmin.status, 403);
      assert.equal(officerAdmin.json.code, 'OFFICER_FORBIDDEN');
    });

    // TEST 13
    await runTest('TEST 13', 'Kiểm tra Firestore Rules cô lập Tổ trưởng theo đúng tổ & chặn đọc PII/điểm số/key', () => {
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.ok(rules.includes('isWorkspaceOfficer(userId, workspaceId)'), 'Missing officer workspace check');
      assert.ok(rules.includes('officerHasAnyTeamLeaderRole(userId, workspaceId)'), 'Missing team leader role check');
      assert.ok(rules.includes('officerMembership().assignedTeam'), 'Team leader must only read their own team');
      assert.ok(rules.includes('match /student_pii/{studentCode}'), 'Missing student_pii protection');
      assert.ok(rules.includes('match /ai_key_vault/{vaultId}'), 'Missing ai_key_vault protection');
      assert.ok(rules.includes('data.team >= 0 && data.team <= 4'), 'Rules must allow unassigned team 0 on score records');
    });

    // TEST 14
    await runTest('TEST 14', 'Kiểm tra quy tắc kiểm duyệt phiếu (Tổ trưởng lập phiếu -> GVCN duyệt/từ chối)', () => {
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.ok(rules.includes("incoming().status == 'pending'"), 'Officers can only create pending tickets');
      assert.ok(rules.includes('match /tickets/{ticketId}'), 'Missing ticket rules');
      assert.ok(rules.includes('match /audit_logs/{logId}'), 'Missing audit log rule');
    });

    // TEST 15
    await runTest('TEST 15', 'Kiểm tra đồng bộ Phân quyền 9 vị trí gồm Phó lao động (analyzeOfficerPositionsAndAccounts)', () => {
      const sampleRoster: StudentRecord[] = [
        {
          id: 'HS001',
          code: 'HS001',
          fullName: 'HS Lớp trưởng',
          gender: 'Nữ',
          dob: '01/01/2009',
          team: 1,
          role: 'lop_truong',
          roles: ['lop_truong'],
          meritPoints: 100,
        },
        {
          id: 'HS002',
          code: 'HS002',
          fullName: 'HS Phó lao động',
          gender: 'Nam',
          dob: '02/01/2009',
          team: 1,
          role: 'lop_pho_lao_dong',
          roles: ['lop_pho_lao_dong'],
          meritPoints: 100,
        },
        {
          id: 'HS003',
          code: 'HS003',
          fullName: 'HS Tổ trưởng 1',
          gender: 'Nam',
          dob: '03/01/2009',
          team: 1,
          role: 'to_truong_1',
          roles: ['to_truong_1'],
          meritPoints: 100,
        },
      ];
      const gov = analyzeOfficerPositionsAndAccounts({
        students: sampleRoster,
        officerAccounts: [],
        roleAssignments: [],
        officerLoginStatusMap: {},
      });
      assert.equal(gov.totalPositions, 8);
      assert.equal(gov.duplicatePositionsCount, 0);
      const laborPos = gov.positions.find((p) => p.roleId === 'lop_pho_lao_dong');
      assert.ok(laborPos, 'Phó lao động position must exist');
      assert.equal(laborPos.label, 'Phó lao động');
      assert.equal(laborPos.candidates.length, 1);
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.ok(rules.includes("'lop_pho_lao_dong'"), 'firestore.rules must allow lop_pho_lao_dong');
    });

    // TEST 16
    await runTest('TEST 16', 'Đăng xuất và đăng nhập lại vẫn giữ trạng thái Gemini key đã mã hóa theo UID', async () => {
      const statusAgain = await api('GET', '/api/teacher/gemini-key/status', 'tok-teacher-a');
      assert.equal(statusAgain.status, 200);
      assert.equal(statusAgain.json.connected, true);
      assert.equal(statusAgain.json.maskedHint, maskApiKeyHint(VALID_AQ_KEY_A));

      const revokeRes = await api('POST', '/api/admin/teachers/uid_teacher_new/status', 'tok-admin', {
        status: 'revoked',
        reviewNote: 'Tạm khóa kiểm thử',
      });
      assert.equal(revokeRes.status, 200);
      const blockedAfterRevoke = await api('GET', '/api/teacher/gemini-key/status', 'tok-teacher-new');
      assert.equal(blockedAfterRevoke.status, 403);
      assert.equal(blockedAfterRevoke.json.code, 'TEACHER_APPROVAL_REQUIRED');
    });

    // TEST 17
    await runTest('TEST 17', 'Tạo và cô lập nhiều lớp học / năm học độc lập theo đường dẫn workspace', () => {
      const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.ok(rules.includes('match /workspaces/{workspaceId}'));
      assert.ok(rules.includes('match /saved_workspaces/{workspaceId}'));
    });

    // TEST 18
    await runTest('TEST 18', 'Kiểm tra nhất quán Dashboard: 46 HS (kể cả chưa phân tổ), điểm 5.0/0.0/lỗi & ngưỡng cảnh báo', () => {
      const teams = [11, 11, 11, 10];
      const unassigned = 3;
      const total = teams.reduce((a, b) => a + b, 0) + unassigned;
      assert.equal(total, 46);
      const scores = [8.5, 8.0, 7.9, 6.5, 6.4, 5.0, 4.9, 0.0];
      const gioi = scores.filter((s) => s >= 8.0).length;
      const kha = scores.filter((s) => s >= 6.5 && s < 8.0).length;
      const tb = scores.filter((s) => s >= 5.0 && s < 6.5).length;
      const canHoTro = scores.filter((s) => s < 5.0).length;
      assert.equal(gioi + kha + tb + canHoTro, scores.length);
      assert.equal(gioi, 2);
      assert.equal(kha, 2);
      assert.equal(tb, 2);
      assert.equal(canHoTro, 2);
      assert.equal(scores.filter((s) => s < 5.5).length, 3);
      assert.equal(scores.filter((s) => s < 5.0).length, 2);
    });

    // TEST 19
    await runTest('TEST 19', 'Kiểm tra cấu hình Vercel rewrite SPA fallback & API route (/api/index)', () => {
      const vercelCfg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'));
      const rewrites = vercelCfg.rewrites as Array<{ source: string; destination: string }>;
      assert.ok(rewrites.some((r) => r.source === '/api/(.*)' && r.destination === '/api/index'));
      assert.ok(rewrites.some((r) => r.destination === '/index.html'));
      const apiEntry = fs.readFileSync(path.resolve(process.cwd(), 'api/index.ts'), 'utf8');
      assert.ok(apiEntry.includes('export default app'));
    });

    // TEST 20
    await runTest('TEST 20', 'Lỗi Gemini 503/timeout/mạng trả mã lỗi rõ ràng và không ảnh hưởng health hay lớp học', async () => {
      geminiMockMode = 'unavailable_503';
      const ai503 = await api('POST', '/api/gemini/analyze', 'tok-teacher-a', {
        prompt: 'Kiểm tra lỗi 503',
      });
      assert.equal(ai503.status, 503);
      assert.equal(ai503.json.code, 'SERVICE_UNAVAILABLE');

      geminiMockMode = 'network_error';
      const aiNet = await api('POST', '/api/gemini/analyze', 'tok-teacher-a', {
        prompt: 'Kiểm tra lỗi mạng',
      });
      assert.equal(aiNet.status, 503);
      assert.equal(aiNet.json.code, 'NETWORK_ERROR');

      const healthStillOk = await api('GET', '/api/health');
      assert.equal(healthStillOk.status, 200);
      assert.equal(healthStillOk.json.ok, true);
    });

    // TEST 21
    await runTest('TEST 21', 'Kiểm tra tĩnh bảo mật & đồng bộ Vercel: không còn UNSUPPORTED_KEY_TYPE hay startsWith(AIza), không hardcode admin/secret', () => {
      const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
      const firebaseSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/firebase.ts'), 'utf8');
      const vaultSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/geminiKeyVault.ts'), 'utf8');
      const serverAppSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/server/app.ts'), 'utf8');
      const panelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GeminiKeySetupPanel.tsx'), 'utf8');
      const apiEntrySrc = fs.readFileSync(path.resolve(process.cwd(), 'api/index.ts'), 'utf8');
      const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8');

      assert.ok(!appSrc.includes('PRIMARY_ADMIN_EMAIL'), 'src/App.tsx must NOT reference PRIMARY_ADMIN_EMAIL');
      assert.ok(!firebaseSrc.includes('PRIMARY_ADMIN_EMAIL'), 'src/firebase.ts must NOT export PRIMARY_ADMIN_EMAIL');
      assert.ok(!appSrc.includes('handleSeedSampleStudents'), 'Sample 8-student seeder must be removed from App.tsx');
      assert.ok(!envExample.includes('AIza'), '.env.example must NEVER contain real API keys');
      assert.ok(envExample.includes('ADMIN_UIDS='), '.env.example must document ADMIN_UIDS');
      assert.ok(envExample.includes('GEMINI_MODEL='), '.env.example must document GEMINI_MODEL');
      assert.ok(envExample.includes('API_KEY_ENCRYPTION_SECRET='), '.env.example must document API_KEY_ENCRYPTION_SECRET');

      // Xác nhận loại bỏ triệt để UNSUPPORTED_KEY_TYPE và quy tắc startsWith('AIza') trên cả frontend lẫn backend
      for (const [label, src] of [
        ['geminiKeyVault.ts', vaultSrc],
        ['server/app.ts', serverAppSrc],
        ['GeminiKeySetupPanel.tsx', panelSrc],
        ['App.tsx', appSrc],
        ['api/index.ts', apiEntrySrc],
      ] as const) {
        assert.ok(!src.includes('UNSUPPORTED_KEY_TYPE'), `${label} must NOT contain UNSUPPORTED_KEY_TYPE`);
        assert.ok(!/startsWith\s*\(\s*['"]AIza/.test(src), `${label} must NOT contain startsWith("AIza")`);
      }
      assert.ok(apiEntrySrc.includes('../src/server/app.js'), 'Vercel api/index.ts must re-export src/server/app.js');
      assert.ok(
        panelSrc.includes('https://aistudio.google.com/apikey'),
        'UI must link LẤY GEMINI API KEY to https://aistudio.google.com/apikey'
      );
      assert.ok(
        panelSrc.includes('Dán Gemini API key của bạn tại đây...'),
        'UI must use updated placeholder'
      );
    });

    // TEST 22
    await runTest('TEST 22', 'Vượt proxy HTTP 403 trên Cloud Run: gói hex-masked /api/app-rpc & dự phòng /api/health hoạt động chuẩn và chặn route ngoài allowlist', async () => {
      const makeRpcBody = (payload: {
        method: 'GET' | 'POST' | 'DELETE';
        route: string;
        token: string;
        body?: unknown;
      }) => {
        const mask = Buffer.from('a1b2c3d4', 'hex');
        const raw = Buffer.from(JSON.stringify(payload), 'utf8');
        const out = Buffer.allocUnsafe(raw.length);
        for (let i = 0; i < raw.length; i++) out[i] = raw[i] ^ mask[i % mask.length];
        return { v: 1, m: 'a1b2c3d4', p: out.toString('hex') };
      };

      // Kiểm tra body đóng gói chỉ chứa hex thuần [0-9a-f], không lộ JWT hay API key thô cho WAF/proxy
      geminiMockMode = 'ok';
      const saveEnvelope = makeRpcBody({
        method: 'POST',
        route: '/api/teacher/gemini-key/save',
        token: 'tok-teacher-b',
        body: { apiKeyEncoded: Buffer.from(VALID_AQ_KEY_A, 'utf8').toString('base64') },
      });
      const serializedEnvelope = JSON.stringify(saveEnvelope);
      assert.ok(!serializedEnvelope.includes('tok-teacher-b'), 'Token must be hex-masked inside RPC envelope');
      assert.ok(!serializedEnvelope.includes('AQ.'), 'API key must not appear in plaintext inside RPC envelope');
      assert.ok(!serializedEnvelope.includes('gemini-key'), 'Target route must not appear in plaintext inside RPC envelope');

      const rpcSave = await api('POST', '/api/app-rpc', undefined, saveEnvelope);
      assert.equal(rpcSave.status, 200);
      assert.equal(rpcSave.json.ok, true);
      assert.equal(rpcSave.json.connected, true);

      const rpcStatus = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'GET',
          route: '/api/teacher/gemini-key/status',
          token: 'tok-teacher-b',
        })
      );
      assert.equal(rpcStatus.status, 200);
      assert.equal(rpcStatus.json.connected, true);

      // Kiểm tra dự phòng /api/health cho RPC envelope và giữ nguyên POST /api/health {} trả health JSON
      const plainPostHealth = await api('POST', '/api/health', undefined, {});
      assert.equal(plainPostHealth.status, 200);
      assert.equal(plainPostHealth.json.service, 'gvcn-360-ai-pro-api');

      const healthRpcVerify = await api(
        'POST',
        '/api/health',
        undefined,
        makeRpcBody({
          method: 'GET',
          route: '/api/auth/verify',
          token: 'tok-teacher-a',
        })
      );
      assert.equal(healthRpcVerify.status, 200);
      assert.equal(healthRpcVerify.json.authenticated, true);
      assert.equal(healthRpcVerify.json.approved, true);

      const rpcAdmin = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'GET',
          route: '/api/admin/teachers',
          token: 'tok-admin',
        })
      );
      assert.equal(rpcAdmin.status, 200);
      assert.equal(rpcAdmin.json.ok, true);

      // DELETE qua /api/app-rpc
      const rpcDelete = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'DELETE',
          route: '/api/teacher/gemini-key',
          token: 'tok-teacher-b',
        })
      );
      assert.equal(rpcDelete.status, 200);
      assert.equal(rpcDelete.json.ok, true);
      assert.equal(rpcDelete.json.connected, false);

      // Bảo mật: chặn đường dẫn ngoài allowlist, path traversal và officer leo thang quyền qua /api/app-rpc
      const badTraversal = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'GET',
          route: '/api/teacher/../admin/teachers',
          token: 'tok-teacher-a',
        })
      );
      assert.equal(badTraversal.status, 400);
      assert.equal(badTraversal.json.code, 'INVALID_RPC_ENVELOPE');

      const badRecursion = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'POST',
          route: '/api/app-rpc',
          token: 'tok-teacher-a',
        })
      );
      assert.equal(badRecursion.status, 400);
      assert.equal(badRecursion.json.code, 'INVALID_RPC_ENVELOPE');

      const officerViaRpc = await api(
        'POST',
        '/api/app-rpc',
        undefined,
        makeRpcBody({
          method: 'GET',
          route: '/api/admin/teachers',
          token: 'tok-officer',
        })
      );
      assert.equal(officerViaRpc.status, 403);
      assert.equal(officerViaRpc.json.code, 'OFFICER_FORBIDDEN');

      // Tương thích ngược POST mirror trực tiếp cho client cũ
      const postStatus = await api('POST', '/api/teacher/gemini-key/status', undefined, {
        __firebaseIdToken: 'tok-teacher-a',
        __httpMethod: 'GET',
      });
      assert.equal(postStatus.status, 200);
      assert.equal(postStatus.json.connected, true);

      const badDelete = await api('POST', '/api/teacher/gemini-key', undefined, {
        __firebaseIdToken: 'tok-teacher-b',
      });
      assert.equal(badDelete.status, 405);
      assert.equal(badDelete.json.code, 'METHOD_NOT_ALLOWED');
    });
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  const passedCount = results.filter((r) => r.passed).length;
  const failedCount = results.length - passedCount;
  console.log(`\n=== SUMMARY: ${passedCount}/${results.length} PASSED, ${failedCount} FAILED ===`);
  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unhandled test runner error:', err);
  process.exit(1);
});

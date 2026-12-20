import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApiApp } from '../src/server/app';
import {
  buildFlexibleSubmissionFingerprint,
  buildWeekId,
  buildWeekLabel,
  calculateFlexibleWeekStandings,
  createDefaultFlexibleEmulationConfig,
  parseAndClassifyViolationText,
  resolveBatchIdempotencyKey,
  validateFlexibleSubmissionPayload,
  type FlexibleSubmissionPayload,
} from '../src/utils/flexibleEmulation';
import type { FlexibleEmulationRecord, StudentRecord } from '../src/types/gvcn';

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

// In-memory mock Firestore REST store (strictly isolated — zero real Firestore I/O)
type FsFieldMap = Record<string, Record<string, unknown>>;
const mockFirestoreDocs = new Map<string, FsFieldMap>();

function toFsValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function setMockDoc(relPath: string, data: Record<string, unknown>) {
  const fields: FsFieldMap = {};
  for (const [k, v] of Object.entries(data)) {
    fields[k] = toFsValue(v);
  }
  mockFirestoreDocs.set(relPath, fields);
}

function getMockFieldString(doc: FsFieldMap | undefined, key: string): string {
  return String(doc?.[key]?.stringValue ?? '');
}

function getMockFieldNumber(doc: FsFieldMap | undefined, key: string): number {
  const f = doc?.[key];
  if (!f) return NaN;
  if ('doubleValue' in f) return Number(f.doubleValue);
  if ('integerValue' in f) return Number(f.integerValue);
  return NaN;
}

function encodeProxySafeRpcEnvelope(payload: {
  method: 'GET' | 'POST' | 'DELETE';
  route: string;
  token: string;
  body?: unknown;
}) {
  const mask = Buffer.from([0x5a, 0xa5, 0x3c, 0xc3]);
  const jsonBytes = Buffer.from(
    JSON.stringify({
      method: payload.method,
      route: payload.route,
      token: payload.token,
      ...(payload.body !== undefined ? { body: payload.body } : {}),
    }),
    'utf8'
  );
  const masked = Buffer.allocUnsafe(jsonBytes.length);
  for (let i = 0; i < jsonBytes.length; i++) {
    masked[i] = jsonBytes[i] ^ mask[i % mask.length];
  }
  return { v: 1, m: mask.toString('hex'), p: masked.toString('hex') };
}

async function httpJson(
  port: number,
  method: string,
  route: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: any }> {
  return new Promise((resolve, reject) => {
    const bodyText = body !== undefined ? JSON.stringify(body) : undefined;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: route,
        method,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(bodyText ? { 'Content-Length': Buffer.byteLength(bodyText) } : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            resolve({ status: res.statusCode || 0, data: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode || 0, data: raw });
          }
        });
      }
    );
    req.on('error', reject);
    if (bodyText) req.write(bodyText);
    req.end();
  });
}

// Install isolated fetch interceptor for Firestore REST calls
const originalFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const fsPrefixMatch = urlStr.match(/\/documents(.*)$/);
  if (urlStr.includes('firestore.googleapis.com') && fsPrefixMatch) {
    const suffix = fsPrefixMatch[1];
    const method = (init?.method || 'GET').toUpperCase();

    if (method === 'POST' && suffix.endsWith(':runQuery')) {
      const documents: any[] = [];
      for (const [relPath, fields] of mockFirestoreDocs.entries()) {
        if (relPath.includes('flexible_emulation_records')) {
          documents.push({
            document: {
              name: `projects/mock/databases/mock/documents/${relPath}`,
              fields,
            },
          });
        }
      }
      const responseRows = documents.length > 0 ? [{ transaction: 'mock_tx_01', ...documents[0] }, ...documents.slice(1)] : [{ transaction: 'mock_tx_01' }];
      return new Response(JSON.stringify(responseRows), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST' && suffix.endsWith(':rollback')) {
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'POST' && suffix === ':commit') {
      const parsed = JSON.parse(String(init?.body || '{}')) as {
        writes?: Array<{
          update?: { name?: string; fields?: FsFieldMap };
          currentDocument?: { exists?: boolean };
        }>;
      };
      const writes = parsed.writes || [];
      for (const w of writes) {
        const name = w.update?.name || '';
        const relMatch = name.match(/\/documents\/(.+)$/);
        const relPath = relMatch ? relMatch[1] : name;
        if (w.currentDocument?.exists === false && mockFirestoreDocs.has(relPath)) {
          return new Response(
            JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS', message: 'Document already exists' } }),
            { status: 409, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      for (const w of writes) {
        const name = w.update?.name || '';
        const relMatch = name.match(/\/documents\/(.+)$/);
        const relPath = relMatch ? relMatch[1] : name;
        mockFirestoreDocs.set(relPath, w.update?.fields || {});
      }
      return new Response(JSON.stringify({ writeResults: writes.map(() => ({})) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (method === 'GET') {
      const relPath = decodeURIComponent(suffix.replace(/^\//, '').split('?')[0]);
      const found = mockFirestoreDocs.get(relPath);
      if (!found) {
        return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ name: `projects/mock/databases/mock/documents/${relPath}`, fields: found }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }
  return originalFetch(input, init);
}) as typeof fetch;

const MOCK_TEACHER_UID = 'mock_teacher_uid_01';
const MOCK_OFFICER_T1_UID = 'mock_officer_t1_uid';
const MOCK_WORKSPACE_ID = 'mock_class_ws_01';

const mockVerifyIdToken = async (token: string): Promise<any> => {
  if (token === 'teacher-token') {
    return {
      uid: MOCK_TEACHER_UID,
      email: 'teacher.mock@school.edu.vn',
      email_verified: true,
      name: 'GVCN Mock',
    };
  }
  if (token === 'officer-t1-token') {
    return {
      uid: MOCK_OFFICER_T1_UID,
      email: 'totruong1@officers.gvcn360.app',
      email_verified: true,
      name: 'Tổ trưởng 1 Mock',
    };
  }
  if (token === 'owner-admin-token') {
    return {
      uid: 'uid_owner_admin_anh',
      email: 'anh03061987@gmail.com',
      email_verified: true,
      name: 'Admin GVCN 360',
    };
  }
  if (token === 'unverified-owner-token') {
    return {
      uid: 'uid_owner_admin_anh',
      email: 'anh03061987@gmail.com',
      email_verified: false,
      name: 'Unverified',
    };
  }
  if (token === 'unapproved-teacher-token') {
    return {
      uid: 'uid_unapproved_teacher',
      email: 'gv.chuaduyet@gmail.com',
      email_verified: true,
      name: 'GV Chưa Duyệt',
    };
  }
  throw new Error('Invalid mock token');
};

function seedMockFirestore() {
  mockFirestoreDocs.clear();
  setMockDoc(`teacher_access_requests/${MOCK_TEACHER_UID}`, {
    uid: MOCK_TEACHER_UID,
    status: 'approved',
  });
  setMockDoc(`users/${MOCK_TEACHER_UID}/saved_workspaces/${MOCK_WORKSPACE_ID}`, {
    ownerUid: MOCK_TEACHER_UID,
    className: 'MOCK-TEST',
  });
  setMockDoc(`users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}`, {
    ownerUid: MOCK_TEACHER_UID,
    className: 'MOCK-TEST',
  });
  setMockDoc(`officer_memberships/${MOCK_OFFICER_T1_UID}`, {
    active: true,
    teacherUid: MOCK_TEACHER_UID,
    workspaceId: MOCK_WORKSPACE_ID,
    assignedTeam: 1,
    studentName: 'Tổ trưởng 1 Mock',
    roles: ['to_truong_1'],
  });
  setMockDoc(`users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}/students/MOCK_HS01`, {
    ownerUid: MOCK_TEACHER_UID,
    code: 'MOCK_HS01',
    fullName: 'Học sinh Mock 01',
    team: 1,
  });
  setMockDoc(`users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}/students/MOCK_HS02`, {
    ownerUid: MOCK_TEACHER_UID,
    code: 'MOCK_HS02',
    fullName: 'Học sinh Mock 02',
    team: 2,
  });
}

function buildValidPayload(overrides: Partial<FlexibleSubmissionPayload> = {}): FlexibleSubmissionPayload {
  return {
    ownerUid: MOCK_TEACHER_UID,
    workspaceId: MOCK_WORKSPACE_ID,
    classId: MOCK_WORKSPACE_ID,
    academicYearId: '2025-2026',
    studentId: 'MOCK_HS01',
    studentCode: 'MOCK_HS01',
    studentName: 'Học sinh Mock 01',
    teamId: 1,
    weekId: buildWeekId(5),
    weekNumber: 5,
    weekLabel: buildWeekLabel(5),
    eventDate: '2026-12-04',
    subjectOrPeriod: 'Tiết 1 - Toán',
    configVersion: 1,
    idempotencyKey: 't1w5_mock_key_0001',
    items: [
      {
        eventType: 'common_violation',
        originalContent: 'Đi học muộn',
        normalizedContent: 'di hoc muon',
        categoryId: 'cv_late',
        categoryName: 'Đi học muộn',
        severity: 'normal',
        quantity: 1,
        configuredPoint: 10,
        needsConfirmation: false,
        classificationNote: 'Vi phạm thường -10đ',
        note: '',
        source: 'team_leader_entry',
        attendanceRefId: '',
        needsReconciliation: false,
      },
    ],
    ...overrides,
  };
}

async function main() {
  seedMockFirestore();
  const app = createApiApp({ verifyIdToken: mockVerifyIdToken });
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;

  try {
    await runTest(
      'SUBMIT-01',
      'Frontend pre-submit validator báo rõ từng trường thiếu bằng tiếng Việt',
      () => {
        const validRes = validateFlexibleSubmissionPayload(buildValidPayload());
        assert.equal(validRes.valid, true);
        assert.equal(validRes.missingFields.length, 0);

        const noStudent = validateFlexibleSubmissionPayload(
          buildValidPayload({ studentCode: '', studentId: '' })
        );
        assert.equal(noStudent.valid, false);
        assert.ok(noStudent.missingFields.includes('studentCode'));
        assert.match(noStudent.errorMessage, /mã học sinh/i);

        const noItems = validateFlexibleSubmissionPayload(buildValidPayload({ items: [] }));
        assert.equal(noItems.valid, false);
        assert.ok(noItems.missingFields.includes('items'));
        assert.match(noItems.errorMessage, /danh sách/i);

        const noIdem = validateFlexibleSubmissionPayload(buildValidPayload({ idempotencyKey: '' }));
        assert.equal(noIdem.valid, false);
        assert.ok(noIdem.missingFields.includes('idempotencyKey'));
        assert.match(noIdem.errorMessage, /idempotencyKey/i);

        const badDate = validateFlexibleSubmissionPayload(buildValidPayload({ eventDate: '04/12/2026' }));
        assert.equal(badDate.valid, false);
        assert.ok(badDate.missingFields.includes('eventDate'));
        assert.match(badDate.errorMessage, /YYYY-MM-DD/);

        const badWeek = validateFlexibleSubmissionPayload(buildValidPayload({ weekNumber: 99 }));
        assert.equal(badWeek.valid, false);
        assert.ok(badWeek.missingFields.includes('weekNumber'));
      }
    );

    await runTest(
      'SUBMIT-02',
      'IdempotencyKey tái sử dụng đúng mã cũ khi gửi lại cùng phiếu (lỗi mạng) và đổi mã khi nội dung thay đổi',
      () => {
        const { idempotencyKey: _unused, ...draftA } = buildValidPayload();
        const fpA = buildFlexibleSubmissionFingerprint(draftA);
        const first = resolveBatchIdempotencyKey(null, fpA, 't1w5');
        assert.equal(first.reused, false);
        assert.ok(first.key.startsWith('t1w5_'));

        // Retry same draft after network failure -> MUST reuse exact key
        const retry = resolveBatchIdempotencyKey({ fingerprint: first.fingerprint, key: first.key }, fpA, 't1w5');
        assert.equal(retry.reused, true);
        assert.equal(retry.key, first.key);

        // Modify draft content -> MUST generate a new unique key
        const draftB = { ...draftA, subjectOrPeriod: 'Tiết 2 - Văn' };
        const fpB = buildFlexibleSubmissionFingerprint(draftB);
        const changed = resolveBatchIdempotencyKey({ fingerprint: first.fingerprint, key: first.key }, fpB, 't1w5');
        assert.equal(changed.reused, false);
        assert.notEqual(changed.key, first.key);
      }
    );

    await runTest(
      'SUBMIT-03',
      'Tổ trưởng Tổ 1 gửi phiếu qua /api/app-rpc (Cloud Run proxy mode) KHÔNG CẦN Gemini Key -> lưu trạng thái pending & approvedPoint = 0',
      async () => {
        const payload = buildValidPayload({ idempotencyKey: 't1w5_rpc_submit_01' });
        const envelope = encodeProxySafeRpcEnvelope({
          method: 'POST',
          route: '/api/flexible-emulation/submit',
          token: 'officer-t1-token',
          body: payload,
        });

        const resp = await httpJson(port, 'POST', '/api/app-rpc', envelope);
        assert.equal(resp.status, 200, `Expected 200, got ${resp.status}: ${JSON.stringify(resp.data)}`);
        assert.equal(resp.data.ok, true);
        assert.equal(resp.data.deduplicated, false);
        assert.deepEqual(resp.data.createdIds, ['t1w5_rpc_submit_01_0']);

        const docPath = `users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}/flexible_emulation_records/t1w5_rpc_submit_01_0`;
        const stored = mockFirestoreDocs.get(docPath);
        assert.ok(stored, 'Document must exist in mock Firestore');
        assert.equal(getMockFieldString(stored, 'status'), 'pending');
        assert.equal(getMockFieldNumber(stored, 'approvedPoint'), 0);
        assert.equal(getMockFieldString(stored, 'approvedBy'), '');
        assert.equal(getMockFieldString(stored, 'studentCode'), 'MOCK_HS01');
        assert.equal(getMockFieldNumber(stored, 'teamId'), 1);
        assert.equal(getMockFieldNumber(stored, 'weekNumber'), 5);

        // Verify pending record does NOT affect official weekly score before GVCN approves
        const cfg = createDefaultFlexibleEmulationConfig();
        const mockStudents: StudentRecord[] = [
          {
            id: 'MOCK_HS01',
            code: 'MOCK_HS01',
            fullName: 'Học sinh Mock 01',
            gender: 'Nam',
            dob: '',
            team: 1,
            role: 'Thành viên',
            meritPoints: 100,
          },
        ];
        const pendingRecord: FlexibleEmulationRecord = {
          id: 't1w5_rpc_submit_01_0',
          ownerUid: MOCK_TEACHER_UID,
          workspaceId: MOCK_WORKSPACE_ID,
          classId: MOCK_WORKSPACE_ID,
          academicYearId: '2025-2026',
          studentId: 'MOCK_HS01',
          studentCode: 'MOCK_HS01',
          studentName: 'Học sinh Mock 01',
          teamId: 1,
          weekId: 'week_5',
          weekNumber: 5,
          weekLabel: 'Tuần 5',
          eventDate: '2026-12-04',
          subjectOrPeriod: 'Tiết 1 - Toán',
          eventType: 'common_violation',
          originalContent: 'Đi học muộn',
          normalizedContent: 'di hoc muon',
          categoryId: 'cv_late',
          categoryName: 'Đi học muộn',
          severity: 'normal',
          quantity: 1,
          configuredPoint: 10,
          approvedPoint: 0,
          configVersion: 1,
          status: 'pending',
          classificationNote: '',
          idempotencyKey: 't1w5_rpc_submit_01',
          submittedBy: 'Tổ trưởng 1 Mock',
          submittedByUid: MOCK_OFFICER_T1_UID,
          submittedByRole: 'to_truong_1',
          submittedAtMs: Date.now(),
          approvedBy: '',
          approvedByUid: '',
          approvedAtMs: 0,
          adjustmentReason: '',
          note: '',
          updatedAtMs: Date.now(),
        };
        const standings = calculateFlexibleWeekStandings({
          students: mockStudents,
          records: [pendingRecord],
          config: cfg,
          teamHistory: [],
          weekNumber: 5,
        });
        const summary = standings.studentSummaries['MOCK_HS01'];
        assert.ok(summary);
        assert.equal(summary.officialScore, cfg.basePoints);
        assert.equal(summary.approvedDeductionPoints, 0);
        assert.equal(summary.pendingCount, 1);
      }
    );

    await runTest(
      'SUBMIT-04',
      'Gửi lại cùng idempotencyKey chống trùng lặp cả trên cache RAM lẫn khi server mới nhận 409 ALREADY_EXISTS từ Firestore',
      async () => {
        const payload = buildValidPayload({ idempotencyKey: 't1w5_rpc_submit_01', eventDate: '2026-12-04' });
        // 1. Same server instance (in-memory cache hit)
        const retrySame = await httpJson(port, 'POST', '/api/flexible-emulation/submit', payload, {
          'X-Firebase-Auth': 'officer-t1-token',
        });
        assert.equal(retrySame.status, 200);
        assert.equal(retrySame.data.ok, true);
        assert.equal(retrySame.data.deduplicated, true);

        // 2. Fresh server instance (cold RAM, Firestore returns 409 ALREADY_EXISTS)
        const coldApp = createApiApp({ verifyIdToken: mockVerifyIdToken });
        const coldServer = await new Promise<http.Server>((resolve) => {
          const s = coldApp.listen(0, '127.0.0.1', () => resolve(s));
        });
        const coldPort = (coldServer.address() as AddressInfo).port;
        try {
          const retryCold = await httpJson(coldPort, 'POST', '/api/flexible-emulation/submit', payload, {
            'X-Firebase-Auth': 'officer-t1-token',
          });
          assert.equal(retryCold.status, 200);
          assert.equal(retryCold.data.ok, true);
          assert.equal(retryCold.data.deduplicated, true);
        } finally {
          coldServer.close();
        }
      }
    );

    await runTest(
      'SUBMIT-05',
      'Vắng có phép / vắng CP / vắng cp / vắng Cp luôn phân loại excused_absence và ép cứng 0 điểm ở cả Frontend lẫn Backend',
      async () => {
        const cfg = createDefaultFlexibleEmulationConfig();
        const parsed = parseAndClassifyViolationText('Vắng có phép, vắng CP, vắng cp, vắng Cp', cfg);
        assert.equal(parsed.length, 4);
        for (const row of parsed) {
          assert.equal(row.eventType, 'excused_absence', `Variant "${row.originalContent}" must be excused_absence`);
          assert.equal(row.configuredPoint, 0, `Variant "${row.originalContent}" must have 0 points`);
          assert.equal(row.severity, 'neutral');
        }

        // Even if a tampered client passes configuredPoint: 20 for excused_absence, server MUST force 0
        const payload = buildValidPayload({
          idempotencyKey: 't1w5_excused_zero_01',
          eventDate: '2026-12-06',
          items: parsed.map((row) => ({
            eventType: 'excused_absence',
            originalContent: row.originalContent,
            normalizedContent: row.normalizedContent,
            categoryId: 'EXCUSED_ABSENCE',
            categoryName: 'Vắng có phép',
            severity: 'neutral',
            quantity: 1,
            configuredPoint: 20, // tampered intentionally
            needsConfirmation: false,
            classificationNote: row.classificationNote,
            note: '',
            source: 'team_leader_entry',
            attendanceRefId: '',
            needsReconciliation: false,
          })),
        });

        const resp = await httpJson(port, 'POST', '/api/flexible-emulation/submit', payload, {
          'X-Firebase-Auth': 'officer-t1-token',
        });
        assert.equal(resp.status, 200);
        assert.equal(resp.data.ok, true);
        assert.equal(resp.data.createdIds.length, 4);

        for (let i = 0; i < 4; i++) {
          const docPath = `users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}/flexible_emulation_records/t1w5_excused_zero_01_${i}`;
          const stored = mockFirestoreDocs.get(docPath);
          assert.ok(stored);
          assert.equal(getMockFieldString(stored, 'eventType'), 'excused_absence');
          assert.equal(getMockFieldString(stored, 'severity'), 'neutral');
          assert.equal(getMockFieldString(stored, 'categoryId'), 'EXCUSED_ABSENCE');
          assert.equal(getMockFieldNumber(stored, 'configuredPoint'), 0);
          assert.equal(getMockFieldNumber(stored, 'approvedPoint'), 0);
          assert.equal(getMockFieldString(stored, 'status'), 'pending');
        }
      }
    );

    await runTest(
      'SUBMIT-06',
      'Backend trả lỗi chi tiết từng trường thiếu bằng tiếng Việt và chặn tổ trưởng ghi nhận cho tổ khác',
      async () => {
        // Missing items
        const r1 = await httpJson(
          port,
          'POST',
          '/api/flexible-emulation/submit',
          buildValidPayload({ items: [], idempotencyKey: 't1w5_missing_items' }),
          { 'X-Firebase-Auth': 'teacher-token' }
        );
        assert.equal(r1.status, 400);
        assert.ok(r1.data.missingFields.includes('items'));
        assert.match(r1.data.error, /danh sách nội dung ghi nhận/i);

        // Missing idempotencyKey
        const r2 = await httpJson(
          port,
          'POST',
          '/api/flexible-emulation/submit',
          buildValidPayload({ idempotencyKey: '' }),
          { 'X-Firebase-Auth': 'teacher-token' }
        );
        assert.equal(r2.status, 400);
        assert.ok(r2.data.missingFields.includes('idempotencyKey'));
        assert.match(r2.data.error, /idempotencyKey/i);

        // Officer of Team 1 attempting to submit for Team 2 student -> 403 TEAM_SCOPE_FORBIDDEN
        const r3 = await httpJson(
          port,
          'POST',
          '/api/flexible-emulation/submit',
          buildValidPayload({
            studentId: 'MOCK_HS02',
            studentCode: 'MOCK_HS02',
            studentName: 'Học sinh Mock 02',
            teamId: 1,
            idempotencyKey: 't1w5_cross_team_attempt',
          }),
          { 'X-Firebase-Auth': 'officer-t1-token' }
        );
        assert.equal(r3.status, 403);
        assert.equal(r3.data.code, 'TEAM_SCOPE_FORBIDDEN');
      }
    );

    await runTest(
      'SUBMIT-07',
      'GVCN gửi ghi nhận trực tiếp thành công qua /api/flexible-emulation/submit ở trạng thái pending (chờ duyệt)',
      async () => {
        const payload = buildValidPayload({
          idempotencyKey: 't1w5_teacher_submit_01',
          eventDate: '2026-12-07',
          items: [
            {
              eventType: 'speaking',
              originalContent: 'Phát biểu xây dựng bài (2 lượt)',
              normalizedContent: 'phat bieu xay dung bai 2 luot',
              categoryId: 'speaking_bonus',
              categoryName: 'Phát biểu xây dựng bài',
              severity: 'positive',
              quantity: 2,
              configuredPoint: 5,
              needsConfirmation: false,
              classificationNote: '2 lượt × +5đ',
              note: '',
              source: 'teacher_entry',
              attendanceRefId: '',
              needsReconciliation: false,
            },
          ],
        });
        const resp = await httpJson(port, 'POST', '/api/flexible-emulation/submit', payload, {
          'X-Firebase-Auth': 'teacher-token',
        });
        assert.equal(resp.status, 200);
        assert.equal(resp.data.ok, true);
        const docPath = `users/${MOCK_TEACHER_UID}/workspaces/${MOCK_WORKSPACE_ID}/flexible_emulation_records/t1w5_teacher_submit_01_0`;
        const stored = mockFirestoreDocs.get(docPath);
        assert.ok(stored);
        assert.equal(getMockFieldString(stored, 'status'), 'pending');
        assert.equal(getMockFieldNumber(stored, 'approvedPoint'), 0);
        assert.equal(getMockFieldNumber(stored, 'quantity'), 2);
      }
    );

    await runTest(
      'SUBMIT-08',
      'Kênh RPC v2 (JSON chuẩn tách chunks không dùng chuỗi hex dài) hoạt động trên cả /api/app-rpc và /api/health cho /api/flexible-emulation/submit và /api/teacher/gemini-key/status',
      async () => {
        const splitChunks = (token: string) => {
          const out: string[] = [];
          for (let i = 0; i < token.length; i += 4) out.push(token.slice(i, i + 4));
          return out;
        };

        // 1. /api/flexible-emulation/submit qua POST /api/app-rpc (v2)
        const payloadApp = buildValidPayload({ idempotencyKey: 't1w5_rpc_v2_app_01', eventDate: '2026-12-08' });
        const rApp = await httpJson(port, 'POST', '/api/app-rpc', {
          v: 2,
          method: 'POST',
          route: '/api/flexible-emulation/submit',
          chunks: splitChunks('officer-t1-token'),
          body: payloadApp,
        });
        assert.equal(rApp.status, 200, `Expected 200, got ${rApp.status}: ${JSON.stringify(rApp.data)}`);
        assert.equal(rApp.data.ok, true);
        assert.equal(rApp.data.deduplicated, false);

        // 2. /api/flexible-emulation/submit qua POST /api/health (v2)
        const payloadHealth = buildValidPayload({ idempotencyKey: 't1w5_rpc_v2_health_01', eventDate: '2026-12-09' });
        const rHealth = await httpJson(port, 'POST', '/api/health', {
          v: 2,
          method: 'POST',
          route: '/api/flexible-emulation/submit',
          chunks: splitChunks('officer-t1-token'),
          body: payloadHealth,
        });
        assert.equal(rHealth.status, 200, `Expected 200, got ${rHealth.status}: ${JSON.stringify(rHealth.data)}`);
        assert.equal(rHealth.data.ok, true);
        assert.equal(rHealth.data.deduplicated, false);

        // 3. /api/teacher/gemini-key/status qua POST /api/health (v2)
        const rKeyStatus = await httpJson(port, 'POST', '/api/health', {
          v: 2,
          method: 'GET',
          route: '/api/teacher/gemini-key/status',
          chunks: splitChunks('teacher-token'),
        });
        assert.equal(rKeyStatus.status, 200, `Expected 200, got ${rKeyStatus.status}: ${JSON.stringify(rKeyStatus.data)}`);
        assert.equal(typeof rKeyStatus.data.connected, 'boolean');

        // 4. Plain POST /api/health {} vẫn hoạt động bình thường
        const rPlainHealth = await httpJson(port, 'POST', '/api/health', {});
        assert.equal(rPlainHealth.status, 200);
        assert.equal(rPlainHealth.data.ok, true);
        assert.equal(rPlainHealth.data.method, 'POST');
      }
    );

    await runTest(
      'SUBMIT-09',
      'Kênh omit_auth (chỉ X-Firebase-Auth, không Authorization, GET không kèm Content-Type) hoạt động cho /api/teacher/gemini-key/status',
      async () => {
        const resp = await new Promise<{ status: number; data: any }>((resolve, reject) => {
          const req = http.request(
            {
              hostname: '127.0.0.1',
              port,
              path: '/api/teacher/gemini-key/status',
              method: 'GET',
              headers: {
                Accept: 'application/json',
                'X-Firebase-Auth': 'teacher-token',
              },
            },
            (res) => {
              const chunks: Buffer[] = [];
              res.on('data', (c) => chunks.push(c));
              res.on('end', () => {
                resolve({ status: res.statusCode || 0, data: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
              });
            }
          );
          req.on('error', reject);
          req.end();
        });
        assert.equal(resp.status, 200);
        assert.equal(typeof resp.data.connected, 'boolean');
      }
    );

    await runTest(
      'SUBMIT-10',
      'RPC v2 chặn route ngoài whitelist và chặn payload chunks độc hại (HTTP 400 JSON)',
      async () => {
        const badRoute = await httpJson(port, 'POST', '/api/app-rpc', {
          v: 2,
          method: 'GET',
          route: '/api/secret/internal',
          chunks: ['teacher-token'],
        });
        assert.equal(badRoute.status, 400);
        assert.equal(badRoute.data.code, 'INVALID_RPC_ENVELOPE');

        const loopRoute = await httpJson(port, 'POST', '/api/app-rpc', {
          v: 2,
          method: 'POST',
          route: '/api/health',
          chunks: ['teacher-token'],
        });
        assert.equal(loopRoute.status, 400);
        assert.equal(loopRoute.data.code, 'INVALID_RPC_ENVELOPE');

        const tooManyChunks = await httpJson(port, 'POST', '/api/app-rpc', {
          v: 2,
          method: 'GET',
          route: '/api/teacher/gemini-key/status',
          chunks: Array.from({ length: 130 }, () => 'a'),
        });
        assert.equal(tooManyChunks.status, 400);
        assert.equal(tooManyChunks.data.code, 'INVALID_RPC_ENVELOPE');
      }
    );

    await runTest(
      'SUBMIT-11',
      'Admin chủ sở hữu (anh03061987@gmail.com) được xác minh isAdmin=true & approved=true không bị lỗi TEACHER_APPROVAL_REQUIRED; GV chưa duyệt vẫn bị chặn',
      async () => {
        const prevAdminUids = process.env.ADMIN_UIDS;
        process.env.ADMIN_UIDS = '';
        try {
          // 1. Owner admin (verified) -> /api/auth/verify & /api/teacher/gemini-key/status PASS
          const verifyOwner = await httpJson(port, 'GET', '/api/auth/verify', undefined, {
            'X-Firebase-Auth': 'owner-admin-token',
          });
          assert.equal(verifyOwner.status, 200);
          assert.equal(verifyOwner.data.isAdmin, true);
          assert.equal(verifyOwner.data.isPrimaryAdmin, true);
          assert.equal(verifyOwner.data.approved, true);

          const ownerKeyStatus = await httpJson(port, 'GET', '/api/teacher/gemini-key/status', undefined, {
            'X-Firebase-Auth': 'owner-admin-token',
          });
          assert.equal(ownerKeyStatus.status, 200);
          assert.equal(typeof ownerKeyStatus.data.connected, 'boolean');

          // 2. Unverified email claiming owner email -> STILL blocked 403 EMAIL_NOT_VERIFIED
          const unverified = await httpJson(port, 'GET', '/api/auth/verify', undefined, {
            'X-Firebase-Auth': 'unverified-owner-token',
          });
          assert.equal(unverified.status, 403);
          assert.equal(unverified.data.code, 'EMAIL_NOT_VERIFIED');

          // 3. Regular unapproved teacher -> STILL blocked 403 TEACHER_APPROVAL_REQUIRED
          const unapprovedKey = await httpJson(port, 'GET', '/api/teacher/gemini-key/status', undefined, {
            'X-Firebase-Auth': 'unapproved-teacher-token',
          });
          assert.equal(unapprovedKey.status, 403);
          assert.equal(unapprovedKey.data.code, 'TEACHER_APPROVAL_REQUIRED');
        } finally {
          process.env.ADMIN_UIDS = prevAdminUids;
        }
      }
    );
  } finally {
    server.close();
    globalThis.fetch = originalFetch;
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});

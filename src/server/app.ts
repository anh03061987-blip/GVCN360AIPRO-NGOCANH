import { isSuspectedDuplicate, type DuplicateEvent } from '../utils/flexibleDuplicate.js';
import { randomUUID } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth as getAdminAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  DEFAULT_FIRESTORE_REST_TIMEOUT_MS,
  DEFAULT_GEMINI_MAX_ATTEMPTS,
  DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
  DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS,
  DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
  GEMINI_TIMEOUT_USER_MESSAGE,
  GeminiRequestTimeoutError,
  VaultStorageError,
  buildPublicVaultStatus,
  classifyGeminiApiError,
  createGeminiClientWithPersonalKey,
  deleteTeacherVaultDocRest,
  encryptPersonalApiKey,
  fetchWithTimeout,
  generateContentWithRetry,
  generateJsonWithRetry,
  getTeacherVaultDocRest,
  isProductionRuntime,
  isUsingDedicatedVaultSecret,
  isVercelPreviewRuntime,
  listAccessibleGeminiModels,
  loadFirebaseAppletConfig,
  maskApiKeyHint,
  redactSensitivePiiForAi,
  resolveAndMigrateTeacherApiKey,
  resolveConfiguredGeminiModel,
  resolveEffectiveGeminiModel,
  sanitizeForLog,
  syncTeacherKeyMetadataBestEffort,
  upsertTeacherVaultDocRest,
  validatePersonalGeminiApiKeyFormat,
  verifyPersonalGeminiApiKeyLive,
  type GeminiExecutionTelemetry,
  type PublicTeacherKeyMetadata,
} from './geminiKeyVault.js';

dotenv.config();

const firebaseConfig = loadFirebaseAppletConfig();

const APP_VERSION = '3.6.0';
const OFFICER_AUTH_DOMAIN = 'officers.gvcn360.app';
const REQUEST_HARD_BUDGET_MS = 46_000; // Always finish well below Vercel maxDuration: 60s
const SAFE_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

// Initialize Firebase Admin with optional service account JSON or fallback
let adminApp;
if (getApps().length > 0) {
  adminApp = getApp();
} else {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (serviceAccountJson && serviceAccountJson.trim()) {
    try {
      const serviceAccount = JSON.parse(serviceAccountJson);
      adminApp = initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id || firebaseConfig.projectId,
      });
    } catch (e) {
      console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', e);
      adminApp = initializeApp({ projectId: firebaseConfig.projectId });
    }
  } else {
    adminApp = initializeApp({ projectId: firebaseConfig.projectId });
  }
}

const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId || '(default)');

export interface ApiAppOptions {
  verifyIdToken?: (idToken: string) => Promise<DecodedIdToken>;
}

export interface RequestStageTiming {
  requestStartedAtMs: number;
  authVerifyMs: number;
  teacherApprovalMs: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    isPrimaryAdmin: boolean;
    isAdmin: boolean;
    token: string;
    decoded: DecodedIdToken;
  };
  requestTiming?: RequestStageTiming;
}

function isAllowedCorsOrigin(origin: string, reqHost: string): boolean {
  try {
    const parsed = new URL(origin);
    if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
      return true;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.endsWith('.vercel.app') ||
      hostname.endsWith('.run.app') ||
      hostname.endsWith('.ai.studio')
    ) {
      return true;
    }
    const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return extraOrigins.includes(origin.toLowerCase());
  } catch {
    return false;
  }
}

function extractIncomingApiKey(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const record = body as { apiKey?: unknown; apiKeyEncoded?: unknown };
  if (typeof record.apiKey === 'string' && record.apiKey.trim()) {
    return record.apiKey.trim();
  }
  if (typeof record.apiKeyEncoded === 'string' && record.apiKeyEncoded.trim()) {
    try {
      const decoded = Buffer.from(record.apiKeyEncoded.trim(), 'base64').toString('utf8').trim();
      if (decoded) return decoded;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

const ALLOWED_RPC_PATH_PREFIXES = [
  '/api/auth/verify',
  '/api/teacher/',
  '/api/admin/',
  '/api/gemini/',
  '/api/officer/',
  '/api/flexible/',
  '/api/flexible-emulation/',
  '/api/workspace/',
] as const;

function isAllowedRpcPathname(pathname: string): boolean {
  if (!pathname.startsWith('/api/')) return false;
  if (pathname === '/api/app-rpc' || pathname === '/api/health') return false;
  if (pathname.includes('..') || pathname.includes('//') || pathname.includes('\\')) return false;
  if (/[\x00-\x1f\x7f\s]/.test(pathname)) return false;
  return ALLOWED_RPC_PATH_PREFIXES.some((prefix) =>
    prefix.endsWith('/') ? pathname.startsWith(prefix) : pathname === prefix
  );
}

function validateAndNormalizeRpcInner(inner: {
  method?: unknown;
  route?: unknown;
  token?: unknown;
  body?: unknown;
}):
  | {
      ok: true;
      method: 'GET' | 'POST' | 'DELETE';
      route: string;
      pathname: string;
      query: Record<string, string>;
      token: string;
      body: Record<string, unknown>;
    }
  | {
      ok: false;
      error: string;
    } {
  const method = String(inner.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST' && method !== 'DELETE') {
    return { ok: false, error: 'Phương thức HTTP trong gói RPC không được hỗ trợ.' };
  }
  const rawRoute = typeof inner.route === 'string' ? inner.route.trim() : '';
  if (
    !rawRoute.startsWith('/api/') ||
    rawRoute.includes('..') ||
    rawRoute.includes('//') ||
    rawRoute.includes('\\') ||
    /%2e/i.test(rawRoute) ||
    /[\x00-\x1f\x7f\s]/.test(rawRoute)
  ) {
    return { ok: false, error: 'Đường dẫn API trong gói RPC không hợp lệ.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawRoute, 'http://localhost');
  } catch {
    return { ok: false, error: 'URL đích trong gói RPC không hợp lệ.' };
  }

  if (!isAllowedRpcPathname(parsedUrl.pathname)) {
    return { ok: false, error: 'Đường dẫn đích trong gói RPC không thuộc danh sách cho phép.' };
  }

  const query: Record<string, string> = {};
  parsedUrl.searchParams.forEach((val, key) => {
    query[key] = val;
  });

  const token = typeof inner.token === 'string' ? inner.token.trim() : '';
  const body =
    inner.body && typeof inner.body === 'object' && !Array.isArray(inner.body)
      ? (inner.body as Record<string, unknown>)
      : {};

  return {
    ok: true,
    method,
    route: `${parsedUrl.pathname}${parsedUrl.search}`,
    pathname: parsedUrl.pathname,
    query,
    token,
    body,
  };
}

function decodeProxySafeRpcEnvelope(rawBody: unknown): {
  ok: true;
  method: 'GET' | 'POST' | 'DELETE';
  route: string;
  pathname: string;
  query: Record<string, string>;
  token: string;
  body: Record<string, unknown>;
} | {
  ok: false;
  error: string;
} {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Gói dữ liệu RPC không hợp lệ.' };
  }
  const env = rawBody as {
    v?: unknown;
    m?: unknown;
    p?: unknown;
    method?: unknown;
    route?: unknown;
    chunks?: unknown;
    token?: unknown;
    body?: unknown;
  };

  // v2: Clean structured JSON RPC envelope (avoids long contiguous hex strings that trigger proxy/WAF 403)
  if (env.v === 2) {
    let token = '';
    if (Array.isArray(env.chunks)) {
      if (env.chunks.length > 128) {
        return { ok: false, error: 'Số phân đoạn phiên xác thực RPC vượt quá giới hạn.' };
      }
      const parts: string[] = [];
      let totalLen = 0;
      for (const part of env.chunks) {
        if (typeof part !== 'string' || part.length > 256) {
          return { ok: false, error: 'Phân đoạn phiên xác thực RPC không hợp lệ.' };
        }
        totalLen += part.length;
        if (totalLen > 16_384) {
          return { ok: false, error: 'Kích thước phiên xác thực RPC vượt quá giới hạn.' };
        }
        parts.push(part);
      }
      token = parts.join('');
    } else if (typeof env.token === 'string') {
      token = env.token;
    }
    return validateAndNormalizeRpcInner({
      method: env.method,
      route: env.route,
      token,
      body: env.body,
    });
  }

  // v1: Legacy XOR-hex masked envelope
  if (env.v !== 1 || typeof env.m !== 'string' || typeof env.p !== 'string') {
    return { ok: false, error: 'Thiếu trường bắt buộc trong gói dữ liệu RPC.' };
  }
  const maskHex = env.m.trim().toLowerCase();
  const payloadHex = env.p.trim().toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(maskHex)) {
    return { ok: false, error: 'Khóa mặt nạ RPC không hợp lệ.' };
  }
  if (!payloadHex || payloadHex.length % 2 !== 0 || payloadHex.length > 4 * 1024 * 1024 || !/^[0-9a-f]+$/.test(payloadHex)) {
    return { ok: false, error: 'Nội dung gói RPC không hợp lệ.' };
  }

  let parsed: unknown;
  try {
    const mask = Buffer.from(maskHex, 'hex');
    const encoded = Buffer.from(payloadHex, 'hex');
    const decodedBytes = Buffer.allocUnsafe(encoded.length);
    for (let i = 0; i < encoded.length; i++) {
      decodedBytes[i] = encoded[i] ^ mask[i % mask.length];
    }
    parsed = JSON.parse(decodedBytes.toString('utf8'));
  } catch {
    return { ok: false, error: 'Không thể giải mã gói dữ liệu RPC.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Cấu trúc bên trong gói RPC không hợp lệ.' };
  }

  const inner = parsed as {
    method?: unknown;
    route?: unknown;
    token?: unknown;
    body?: unknown;
  };
  return validateAndNormalizeRpcInner(inner);
}

export function createApiApp(options?: ApiAppOptions): express.Express {
  const verifyIdTokenFn = options?.verifyIdToken ?? ((token: string) => adminAuth.verifyIdToken(token));
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  // Proxy-safe RPC envelope dispatcher for Cloud Run / AI Studio reverse proxies that
  // block Authorization/custom headers or inspect JSON bodies/paths for JWTs & API keys with HTTP 403 HTML.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    const isRpcPath = req.path === '/api/app-rpc';
    const rawBodyObj =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as { v?: unknown; p?: unknown; route?: unknown })
        : null;
    const isHealthRpcEnvelope =
      req.path === '/api/health' &&
      rawBodyObj !== null &&
      ((rawBodyObj.v === 1 && typeof rawBodyObj.p === 'string') ||
        (rawBodyObj.v === 2 && typeof rawBodyObj.route === 'string'));

    if (!isRpcPath && !isHealthRpcEnvelope) {
      next();
      return;
    }

    if (
      isRpcPath &&
      req.body &&
      typeof req.body === 'object' &&
      (req.body as { ping?: unknown }).ping === true
    ) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.json({ ok: true, rpc: true, version: APP_VERSION });
      return;
    }

    const decoded = decodeProxySafeRpcEnvelope(req.body);
    if (!decoded.ok) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_RPC_ENVELOPE',
        error: decoded.error,
      });
      return;
    }

    req.method = decoded.method;
    req.url = decoded.route;
    req.originalUrl = decoded.route;
    req.query = decoded.query;
    req.body = decoded.body;
    if (decoded.token) {
      req.headers['x-firebase-auth'] = decoded.token;
    }
    next();
  });

  // Strict CORS, preflight OPTIONS, and no-cache headers for all /api/* routes
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const origin = req.headers.origin;
    const reqHost = req.headers.host || '';
    if (typeof origin === 'string' && origin.trim() && isAllowedCorsOrigin(origin.trim(), reqHost)) {
      res.setHeader('Access-Control-Allow-Origin', origin.trim());
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Firebase-Auth');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Public non-secret health check (used to verify Vercel Serverless / Node backend deployment)
  app.get('/api/health', (_req: Request, res: Response) => {
    const adminUids = getConfiguredAdminUids();
    res.json({
      ok: true,
      status: 'healthy',
      service: 'gvcn-360-ai-pro-api',
      version: APP_VERSION,
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      isProduction: isProductionRuntime(),
      encryptionSecretConfigured: isUsingDedicatedVaultSecret(),
      adminUidsConfigured: adminUids.length > 0,
      configuredModel: resolveConfiguredGeminiModel(),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      method: 'POST',
      service: 'gvcn-360-ai-pro-api',
      version: APP_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  function createResponseDisconnectController(res: Response): {
    signal: AbortSignal;
    cleanup: () => void;
  } {
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) {
        controller.abort(new Error('CLIENT_DISCONNECTED'));
      }
    };
    res.on('close', onClose);
    return {
      signal: controller.signal,
      cleanup: () => {
        res.off('close', onClose);
      },
    };
  }

  function computeGeminiBudgetMs(
    requestStartedAtMs: number,
    maxBudgetMs = DEFAULT_GEMINI_TOTAL_TIMEOUT_MS
  ): number {
    const elapsedMs = Math.max(0, Date.now() - requestStartedAtMs);
    const remainingMs = REQUEST_HARD_BUDGET_MS - elapsedMs;
    if (remainingMs < 4_000) {
      throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
        attemptsUsed: 0,
        elapsedMs,
        budgetMs: REQUEST_HARD_BUDGET_MS,
      });
    }
    return Math.min(maxBudgetMs, remainingMs);
  }

  function logGeminiStageTiming(payload: {
    route: string;
    outcome: string;
    httpStatus: number;
    model?: string;
    thinkingLevel?: string;
    action?: string;
    lengthMode?: string;
    evidenceCount?: number;
    promptChars?: number;
    systemChars?: number;
    attempts?: number;
    budgetMs?: number;
    authVerifyMs: number;
    teacherApprovalMs: number;
    vaultFetchMs: number;
    vaultDecryptMs: number;
    geminiRequestMs: number;
    responseParseMs: number;
    totalMs: number;
  }): void {
    const record = {
      ...payload,
      runtime: process.env.VERCEL ? process.env.VERCEL_ENV || 'vercel' : 'node',
    };
    if (payload.outcome === 'ok') {
      console.info('[GEMINI_TIMING]', JSON.stringify(record));
    } else {
      console.warn('[GEMINI_TIMING]', JSON.stringify(record));
    }
  }

  const VERIFIED_OWNER_ADMIN_EMAIL = 'anh03061987@gmail.com';

  function getConfiguredAdminUids(): string[] {
    const raw = (process.env.ADMIN_UIDS || '').trim();
    if (!raw) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const part of raw.split(/[,;\s]+/)) {
      const cleaned = part.trim().replace(/^['"]|['"]$/g, '');
      if (!cleaned || cleaned === 'REPLACE_WITH_ADMIN_FIREBASE_UID') continue;
      if (SAFE_DOC_ID_REGEX.test(cleaned) && !seen.has(cleaned)) {
        seen.add(cleaned);
        result.push(cleaned);
      }
    }
    return result;
  }

  function getConfiguredAdminEmails(): string[] {
    const raw = (process.env.ADMIN_EMAILS || '').trim();
    if (!raw) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const part of raw.split(/[,;\s]+/)) {
      const cleaned = part.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
      if (!cleaned || !cleaned.includes('@')) continue;
      if (!seen.has(cleaned)) {
        seen.add(cleaned);
        result.push(cleaned);
      }
    }
    return result;
  }

  function getFirestoreDocumentsBaseUrl(): string {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${dbId}/documents`;
  }

  function getFirestoreDocumentResourceName(docPath: string): string {
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    return `projects/${firebaseConfig.projectId}/databases/${dbId}/documents/${docPath}`;
  }

  function normalizeSlugServer(input: string, fallback: string): string {
    const slug = String(input || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return slug || fallback;
  }

  async function resolveServerAdminStatus(
    decoded: DecodedIdToken,
    idToken: string
  ): Promise<{
    isAdmin: boolean;
    adminConfigured: boolean;
    source: 'env_uid' | 'env_email' | 'owner_email' | 'firestore_admins' | 'none';
  }> {
    const configuredAdminUids = getConfiguredAdminUids();
    const configuredAdminEmails = getConfiguredAdminEmails();
    const hasEnvAdminConfig = configuredAdminUids.length > 0 || configuredAdminEmails.length > 0;
    if (decoded.email_verified !== true) {
      return { isAdmin: false, adminConfigured: hasEnvAdminConfig, source: 'none' };
    }
    const email = (decoded.email || '').trim().toLowerCase();
    if (!email || email.endsWith(`@${OFFICER_AUTH_DOMAIN}`)) {
      return { isAdmin: false, adminConfigured: hasEnvAdminConfig, source: 'none' };
    }

    if (configuredAdminUids.includes(decoded.uid)) {
      return { isAdmin: true, adminConfigured: true, source: 'env_uid' };
    }

    if (configuredAdminEmails.includes(email)) {
      return { isAdmin: true, adminConfigured: true, source: 'env_email' };
    }

    // Đồng bộ trực tiếp với firestore.rules (isAdmin(): request.auth.token.email == 'anh03061987@gmail.com')
    if (email === VERIFIED_OWNER_ADMIN_EMAIL) {
      return { isAdmin: true, adminConfigured: true, source: 'owner_email' };
    }

    // Kiểm tra bản ghi quản trị admins/{uid} trong Firestore (xác thực bởi token thật)
    try {
      const adminDocUrl = `${getFirestoreDocumentsBaseUrl()}/admins/${encodeURIComponent(decoded.uid)}`;
      const resp = await fetchWithTimeout(
        adminDocUrl,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${idToken}`,
            Accept: 'application/json',
          },
        },
        3_500
      );
      if (resp.ok) {
        return { isAdmin: true, adminConfigured: true, source: 'firestore_admins' };
      }
    } catch {
      // Không tự động cấp quyền quản trị khi không xác minh được admins/{uid}
    }

    // Tuyệt đối KHÔNG tự động cấp quyền quản trị cho tài khoản ngoài danh sách quản trị viên
    return { isAdmin: false, adminConfigured: hasEnvAdminConfig, source: 'none' };
  }

  async function checkTeacherApprovedViaFirestoreRest(
    uid: string,
    idToken: string
  ): Promise<{ approved: boolean; status: string }> {
    const safeUid = encodeURIComponent(uid);
    const url = `${getFirestoreDocumentsBaseUrl()}/teacher_access_requests/${safeUid}`;

    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
          Accept: 'application/json',
        },
      },
      DEFAULT_FIRESTORE_REST_TIMEOUT_MS
    );

    if (resp.status === 404) {
      return { approved: false, status: 'unregistered' };
    }
    if (!resp.ok) {
      return { approved: false, status: 'denied' };
    }

    const data = (await resp.json()) as {
      fields?: {
        status?: { stringValue?: string };
      };
    };
    const status = data.fields?.status?.stringValue || 'pending';
    return { approved: status === 'approved', status };
  }

  async function authenticateTeacherToken(
    req: AuthenticatedRequest,
    res: Response
  ): Promise<{
    uid: string;
    email: string;
    emailVerified: boolean;
    isAdmin: boolean;
    adminConfigured: boolean;
    token: string;
    decoded: DecodedIdToken;
    authVerifyMs: number;
  } | null> {
    try {
      const rawCustomHeader = req.headers['x-firebase-auth'];
      const customHeader = Array.isArray(rawCustomHeader)
        ? rawCustomHeader[0] || ''
        : typeof rawCustomHeader === 'string'
          ? rawCustomHeader
          : '';
      const authHeader = req.headers.authorization || '';

      let idToken = '';
      if (customHeader.trim()) {
        const trimmed = customHeader.trim();
        idToken = trimmed.startsWith('Bearer ') ? trimmed.slice(7).trim() : trimmed;
      } else if (authHeader.startsWith('Bearer ')) {
        idToken = authHeader.slice(7).trim();
      } else if (
        req.body &&
        typeof req.body === 'object' &&
        typeof (req.body as Record<string, unknown>).__firebaseIdToken === 'string'
      ) {
        idToken = String((req.body as Record<string, unknown>).__firebaseIdToken).trim();
      }

      // Luôn xóa trường token nội bộ khỏi req.body trước khi đi vào route xử lý
      if (req.body && typeof req.body === 'object' && '__firebaseIdToken' in req.body) {
        delete (req.body as Record<string, unknown>).__firebaseIdToken;
      }

      if (!idToken) {
        res.status(401).json({
          error: 'Yêu cầu đăng nhập tài khoản Giáo viên hợp lệ để sử dụng chức năng này.',
          code: 'UNAUTHENTICATED',
        });
        return null;
      }

      const authStartMs = Date.now();
      const decoded = await verifyIdTokenFn(idToken);
      const authVerifyMs = Date.now() - authStartMs;
      const email = (decoded.email || '').trim().toLowerCase();
      const emailVerified = decoded.email_verified === true;

      // Tuyệt đối chặn tài khoản cán bộ lớp (@officers.gvcn360.app) gọi API giáo viên / Gemini / quản trị
      if (email.endsWith(`@${OFFICER_AUTH_DOMAIN}`)) {
        res.status(403).json({
          error:
            'Tài khoản Cán bộ lớp không có quyền truy cập cấu hình Gemini AI hoặc API dành riêng cho Giáo viên.',
          code: 'OFFICER_FORBIDDEN',
        });
        return null;
      }

      if (!email || !emailVerified) {
        res.status(403).json({
          error: 'Tài khoản chưa xác minh email hoặc không có quyền truy cập API Giáo viên.',
          code: 'EMAIL_NOT_VERIFIED',
        });
        return null;
      }

      const adminCheck = await resolveServerAdminStatus(decoded, idToken);
      return {
        uid: decoded.uid,
        email,
        emailVerified,
        isAdmin: adminCheck.isAdmin,
        adminConfigured: adminCheck.adminConfigured,
        token: idToken,
        decoded,
        authVerifyMs,
      };
    } catch (error) {
      const fbCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';
      const errName = error instanceof Error ? error.name : '';

      console.error('Auth verification failed:', fbCode || sanitizeForLog(error));

      if (fbCode === 'auth/id-token-expired' || rawMsg.includes('expired')) {
        res.status(401).json({
          error: 'Phiên đăng nhập Google/Firebase đã hết hạn. Vui lòng tải lại trang hoặc đăng nhập lại.',
          code: 'UNAUTHENTICATED',
        });
        return null;
      }

      if (
        errName === 'TimeoutError' ||
        rawMsg.includes('timed out') ||
        rawMsg.includes('enotfound') ||
        rawMsg.includes('etimedout') ||
        rawMsg.includes('econnreset') ||
        rawMsg.includes('fetch failed') ||
        rawMsg.includes('error fetching public keys')
      ) {
        res.status(503).json({
          error: 'Máy chủ tạm thời không thể xác minh chứng thư đăng nhập Google. Vui lòng thử lại sau ít giây.',
          code: 'AUTH_VERIFICATION_UNAVAILABLE',
        });
        return null;
      }

      res.status(401).json({
        error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
        code: 'UNAUTHENTICATED',
      });
      return null;
    }
  }

  async function requireApprovedTeacher(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const requestStartedAtMs = Date.now();
    const verified = await authenticateTeacherToken(req, res);
    if (!verified) return;

    let teacherApprovalMs = 0;
    if (!verified.isAdmin) {
      try {
        const approvalStartMs = Date.now();
        const approval = await checkTeacherApprovedViaFirestoreRest(verified.uid, verified.token);
        teacherApprovalMs = Date.now() - approvalStartMs;
        if (!approval.approved) {
          const statusMsg =
            approval.status === 'revoked'
              ? 'Tài khoản giáo viên của bạn hiện đang bị tạm khóa bởi quản trị viên. Vui lòng liên hệ quản trị viên để được mở khóa lại.'
              : approval.status === 'rejected'
                ? 'Yêu cầu cấp quyền giáo viên chưa được phê duyệt. Vui lòng liên hệ quản trị viên GVCN 360 AI PRO.'
                : 'Tài khoản của thầy/cô chưa được quản trị viên phê duyệt quyền Giáo viên. Vui lòng chờ phê duyệt trước khi sử dụng hệ thống.';
          res.status(403).json({
            error: statusMsg,
            code: 'TEACHER_APPROVAL_REQUIRED',
            status: approval.status,
          });
          return;
        }
      } catch (error) {
        console.error('Teacher approval verification error:', sanitizeForLog(error));
        res.status(503).json({
          error: 'Không thể xác minh trạng thái phê duyệt tài khoản giáo viên lúc này. Vui lòng thử lại sau ít giây.',
          code: 'TEACHER_APPROVAL_CHECK_FAILED',
        });
        return;
      }
    }

    req.authUser = {
      uid: verified.uid,
      email: verified.email,
      emailVerified: verified.emailVerified,
      isPrimaryAdmin: verified.isAdmin,
      isAdmin: verified.isAdmin,
      token: verified.token,
      decoded: verified.decoded,
    };
    req.requestTiming = {
      requestStartedAtMs,
      authVerifyMs: verified.authVerifyMs,
      teacherApprovalMs,
    };
    next();
  }

  async function requireAdmin(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const requestStartedAtMs = Date.now();
    const verified = await authenticateTeacherToken(req, res);
    if (!verified) return;

    if (!verified.isAdmin) {
      if (!verified.adminConfigured) {
        res.status(503).json({
          error:
            'Chưa cấu hình biến môi trường ADMIN_UIDS trên máy chủ (hoặc bản ghi admins/{uid} trong Firestore). Hệ thống không tự động cấp quyền quản trị; vui lòng thêm UID quản trị viên vào ADMIN_UIDS trên Vercel/Secrets.',
          code: 'ADMIN_UIDS_NOT_CONFIGURED',
        });
        return;
      }
      res.status(403).json({
        error: 'Chức năng này chỉ dành cho Quản trị viên hệ thống GVCN 360 AI PRO.',
        code: 'ADMIN_REQUIRED',
      });
      return;
    }

    req.authUser = {
      uid: verified.uid,
      email: verified.email,
      emailVerified: verified.emailVerified,
      isPrimaryAdmin: true,
      isAdmin: true,
      token: verified.token,
      decoded: verified.decoded,
    };
    req.requestTiming = {
      requestStartedAtMs,
      authVerifyMs: verified.authVerifyMs,
      teacherApprovalMs: 0,
    };
    next();
  }

  /**
   * Kiểm tra quyền sở hữu classId / ownerUid ở backend:
   * Đảm bảo giáo viên A tuyệt đối không thể gửi classId hoặc ownerUid thuộc giáo viên B.
   */
  async function verifyTeacherClassOwnership(
    authUser: NonNullable<AuthenticatedRequest['authUser']>,
    classId?: string,
    requestedOwnerUid?: string
  ): Promise<{ ok: true } | { ok: false; status: number; code: string; error: string }> {
    const cleanRequestedOwner = typeof requestedOwnerUid === 'string' ? requestedOwnerUid.trim() : '';
    if (cleanRequestedOwner && cleanRequestedOwner !== authUser.uid) {
      return {
        ok: false,
        status: 403,
        code: 'CLASS_ACCESS_DENIED',
        error: 'Bạn không có quyền truy cập không gian lớp học của giáo viên khác.',
      };
    }

    const cleanClassId = typeof classId === 'string' ? classId.trim() : '';
    if (!cleanClassId) {
      return { ok: true };
    }
    if (!SAFE_DOC_ID_REGEX.test(cleanClassId)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_CLASS_ID',
        error: 'Mã không gian lớp học (classId) không hợp lệ.',
      };
    }

    const baseUrl = getFirestoreDocumentsBaseUrl();
    const savedUrl = `${baseUrl}/users/${encodeURIComponent(authUser.uid)}/saved_workspaces/${encodeURIComponent(
      cleanClassId
    )}`;
    const activeUrl = `${baseUrl}/users/${encodeURIComponent(authUser.uid)}/class_configs/active_workspace`;

    try {
      const [savedResp, activeResp] = await Promise.all([
        fetchWithTimeout(
          savedUrl,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${authUser.token}`, Accept: 'application/json' },
          },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        ),
        fetchWithTimeout(
          activeUrl,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${authUser.token}`, Accept: 'application/json' },
          },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        ),
      ]);

      if (savedResp.ok) {
        const savedDoc = (await savedResp.json().catch(() => ({}))) as {
          fields?: { ownerUid?: { stringValue?: string } };
        };
        if ((savedDoc.fields?.ownerUid?.stringValue || '') === authUser.uid) {
          return { ok: true };
        }
      }

      if (activeResp.ok) {
        const activeDoc = (await activeResp.json().catch(() => ({}))) as {
          fields?: {
            ownerUid?: { stringValue?: string };
            schoolName?: { stringValue?: string };
            className?: { stringValue?: string };
            schoolYear?: { stringValue?: string };
          };
        };
        const f = activeDoc.fields || {};
        if (f.ownerUid?.stringValue === authUser.uid) {
          const safeSchool = normalizeSlugServer(f.schoolName?.stringValue || '', 'school');
          const safeClass = normalizeSlugServer(f.className?.stringValue || '', 'class');
          const safeYear = normalizeSlugServer(f.schoolYear?.stringValue || '', 'year');
          const activeSlug = `${safeSchool}_${safeClass}_${safeYear}`.slice(0, 120);
          if (activeSlug === cleanClassId) {
            return { ok: true };
          }
        }
      }

      return {
        ok: false,
        status: 403,
        code: 'CLASS_ACCESS_DENIED',
        error: 'Lớp học yêu cầu không thuộc quyền quản lý của tài khoản giáo viên hiện tại.',
      };
    } catch (error) {
      console.error('Class ownership verification error:', sanitizeForLog(error));
      return {
        ok: false,
        status: 503,
        code: 'CLASS_ACCESS_CHECK_FAILED',
        error: 'Không thể xác minh quyền truy cập lớp học lúc này. Vui lòng thử lại.',
      };
    }
  }

  /**
   * Resolve ONLY the currently authenticated, approved teacher's personal Gemini client.
   * NEVER falls back to process.env.GEMINI_API_KEY or any other teacher's API key.
   */
  async function resolveTeacherGeminiClient(
    authUser: NonNullable<AuthenticatedRequest['authUser']>
  ): Promise<
    | {
        ok: true;
        ai: GoogleGenAI;
        maskedHint: string;
        timing: { vaultFetchMs: number; vaultDecryptMs: number };
      }
    | {
        ok: false;
        status: number;
        code: string;
        error: string;
        timing: { vaultFetchMs: number; vaultDecryptMs: number };
      }
  > {
    let vaultFetchMs = 0;
    let vaultDecryptMs = 0;
    try {
      const fetchStartMs = Date.now();
      const vaultDoc = await getTeacherVaultDocRest(authUser.uid, authUser.token);
      vaultFetchMs = Date.now() - fetchStartMs;
      if (!vaultDoc) {
        return {
          ok: false,
          status: 428,
          code: 'GEMINI_KEY_NOT_CONNECTED',
          error:
            'Bạn chưa kết nối Gemini API key cá nhân. Các chức năng quản lý lớp vẫn hoạt động bình thường; hãy mở mục "Kết nối Gemini AI cá nhân" để kích hoạt trợ lý AI.',
          timing: { vaultFetchMs, vaultDecryptMs },
        };
      }

      const decryptStartMs = Date.now();
      const resolvedKey = await resolveAndMigrateTeacherApiKey(
        authUser.uid,
        authUser.token,
        vaultDoc
      );
      vaultDecryptMs = Date.now() - decryptStartMs;
      return {
        ok: true,
        ai: createGeminiClientWithPersonalKey(resolvedKey.apiKey),
        maskedHint: resolvedKey.record.maskedHint,
        timing: { vaultFetchMs, vaultDecryptMs },
      };
    } catch (err) {
      if (err instanceof VaultStorageError) {
        return {
          ok: false,
          status: err.httpStatus,
          code: err.code,
          error: err.message,
          timing: { vaultFetchMs, vaultDecryptMs },
        };
      }
      const message =
        err instanceof Error
          ? err.message
          : 'Không thể giải mã Gemini API key cá nhân. Vui lòng kết nối lại trong mục Gemini AI cá nhân.';
      return {
        ok: false,
        status: 428,
        code: 'GEMINI_KEY_RECONNECT_REQUIRED',
        error: message,
        timing: { vaultFetchMs, vaultDecryptMs },
      };
    }
  }

  // ============================================================================
  // AUTH VERIFICATION & PERSONAL GEMINI API KEY VAULT ENDPOINTS (Teacher Only)
  // ============================================================================
  const handleAuthVerify = async (req: AuthenticatedRequest, res: Response) => {
    const verified = await authenticateTeacherToken(req, res);
    if (!verified) return;

    let approved = verified.isAdmin;
    let approvalStatus = verified.isAdmin ? 'approved' : 'checking';

    if (!verified.isAdmin) {
      try {
        const approval = await checkTeacherApprovedViaFirestoreRest(verified.uid, verified.token);
        approved = approval.approved;
        approvalStatus = approval.status;
      } catch {
        approvalStatus = 'unknown';
      }
    }

    res.json({
      authenticated: true,
      approved,
      approvalStatus,
      uid: verified.uid,
      email: verified.email,
      isPrimaryAdmin: verified.isAdmin,
      isAdmin: verified.isAdmin,
      adminConfigured: verified.adminConfigured,
      configuredModel: resolveConfiguredGeminiModel(),
    });
  };
  app.get('/api/auth/verify', handleAuthVerify);
  app.post('/api/auth/verify', handleAuthVerify);

  const handleTeacherClassAccess = async (req: AuthenticatedRequest, res: Response) => {
    const classId = String(req.params.classId || '');
    const bodyOwnerUid =
      req.body && typeof req.body === 'object' && typeof (req.body as { ownerUid?: unknown }).ownerUid === 'string'
        ? String((req.body as { ownerUid?: string }).ownerUid)
        : undefined;
    const ownerUid = typeof req.query.ownerUid === 'string' ? req.query.ownerUid : bodyOwnerUid;
    const check = await verifyTeacherClassOwnership(req.authUser!, classId, ownerUid);
    if (!check.ok) {
      res.status(check.status).json({ ok: false, code: check.code, error: check.error });
      return;
    }
    res.json({ ok: true, uid: req.authUser!.uid, classId });
  };
  app.get('/api/teacher/classes/:classId/access', requireApprovedTeacher, handleTeacherClassAccess);
  app.post('/api/teacher/classes/:classId/access', requireApprovedTeacher, handleTeacherClassAccess);

  // ============================================================================
  // ADMIN TEACHER GOVERNANCE ENDPOINTS (Server-verified UID / admins/{uid} ONLY)
  // ============================================================================
  const handleAdminListTeachers = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      const baseUrl = getFirestoreDocumentsBaseUrl();
      const headers = {
        Authorization: `Bearer ${authUser.token}`,
        Accept: 'application/json',
      };

      const [reqResp, auditResp, metaResp] = await Promise.all([
        fetchWithTimeout(`${baseUrl}/teacher_access_requests?pageSize=200`, { method: 'GET', headers }, DEFAULT_FIRESTORE_REST_TIMEOUT_MS),
        fetchWithTimeout(`${baseUrl}/teacher_approval_audit_logs?pageSize=100`, { method: 'GET', headers }, 4_500).catch(() => null),
        fetchWithTimeout(`${baseUrl}/teacher_key_metadata?pageSize=200`, { method: 'GET', headers }, 4_500).catch(() => null),
      ]);

      if (!reqResp.ok) {
        res.status(reqResp.status === 403 ? 403 : 502).json({
          ok: false,
          code: 'ADMIN_TEACHERS_FETCH_FAILED',
          error: `Không thể tải danh sách yêu cầu giáo viên từ Firestore (HTTP ${reqResp.status}).`,
        });
        return;
      }

      type RestListDoc = {
        name?: string;
        fields?: Record<
          string,
          { stringValue?: string; booleanValue?: boolean; integerValue?: string; doubleValue?: number; timestampValue?: string }
        >;
      };

      const extractDocId = (name?: string) => (name ? name.split('/').pop() || '' : '');
      const strF = (d: RestListDoc, k: string) => d.fields?.[k]?.stringValue || '';
      const numF = (d: RestListDoc, k: string) => {
        const v = Number(d.fields?.[k]?.integerValue ?? d.fields?.[k]?.doubleValue ?? 0);
        return Number.isFinite(v) ? v : 0;
      };

      const reqPayload = (await reqResp.json().catch(() => ({}))) as { documents?: RestListDoc[] };
      const rank: Record<string, number> = { pending: 0, approved: 1, rejected: 2, revoked: 3 };
      const requests = (reqPayload.documents || [])
        .map((doc) => ({
          uid: strF(doc, 'uid') || extractDocId(doc.name),
          email: strF(doc, 'email'),
          displayName: strF(doc, 'displayName'),
          requestedSchool: strF(doc, 'requestedSchool'),
          requestedClass: strF(doc, 'requestedClass'),
          requestedSubject: strF(doc, 'requestedSubject'),
          requestedYear: strF(doc, 'requestedYear'),
          note: strF(doc, 'note'),
          status: (strF(doc, 'status') || 'pending') as 'pending' | 'approved' | 'rejected' | 'revoked',
          approvedBy: strF(doc, 'approvedBy'),
          reviewNote: strF(doc, 'reviewNote'),
          createdAt: doc.fields?.createdAt?.timestampValue || null,
          updatedAt: doc.fields?.updatedAt?.timestampValue || null,
        }))
        .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));

      const auditLogs: Array<{
        id: string;
        targetUid: string;
        targetEmail: string;
        targetDisplayName: string;
        previousStatus: string;
        nextStatus: string;
        reason: string;
        actorUid: string;
        actorEmail: string;
        timestampMs: number;
      }> = [];
      if (auditResp && auditResp.ok) {
        const auditPayload = (await auditResp.json().catch(() => ({}))) as { documents?: RestListDoc[] };
        for (const doc of auditPayload.documents || []) {
          auditLogs.push({
            id: extractDocId(doc.name),
            targetUid: strF(doc, 'targetUid'),
            targetEmail: strF(doc, 'targetEmail'),
            targetDisplayName: strF(doc, 'targetDisplayName'),
            previousStatus: strF(doc, 'previousStatus'),
            nextStatus: strF(doc, 'nextStatus'),
            reason: strF(doc, 'reason'),
            actorUid: strF(doc, 'actorUid'),
            actorEmail: strF(doc, 'actorEmail'),
            timestampMs: numF(doc, 'timestampMs'),
          });
        }
        auditLogs.sort((a, b) => b.timestampMs - a.timestampMs);
      }

      const keyStatusByUid: Record<string, PublicTeacherKeyMetadata> = {};
      if (metaResp && metaResp.ok) {
        const metaPayload = (await metaResp.json().catch(() => ({}))) as { documents?: RestListDoc[] };
        for (const doc of metaPayload.documents || []) {
          const uid = strF(doc, 'ownerUid') || extractDocId(doc.name);
          if (!uid) continue;
          const st = strF(doc, 'status');
          keyStatusByUid[uid] = {
            ownerUid: uid,
            connected: doc.fields?.connected?.booleanValue === true,
            status:
              st === 'connected' || st === 'needs_reconnect' ? st : 'not_connected',
            maskedHint: strF(doc, 'maskedHint'),
            lastVerifiedAtMs: numF(doc, 'lastVerifiedAtMs') || null,
            updatedAtMs: numF(doc, 'updatedAtMs') || null,
          };
        }
      }

      res.json({
        ok: true,
        requests,
        auditLogs: auditLogs.slice(0, 50),
        keyStatusByUid,
      });
    } catch (error) {
      console.error('Admin list teachers error:', sanitizeForLog(error));
      res.status(500).json({
        ok: false,
        code: 'ADMIN_TEACHERS_ERROR',
        error: 'Lỗi máy chủ khi tải dữ liệu Trung tâm Quản trị Giáo viên.',
      });
    }
  };
  app.get('/api/admin/teachers', requireAdmin, handleAdminListTeachers);
  app.post('/api/admin/teachers', requireAdmin, handleAdminListTeachers);

  app.post(
    '/api/admin/teachers/:targetUid/status',
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const authUser = req.authUser!;
        const targetUid = String(req.params.targetUid || '').trim();
        if (!SAFE_DOC_ID_REGEX.test(targetUid)) {
          res.status(400).json({
            ok: false,
            code: 'INVALID_TARGET_UID',
            error: 'Mã UID giáo viên cần cập nhật không hợp lệ.',
          });
          return;
        }

        const { status, reviewNote } = (req.body || {}) as {
          status?: string;
          reviewNote?: string;
        };
        if (status !== 'approved' && status !== 'rejected' && status !== 'revoked') {
          res.status(400).json({
            ok: false,
            code: 'INVALID_TEACHER_STATUS',
            error: 'Trạng thái phê duyệt chỉ chấp nhận: approved, rejected hoặc revoked.',
          });
          return;
        }

        const cleanNote = String(reviewNote || '').trim().slice(0, 400);
        const finalNote =
          cleanNote ||
          (status === 'approved'
            ? 'Đã được quản trị viên phê duyệt quyền Giáo viên.'
            : status === 'rejected'
              ? 'Yêu cầu cấp quyền chưa được phê duyệt.'
              : 'Tài khoản đã được tạm khóa bởi quản trị viên.');

        const baseUrl = getFirestoreDocumentsBaseUrl();
        const reqUrl = `${baseUrl}/teacher_access_requests/${encodeURIComponent(targetUid)}`;
        const existingResp = await fetchWithTimeout(
          reqUrl,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${authUser.token}`,
              Accept: 'application/json',
            },
          },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        );

        if (existingResp.status === 404) {
          res.status(404).json({
            ok: false,
            code: 'TEACHER_REQUEST_NOT_FOUND',
            error: 'Không tìm thấy yêu cầu cấp quyền của tài khoản giáo viên này.',
          });
          return;
        }
        if (!existingResp.ok) {
          res.status(existingResp.status === 403 ? 403 : 502).json({
            ok: false,
            code: 'TEACHER_REQUEST_READ_FAILED',
            error: `Không thể đọc hồ sơ yêu cầu giáo viên (HTTP ${existingResp.status}).`,
          });
          return;
        }

        const existingDoc = (await existingResp.json()) as {
          fields?: Record<string, Record<string, unknown>>;
        };
        const existingFields = existingDoc.fields || {};
        const previousStatus = String(existingFields.status?.stringValue || 'pending');
        const targetEmail = String(existingFields.email?.stringValue || '');
        const targetDisplayName = String(existingFields.displayName?.stringValue || '');

        const updatedFields: Record<string, unknown> = {
          ...existingFields,
          status: { stringValue: status },
          approvedBy: { stringValue: (authUser.email || authUser.uid).slice(0, 200) },
          reviewNote: { stringValue: finalNote },
        };
        delete updatedFields.updatedAt;

        const commitUrl = `${baseUrl}:commit`;
        const updateResp = await fetchWithTimeout(
          commitUrl,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${authUser.token}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              writes: [
                {
                  update: {
                    name: getFirestoreDocumentResourceName(`teacher_access_requests/${targetUid}`),
                    fields: updatedFields,
                  },
                  updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
                  currentDocument: { exists: true },
                },
              ],
            }),
          },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        );

        if (!updateResp.ok) {
          res.status(updateResp.status === 403 ? 403 : 502).json({
            ok: false,
            code: 'TEACHER_STATUS_UPDATE_FAILED',
            error: `Không thể cập nhật trạng thái giáo viên trên Firestore (HTTP ${updateResp.status}).`,
          });
          return;
        }

        // Ghi nhật ký phê duyệt bất biến (best-effort để không làm gián đoạn nếu rules log chưa triển khai)
        const nowMs = Date.now();
        const auditId = `audit_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;
        const auditEntry = {
          id: auditId,
          targetUid,
          targetEmail,
          targetDisplayName,
          previousStatus,
          nextStatus: status,
          reason: finalNote,
          actorUid: authUser.uid,
          actorEmail: authUser.email,
          timestampMs: nowMs,
        };
        let auditLogged = false;
        try {
          const auditResp = await fetchWithTimeout(
            commitUrl,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${authUser.token}`,
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                writes: [
                  {
                    update: {
                      name: getFirestoreDocumentResourceName(`teacher_approval_audit_logs/${auditId}`),
                      fields: {
                        targetUid: { stringValue: targetUid },
                        targetEmail: { stringValue: targetEmail.slice(0, 200) },
                        targetDisplayName: { stringValue: targetDisplayName.slice(0, 150) },
                        previousStatus: { stringValue: previousStatus.slice(0, 30) },
                        nextStatus: { stringValue: status },
                        reason: { stringValue: finalNote.slice(0, 400) },
                        actorUid: { stringValue: authUser.uid },
                        actorEmail: { stringValue: authUser.email.slice(0, 200) },
                        timestampMs: { integerValue: String(nowMs) },
                      },
                    },
                    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
                    currentDocument: { exists: false },
                  },
                ],
              }),
            },
            3_500
          );
          auditLogged = auditResp.ok;
        } catch {
          auditLogged = false;
        }

        res.json({
          ok: true,
          uid: targetUid,
          previousStatus,
          status,
          reviewNote: finalNote,
          auditLogged,
          auditEntry,
        });
      } catch (error) {
        console.error('Admin update teacher status error:', sanitizeForLog(error));
        res.status(500).json({
          ok: false,
          code: 'ADMIN_UPDATE_STATUS_ERROR',
          error: 'Lỗi máy chủ khi cập nhật quyền giáo viên.',
        });
      }
    }
  );

  const handleTeacherGeminiKeyStatus = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const authUser = req.authUser!;
      let vaultDoc = await getTeacherVaultDocRest(authUser.uid, authUser.token);
      if (
        vaultDoc &&
        vaultDoc.keyVersion === 'v1-fallback' &&
        isUsingDedicatedVaultSecret() &&
        !isVercelPreviewRuntime()
      ) {
        try {
          const migrated = await resolveAndMigrateTeacherApiKey(
            authUser.uid,
            authUser.token,
            vaultDoc
          );
          vaultDoc = migrated.record;
        } catch {
          // Không tự ý xóa bản ghi cũ; để buildPublicVaultStatus báo trạng thái chính xác
        }
      }
      res.json(buildPublicVaultStatus(vaultDoc, authUser.uid));
    } catch (error) {
      if (error instanceof VaultStorageError) {
        console.error('Gemini key status storage error:', error.code);
        res.status(error.httpStatus).json({
          error: error.message,
          code: error.code,
        });
        return;
      }
      console.error('Gemini key status error:', sanitizeForLog(error));
      res.status(500).json({
        error: 'Không thể kiểm tra trạng thái kết nối Gemini API key cá nhân.',
        code: 'BACKEND_ERROR',
      });
    }
  };
  app.get('/api/teacher/gemini-key/status', requireApprovedTeacher, handleTeacherGeminiKeyStatus);
  app.post('/api/teacher/gemini-key/status', requireApprovedTeacher, handleTeacherGeminiKeyStatus);

  app.post(
    '/api/teacher/gemini-key/models',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const disconnect = createResponseDisconnectController(res);
      try {
        const authUser = req.authUser!;
        const body = (req.body || {}) as {
          apiKey?: string;
          apiKeyEncoded?: string;
          useSaved?: boolean;
        };
        const apiKey = extractIncomingApiKey(body);

        let keyToUse = '';
        if (body.useSaved === true && (!apiKey || !apiKey.trim())) {
          const vaultDoc = await getTeacherVaultDocRest(authUser.uid, authUser.token);
          if (!vaultDoc) {
            res.status(400).json({
              ok: false,
              code: 'GEMINI_KEY_NOT_CONNECTED',
              error: 'Bạn chưa lưu Gemini API key cá nhân nào.',
            });
            return;
          }
          const resolvedKey = await resolveAndMigrateTeacherApiKey(
            authUser.uid,
            authUser.token,
            vaultDoc
          );
          keyToUse = resolvedKey.apiKey;
        } else {
          const formatCheck = validatePersonalGeminiApiKeyFormat(apiKey);
          if (!formatCheck.valid) {
            res.status(400).json({
              ok: false,
              code: formatCheck.code || 'API_KEY_INVALID',
              error: formatCheck.error,
            });
            return;
          }
          keyToUse = formatCheck.cleaned;
        }

        const ai = createGeminiClientWithPersonalKey(keyToUse);
        const discovered = await listAccessibleGeminiModels(ai, {
          timeoutMs: 10_000,
          parentSignal: disconnect.signal,
        });

        if (!res.headersSent) {
          res.json({
            ok: true,
            configuredModel: resolveConfiguredGeminiModel(),
            models: discovered.compatibleModels,
          });
        }
      } catch (error) {
        if (error instanceof VaultStorageError) {
          if (!res.headersSent) {
            res.status(error.httpStatus).json({
              ok: false,
              code: error.code,
              error: error.message,
            });
          }
          return;
        }
        const classified = classifyGeminiApiError(error, 'verify');
        console.error('Gemini list models error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({
            ok: false,
            code: classified.code,
            error: classified.message,
          });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/teacher/gemini-key/test',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };

      try {
        const authUser = req.authUser!;
        const body = (req.body || {}) as {
          apiKey?: string;
          apiKeyEncoded?: string;
          useSaved?: boolean;
          model?: string;
        };
        const apiKey = extractIncomingApiKey(body);
        const { useSaved, model: requestedModel } = body;
        const effectiveModel = resolveEffectiveGeminiModel(requestedModel);

        let keyToTest = '';
        if (useSaved === true && (!apiKey || !apiKey.trim())) {
          const fetchStartMs = Date.now();
          const vaultDoc = await getTeacherVaultDocRest(authUser.uid, authUser.token);
          vaultFetchMs = Date.now() - fetchStartMs;
          if (!vaultDoc) {
            res.status(400).json({
              ok: false,
              valid: false,
              code: 'GEMINI_KEY_NOT_CONNECTED',
              error: 'Bạn chưa lưu Gemini API key cá nhân nào để kiểm tra.',
            });
            return;
          }
          const decryptStartMs = Date.now();
          const resolvedKey = await resolveAndMigrateTeacherApiKey(
            authUser.uid,
            authUser.token,
            vaultDoc
          );
          vaultDecryptMs = Date.now() - decryptStartMs;
          keyToTest = resolvedKey.apiKey;
        } else {
          const formatCheck = validatePersonalGeminiApiKeyFormat(apiKey);
          if (!formatCheck.valid) {
            res.status(400).json({
              ok: false,
              valid: false,
              code: formatCheck.code || 'API_KEY_INVALID',
              error: formatCheck.error,
            });
            return;
          }
          keyToTest = formatCheck.cleaned;
        }

        const result = await verifyPersonalGeminiApiKeyLive(keyToTest, {
          model: requestedModel,
          parentSignal: disconnect.signal,
          onTelemetry: (t) => {
            telemetryRef.current = t;
          },
        });
        logGeminiStageTiming({
          route: '/api/teacher/gemini-key/test',
          outcome: result.valid ? 'ok' : result.code,
          httpStatus: result.status,
          model: telemetryRef.current?.model ?? result.model ?? effectiveModel,
          thinkingLevel: 'LOW',
          attempts: telemetryRef.current?.attempts ?? 1,
          budgetMs: telemetryRef.current?.budgetMs ?? 20_000,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });

        if (!result.valid) {
          if (!res.headersSent) {
            res.status(result.status).json({
              ok: false,
              valid: false,
              keyAuthenticated: Boolean(result.keyAuthenticated),
              code: result.code,
              error: result.message,
              configuredModel: result.model || effectiveModel,
              availableModels: result.availableModels || [],
            });
          }
          return;
        }

        if (!res.headersSent) {
          res.json({
            ok: true,
            valid: true,
            keyAuthenticated: true,
            code: 'OK',
            message: result.message,
            maskedHint: maskApiKeyHint(keyToTest),
            configuredModel: result.model || effectiveModel,
            availableModels: result.availableModels || [],
          });
        }
      } catch (error) {
        if (error instanceof VaultStorageError) {
          console.error('Gemini key test storage error:', error.code);
          if (!res.headersSent) {
            res.status(error.httpStatus).json({
              ok: false,
              valid: false,
              code: error.code,
              error: error.message,
            });
          }
          return;
        }
        console.error('Gemini key test error:', sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(500).json({
            ok: false,
            valid: false,
            code: 'BACKEND_ERROR',
            error: 'Lỗi máy chủ khi kiểm tra kết nối Gemini API key. Vui lòng thử lại.',
          });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/teacher/gemini-key/save',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      try {
        const authUser = req.authUser!;
        const body = (req.body || {}) as {
          apiKey?: string;
          apiKeyEncoded?: string;
          model?: string;
        };
        const apiKey = extractIncomingApiKey(body);
        const effectiveModel = resolveEffectiveGeminiModel(body.model);

        if (isProductionRuntime() && !isUsingDedicatedVaultSecret()) {
          res.status(503).json({
            ok: false,
            code: 'CONFIGURATION_ERROR',
            error:
              'Môi trường vận hành chính thức (production/Vercel) yêu cầu quản trị viên cấu hình biến bí mật API_KEY_ENCRYPTION_SECRET trong Environment Variables / Secrets trước khi lưu Gemini API key cá nhân.',
          });
          return;
        }

        const formatCheck = validatePersonalGeminiApiKeyFormat(apiKey);
        if (!formatCheck.valid) {
          res.status(400).json({
            ok: false,
            code: formatCheck.code || 'API_KEY_INVALID',
            error: formatCheck.error,
          });
          return;
        }

        // Xác thực trực tiếp Gemini API key cá nhân với Google trước khi mã hóa và lưu vào kho bảo mật.
        // Nếu khóa mới không hợp lệ, bản mã hóa khóa cũ (nếu có) trên Firestore được giữ nguyên 100%.
        const verification = await verifyPersonalGeminiApiKeyLive(formatCheck.cleaned, {
          model: body.model,
        });
        if (!verification.valid) {
          res.status(verification.status).json({
            ok: false,
            keyAuthenticated: Boolean(verification.keyAuthenticated),
            code: verification.code,
            error: verification.message,
            configuredModel: verification.model || effectiveModel,
            availableModels: verification.availableModels || [],
          });
          return;
        }

        const nowMs = Date.now();
        const encryptedEnvelope = encryptPersonalApiKey(authUser.uid, formatCheck.cleaned, nowMs);
        await upsertTeacherVaultDocRest(authUser.uid, authUser.token, encryptedEnvelope);
        await syncTeacherKeyMetadataBestEffort(authUser.uid, authUser.token, {
          connected: true,
          status: 'connected',
          maskedHint: encryptedEnvelope.maskedHint,
          lastVerifiedAtMs: encryptedEnvelope.lastVerifiedAtMs,
          updatedAtMs: encryptedEnvelope.updatedAtMs,
        });

        // Tuyệt đối không trả khóa gốc hoặc bản mã hóa về trình duyệt
        res.json({
          ok: true,
          connected: true,
          status: 'connected',
          maskedHint: encryptedEnvelope.maskedHint,
          lastVerifiedAtMs: encryptedEnvelope.lastVerifiedAtMs,
          updatedAtMs: encryptedEnvelope.updatedAtMs,
          usingDedicatedVaultSecret: isUsingDedicatedVaultSecret(),
          encryptionKeyVersion: encryptedEnvelope.keyVersion,
          isProduction: isProductionRuntime(),
          configuredModel: verification.model || effectiveModel,
          availableModels: verification.availableModels || [],
          message:
            'Gemini API key cá nhân đã được xác thực và lưu an toàn. Thầy/cô có thể sử dụng các chức năng trợ lý AI.',
        });
      } catch (error) {
        if (error instanceof VaultStorageError) {
          console.error('Gemini key save storage error:', error.code);
          res.status(error.httpStatus).json({
            ok: false,
            code: error.code,
            error: error.message,
          });
          return;
        }
        console.error('Gemini key save error:', sanitizeForLog(error));
        res.status(500).json({
          ok: false,
          code: 'BACKEND_ERROR',
          error: 'Lỗi máy chủ khi lưu Gemini API key cá nhân vào kho bảo mật.',
        });
      }
    }
  );

  const handleDeleteTeacherGeminiKey = async (req: AuthenticatedRequest, res: Response) => {
    if (
      req.method === 'POST' &&
      String((req.body as { __httpMethod?: unknown } | undefined)?.__httpMethod || '').toUpperCase() !== 'DELETE'
    ) {
      res.status(405).json({
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Phương thức không hợp lệ cho thao tác ngắt kết nối Gemini API key.',
      });
      return;
    }
    try {
      const authUser = req.authUser!;
      await deleteTeacherVaultDocRest(authUser.uid, authUser.token);
      await syncTeacherKeyMetadataBestEffort(authUser.uid, authUser.token, {
        connected: false,
        status: 'not_connected',
        maskedHint: '',
        lastVerifiedAtMs: null,
        updatedAtMs: Date.now(),
      });
      res.json({
        ok: true,
        connected: false,
        status: 'not_connected',
        maskedHint: '',
        lastVerifiedAtMs: null,
        updatedAtMs: null,
        usingDedicatedVaultSecret: isUsingDedicatedVaultSecret(),
        encryptionKeyVersion: null,
        isProduction: isProductionRuntime(),
        configuredModel: resolveConfiguredGeminiModel(),
        message: 'Đã ngắt kết nối và xóa Gemini API key cá nhân khỏi kho bảo mật.',
      });
    } catch (error) {
      if (error instanceof VaultStorageError) {
        console.error('Gemini key delete storage error:', error.code);
        res.status(error.httpStatus).json({
          ok: false,
          code: error.code,
          error: error.message,
        });
        return;
      }
      console.error('Gemini key delete error:', sanitizeForLog(error));
      res.status(500).json({
        ok: false,
        code: 'BACKEND_ERROR',
        error: 'Lỗi máy chủ khi ngắt kết nối Gemini API key.',
      });
    }
  };
  app.delete('/api/teacher/gemini-key', requireApprovedTeacher, handleDeleteTeacherGeminiKey);
  app.post('/api/teacher/gemini-key', requireApprovedTeacher, handleDeleteTeacherGeminiKey);

  // ============================================================================
  // CLASS OFFICER REAL AUTHENTICATION BACKEND (Zero IAM — Works on Starter & Blaze)
  // ============================================================================
  const OFFICER_RATE_LIMIT_MAX_ATTEMPTS = 5;
  const OFFICER_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
  const officerFailedLoginMap = new Map<string, { count: number; lockedUntilMs: number }>();

  function normalizeNicknameServer(raw: string): string {
    return String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[^a-z0-9._-]/g, '');
  }

  function nicknameToDocIdServer(nickname: string): string {
    return normalizeNicknameServer(nickname)
      .replace(/\./g, '__dot__')
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 120);
  }

  function buildOfficerAuthEmailServer(nicknameId: string, credentialVersion: number): string {
    const safeId = nicknameId.replace(/[^a-z0-9_-]/g, '_');
    if (credentialVersion <= 1) {
      return `${safeId}@${OFFICER_AUTH_DOMAIN}`;
    }
    return `${safeId}.v${credentialVersion}@${OFFICER_AUTH_DOMAIN}`;
  }

  function getClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
      return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || 'unknown';
  }

  async function fetchOfficerDirectoryDocRest(nicknameId: string): Promise<
    | { exists: false }
    | {
        exists: true;
        nickname: string;
        authEmail: string;
        active: boolean;
        teacherUid: string;
        workspaceId: string;
        credentialVersion: number;
      }
  > {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    const safeDocId = encodeURIComponent(nicknameId);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${dbId}/documents/officer_directory/${safeDocId}`;

    const resp = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      DEFAULT_FIRESTORE_REST_TIMEOUT_MS
    );

    if (resp.status === 404) {
      return { exists: false };
    }
    if (!resp.ok) {
      throw new Error(`Không thể tra cứu danh bạ cán bộ lớp (HTTP ${resp.status}).`);
    }

    const data = (await resp.json()) as {
      fields?: {
        nickname?: { stringValue?: string };
        authEmail?: { stringValue?: string };
        active?: { booleanValue?: boolean };
        teacherUid?: { stringValue?: string };
        workspaceId?: { stringValue?: string };
        credentialVersion?: { integerValue?: string; doubleValue?: number };
      };
    };

    const fields = data.fields || {};
    return {
      exists: true,
      nickname: fields.nickname?.stringValue || nicknameId,
      authEmail: fields.authEmail?.stringValue || '',
      active: fields.active?.booleanValue === true,
      teacherUid: fields.teacherUid?.stringValue || '',
      workspaceId: fields.workspaceId?.stringValue || '',
      credentialVersion: Number(
        fields.credentialVersion?.integerValue ?? fields.credentialVersion?.doubleValue ?? 1
      ),
    };
  }

  // 1. Kiểm tra trực tiếp xem phương thức Email/Password trên Firebase Auth đã được bật chưa (chỉ GVCN)
  const handleOfficerAuthHealth = async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const apiKey = firebaseConfig.apiKey;
      const probeResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: `healthcheck_${Date.now()}@${OFFICER_AUTH_DOMAIN}`,
            password: 'DiagnosticProbePassword99!',
            returnSecureToken: true,
          }),
        }
      );
      const probeJson = (await probeResp.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      const errMsg = String(probeJson?.error?.message || '');
      const emailPasswordEnabled =
        !errMsg.includes('PASSWORD_LOGIN_DISABLED') && !errMsg.includes('OPERATION_NOT_ALLOWED');

      res.json({
        emailPasswordEnabled,
        rawStatus: emailPasswordEnabled ? 'ENABLED' : errMsg || 'PASSWORD_LOGIN_DISABLED',
        projectId: firebaseConfig.projectId,
        consoleProvidersUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
      });
    } catch (error) {
      console.error('Officer auth-health check error:', sanitizeForLog(error));
      res.status(500).json({
        emailPasswordEnabled: false,
        rawStatus: 'CHECK_ERROR',
        projectId: firebaseConfig.projectId,
        consoleProvidersUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
      });
    }
  };
  app.get('/api/officer/auth-health', requireApprovedTeacher, handleOfficerAuthHealth);
  app.post('/api/officer/auth-health', requireApprovedTeacher, handleOfficerAuthHealth);

  // 2. Tạo tài khoản Firebase Auth thật cho Cán bộ lớp thông qua backend được bảo vệ
  app.post(
    '/api/officer/provision',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { nickname, password, mode, credentialVersion } = req.body as {
          nickname?: string;
          password?: string;
          mode?: 'create' | 'reset';
          credentialVersion?: number;
        };

        const normalized = normalizeNicknameServer(nickname || '');
        if (normalized.length < 3 || normalized.length > 60) {
          res.status(400).json({
            code: 'INVALID_NICKNAME',
            error:
              'Nickname không hợp lệ (cần 3–60 ký tự chữ thường, số, dấu chấm hoặc gạch dưới).',
          });
          return;
        }

        if (!password || typeof password !== 'string' || password.length < 8) {
          res.status(400).json({
            code: 'WEAK_PASSWORD',
            error: 'Mật khẩu cán bộ lớp phải có tối thiểu 8 ký tự.',
          });
          return;
        }

        const version = Math.max(1, Math.min(100, Math.floor(Number(credentialVersion) || 1)));
        const nicknameId = nicknameToDocIdServer(normalized);

        if (mode !== 'reset') {
          const existingDir = await fetchOfficerDirectoryDocRest(nicknameId);
          if (existingDir.exists) {
            res.status(409).json({
              code: 'NICKNAME_EXISTS',
              error: `Nickname "${normalized}" đã tồn tại trên hệ thống. Vui lòng chọn Nickname khác.`,
            });
            return;
          }
        }

        const authEmail = buildOfficerAuthEmailServer(nicknameId, version);
        const signUpResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: authEmail,
              password,
              returnSecureToken: true,
            }),
          }
        );

        const signUpJson = (await signUpResp.json().catch(() => ({}))) as {
          localId?: string;
          error?: { message?: string };
        };

        if (!signUpResp.ok || !signUpJson.localId) {
          const errCode = String(signUpJson?.error?.message || '');
          if (
            errCode.includes('OPERATION_NOT_ALLOWED') ||
            errCode.includes('PASSWORD_LOGIN_DISABLED')
          ) {
            res.status(503).json({
              code: 'PASSWORD_LOGIN_DISABLED',
              error:
                'Phương thức đăng nhập Email/Password chưa được bật trên Firebase Console của dự án. Vui lòng mở Firebase Console → Authentication → Sign-in method → bật Email/Password rồi bấm Save.',
              consoleProvidersUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
            });
            return;
          }
          if (errCode.includes('EMAIL_EXISTS')) {
            res.status(409).json({
              code: 'EMAIL_EXISTS',
              error: `Định danh xác thực cho "${normalized}" (v${version}) đã tồn tại trên Firebase Auth. Hãy tăng phiên bản hoặc chọn nickname khác.`,
            });
            return;
          }
          if (errCode.includes('WEAK_PASSWORD')) {
            res.status(400).json({
              code: 'WEAK_PASSWORD',
              error:
                'Mật khẩu chưa đủ mạnh theo tiêu chuẩn Firebase Authentication (tối thiểu 8 ký tự).',
            });
            return;
          }
          res.status(500).json({
            code: 'PROVISION_FAILED',
            error: `Không thể tạo tài khoản Firebase Auth (${errCode || `HTTP ${signUpResp.status}`}).`,
          });
          return;
        }

        res.json({
          ok: true,
          officerUid: signUpJson.localId,
          authEmail,
          nickname: normalized,
          nicknameId,
          credentialVersion: version,
        });
      } catch (error) {
        console.error('Officer provision error:', sanitizeForLog(error));
        res.status(500).json({
          code: 'PROVISION_ERROR',
          error:
            error instanceof Error
              ? error.message
              : 'Lỗi máy chủ khi khởi tạo tài khoản cán bộ lớp.',
        });
      }
    }
  );

  // 3. Xác thực Nickname + Mật khẩu Cán bộ lớp có chống dò mật khẩu
  app.post('/api/officer/login', async (req: Request, res: Response) => {
    try {
      const { nickname, password } = req.body as { nickname?: string; password?: string };
      const normalized = normalizeNicknameServer(nickname || '');
      if (normalized.length < 3) {
        res.status(400).json({
          code: 'INVALID_NICKNAME',
          error: 'Nickname không hợp lệ (cần tối thiểu 3 ký tự, ví dụ: 12d6.lt).',
        });
        return;
      }
      if (!password || typeof password !== 'string') {
        res.status(400).json({
          code: 'MISSING_PASSWORD',
          error: 'Vui lòng nhập mật khẩu do GVCN cấp.',
        });
        return;
      }

      const rateKey = `${getClientIp(req)}::${normalized}`;
      const now = Date.now();
      const rateState = officerFailedLoginMap.get(rateKey);
      if (rateState && rateState.lockedUntilMs > now) {
        const minutesLeft = Math.max(1, Math.ceil((rateState.lockedUntilMs - now) / 60000));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error: `Bạn đã nhập sai mật khẩu quá ${OFFICER_RATE_LIMIT_MAX_ATTEMPTS} lần. Vui lòng thử lại sau ${minutesLeft} phút hoặc nhờ GVCN đặt lại mật khẩu.`,
        });
        return;
      }

      const nicknameId = nicknameToDocIdServer(normalized);
      const dirDoc = await fetchOfficerDirectoryDocRest(nicknameId);

      if (!dirDoc.exists) {
        res.status(404).json({
          code: 'ACCOUNT_NOT_FOUND',
          error: `Tài khoản cán bộ lớp "${normalized}" chưa được tạo trên hệ thống. Vui lòng nhờ GVCN đăng nhập Google vào mục "Hệ thống → Phân quyền 9 vị trí → Quản lý tài khoản Cán bộ lớp" để cấp tài khoản chính thức.`,
        });
        return;
      }

      if (!dirDoc.active || !dirDoc.authEmail) {
        res.status(403).json({
          code: 'ACCOUNT_LOCKED',
          error: `Tài khoản cán bộ lớp "${normalized}" hiện đang bị khóa hoặc đã được GVCN thu hồi quyền.`,
        });
        return;
      }

      const verifyResp = await fetchWithTimeout(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: dirDoc.authEmail,
            password,
            returnSecureToken: true,
          }),
        },
        8_000
      );

      const verifyJson = (await verifyResp.json().catch(() => ({}))) as {
        localId?: string;
        idToken?: string;
        error?: { message?: string };
      };

      if (!verifyResp.ok || !verifyJson.localId || !verifyJson.idToken) {
        const errCode = String(verifyJson?.error?.message || '');
        if (
          errCode.includes('PASSWORD_LOGIN_DISABLED') ||
          errCode.includes('OPERATION_NOT_ALLOWED')
        ) {
          res.status(503).json({
            code: 'PASSWORD_LOGIN_DISABLED',
            error:
              'Phương thức đăng nhập Email/Password hiện đang tắt trên Firebase Authentication của dự án. Vui lòng báo GVCN bật Email/Password trong Firebase Console → Authentication → Sign-in method.',
          });
          return;
        }

        if (errCode.includes('USER_DISABLED')) {
          res.status(403).json({
            code: 'ACCOUNT_LOCKED',
            error: `Tài khoản "${normalized}" đã bị vô hiệu hóa trên Firebase Authentication.`,
          });
          return;
        }

        const prevCount = rateState && rateState.lockedUntilMs <= now ? rateState.count : 0;
        const nextCount = prevCount + 1;
        if (nextCount >= OFFICER_RATE_LIMIT_MAX_ATTEMPTS) {
          officerFailedLoginMap.set(rateKey, {
            count: nextCount,
            lockedUntilMs: now + OFFICER_RATE_LIMIT_WINDOW_MS,
          });
          res.status(429).json({
            code: 'RATE_LIMITED',
            error: `Bạn đã nhập sai mật khẩu ${OFFICER_RATE_LIMIT_MAX_ATTEMPTS} lần liên tiếp. Tài khoản tạm khóa đăng nhập 15 phút để bảo mật.`,
          });
          return;
        }

        officerFailedLoginMap.set(rateKey, { count: nextCount, lockedUntilMs: 0 });
        const remaining = OFFICER_RATE_LIMIT_MAX_ATTEMPTS - nextCount;
        res.status(401).json({
          code: 'INVALID_PASSWORD',
          error: `Mật khẩu của tài khoản "${normalized}" chưa chính xác (còn ${remaining} lần thử). Nếu quên mật khẩu, hãy nhờ GVCN đặt lại.`,
        });
        return;
      }

      const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
      const memUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${dbId}/documents/officer_memberships/${encodeURIComponent(verifyJson.localId)}`;
      const memResp = await fetchWithTimeout(
        memUrl,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${verifyJson.idToken}`,
            Accept: 'application/json',
          },
        },
        DEFAULT_FIRESTORE_REST_TIMEOUT_MS
      );

      if (memResp.status === 404) {
        res.status(403).json({
          code: 'MEMBERSHIP_NOT_FOUND',
          error: `Tài khoản "${normalized}" chưa có hồ sơ phân quyền hợp lệ trong lớp hoặc đã bị thu hồi. Vui lòng liên hệ GVCN kiểm tra.`,
        });
        return;
      }
      if (!memResp.ok) {
        res.status(403).json({
          code: 'MEMBERSHIP_DENIED',
          error: `Không thể xác minh phân quyền lớp cho tài khoản "${normalized}" (HTTP ${memResp.status}).`,
        });
        return;
      }

      const memData = (await memResp.json()) as {
        fields?: {
          active?: { booleanValue?: boolean };
          permissionStatus?: { stringValue?: string };
          securityLockReason?: { stringValue?: string };
          teacherUid?: { stringValue?: string };
          workspaceId?: { stringValue?: string };
          studentCode?: { stringValue?: string };
          studentName?: { stringValue?: string };
          className?: { stringValue?: string };
          assignedTeam?: { integerValue?: string; doubleValue?: number };
          roles?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
        };
      };
      const mf = memData.fields || {};
      const memActive = mf.active?.booleanValue === true;
      const memPermStatus = mf.permissionStatus?.stringValue || '';
      const memLockReason = mf.securityLockReason?.stringValue || '';
      const memTeacherUid = mf.teacherUid?.stringValue || '';
      const memWorkspaceId = mf.workspaceId?.stringValue || '';
      const memRoles = (mf.roles?.arrayValue?.values || [])
        .map((v) => v.stringValue || '')
        .filter(Boolean);

      if (
        !memActive ||
        memPermStatus === 'revoked' ||
        memPermStatus === 'locked' ||
        memRoles.length === 0
      ) {
        res.status(403).json({
          code: 'MEMBERSHIP_REVOKED',
          error: memLockReason
            ? `Tài khoản "${normalized}" đang bị khóa bảo mật (${memLockReason}). Vui lòng liên hệ GVCN.`
            : `Quyền Cán bộ lớp của tài khoản "${normalized}" hiện đang tạm khóa, chờ kích hoạt hoặc đã bị GVCN thu hồi.`,
        });
        return;
      }

      if (memTeacherUid !== dirDoc.teacherUid || memWorkspaceId !== dirDoc.workspaceId) {
        res.status(403).json({
          code: 'WORKSPACE_MISMATCH',
          error: `Phát hiện sai lệch liên kết lớp học cho tài khoản "${normalized}". Vui lòng báo GVCN rà soát lại.`,
        });
        return;
      }

      officerFailedLoginMap.delete(rateKey);
      res.json({
        ok: true,
        nickname: dirDoc.nickname,
        authEmail: dirDoc.authEmail,
        officerUid: verifyJson.localId,
        roles: memRoles,
        assignedTeam: Number(mf.assignedTeam?.integerValue ?? mf.assignedTeam?.doubleValue ?? 0),
        studentCode: mf.studentCode?.stringValue || '',
        studentName: mf.studentName?.stringValue || '',
        className: mf.className?.stringValue || '',
      });
    } catch (error) {
      console.error('Officer login route error:', sanitizeForLog(error));
      res.status(500).json({
        code: 'LOGIN_ERROR',
        error:
          error instanceof Error ? error.message : 'Lỗi máy chủ khi xác thực Cán bộ lớp.',
      });
    }
  });

  // 4. Backend kiểm tra điều kiện kích hoạt quyền cán bộ lớp (chỉ GVCN sở hữu lớp)
  app.post(
    '/api/officer/verify-activation',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      try {
        const authUser = req.authUser!;
        const {
          workspaceId,
          roleId,
          studentId,
          accountDocId,
          officerUid,
          nicknameId,
          securityLockVerifiedByGvcn,
        } = req.body as {
          workspaceId?: string;
          roleId?: string;
          studentId?: string;
          accountDocId?: string;
          officerUid?: string;
          nicknameId?: string;
          securityLockVerifiedByGvcn?: boolean;
        };

        if (!workspaceId || !roleId || !studentId || !accountDocId || !officerUid || !nicknameId) {
          res.status(400).json({
            ok: false,
            eligible: false,
            blockingReason: 'Thiếu thông tin xác minh kích hoạt tài khoản cán bộ lớp.',
          });
          return;
        }

        const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
        const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${dbId}/documents`;
        const fetchDoc = async (docPath: string) => {
          const r = await fetch(`${baseUrl}/${docPath}`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${authUser.token}`,
              Accept: 'application/json',
            },
          });
          if (r.status === 404) return null;
          if (!r.ok) {
            throw new Error(`Firestore từ chối truy cập tài liệu "${docPath}" (HTTP ${r.status}).`);
          }
          return (await r.json()) as { fields?: Record<string, Record<string, unknown>> };
        };

        const wsPrefix = `users/${encodeURIComponent(authUser.uid)}/workspaces/${encodeURIComponent(workspaceId)}`;
        const [studentDoc, assignmentDoc, accountDoc, membershipDoc, dirDoc] = await Promise.all([
          fetchDoc(`${wsPrefix}/students/${encodeURIComponent(studentId)}`),
          fetchDoc(`${wsPrefix}/role_assignments/${encodeURIComponent(roleId)}`),
          fetchDoc(`${wsPrefix}/officer_accounts/${encodeURIComponent(accountDocId)}`),
          fetchDoc(`officer_memberships/${encodeURIComponent(officerUid)}`),
          fetchDoc(`officer_directory/${encodeURIComponent(nicknameId)}`),
        ]);

        const strVal = (
          docObj: { fields?: Record<string, Record<string, unknown>> } | null,
          key: string
        ) => String(docObj?.fields?.[key]?.stringValue || '').trim();
        const arrStr = (
          docObj: { fields?: Record<string, Record<string, unknown>> } | null,
          key: string
        ) => {
          const values = (
            docObj?.fields?.[key]?.arrayValue as
              | { values?: Array<{ stringValue?: string }> }
              | undefined
          )?.values;
          return (values || []).map((v) => String(v.stringValue || '')).filter(Boolean);
        };

        const stName = strVal(studentDoc, 'fullName');
        const stCode = strVal(studentDoc, 'code');
        const stMoet = strVal(studentDoc, 'moetCode') || (/^\d{10}$/.test(stCode) ? stCode : '');
        const stRoles = arrStr(studentDoc, 'roles');
        const stSingleRole = strVal(studentDoc, 'role');
        const assignStudentId = strVal(assignmentDoc, 'studentId');
        const accOfficerUid = strVal(accountDoc, 'officerUid');
        const accStudentId = strVal(accountDoc, 'studentId');
        const accStudentCode = strVal(accountDoc, 'studentCode');
        const accStudentName = strVal(accountDoc, 'studentName');
        const accLockReason = strVal(accountDoc, 'securityLockReason');
        const memLockReason = strVal(membershipDoc, 'securityLockReason');
        const memTeacherUid = strVal(membershipDoc, 'teacherUid');
        const memWorkspaceId = strVal(membershipDoc, 'workspaceId');
        const dirTeacherUid = strVal(dirDoc, 'teacherUid');
        const dirWorkspaceId = strVal(dirDoc, 'workspaceId');

        const lockReason = memLockReason || accLockReason;
        const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

        const check1 = Boolean(studentDoc && stName);
        const check2 = Boolean(
          studentDoc && (stMoet || stCode) && (!assignmentDoc || assignStudentId === studentId)
        );
        const check3 = Boolean(
          assignmentDoc &&
            assignStudentId === studentId &&
            (stRoles.includes(roleId) || stSingleRole === roleId)
        );
        const check4 = Boolean(
          accountDoc &&
            membershipDoc &&
            dirDoc &&
            accOfficerUid === officerUid &&
            memTeacherUid === authUser.uid &&
            memWorkspaceId === workspaceId &&
            dirTeacherUid === authUser.uid &&
            dirWorkspaceId === workspaceId &&
            (accStudentId === studentId ||
              accStudentCode === studentId ||
              accStudentCode === stCode) &&
            norm(accStudentName) === norm(stName)
        );
        const check5 = !lockReason || Boolean(securityLockVerifiedByGvcn);

        const checks = [
          {
            step: 1,
            label: 'Học sinh tồn tại trong danh sách lớp chính thức trên Firestore',
            passed: check1,
            detail: check1
              ? `Hồ sơ ${stName} tồn tại trên Firestore.`
              : 'Không tìm thấy hồ sơ học sinh trên Firestore.',
          },
          {
            step: 2,
            label: 'Mã MOET & StudentId khớp với phân công',
            passed: check2,
            detail: check2
              ? `StudentId ${studentId} • Mã MOET ${stMoet || stCode}`
              : 'Lệch StudentId hoặc thiếu Mã MOET trên Firestore.',
          },
          {
            step: 3,
            label: 'Học sinh giữ đúng chức vụ đã GVCN xác nhận duy nhất',
            passed: check3,
            detail: check3
              ? `Khớp bản ghi role_assignments/${roleId} và hồ sơ lớp.`
              : `Chưa có bản ghi phân công chính thức role_assignments/${roleId} khớp với học sinh này.`,
          },
          {
            step: 4,
            label: 'Firebase UID, danh bạ nickname và hồ sơ tài khoản liên kết đúng học sinh',
            passed: check4,
            detail: check4
              ? `UID ${officerUid.slice(0, 10)}… khớp tuyệt đối giữa officer_accounts, officer_memberships và officer_directory.`
              : 'Phát hiện sai lệch UID, mã học sinh, họ tên hoặc workspace giữa các bảng tài khoản.',
          },
          {
            step: 5,
            label: 'Không có khóa bảo mật chưa được GVCN xác minh',
            passed: check5,
            detail: !lockReason
              ? 'Tài khoản không có cờ khóa bảo mật.'
              : securityLockVerifiedByGvcn
                ? `GVCN đã xác minh lý do khóa ("${lockReason}").`
                : `Tài khoản đang có cờ khóa bảo mật: "${lockReason}".`,
          },
        ];

        const firstFailed = checks.find((c) => !c.passed);
        res.json({
          ok: true,
          eligible: !firstFailed,
          checks,
          blockingReason: firstFailed ? `Bước ${firstFailed.step}: ${firstFailed.detail}` : '',
        });
      } catch (error) {
        console.error('Officer verify-activation error:', sanitizeForLog(error));
        res.status(500).json({
          ok: false,
          eligible: false,
          blockingReason:
            error instanceof Error
              ? error.message
              : 'Lỗi máy chủ khi xác minh điều kiện kích hoạt.',
        });
      }
    }
  );

  // ============================================================================
  // SERVER-SIDE GEMINI API ROUTES (GVCN 360 AI PRO — Per-Teacher Personal Key Only)
  // ============================================================================
  app.post('/api/gemini/analyze', requireApprovedTeacher, async (req: AuthenticatedRequest, res) => {
    const timing = req.requestTiming ?? {
      requestStartedAtMs: Date.now(),
      authVerifyMs: 0,
      teacherApprovalMs: 0,
    };
    const disconnect = createResponseDisconnectController(res);
    let vaultFetchMs = 0;
    let vaultDecryptMs = 0;
    const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };
    let promptChars = 0;

    try {
      const resolved = await resolveTeacherGeminiClient(req.authUser!);
      vaultFetchMs = resolved.timing.vaultFetchMs;
      vaultDecryptMs = resolved.timing.vaultDecryptMs;
      if (!resolved.ok) {
        logGeminiStageTiming({
          route: '/api/gemini/analyze',
          outcome: resolved.code,
          httpStatus: resolved.status,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: 0,
          responseParseMs: 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });
        res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
        return;
      }

      const { prompt, classId, ownerUid, model, images, responseFormat } = req.body as {
        prompt?: string;
        classId?: string;
        ownerUid?: string;
        model?: string;
        images?: Array<{ mimeType?: unknown; data?: unknown }>;
        responseFormat?: 'json' | 'text';
      };
      if (classId || ownerUid) {
        const classCheck = await verifyTeacherClassOwnership(req.authUser!, classId, ownerUid);
        if (!classCheck.ok) {
          res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
          return;
        }
      }
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Thiếu nội dung dữ liệu đầu vào để phân tích.', code: 'GEMINI_INVALID_REQUEST' });
        return;
      }

      const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const MAX_IMAGES = 6;
      const MAX_IMAGE_BASE64_LEN = 5_500_000; // ~4MB decoded
      const validatedImageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];

      if (images !== undefined) {
        if (!Array.isArray(images) || images.length > MAX_IMAGES) {
          res.status(400).json({
            error: `Chỉ hỗ trợ tối đa ${MAX_IMAGES} ảnh mỗi lần quét.`,
            code: 'GEMINI_INVALID_REQUEST',
          });
          return;
        }
        for (const img of images) {
          const mimeType = typeof img?.mimeType === 'string' ? img.mimeType.trim().toLowerCase() : '';
          const rawData = typeof img?.data === 'string' ? img.data.trim().replace(/^data:[^;]+;base64,/i, '') : '';
          if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
            res.status(400).json({
              error: 'Định dạng ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG hoặc WebP.',
              code: 'GEMINI_INVALID_REQUEST',
            });
            return;
          }
          if (!rawData || rawData.length > MAX_IMAGE_BASE64_LEN || !/^[A-Za-z0-9+/=]+$/.test(rawData)) {
            res.status(400).json({
              error: 'Dữ liệu ảnh không hợp lệ hoặc vượt quá dung lượng cho phép (4MB/ảnh).',
              code: 'GEMINI_INVALID_REQUEST',
            });
            return;
          }
          validatedImageParts.push({ inlineData: { mimeType, data: rawData } });
        }
      }

      const safePrompt = redactSensitivePiiForAi(prompt);
      promptChars = safePrompt.length;
      const activeModel = resolveEffectiveGeminiModel(model);

      const contentsPayload =
        validatedImageParts.length > 0
          ? [{ text: safePrompt }, ...validatedImageParts]
          : safePrompt;

      const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);
      const response = await generateContentWithRetry(
        resolved.ai,
        {
          model: activeModel,
          contents: contentsPayload,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(responseFormat === 'json' ? { responseMimeType: 'application/json' } : {}),
            systemInstruction:
              validatedImageParts.length > 0
                ? 'Bạn là trợ lý OCR đọc danh sách học sinh từ ảnh chụp màn hình vnEdu hoặc ảnh danh sách giấy của Giáo viên Chủ nhiệm Việt Nam. Chỉ trích xuất thông tin nhìn thấy rõ trong ảnh, tuyệt đối không bịa thêm tên học sinh hoặc mã học sinh.'
                : 'Bạn là chuyên gia tư vấn sư phạm cho Giáo viên Chủ nhiệm THPT tại Việt Nam. Chỉ phân tích dựa trên dữ liệu đã xác nhận được cung cấp, tuyệt đối không bịa thêm số liệu và không tự ý kết luận xếp loại rèn luyện thay giáo viên.',
          },
        },
        {
          maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
          totalTimeoutMs,
          perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
          minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
          parentSignal: disconnect.signal,
          onTelemetry: (t) => {
            telemetryRef.current = t;
          },
        }
      );

      logGeminiStageTiming({
        route: '/api/gemini/analyze',
        outcome: 'ok',
        httpStatus: 200,
        model: telemetryRef.current?.model ?? activeModel,
        thinkingLevel: 'LOW',
        promptChars,
        attempts: telemetryRef.current?.attempts ?? 1,
        budgetMs: telemetryRef.current?.budgetMs ?? totalTimeoutMs,
        authVerifyMs: timing.authVerifyMs,
        teacherApprovalMs: timing.teacherApprovalMs,
        vaultFetchMs,
        vaultDecryptMs,
        geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
        responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
        totalMs: Date.now() - timing.requestStartedAtMs,
      });

      if (!res.headersSent) {
        res.json({ text: response.text || '' });
      }
    } catch (error) {
      const classified = classifyGeminiApiError(
        error,
        'generate',
        resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
      );
      logGeminiStageTiming({
        route: '/api/gemini/analyze',
        outcome: classified.code,
        httpStatus: classified.status,
        model: telemetryRef.current?.model ?? resolveConfiguredGeminiModel(),
        thinkingLevel: 'LOW',
        promptChars,
        attempts: telemetryRef.current?.attempts ?? 0,
        budgetMs: telemetryRef.current?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
        authVerifyMs: timing.authVerifyMs,
        teacherApprovalMs: timing.teacherApprovalMs,
        vaultFetchMs,
        vaultDecryptMs,
        geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
        responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
        totalMs: Date.now() - timing.requestStartedAtMs,
      });
      console.error('Gemini analyze error:', classified.code, sanitizeForLog(error));
      if (!res.headersSent) {
        res.status(classified.status).json({ error: classified.message, code: classified.code });
      }
    } finally {
      disconnect.cleanup();
    }
  });

  app.post(
    '/api/gemini/subject-analyze',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };
      let promptChars = 0;

      try {
        const resolved = await resolveTeacherGeminiClient(req.authUser!);
        vaultFetchMs = resolved.timing.vaultFetchMs;
        vaultDecryptMs = resolved.timing.vaultDecryptMs;
        if (!resolved.ok) {
          logGeminiStageTiming({
            route: '/api/gemini/subject-analyze',
            outcome: resolved.code,
            httpStatus: resolved.status,
            authVerifyMs: timing.authVerifyMs,
            teacherApprovalMs: timing.teacherApprovalMs,
            vaultFetchMs,
            vaultDecryptMs,
            geminiRequestMs: 0,
            responseParseMs: 0,
            totalMs: Date.now() - timing.requestStartedAtMs,
          });
          res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
          return;
        }

        const { prompt, classId, ownerUid, model } = req.body as {
          prompt?: string;
          classId?: string;
          ownerUid?: string;
          model?: string;
        };
        if (classId || ownerUid) {
          const classCheck = await verifyTeacherClassOwnership(req.authUser!, classId, ownerUid);
          if (!classCheck.ok) {
            res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
            return;
          }
        }
        if (!prompt || typeof prompt !== 'string') {
          res.status(400).json({ error: 'Thiếu dữ liệu bộ môn để phân tích.', code: 'GEMINI_INVALID_REQUEST' });
          return;
        }
        const safePrompt = redactSensitivePiiForAi(prompt);
        promptChars = safePrompt.length;
        const activeModel = resolveEffectiveGeminiModel(model);

        const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);
        const response = await generateContentWithRetry(
          resolved.ai,
          {
            model: activeModel,
            contents: safePrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                'Bạn là trợ lý chuyên môn hỗ trợ giáo viên bộ môn THPT. Dựa trên bản đồ kiến thức, kết quả kiểm tra nhanh và sổ tay lỗi sai thực tế, hãy đề xuất phương án phụ đạo theo nhóm kỹ năng cụ thể, ngắn gọn, dễ áp dụng.',
            },
          },
          {
            maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
            totalTimeoutMs,
            perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
            minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
            parentSignal: disconnect.signal,
            onTelemetry: (t) => {
              telemetryRef.current = t;
            },
          }
        );

        logGeminiStageTiming({
          route: '/api/gemini/subject-analyze',
          outcome: 'ok',
          httpStatus: 200,
          model: telemetryRef.current?.model ?? activeModel,
          thinkingLevel: 'LOW',
          promptChars,
          attempts: telemetryRef.current?.attempts ?? 1,
          budgetMs: telemetryRef.current?.budgetMs ?? totalTimeoutMs,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });

        if (!res.headersSent) {
          res.json({ text: response.text || '' });
        }
      } catch (error) {
        const classified = classifyGeminiApiError(
          error,
          'generate',
          resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
        );
        logGeminiStageTiming({
          route: '/api/gemini/subject-analyze',
          outcome: classified.code,
          httpStatus: classified.status,
          model: telemetryRef.current?.model ?? resolveConfiguredGeminiModel(),
          thinkingLevel: 'LOW',
          promptChars,
          attempts: telemetryRef.current?.attempts ?? 0,
          budgetMs: telemetryRef.current?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });
        console.error('Gemini subject-analyze error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({ error: classified.message, code: classified.code });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/gemini/parent-comm',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };
      let promptChars = 0;

      try {
        const resolved = await resolveTeacherGeminiClient(req.authUser!);
        vaultFetchMs = resolved.timing.vaultFetchMs;
        vaultDecryptMs = resolved.timing.vaultDecryptMs;
        if (!resolved.ok) {
          logGeminiStageTiming({
            route: '/api/gemini/parent-comm',
            outcome: resolved.code,
            httpStatus: resolved.status,
            authVerifyMs: timing.authVerifyMs,
            teacherApprovalMs: timing.teacherApprovalMs,
            vaultFetchMs,
            vaultDecryptMs,
            geminiRequestMs: 0,
            responseParseMs: 0,
            totalMs: Date.now() - timing.requestStartedAtMs,
          });
          res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
          return;
        }

        const { prompt, classId, ownerUid, model } = req.body as {
          prompt?: string;
          classId?: string;
          ownerUid?: string;
          model?: string;
        };
        if (classId || ownerUid) {
          const classCheck = await verifyTeacherClassOwnership(req.authUser!, classId, ownerUid);
          if (!classCheck.ok) {
            res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
            return;
          }
        }
        if (!prompt || typeof prompt !== 'string') {
          res.status(400).json({ error: 'Thiếu thông tin học sinh để soạn thảo.', code: 'GEMINI_INVALID_REQUEST' });
          return;
        }
        const safePrompt = redactSensitivePiiForAi(prompt);
        promptChars = safePrompt.length;
        const activeModel = resolveEffectiveGeminiModel(model);

        const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);
        const parsed = await generateJsonWithRetry<{ message?: string; reportCardDraft?: string }>(
          resolved.ai,
          {
            model: activeModel,
            contents: safePrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                'Bạn là Giáo viên Chủ nhiệm tận tâm, chuẩn mực sư phạm. Hãy viết 1 tin nhắn gửi phụ huynh và 1 nhận xét học bạ ngắn gọn bằng tiếng Việt dựa đúng trên dữ liệu được cung cấp.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  message: {
                    type: Type.STRING,
                    description: 'Tin nhắn gửi phụ huynh lịch sự, chân thành, có dữ liệu cụ thể.',
                  },
                  reportCardDraft: {
                    type: Type.STRING,
                    description: 'Nhận xét học bạ súc tích, đúng chuẩn sư phạm.',
                  },
                },
                required: ['message', 'reportCardDraft'],
              },
            },
          },
          (data) => Boolean(data && (String(data.message || '').trim() || String(data.reportCardDraft || '').trim())),
          {
            maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
            totalTimeoutMs,
            perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
            minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
            parentSignal: disconnect.signal,
            onTelemetry: (t) => {
              telemetryRef.current = t;
            },
          }
        );

        logGeminiStageTiming({
          route: '/api/gemini/parent-comm',
          outcome: 'ok',
          httpStatus: 200,
          model: telemetryRef.current?.model ?? activeModel,
          thinkingLevel: 'LOW',
          promptChars,
          attempts: telemetryRef.current?.attempts ?? 1,
          budgetMs: telemetryRef.current?.budgetMs ?? totalTimeoutMs,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });

        if (!res.headersSent) {
          res.json({
            message: String(parsed.message || '').trim(),
            reportCardDraft: String(parsed.reportCardDraft || '').trim(),
          });
        }
      } catch (error) {
        const classified = classifyGeminiApiError(
          error,
          'generate',
          resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
        );
        logGeminiStageTiming({
          route: '/api/gemini/parent-comm',
          outcome: classified.code,
          httpStatus: classified.status,
          model: telemetryRef.current?.model ?? resolveConfiguredGeminiModel(),
          thinkingLevel: 'LOW',
          promptChars,
          attempts: telemetryRef.current?.attempts ?? 0,
          budgetMs: telemetryRef.current?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });
        console.error('Gemini parent-comm error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({ error: classified.message, code: classified.code });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  function sanitizePedagogicalInput(value: unknown, maxLen = 1500): string {
    return redactSensitivePiiForAi(
      String(value ?? '')
        .replace(/(?:\+84|0)(?:[\s.\-]*\d){8,10}/g, '[đã ẩn SĐT]')
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[đã ẩn email]')
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  const PEDAGOGICAL_ACTION_INSTRUCTIONS: Record<string, string> = {
    generate: 'Soạn mới 01 bản chuẩn mực dựa đúng trên minh chứng đã cung cấp.',
    regenerate:
      'Soạn 01 phương án DIỄN ĐẠT MỚI KHÁC BIỆT về cấu trúc câu và cách mở đầu so với bản hiện tại nhưng vẫn bám sát hoàn toàn cùng tập minh chứng.',
    shorten:
      'Rút gọn bản hiện tại cho súc tích, gọn gàng hơn nhưng vẫn giữ đủ ý chính có căn cứ và giọng sư phạm nhân văn.',
    more_formal:
      'Chỉnh sửa bản hiện tại theo hướng trang trọng, chuẩn mực hành chính - giáo dục hơn nhưng không khô cứng.',
    gentler:
      'Chỉnh sửa bản hiện tại theo hướng nhẹ nhàng, ấm áp, khích lệ và giàu tính động viên hơn nhưng vẫn khách quan.',
    more_specific:
      'Chỉnh sửa bản hiện tại để nêu cụ thể, sát hơn với các minh chứng thực tế có trong hồ sơ (tuyệt đối không bịa thêm chi tiết ngoài minh chứng).',
    rephrase_keep_meaning:
      'GIỮ NGUYÊN toàn bộ ý chính và mức độ nhận định của bản GVCN hiện tại, chỉ trau chuốt lại diễn đạt tiếng Việt cho tự nhiên, mượt mà và chuẩn mực sư phạm.',
  };

  const REPORT_CARD_SYSTEM_INSTRUCTION = [
    'Bạn là chuyên gia giáo dục THPT Việt Nam am hiểu sâu sắc công tác chủ nhiệm và Thông tư 22/2021/TT-BGDĐT.',
    'Nhiệm vụ DUY NHẤT của bạn là soạn NHẬN XÉT HỌC BẠ cho 01 học sinh cụ thể dựa HOÀN TOÀN trên minh chứng đã xác thực do GVCN cung cấp.',
    'QUY TẮC BẮT BUỘC:',
    '1. Tuyệt đối KHÔNG bịa đặt điểm số, giải thưởng, thành tích, sự việc hay phẩm chất không có trong minh chứng.',
    '2. Tách bạch tuyệt đối Thi đua tuần nội bộ (A/B/C hoặc điểm 360) với Xếp loại Rèn luyện chính thức theo Thông tư 22 (Tốt / Khá / Đạt / Chưa đạt). Chỉ dùng phương thức và kết quả đã chốt có trong minh chứng; không quy đổi giữa A/B/C và 360, không suy ra số liệu thiếu, không tự suy ra xếp loại chính thức nếu GVCN chưa xác nhận. Khi chỉnh sửa bản nháp, không duy trì số liệu thi đua không còn căn cứ trong minh chứng hiện tại.',
    '3. Bố cục chuẩn sư phạm: Ưu điểm có căn cứ -> Nội dung cần cải thiện (chỉ nêu nếu có minh chứng thực tế) -> Định hướng tích cực, phù hợp.',
    '4. Mở đầu bằng "Em..." (trừ khi mẫu riêng của trường yêu cầu khác). Ngôn ngữ tiếng Việt trong sáng, tự nhiên, nhân văn, không dán nhãn ("cá biệt", "lười biếng", "vô kỷ luật", "yếu kém", "hư hỏng").',
    '5. Không ghi tên AI, không ghi mã học sinh/mã MOET/mã kỹ thuật, không ghi số điện thoại, không nhắc tới học sinh khác, không đưa phản ánh chưa xác minh (pending_verification) thành kết luận học bạ.',
    '6. Tránh lặp nguyên văn cách mở đầu của các học sinh khác trong danh sách recentOpenings.',
    '7. Tuân thủ nghiêm ngặt khoảng số từ theo chế độ độ dài và giới hạn ký tự (nếu có).',
  ].join('\n');

  const PARENT_MESSAGE_SYSTEM_INSTRUCTION = [
    'Bạn là Giáo viên Chủ nhiệm THPT tận tâm, điềm tĩnh, chuẩn mực sư phạm và tinh tế trong giao tiếp với gia đình học sinh Việt Nam.',
    'Nhiệm vụ DUY NHẤT của bạn là soạn BẢN NHÁP TIN NHẮN PHỐI HỢP PHỤ HUYNH cho 01 học sinh cụ thể dựa đúng minh chứng cung cấp.',
    'QUY TẮC BẮT BUỘC:',
    '1. Bắt đầu bằng lời xưng hô tôn trọng theo đúng mẫu GVCN chọn (mặc định "Kính gửi quý phụ huynh...").',
    '2. Giọng điệu tôn trọng, đồng hành, xây dựng; TUYỆT ĐỐI KHÔNG đổ lỗi phụ huynh, không miệt thị hay dán nhãn học sinh ("lười biếng", "cá biệt", "vô kỷ luật", "gia đình buông lỏng"...).',
    '3. Tuyệt đối KHÔNG bịa sự việc, điểm số hay thành tích ngoài minh chứng. Chỉ đề cập đúng 01 học sinh đang chọn, KHÔNG nhắc tên hay thông tin của học sinh khác. Chỉ dùng kết quả thi đua nội bộ đã chốt theo phương thức trong minh chứng (A/B/C hoặc 360); không quy đổi thành mức rèn luyện chính thức hoặc giữ số liệu không còn căn cứ.',
    '4. ĐẶC BIỆT QUAN TRỌNG VỚI THÔNG TIN CHƯA XÁC MINH (incidentStatus = pending_verification hoặc mục đích xác minh thông tin): TUYỆT ĐỐI KHÔNG khẳng định học sinh đã vi phạm hay quy kết lỗi; chỉ trình bày trung lập rằng GVCN đang tìm hiểu/xác minh thêm và mong trao đổi phối hợp cùng gia đình.',
    '5. Không đưa số điện thoại, không ghi nhãn AI/mã hệ thống/mã MOET. Kết thúc lịch sự, mở ra hướng phối hợp cụ thể.',
    '6. Nếu học sinh có hoàn cảnh khó khăn, giữ sự tế nhị, tôn trọng riêng tư, tránh thương hại, tập trung trân trọng nỗ lực và đề nghị đồng hành.',
  ].join('\n');

  app.post(
    '/api/gemini/pedagogical/report-card',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };
      let action = 'generate';
      let lengthMode: 'short' | 'standard' | 'detailed' = 'standard';
      let evidenceCount = 0;
      let promptChars = 0;

      try {
        const body = req.body as {
          classId?: string;
          ownerUid?: string;
          action?: string;
          studentName?: string;
          gender?: string;
          className?: string;
          schoolName?: string;
          schoolYear?: string;
          semester?: string;
          lengthMode?: 'short' | 'standard' | 'detailed';
          schoolTemplate?: string;
          maxChars?: number;
          officialAcademic?: string;
          officialConduct?: string;
          evidenceItems?: string[];
          hasEnoughEvidence?: boolean;
          currentDraft?: string;
          recentOpenings?: string[];
          extraInstruction?: string;
        };

        const [classCheck, resolved] = await Promise.all([
          verifyTeacherClassOwnership(req.authUser!, body.classId, body.ownerUid),
          resolveTeacherGeminiClient(req.authUser!),
        ]);
        vaultFetchMs = resolved.timing.vaultFetchMs;
        vaultDecryptMs = resolved.timing.vaultDecryptMs;

        if (!classCheck.ok) {
          res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
          return;
        }
        if (!resolved.ok) {
          logGeminiStageTiming({
            route: '/api/gemini/pedagogical/report-card',
            outcome: resolved.code,
            httpStatus: resolved.status,
            authVerifyMs: timing.authVerifyMs,
            teacherApprovalMs: timing.teacherApprovalMs,
            vaultFetchMs,
            vaultDecryptMs,
            geminiRequestMs: 0,
            responseParseMs: 0,
            totalMs: Date.now() - timing.requestStartedAtMs,
          });
          res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
          return;
        }

        const studentName = sanitizePedagogicalInput(body.studentName, 120);
        if (!studentName) {
          res.status(400).json({
            error: 'Thiếu thông tin học sinh để soạn nhận xét học bạ.',
            code: 'GEMINI_INVALID_REQUEST',
          });
          return;
        }

        action =
          typeof body.action === 'string' && PEDAGOGICAL_ACTION_INSTRUCTIONS[body.action]
            ? body.action
            : 'generate';
        lengthMode =
          body.lengthMode === 'short' || body.lengthMode === 'detailed'
            ? body.lengthMode
            : 'standard';
        const lengthGuide =
          lengthMode === 'short'
            ? '25–40 từ (ngắn gọn, súc tích)'
            : lengthMode === 'detailed'
              ? '65–90 từ (chi tiết, nêu rõ minh chứng và định hướng)'
              : '40–65 từ (tiêu chuẩn học bạ THPT)';
        const maxChars =
          typeof body.maxChars === 'number' && Number.isFinite(body.maxChars) && body.maxChars >= 80
            ? Math.min(Math.round(body.maxChars), 1500)
            : 0;
        const evidenceList = Array.isArray(body.evidenceItems)
          ? body.evidenceItems
              .slice(0, 15)
              .map((item) => sanitizePedagogicalInput(item, 400))
              .filter(Boolean)
          : [];
        evidenceCount = evidenceList.length;
        const recentOpenings = Array.isArray(body.recentOpenings)
          ? body.recentOpenings
              .slice(0, 10)
              .map((item) => sanitizePedagogicalInput(item, 120))
              .filter(Boolean)
          : [];

        const userPrompt = [
          `YÊU CẦU THAO TÁC: ${PEDAGOGICAL_ACTION_INSTRUCTIONS[action]}`,
          `HỌC SINH: ${studentName} (${sanitizePedagogicalInput(body.gender, 20) || 'Chưa rõ giới tính'}) | Lớp ${sanitizePedagogicalInput(body.className, 30)} | Trường ${sanitizePedagogicalInput(body.schoolName, 100)} | Năm học ${sanitizePedagogicalInput(body.schoolYear, 30)} | Kỳ đánh giá: ${sanitizePedagogicalInput(body.semester, 30)}`,
          `XẾP LOẠI CHÍNH THỨC THÔNG TƯ 22 DO GVCN XÁC NHẬN: Học tập = ${sanitizePedagogicalInput(body.officialAcademic, 30) || 'Chưa xác nhận'}; Rèn luyện = ${sanitizePedagogicalInput(body.officialConduct, 30) || 'Chưa xác nhận'}.`,
          `CHẾ ĐỘ ĐỘ DÀI: ${lengthGuide}${maxChars ? ` (KHÔNG vượt quá ${maxChars} ký tự)` : ''}.`,
          body.schoolTemplate
            ? `MẪU / QUY ĐỊNH RIÊNG CỦA TRƯỜNG: ${sanitizePedagogicalInput(body.schoolTemplate, 350)}`
            : '',
          `MINH CHỨNG ĐÃ XÁC THỰC CỦA RIÊNG HỌC SINH NÀY (${evidenceList.length} mục):`,
          evidenceList.length > 0
            ? evidenceList.map((e, i) => `${i + 1}. ${e}`).join('\n')
            : '(Chưa có đủ minh chứng chi tiết — tuyệt đối không bịa đặt, chỉ nêu nhận định thận trọng ở mức cơ bản và nhắc GVCN bổ sung trong notesForTeacher.)',
          body.currentDraft && action !== 'generate'
            ? `BẢN NHÁP HIỆN TẠI ĐỂ ĐIỀU CHỈNH:\n"""${sanitizePedagogicalInput(body.currentDraft, 1600)}"""`
            : '',
          recentOpenings.length > 0
            ? `CÁC CÂU MỞ ĐẦU ĐÃ DÙNG CHO HỌC SINH KHÁC (TRÁNH LẶP NGUYÊN VĂN):\n- ${recentOpenings.join('\n- ')}`
            : '',
          body.extraInstruction
            ? `LƯU Ý BỔ SUNG CỦA GVCN: ${sanitizePedagogicalInput(body.extraInstruction, 400)}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');
        promptChars = userPrompt.length;

        const activeModel = resolveEffectiveGeminiModel((body as { model?: string }).model);
        const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);
        const parsed = await generateJsonWithRetry<{ text?: string; notesForTeacher?: string }>(
          resolved.ai,
          {
            model: activeModel,
            contents: userPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction: REPORT_CARD_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  text: {
                    type: Type.STRING,
                    description:
                      'Đoạn nhận xét học bạ hoàn chỉnh bằng tiếng Việt, mở đầu bằng "Em...", không kèm tiêu đề hay giải thích.',
                  },
                  notesForTeacher: {
                    type: Type.STRING,
                    description:
                      'Ghi chú ngắn gọn cho riêng GVCN (ví dụ: điểm cần GVCN kiểm tra thêm hoặc xác nhận trước khi duyệt).',
                  },
                },
                required: ['text', 'notesForTeacher'],
              },
            },
          },
          (data) => Boolean(data && String(data.text || '').trim().length > 0),
          {
            maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
            totalTimeoutMs,
            perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
            minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
            parentSignal: disconnect.signal,
            onTelemetry: (t) => {
              telemetryRef.current = t;
            },
          }
        );

        logGeminiStageTiming({
          route: '/api/gemini/pedagogical/report-card',
          outcome: 'ok',
          httpStatus: 200,
          model: telemetryRef.current?.model ?? activeModel,
          thinkingLevel: 'LOW',
          action,
          lengthMode,
          evidenceCount,
          promptChars,
          systemChars: REPORT_CARD_SYSTEM_INSTRUCTION.length,
          attempts: telemetryRef.current?.attempts ?? 1,
          budgetMs: telemetryRef.current?.budgetMs ?? totalTimeoutMs,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });

        if (!res.headersSent) {
          res.json({
            text: String(parsed.text || '').trim(),
            notesForTeacher: String(parsed.notesForTeacher || '').trim(),
          });
        }
      } catch (error) {
        const classified = classifyGeminiApiError(
          error,
          'generate',
          resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
        );
        logGeminiStageTiming({
          route: '/api/gemini/pedagogical/report-card',
          outcome: classified.code,
          httpStatus: classified.status,
          model: telemetryRef.current?.model ?? resolveConfiguredGeminiModel(),
          thinkingLevel: 'LOW',
          action,
          lengthMode,
          evidenceCount,
          promptChars,
          systemChars: REPORT_CARD_SYSTEM_INSTRUCTION.length,
          attempts: telemetryRef.current?.attempts ?? 0,
          budgetMs: telemetryRef.current?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });
        console.error('Gemini pedagogical/report-card error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({ error: classified.message, code: classified.code });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/gemini/pedagogical/parent-message',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };
      let action = 'generate';
      let evidenceCount = 0;
      let promptChars = 0;

      try {
        const body = req.body as {
          classId?: string;
          ownerUid?: string;
          action?: string;
          studentName?: string;
          recipientName?: string;
          teacherName?: string;
          className?: string;
          schoolName?: string;
          schoolYear?: string;
          semester?: string;
          purposeLabel?: string;
          purposeId?: string;
          salutation?: string;
          toneLabel?: string;
          incidentStatus?: 'none' | 'verified' | 'pending_verification';
          evidenceItems?: string[];
          pendingNote?: string;
          currentDraft?: string;
          extraInstruction?: string;
        };

        const [classCheck, resolved] = await Promise.all([
          verifyTeacherClassOwnership(req.authUser!, body.classId, body.ownerUid),
          resolveTeacherGeminiClient(req.authUser!),
        ]);
        vaultFetchMs = resolved.timing.vaultFetchMs;
        vaultDecryptMs = resolved.timing.vaultDecryptMs;

        if (!classCheck.ok) {
          res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
          return;
        }
        if (!resolved.ok) {
          logGeminiStageTiming({
            route: '/api/gemini/pedagogical/parent-message',
            outcome: resolved.code,
            httpStatus: resolved.status,
            authVerifyMs: timing.authVerifyMs,
            teacherApprovalMs: timing.teacherApprovalMs,
            vaultFetchMs,
            vaultDecryptMs,
            geminiRequestMs: 0,
            responseParseMs: 0,
            totalMs: Date.now() - timing.requestStartedAtMs,
          });
          res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
          return;
        }

        const studentName = sanitizePedagogicalInput(body.studentName, 120);
        if (!studentName) {
          res.status(400).json({
            error: 'Thiếu thông tin học sinh để soạn bản nháp tin nhắn phụ huynh.',
            code: 'GEMINI_INVALID_REQUEST',
          });
          return;
        }

        action =
          typeof body.action === 'string' && PEDAGOGICAL_ACTION_INSTRUCTIONS[body.action]
            ? body.action
            : 'generate';
        const incidentStatus =
          body.incidentStatus === 'verified' || body.incidentStatus === 'pending_verification'
            ? body.incidentStatus
            : 'none';
        const isUnverifiedGuard =
          incidentStatus === 'pending_verification' ||
          body.purposeId === 'xac_minh_thong_tin_chua_xac_nhan';

        const evidenceList = Array.isArray(body.evidenceItems)
          ? body.evidenceItems
              .slice(0, 15)
              .map((item) => sanitizePedagogicalInput(item, 400))
              .filter(Boolean)
          : [];
        evidenceCount = evidenceList.length;

        const userPrompt = [
          `YÊU CẦU THAO TÁC: ${PEDAGOGICAL_ACTION_INSTRUCTIONS[action]}`,
          `MỤC ĐÍCH TIN NHẮN: ${sanitizePedagogicalInput(body.purposeLabel, 180)}`,
          `CÁCH XƯNG HÔ MỞ ĐẦU: ${sanitizePedagogicalInput(body.salutation, 160) || `Kính gửi quý phụ huynh em ${studentName}`}`,
          `GIỌNG ĐIỆU MONG MUỐN: ${sanitizePedagogicalInput(body.toneLabel, 80) || 'Trang trọng, phối hợp'}`,
          `NGƯỜI GỬI (GVCN): ${sanitizePedagogicalInput(body.teacherName, 100) || 'Giáo viên chủ nhiệm'} - Lớp ${sanitizePedagogicalInput(body.className, 30)} - ${sanitizePedagogicalInput(body.schoolName, 100)} (${sanitizePedagogicalInput(body.schoolYear, 30)}, ${sanitizePedagogicalInput(body.semester, 30)})`,
          body.recipientName
            ? `PHỤ HUYNH ĐƯỢC GỬI: ${sanitizePedagogicalInput(body.recipientName, 120)}`
            : '',
          `TRẠNG THÁI XÁC MINH SỰ VIỆC: ${
            isUnverifiedGuard
              ? 'CHƯA XÁC MINH (pending_verification) — BẮT BUỘC viết trung lập để hẹn trao đổi/tìm hiểu, TUYỆT ĐỐI KHÔNG khẳng định lỗi hay quy chụp học sinh.'
              : incidentStatus === 'verified'
                ? 'ĐÃ ĐƯỢC GVCN XÁC MINH — trình bày khách quan, tôn trọng, tập trung giải pháp giáo dục phối hợp.'
                : 'Thông tin thông thường đã xác thực.'
          }`,
          `MINH CHỨNG CỦA RIÊNG HỌC SINH ${studentName}:`,
          evidenceList.length > 0
            ? evidenceList.map((e, i) => `${i + 1}. ${e}`).join('\n')
            : '(Ít dữ liệu chi tiết — chỉ viết ngắn gọn, lịch sự, không bịa thêm sự việc hay điểm số.)',
          body.pendingNote
            ? `PHẢN ÁNH CHƯA XÁC MINH (CHỈ DÙNG ĐỂ ĐỀ NGHỊ TRAO ĐỔI TRUNG LẬP): ${sanitizePedagogicalInput(body.pendingNote, 400)}`
            : '',
          body.currentDraft && action !== 'generate'
            ? `BẢN NHÁP HIỆN TẠI ĐỂ ĐIỀU CHỈNH:\n"""${sanitizePedagogicalInput(body.currentDraft, 2200)}"""`
            : '',
          body.extraInstruction
            ? `LƯU Ý BỔ SUNG CỦA GVCN: ${sanitizePedagogicalInput(body.extraInstruction, 400)}`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');
        promptChars = userPrompt.length;

        const activeModel = resolveEffectiveGeminiModel((body as { model?: string }).model);
        const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);
        const parsed = await generateJsonWithRetry<{ text?: string; notesForTeacher?: string }>(
          resolved.ai,
          {
            model: activeModel,
            contents: userPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction: PARENT_MESSAGE_SYSTEM_INSTRUCTION,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  text: {
                    type: Type.STRING,
                    description:
                      'Bản nháp tin nhắn gửi phụ huynh hoàn chỉnh, tôn trọng, chân thành, sẵn sàng để GVCN xem xét và chỉnh sửa trước khi tự sao chép gửi.',
                  },
                  notesForTeacher: {
                    type: Type.STRING,
                    description:
                      'Lưu ý ngắn gọn dành riêng cho GVCN trước khi gửi (ví dụ: nhắc GVCN xác minh trực tiếp nếu có thông tin chưa xác nhận).',
                  },
                },
                required: ['text', 'notesForTeacher'],
              },
            },
          },
          (data) => Boolean(data && String(data.text || '').trim().length > 0),
          {
            maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
            totalTimeoutMs,
            perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
            minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
            parentSignal: disconnect.signal,
            onTelemetry: (t) => {
              telemetryRef.current = t;
            },
          }
        );

        logGeminiStageTiming({
          route: '/api/gemini/pedagogical/parent-message',
          outcome: 'ok',
          httpStatus: 200,
          model: telemetryRef.current?.model ?? activeModel,
          thinkingLevel: 'LOW',
          action,
          evidenceCount,
          promptChars,
          systemChars: PARENT_MESSAGE_SYSTEM_INSTRUCTION.length,
          attempts: telemetryRef.current?.attempts ?? 1,
          budgetMs: telemetryRef.current?.budgetMs ?? totalTimeoutMs,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });

        if (!res.headersSent) {
          res.json({
            text: String(parsed.text || '').trim(),
            notesForTeacher: String(parsed.notesForTeacher || '').trim(),
          });
        }
      } catch (error) {
        const classified = classifyGeminiApiError(
          error,
          'generate',
          resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
        );
        logGeminiStageTiming({
          route: '/api/gemini/pedagogical/parent-message',
          outcome: classified.code,
          httpStatus: classified.status,
          model: telemetryRef.current?.model ?? resolveConfiguredGeminiModel(),
          thinkingLevel: 'LOW',
          action,
          evidenceCount,
          promptChars,
          systemChars: PARENT_MESSAGE_SYSTEM_INSTRUCTION.length,
          attempts: telemetryRef.current?.attempts ?? 0,
          budgetMs: telemetryRef.current?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
          authVerifyMs: timing.authVerifyMs,
          teacherApprovalMs: timing.teacherApprovalMs,
          vaultFetchMs,
          vaultDecryptMs,
          geminiRequestMs: telemetryRef.current?.geminiRequestMs ?? 0,
          responseParseMs: telemetryRef.current?.responseParseMs ?? 0,
          totalMs: Date.now() - timing.requestStartedAtMs,
        });
        console.error('Gemini pedagogical/parent-message error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({ error: classified.message, code: classified.code });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  // ============================================================================
  // FLEXIBLE EMULATION SERVER-ENFORCED SUBMISSION & AI CONDUCT ANALYSIS ROUTES
  // ============================================================================

  app.post('/api/flexible-emulation/submit', async (req: AuthenticatedRequest, res) => {
    const requestId = randomUUID();
    const startedAt = Date.now();
    let stage = 'auth';
    const log = (event: string, detail: Record<string, unknown> = {}) =>
      console.log(`[${event}]`, { requestId, stage, ...detail });
    // Log only safe structured upstream status, not raw Firestore error bodies or credentials.
    const logFirestoreFailure = async (event: string, response: globalThis.Response) => {
      let upstreamCode = 'UNKNOWN';
      try {
        const payload = await response.json() as { error?: { status?: unknown } };
        const code = payload.error?.status;
        if (typeof code === 'string' && /^[A-Z_]{1,64}$/.test(code)) upstreamCode = code;
      } catch { /* non-JSON upstream response */ }
      log(event, { httpStatus: response.status, upstreamCode, contentType: response.headers.get('content-type') });
    };
    res.on('finish', () => log('FLEX_SUBMIT_RESPONSE', { httpStatus: res.statusCode, elapsedMs: Date.now() - startedAt }));
    res.on('close', () => { if (!res.writableFinished) log('FLEX_SUBMIT_CONNECTION_CLOSED', { elapsedMs: Date.now() - startedAt }); });
    try {
      log('FLEX_SUBMIT_REQUEST_RECEIVED', { hasAuth: Boolean(req.headers.authorization || req.headers['x-firebase-auth']) });
      const rawCustomHeader = req.headers['x-firebase-auth'];
      const customHeader = Array.isArray(rawCustomHeader)
        ? rawCustomHeader[0] || ''
        : typeof rawCustomHeader === 'string'
          ? rawCustomHeader
          : '';
      const authHeader = req.headers.authorization || '';
      let idToken = '';
      if (customHeader.trim()) {
        const trimmed = customHeader.trim();
        idToken = trimmed.startsWith('Bearer ') ? trimmed.slice(7).trim() : trimmed;
      } else if (authHeader.startsWith('Bearer ')) {
        idToken = authHeader.slice(7).trim();
      }

      if (!idToken) {
        res.status(401).json({
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Yêu cầu đăng nhập hợp lệ trước khi gửi bản ghi thi đua.',
        });
        return;
      }

      let decoded: DecodedIdToken;
      try {
        decoded = await verifyIdTokenFn(idToken);
      } catch {
        res.status(401).json({
          ok: false,
          code: 'UNAUTHENTICATED',
          error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
        });
        return;
      }

      const email = (decoded.email || '').trim().toLowerCase();
      const isOfficer = email.endsWith(`@${OFFICER_AUTH_DOMAIN}`);
      log('FLEX_SUBMIT_AUTH_OK', { isOfficer });
      stage = 'permission';

      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_FLEXIBLE_SUBMISSION',
          missingFields: ['body'],
          error: 'Dữ liệu gửi lên không đúng định dạng JSON đối tượng (object).',
        });
        return;
      }

      const body = req.body as {
        workspaceId?: string;
        ownerUid?: string;
        classId?: string;
        academicYearId?: string;
        studentId?: string;
        studentCode?: string;
        studentName?: string;
        teamId?: number;
        weekId?: string;
        weekNumber?: number;
        weekLabel?: string;
        eventDate?: string;
        subjectOrPeriod?: string;
        configVersion?: number;
        idempotencyKey?: string;
        items?: Array<{
          eventType?: string;
          originalContent?: string;
          normalizedContent?: string;
          categoryId?: string;
          categoryName?: string;
          severity?: string;
          quantity?: number;
          configuredPoint?: number;
          needsConfirmation?: boolean;
          classificationNote?: string;
          note?: string;
          source?: string;
          attendanceRefId?: string;
          needsReconciliation?: boolean;
        }>;
      };

      const studentCode = String(body.studentCode || body.studentId || '').trim();
      const studentId = String(body.studentId || studentCode).trim();
      const idempotencyKey = String(body.idempotencyKey || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 80);
      const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
      const rawWeekNum = Number(body.weekNumber);
      const rawEventDate = String(body.eventDate || '').trim();
      const rawTeamId = Number(body.teamId);

      const missingFields: string[] = [];
      const fieldErrors: string[] = [];

      if (
        !studentCode ||
        !SAFE_DOC_ID_REGEX.test(studentCode) ||
        studentCode.length > 40 ||
        !studentId ||
        !SAFE_DOC_ID_REGEX.test(studentId) ||
        studentId.length > 60
      ) {
        missingFields.push('studentCode');
        fieldErrors.push('Thiếu hoặc sai định dạng mã học sinh (studentCode/studentId).');
      }

      if (items.length === 0) {
        missingFields.push('items');
        fieldErrors.push('Thiếu danh sách nội dung ghi nhận thi đua (items).');
      } else {
        const hasValidContent = items.some(
          (it) => it && typeof it === 'object' && String(it.originalContent || '').trim().length > 0
        );
        if (!hasValidContent) {
          missingFields.push('items.originalContent');
          fieldErrors.push('Danh sách ghi nhận không có mục nào chứa nội dung gốc hợp lệ (originalContent).');
        }
      }

      if (!idempotencyKey || idempotencyKey.length < 4) {
        missingFields.push('idempotencyKey');
        fieldErrors.push('Thiếu hoặc sai định dạng mã chống gửi trùng lặp (idempotencyKey).');
      }

      if (body.weekNumber !== undefined && (!Number.isInteger(rawWeekNum) || rawWeekNum < 1 || rawWeekNum > 35)) {
        missingFields.push('weekNumber');
        fieldErrors.push('Số tuần thi đua không hợp lệ (weekNumber phải là số nguyên từ 1 đến 35).');
      }

      if (rawEventDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawEventDate)) {
        missingFields.push('eventDate');
        fieldErrors.push('Định dạng ngày ghi nhận không hợp lệ (eventDate phải theo dạng YYYY-MM-DD).');
      }

      if (fieldErrors.length > 0) {
        res.status(400).json({
          ok: false,
          code: 'INVALID_FLEXIBLE_SUBMISSION',
          missingFields,
          error:
            fieldErrors.length === 1
              ? fieldErrors[0]
              : `Phiếu ghi nhận thiếu hoặc sai trường dữ liệu: ${fieldErrors.join(' ')}`,
        });
        return;
      }

      const nowMs = Date.now();

      const baseUrl = getFirestoreDocumentsBaseUrl();
      const fsHeaders = {
        Authorization: `Bearer ${idToken}`,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };

      let verifiedOwnerUid = '';
      let verifiedWorkspaceId = '';
      let verifiedTeamId = 0;
      let submittedBy = '';
      let submittedByRole = '';
      let verifiedStudentName = String(body.studentName || '').trim().slice(0, 150);
      let verifiedStudentCode = studentCode;
      let verifiedStudentId = studentId;

      if (isOfficer) {
        // Server-side zero-trust officer verification: read officer_memberships/{uid} from Firestore
        const memResp = await fetchWithTimeout(
          `${baseUrl}/officer_memberships/${encodeURIComponent(decoded.uid)}`,
          { method: 'GET', headers: fsHeaders },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        );
        if (!memResp.ok) {
          res.status(403).json({
            ok: false,
            code: 'OFFICER_MEMBERSHIP_DENIED',
            error: 'Không xác minh được hồ sơ phân quyền Cán bộ lớp.',
          });
          return;
        }
        const memDoc = (await memResp.json()) as {
          fields?: {
            active?: { booleanValue?: boolean };
            teacherUid?: { stringValue?: string };
            workspaceId?: { stringValue?: string };
            assignedTeam?: { integerValue?: string; doubleValue?: number };
            studentName?: { stringValue?: string };
            roles?: { arrayValue?: { values?: Array<{ stringValue?: string }> } };
          };
        };
        const mf = memDoc.fields || {};
        const isActive = mf.active?.booleanValue === true;
        const officerRoles = (mf.roles?.arrayValue?.values || [])
          .map((v) => v.stringValue || '')
          .filter(Boolean);
        const assignedTeam = Number(mf.assignedTeam?.integerValue ?? mf.assignedTeam?.doubleValue ?? 0);
        const teamLeaderRole = `to_truong_${assignedTeam}`;

        if (!isActive || !Number.isInteger(assignedTeam) || assignedTeam < 1 || assignedTeam > 4 || !officerRoles.includes(teamLeaderRole)) {
          res.status(403).json({
            ok: false,
            code: 'TEAM_LEADER_ROLE_REQUIRED',
            error: 'Tài khoản này không có quyền Tổ trưởng để ghi nhận thi đua.',
          });
          return;
        }

        verifiedOwnerUid = mf.teacherUid?.stringValue || '';
        verifiedWorkspaceId = mf.workspaceId?.stringValue || '';
        verifiedTeamId = assignedTeam;
        submittedBy = mf.studentName?.stringValue || email;
        submittedByRole = teamLeaderRole;

        // Explicitly block tampering workspaceId / ownerUid / teamId
        if (
          (body.workspaceId && body.workspaceId !== verifiedWorkspaceId) ||
          (body.ownerUid && body.ownerUid !== verifiedOwnerUid) ||
          (typeof body.teamId === 'number' && body.teamId > 0 && body.teamId !== assignedTeam)
        ) {
          res.status(403).json({
            ok: false,
            code: 'TEAM_SCOPE_FORBIDDEN',
            error: `Tổ trưởng Tổ ${assignedTeam} không được phép truy cập hoặc ghi nhận cho tổ hoặc lớp khác.`,
          });
          return;
        }

        // Verify the target student actually belongs to assignedTeam in Firestore
        let studentResp = await fetchWithTimeout(
          `${baseUrl}/users/${encodeURIComponent(verifiedOwnerUid)}/workspaces/${encodeURIComponent(
            verifiedWorkspaceId
          )}/students/${encodeURIComponent(verifiedStudentCode)}`,
          { method: 'GET', headers: fsHeaders },
          DEFAULT_FIRESTORE_REST_TIMEOUT_MS
        );
        if (!studentResp.ok && verifiedStudentId !== verifiedStudentCode) {
          const fallbackResp = await fetchWithTimeout(
            `${baseUrl}/users/${encodeURIComponent(verifiedOwnerUid)}/workspaces/${encodeURIComponent(
              verifiedWorkspaceId
            )}/students/${encodeURIComponent(verifiedStudentId)}`,
            { method: 'GET', headers: fsHeaders },
            DEFAULT_FIRESTORE_REST_TIMEOUT_MS
          );
          if (fallbackResp.ok) {
            studentResp = fallbackResp;
            verifiedStudentCode = verifiedStudentId;
          }
        }
        if (!studentResp.ok) {
          res.status(403).json({
            ok: false,
            code: 'TEAM_SCOPE_FORBIDDEN',
            error: `Học sinh không thuộc Tổ ${assignedTeam} hoặc không tồn tại trong phạm vi phân quyền.`,
          });
          return;
        }
        const stDoc = (await studentResp.json()) as {
          fields?: {
            team?: { integerValue?: string; doubleValue?: number };
            fullName?: { stringValue?: string };
          };
        };
        const actualStudentTeam = Number(stDoc.fields?.team?.integerValue ?? stDoc.fields?.team?.doubleValue ?? 0);
        if (actualStudentTeam !== assignedTeam) {
          res.status(403).json({
            ok: false,
            code: 'TEAM_SCOPE_FORBIDDEN',
            error: `Học sinh thuộc Tổ ${actualStudentTeam}, không thuộc Tổ ${assignedTeam} của tổ trưởng này.`,
          });
          return;
        }
        if (stDoc.fields?.fullName?.stringValue) {
          verifiedStudentName = stDoc.fields.fullName.stringValue.slice(0, 150);
        }
        // Canonical document ID from the authorized student lookup; no unverified alias.
        if (!SAFE_DOC_ID_REGEX.test(verifiedStudentCode) || verifiedStudentCode.length > 40) {
          res.status(400).json({ ok: false, code: 'INVALID_CANONICAL_STUDENT', error: 'Mã hồ sơ học sinh không hợp lệ. Báo GVCN kiểm tra danh sách.' });
          return;
        }
        verifiedStudentId = verifiedStudentCode;
      } else {
        // Teacher path: verify emailVerified + approval + class ownership
        if (decoded.email_verified !== true) {
          res.status(403).json({ ok: false, code: 'EMAIL_NOT_VERIFIED', error: 'Tài khoản giáo viên chưa xác minh email.' });
          return;
        }
        const adminCheck = await resolveServerAdminStatus(decoded, idToken);
        if (!adminCheck.isAdmin) {
          const approval = await checkTeacherApprovedViaFirestoreRest(decoded.uid, idToken);
          if (!approval.approved) {
            res.status(403).json({ ok: false, code: 'TEACHER_APPROVAL_REQUIRED', error: 'Tài khoản giáo viên chưa được phê duyệt.' });
            return;
          }
        }
        verifiedOwnerUid = decoded.uid;
        verifiedWorkspaceId = String(body.workspaceId || '').trim();
        if (!SAFE_DOC_ID_REGEX.test(verifiedWorkspaceId)) {
          res.status(400).json({
            ok: false,
            code: 'INVALID_WORKSPACE_ID',
            missingFields: ['workspaceId'],
            error: 'Thiếu hoặc sai định dạng mã không gian lớp học (workspaceId).',
          });
          return;
        }
        const ownership = await verifyTeacherClassOwnership(
          {
            uid: decoded.uid,
            email,
            emailVerified: true,
            isPrimaryAdmin: adminCheck.isAdmin,
            isAdmin: adminCheck.isAdmin,
            token: idToken,
            decoded,
          },
          verifiedWorkspaceId,
          body.ownerUid
        );
        if (!ownership.ok) {
          res.status(ownership.status).json({ ok: false, code: ownership.code, error: ownership.error });
          return;
        }
        if (body.teamId !== undefined && (!Number.isInteger(rawTeamId) || rawTeamId < 1 || rawTeamId > 20)) {
          res.status(400).json({
            ok: false,
            code: 'INVALID_TEAM_ID',
            missingFields: ['teamId'],
            error: 'Thông tin tổ thi đua không hợp lệ (teamId phải là số nguyên từ 1 đến 20).',
          });
          return;
        }
        verifiedTeamId = Math.max(1, Math.min(20, Number.isInteger(rawTeamId) ? rawTeamId : 1));
        submittedBy = decoded.name || email;
        submittedByRole = 'gvcn';
      }

            log('FLEX_SUBMIT_PERMISSION_OK', { teamId: verifiedTeamId, role: submittedByRole });
      log('FLEX_RECOVERY_PERMISSION_OK', { teamId: verifiedTeamId });
      stage = 'prepare';
      const safeWeekNum = Math.max(1, Math.min(35, Number.isInteger(rawWeekNum) ? rawWeekNum : 1));
      const safeWeekId = `week_${safeWeekNum}`;
      const safeWeekLabel = String(body.weekLabel || `Tuần ${safeWeekNum}`).slice(0, 40);
      const safeEventDate = (rawEventDate || new Date().toISOString().split('T')[0]).slice(0, 30);
      const safeSubjectOrPeriod = String(body.subjectOrPeriod || '').trim().slice(0, 120);
      const safeConfigVersion = Math.max(1, Math.floor(Number(body.configVersion) || 1));
      const safeClassId = String(body.classId || verifiedWorkspaceId).slice(0, 128);
      const safeAcademicYearId = String(body.academicYearId || '').slice(0, 60);

      const writes: Array<Record<string, unknown>> = [];
      const createdIds: string[] = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const eventType =
          it.eventType === 'common_violation' ||
          it.eventType === 'special_violation' ||
          it.eventType === 'excused_absence' ||
          it.eventType === 'speaking' ||
          it.eventType === 'other_bonus'
            ? it.eventType
            : 'common_violation';
        const originalContent = String(it.originalContent || '').trim().slice(0, 1000);
        if (!originalContent) continue;

        const docId = `${idempotencyKey}_${i}`.slice(0, 120);
        createdIds.push(docId);

        const qty = Math.max(1, Math.min(100, Math.floor(Number(it.quantity) || 1)));
        // BẤT BIẾN SERVER: excused_absence và other_bonus khi gửi lên LUÔN có configuredPoint = 0 và approvedPoint = 0
        const rawConfiguredPt =
          eventType === 'excused_absence' || eventType === 'other_bonus'
            ? 0
            : Math.max(0, Math.min(10000, Number(it.configuredPoint) || 0));
        const severity =
          eventType === 'special_violation'
            ? 'special'
            : eventType === 'common_violation'
              ? 'normal'
              : eventType === 'excused_absence'
                ? 'neutral'
                : 'positive';

        // Mọi phiếu gửi lên LUÔN ở trạng thái chờ duyệt / cần xác minh với approvedPoint = 0 (không tự cộng/trừ điểm trước khi GVCN duyệt)
        const recordStatus =
          it.needsConfirmation === true ? 'needs_confirmation' : 'pending';

        const safeSource = isOfficer ? 'team_leader_entry' :
          it.source === 'team_leader_entry' ||
          it.source === 'teacher_entry' ||
          it.source === 'attendance_sync' ||
          it.source === 'legacy_migration'
            ? it.source
            : isOfficer
              ? 'team_leader_entry'
              : 'teacher_entry';
        const safeAttendanceRefId = isOfficer ? '' : String(it.attendanceRefId || '').trim().slice(0, 128);
        const safeNeedsReconciliation = it.needsReconciliation === true;

        const fields: Record<string, unknown> = {
          ownerUid: { stringValue: verifiedOwnerUid },
          workspaceId: { stringValue: verifiedWorkspaceId },
          classId: { stringValue: safeClassId },
          academicYearId: { stringValue: safeAcademicYearId },
          studentId: { stringValue: verifiedStudentId.slice(0, 60) },
          studentCode: { stringValue: verifiedStudentCode.slice(0, 40) },
          studentName: { stringValue: (verifiedStudentName || verifiedStudentCode).slice(0, 150) },
          teamId: { integerValue: String(verifiedTeamId) },
          weekId: { stringValue: safeWeekId },
          weekNumber: { integerValue: String(safeWeekNum) },
          weekLabel: { stringValue: safeWeekLabel },
          eventDate: { stringValue: safeEventDate },
          subjectOrPeriod: { stringValue: safeSubjectOrPeriod },
          eventType: { stringValue: eventType },
          originalContent: { stringValue: originalContent },
          normalizedContent: { stringValue: String(it.normalizedContent || originalContent.toLowerCase()).slice(0, 1000) },
          categoryId: {
            stringValue:
              eventType === 'excused_absence'
                ? 'EXCUSED_ABSENCE'
                : String(it.categoryId || eventType).slice(0, 80),
          },
          categoryName: {
            stringValue:
              eventType === 'excused_absence'
                ? String(it.categoryName || 'Vắng có phép').slice(0, 200)
                : String(it.categoryName || originalContent).slice(0, 200),
          },
          severity: { stringValue: severity },
          quantity: { integerValue: String(qty) },
          configuredPoint: { doubleValue: rawConfiguredPt },
          approvedPoint: { doubleValue: 0 },
          configVersion: { integerValue: String(safeConfigVersion) },
          status: { stringValue: recordStatus },
          classificationNote: { stringValue: String(it.classificationNote || '').slice(0, 500) },
          idempotencyKey: { stringValue: idempotencyKey },
          submittedBy: { stringValue: submittedBy.slice(0, 150) },
          submittedByUid: { stringValue: decoded.uid },
          submittedByRole: { stringValue: submittedByRole.slice(0, 60) },
          submittedAtMs: { integerValue: String(nowMs) },
          approvedBy: { stringValue: '' },
          approvedByUid: { stringValue: '' },
          approvedAtMs: { integerValue: '0' },
          adjustmentReason: { stringValue: '' },
          note: { stringValue: String(it.note || '').slice(0, 600) },
          source: { stringValue: safeSource },
          attendanceRefId: { stringValue: safeAttendanceRefId },
          needsReconciliation: { booleanValue: safeNeedsReconciliation },
          updatedAtMs: { integerValue: String(nowMs) },
        };

        const docPath = `users/${verifiedOwnerUid}/workspaces/${verifiedWorkspaceId}/flexible_emulation_records/${docId}`;
        writes.push({
          update: {
            name: getFirestoreDocumentResourceName(docPath),
            fields,
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        });
      }

      if (writes.length === 0) {
        res.status(400).json({
          ok: false,
          code: 'NO_VALID_ITEMS',
          missingFields: ['items.originalContent'],
          error: 'Không có mục ghi nhận hợp lệ nào để lưu (thiếu nội dung gốc originalContent).',
        });
        return;
      }

      stage = 'runQuery';
      log('FLEX_DUPLICATE_CHECK_START');
      const parentPath = `users/${verifiedOwnerUid}/workspaces/${verifiedWorkspaceId}`;
      const qResp = await fetchWithTimeout(`${baseUrl}/${parentPath}:runQuery`, {
        method: 'POST', headers: fsHeaders,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'flexible_emulation_records' }],
            where: { fieldFilter: isOfficer ? {
              field: { fieldPath: 'teamId' }, op: 'EQUAL', value: { integerValue: String(verifiedTeamId) },
            } : {
              field: { fieldPath: 'studentCode' }, op: 'EQUAL', value: { stringValue: verifiedStudentCode },
            } },
          },
        }),
      }, DEFAULT_FIRESTORE_REST_TIMEOUT_MS);
      if (!qResp.ok) {
        await logFirestoreFailure('FLEX_READ_PROBE_ERROR', qResp);
        res.status(qResp.status === 403 ? 403 : 503).json({ ok: false, code: 'FLEX_DUPLICATE_CHECK_FAILED', error: 'Không kiểm tra được phiếu trùng trên máy chủ. Chưa gửi phiếu; vui lòng thử lại hoặc báo GVCN.' });
        return;
      }
      log('FLEX_READ_PROBE_OK');
            type FsValue = { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean };
      type FsDoc = { name: string; fields: Record<string, FsValue> };
      const rows = await qResp.json() as Array<{ document?: FsDoc }>;
      const previous = rows.flatMap(r => r.document ? [r.document] : []);
      log('FLEX_DUPLICATE_CHECK_OK', { rowCount: previous.length });
      stage = 'compare';
      try {
        const inputDocs = writes.map(w => w.update as FsDoc);
        const value = (d: FsDoc, k: string) => {
          const f = d.fields?.[k];
          if (!f) return '';
          if (typeof f === 'object') {
            return String(f.stringValue ?? f.integerValue ?? f.doubleValue ?? f.booleanValue ?? '');
          }
          return String(f);
        };
        const event = (d: FsDoc): DuplicateEvent => ({ studentId: value(d, 'studentId'), studentCode: value(d, 'studentCode'), eventDate: value(d, 'eventDate'), subjectOrPeriod: value(d, 'subjectOrPeriod'), eventType: value(d, 'eventType'), originalContent: value(d, 'originalContent'), status: value(d, 'status'), categoryId: value(d, 'categoryId') });
        const getDocId = (name: string) => (name ? name.split('/').pop() || '' : '');
        const sameIds = inputDocs.map(d => previous.find(old => getDocId(old.name) === getDocId(d.name)));
        const replayFields = ['submittedByUid', 'idempotencyKey', 'studentCode', 'studentId', 'eventDate', 'subjectOrPeriod', 'originalContent', 'quantity'];
        const matchesAllReplay = sameIds.every((old, i) => {
          if (!old) return false;
          return replayFields.every(k => {
            const v1 = value(old, k);
            const v2 = value(inputDocs[i], k);
            const m = v1 === v2;
            if (!m) log('REPLAY_MISMATCH', { field: k });
            return m;
          });
        });
        if (matchesAllReplay) {
          log('FLEX_SUBMIT_REPLAY_OK', { count: createdIds.length });
          res.json({ ok: true, deduplicated: true, createdIds });
          return;
        }
        if (sameIds.some(Boolean)) {
          res.status(409).json({ ok: false, code: 'FLEX_REQUEST_CONFLICT', error: 'Mã lần gửi đã tồn tại với nội dung khác. Chưa tạo phiếu mới.' });
          return;
        }
        const suspect = inputDocs.some((d, i) => previous.some(old => isSuspectedDuplicate(event(d), event(old))) || inputDocs.slice(0, i).some(old => isSuspectedDuplicate(event(d), event(old))));
        log('FLEX_DUPLICATE_CHECK_RESULT', { suspect });
        if (suspect) {
          res.status(409).json({ ok: false, code: 'FLEX_DUPLICATE_SUSPECTED', error: 'Nghi trùng sự việc: đã có ghi nhận tương tự cho học sinh và ngày này hoặc trùng ngay trong lần nhập. Chưa tạo phiếu. Hãy đối chiếu, ghi rõ buổi/tiết nếu là sự việc khác; nếu phiếu cũ thiếu thời điểm, cần GVCN xác minh trước.' });
          return;
        }
        stage = 'commit';
        log('FLEX_COMMIT_START', { count: writes.length });
        const commitResp = await fetchWithTimeout(`${baseUrl}:commit`, {
          method: 'POST', headers: fsHeaders, body: JSON.stringify({ writes }),
        }, DEFAULT_FIRESTORE_REST_TIMEOUT_MS);
        if (!commitResp.ok) {
          await logFirestoreFailure('FLEX_COMMIT_ERROR', commitResp);
          const conflict = commitResp.status === 409 || commitResp.status === 412;
          res.status(conflict ? 409 : commitResp.status === 403 ? 403 : 502).json({ ok: false, code: conflict ? 'FLEX_RETRY_CONFLICT' : 'FIRESTORE_COMMIT_FAILED', error: conflict ? 'Có thay đổi đồng thời. Hãy thử gửi lại để kiểm tra dữ liệu trên máy chủ.' : commitResp.status === 403 ? 'Firestore từ chối quyền ghi phiếu (COMMIT_403). Báo GVCN đối chiếu Rules của cơ sở dữ liệu đang sử dụng. Không tạo lại mã lần gửi.' : 'Không xác nhận được lưu phiếu trên máy chủ. Hãy thử lại cùng nội dung.' });
          return;
        }
        log('FLEX_SUBMIT_COMMIT_OK', { createdCount: createdIds.length });
        log('FLEX_RECOVERY_COMMIT_OK', { createdCount: createdIds.length });
        stage = 'verify';
        // Commit acknowledged. Read using the same Firebase ID token, never admin bypass.
        // A failed verification retains the request ID for a safe retry; never write again here.
        const readbacks = await Promise.all(inputDocs.map(async expected => {
          const id = getDocId(expected.name);
          const response = await fetchWithTimeout(`${baseUrl}/${parentPath}/flexible_emulation_records/${encodeURIComponent(id)}`, {
            method: 'GET', headers: fsHeaders,
          }, DEFAULT_FIRESTORE_REST_TIMEOUT_MS);
          if (!response.ok) return false;
          const actual = await response.json() as FsDoc;
          const actualFields = actual.fields as Record<string, FsValue & { timestampValue?: string }>;
          return replayFields.every(k => value(actual, k) === value(expected, k)) &&
            value(actual, 'ownerUid') === verifiedOwnerUid &&
            value(actual, 'workspaceId') === verifiedWorkspaceId &&
            value(actual, 'teamId') === String(verifiedTeamId) &&
            Boolean(actualFields?.createdAt?.timestampValue && actualFields?.updatedAt?.timestampValue);
        }));
        if (!readbacks.every(Boolean)) {
          log('FLEX_RECOVERY_SERVER_VERIFY_ERROR', { count: readbacks.length, verifiedCount: readbacks.filter(Boolean).length });
          res.status(503).json({ ok: false, code: 'FLEX_VERIFY_PENDING', error: 'Máy chủ đã phản hồi ghi phiếu nhưng chưa đọc lại được đầy đủ. Giữ nguyên nội dung và mã lần gửi; kiểm tra Phiếu đã gửi trước khi thử lại.' });
          return;
        }
        log('FLEX_RECOVERY_SERVER_VERIFY_OK', { verifiedCount: readbacks.length });
        res.json({ ok: true, deduplicated: false, createdIds });
      } catch (err) {
        log('FLEX_COMMIT_ERROR', { errorName: err instanceof Error ? err.name : 'UnknownError' });
        res.status(500).json({ ok: false, code: 'FLEX_COMMIT_EXCEPTION', error: 'Lỗi ngoại lệ khi lưu bản ghi thi đua.' });
        return;
      }
    } catch (error) {
      log(stage === 'runQuery' ? 'FLEX_DUPLICATE_CHECK_ERROR' : stage === 'commit' ? 'FLEX_TRANSACTION_ERROR' : 'FLEX_SUBMIT_ERROR', { errorName: error instanceof Error ? error.name : 'UnknownError' });
      res.status(500).json({
        ok: false,
        code: 'FLEXIBLE_SUBMIT_ERROR',
        error: 'Lỗi máy chủ khi lưu ghi nhận thi đua.',
      });
    }
  });

  app.post(
    '/api/gemini/flexible-emulation-analysis',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res) => {
      const timing = req.requestTiming ?? {
        requestStartedAtMs: Date.now(),
        authVerifyMs: 0,
        teacherApprovalMs: 0,
      };
      const disconnect = createResponseDisconnectController(res);
      let vaultFetchMs = 0;
      let vaultDecryptMs = 0;
      const telemetryRef: { current: GeminiExecutionTelemetry | null } = { current: null };

      try {
        const body = (req.body || {}) as {
          classId?: string;
          ownerUid?: string;
          model?: string;
          studentLabel?: string;
          className?: string;
          schoolYear?: string;
          timeRangeLabel?: string;
          overview?: Record<string, unknown>;
          violationBreakdown?: Array<{
            categoryName?: string;
            severity?: string;
            count?: number;
            totalDeductedPoints?: number;
            latestEventDate?: string;
          }>;
          positiveContributions?: Array<{
            eventDate?: string;
            eventType?: string;
            content?: string;
            approvedPoint?: number;
          }>;
          weeklySeries?: Array<{
            weekLabel?: string;
            officialScore?: number;
            violationCount?: number;
            speakingCount?: number;
            otherBonusCount?: number;
          }>;
          teacherNote?: string;
        };

        const [classCheck, resolved] = await Promise.all([
          verifyTeacherClassOwnership(req.authUser!, body.classId, body.ownerUid),
          resolveTeacherGeminiClient(req.authUser!),
        ]);
        vaultFetchMs = resolved.timing.vaultFetchMs;
        vaultDecryptMs = resolved.timing.vaultDecryptMs;

        if (!classCheck.ok) {
          res.status(classCheck.status).json({ error: classCheck.error, code: classCheck.code });
          return;
        }
        if (!resolved.ok) {
          res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
          return;
        }

        const safeStudentLabel = redactSensitivePiiForAi(String(body.studentLabel || 'Học sinh').slice(0, 80));
        const safeTimeRange = redactSensitivePiiForAi(String(body.timeRangeLabel || 'Giai đoạn đang xem').slice(0, 100));
        const safeOverview = JSON.stringify(body.overview || {}).slice(0, 1200);
        const safeViolations = Array.isArray(body.violationBreakdown)
          ? body.violationBreakdown
              .slice(0, 20)
              .map(
                (v) =>
                  `- ${redactSensitivePiiForAi(String(v.categoryName || ''))} (${v.severity === 'special' ? 'Vi phạm đặc biệt' : 'Thông thường'}): ${Number(v.count || 0)} lần, trừ ${Number(v.totalDeductedPoints || 0)} điểm, gần nhất ${String(v.latestEventDate || '')}`
              )
              .join('\n')
          : '';
        const safePositives = Array.isArray(body.positiveContributions)
          ? body.positiveContributions
              .slice(0, 20)
              .map(
                (p) =>
                  `- [${String(p.eventDate || '')}] ${p.eventType === 'speaking' ? 'Phát biểu' : 'Việc làm tốt'}: ${redactSensitivePiiForAi(String(p.content || '').slice(0, 200))} (+${Number(p.approvedPoint || 0)}đ)`
              )
              .join('\n')
          : '';
        const safeWeekly = Array.isArray(body.weeklySeries)
          ? body.weeklySeries
              .slice(0, 35)
              .map(
                (w) =>
                  `${String(w.weekLabel || '')}: ${Number(w.officialScore ?? 0)}đ (VP: ${Number(w.violationCount || 0)}, PB: ${Number(w.speakingCount || 0)}, Việc tốt: ${Number(w.otherBonusCount || 0)})`
              )
              .join(' | ')
          : '';
        const safeTeacherNote = redactSensitivePiiForAi(String(body.teacherNote || '').slice(0, 500));

        const excusedAbsenceCount = Number(
          (body.overview as Record<string, unknown> | undefined)?.excusedAbsenceCount || 0
        );
        const unexcusedAbsenceCount = Number(
          (body.overview as Record<string, unknown> | undefined)?.unexcusedAbsenceCount || 0
        );

        const systemInstruction = `Bạn là trợ lý sư phạm chuyên nghiệp hỗ trợ Giáo viên chủ nhiệm THPT tại Việt Nam phân tích quá trình rèn luyện cá nhân học sinh từ DỮ LIỆU THI ĐUA ĐÃ ĐƯỢC GVCN XÁC MINH.
NGUYÊN TẮC BẮT BUỘC:
1. Chỉ dựa hoàn toàn trên số liệu và sự việc đã xác minh được cung cấp. TUYỆT ĐỐI KHÔNG bịa đặt thêm lỗi vi phạm, số liệu hay sự việc không có trong dữ liệu.
2. Không sử dụng ngôn ngữ dán nhãn tiêu cực, quy chụp phẩm chất hoặc xúc phạm học sinh; luôn khách quan, nhân văn, tôn trọng và mang tính xây dựng.
3. TUYỆT ĐỐI KHÔNG tự quy đổi điểm thi đua sang mức xếp loại rèn luyện chính thức (Tốt/Khá/Đạt/Chưa đạt theo Thông tư 22) thay cho quyết định sư phạm của GVCN.
4. QUY TẮC BẮT BUỘC VỀ VẮNG CÓ PHÉP: Số lượt "Vắng có phép" là dữ liệu chuyên cần trung tính (0 điểm, KHÔNG phải vi phạm kỷ luật). TUYỆT ĐỐI KHÔNG gọi vắng có phép là lỗi vi phạm, KHÔNG gộp vào số lỗi vi phạm, KHÔNG suy diễn lý do sức khỏe hay hoàn cảnh gia đình. Nếu học sinh vắng có phép nhiều lần trong kỳ, chỉ nêu khách quan ở góc độ quan tâm, hỏi thăm và hỗ trợ bổ sung kiến thức bài học bị lỡ.
5. Mọi bản nháp nhận xét đều để GVCN rà soát và chỉnh sửa trước khi sử dụng chính thức.
6. Trả lời bằng tiếng Việt chuẩn mực, súc tích, đúng định dạng JSON theo schema.`;

        const userPrompt = [
          `ĐỐI TƯỢNG PHÂN TÍCH (ĐÃ ẨN PII NHẠY CẢM): ${safeStudentLabel} — Lớp ${redactSensitivePiiForAi(String(body.className || '').slice(0, 30))} (${redactSensitivePiiForAi(String(body.schoolYear || '').slice(0, 30))})`,
          `KHOẢNG THỜI GIAN ĐANG XÉT: ${safeTimeRange}`,
          `TỔNG QUAN SỐ LIỆU ĐÃ DUYỆT: ${safeOverview}`,
          `THỐNG KÊ CHUYÊN CẦN RIÊNG (KHÔNG TÍNH VẮNG CÓ PHÉP LÀ VI PHẠM): Vắng có phép (0 điểm): ${excusedAbsenceCount} lượt | Vắng không phép: ${unexcusedAbsenceCount} lượt.`,
          `CHI TIẾT CÁC LOẠI VI PHẠM ĐÃ DUYỆT:\n${safeViolations || '(Không ghi nhận vi phạm nào trong khoảng thời gian này.)'}`,
          `ĐÓNG GÓP TÍCH CỰC & VIỆC LÀM TỐT ĐÃ DUYỆT:\n${safePositives || '(Chưa ghi nhận phát biểu/việc làm tốt trong khoảng thời gian này.)'}`,
          `DIỄN BIẾN ĐIỂM THEO TUẦN:\n${safeWeekly || '(Chưa có chuỗi dữ liệu nhiều tuần.)'}`,
          safeTeacherNote ? `GHI CHÚ BỔ SUNG CỦA GVCN: ${safeTeacherNote}` : '',
        ]
          .filter(Boolean)
          .join('\n\n');

        const activeModel = resolveEffectiveGeminiModel(body.model);
        const totalTimeoutMs = computeGeminiBudgetMs(timing.requestStartedAtMs);

        const parsed = await generateJsonWithRetry<{
          strengths?: string;
          recurringViolations?: string;
          progressTrend?: string;
          pedagogicalMeasures?: string;
          parentCommunicationDraft?: string;
          weeklyCommentDraft?: string;
          monthlyCommentDraft?: string;
          semesterCommentDraft?: string;
          yearEndCommentDraft?: string;
        }>(
          resolved.ai,
          {
            model: activeModel,
            contents: userPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  strengths: { type: Type.STRING, description: 'Tóm tắt điểm mạnh nổi bật dựa trên dữ liệu đã duyệt.' },
                  recurringViolations: { type: Type.STRING, description: 'Tóm tắt hành vi/lỗi vi phạm lặp lại (nếu có) một cách khách quan.' },
                  progressTrend: { type: Type.STRING, description: 'Đánh giá xu hướng tiến bộ hoặc biến động rèn luyện theo thời gian.' },
                  pedagogicalMeasures: { type: Type.STRING, description: 'Gợi ý biện pháp giáo dục, nhắc nhở, động viên phù hợp cho GVCN.' },
                  parentCommunicationDraft: { type: Type.STRING, description: 'Gợi ý nội dung trao đổi phối hợp phụ huynh lịch sự, tích cực.' },
                  weeklyCommentDraft: { type: Type.STRING, description: 'Bản nháp nhận xét ngắn theo tuần.' },
                  monthlyCommentDraft: { type: Type.STRING, description: 'Bản nháp nhận xét theo tháng.' },
                  semesterCommentDraft: { type: Type.STRING, description: 'Bản nháp nhận xét cuối học kỳ (không tự gán xếp loại chính thức).' },
                  yearEndCommentDraft: { type: Type.STRING, description: 'Bản nháp nhận xét cuối năm học (không tự gán xếp loại chính thức).' },
                },
                required: [
                  'strengths',
                  'recurringViolations',
                  'progressTrend',
                  'pedagogicalMeasures',
                  'parentCommunicationDraft',
                  'weeklyCommentDraft',
                  'monthlyCommentDraft',
                  'semesterCommentDraft',
                  'yearEndCommentDraft',
                ],
              },
            },
          },
          (data) => Boolean(data && String(data.strengths || '').trim().length > 0),
          {
            maxAttempts: DEFAULT_GEMINI_MAX_ATTEMPTS,
            totalTimeoutMs,
            perAttemptTimeoutMs: Math.min(DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs),
            minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
            parentSignal: disconnect.signal,
            onTelemetry: (t) => {
              telemetryRef.current = t;
            },
          }
        );

        if (!res.headersSent) {
          res.json({
            strengths: String(parsed.strengths || '').trim(),
            recurringViolations: String(parsed.recurringViolations || '').trim(),
            progressTrend: String(parsed.progressTrend || '').trim(),
            pedagogicalMeasures: String(parsed.pedagogicalMeasures || '').trim(),
            parentCommunicationDraft: String(parsed.parentCommunicationDraft || '').trim(),
            weeklyCommentDraft: String(parsed.weeklyCommentDraft || '').trim(),
            monthlyCommentDraft: String(parsed.monthlyCommentDraft || '').trim(),
            semesterCommentDraft: String(parsed.semesterCommentDraft || '').trim(),
            yearEndCommentDraft: String(parsed.yearEndCommentDraft || '').trim(),
            disclaimer:
              'Bản phân tích và gợi ý nhận xét được tạo từ dữ liệu đã duyệt để tham khảo. GVCN cần rà soát, chỉnh sửa và trực tiếp quyết định nhận xét cũng như xếp loại rèn luyện chính thức.',
          });
        }
      } catch (error) {
        const classified = classifyGeminiApiError(
          error,
          'generate',
          resolveEffectiveGeminiModel((req.body as { model?: string } | undefined)?.model)
        );
        console.error('Gemini flexible-emulation-analysis error:', classified.code, sanitizeForLog(error));
        if (!res.headersSent) {
          res.status(classified.status).json({ error: classified.message, code: classified.code });
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/workspace/reset-test-data',
    requireApprovedTeacher,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const authUser = req.authUser;
        if (!authUser) {
          return res.status(401).json({ success: false, error: 'Chưa xác thực người dùng.', code: 'UNAUTHENTICATED' });
        }

        let bodyObj = req.body;
        if (typeof bodyObj === 'string') {
          try {
            bodyObj = JSON.parse(bodyObj);
          } catch {
            bodyObj = {};
          }
        }

        const { workspaceId, confirmText } = bodyObj || {};
        if (!workspaceId || typeof workspaceId !== 'string' || workspaceId.trim() === '') {
          return res.status(400).json({ success: false, error: 'Thiếu mã workspaceId không gian lớp học cần dọn dẹp.', code: 'INVALID_WORKSPACE' });
        }

        const cleanConfirm = String(confirmText || '').trim().toUpperCase();
        if (cleanConfirm !== 'XOA DU LIEU TEST') {
          return res.status(400).json({ success: false, error: 'Chuỗi xác nhận không chính xác. Vui lòng gõ chính xác "XOA DU LIEU TEST".', code: 'INVALID_CONFIRM_TEXT' });
        }

        if (!adminDb) {
          return res.status(500).json({ success: false, error: 'Firebase Admin SDK (adminDb) chưa sẵn sàng trên máy chủ.', code: 'ADMIN_DB_NOT_INITIALIZED' });
        }

        const uid = authUser.uid;
        const cleanWorkspaceId = workspaceId.trim();

        const wsRef = adminDb.collection('users').doc(uid).collection('saved_workspaces').doc(cleanWorkspaceId);
        const wsSnap = await wsRef.get();
        const activeConfigRef = adminDb.collection('users').doc(uid).collection('class_configs').doc('active_workspace');
        const activeConfigSnap = await activeConfigRef.get();

        let isOwnerOrValid = wsSnap.exists;
        if (!isOwnerOrValid && activeConfigSnap.exists) {
          const cfgData = activeConfigSnap.data() || {};
          const safeSchool = normalizeSlugServer(String(cfgData.schoolName || ''), 'school');
          const safeClass = normalizeSlugServer(String(cfgData.className || ''), 'class');
          const safeYear = normalizeSlugServer(String(cfgData.schoolYear || ''), 'year');
          const activeWsKey = `${safeSchool}_${safeClass}_${safeYear}`.slice(0, 120);
          if (cleanWorkspaceId === activeWsKey || cleanWorkspaceId === String(cfgData.className || '')) {
            isOwnerOrValid = true;
          }
        }

        if (!isOwnerOrValid && !authUser.isAdmin) {
          return res.status(403).json({ success: false, error: 'Bạn không có quyền quản trị hoặc không sở hữu không gian lớp học này.', code: 'FORBIDDEN_WORKSPACE' });
        }

        const whitelistSubcollections = [
          'flexible_emulation_records',
          'flexible_emulation_team_packets',
          'flexible_emulation_weeks',
          'flexible_emulation_audit_logs',
          'emulation_drafts',
          'emulation_weeks',
          'emulation_adjustments',
          'attendance',
          'monitor_attendance_drafts',
          'tickets',
          'audit_logs',
          'plans',
          'youth',
          'labor_schedule_drafts',
          'labor_hygiene_drafts',
        ];

        const deletedCounts: Record<string, number> = {};
        let totalDeleted = 0;

        const wsDocRef = adminDb.collection('users').doc(uid).collection('workspaces').doc(cleanWorkspaceId);

        for (const subCol of whitelistSubcollections) {
          const subColRef = wsDocRef.collection(subCol);
          let countForSub = 0;

          while (true) {
            const snapshot = await subColRef.limit(400).get();
            if (snapshot.empty) break;

            const batch = adminDb.batch();
            snapshot.docs.forEach((docSnap) => {
              batch.delete(docSnap.ref);
            });
            await batch.commit();

            countForSub += snapshot.size;
            totalDeleted += snapshot.size;

            if (snapshot.size < 400) break;
          }

          deletedCounts[subCol] = countForSub;
        }

        console.info(`[ResetTestData] User ${uid} cleaned workspace ${cleanWorkspaceId}. Total deleted: ${totalDeleted} docs.`);
        return res.json({
          success: true,
          message: `Đã dọn sạch thành công ${totalDeleted} bản ghi dữ liệu thử nghiệm trong không gian lớp học.`,
          deletedCounts,
          totalDeleted,
        });
      } catch (error) {
        console.error('Reset test data error:', sanitizeForLog(error));
        return res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : 'Lỗi máy chủ khi dọn dẹp dữ liệu thử nghiệm.',
          code: 'RESET_TEST_DATA_FAILED',
        });
      }
    }
  );

  // Explicit JSON 404 for any unmatched /api/* route (never fall through to HTML)
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'Không tìm thấy đường dẫn API yêu cầu.',
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  return app;
}

const app = createApiApp();
export default app;

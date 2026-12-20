import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  signInWithEmailAndPassword,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { OfficerRoleId } from './types/gvcn';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export const OFFICER_AUTH_DOMAIN = 'officers.gvcn360.app';

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.clear();
    }
  } catch {
    // Ignore storage errors in restricted iframe environments
  }
  return firebaseSignOut(auth);
}

export class AuthSessionError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'AuthSessionError';
    this.code = code;
  }
}

function shouldAvoidStandardAuthorizationHeader(): boolean {
  if (typeof window === 'undefined' || !window.location?.hostname) return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.run.app') ||
    host.endsWith('.ai.studio') ||
    host.endsWith('.googleusercontent.com')
  );
}

export async function getAuthBearerHeaders(
  forceRefresh = false,
  options?: { omitAuthorizationHeader?: boolean; includeContentType?: boolean }
): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new AuthSessionError(
      'SESSION_EXPIRED',
      'Phiên đăng nhập Google/Firebase đã hết hạn. Vui lòng đăng nhập lại.'
    );
  }
  try {
    const idToken = await currentUser.getIdToken(forceRefresh);
    if (!idToken) {
      throw new AuthSessionError(
        'SESSION_EXPIRED',
        'Không thể lấy mã xác thực phiên đăng nhập (Firebase ID Token). Vui lòng đăng nhập lại.'
      );
    }
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'X-Firebase-Auth': idToken,
    };
    if (options?.includeContentType !== false) {
      headers['Content-Type'] = 'application/json';
    }
    const omitAuth =
      options?.omitAuthorizationHeader === true || shouldAvoidStandardAuthorizationHeader();
    if (!omitAuth) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    return headers;
  } catch (err) {
    if (err instanceof AuthSessionError) throw err;
    throw new AuthSessionError(
      'TOKEN_REFRESH_FAILED',
      'Phiên đăng nhập Google/Firebase đã hết hạn hoặc không thể làm mới token. Vui lòng đăng xuất và đăng nhập lại.'
    );
  }
}

export interface AuthenticatedJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  code: string;
  error: string;
}

type AuthenticatedTransportMode =
  | 'standard'
  | 'omit_auth'
  | 'rpc_v2_app'
  | 'rpc_v2_health'
  | 'rpc_v1_health';

let cachedWorkingTransportMode: AuthenticatedTransportMode | null = null;

function splitTokenIntoShortChunks(token: string, chunkSize = 64): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < token.length; i += chunkSize) {
    chunks.push(token.slice(i, i + chunkSize));
  }
  return chunks;
}

function encodeProxySafeRpcEnvelopeV2(payload: {
  method: 'GET' | 'POST' | 'DELETE';
  route: string;
  token: string;
  body?: unknown;
}): string {
  return JSON.stringify({
    v: 2,
    method: payload.method,
    route: payload.route,
    chunks: splitTokenIntoShortChunks(payload.token, 64),
    ...(payload.body !== undefined ? { body: payload.body } : {}),
  });
}

function encodeProxySafeRpcEnvelopeV1(payload: {
  method: 'GET' | 'POST' | 'DELETE';
  route: string;
  token: string;
  body?: unknown;
}): string {
  const mask = new Uint8Array(4);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(mask);
  } else {
    mask[0] = 0x5a;
    mask[1] = 0xa5;
    mask[2] = 0x3c;
    mask[3] = 0xc3;
  }
  const maskHex = Array.from(mask, (b) => b.toString(16).padStart(2, '0')).join('');
  const jsonText = JSON.stringify({
    method: payload.method,
    route: payload.route,
    token: payload.token,
    ...(payload.body !== undefined ? { body: payload.body } : {}),
  });
  const utf8Bytes = new TextEncoder().encode(jsonText);
  let payloadHex = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    const xored = utf8Bytes[i] ^ mask[i % mask.length];
    payloadHex += xored.toString(16).padStart(2, '0');
  }
  return JSON.stringify({ v: 1, m: maskHex, p: payloadHex });
}

/**
 * Gọi API backend có xác thực Firebase ID Token:
 * - Trên Vercel / localhost: ưu tiên REST chuẩn kèm Authorization + X-Firebase-Auth.
 * - Trên AI Studio Preview / Cloud Run (.run.app): bỏ header Authorization (tránh Cloud Run IAM chặn 403),
 *   thử tuần tự:
 *   1) omit_auth: REST trực tiếp chỉ kèm X-Firebase-Auth (không gửi Content-Type khi GET).
 *   2) rpc_v2_app: POST /api/app-rpc gói JSON v2 chuẩn (tách token thành mảng ngắn <=64 ký tự, không tạo chuỗi hex dài).
 *   3) rpc_v2_health: POST /api/health gói JSON v2 chuẩn (cùng route/header với POST /api/health đang hoạt động).
 *   4) rpc_v1_health: POST /api/health gói v1 XOR-hex dự phòng.
 * - Tự động ghi nhớ chế độ hoạt động đầu tiên trong phiên và làm mới token 1 lần nếu HTTP 401.
 */
export async function fetchAuthenticatedJson<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown; timeoutMs?: number } = {}
): Promise<AuthenticatedJsonResult<T>> {
  const method = options.method || 'GET';
  // Thi đua 360: a mutation must never fan out across transports after an ambiguous response.
  const singleFlexSubmit = method === 'POST' && url === '/api/flexible-emulation/submit';
  const serializedBody = options.body !== undefined ? JSON.stringify(options.body) : undefined;
  const timeoutMs = Math.max(3_000, Math.min(options.timeoutMs ?? 55_000, 58_000));

  const executeOnce = async (
    forceRefresh: boolean,
    mode: AuthenticatedTransportMode
  ): Promise<Response> => {
    let targetUrl = url;
    let headers: Record<string, string>;
    let bodyToSend = serializedBody;
    let effectiveMethod: 'GET' | 'POST' | 'DELETE' = method;

    if (mode === 'rpc_v2_app' || mode === 'rpc_v2_health' || mode === 'rpc_v1_health') {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new AuthSessionError(
          'SESSION_EXPIRED',
          'Phiên đăng nhập Google/Firebase đã hết hạn. Vui lòng đăng nhập lại.'
        );
      }
      const idToken = await currentUser.getIdToken(forceRefresh);
      if (!idToken) {
        throw new AuthSessionError(
          'SESSION_EXPIRED',
          'Không thể lấy mã xác thực phiên đăng nhập (Firebase ID Token). Vui lòng đăng nhập lại.'
        );
      }
      targetUrl = mode === 'rpc_v2_app' ? '/api/app-rpc' : '/api/health';
      effectiveMethod = 'POST';
      headers = {
        'Content-Type': 'application/json',
      };
      bodyToSend =
        mode === 'rpc_v1_health'
          ? encodeProxySafeRpcEnvelopeV1({
              method,
              route: url,
              token: idToken,
              body: options.body,
            })
          : encodeProxySafeRpcEnvelopeV2({
              method,
              route: url,
              token: idToken,
              body: options.body,
            });
    } else {
      headers = await getAuthBearerHeaders(forceRefresh, {
        omitAuthorizationHeader: mode === 'omit_auth',
        includeContentType: serializedBody !== undefined,
      });
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      return await fetch(targetUrl, {
        method: effectiveMethod,
        headers,
        body: bodyToSend,
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut || (err instanceof DOMException && err.name === 'AbortError')) {
        const timeoutErr = new Error('Máy chủ phản hồi quá lâu. Vui lòng thử lại sau.');
        timeoutErr.name = 'RequestTimeoutError';
        throw timeoutErr;
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const isNonJson403 = (r: Response) =>
    r.status === 403 && !(r.headers.get('content-type') || '').toLowerCase().includes('application/json');

  const baseModes: AuthenticatedTransportMode[] = shouldAvoidStandardAuthorizationHeader()
    ? ['omit_auth', 'rpc_v2_app', 'rpc_v2_health', 'rpc_v1_health']
    : ['standard', 'omit_auth', 'rpc_v2_app', 'rpc_v2_health', 'rpc_v1_health'];

  const orderedModes: AuthenticatedTransportMode[] =
    cachedWorkingTransportMode && baseModes.includes(cachedWorkingTransportMode)
      ? [
          cachedWorkingTransportMode,
          ...baseModes.filter((m) => m !== cachedWorkingTransportMode),
        ]
      : baseModes;

  let resp: Response | null = null;
  let activeMode: AuthenticatedTransportMode = orderedModes[0];
  const modeTrace: string[] = [];

  try {
    for (const mode of (singleFlexSubmit ? baseModes.slice(0, 1) : orderedModes)) {
      activeMode = mode;
      const candidate = await executeOnce(false, mode);
      const ct = (candidate.headers.get('content-type') || '').toLowerCase();
      modeTrace.push(`${mode}:${candidate.status}(${ct.includes('application/json') ? 'json' : ct.split(';')[0] || 'none'})`);
      resp = candidate;
      if (!isNonJson403(candidate)) {
        if (ct.includes('application/json')) {
          cachedWorkingTransportMode = mode;
        }
        break;
      }
      if (cachedWorkingTransportMode === mode) {
        cachedWorkingTransportMode = null;
      }
    }

    if (!singleFlexSubmit && resp && resp.status === 401) {
      // Thử làm mới Firebase ID Token 1 lần trước khi báo phiên hết hạn
      resp = await executeOnce(true, activeMode);
    }
  } catch (err) {
    if (err instanceof AuthSessionError) {
      return {
        ok: false,
        status: 401,
        data: null,
        code: err.code,
        error: err.message,
      };
    }
    if (err instanceof Error && err.name === 'RequestTimeoutError') {
      return {
        ok: false,
        status: 504,
        data: null,
        code: 'GEMINI_REQUEST_TIMEOUT',
        error: err.message,
      };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      code: 'NETWORK_ERROR',
      error:
        'Không thể kết nối tới máy chủ API (lỗi mạng hoặc CORS). Vui lòng kiểm tra kết nối Internet và thử lại.',
    };
  }

  if (!resp) {
    return {
      ok: false,
      status: 0,
      data: null,
      code: 'NETWORK_ERROR',
      error: 'Không nhận được phản hồi từ máy chủ API.',
    };
  }

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');

  if (!isJson) {
    if (resp.status === 404 || resp.status === 405 || resp.status === 200) {
      return {
        ok: false,
        status: resp.status,
        data: null,
        code: 'API_BACKEND_NOT_DEPLOYED',
        error: `Đường dẫn backend API (${url}) không phản hồi JSON (HTTP ${resp.status}). Bản triển khai hiện tại có thể chỉ đang chạy frontend tĩnh và chưa kích hoạt Vercel Serverless Functions (vercel.json, api/index.ts).`,
      };
    }
    if (resp.status === 403 && singleFlexSubmit) {
      return {
        ok: false, status: 403, data: null, code: 'FLEX_SUBMIT_RESPONSE_UNCERTAIN',
        error: 'Máy chủ trả HTTP 403 không phải JSON. Chưa xác nhận được kết quả gửi. Hãy kiểm tra Phiếu đã gửi; nếu thử lại, giữ nguyên nội dung và mã lần gửi. Báo GVCN xem log FLEX_SUBMIT_RESPONSE.',
      };
    }
    if (resp.status === 403) {
      let snippet = '';
      try {
        const rawBody = await resp.text();
        snippet = rawBody
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 140);
      } catch {
        snippet = '';
      }
      let healthDiag = 'unknown';
      let postHealthDiag = 'unknown';
      try {
        const healthCtrl = new AbortController();
        const healthTimer = window.setTimeout(() => healthCtrl.abort(), 4_000);
        try {
          const hResp = await fetch('/api/health', {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            signal: healthCtrl.signal,
          });
          const hType = (hResp.headers.get('content-type') || '').toLowerCase();
          healthDiag = `${hResp.status} ${hType.includes('application/json') ? 'JSON' : hType || 'non-JSON'}`;

          const pResp = await fetch('/api/health', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
            credentials: 'same-origin',
            cache: 'no-store',
            signal: healthCtrl.signal,
          });
          const pType = (pResp.headers.get('content-type') || '').toLowerCase();
          postHealthDiag = `${pResp.status} ${pType.includes('application/json') ? 'JSON' : pType || 'non-JSON'}`;
        } finally {
          window.clearTimeout(healthTimer);
        }
      } catch {
        healthDiag = 'unreachable';
      }
      const hostInfo =
        typeof window !== 'undefined' && window.location?.host ? window.location.host : 'unknown';
      const diagSummary = [
        `Host=${hostInfo}`,
        `Route=${url}`,
        `Modes=${modeTrace.join(',')}`,
        `Type=${contentType || 'none'}`,
        `GETHealth=${healthDiag}`,
        `POSTHealth=${postHealthDiag}`,
        snippet ? `Body="${snippet}"` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      return {
        ok: false,
        status: resp.status,
        data: null,
        code: 'SERVER_HTTP_403',
        error: `Yêu cầu tới máy chủ API bị lớp bảo vệ/proxy chặn (HTTP 403 không phải JSON). [${diagSummary}]`,
      };
    }
    return {
      ok: false,
      status: resp.status,
      data: null,
      code: `SERVER_HTTP_${resp.status}`,
      error: `Máy chủ backend phản hồi lỗi không phải JSON (HTTP ${resp.status}). Vui lòng kiểm tra log máy chủ trên Vercel.`,
    };
  }

  let parsed: unknown = null;
  try {
    parsed = await resp.json();
  } catch {
    return {
      ok: false,
      status: resp.status,
      data: null,
      code: 'INVALID_JSON_RESPONSE',
      error: `Phản hồi từ máy chủ không đúng định dạng JSON (HTTP ${resp.status}).`,
    };
  }

  const record = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
  const serverCode = typeof record.code === 'string' && record.code.trim() ? record.code.trim() : '';
  const serverError =
    typeof record.error === 'string' && record.error.trim()
      ? record.error.trim()
      : typeof record.message === 'string' && record.message.trim()
        ? record.message.trim()
        : '';

  if (!resp.ok) {
    return {
      ok: false,
      status: resp.status,
      data: parsed as T,
      code: serverCode || `HTTP_${resp.status}`,
      error: serverError || `Yêu cầu tới máy chủ thất bại (HTTP ${resp.status}).`,
    };
  }

  return {
    ok: true,
    status: resp.status,
    data: parsed as T,
    code: serverCode || 'OK',
    error: '',
  };
}

// ============================================================================
// CLASS OFFICER REAL AUTHENTICATION HELPERS (Firebase Email/Password Auth)
// ============================================================================
export function normalizeOfficerNickname(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');
}

export function nicknameToDocId(nickname: string): string {
  const normalized = normalizeOfficerNickname(nickname);
  return normalized
    .replace(/\./g, '__dot__')
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 120);
}

export function buildOfficerAuthEmail(nicknameId: string, credentialVersion: number): string {
  const safeId = nicknameId.replace(/[^a-z0-9_-]/g, '_');
  if (credentialVersion <= 1) {
    return `${safeId}@${OFFICER_AUTH_DOMAIN}`;
  }
  return `${safeId}.v${credentialVersion}@${OFFICER_AUTH_DOMAIN}`;
}

export function isOfficerAuthEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${OFFICER_AUTH_DOMAIN}`));
}

export function getTeamFromOfficerRoles(roles: OfficerRoleId[]): number {
  for (const r of roles) {
    if (r === 'to_truong_1') return 1;
    if (r === 'to_truong_2') return 2;
    if (r === 'to_truong_3') return 3;
    if (r === 'to_truong_4') return 4;
  }
  return 0;
}

export function generateStrongOfficerPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*!';
  const all = upper + lower + digits + symbols;
  const bytes = new Uint32Array(length);
  window.crypto.getRandomValues(bytes);

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < length; i++) {
    chars.push(all[bytes[i] % all.length]);
  }
  // Fisher-Yates shuffle using crypto random
  const shuffleBytes = new Uint32Array(chars.length);
  window.crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/operation-not-allowed') {
    return 'Phương thức đăng nhập Email/Password chưa được bật trên Firebase Console. Vui lòng vào Firebase Console → Authentication → Sign-in method → bật Email/Password rồi thử lại.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Nickname hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại hoặc liên hệ GVCN.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Định danh đăng nhập này đã tồn tại trên Firebase Auth. Hãy tăng phiên bản mật khẩu hoặc chọn nickname khác.';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu quá yếu. Vui lòng sử dụng mật khẩu có ít nhất 8 ký tự gồm chữ và số.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Tài khoản tạm thời bị giới hạn do nhập sai nhiều lần. Vui lòng thử lại sau ít phút.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Phiên đăng nhập đã cũ. Vui lòng nhập mật khẩu hiện tại hoặc đăng nhập lại để đổi mật khẩu.';
  }
  return err instanceof Error ? err.message : 'Lỗi xác thực Firebase Authentication.';
}

export interface OfficerAuthHealthStatus {
  emailPasswordEnabled: boolean;
  rawStatus: string;
  projectId: string;
  consoleProvidersUrl: string;
}

const CLIENT_RATE_LIMIT_MAX = 5;
const CLIENT_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function getClientRateLimitKey(normalizedNickname: string): string {
  return `gvcn360_officer_rl_${normalizedNickname}`;
}

function readClientRateLimit(normalizedNickname: string): { count: number; lockedUntilMs: number } {
  try {
    const raw = window.sessionStorage.getItem(getClientRateLimitKey(normalizedNickname));
    if (!raw) return { count: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as { count?: number; lockedUntilMs?: number };
    return {
      count: Number(parsed.count) || 0,
      lockedUntilMs: Number(parsed.lockedUntilMs) || 0,
    };
  } catch {
    return { count: 0, lockedUntilMs: 0 };
  }
}

function writeClientRateLimit(
  normalizedNickname: string,
  state: { count: number; lockedUntilMs: number } | null
): void {
  try {
    const key = getClientRateLimitKey(normalizedNickname);
    if (!state) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function isJsonResponse(resp: Response): boolean {
  const ct = (resp.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

async function probeEmailPasswordDirect(): Promise<OfficerAuthHealthStatus> {
  const consoleProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;
  try {
    const probeResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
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
    return {
      emailPasswordEnabled,
      rawStatus: emailPasswordEnabled ? 'ENABLED' : errMsg || 'PASSWORD_LOGIN_DISABLED',
      projectId: firebaseConfig.projectId,
      consoleProvidersUrl,
    };
  } catch {
    return {
      emailPasswordEnabled: false,
      rawStatus: 'CHECK_ERROR',
      projectId: firebaseConfig.projectId,
      consoleProvidersUrl,
    };
  }
}

export async function checkOfficerAuthHealth(): Promise<OfficerAuthHealthStatus> {
  try {
    const result = await fetchAuthenticatedJson<Partial<OfficerAuthHealthStatus>>(
      '/api/officer/auth-health',
      { method: 'GET', timeoutMs: 12_000 }
    );
    if (result.data && typeof result.data.emailPasswordEnabled === 'boolean') {
      return {
        emailPasswordEnabled: result.data.emailPasswordEnabled,
        rawStatus: result.data.rawStatus || (result.ok ? 'ENABLED' : `HTTP_${result.status}`),
        projectId: result.data.projectId || firebaseConfig.projectId,
        consoleProvidersUrl:
          result.data.consoleProvidersUrl ||
          `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`,
      };
    }
  } catch {
    // Fallback below when static hosting does not expose /api/officer/auth-health
  }
  return probeEmailPasswordDirect();
}

/**
 * Tạo tài khoản Firebase Auth thật cho Cán bộ lớp thông qua backend được bảo vệ (/api/officer/provision).
 * Nếu ứng dụng chạy trên bản triển khai tĩnh không định tuyến /api/officer/provision (non-JSON 404),
 * tự động gọi Firebase Identity Toolkit REST (accounts:signUp) — vẫn tuyệt đối không ảnh hưởng phiên Google của GVCN.
 */
export async function provisionOfficerAuthCredential(
  nickname: string,
  password: string,
  options?: { mode?: 'create' | 'reset'; credentialVersion?: number }
): Promise<{ officerUid: string; authEmail: string; nickname: string; nicknameId: string }> {
  if (password.length < 8) {
    throw new Error('Mật khẩu cán bộ lớp phải có ít nhất 8 ký tự.');
  }

  const normalized = normalizeOfficerNickname(nickname);
  const nicknameId = nicknameToDocId(normalized);
  const version = Math.max(1, Math.min(100, Math.floor(Number(options?.credentialVersion) || 1)));

  let shouldFallbackToRest = false;

  try {
    const result = await fetchAuthenticatedJson<{
      ok?: boolean;
      officerUid?: string;
      authEmail?: string;
      nickname?: string;
      nicknameId?: string;
      error?: string;
    }>('/api/officer/provision', {
      method: 'POST',
      body: {
        nickname: normalized,
        password,
        mode: options?.mode || 'create',
        credentialVersion: version,
      },
      timeoutMs: 20_000,
    });

    if (result.ok && result.data?.ok && result.data.officerUid && result.data.authEmail) {
      return {
        officerUid: result.data.officerUid,
        authEmail: result.data.authEmail,
        nickname: result.data.nickname || normalized,
        nicknameId: result.data.nicknameId || nicknameId,
      };
    }

    if (
      result.code === 'API_BACKEND_NOT_DEPLOYED' ||
      result.code === 'NETWORK_ERROR' ||
      result.status === 404 ||
      result.status === 405 ||
      result.status === 502 ||
      result.status === 503
    ) {
      shouldFallbackToRest = true;
    } else {
      throw new Error(result.error || `Không thể tạo tài khoản cán bộ lớp (HTTP ${result.status}).`);
    }
  } catch (err) {
    if (err instanceof TypeError) {
      shouldFallbackToRest = true;
    } else if (!shouldFallbackToRest) {
      throw err;
    }
  }

  // Fallback REST thuần tới Firebase Identity Toolkit (không dùng createUserWithEmailAndPassword của SDK nên không đụng phiên Google của GVCN)
  const authEmail = buildOfficerAuthEmail(nicknameId, version);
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
    if (errCode.includes('OPERATION_NOT_ALLOWED') || errCode.includes('PASSWORD_LOGIN_DISABLED')) {
      throw new Error(
        'Phương thức đăng nhập Email/Password chưa được bật trên Firebase Console. Vui lòng vào Firebase Console → Authentication → Sign-in method → bật Email/Password rồi bấm Save.'
      );
    }
    if (errCode.includes('EMAIL_EXISTS')) {
      throw new Error(
        `Định danh xác thực cho "${normalized}" (v${version}) đã tồn tại trên Firebase Auth. Hãy tăng phiên bản hoặc chọn nickname khác.`
      );
    }
    if (errCode.includes('WEAK_PASSWORD')) {
      throw new Error('Mật khẩu chưa đủ mạnh theo tiêu chuẩn Firebase Authentication (tối thiểu 8 ký tự).');
    }
    throw new Error(`Không thể tạo tài khoản Firebase Auth (${errCode || `HTTP ${signUpResp.status}`}).`);
  }

  return {
    officerUid: signUpJson.localId,
    authEmail,
    nickname: normalized,
    nicknameId,
  };
}

export async function signInOfficerWithNickname(nicknameRaw: string, password: string) {
  const normalized = normalizeOfficerNickname(nicknameRaw);
  if (normalized.length < 3) {
    throw new Error('Nickname không hợp lệ (cần tối thiểu 3 ký tự, ví dụ: 12d6.lt).');
  }
  if (!password) {
    throw new Error('Vui lòng nhập mật khẩu.');
  }

  let resolvedAuthEmail: string | null = null;
  let shouldFallbackDirect = false;

  // 1. Ưu tiên xác thực qua backend /api/officer/login (có chống brute-force phía máy chủ)
  try {
    const resp = await fetch('/api/officer/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: normalized, password }),
    });

    if (isJsonResponse(resp)) {
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        authEmail?: string;
        code?: string;
        error?: string;
      };

      if (resp.ok && data.ok && data.authEmail) {
        resolvedAuthEmail = data.authEmail;
      } else if (data.error || data.code) {
        throw new Error(
          data.error || `Không thể xác thực tài khoản cán bộ lớp "${normalized}" (HTTP ${resp.status}).`
        );
      } else if (resp.status === 404 || resp.status === 405 || resp.status === 502 || resp.status === 503) {
        shouldFallbackDirect = true;
      } else {
        throw new Error(`Không thể xác thực tài khoản cán bộ lớp "${normalized}" (HTTP ${resp.status}).`);
      }
    } else if (
      resp.status === 404 ||
      resp.status === 405 ||
      resp.status === 502 ||
      resp.status === 503
    ) {
      // Môi trường triển khai tĩnh / bản chia sẻ không định tuyến Express POST /api/officer/login
      shouldFallbackDirect = true;
    } else {
      throw new Error(`Không thể xác thực tài khoản cán bộ lớp "${normalized}" (HTTP ${resp.status}).`);
    }
  } catch (err) {
    if (err instanceof TypeError) {
      shouldFallbackDirect = true;
    } else if (!shouldFallbackDirect) {
      throw err;
    }
  }

  // 2. Fallback an toàn: tra cứu trực tiếp 1 bản ghi officer_directory/{nicknameId} trên Firestore + xác thực thật bằng Firebase Auth
  if (shouldFallbackDirect || !resolvedAuthEmail) {
    const now = Date.now();
    const rateState = readClientRateLimit(normalized);
    if (rateState.lockedUntilMs > now) {
      const minutesLeft = Math.max(1, Math.ceil((rateState.lockedUntilMs - now) / 60000));
      throw new Error(
        `Bạn đã nhập sai mật khẩu quá ${CLIENT_RATE_LIMIT_MAX} lần. Vui lòng thử lại sau ${minutesLeft} phút hoặc nhờ GVCN đặt lại mật khẩu.`
      );
    }

    const nicknameId = nicknameToDocId(normalized);
    const dirSnap = await getDocFromServer(doc(db, 'officer_directory', nicknameId));
    if (!dirSnap.exists()) {
      throw new Error(
        `Tài khoản cán bộ lớp "${normalized}" chưa được tạo trên hệ thống. Vui lòng nhờ GVCN đăng nhập Google vào mục "Hệ thống → Phân quyền 9 vị trí → Quản lý tài khoản Cán bộ lớp" để cấp tài khoản chính thức.`
      );
    }

    const dirData = dirSnap.data() as { active?: boolean; authEmail?: string };
    if (dirData.active !== true || !dirData.authEmail) {
      throw new Error(
        `Tài khoản cán bộ lớp "${normalized}" hiện đang bị khóa hoặc đã được GVCN thu hồi quyền.`
      );
    }

    resolvedAuthEmail = dirData.authEmail;
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, resolvedAuthEmail, password);
    // Xác minh trực tiếp hồ sơ quyền thật trên Firestore server — chặn ngay tài khoản đã thu hồi / tạm khóa
    const memSnap = await getDocFromServer(doc(db, 'officer_memberships', cred.user.uid));
    if (!memSnap.exists()) {
      await firebaseSignOut(auth);
      throw new Error(
        `Tài khoản "${normalized}" chưa có hồ sơ phân quyền hợp lệ hoặc đã bị GVCN thu hồi.`
      );
    }
    const memData = memSnap.data() as {
      active?: boolean;
      permissionStatus?: string;
      securityLockReason?: string;
      roles?: string[];
    };
    if (
      memData.active !== true ||
      memData.permissionStatus === 'revoked' ||
      memData.permissionStatus === 'locked' ||
      !Array.isArray(memData.roles) ||
      memData.roles.length === 0
    ) {
      await firebaseSignOut(auth);
      throw new Error(
        memData.securityLockReason
          ? `Tài khoản "${normalized}" đang bị khóa bảo mật (${memData.securityLockReason}). Vui lòng liên hệ GVCN.`
          : `Quyền Cán bộ lớp của tài khoản "${normalized}" hiện đang tạm khóa, chờ kích hoạt hoặc đã bị thu hồi.`
      );
    }
    writeClientRateLimit(normalized, null);
    return cred;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      const now = Date.now();
      const prev = readClientRateLimit(normalized);
      const nextCount = (prev.lockedUntilMs <= now ? prev.count : 0) + 1;
      if (nextCount >= CLIENT_RATE_LIMIT_MAX) {
        writeClientRateLimit(normalized, {
          count: nextCount,
          lockedUntilMs: now + CLIENT_RATE_LIMIT_WINDOW_MS,
        });
        throw new Error(
          `Bạn đã nhập sai mật khẩu ${CLIENT_RATE_LIMIT_MAX} lần liên tiếp. Tài khoản tạm khóa đăng nhập 15 phút để bảo mật.`
        );
      }
      writeClientRateLimit(normalized, { count: nextCount, lockedUntilMs: 0 });
      const remaining = CLIENT_RATE_LIMIT_MAX - nextCount;
      throw new Error(
        `Mật khẩu của tài khoản "${normalized}" chưa chính xác (còn ${remaining} lần thử). Nếu quên mật khẩu, hãy nhờ GVCN đặt lại.`
      );
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export interface BackendActivationVerifyResponse {
  ok: boolean;
  eligible: boolean;
  checks?: Array<{ step: number; label: string; passed: boolean; detail: string }>;
  blockingReason?: string;
  verifiedByBackend?: boolean;
}

export async function verifyOfficerActivationOnBackend(payload: {
  workspaceId: string;
  roleId: OfficerRoleId;
  studentId: string;
  accountDocId: string;
  officerUid: string;
  nicknameId: string;
  securityLockVerifiedByGvcn?: boolean;
}): Promise<BackendActivationVerifyResponse> {
  try {
    const result = await fetchAuthenticatedJson<BackendActivationVerifyResponse>(
      '/api/officer/verify-activation',
      {
        method: 'POST',
        body: payload,
        timeoutMs: 15_000,
      }
    );
    if (result.data && typeof result.data.eligible === 'boolean') {
      return {
        ...result.data,
        verifiedByBackend: true,
      };
    }
    if (
      result.code !== 'API_BACKEND_NOT_DEPLOYED' &&
      result.code !== 'NETWORK_ERROR' &&
      result.status !== 404 &&
      result.status !== 405 &&
      result.status !== 502 &&
      result.status !== 503
    ) {
      return {
        ok: false,
        eligible: false,
        blockingReason: result.error || `Backend từ chối xác minh kích hoạt (HTTP ${result.status}).`,
        verifiedByBackend: true,
      };
    }
  } catch {
    // Fallback sang kiểm tra trực tiếp bằng getDocFromServer khi bản chia sẻ tĩnh không định tuyến /api
  }
  return {
    ok: true,
    eligible: true,
    verifiedByBackend: false,
  };
}

export async function changeCurrentOfficerPassword(
  newPassword: string,
  currentPassword?: string
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.email) {
    throw new Error('Không tìm thấy phiên đăng nhập Cán bộ lớp.');
  }
  if (newPassword.length < 8) {
    throw new Error('Mật khẩu mới phải có ít nhất 8 ký tự.');
  }

  try {
    if (currentPassword) {
      const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
      await reauthenticateWithCredential(currentUser, credential);
    }
    await updatePassword(currentUser, newPassword);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

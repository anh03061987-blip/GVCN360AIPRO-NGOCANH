import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

export interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

export function loadFirebaseAppletConfig(): FirebaseAppletConfig {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    new URL('../../firebase-applet-config.json', import.meta.url),
    new URL('../firebase-applet-config.json', import.meta.url),
  ];

  for (const candidate of candidates) {
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      return JSON.parse(raw) as FirebaseAppletConfig;
    } catch {
      // Try next candidate path
    }
  }

  throw new Error('Không tìm thấy tệp cấu hình firebase-applet-config.json trên máy chủ.');
}

const firebaseConfig = loadFirebaseAppletConfig();

const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';
const DEPRECATED_GEMINI_MODEL_PREFIXES = ['gemini-1.5', 'gemini-2.0', 'gemini-pro', 'gemini-1.0'];
const VALID_GEMINI_MODEL_ID_REGEX = /^[a-z0-9][a-z0-9._-]{2,80}$/i;
const GEMINI_DEVELOPER_API_BASE_URL = 'https://generativelanguage.googleapis.com';

export interface AccessibleGeminiModel {
  id: string;
  displayName: string;
  supportsGenerateContent: boolean;
  tier: 'standard' | 'pro';
  recommended: boolean;
}

const NON_TEXT_MODEL_KEYWORDS = [
  'embedding',
  'imagen',
  'veo',
  'lyria',
  'tts',
  'transcribe',
  'live',
  'aqa',
  'audio',
  'image',
  'genie',
  'decision',
  'robotics',
  'computer-use',
  'deep-research',
  'omni',
];

const PRO_TIER_MODEL_KEYWORDS = [
  '-pro',
  '-neon',
  '-carbon',
  '-argon',
  '-ultra',
];

const RECOMMENDED_STANDARD_MODEL_ORDER = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3-flash-preview',
];

export function isDeprecatedGeminiModelId(modelId: string): boolean {
  const lower = String(modelId || '').trim().toLowerCase().replace(/^models\//, '');
  if (!lower) return true;
  return DEPRECATED_GEMINI_MODEL_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function normalizeModelId(raw: unknown): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .replace(/^models\//i, '');
  if (!cleaned) return '';
  if (!VALID_GEMINI_MODEL_ID_REGEX.test(cleaned)) return '';
  if (isDeprecatedGeminiModelId(cleaned)) return '';
  return cleaned;
}

export function resolveConfiguredGeminiModel(): string {
  const configured = normalizeModelId(process.env.GEMINI_MODEL || '');
  return configured || DEFAULT_GEMINI_MODEL;
}

export function resolveEffectiveGeminiModel(requestedModel?: unknown): string {
  const requested = normalizeModelId(requestedModel);
  if (requested) return requested;
  return resolveConfiguredGeminiModel();
}

export function classifyGeminiModelTier(modelId: string): 'standard' | 'pro' {
  const lower = modelId.toLowerCase();
  if (PRO_TIER_MODEL_KEYWORDS.some((kw) => lower.includes(kw))) {
    return 'pro';
  }
  return 'standard';
}

export function isSuitableEducationalTextModel(modelId: string): boolean {
  const lower = modelId.toLowerCase();
  if (!lower.startsWith('gemini-')) return false;
  if (isDeprecatedGeminiModelId(lower)) return false;
  if (NON_TEXT_MODEL_KEYWORDS.some((kw) => lower.includes(kw))) return false;
  return true;
}

export const GEMINI_MODEL = resolveConfiguredGeminiModel();
export const VAULT_PROVIDER = 'gemini';
export const VAULT_DOC_ID = 'gemini';
export const VAULT_ALGORITHM = 'aes-256-gcm';

export interface EncryptedApiKeyEnvelope {
  ownerUid: string;
  provider: 'gemini';
  alg: 'aes-256-gcm';
  keyVersion: 'v1-env' | 'v1-fallback';
  saltB64: string;
  ivB64: string;
  authTagB64: string;
  ciphertextB64: string;
  maskedHint: string;
  status: 'connected';
  lastVerifiedAtMs: number;
  updatedAtMs: number;
}

export interface StoredVaultRecord extends EncryptedApiKeyEnvelope {
  createdAtTimestamp?: string;
}

export interface PublicTeacherKeyMetadata {
  ownerUid: string;
  connected: boolean;
  status: 'connected' | 'not_connected' | 'needs_reconnect';
  maskedHint: string;
  lastVerifiedAtMs: number | null;
  updatedAtMs: number | null;
}

export interface PublicGeminiKeyStatus {
  connected: boolean;
  status: 'connected' | 'not_connected' | 'needs_reconnect';
  maskedHint: string;
  lastVerifiedAtMs: number | null;
  updatedAtMs: number | null;
  usingDedicatedVaultSecret: boolean;
  encryptionKeyVersion: 'v1-env' | 'v1-fallback' | null;
  isProduction: boolean;
  configuredModel?: string;
  code?: string;
  message?: string;
}

export class VaultStorageError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = 'VaultStorageError';
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export function sanitizeForLog(input: unknown): string {
  const text = input instanceof Error ? input.message : String(input ?? 'Unknown error');
  return text
    .replace(/AIza[0-9A-Za-z._~+=/%-]{10,}/g, '[REDACTED_API_KEY]')
    .replace(/AQ\.[0-9A-Za-z._~+=/%-]{8,}/g, '[REDACTED_API_KEY]')
    .replace(/(x-goog-api-key['":\s=]+)[^\s'",;)}\]]+/gi, '$1[REDACTED_API_KEY]')
    .replace(/([?&]key=)[^\s&'",;)}\]]+/gi, '$1[REDACTED_API_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]')
    .slice(0, 300);
}

/**
 * Loại bỏ các chuỗi nhận dạng nhạy cảm (SĐT, email, CCCD 12 số) trước khi gửi văn bản sang Gemini API.
 */
export function redactSensitivePiiForAi(text: string): string {
  return String(text || '')
    .replace(/(?:\+84|0)(?:[35789](?:[\s.-]?\d){8}|2(?:[\s.-]?\d){9})\b/g, '[đã ẩn SĐT]')
    .replace(/\b\d{12}\b/g, '[đã ẩn mã định danh]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[đã ẩn email]');
}

const MIN_SECRET_LENGTH = 16;

export function isProductionRuntime(): boolean {
  return (
    (process.env.NODE_ENV || '').trim().toLowerCase() === 'production' ||
    Boolean(process.env.VERCEL)
  );
}

export function isVercelPreviewRuntime(): boolean {
  return (process.env.VERCEL_ENV || '').trim().toLowerCase() === 'preview';
}

export function isUsingDedicatedVaultSecret(): boolean {
  const secret = (process.env.API_KEY_ENCRYPTION_SECRET || '').trim();
  return secret.length >= MIN_SECRET_LENGTH;
}

function getFallbackMasterKeyMaterial(): Buffer {
  const seed = [
    'gvcn360-ai-pro',
    'teacher-personal-gemini-vault',
    firebaseConfig.projectId || 'default-project',
    firebaseConfig.firestoreDatabaseId || '(default)',
    'v1-fallback',
  ].join('::');
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

function getMasterKeyForVersion(
  version: 'v1-env' | 'v1-fallback',
  options?: { allowFallbackInProd?: boolean }
): Buffer {
  if (version === 'v1-env') {
    const secret = (process.env.API_KEY_ENCRYPTION_SECRET || '').trim();
    if (secret.length < MIN_SECRET_LENGTH) {
      throw new VaultStorageError(
        'Biến môi trường API_KEY_ENCRYPTION_SECRET hiện chưa được cấu hình hoặc đã bị thay đổi trên máy chủ. Vui lòng kiểm tra cấu hình Secrets/Environment Variables.',
        503,
        'CONFIGURATION_ERROR'
      );
    }
    return crypto.createHash('sha256').update(secret, 'utf8').digest();
  }
  if (isProductionRuntime() && !options?.allowFallbackInProd) {
    throw new VaultStorageError(
      'Môi trường vận hành chính thức (production/Vercel) không cho phép dùng khóa mã hóa dự phòng v1-fallback. Vui lòng thiết lập biến môi trường API_KEY_ENCRYPTION_SECRET.',
      503,
      'CONFIGURATION_ERROR'
    );
  }
  return getFallbackMasterKeyMaterial();
}

function deriveTeacherDek(
  masterKey: Buffer,
  uid: string,
  salt: Buffer,
  keyVersion: 'v1-env' | 'v1-fallback'
): Buffer {
  const info = Buffer.from(`gvcn360-vault:${keyVersion}:${uid}:${VAULT_PROVIDER}`, 'utf8');
  return Buffer.from(crypto.hkdfSync('sha256', masterKey, salt, info, 32));
}

function buildVaultAad(uid: string): Buffer {
  return Buffer.from(`gvcn360-vault:${uid}:${VAULT_PROVIDER}`, 'utf8');
}

/**
 * Chỉ kiểm tra đầu vào cơ bản (không rỗng, không chứa ký tự điều khiển / khoảng trắng bên trong).
 * TUYỆT ĐỐI KHÔNG từ chối API key chỉ dựa vào tiền tố (AQ., AIza hoặc định dạng tương lai) hay độ dài cố định.
 * Giữ nguyên toàn bộ nội dung khóa (dấu chấm, chữ hoa/thường, tiền tố), chỉ loại bỏ khoảng trắng thừa ở 2 đầu.
 * Hàm này KHÔNG phải là bằng chứng xác thực thành công — khóa bắt buộc phải được xác thực thực tế với Google Gemini API.
 */
export function validatePersonalGeminiApiKeyFormat(rawKey: unknown): {
  valid: boolean;
  cleaned: string;
  code?: 'EMPTY_API_KEY' | 'API_KEY_INVALID';
  error?: string;
} {
  if (typeof rawKey !== 'string') {
    return {
      valid: false,
      cleaned: '',
      code: 'EMPTY_API_KEY',
      error: 'Vui lòng nhập Gemini API key cá nhân.',
    };
  }
  const cleaned = rawKey.trim();
  if (!cleaned) {
    return {
      valid: false,
      cleaned: '',
      code: 'EMPTY_API_KEY',
      error: 'Gemini API key không được để trống.',
    };
  }
  if (cleaned.length > 2048 || /[\s\r\n\t]/.test(cleaned) || !/^[\x21-\x7E]+$/.test(cleaned)) {
    return {
      valid: false,
      cleaned: '',
      code: 'API_KEY_INVALID',
      error: 'Gemini API key không được chứa khoảng trắng bên trong hoặc ký tự điều khiển không hợp lệ.',
    };
  }
  return { valid: true, cleaned };
}

export function maskApiKeyHint(rawKey: string): string {
  const cleaned = rawKey.trim();
  if (cleaned.length <= 8) {
    return `••••${cleaned.slice(-4)}`;
  }
  return `${cleaned.slice(0, 4)}••••••${cleaned.slice(-4)}`;
}

export function encryptPersonalApiKey(
  uid: string,
  rawApiKey: string,
  nowMs = Date.now()
): EncryptedApiKeyEnvelope {
  if (!uid || !uid.trim()) {
    throw new VaultStorageError(
      'Thiếu mã định danh giáo viên (UID) để mã hóa API key.',
      400,
      'MISSING_UID'
    );
  }
  const formatCheck = validatePersonalGeminiApiKeyFormat(rawApiKey);
  if (!formatCheck.valid) {
    throw new VaultStorageError(
      formatCheck.error || 'Gemini API key không hợp lệ.',
      400,
      formatCheck.code || 'API_KEY_INVALID'
    );
  }

  const hasDedicatedSecret = isUsingDedicatedVaultSecret();
  if (!hasDedicatedSecret && isProductionRuntime()) {
    throw new VaultStorageError(
      'Môi trường vận hành chính thức (production/Vercel) bắt buộc cấu hình biến bí mật API_KEY_ENCRYPTION_SECRET (tối thiểu 16 ký tự, khuyến nghị ≥ 32 ký tự) trước khi lưu API key cá nhân.',
      503,
      'CONFIGURATION_ERROR'
    );
  }

  const keyVersion: 'v1-env' | 'v1-fallback' = hasDedicatedSecret ? 'v1-env' : 'v1-fallback';
  const masterKey = getMasterKeyForVersion(keyVersion);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const dek = deriveTeacherDek(masterKey, uid, salt, keyVersion);
  const aad = buildVaultAad(uid);

  const cipher = crypto.createCipheriv(VAULT_ALGORITHM, dek, iv);
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(formatCheck.cleaned, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ownerUid: uid,
    provider: VAULT_PROVIDER,
    alg: VAULT_ALGORITHM,
    keyVersion,
    saltB64: salt.toString('base64'),
    ivB64: iv.toString('base64'),
    authTagB64: authTag.toString('base64'),
    ciphertextB64: ciphertext.toString('base64'),
    maskedHint: maskApiKeyHint(formatCheck.cleaned),
    status: 'connected',
    lastVerifiedAtMs: nowMs,
    updatedAtMs: nowMs,
  };
}

export function decryptPersonalApiKey(
  uid: string,
  envelope: EncryptedApiKeyEnvelope,
  options?: { allowFallbackInProd?: boolean }
): string {
  if (!uid || envelope.ownerUid !== uid) {
    throw new VaultStorageError(
      'Không được phép giải mã khóa của tài khoản giáo viên khác.',
      403,
      'VAULT_UID_MISMATCH'
    );
  }
  if (envelope.alg !== VAULT_ALGORITHM || envelope.provider !== VAULT_PROVIDER) {
    throw new VaultStorageError(
      'Cấu trúc bản ghi khóa mã hóa không hợp lệ.',
      500,
      'VAULT_CORRUPT_RECORD'
    );
  }
  const keyVersion = envelope.keyVersion === 'v1-env' ? 'v1-env' : 'v1-fallback';
  const masterKey = getMasterKeyForVersion(keyVersion, options);
  const salt = Buffer.from(envelope.saltB64, 'base64');
  const iv = Buffer.from(envelope.ivB64, 'base64');
  const authTag = Buffer.from(envelope.authTagB64, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertextB64, 'base64');
  const dek = deriveTeacherDek(masterKey, uid, salt, keyVersion);
  const aad = buildVaultAad(uid);

  let plaintext = '';
  try {
    const decipher = crypto.createDecipheriv(VAULT_ALGORITHM, dek, iv);
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new VaultStorageError(
      'Không thể giải mã Gemini API key cá nhân bằng khóa mã hóa máy chủ hiện tại (API_KEY_ENCRYPTION_SECRET không khớp hoặc đã thay đổi). Bản mã hóa và dữ liệu hiện có trên Firestore vẫn được giữ nguyên an toàn.',
      428,
      'GEMINI_KEY_RECONNECT_REQUIRED'
    );
  }
  if (!plaintext) {
    throw new VaultStorageError(
      'Khóa giải mã rỗng. Vui lòng kết nối lại Gemini API key cá nhân.',
      428,
      'VAULT_EMPTY_PLAINTEXT'
    );
  }
  return plaintext;
}

export const DEFAULT_GEMINI_TOTAL_TIMEOUT_MS = 42_000;
export const DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS = 26_000;
export const DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS = 10_000;
export const DEFAULT_GEMINI_MAX_ATTEMPTS = 2;
export const DEFAULT_FIRESTORE_REST_TIMEOUT_MS = 8_000;
export const GEMINI_TIMEOUT_USER_MESSAGE = 'Gemini phản hồi quá lâu. Vui lòng thử lại sau.';

export interface GeminiExecutionTelemetry {
  model: string;
  attempts: number;
  geminiRequestMs: number;
  responseParseMs: number;
  totalMs: number;
  budgetMs: number;
  timedOut: boolean;
}

export interface GeminiRetryBudgetOptions {
  maxAttempts?: number;
  totalTimeoutMs?: number;
  perAttemptTimeoutMs?: number;
  minRetryRemainingMs?: number;
  baseBackoffMs?: number;
  parentSignal?: AbortSignal;
  onTelemetry?: (telemetry: GeminiExecutionTelemetry) => void;
}

export function createGeminiClientWithPersonalKey(personalApiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: personalApiKey,
    vertexai: false,
    httpOptions: {
      baseUrl: GEMINI_DEVELOPER_API_BASE_URL,
      headers: {
        'User-Agent': 'aistudio-build',
      },
      // Disable hidden SDK multi-retries so the server's bounded budget controller is the single source of truth
      retryOptions: {
        attempts: 1,
      },
    },
  });
}

export class GeminiRequestTimeoutError extends Error {
  readonly code = 'GEMINI_REQUEST_TIMEOUT';
  readonly attemptsUsed: number;
  readonly elapsedMs: number;
  readonly budgetMs: number;

  constructor(
    message = GEMINI_TIMEOUT_USER_MESSAGE,
    details?: { attemptsUsed?: number; elapsedMs?: number; budgetMs?: number }
  ) {
    super(message);
    this.name = 'GeminiRequestTimeoutError';
    this.attemptsUsed = details?.attemptsUsed ?? 1;
    this.elapsedMs = details?.elapsedMs ?? 0;
    this.budgetMs = details?.budgetMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS;
  }
}

export class GeminiResponseParseError extends Error {
  constructor(message = 'Phản hồi JSON từ Gemini không hợp lệ hoặc bị rỗng.') {
    super(message);
    this.name = 'GeminiResponseParseError';
  }
}

export class GeminiSafetyBlockedError extends Error {
  readonly finishReason: string;

  constructor(finishReason: string) {
    super(`Nội dung bị bộ lọc an toàn của Google Gemini chặn (${finishReason}).`);
    this.name = 'GeminiSafetyBlockedError';
    this.finishReason = finishReason;
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_FIRESTORE_REST_TIMEOUT_MS,
  parentSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort(parentSignal?.reason ?? new Error('REQUEST_ABORTED'));
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`FETCH_TIMEOUT_${timeoutMs}MS`));
  }, Math.max(500, timeoutMs));

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (error) {
    if (timedOut) {
      const timeoutErr = new Error(`Request timed out after ${timeoutMs}ms`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export function extractUpstreamErrorStatus(error: unknown): number | null {
  if (typeof error === 'object' && error !== null) {
    const obj = error as {
      status?: unknown;
      statusCode?: unknown;
      code?: unknown;
      response?: { status?: unknown };
    };
    for (const candidate of [obj.status, obj.statusCode, obj.response?.status, obj.code]) {
      if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 100 && candidate < 600) {
        return Math.trunc(candidate);
      }
      if (typeof candidate === 'string' && /^\d{3}$/.test(candidate.trim())) {
        return Number(candidate.trim());
      }
    }
  }
  const msg =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
        ? String((error as { message: string }).message)
        : String(error || '');
  const jsonCodeMatch = msg.match(/"code"\s*:\s*(\d{3})/);
  if (jsonCodeMatch) return Number(jsonCodeMatch[1]);
  const statusMatch = msg.match(/\bstatus(?:\s*code)?\s*[:=]\s*(\d{3})\b/i);
  if (statusMatch) return Number(statusMatch[1]);
  return null;
}

export function parseGeminiJsonResponse<T>(rawText: string): T {
  const cleaned = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!cleaned) {
    throw new GeminiResponseParseError('Google Gemini trả về nội dung rỗng.');
  }

  const unfenced = cleaned
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(unfenced) as T;
  } catch {
    // Fallback: extract the outermost balanced JSON object when model adds brief wrapper text
    const startIdx = unfenced.indexOf('{');
    const endIdx = unfenced.lastIndexOf('}');
    if (startIdx !== -1 && endIdx > startIdx) {
      const candidate = unfenced.slice(startIdx, endIdx + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // Fall through to typed parse error
      }
    }
    throw new GeminiResponseParseError('Phản hồi từ Google Gemini chưa đúng định dạng JSON.');
  }
}

export function isTimeoutOrAbortError(error: unknown): boolean {
  if (error instanceof GeminiRequestTimeoutError) {
    return true;
  }
  const name = error instanceof Error ? error.name : '';
  if (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    name === 'RequestTimeoutError' ||
    name === 'APIConnectionTimeoutError'
  ) {
    return true;
  }
  const status = extractUpstreamErrorStatus(error);
  if (status === 408 || status === 504) {
    return true;
  }
  const lower = (
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
        ? String((error as { message: string }).message)
        : String(error || '')
  ).toLowerCase();
  return (
    lower.includes('deadline_exceeded') ||
    lower.includes('etimedout') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

export function isRetryableGeminiError(error: unknown): boolean {
  if (error instanceof GeminiSafetyBlockedError) {
    return false;
  }
  if (error instanceof GeminiResponseParseError || error instanceof SyntaxError) {
    return true;
  }

  const status = extractUpstreamErrorStatus(error);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
        ? String((error as { message: string }).message)
        : String(error || '');
  const lower = rawMessage.toLowerCase();

  // Never retry auth, permission, invalid key, model not found, bad request, or quota exhaustion
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    status === 429 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('unauthenticated') ||
    lower.includes('access_token_type_unsupported') ||
    lower.includes('access token type unsupported') ||
    lower.includes('permission_denied') ||
    lower.includes('resource_exhausted') ||
    lower.includes('not_found') ||
    lower.includes('invalid_argument') ||
    lower.includes('safety') ||
    lower.includes('prohibited_content')
  ) {
    return false;
  }

  return (
    status === 408 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    isTimeoutOrAbortError(error) ||
    lower.includes('unavailable') ||
    lower.includes('internal') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('econnreset') ||
    lower.includes('socket hang up') ||
    lower.includes('fetch failed') ||
    lower.includes('eai_again')
  );
}

function delayWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('REQUEST_ABORTED'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('REQUEST_ABORTED'));
    };
    const timer = setTimeout(() => {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      resolve();
    }, ms);
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

function normalizeRetryBudgetOptions(
  input?: number | GeminiRetryBudgetOptions
): Required<Omit<GeminiRetryBudgetOptions, 'parentSignal' | 'onTelemetry'>> & {
  parentSignal?: AbortSignal;
  onTelemetry?: (telemetry: GeminiExecutionTelemetry) => void;
} {
  if (typeof input === 'number') {
    return {
      maxAttempts: Math.max(1, Math.min(Math.trunc(input), 2)),
      totalTimeoutMs: DEFAULT_GEMINI_TOTAL_TIMEOUT_MS,
      perAttemptTimeoutMs: DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS,
      minRetryRemainingMs: DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS,
      baseBackoffMs: 450,
    };
  }
  const totalTimeoutMs = Math.max(
    200,
    Math.min(input?.totalTimeoutMs ?? DEFAULT_GEMINI_TOTAL_TIMEOUT_MS, 50_000)
  );
  const perAttemptTimeoutMs = Math.max(
    100,
    Math.min(input?.perAttemptTimeoutMs ?? DEFAULT_GEMINI_PER_ATTEMPT_TIMEOUT_MS, totalTimeoutMs)
  );
  return {
    maxAttempts: Math.max(1, Math.min(Math.trunc(input?.maxAttempts ?? DEFAULT_GEMINI_MAX_ATTEMPTS), 2)),
    totalTimeoutMs,
    perAttemptTimeoutMs,
    minRetryRemainingMs: Math.max(
      0,
      input?.minRetryRemainingMs ?? Math.min(DEFAULT_GEMINI_MIN_RETRY_REMAINING_MS, Math.floor(totalTimeoutMs * 0.35))
    ),
    baseBackoffMs: Math.max(0, Math.min(input?.baseBackoffMs ?? 450, 2_000)),
    parentSignal: input?.parentSignal,
    onTelemetry: input?.onTelemetry,
  };
}

function assertNotSafetyBlocked(response: GenerateContentResponse): void {
  const blockReason = String(response.promptFeedback?.blockReason || '').toUpperCase();
  if (blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
    throw new GeminiSafetyBlockedError(blockReason);
  }
  const finishReason = String(response.candidates?.[0]?.finishReason || '').toUpperCase();
  if (
    finishReason === 'SAFETY' ||
    finishReason === 'PROHIBITED_CONTENT' ||
    finishReason === 'BLOCKLIST' ||
    finishReason === 'SPII' ||
    finishReason === 'RECITATION'
  ) {
    throw new GeminiSafetyBlockedError(finishReason);
  }
}

async function executeSingleCancellableGenerateContent(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  attemptTimeoutMs: number,
  parentSignal?: AbortSignal
): Promise<{ response: GenerateContentResponse; attemptMs: number }> {
  const attemptController = new AbortController();
  let attemptTimedOut = false;
  const startedAt = Date.now();

  const onParentAbort = () => {
    attemptController.abort(parentSignal?.reason ?? new Error('CLIENT_DISCONNECTED'));
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    attemptTimedOut = true;
    attemptController.abort(
      new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
        elapsedMs: Date.now() - startedAt,
        budgetMs: attemptTimeoutMs,
      })
    );
  }, attemptTimeoutMs);

  try {
    const buildParams = (stripThinking: boolean): GenerateContentParameters => {
      const baseConfig = params.config ? { ...params.config } : {};
      if (stripThinking && 'thinkingConfig' in baseConfig) {
        delete baseConfig.thinkingConfig;
      }
      return {
        ...params,
        model: params.model || resolveConfiguredGeminiModel(),
        config: {
          ...baseConfig,
          abortSignal: attemptController.signal,
          httpOptions: {
            ...params.config?.httpOptions,
            timeout: attemptTimeoutMs,
            retryOptions: { attempts: 1 },
          },
        },
      };
    };

    try {
      const response = await ai.models.generateContent(buildParams(false));
      return { response, attemptMs: Date.now() - startedAt };
    } catch (firstErr) {
      if (params.config?.thinkingConfig && isThinkingConfigRejectedError(firstErr)) {
        const response = await ai.models.generateContent(buildParams(true));
        return { response, attemptMs: Date.now() - startedAt };
      }
      throw firstErr;
    }
  } catch (error) {
    if (attemptTimedOut && !parentSignal?.aborted) {
      throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
        elapsedMs: Date.now() - startedAt,
        budgetMs: attemptTimeoutMs,
      });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export async function generateContentWithRetry(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  options?: number | GeminiRetryBudgetOptions
): Promise<GenerateContentResponse> {
  const opts = normalizeRetryBudgetOptions(options);
  const overallStartMs = Date.now();
  const deadlineMs = overallStartMs + opts.totalTimeoutMs;
  let geminiRequestMs = 0;
  let attemptsUsed = 0;
  let timedOut = false;
  let lastError: unknown;

  try {
    for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
      if (opts.parentSignal?.aborted) {
        throw opts.parentSignal.reason ?? new Error('CLIENT_DISCONNECTED');
      }

      const remainingBeforeAttempt = deadlineMs - Date.now();
      if (remainingBeforeAttempt <= 50) {
        timedOut = true;
        throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
          attemptsUsed,
          elapsedMs: Date.now() - overallStartMs,
          budgetMs: opts.totalTimeoutMs,
        });
      }

      attemptsUsed = attempt;
      const attemptTimeoutMs = Math.max(
        50,
        Math.min(opts.perAttemptTimeoutMs, remainingBeforeAttempt)
      );
      const attemptStartMs = Date.now();

      try {
        const { response, attemptMs } = await executeSingleCancellableGenerateContent(
          ai,
          params,
          attemptTimeoutMs,
          opts.parentSignal
        );
        geminiRequestMs += attemptMs;
        assertNotSafetyBlocked(response);
        return response;
      } catch (error) {
        geminiRequestMs += Date.now() - attemptStartMs;
        lastError = error;
        if (opts.parentSignal?.aborted) {
          throw error;
        }

        const isTimeoutErr = isTimeoutOrAbortError(error);
        const remainingAfterFailure = deadlineMs - Date.now();
        const backoff =
          opts.baseBackoffMs > 0
            ? opts.baseBackoffMs + Math.floor(Math.random() * 150)
            : 0;
        const canRetry =
          attempt < opts.maxAttempts &&
          isRetryableGeminiError(error) &&
          remainingAfterFailure - backoff >= opts.minRetryRemainingMs;

        if (!canRetry) {
          if (isTimeoutErr || remainingAfterFailure <= 50) {
            timedOut = true;
            throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
              attemptsUsed,
              elapsedMs: Date.now() - overallStartMs,
              budgetMs: opts.totalTimeoutMs,
            });
          }
          throw error;
        }

        await delayWithSignal(backoff, opts.parentSignal);
      }
    }

    throw lastError;
  } finally {
    opts.onTelemetry?.({
      model: String(params.model || GEMINI_MODEL),
      attempts: attemptsUsed,
      geminiRequestMs,
      responseParseMs: 0,
      totalMs: Date.now() - overallStartMs,
      budgetMs: opts.totalTimeoutMs,
      timedOut,
    });
  }
}

export async function generateJsonWithRetry<T>(
  ai: GoogleGenAI,
  params: GenerateContentParameters,
  validateFn?: (parsed: T) => boolean,
  options?: number | GeminiRetryBudgetOptions
): Promise<T> {
  const opts = normalizeRetryBudgetOptions(options);
  const overallStartMs = Date.now();
  const deadlineMs = overallStartMs + opts.totalTimeoutMs;
  let geminiRequestMs = 0;
  let responseParseMs = 0;
  let attemptsUsed = 0;
  let timedOut = false;
  let lastError: unknown;

  try {
    for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
      if (opts.parentSignal?.aborted) {
        throw opts.parentSignal.reason ?? new Error('CLIENT_DISCONNECTED');
      }

      const remainingBeforeAttempt = deadlineMs - Date.now();
      if (remainingBeforeAttempt <= 50) {
        timedOut = true;
        throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
          attemptsUsed,
          elapsedMs: Date.now() - overallStartMs,
          budgetMs: opts.totalTimeoutMs,
        });
      }

      attemptsUsed = attempt;
      const attemptTimeoutMs = Math.max(
        50,
        Math.min(opts.perAttemptTimeoutMs, remainingBeforeAttempt)
      );
      const attemptStartMs = Date.now();
      let requestAccounted = false;

      try {
        const { response, attemptMs } = await executeSingleCancellableGenerateContent(
          ai,
          params,
          attemptTimeoutMs,
          opts.parentSignal
        );
        geminiRequestMs += attemptMs;
        requestAccounted = true;

        const parseStart = Date.now();
        assertNotSafetyBlocked(response);
        const parsed = parseGeminiJsonResponse<T>(response.text || '');
        if (validateFn && !validateFn(parsed)) {
          throw new GeminiResponseParseError('Phản hồi JSON từ Google Gemini thiếu trường nội dung bắt buộc.');
        }
        responseParseMs += Date.now() - parseStart;
        return parsed;
      } catch (error) {
        if (!requestAccounted) {
          geminiRequestMs += Date.now() - attemptStartMs;
        }
        lastError = error;
        if (opts.parentSignal?.aborted) {
          throw error;
        }

        const isTimeoutErr = isTimeoutOrAbortError(error);
        const remainingAfterFailure = deadlineMs - Date.now();
        const backoff =
          opts.baseBackoffMs > 0
            ? opts.baseBackoffMs + Math.floor(Math.random() * 150)
            : 0;
        const canRetry =
          attempt < opts.maxAttempts &&
          isRetryableGeminiError(error) &&
          remainingAfterFailure - backoff >= opts.minRetryRemainingMs;

        if (!canRetry) {
          if (isTimeoutErr || remainingAfterFailure <= 50) {
            timedOut = true;
            throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
              attemptsUsed,
              elapsedMs: Date.now() - overallStartMs,
              budgetMs: opts.totalTimeoutMs,
            });
          }
          throw error;
        }

        await delayWithSignal(backoff, opts.parentSignal);
      }
    }

    throw lastError;
  } finally {
    opts.onTelemetry?.({
      model: String(params.model || GEMINI_MODEL),
      attempts: attemptsUsed,
      geminiRequestMs,
      responseParseMs,
      totalMs: Date.now() - overallStartMs,
      budgetMs: opts.totalTimeoutMs,
      timedOut,
    });
  }
}

interface ExtractedGeminiErrorDetails {
  httpStatus: number | null;
  rpcStatus: string;
  reasons: string[];
  message: string;
}

function extractGeminiErrorDetails(error: unknown): ExtractedGeminiErrorDetails {
  const httpStatus = extractUpstreamErrorStatus(error);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof (error as { message?: unknown })?.message === 'string'
        ? String((error as { message: string }).message)
        : String(error || '');
  let rpcStatus = '';
  let parsedMessage = rawMessage;
  const reasons: string[] = [];

  const collectDetails = (details: unknown) => {
    if (!Array.isArray(details)) return;
    for (const item of details) {
      if (item && typeof item === 'object') {
        const rec = item as { reason?: unknown; metadata?: Record<string, unknown> };
        if (typeof rec.reason === 'string' && rec.reason.trim()) {
          reasons.push(rec.reason.trim().toUpperCase());
        }
      }
    }
  };

  if (typeof error === 'object' && error !== null) {
    const obj = error as {
      status?: unknown;
      message?: unknown;
      details?: unknown;
      error?: { status?: unknown; message?: unknown; details?: unknown };
    };
    if (typeof obj.error?.status === 'string') rpcStatus = obj.error.status.toUpperCase();
    if (typeof obj.error?.message === 'string') parsedMessage = obj.error.message;
    else if (typeof obj.message === 'string' && obj.message.trim()) parsedMessage = obj.message.trim();
    collectDetails(obj.details);
    collectDetails(obj.error?.details);
  }

  // @google/genai ApiError thường bọc JSON Google RPC trong error.message
  const jsonStart = rawMessage.indexOf('{');
  const jsonEnd = rawMessage.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart, jsonEnd + 1)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: unknown;
        };
      };
      if (parsed?.error) {
        if (typeof parsed.error.status === 'string' && !rpcStatus) {
          rpcStatus = parsed.error.status.toUpperCase();
        }
        if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
          parsedMessage = parsed.error.message.trim();
        }
        collectDetails(parsed.error.details);
      }
    } catch {
      // Giữ nguyên rawMessage nếu không phải JSON
    }
  }

  return {
    httpStatus,
    rpcStatus,
    reasons,
    message: sanitizeForLog(parsedMessage),
  };
}

export function isThinkingConfigRejectedError(error: unknown): boolean {
  const details = extractGeminiErrorDetails(error);
  if (details.httpStatus !== 400 && details.rpcStatus !== 'INVALID_ARGUMENT') {
    return false;
  }
  const lower = details.message.toLowerCase();
  return (
    lower.includes('thinkinglevel') ||
    lower.includes('thinking_level') ||
    lower.includes('thinkingconfig') ||
    lower.includes('thinking_config') ||
    lower.includes('thinking is not supported') ||
    lower.includes('thinking mode')
  );
}

export function classifyGeminiApiError(
  error: unknown,
  context: 'verify' | 'generate' = 'generate',
  activeModel?: string
): {
  status: number;
  code: string;
  message: string;
} {
  const modelLabel = activeModel || resolveConfiguredGeminiModel();

  if (error instanceof GeminiRequestTimeoutError) {
    return {
      status: 504,
      code: 'GEMINI_REQUEST_TIMEOUT',
      message: GEMINI_TIMEOUT_USER_MESSAGE,
    };
  }

  if (error instanceof GeminiSafetyBlockedError) {
    return {
      status: 422,
      code: 'GEMINI_SAFETY_BLOCKED',
      message:
        'Nội dung đầu vào chạm bộ lọc an toàn của Google Gemini. Vui lòng rà soát lại ghi chú (tránh từ ngữ nhạy cảm) rồi thử lại.',
    };
  }

  if (error instanceof GeminiResponseParseError || error instanceof SyntaxError) {
    return {
      status: 502,
      code: 'BACKEND_ERROR',
      message:
        'Google Gemini trả về định dạng chưa chuẩn ở lượt gọi này. Vui lòng bấm tạo lại sau vài giây.',
    };
  }

  const details = extractGeminiErrorDetails(error);
  const upstreamStatus = details.httpStatus;
  const lower = details.message.toLowerCase();
  const reasonSet = new Set(details.reasons);

  // 1. Lỗi phương thức xác thực / loại mã truy cập không tương thích endpoint (ACCESS_TOKEN_TYPE_UNSUPPORTED)
  if (
    reasonSet.has('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
    reasonSet.has('CREDENTIALS_MISSING') ||
    lower.includes('access_token_type_unsupported') ||
    lower.includes('access token type unsupported') ||
    lower.includes('oauth2') ||
    lower.includes('vertex ai')
  ) {
    return {
      status: 400,
      code: 'ACCESS_TOKEN_TYPE_UNSUPPORTED',
      message:
        'Google từ chối phương thức xác thực hoặc loại khóa cho endpoint hiện tại (ACCESS_TOKEN_TYPE_UNSUPPORTED). Vui lòng kiểm tra lại đúng Gemini API key tạo tại Google AI Studio (https://aistudio.google.com/apikey) và cấu hình gọi Gemini Developer API (generativelanguage.googleapis.com qua header x-goog-api-key).',
    };
  }

  // 2. Lỗi API key không hợp lệ / hết hạn / bị thu hồi (API_KEY_INVALID)
  if (
    reasonSet.has('API_KEY_INVALID') ||
    reasonSet.has('API_KEY_EXPIRED') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('api_key_expired') ||
    lower.includes('api key expired')
  ) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      message:
        'Gemini API key không hợp lệ, đã hết hạn hoặc bị thu hồi trên Google AI Studio (API_KEY_INVALID). Vui lòng kiểm tra lại chính xác chuỗi khóa đã sao chép hoặc tạo khóa mới tại Google AI Studio.',
    };
  }

  // 3. Lỗi không thể xác thực với Google (UNAUTHENTICATED / HTTP 401)
  if (
    upstreamStatus === 401 ||
    details.rpcStatus === 'UNAUTHENTICATED' ||
    lower.includes('unauthenticated')
  ) {
    return {
      status: 401,
      code: 'UNAUTHENTICATED',
      message:
        'Không thể xác thực yêu cầu với Google Gemini API (UNAUTHENTICATED / HTTP 401). Vui lòng kiểm tra lại Gemini API key cá nhân hoặc tạo khóa mới tại Google AI Studio.',
    };
  }

  // 4. Lỗi mô hình không tồn tại / không khả dụng / không hỗ trợ generateContent (MODEL_NOT_FOUND)
  // TUYỆT ĐỐI KHÔNG kết luận API key không hợp lệ chỉ vì model không tồn tại!
  if (
    upstreamStatus === 404 ||
    details.rpcStatus === 'NOT_FOUND' ||
    lower.includes('not_found') ||
    lower.includes('is not found') ||
    lower.includes('not supported for generatecontent') ||
    (lower.includes('model') &&
      (lower.includes('not found') ||
        lower.includes('does not exist') ||
        lower.includes('unavailable') ||
        lower.includes('not enabled') ||
        lower.includes('no longer available')))
  ) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Mô hình Gemini "${modelLabel}" hiện không tồn tại, không khả dụng hoặc không hỗ trợ sinh văn bản với API key này (MODEL_NOT_FOUND). API key của bạn vẫn có thể hợp lệ — vui lòng chọn một mô hình tương thích khác.`,
    };
  }

  // 5. Lỗi phân quyền / hạn chế referrer, IP, dịch vụ chưa bật hoặc vùng địa lý chưa hỗ trợ (PERMISSION_DENIED)
  if (
    upstreamStatus === 403 ||
    details.rpcStatus === 'PERMISSION_DENIED' ||
    reasonSet.has('API_KEY_SERVICE_BLOCKED') ||
    reasonSet.has('API_KEY_HTTP_REFERRER_BLOCKED') ||
    reasonSet.has('API_KEY_IP_ADDRESS_BLOCKED') ||
    lower.includes('permission_denied') ||
    lower.includes('permission denied') ||
    lower.includes('forbidden') ||
    lower.includes('api_key_service_blocked') ||
    lower.includes('http_referrer_blocked') ||
    lower.includes('ip_address_blocked') ||
    lower.includes('user location is not supported') ||
    lower.includes('billing') ||
    details.rpcStatus === 'FAILED_PRECONDITION'
  ) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message:
        'API key hoặc dự án Google Cloud chưa có quyền phù hợp để gọi Gemini API (PERMISSION_DENIED — có thể do giới hạn HTTP referrer/IP, Generative Language API chưa bật, hoặc vùng địa lý chưa hỗ trợ).',
    };
  }

  // 6. Lỗi vượt hạn mức sử dụng / giới hạn yêu cầu (RESOURCE_EXHAUSTED / HTTP 429)
  if (
    upstreamStatus === 429 ||
    details.rpcStatus === 'RESOURCE_EXHAUSTED' ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message:
        'API key cá nhân đã vượt hạn mức sử dụng hoặc giới hạn số lượt yêu cầu của Google Gemini (RESOURCE_EXHAUSTED / HTTP 429). Vui lòng chờ một lúc rồi thử lại hoặc kiểm tra hạn mức trên Google AI Studio.',
    };
  }

  // 7. Lỗi bộ lọc an toàn
  if (
    lower.includes('safety') ||
    lower.includes('prohibited_content') ||
    lower.includes('blocklist') ||
    lower.includes('harm_category')
  ) {
    return {
      status: 422,
      code: 'GEMINI_SAFETY_BLOCKED',
      message:
        'Nội dung yêu cầu bị bộ lọc an toàn của Google Gemini từ chối. Vui lòng điều chỉnh ngắn gọn, trung lập hơn rồi thử lại.',
    };
  }

  // 8. Lỗi HTTP 400 thực sự do tham số/yêu cầu không hợp lệ
  if (upstreamStatus === 400 || details.rpcStatus === 'INVALID_ARGUMENT' || lower.includes('invalid_argument')) {
    return {
      status: 400,
      code: 'GEMINI_INVALID_REQUEST',
      message:
        context === 'verify'
          ? 'Yêu cầu kiểm tra kết nối gửi tới Google Gemini API không được chấp nhận (HTTP 400). Vui lòng kiểm tra loại API key, quyền truy cập hoặc mô hình đang chọn.'
          : 'Yêu cầu gửi tới Google Gemini API chưa hợp lệ (HTTP 400). Vui lòng kiểm tra lại dữ liệu đầu vào hoặc mô hình đang chọn rồi thử lại.',
    };
  }

  // 9. Lỗi timeout (HTTP 408 / 504)
  if (
    upstreamStatus === 408 ||
    upstreamStatus === 504 ||
    isTimeoutOrAbortError(error) ||
    lower.includes('deadline_exceeded') ||
    lower.includes('etimedout') ||
    lower.includes('timeout')
  ) {
    return {
      status: 504,
      code: 'GEMINI_REQUEST_TIMEOUT',
      message: GEMINI_TIMEOUT_USER_MESSAGE,
    };
  }

  // 10. Lỗi kết nối mạng tới máy chủ Google Gemini (NETWORK_ERROR)
  if (
    lower.includes('fetch failed') ||
    lower.includes('enotfound') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('eai_again') ||
    lower.includes('socket hang up') ||
    lower.includes('network')
  ) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      message:
        'Không thể kết nối mạng tới máy chủ Google Gemini API (NETWORK_ERROR). Vui lòng kiểm tra kết nối Internet và thử lại sau vài giây.',
    };
  }

  // 11. Lỗi Google Gemini tạm thời không khả dụng (HTTP 503)
  if (
    upstreamStatus === 503 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand')
  ) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message:
        'Dịch vụ Google Gemini tạm thời không khả dụng hoặc quá tải (HTTP 503). Vui lòng thử lại sau ít phút.',
    };
  }

  // 12. Lỗi máy chủ nội bộ / máy chủ ứng dụng (BACKEND_ERROR)
  return {
    status: upstreamStatus === 500 ? 500 : 502,
    code: 'BACKEND_ERROR',
    message:
      context === 'verify'
        ? 'Máy chủ gặp lỗi khi xác thực với Google Gemini API (BACKEND_ERROR). Vui lòng thử lại sau ít phút.'
        : 'Máy chủ gặp sự cố khi xử lý yêu cầu Google Gemini API (BACKEND_ERROR). Các chức năng quản lý lớp vẫn hoạt động bình thường; vui lòng thử lại sau ít giây.',
  };
}

export async function listAccessibleGeminiModels(
  ai: GoogleGenAI,
  options?: { timeoutMs?: number; parentSignal?: AbortSignal }
): Promise<{
  allGenerateContentIds: string[];
  compatibleModels: AccessibleGeminiModel[];
}> {
  const timeoutMs = Math.max(2_000, Math.min(options?.timeoutMs ?? 8_000, 15_000));
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => {
    controller.abort(options?.parentSignal?.reason ?? new Error('CLIENT_DISCONNECTED'));
  };
  if (options?.parentSignal) {
    if (options.parentSignal.aborted) {
      onParentAbort();
    } else {
      options.parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`MODELS_LIST_TIMEOUT_${timeoutMs}MS`));
  }, timeoutMs);

  try {
    const pager = await ai.models.list({
      config: {
        pageSize: 100,
        abortSignal: controller.signal,
        httpOptions: {
          timeout: timeoutMs,
          retryOptions: { attempts: 1 },
        },
      },
    });

    const rawModels: unknown[] = [];
    if (Array.isArray(pager?.page)) {
      rawModels.push(...pager.page);
    }
    let pagesRead = 1;
    while (
      pagesRead < 5 &&
      typeof pager?.hasNextPage === 'function' &&
      pager.hasNextPage() &&
      typeof pager?.nextPage === 'function' &&
      !controller.signal.aborted
    ) {
      const nextItems = await pager.nextPage();
      if (Array.isArray(nextItems) && nextItems.length > 0) {
        rawModels.push(...nextItems);
      } else {
        break;
      }
      pagesRead += 1;
    }

    const allGenerateContentIds: string[] = [];
    const compatibleMap = new Map<string, AccessibleGeminiModel>();

    for (const raw of rawModels) {
      const m = raw as {
        name?: string;
        displayName?: string;
        supportedActions?: string[];
        supportedGenerationMethods?: string[];
      };
      const rawName = String(m?.name || '').trim();
      if (!rawName) continue;
      const id = rawName.replace(/^models\//i, '');
      const actions = Array.isArray(m.supportedActions)
        ? m.supportedActions
        : Array.isArray(m.supportedGenerationMethods)
          ? m.supportedGenerationMethods
          : [];
      const supportsGenerateContent =
        actions.length === 0 ||
        actions.some((a) => String(a || '').toLowerCase() === 'generatecontent');

      if (supportsGenerateContent) {
        allGenerateContentIds.push(id);
      }

      if (supportsGenerateContent && isSuitableEducationalTextModel(id)) {
        const tier = classifyGeminiModelTier(id);
        const recIndex = RECOMMENDED_STANDARD_MODEL_ORDER.indexOf(id.toLowerCase());
        compatibleMap.set(id.toLowerCase(), {
          id,
          displayName: String(m.displayName || id).trim(),
          supportsGenerateContent: true,
          tier,
          recommended: tier === 'standard' && (recIndex !== -1 || id.toLowerCase().includes('flash') || id.toLowerCase().includes('hydrogen')),
        });
      }
    }

    const compatibleModels = Array.from(compatibleMap.values()).sort((a, b) => {
      if (a.tier !== b.tier) return a.tier === 'standard' ? -1 : 1;
      const idxA = RECOMMENDED_STANDARD_MODEL_ORDER.indexOf(a.id.toLowerCase());
      const idxB = RECOMMENDED_STANDARD_MODEL_ORDER.indexOf(b.id.toLowerCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.id.localeCompare(b.id);
    });

    return { allGenerateContentIds, compatibleModels };
  } catch (error) {
    if (timedOut && !options?.parentSignal?.aborted) {
      throw new GeminiRequestTimeoutError(GEMINI_TIMEOUT_USER_MESSAGE, {
        elapsedMs: timeoutMs,
        budgetMs: timeoutMs,
      });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (options?.parentSignal) {
      options.parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

export interface LiveKeyVerificationResult {
  valid: boolean;
  keyAuthenticated?: boolean;
  status: number;
  code: string;
  message: string;
  model?: string;
  availableModels?: AccessibleGeminiModel[];
}

export async function verifyPersonalGeminiApiKeyLive(
  personalApiKey: string,
  options?: {
    model?: string;
    parentSignal?: AbortSignal;
    onTelemetry?: (telemetry: GeminiExecutionTelemetry) => void;
  }
): Promise<LiveKeyVerificationResult> {
  const formatCheck = validatePersonalGeminiApiKeyFormat(personalApiKey);
  if (!formatCheck.valid) {
    return {
      valid: false,
      keyAuthenticated: false,
      status: 400,
      code: formatCheck.code || 'API_KEY_INVALID',
      message: formatCheck.error || 'Gemini API key không hợp lệ.',
    };
  }

  const explicitRequestedModel = normalizeModelId(options?.model);
  let activeModel = explicitRequestedModel || resolveConfiguredGeminiModel();
  const ai = createGeminiClientWithPersonalKey(formatCheck.cleaned);

  // Bước 1: Kiểm tra danh sách model mà API key được phép truy cập từ Google Gemini Developer API
  let modelsListSucceeded = false;
  let compatibleModels: AccessibleGeminiModel[] = [];

  try {
    const discovered = await listAccessibleGeminiModels(ai, {
      timeoutMs: 8_000,
      parentSignal: options?.parentSignal,
    });
    modelsListSucceeded = true;
    compatibleModels = discovered.compatibleModels;

    if (discovered.allGenerateContentIds.length > 0) {
      const targetLower = activeModel.toLowerCase();
      const supportsSelected = discovered.allGenerateContentIds.some(
        (id) => id.toLowerCase() === targetLower
      );
      if (!supportsSelected) {
        const recommendedStandard = compatibleModels.filter((m) => m.tier === 'standard');
        // Nếu người dùng KHÔNG chỉ định model cụ thể và model mặc định hiện không khả dụng với khóa này,
        // tự chọn model TIÊU CHUẨN (không bao giờ tự chuyển sang Pro/trả phí cao hơn) thực tế được API hỗ trợ.
        if (!explicitRequestedModel && recommendedStandard.length > 0) {
          activeModel = recommendedStandard[0].id;
        } else {
          // TUYỆT ĐỐI KHÔNG kết luận API key sai khi lỗi thuộc về model, và KHÔNG tự động đổi sang model trả phí cao hơn!
          const suggestionHint =
            recommendedStandard.length > 0
              ? ` Các mô hình tiêu chuẩn tương thích khả dụng: ${recommendedStandard
                  .slice(0, 4)
                  .map((m) => m.id)
                  .join(', ')}.`
              : '';
          return {
            valid: false,
            keyAuthenticated: true,
            status: 404,
            code: 'MODEL_NOT_FOUND',
            model: activeModel,
            availableModels: compatibleModels,
            message: `API key đã xác thực với Google, nhưng mô hình "${activeModel}" không khả dụng hoặc không hỗ trợ sinh văn bản với khóa này (MODEL_NOT_FOUND).${suggestionHint} Vui lòng chọn một mô hình tương thích trong danh sách rồi kiểm tra lại.`,
          };
        }
      }
    }
  } catch (listErr) {
    const listClassified = classifyGeminiApiError(listErr, 'verify', activeModel);
    // Nếu lỗi xác thực, loại khóa, phân quyền, vượt hạn mức, mạng hoặc dịch vụ quá tải -> dừng ngay và trả mã lỗi chính xác
    if (
      listClassified.code === 'API_KEY_INVALID' ||
      listClassified.code === 'UNAUTHENTICATED' ||
      listClassified.code === 'ACCESS_TOKEN_TYPE_UNSUPPORTED' ||
      listClassified.code === 'PERMISSION_DENIED' ||
      listClassified.code === 'RESOURCE_EXHAUSTED' ||
      listClassified.code === 'NETWORK_ERROR' ||
      listClassified.code === 'SERVICE_UNAVAILABLE' ||
      listClassified.code === 'GEMINI_REQUEST_TIMEOUT'
    ) {
      return {
        valid: false,
        keyAuthenticated: false,
        status: listClassified.status,
        code: listClassified.code,
        model: activeModel,
        message: listClassified.message,
      };
    }
    // Với lỗi 404/400 riêng ở endpoint models.list (nếu có), tiếp tục xác thực trực tiếp qua generateContent
  }

  // Bước 2: Gọi sinh nội dung tối thiểu (tuyệt đối KHÔNG dùng dữ liệu học sinh) để xác nhận khả năng hoạt động thực tế
  const runVerificationCall = async (useThinkingConfig: boolean) => {
    const resp = await generateContentWithRetry(
      ai,
      {
        model: activeModel,
        contents: 'Trả lời đúng 1 từ: OK',
        config: useThinkingConfig
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : undefined,
      },
      {
        maxAttempts: 2,
        totalTimeoutMs: 20_000,
        perAttemptTimeoutMs: 12_000,
        minRetryRemainingMs: 5_000,
        baseBackoffMs: 350,
        parentSignal: options?.parentSignal,
        onTelemetry: options?.onTelemetry,
      }
    );
    const hasValidCandidate =
      Boolean((resp.text || '').trim()) ||
      (Array.isArray(resp.candidates) && resp.candidates.length > 0);
    if (!hasValidCandidate) {
      throw new GeminiResponseParseError('Google Gemini không trả về nội dung xác nhận hợp lệ.');
    }
  };

  try {
    try {
      await runVerificationCall(true);
    } catch (firstErr) {
      // Chỉ thử bỏ thinkingConfig nếu upstream HTTP 400 báo rõ model tùy chỉnh không hỗ trợ thinkingLevel
      if (isThinkingConfigRejectedError(firstErr)) {
        await runVerificationCall(false);
      } else {
        throw firstErr;
      }
    }
    return {
      valid: true,
      keyAuthenticated: true,
      status: 200,
      code: 'OK',
      model: activeModel,
      availableModels: compatibleModels,
      message: `Đã kiểm tra kết nối thành công với Google Gemini API (mô hình: ${activeModel}).`,
    };
  } catch (error) {
    const classified = classifyGeminiApiError(error, 'verify', activeModel);
    return {
      valid: false,
      keyAuthenticated: classified.code === 'MODEL_NOT_FOUND' ? modelsListSucceeded : false,
      status: classified.status,
      code: classified.code,
      model: activeModel,
      availableModels: compatibleModels,
      message: classified.message,
    };
  }
}

// ============================================================================
// FIRESTORE REST HELPERS (Strictly scoped to users/{uid}/ai_key_vault/gemini)
// ============================================================================
function getFirestoreDbResourceRoot(): string {
  const projectId = encodeURIComponent(firebaseConfig.projectId);
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  return `projects/${projectId}/databases/${dbId}`;
}

function getVaultDocumentUrl(uid: string): string {
  const safeUid = encodeURIComponent(uid);
  return `https://firestore.googleapis.com/v1/${getFirestoreDbResourceRoot()}/documents/users/${safeUid}/ai_key_vault/${VAULT_DOC_ID}`;
}

function getVaultDocumentName(uid: string): string {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  return `projects/${projectId}/databases/${dbId}/documents/users/${uid}/ai_key_vault/${VAULT_DOC_ID}`;
}

function mapFirestoreHttpFailure(
  actionLabel: string,
  status: number
): VaultStorageError {
  if (status === 401) {
    return new VaultStorageError(
      `Phiên đăng nhập Firebase đã hết hạn khi ${actionLabel}. Vui lòng đăng nhập lại.`,
      401,
      'FIRESTORE_AUTH_EXPIRED'
    );
  }
  if (status === 403) {
    return new VaultStorageError(
      `Firestore từ chối quyền truy cập khi ${actionLabel} (HTTP 403). Vui lòng kiểm tra quyền giáo viên đã được phê duyệt và quy tắc bảo mật firestore.rules.`,
      403,
      'FIRESTORE_PERMISSION_DENIED'
    );
  }
  if (status === 429) {
    return new VaultStorageError(
      `Cơ sở dữ liệu Firestore đang chạm hạn mức lượt truy cập khi ${actionLabel} (HTTP 429). Vui lòng thử lại sau.`,
      429,
      'FIRESTORE_QUOTA_EXCEEDED'
    );
  }
  return new VaultStorageError(
    `Lỗi lưu trữ Firestore khi ${actionLabel} (HTTP ${status}). Vui lòng thử lại sau.`,
    status >= 500 ? 502 : 500,
    'FIRESTORE_STORAGE_ERROR'
  );
}

interface FirestoreRestDoc {
  name?: string;
  fields?: Record<
    string,
    {
      stringValue?: string;
      integerValue?: string;
      doubleValue?: number;
      timestampValue?: string;
    }
  >;
}

function parseVaultFirestoreDoc(doc: FirestoreRestDoc): StoredVaultRecord | null {
  const f = doc.fields;
  if (!f) return null;
  const ownerUid = f.ownerUid?.stringValue || '';
  const provider = f.provider?.stringValue;
  const alg = f.alg?.stringValue;
  const keyVersion = f.keyVersion?.stringValue;
  const saltB64 = f.saltB64?.stringValue || '';
  const ivB64 = f.ivB64?.stringValue || '';
  const authTagB64 = f.authTagB64?.stringValue || '';
  const ciphertextB64 = f.ciphertextB64?.stringValue || '';
  const maskedHint = f.maskedHint?.stringValue || '';
  const lastVerifiedAtMs = Number(
    f.lastVerifiedAtMs?.integerValue ?? f.lastVerifiedAtMs?.doubleValue ?? 0
  );
  const updatedAtMs = Number(f.updatedAtMs?.integerValue ?? f.updatedAtMs?.doubleValue ?? 0);

  if (
    !ownerUid ||
    provider !== VAULT_PROVIDER ||
    alg !== VAULT_ALGORITHM ||
    (keyVersion !== 'v1-env' && keyVersion !== 'v1-fallback') ||
    !saltB64 ||
    !ivB64 ||
    !authTagB64 ||
    !ciphertextB64
  ) {
    return null;
  }

  return {
    ownerUid,
    provider: VAULT_PROVIDER,
    alg: VAULT_ALGORITHM,
    keyVersion,
    saltB64,
    ivB64,
    authTagB64,
    ciphertextB64,
    maskedHint,
    status: 'connected',
    lastVerifiedAtMs: Number.isFinite(lastVerifiedAtMs) ? lastVerifiedAtMs : 0,
    updatedAtMs: Number.isFinite(updatedAtMs) ? updatedAtMs : 0,
    createdAtTimestamp: f.createdAt?.timestampValue,
  };
}

export async function getTeacherVaultDocRest(
  uid: string,
  idToken: string,
  timeoutMs = DEFAULT_FIRESTORE_REST_TIMEOUT_MS
): Promise<StoredVaultRecord | null> {
  let resp: Response;
  try {
    resp = await fetchWithTimeout(
      getVaultDocumentUrl(uid),
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
          Accept: 'application/json',
        },
      },
      timeoutMs
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new VaultStorageError(
        'Firestore phản hồi chậm khi đọc trạng thái khóa bảo mật. Vui lòng thử lại sau ít giây.',
        504,
        'FIRESTORE_TIMEOUT'
      );
    }
    throw new VaultStorageError(
      'Lỗi mạng khi máy chủ đọc trạng thái khóa bảo mật từ Firestore.',
      503,
      'FIRESTORE_NETWORK_ERROR'
    );
  }

  if (resp.status === 404) {
    return null;
  }
  if (!resp.ok) {
    throw mapFirestoreHttpFailure('đọc trạng thái kho khóa bảo mật', resp.status);
  }

  const data = (await resp.json()) as FirestoreRestDoc;
  return parseVaultFirestoreDoc(data);
}

export async function upsertTeacherVaultDocRest(
  uid: string,
  idToken: string,
  envelope: EncryptedApiKeyEnvelope
): Promise<void> {
  const existing = await getTeacherVaultDocRest(uid, idToken);
  const commitUrl = `https://firestore.googleapis.com/v1/${getFirestoreDbResourceRoot()}/documents:commit`;

  const fields: Record<string, unknown> = {
    ownerUid: { stringValue: envelope.ownerUid },
    provider: { stringValue: envelope.provider },
    alg: { stringValue: envelope.alg },
    keyVersion: { stringValue: envelope.keyVersion },
    saltB64: { stringValue: envelope.saltB64 },
    ivB64: { stringValue: envelope.ivB64 },
    authTagB64: { stringValue: envelope.authTagB64 },
    ciphertextB64: { stringValue: envelope.ciphertextB64 },
    maskedHint: { stringValue: envelope.maskedHint },
    status: { stringValue: envelope.status },
    lastVerifiedAtMs: { integerValue: String(Math.round(envelope.lastVerifiedAtMs)) },
    updatedAtMs: { integerValue: String(Math.round(envelope.updatedAtMs)) },
  };

  const updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }> = [];

  if (existing?.createdAtTimestamp) {
    fields.createdAt = { timestampValue: existing.createdAtTimestamp };
    updateTransforms.push({ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' });
  } else {
    updateTransforms.push(
      { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
      { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }
    );
  }

  const writePayload = {
    writes: [
      {
        update: {
          name: getVaultDocumentName(uid),
          fields,
        },
        updateTransforms,
        currentDocument: { exists: Boolean(existing) },
      },
    ],
  };

  let resp: Response;
  try {
    resp = await fetchWithTimeout(
      commitUrl,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(writePayload),
      },
      DEFAULT_FIRESTORE_REST_TIMEOUT_MS
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new VaultStorageError(
        'Firestore phản hồi chậm khi lưu khóa mã hóa. Vui lòng thử lại sau ít giây.',
        504,
        'FIRESTORE_TIMEOUT'
      );
    }
    throw new VaultStorageError(
      'Lỗi mạng khi máy chủ lưu khóa mã hóa vào Firestore.',
      503,
      'FIRESTORE_NETWORK_ERROR'
    );
  }

  if (!resp.ok) {
    throw mapFirestoreHttpFailure('lưu khóa mã hóa vào kho bảo mật', resp.status);
  }
}

export async function deleteTeacherVaultDocRest(uid: string, idToken: string): Promise<void> {
  let resp: Response;
  try {
    resp = await fetchWithTimeout(
      getVaultDocumentUrl(uid),
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${idToken}`,
          Accept: 'application/json',
        },
      },
      DEFAULT_FIRESTORE_REST_TIMEOUT_MS
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new VaultStorageError(
        'Firestore phản hồi chậm khi ngắt kết nối khóa bảo mật. Vui lòng thử lại sau ít giây.',
        504,
        'FIRESTORE_TIMEOUT'
      );
    }
    throw new VaultStorageError(
      'Lỗi mạng khi máy chủ ngắt kết nối khóa bảo mật trên Firestore.',
      503,
      'FIRESTORE_NETWORK_ERROR'
    );
  }

  if (resp.status === 404 || resp.ok) {
    return;
  }
  throw mapFirestoreHttpFailure('xóa kết nối Gemini API key khỏi kho bảo mật', resp.status);
}

function getTeacherKeyMetadataDocumentName(uid: string): string {
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  return `projects/${projectId}/databases/${dbId}/documents/teacher_key_metadata/${uid}`;
}

/**
 * Best-effort đồng bộ trạng thái KHÔNG BÍ MẬT (chỉ maskedHint + connected + timestamp)
 * để Trung tâm Quản trị Giáo viên xem giáo viên đã kết nối Gemini AI hay chưa.
 * TUYỆT ĐỐI KHÔNG chứa API key gốc, ciphertext, IV, salt hay authTag.
 */
export async function syncTeacherKeyMetadataBestEffort(
  uid: string,
  idToken: string,
  meta: Omit<PublicTeacherKeyMetadata, 'ownerUid'>
): Promise<void> {
  try {
    const commitUrl = `https://firestore.googleapis.com/v1/${getFirestoreDbResourceRoot()}/documents:commit`;
    const docUrl = `https://firestore.googleapis.com/v1/${getFirestoreDbResourceRoot()}/documents/teacher_key_metadata/${encodeURIComponent(
      uid
    )}`;
    let existingCreatedAt: string | undefined;
    const getResp = await fetchWithTimeout(
      docUrl,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${idToken}`, Accept: 'application/json' },
      },
      3_500
    );
    const exists = getResp.ok;
    if (exists) {
      const data = (await getResp.json().catch(() => ({}))) as FirestoreRestDoc;
      existingCreatedAt = data.fields?.createdAt?.timestampValue;
    }

    const fields: Record<string, unknown> = {
      ownerUid: { stringValue: uid },
      connected: { booleanValue: Boolean(meta.connected) },
      status: { stringValue: meta.status },
      maskedHint: { stringValue: (meta.maskedHint || '').slice(0, 40) },
      lastVerifiedAtMs: { integerValue: String(Math.round(meta.lastVerifiedAtMs || 0)) },
      updatedAtMs: { integerValue: String(Math.round(meta.updatedAtMs || Date.now())) },
    };
    const updateTransforms: Array<{ fieldPath: string; setToServerValue: 'REQUEST_TIME' }> = [];
    if (existingCreatedAt) {
      fields.createdAt = { timestampValue: existingCreatedAt };
      updateTransforms.push({ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' });
    } else {
      updateTransforms.push(
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }
      );
    }

    await fetchWithTimeout(
      commitUrl,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: getTeacherKeyMetadataDocumentName(uid),
                fields,
              },
              updateTransforms,
              currentDocument: { exists },
            },
          ],
        }),
      },
      3_500
    );
  } catch {
    // Không làm gián đoạn thao tác chính nếu collection metadata chưa được triển khai rules
  }
}

export async function resolveAndMigrateTeacherApiKey(
  uid: string,
  idToken: string,
  record: StoredVaultRecord
): Promise<{
  apiKey: string;
  record: StoredVaultRecord;
  migrated: boolean;
}> {
  const hasDedicatedSecret = isUsingDedicatedVaultSecret();
  const inProduction = isProductionRuntime();

  if (record.keyVersion === 'v1-fallback') {
    if (!hasDedicatedSecret) {
      if (inProduction) {
        throw new VaultStorageError(
          'Môi trường vận hành chính thức (production/Vercel) không cho phép giải mã bằng khóa dự phòng v1-fallback. Vui lòng thiết lập API_KEY_ENCRYPTION_SECRET trong Environment Variables / Secrets; bản ghi khóa cũ vẫn được giữ nguyên an toàn.',
          503,
          'CONFIGURATION_ERROR'
        );
      }
      const apiKey = decryptPersonalApiKey(uid, record);
      return { apiKey, record, migrated: false };
    }

    // Trên Vercel Preview, tuyệt đối không tự ghi đè bản ghi v1-fallback lên Firestore khi đang kiểm thử secret
    if (isVercelPreviewRuntime()) {
      throw new VaultStorageError(
        'Bản ghi khóa hiện tại đang ở định dạng v1-fallback. Môi trường Vercel Preview không tự ghi đè dữ liệu Firestore để bảo toàn bản ghi gốc.',
        428,
        'PREVIEW_READONLY_MIGRATION_BLOCKED'
      );
    }

    // API_KEY_ENCRYPTION_SECRET đã được cấu hình: giải mã khóa cũ (vẫn kiểm tra chặt ownerUid, AAD, authTag)
    // rồi tái mã hóa bằng v1-env và lưu lại an toàn mà không làm mất khóa đã kết nối của giáo viên.
    const plaintext = decryptPersonalApiKey(uid, record, { allowFallbackInProd: true });
    const nowMs = Date.now();
    const upgradedEnvelope: EncryptedApiKeyEnvelope = {
      ...encryptPersonalApiKey(uid, plaintext, nowMs),
      lastVerifiedAtMs: record.lastVerifiedAtMs || nowMs,
      updatedAtMs: nowMs,
    };

    try {
      await upsertTeacherVaultDocRest(uid, idToken, upgradedEnvelope);
      return {
        apiKey: plaintext,
        record: {
          ...upgradedEnvelope,
          createdAtTimestamp: record.createdAtTimestamp,
        },
        migrated: true,
      };
    } catch {
      if (inProduction) {
        throw new VaultStorageError(
          'Không thể nâng cấp bản ghi khóa mã hóa sang chuẩn bảo mật API_KEY_ENCRYPTION_SECRET. Bản ghi cũ vẫn được giữ nguyên; vui lòng thử lại hoặc kết nối lại Gemini API key cá nhân.',
          502,
          'VAULT_MIGRATION_FAILED'
        );
      }
      return { apiKey: plaintext, record, migrated: false };
    }
  }

  const apiKey = decryptPersonalApiKey(uid, record);
  return { apiKey, record, migrated: false };
}

export function buildPublicVaultStatus(
  record: StoredVaultRecord | null,
  uid: string
): PublicGeminiKeyStatus {
  const usingDedicatedVaultSecret = isUsingDedicatedVaultSecret();
  const isProduction = isProductionRuntime();

  const configuredModel = resolveConfiguredGeminiModel();

  if (!record) {
    if (isProduction && !usingDedicatedVaultSecret) {
      return {
        connected: false,
        status: 'not_connected',
        maskedHint: '',
        lastVerifiedAtMs: null,
        updatedAtMs: null,
        usingDedicatedVaultSecret,
        encryptionKeyVersion: null,
        isProduction,
        configuredModel,
        code: 'CONFIGURATION_ERROR',
        message:
          'Máy chủ vận hành chính thức chưa có biến môi trường API_KEY_ENCRYPTION_SECRET. Quản trị viên cần thêm biến này trên Vercel (Settings → Environment Variables) hoặc AI Studio Secrets trước khi lưu API key cá nhân.',
      };
    }
    return {
      connected: false,
      status: 'not_connected',
      maskedHint: '',
      lastVerifiedAtMs: null,
      updatedAtMs: null,
      usingDedicatedVaultSecret,
      encryptionKeyVersion: null,
      isProduction,
      configuredModel,
    };
  }

  if (record.keyVersion === 'v1-fallback' && isProduction && !usingDedicatedVaultSecret) {
    return {
      connected: false,
      status: 'needs_reconnect',
      maskedHint: record.maskedHint,
      lastVerifiedAtMs: record.lastVerifiedAtMs || null,
      updatedAtMs: record.updatedAtMs || null,
      usingDedicatedVaultSecret,
      encryptionKeyVersion: record.keyVersion,
      isProduction,
      configuredModel,
      code: 'CONFIGURATION_ERROR',
      message:
        'Môi trường vận hành chính thức (production/Vercel) không cho phép dùng khóa dự phòng v1-fallback. Vui lòng thiết lập biến môi trường API_KEY_ENCRYPTION_SECRET (khóa đã lưu của giáo viên vẫn được giữ nguyên an toàn để tự động nâng cấp).',
    };
  }

  if (record.keyVersion === 'v1-fallback' && isVercelPreviewRuntime()) {
    return {
      connected: false,
      status: 'needs_reconnect',
      maskedHint: record.maskedHint,
      lastVerifiedAtMs: record.lastVerifiedAtMs || null,
      updatedAtMs: record.updatedAtMs || null,
      usingDedicatedVaultSecret,
      encryptionKeyVersion: record.keyVersion,
      isProduction,
      configuredModel,
      code: 'PREVIEW_READONLY_V1_FALLBACK',
      message:
        'Bản ghi trên Firestore hiện đang ở phiên bản v1-fallback (chưa mã hóa bằng API_KEY_ENCRYPTION_SECRET). Môi trường Vercel Preview giữ nguyên bản ghi gốc và không tự ghi đè Firestore.',
    };
  }

  // Verify the stored ciphertext can still be decrypted cleanly for this exact teacher UID
  try {
    decryptPersonalApiKey(uid, record);
    return {
      connected: true,
      status: 'connected',
      maskedHint: record.maskedHint,
      lastVerifiedAtMs: record.lastVerifiedAtMs || null,
      updatedAtMs: record.updatedAtMs || null,
      usingDedicatedVaultSecret,
      encryptionKeyVersion: record.keyVersion,
      isProduction,
      configuredModel: resolveConfiguredGeminiModel(),
    };
  } catch {
    return {
      connected: false,
      status: 'needs_reconnect',
      maskedHint: record.maskedHint,
      lastVerifiedAtMs: record.lastVerifiedAtMs || null,
      updatedAtMs: record.updatedAtMs || null,
      usingDedicatedVaultSecret,
      encryptionKeyVersion: record.keyVersion,
      isProduction,
      configuredModel: resolveConfiguredGeminiModel(),
      code:
        record.keyVersion === 'v1-env' && !usingDedicatedVaultSecret
          ? 'CONFIGURATION_ERROR'
          : 'GEMINI_KEY_RECONNECT_REQUIRED',
      message:
        record.keyVersion === 'v1-env' && !usingDedicatedVaultSecret
          ? 'Biến bí mật API_KEY_ENCRYPTION_SECRET hiện chưa được cấu hình trên máy chủ. Bản mã hóa gốc trên Firestore vẫn được giữ nguyên an toàn.'
          : 'Không thể giải mã Gemini API key cá nhân bằng API_KEY_ENCRYPTION_SECRET hiện tại (khóa không khớp hoặc đã thay đổi). Bản mã hóa và metadata gốc trên Firestore vẫn được giữ nguyên an toàn.',
    };
  }
}

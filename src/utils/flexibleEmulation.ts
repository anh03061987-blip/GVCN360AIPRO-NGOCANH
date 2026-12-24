import { stableSnapshot } from './canonicalPreviewSession';
import { resolveEffectiveWeekConfig } from './crossSourceCanonicalConfig';
import type {
  AttendanceRecord,
  FlexibleBonusCriterion,
  FlexibleEmulationConfig,
  FlexibleEmulationRecord,
  FlexibleNeutralCriterion,
  FlexibleRecordStatus,
  FlexibleStudentWeekSummary,
  FlexibleTeamHistoryRecord,
  FlexibleTeamWeekSummary,
  FlexibleViolationCriterion,
  FlexibleWeekRosterMember,
  FlexibleWeekSnapshot,
  ParsedViolationPreviewItem,
  StudentConductTimeFilterMode,
  StudentRecord,
  ParticipationConfig,
} from '../types/gvcn';

export const DEFAULT_COMMON_VIOLATIONS: FlexibleViolationCriterion[] = [
  {
    id: 'cv_late',
    name: 'Đi học muộn',
    synonyms: ['đi học muộn', 'đi muộn', 'đi trễ', 'trễ giờ', 'vào lớp muộn'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_no_study',
    name: 'Không học bài',
    synonyms: ['không học bài', 'chưa học bài', 'không thuộc bài', 'quên học bài'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_no_homework',
    name: 'Không làm bài tập',
    synonyms: ['không làm bài tập', 'thiếu bài tập', 'chưa làm bài tập', 'không làm bt', 'chưa làm bt'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_talking',
    name: 'Nói chuyện riêng',
    synonyms: ['nói chuyện riêng', 'nói chuyện trong giờ', 'nói chuyện', 'trò chuyện riêng'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_no_duty',
    name: 'Không trực nhật',
    synonyms: ['không trực nhật', 'quên trực nhật', 'bỏ trực nhật', 'trực nhật không sạch'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_no_prepare',
    name: 'Không chuẩn bị bài',
    synonyms: ['không chuẩn bị bài', 'chưa chuẩn bị bài', 'không mang sách vở', 'quên sách', 'quên vở', 'thiếu đồ dùng học tập'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_uniform',
    name: 'Vi phạm đồng phục',
    synonyms: ['vi phạm đồng phục', 'sai đồng phục', 'không mặc đồng phục', 'không đeo thẻ', 'quên thẻ học sinh', 'không sơ vin'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_disorder',
    name: 'Mất trật tự',
    synonyms: ['mất trật tự', 'gây ồn', 'làm ồn', 'gây mất trật tự', 'không tập trung', 'ngủ gật'],
    points: 10,
    active: true,
  },
  {
    id: 'cv_unexcused_absence',
    name: 'Vắng không phép',
    synonyms: [
      'vắng không phép',
      'vắng học không phép',
      'nghỉ không phép',
      'nghỉ học không phép',
      'vắng kp',
      'nghỉ kp',
      'vắng k phép',
      'nghỉ k phép',
      'vắng không có phép',
      'nghỉ không có phép',
      'bỏ học không phép',
      'trốn tiết',
      'cúp tiết',
      'bỏ tiết',
    ],
    points: 10,
    active: true,
  },
];

export const DEFAULT_NEUTRAL_CRITERIA: FlexibleNeutralCriterion[] = [
  {
    id: 'EXCUSED_ABSENCE',
    name: 'Vắng có phép',
    synonyms: [
      'vắng có phép',
      'vắng học có phép',
      'nghỉ có phép',
      'nghỉ học có phép',
      'vắng cp',
      'nghỉ cp',
      'vắng p',
      'vắng (p)',
      'nghỉ phép',
      'có phép',
      'xin phép nghỉ',
      'nghỉ học có đơn xin phép',
      'vắng có đơn xin phép',
      'vắng có giấy phép',
      'nghỉ ốm có phép',
      'vắng ốm có phép',
      'vắng có lý do chính đáng',
    ],
    points: 0,
    active: true,
  },
];

export const DEFAULT_SPECIAL_VIOLATIONS: FlexibleViolationCriterion[] = [
  {
    id: 'sp_school_violence',
    name: 'Bạo lực học đường',
    synonyms: ['bạo lực học đường', 'bạo lực', 'bắt nạt', 'đánh bạn', 'hành hung', 'đe dọa bạn'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_fighting',
    name: 'Đánh nhau',
    synonyms: ['đánh nhau', 'xô xát', 'gây gổ đánh nhau', 'ẩu đả'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_smoking',
    name: 'Hút thuốc',
    synonyms: ['hút thuốc', 'hút thuốc lá', 'thuốc lá'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_e_cigarette',
    name: 'Sử dụng thuốc lá điện tử',
    synonyms: ['thuốc lá điện tử', 'sử dụng thuốc lá điện tử', 'hút thuốc lá điện tử', 'vape', 'pod', 'hút pod', 'hút vape'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_traffic',
    name: 'Vi phạm an toàn giao thông',
    synonyms: [
      'vi phạm an toàn giao thông',
      'vi phạm giao thông',
      'an toàn giao thông',
      'atgt',
      'không đội mũ bảo hiểm',
      'vượt đèn đỏ',
      'đi xe máy trái quy định',
      'lạng lách',
    ],
    points: 50,
    active: true,
  },
  {
    id: 'sp_cheating',
    name: 'Quay tài liệu, quay cóp',
    synonyms: ['quay tài liệu', 'quay cóp', 'phao thi', 'chép tài liệu', 'nhìn bài'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_exam_fraud',
    name: 'Gian lận trong kiểm tra',
    synonyms: ['gian lận trong kiểm tra', 'gian lận kiểm tra', 'gian lận thi cử', 'gian lận'],
    points: 50,
    active: true,
  },
  {
    id: 'sp_phone',
    name: 'Mang hoặc sử dụng điện thoại trái quy định',
    synonyms: [
      'sử dụng điện thoại',
      'dùng điện thoại',
      'mang điện thoại',
      'điện thoại trái quy định',
      'dùng đt trong giờ',
      'chơi game điện thoại',
      'điện thoại di động',
      'điện thoại',
    ],
    points: 50,
    active: true,
  },
];

export const DEFAULT_OTHER_BONUS_CATALOG: FlexibleBonusCriterion[] = [
  {
    id: 'bn_lost_found',
    name: 'Nhặt được của rơi trả người mất',
    description: 'Thể hiện tinh thần trung thực, nhặt được đồ vật/tiền bạc trả lại người đánh mất.',
    active: true,
  },
  {
    id: 'bn_help_peer',
    name: 'Giúp đỡ bạn học tập tiến bộ',
    description: 'Chủ động hướng dẫn, kèm cặp, chia sẻ tài liệu giúp bạn cùng tiến bộ.',
    active: true,
  },
  {
    id: 'bn_collective',
    name: 'Tham gia tích cực hoạt động tập thể / Chi đoàn',
    description: 'Nhiệt tình tham gia văn nghệ, thể thao, lao động công ích, hoạt động Đoàn trường.',
    active: true,
  },
  {
    id: 'bn_support_class',
    name: 'Hỗ trợ công tác lớp và GVCN',
    description: 'Tự giác hỗ trợ sắp xếp lớp học, thiết bị dạy học hoặc công việc chung của lớp.',
    active: true,
  },
  {
    id: 'bn_achievement',
    name: 'Đạt thành tích / Giải thưởng phong trào',
    description: 'Đạt giải trong kỳ thi học sinh giỏi, thể thao, văn nghệ hoặc cuộc thi cấp trường trở lên.',
    active: true,
  },
  {
    id: 'bn_other',
    name: 'Việc làm tốt / Đề xuất điểm cộng khác',
    description: 'Ghi rõ nội dung việc làm tốt cụ thể để GVCN xem xét và nhập mức điểm cộng.',
    active: true,
  },
];

export function normalizeParticipationConfig(raw?: unknown, fallbackPoints?: number): ParticipationConfig {
  const defPoints = Number.isFinite(fallbackPoints) && fallbackPoints !== undefined ? fallbackPoints : 5;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : (defPoints > 0);
  const pointsPerTurn = Number.isFinite(Number(obj.pointsPerTurn)) ? Number(obj.pointsPerTurn) : defPoints;
  const maxTurnsMode = obj.maxTurnsMode === 'capped' ? 'capped' : 'unlimited';
  const maxTurnsPerWeek = obj.maxTurnsPerWeek !== undefined ? Math.max(0, Number(obj.maxTurnsPerWeek) || 0) : undefined;
  const minTurnsPerWeek = Math.max(0, Number(obj.minTurnsPerWeek) || 0);
  const shortfallPenaltyMode = ['none', 'fixed', 'per_missing_turn'].includes(obj.shortfallPenaltyMode as string)
    ? (obj.shortfallPenaltyMode as 'none' | 'fixed' | 'per_missing_turn')
    : 'none';
  const shortfallPenaltyPoints = Math.max(0, Number(obj.shortfallPenaltyPoints) || 0);
  const scopeMode = obj.scopeMode === 'weekly_custom' ? 'weekly_custom' : 'semester_default';
  const weekOverrides = obj.weekOverrides && typeof obj.weekOverrides === 'object'
    ? (obj.weekOverrides as Record<string, Partial<ParticipationConfig>>)
    : {};

  return {
    enabled,
    pointsPerTurn,
    maxTurnsMode,
    ...(maxTurnsPerWeek !== undefined ? { maxTurnsPerWeek } : {}),
    minTurnsPerWeek,
    shortfallPenaltyMode,
    shortfallPenaltyPoints,
    scopeMode,
    weekOverrides,
  };
}

export function resolveWeeklyParticipationConfig(
  classConfig: FlexibleEmulationConfig,
  weekIdOrNum: string | number
): ParticipationConfig {
  const base = normalizeParticipationConfig(classConfig.participationConfig, classConfig.speakingPoints);
  if (base.scopeMode !== 'weekly_custom' || !base.weekOverrides) {
    return base;
  }
  const weekNum = typeof weekIdOrNum === 'number'
    ? weekIdOrNum
    : parseWeekNumber(weekIdOrNum);
  const keys = [`week_${weekNum}`, String(weekNum)];
  let override: Partial<ParticipationConfig> | undefined;
  for (const k of keys) {
    if (base.weekOverrides[k]) {
      override = base.weekOverrides[k];
      break;
    }
  }
  if (!override) return base;

  return normalizeParticipationConfig({
    ...base,
    ...override,
    weekOverrides: base.weekOverrides,
  }, base.pointsPerTurn);
}

export interface ParticipationScoreResult {
  actualTurns: number;
  countedTurns: number;
  bonusPoints: number;
  missingTurns: number;
  penaltyPoints: number;
  netPoints: number;
  isBelowMinimum: boolean;
  summaryLabel: string;
}

export function calculateParticipationScore(
  turns: number,
  config: ParticipationConfig
): ParticipationScoreResult {
  const actualTurns = Math.max(0, Number(turns) || 0);
  if (!config.enabled) {
    return {
      actualTurns,
      countedTurns: 0,
      bonusPoints: 0,
      missingTurns: 0,
      penaltyPoints: 0,
      netPoints: 0,
      isBelowMinimum: false,
      summaryLabel: 'Không tính phát biểu',
    };
  }

  const countedTurns = config.maxTurnsMode === 'capped' && config.maxTurnsPerWeek !== undefined
    ? Math.min(actualTurns, config.maxTurnsPerWeek)
    : actualTurns;

  const bonusPoints = countedTurns * config.pointsPerTurn;
  const minTurns = config.minTurnsPerWeek;
  const isBelowMinimum = actualTurns < minTurns;
  const missingTurns = isBelowMinimum ? minTurns - actualTurns : 0;

  let penaltyPoints = 0;
  if (isBelowMinimum) {
    if (config.shortfallPenaltyMode === 'fixed') {
      penaltyPoints = config.shortfallPenaltyPoints;
    } else if (config.shortfallPenaltyMode === 'per_missing_turn') {
      penaltyPoints = missingTurns * config.shortfallPenaltyPoints;
    }
  }

  const netPoints = bonusPoints - penaltyPoints;
  const signBonus = bonusPoints >= 0 ? `+${bonusPoints}` : `${bonusPoints}`;
  let summaryLabel = `${signBonus}đ (${countedTurns} lượt)`;
  if (penaltyPoints > 0) {
    summaryLabel += ` - trừ ${penaltyPoints}đ (${missingTurns} lượt thiếu)`;
  }

  return {
    actualTurns,
    countedTurns,
    bonusPoints,
    missingTurns,
    penaltyPoints,
    netPoints,
    isBelowMinimum,
    summaryLabel,
  };
}

export function createDefaultFlexibleEmulationConfig(
  ownerUidOrOverrides?: string | Partial<FlexibleEmulationConfig>,
  workspaceIdOrNull?: string | null,
  overrides?: Partial<FlexibleEmulationConfig>
): FlexibleEmulationConfig {
  let finalOverrides: Partial<FlexibleEmulationConfig> = {};
  if (typeof ownerUidOrOverrides === 'string') {
    finalOverrides = {
      ownerUid: ownerUidOrOverrides,
      ...(typeof workspaceIdOrNull === 'string' ? { workspaceId: workspaceIdOrNull } : {}),
      ...(overrides || {}),
    };
  } else if (ownerUidOrOverrides && typeof ownerUidOrOverrides === 'object') {
    finalOverrides = ownerUidOrOverrides;
  }
  const speakingPts = finalOverrides?.speakingPoints ?? 5;
  return {
    emulationMethod: 'flexible_points',
    version: 1,
    effectiveFromWeek: 1,
    effectiveDate: new Date().toISOString().split('T')[0],
    updatedBy: '',
    updatedAtMs: Date.now(),
    basePoints: 100,
    commonViolationPoints: 10,
    speakingPoints: speakingPts,
    rankingMode: 'average',
    allowExceedBase: true,
    allowNegative: true,
    commonViolationRequiresApproval: true,
    speakingRequiresApproval: true,
    excusedAbsenceRequiresApproval: true,
    semester1EndWeek: 18,
    commonViolations: DEFAULT_COMMON_VIOLATIONS.map((c) => ({
      ...c,
      synonyms: [...c.synonyms],
    })),
    specialViolations: DEFAULT_SPECIAL_VIOLATIONS.map((s) => ({
      ...s,
      synonyms: [...s.synonyms],
    })),
    neutralCriteria: DEFAULT_NEUTRAL_CRITERIA.map((n) => ({
      ...n,
      synonyms: [...n.synonyms],
    })),
    otherBonusCatalog: DEFAULT_OTHER_BONUS_CATALOG.map((b) => ({ ...b })),
    participationConfig: normalizeParticipationConfig(finalOverrides?.participationConfig, speakingPts),
    ...finalOverrides,
  };
}

export function validateFlexibleConfig(config: FlexibleEmulationConfig): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!Number.isFinite(config.basePoints) || config.basePoints < 0) {
    errors.push('Điểm nền phải là số hợp lệ và không âm.');
  }
  if (!Number.isFinite(config.commonViolationPoints) || config.commonViolationPoints < 0) {
    errors.push('Điểm trừ vi phạm thông thường phải là số hợp lệ và không âm.');
  }
  if (!Number.isFinite(config.speakingPoints) || config.speakingPoints < 0) {
    errors.push('Điểm cộng phát biểu phải là số hợp lệ và không âm.');
  }
  if (!Number.isInteger(config.effectiveFromWeek) || config.effectiveFromWeek < 1 || config.effectiveFromWeek > 35) {
    errors.push('Tuần áp dụng cấu hình phải nằm trong khoảng từ Tuần 1 đến Tuần 35.');
  }
  if (!Number.isInteger(config.semester1EndWeek) || config.semester1EndWeek < 1 || config.semester1EndWeek > 34) {
    errors.push('Tuần kết thúc Học kỳ I phải nằm trong khoảng từ Tuần 1 đến Tuần 34.');
  }
  for (const item of config.specialViolations || []) {
    if (!item.name || !item.name.trim()) {
      errors.push('Tên vi phạm đặc biệt không được để trống.');
    }
    if (!Number.isFinite(item.points) || item.points < 0) {
      errors.push(`Điểm trừ của vi phạm đặc biệt "${item.name || item.id}" phải là số không âm.`);
    }
  }
  for (const item of config.commonViolations || []) {
    if (!item.name || !item.name.trim()) {
      errors.push('Tên vi phạm thông thường không được để trống.');
    }
    if (!Number.isFinite(item.points) || item.points < 0) {
      errors.push(`Điểm trừ của vi phạm thông thường "${item.name || item.id}" phải là số không âm.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function parseWeekNumber(weekLabelOrId: string | number): number {
  if (typeof weekLabelOrId === 'number' && Number.isFinite(weekLabelOrId)) {
    return Math.max(1, Math.min(35, Math.floor(weekLabelOrId)));
  }
  const match = String(weekLabelOrId || '').match(/(\d+)/);
  if (!match) return 1;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(35, Math.floor(num));
}

export function buildWeekId(weekNumber: number): string {
  return `week_${parseWeekNumber(weekNumber)}`;
}

export function buildWeekLabel(weekNumber: number): string {
  return `Tuần ${parseWeekNumber(weekNumber)}`;
}

/**
 * Chuẩn hóa chuỗi tiếng Việt: Unicode NFC, viết thường, loại bỏ ký tự dư thừa và khoảng trắng thừa.
 */
export function normalizeVietnameseText(input: string): string {
  return String(input || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D"']/g, ' ')
    .replace(/[()[\]{}!?.,;:/\\|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripVietnameseDiacritics(input: string): string {
  return normalizeVietnameseText(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tách nhiều vi phạm theo dấu phẩy (,), chấm phẩy (;) hoặc xuống dòng (\n).
 * TUYỆT ĐỐI KHÔNG tự động gộp trùng các hành vi giống nhau để bảo toàn số lượt thực tế.
 */
export function splitViolationEntries(rawText: string): string[] {
  return String(rawText || '')
    .split(/[,;\r\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

const UNCERTAINTY_OR_NEGATION_PATTERNS = [
  /\bkhong phai\b/,
  /\bkhong he\b/,
  /\bkhong co\b/,
  /\bkhong tham gia\b/,
  /\bkhong danh nhau\b/,
  /\bkhong bao luc\b/,
  /\bkhong hut thuoc\b/,
  /\bkhong quay\b/,
  /\bkhong gian lan\b/,
  /\bkhong dung dien thoai\b/,
  /\bkhong su dung dien thoai\b/,
  /\bkhong mang dien thoai\b/,
  /\bkhong vi pham\b/,
  /\bchua xac minh\b/,
  /\bchua ro\b/,
  /\bchua chac\b/,
  /\bnghi ngo\b/,
  /\bnghi van\b/,
  /\btin don\b/,
  /\bco ve\b/,
  /\bhinh nhu\b/,
  /\bkhong chac\b/,
  /\bchi tranh luan\b/,
  /\bchi cai nhau nhe\b/,
  /\bkhong phai loi\b/,
  /\bnham lan\b/,
  /\bhieu nham\b/,
  /\bcan kiem tra lai\b/,
  /\bcan xac minh\b/,
];

const AMBIGUOUS_ABSENCE_PATTERNS = [
  /\bvang chua ro\b/,
  /\bnghi chua ro\b/,
  /\bvang khong ro\b/,
  /\bnghi khong ro\b/,
  /\bvang chua co phep\b/,
  /\bnghi chua co phep\b/,
  /\bchua co phep\b/,
  /\bchua xac nhan co phep\b/,
  /\bchua xac minh co phep\b/,
  /\bchua ro co phep\b/,
  /\bchua ro ly do\b/,
  /\bkhong ro ly do\b/,
  /\bchua biet ly do\b/,
  /\bchua xin phep ro\b/,
  /\bnghi chua biet co phep\b/,
  /\bvang chua biet co phep\b/,
];

const BARE_AMBIGUOUS_ABSENCE_EXACT = new Set([
  'vang',
  'vang hoc',
  'vang mat',
  'nghi',
  'nghi hoc',
  'vang buoi sang',
  'vang buoi chieu',
  'vang tiet',
  'nghi buoi sang',
  'nghi buoi chieu',
]);

const EXPLICIT_UNEXCUSED_ABSENCE_PATTERNS = [
  /\bkhong phep\b/,
  /\bk phep\b/,
  /\bkhong co phep\b/,
  /\bvang kp\b/,
  /\bnghi kp\b/,
  /\bkp\b/,
  /\bbo hoc\b/,
  /\btron tiet\b/,
  /\bcup tiet\b/,
  /\bbo tiet\b/,
  /\btron hoc\b/,
];

function containsKeywordToken(haystackNorm: string, haystackNoAccent: string, keyword: string): boolean {
  const kwNorm = normalizeVietnameseText(keyword);
  const kwNoAccent = stripVietnameseDiacritics(keyword);
  if (!kwNorm || kwNorm.length < 2) return false;
  const paddedNorm = ` ${haystackNorm} `;
  const paddedNoAccent = ` ${haystackNoAccent} `;
  return paddedNorm.includes(` ${kwNorm} `) || paddedNoAccent.includes(` ${kwNoAccent} `);
}

function hasUncertaintyOrNegation(textNoAccent: string): boolean {
  return UNCERTAINTY_OR_NEGATION_PATTERNS.some((pattern) => pattern.test(textNoAccent));
}

function isAmbiguousAbsenceText(textNoAccent: string): boolean {
  if (BARE_AMBIGUOUS_ABSENCE_EXACT.has(textNoAccent)) return true;
  if (AMBIGUOUS_ABSENCE_PATTERNS.some((pattern) => pattern.test(textNoAccent))) return true;
  // Các câu dạng "vắng tiết 3", "nghỉ học sáng thứ 2" không nêu có phép hay không phép
  const mentionsAbsence = /\b(vang|nghi hoc|vang hoc|vang mat)\b/.test(textNoAccent);
  const mentionsExcusedOrUnexcused =
    /\b(co phep|cp|nghi phep|xin phep|don xin phep|giay phep|ly do chinh dang|vang p|khong phep|k phep|kp|tron tiet|cup tiet|bo tiet|bo hoc)\b/.test(
      textNoAccent
    );
  if (mentionsAbsence && !mentionsExcusedOrUnexcused) {
    return true;
  }
  return false;
}

function isExplicitUnexcusedAbsenceText(textNoAccent: string): boolean {
  return EXPLICIT_UNEXCUSED_ABSENCE_PATTERNS.some((pattern) => pattern.test(textNoAccent));
}

export function isUnexcusedAbsenceRecord(rec: Pick<FlexibleEmulationRecord, 'eventType' | 'categoryId' | 'categoryName' | 'originalContent'>): boolean {
  if (rec.eventType !== 'common_violation') return false;
  if (rec.categoryId === 'cv_unexcused_absence') return true;
  const checkText = stripVietnameseDiacritics(`${rec.categoryName || ''} ${rec.originalContent || ''}`);
  return isExplicitUnexcusedAbsenceText(checkText);
}

/**
 * Bộ phân loại hành vi theo thứ tự ưu tiên 5 bước (hoạt động 100% không cần Gemini API key):
 * Bước 1: Chuẩn hóa chữ hoa/thường, dấu tiếng Việt, khoảng trắng, ký tự thừa.
 * Bước 2: Kiểm tra nhóm Ghi nhận chuyên cần trung tính (Vắng có phép = 0 điểm) & vắng học mơ hồ:
 *         - Vắng chưa rõ lý do / chưa xác nhận có phép -> `needsConfirmation = true`, 0 điểm (không tự trừ, không tự coi là có phép).
 *         - Không bao giờ nhầm "vắng không phép / KP" thành "vắng có phép / CP".
 *         - Khớp `EXCUSED_ABSENCE` -> `eventType: 'excused_absence'`, `severity: 'neutral'`, `configuredPoint: 0`.
 * Bước 3: Đối chiếu danh mục Vi phạm đặc biệt đang bật.
 * Bước 4: Đối chiếu danh mục Vi phạm thông thường đang bật (bao gồm Vắng không phép).
 * Bước 5: Nội dung chưa rõ -> chuyển `needsConfirmation = true`.
 */
export function classifySingleViolationText(
  rawEntry: string,
  config: FlexibleEmulationConfig,
  index = 0
): ParsedViolationPreviewItem {
  const originalContent = String(rawEntry || '').trim();
  const normalizedContent = normalizeVietnameseText(originalContent);
  const noAccent = stripVietnameseDiacritics(originalContent);
  const uncertainOrNegated = hasUncertaintyOrNegation(noAccent);
  const explicitUnexcused = isExplicitUnexcusedAbsenceText(noAccent);

  const activeNeutrals = (
    config.neutralCriteria && config.neutralCriteria.length > 0
      ? config.neutralCriteria
      : DEFAULT_NEUTRAL_CRITERIA
  ).filter((n) => n.active);
  const activeSpecials = (config.specialViolations || []).filter((s) => s.active);
  const activeCommons = (config.commonViolations || []).filter((c) => c.active);

  // BƯỚC 2A: Vắng học mơ hồ / chưa xác minh có phép hay không phép -> Cần xác nhận, tuyệt đối không tự trừ điểm
  if (!explicitUnexcused && isAmbiguousAbsenceText(noAccent)) {
    return {
      tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      originalContent,
      normalizedContent,
      eventType: 'common_violation',
      severity: 'normal',
      categoryId: 'absence_needs_confirmation',
      categoryName: 'Vắng học — Cần xác minh có phép/không phép',
      configuredPoint: 0,
      needsConfirmation: true,
      classificationNote:
        'Chưa xác định rõ vắng có phép hay vắng không phép. Hệ thống tạm giữ 0 điểm và chuyển trạng thái Cần xác nhận để GVCN kiểm duyệt.',
      matchedKeywords: [],
    };
  }

  // BƯỚC 2B: Nhóm ghi nhận chuyên cần trung tính (Vắng có phép — 0 điểm, KHÔNG tính là vi phạm)
  if (!explicitUnexcused) {
    const neutralMatches: {
      criterion: FlexibleNeutralCriterion;
      matchedKeywords: string[];
      longestKeywordLen: number;
    }[] = [];

    for (const criterion of activeNeutrals) {
      const candidates = [criterion.name, ...(criterion.synonyms || [])].filter(Boolean);
      const matchedKeywords: string[] = [];
      for (const kw of candidates) {
        if (containsKeywordToken(normalizedContent, noAccent, kw)) {
          matchedKeywords.push(kw);
        }
      }
      if (matchedKeywords.length > 0) {
        const longestKeywordLen = Math.max(...matchedKeywords.map((k) => k.length));
        neutralMatches.push({ criterion, matchedKeywords, longestKeywordLen });
      }
    }

    if (neutralMatches.length > 0) {
      neutralMatches.sort((a, b) => b.longestKeywordLen - a.longestKeywordLen);
      const best = neutralMatches[0];

      // Guard against negated statements like "không phải vắng có phép" or "chưa xác minh vắng có phép"
      if (uncertainOrNegated) {
        return {
          tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          originalContent,
          normalizedContent,
          eventType: 'common_violation',
          severity: 'normal',
          categoryId: 'absence_needs_confirmation',
          categoryName: 'Vắng học — Cần xác minh có phép/không phép',
          configuredPoint: 0,
          needsConfirmation: true,
          classificationNote:
            'Nội dung nghỉ học có yếu tố nghi vấn/chưa xác minh; chuyển Cần xác nhận và tạm giữ 0 điểm để GVCN kiểm tra.',
          matchedKeywords: best.matchedKeywords,
        };
      }

      return {
        tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        originalContent,
        normalizedContent,
        eventType: 'excused_absence',
        severity: 'neutral',
        categoryId: best.criterion.id || 'EXCUSED_ABSENCE',
        categoryName: best.criterion.name || 'Vắng có phép',
        configuredPoint: 0,
        needsConfirmation: false,
        classificationNote:
          'Ghi nhận chuyên cần trung tính (Vắng có phép) — Không trừ điểm thi đua (0 điểm) và không tính vào số lượt vi phạm.',
        matchedKeywords: best.matchedKeywords,
      };
    }
  }

  // BƯỚC 3: Đối chiếu danh mục Vi phạm đặc biệt đang bật
  const specialMatches: {
    criterion: FlexibleViolationCriterion;
    matchedKeywords: string[];
    longestKeywordLen: number;
  }[] = [];

  for (const criterion of activeSpecials) {
    const candidates = [criterion.name, ...(criterion.synonyms || [])].filter(Boolean);
    const matchedKeywords: string[] = [];
    for (const kw of candidates) {
      if (containsKeywordToken(normalizedContent, noAccent, kw)) {
        matchedKeywords.push(kw);
      }
    }
    if (matchedKeywords.length > 0) {
      const longestKeywordLen = Math.max(...matchedKeywords.map((k) => k.length));
      specialMatches.push({ criterion, matchedKeywords, longestKeywordLen });
    }
  }

  if (specialMatches.length > 0) {
    specialMatches.sort(
      (a, b) =>
        b.longestKeywordLen - a.longestKeywordLen ||
        b.criterion.points - a.criterion.points
    );
    const best = specialMatches[0];
    const isMultiSpecialMatch = specialMatches.length > 1;

    if (uncertainOrNegated) {
      return {
        tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        originalContent,
        normalizedContent,
        eventType: 'common_violation',
        severity: 'normal',
        categoryId: 'needs_confirmation_ambiguous',
        categoryName: `Cần GVCN xác minh (liên quan: ${best.criterion.name})`,
        configuredPoint: 0,
        needsConfirmation: true,
        classificationNote:
          'Mô tả có yếu tố phủ định hoặc chưa xác minh rõ. Hệ thống không tự trừ điểm vi phạm đặc biệt; chuyển trạng thái cần xác nhận để GVCN kiểm tra.',
        matchedKeywords: best.matchedKeywords,
      };
    }

    return {
      tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      originalContent,
      normalizedContent,
      eventType: 'special_violation',
      severity: 'special',
      categoryId: best.criterion.id,
      categoryName: best.criterion.name,
      configuredPoint: Number(best.criterion.points) || 0,
      needsConfirmation: isMultiSpecialMatch,
      classificationNote: isMultiSpecialMatch
        ? `Khớp nhiều từ khóa vi phạm đặc biệt (${specialMatches.map((m) => m.criterion.name).join(', ')}). Chỉ chọn 1 tiêu chí duy nhất và yêu cầu GVCN xác nhận.`
        : `Khớp danh mục vi phạm đặc biệt "${best.criterion.name}" (bắt buộc GVCN xác minh trước khi tính điểm chính thức).`,
      matchedKeywords: best.matchedKeywords,
    };
  }

  // BƯỚC 4: Đối chiếu danh mục Vi phạm thông thường đang bật (bao gồm Vắng không phép)
  // Đảm bảo luôn có từ khóa Vắng không phép dự phòng nếu cấu hình cũ chưa bổ sung cv_unexcused_absence
  const effectiveCommons = activeCommons.some((c) => c.id === 'cv_unexcused_absence')
    ? activeCommons
    : [
        ...activeCommons,
        {
          ...DEFAULT_COMMON_VIOLATIONS.find((d) => d.id === 'cv_unexcused_absence')!,
          points: config.commonViolationPoints,
        },
      ];

  const commonMatches: {
    criterion: FlexibleViolationCriterion;
    matchedKeywords: string[];
    longestKeywordLen: number;
  }[] = [];

  for (const criterion of effectiveCommons) {
    const candidates = [criterion.name, ...(criterion.synonyms || [])].filter(Boolean);
    const matchedKeywords: string[] = [];
    for (const kw of candidates) {
      if (containsKeywordToken(normalizedContent, noAccent, kw)) {
        matchedKeywords.push(kw);
      }
    }
    if (matchedKeywords.length > 0) {
      const longestKeywordLen = Math.max(...matchedKeywords.map((k) => k.length));
      commonMatches.push({ criterion, matchedKeywords, longestKeywordLen });
    }
  }

  if (commonMatches.length > 0) {
    commonMatches.sort((a, b) => b.longestKeywordLen - a.longestKeywordLen);
    const best = commonMatches[0];
    const pointValue =
      Number.isFinite(best.criterion.points) && best.criterion.points >= 0
        ? best.criterion.points
        : config.commonViolationPoints;

    if (uncertainOrNegated && !explicitUnexcused) {
      return {
        tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        originalContent,
        normalizedContent,
        eventType: 'common_violation',
        severity: 'normal',
        categoryId: best.criterion.id,
        categoryName: best.criterion.name,
        configuredPoint: 0,
        needsConfirmation: true,
        classificationNote:
          'Nội dung có dấu hiệu phủ định hoặc cần xác minh thêm; tạm để mức 0 điểm cho tới khi GVCN kiểm duyệt.',
        matchedKeywords: best.matchedKeywords,
      };
    }

    return {
      tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      originalContent,
      normalizedContent,
      eventType: 'common_violation',
      severity: 'normal',
      categoryId: best.criterion.id,
      categoryName: best.criterion.name,
      configuredPoint: Number(pointValue),
      needsConfirmation: false,
      classificationNote: `Nhận diện vi phạm thông thường: ${best.criterion.name}.`,
      matchedKeywords: best.matchedKeywords,
    };
  }

  // BƯỚC 5: Không khớp danh mục cụ thể -> gợi ý vi phạm thông thường và đánh dấu cần xác nhận
  return {
    tempId: `pv_${index}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    originalContent,
    normalizedContent,
    eventType: 'common_violation',
    severity: 'normal',
    categoryId: 'common_unclassified',
    categoryName: uncertainOrNegated
      ? 'Mô tả chưa rõ / cần xác minh'
      : 'Vi phạm thông thường (khác)',
    configuredPoint: uncertainOrNegated ? 0 : Number(config.commonViolationPoints) || 0,
    needsConfirmation: true,
    classificationNote: uncertainOrNegated
      ? 'Nội dung có yếu tố nghi vấn hoặc phủ định, yêu cầu GVCN xác minh.'
      : 'Chưa khớp từ khóa trong từ điển cấu hình; tạm gợi ý nhóm Vi phạm thông thường và đánh dấu cần xác nhận.',
    matchedKeywords: [],
  };
}

export function parseAndClassifyViolationText(
  rawText: string,
  config: FlexibleEmulationConfig
): ParsedViolationPreviewItem[] {
  const parts = splitViolationEntries(rawText);
  return parts.map((part, idx) => classifySingleViolationText(part, config, idx));
}

/**
 * Xác định tổ chính xác của một học sinh tại một tuần cụ thể dựa trên lịch sử chuyển tổ.
 * Đảm bảo việc học sinh đổi tổ giữa năm KHÔNG làm sai lệch thống kê của các tuần cũ.
 */
export function resolveStudentTeamForWeek(
  student: Pick<StudentRecord, 'id' | 'code' | 'team'>,
  weekNumber: number,
  teamHistory: FlexibleTeamHistoryRecord[]
): number {
  const relevant = teamHistory
    .filter(
      (h) =>
        h.studentId === student.id ||
        (student.code && h.studentCode === student.code)
    )
    .sort((a, b) => a.effectiveWeek - b.effectiveWeek || a.timestampMs - b.timestampMs);

  if (relevant.length === 0) {
    return Number(student.team) || 0;
  }

  // Nếu tuần đang xét nằm TRƯỚC lần chuyển tổ đầu tiên -> lấy fromTeam của lần chuyển đầu tiên
  if (weekNumber < relevant[0].effectiveWeek) {
    return Number(relevant[0].fromTeam) || Number(student.team) || 0;
  }

  // Lấy bản ghi chuyển tổ gần nhất có effectiveWeek <= weekNumber
  let resolved = Number(relevant[0].toTeam) || Number(student.team) || 0;
  for (const h of relevant) {
    if (h.effectiveWeek <= weekNumber) {
      resolved = Number(h.toTeam) || resolved;
    } else {
      break;
    }
  }
  return resolved;
}

/**
 * Chọn phiên bản cấu hình đang có hiệu lực cho một tuần cụ thể.
 * Cấu hình mới áp dụng từ `effectiveFromWeek` trở đi; không tự đổi tuần đã chốt.
 */
export function resolveConfigForWeek(
  currentConfig: FlexibleEmulationConfig,
  configVersions: FlexibleEmulationConfig[],
  weekNumber: number
): FlexibleEmulationConfig {
  if (!configVersions || configVersions.length === 0) {
    return currentConfig;
  }
  const sorted = [...configVersions].sort((a, b) => a.version - b.version);
  const eligible = sorted.filter((c) => (c.effectiveFromWeek || 1) <= weekNumber);
  if (eligible.length > 0) {
    return eligible[eligible.length - 1];
  }
  return sorted[0] || currentConfig;
}

/** YEAR-02B: use a verified history snapshot, never current/default config for a week. */
export function resolveHistoricalFlexibleWeek(
  history: FlexibleEmulationConfig[] | undefined,
  week: number,
  scope: { ownerUid: string; workspaceId: string; academicYearId: string }
): { config: FlexibleEmulationConfig | null; error: string } {
  try {
    const result = resolveEffectiveWeekConfig(history?.filter(h => h?.id !== 'current'), week,
      scope.ownerUid, scope.workspaceId, scope.workspaceId, scope.academicYearId);
    const config = result.historical;
    if (!result.valid || !config) return {config: null, error: result.errors.join(' ')};
    if (config.emulationMethod !== 'flexible_points') return {config: null, error: 'Tuần này chưa áp dụng Thi đua linh hoạt 360.'};
    if (!Array.isArray(config.commonViolations) || !Array.isArray(config.specialViolations) ||
        !Array.isArray(config.otherBonusCatalog) ||
        (config.neutralCriteria !== undefined && !Array.isArray(config.neutralCriteria)) ||
        !['total','average'].includes(config.rankingMode) ||
        typeof config.allowExceedBase !== 'boolean' || typeof config.allowNegative !== 'boolean' ||
        typeof config.commonViolationRequiresApproval !== 'boolean' || typeof config.speakingRequiresApproval !== 'boolean') {
      return {config: null, error: 'Quy chế lịch sử thiếu trường bắt buộc.'};
    }
    const criteria = [...config.commonViolations, ...config.specialViolations, ...(config.neutralCriteria || [])];
    const ids = new Set<string>();
    for (const item of criteria) {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
          typeof item.name !== 'string' || !Array.isArray(item.synonyms) || item.synonyms.some(v => typeof v !== 'string') ||
          typeof item.active !== 'boolean' || !Number.isFinite(item.points) || item.points < 0) {
        return {config: null, error: 'Danh mục tiêu chí lịch sử không hợp lệ hoặc trùng ID.'};
      }
      ids.add(item.id);
    }
    for (const item of config.otherBonusCatalog) {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
          typeof item.name !== 'string' || typeof item.active !== 'boolean') {
        return {config: null, error: 'Danh mục điểm cộng lịch sử không hợp lệ hoặc trùng ID.'};
      }
      ids.add(item.id);
    }
    const validation = validateFlexibleConfig(config);
    if (!validation.valid) return {config: null, error: validation.errors.join(' ')};
    return {config, error: ''};
  } catch {
    return {config: null, error: 'Lịch sử quy chế không hợp lệ; cần GVCN đối chiếu.'};
  }
}

/** A stable locked snapshot takes precedence over all later rule edits. */
export function calculateHistoricalFlexibleStandings(
  params: Omit<CalculateFlexibleWeekParams, 'config'>,
  history: FlexibleEmulationConfig[] | undefined,
  scope: { ownerUid: string; workspaceId: string; academicYearId: string }
): FlexibleWeekComputationResult | null {
  if (!Number.isSafeInteger(params.weekNumber) || params.weekNumber < 1 || params.weekNumber > 35) return null;
  const snapshot = params.lockedSnapshot;
  if (snapshot?.status === 'locked') {
    if (snapshot.weekNumber !== params.weekNumber || snapshot.ownerUid !== scope.ownerUid || snapshot.workspaceId !== scope.workspaceId) return null;
    // The locked branch never reads config; pass the original historical snapshot values only.
    return calculateFlexibleWeekStandings({...params, config: {version: snapshot.configVersion} as FlexibleEmulationConfig});
  }
  const resolved = resolveHistoricalFlexibleWeek(history, params.weekNumber, scope);
  return resolved.config ? calculateFlexibleWeekStandings({...params, config: resolved.config}) : null;
}

function applyScoreBounds(
  rawScore: number,
  basePoints: number,
  allowExceedBase: boolean,
  allowNegative: boolean
): number {
  let result = rawScore;
  if (!allowExceedBase && result > basePoints) {
    result = basePoints;
  }
  if (!allowNegative && result < 0) {
    result = 0;
  }
  return result;
}

function getEffectiveApprovedPoints(record: FlexibleEmulationRecord): number {
  // BẤT BIẾN: Vắng có phép (excused_absence) LUÔN = 0 điểm, không bao giờ trừ hoặc cộng điểm
  if (record.eventType === 'excused_absence') {
    return 0;
  }
  const qty = Math.max(1, Number(record.quantity) || 1);
  // Khi đã duyệt, approvedPoint là tổng điểm chính thức của bản ghi (hoặc fallback từ configuredPoint * qty cho dữ liệu cũ)
  if (Number.isFinite(record.approvedPoint) && record.approvedPoint >= 0) {
    return record.approvedPoint;
  }
  if (record.eventType === 'other_bonus') {
    return Math.max(0, Number(record.approvedPoint) || 0);
  }
  return Math.max(0, (Number(record.configuredPoint) || 0) * qty);
}

/** Match the existing submit API quantity bound; never silently round or truncate. */
export const MAX_SPEAKING_TURNS_PER_SUBMISSION = 100;
export function validateSpeakingEntry(points: number, turns: number): { enabled: boolean; valid: boolean; quantity: number } {
  if (!Number.isFinite(points) || points < 0) return { enabled: false, valid: false, quantity: 0 };
  if (points === 0) return { enabled: false, valid: true, quantity: 0 };
  const valid = Number.isSafeInteger(turns) && turns >= 0 && turns <= MAX_SPEAKING_TURNS_PER_SUBMISSION;
  return { enabled: true, valid, quantity: valid ? turns : 0 };
}

function getEffectivePendingPoints(record: FlexibleEmulationRecord): number {
  if (record.eventType === 'excused_absence') {
    return 0;
  }
  const qty = Math.max(1, Number(record.quantity) || 1);
  if (record.eventType === 'other_bonus') {
    return 0; // Đề xuất điểm cộng khác chưa có điểm chính thức trước khi GVCN duyệt và nhập điểm
  }
  return Math.max(0, (Number(record.configuredPoint) || 0) * qty);
}

export interface CalculateFlexibleWeekParams {
  weekNumber: number;
  students: StudentRecord[];
  records: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  teamHistory?: FlexibleTeamHistoryRecord[];
  lockedSnapshot?: FlexibleWeekSnapshot | null;
}

export interface FlexibleWeekComputationResult {
  weekNumber: number;
  weekId: string;
  weekLabel: string;
  isLocked: boolean;
  configVersion: number;
  basePoints: number;
  rankingMode: 'average' | 'total';
  studentSummaries: Record<string, FlexibleStudentWeekSummary>;
  teamStats: FlexibleTeamWeekSummary[];
  pendingTotalCount: number;
}

/**
 * Động cơ tính điểm và xếp hạng thi đua tích lũy điểm linh hoạt theo tuần.
 * - Nếu tuần đã chốt (`lockedSnapshot.status === 'locked'`), trả nguyên bản snapshot đã chốt,
 *   tuyệt đối không tự tính lại khi cấu hình hoặc danh sách tổ thay đổi về sau.
 * - Điểm chính thức chỉ tính các bản ghi `status === 'approved'`.
 * - Điểm tạm tính bao gồm cả `pending` / `needs_confirmation` / `needs_revision` để theo dõi trực quan.
 * - Không làm tròn trung gian trong quá trình tính tổng và chia bình quân.
 */
export function calculateFlexibleWeekStandings({
  weekNumber,
  students,
  records,
  config,
  teamHistory = [],
  lockedSnapshot = null,
}: CalculateFlexibleWeekParams): FlexibleWeekComputationResult {
  const safeWeek = parseWeekNumber(weekNumber);
  const weekId = buildWeekId(safeWeek);
  const weekLabel = buildWeekLabel(safeWeek);

  if (lockedSnapshot && lockedSnapshot.status === 'locked') {
    const pendingInLocked = records.filter(
      (r) =>
        r.weekNumber === safeWeek &&
        (r.status === 'pending' || r.status === 'needs_confirmation' || r.status === 'needs_revision')
    ).length;
    return {
      weekNumber: safeWeek,
      weekId,
      weekLabel,
      isLocked: true,
      configVersion: lockedSnapshot.configVersion,
      basePoints: lockedSnapshot.basePoints,
      rankingMode: lockedSnapshot.rankingMode,
      studentSummaries: lockedSnapshot.studentSummaries || {},
      teamStats: lockedSnapshot.teamStats || [],
      pendingTotalCount: pendingInLocked,
    };
  }

  const basePoints = Number.isFinite(config.basePoints) ? config.basePoints : 100;
  const allowExceedBase = config.allowExceedBase !== false;
  const allowNegative = config.allowNegative !== false;
  const rankingMode = config.rankingMode === 'total' ? 'total' : 'average';

  // Deduplicate records by id to guarantee never double-counting the same record
  const uniqueWeekRecordsMap = new Map<string, FlexibleEmulationRecord>();
  for (const r of records) {
    if (parseWeekNumber(r.weekNumber || r.weekId) !== safeWeek) continue;
    if (!uniqueWeekRecordsMap.has(r.id)) {
      uniqueWeekRecordsMap.set(r.id, r);
    }
  }
  const weekRecords = Array.from(uniqueWeekRecordsMap.values());

  const studentSummaries: Record<string, FlexibleStudentWeekSummary> = {};
  const studentKeyByCode = new Map<string, string>();
  const studentKeyById = new Map<string, string>();

  for (const st of students) {
    const key = st.id || st.code;
    const resolvedTeam = resolveStudentTeamForWeek(st, safeWeek, teamHistory);
    studentKeyById.set(st.id, key);
    if (st.code) studentKeyByCode.set(st.code, key);
    studentSummaries[key] = {
      studentId: st.id,
      studentCode: st.code,
      studentName: st.fullName,
      teamId: resolvedTeam,
      rosterOrder: st.rosterOrder,
      basePoints,
      commonViolationCount: 0,
      specialViolationCount: 0,
      totalViolationCount: 0,
      approvedViolationDetails: [],
      speakingEnabled: Number.isFinite(config.speakingPoints) && config.speakingPoints > 0,
      excusedAbsenceCount: 0,
      unexcusedAbsenceCount: 0,
      approvedDeductionPoints: 0,
      speakingCount: 0,
      approvedSpeakingPoints: 0,
      otherBonusCount: 0,
      approvedOtherBonusPoints: 0,
      totalApprovedBonusPoints: 0,
      officialScore: basePoints,
      provisionalDeductionPoints: 0,
      provisionalBonusPoints: 0,
      provisionalScore: basePoints,
      pendingCount: 0,
      needsConfirmationCount: 0,
      needsRevisionCount: 0,
      rejectedCount: 0,
    };
  }

  let pendingTotalCount = 0;

  for (const rec of weekRecords) {
    const summaryKey =
      studentKeyById.get(rec.studentId) ||
      studentKeyByCode.get(rec.studentCode) ||
      rec.studentId ||
      rec.studentCode;
    const summary = studentSummaries[summaryKey];
    if (!summary) continue;

    const qty = Math.max(1, Number(rec.quantity) || 1);

    if (rec.status === 'rejected' || rec.status === 'cancelled') {
      summary.rejectedCount += 1;
      continue;
    }

    if (rec.status === 'approved') {
      const pts = getEffectiveApprovedPoints(rec);
      // Record only approved criterion labels, not raw content, dates or private notes.
      // The same deduplicated records and point resolver feed both the detail and score.
      if (rec.eventType === 'common_violation' || rec.eventType === 'special_violation') {
        const severity = rec.eventType === 'special_violation' ? 'special' : 'normal';
        const categoryName = typeof rec.categoryName === 'string' && rec.categoryName.trim()
          ? rec.categoryName.trim() : 'Chưa rõ tên tiêu chí';
        const details = summary.approvedViolationDetails!;
        const existing = details.find(d => d.categoryName === categoryName && d.severity === severity);
        if (existing) { existing.count += qty; existing.deductionPoints += pts; }
        else details.push({categoryName, severity, count: qty, deductionPoints: pts});
      }
      if (rec.eventType === 'excused_absence') {
        // Vắng có phép: chỉ thống kê chuyên cần, TUYỆT ĐỐI KHÔNG cộng vào vi phạm hay điểm trừ
        summary.excusedAbsenceCount += qty;
      } else if (rec.eventType === 'common_violation') {
        summary.commonViolationCount += qty;
        summary.totalViolationCount += qty;
        if (isUnexcusedAbsenceRecord(rec)) {
          summary.unexcusedAbsenceCount += qty;
        }
        summary.approvedDeductionPoints += pts;
        summary.provisionalDeductionPoints += pts;
      } else if (rec.eventType === 'special_violation') {
        summary.specialViolationCount += qty;
        summary.totalViolationCount += qty;
        summary.approvedDeductionPoints += pts;
        summary.provisionalDeductionPoints += pts;
      } else if (rec.eventType === 'speaking') {
        summary.speakingCount += qty;
      } else if (rec.eventType === 'other_bonus') {
        summary.otherBonusCount += qty;
        summary.approvedOtherBonusPoints += pts;
        summary.totalApprovedBonusPoints += pts;
        summary.provisionalBonusPoints += pts;
      }
      continue;
    }

    // Pending / Needs Confirmation / Needs Revision -> ONLY affects provisional score, NEVER official score
    pendingTotalCount += 1;
    if (rec.status === 'needs_confirmation') summary.needsConfirmationCount += 1;
    else if (rec.status === 'needs_revision') summary.needsRevisionCount += 1;
    else summary.pendingCount += 1;

    const pendingPts = getEffectivePendingPoints(rec);
    if (rec.eventType === 'common_violation' || rec.eventType === 'special_violation') {
      summary.provisionalDeductionPoints += pendingPts;
    } else if (rec.eventType === 'speaking') {
      summary.provisionalBonusPoints += pendingPts;
    }
    // excused_absence pending also contributes 0 to provisional deduction
  }

  const pConfig = resolveWeeklyParticipationConfig(config, safeWeek);

  // Finalize student scores
  for (const summary of Object.values(studentSummaries)) {
    const pScore = calculateParticipationScore(summary.speakingCount, pConfig);
    summary.approvedSpeakingPoints = pScore.bonusPoints;
    summary.participationPenaltyPoints = pScore.penaltyPoints;
    if (pScore.penaltyPoints > 0) {
      summary.approvedDeductionPoints += pScore.penaltyPoints;
      summary.provisionalDeductionPoints += pScore.penaltyPoints;
    }
    summary.totalApprovedBonusPoints = summary.approvedSpeakingPoints + summary.approvedOtherBonusPoints;

    summary.approvedViolationDetails?.sort((a,b) => a.severity.localeCompare(b.severity) || a.categoryName.localeCompare(b.categoryName, "vi"));
    const rawOfficial =
      summary.basePoints -
      summary.approvedDeductionPoints +
      summary.approvedSpeakingPoints +
      summary.approvedOtherBonusPoints;
    const rawProvisional =
      summary.basePoints -
      summary.provisionalDeductionPoints +
      summary.provisionalBonusPoints;
    summary.officialScore = applyScoreBounds(rawOfficial, summary.basePoints, allowExceedBase, allowNegative);
    summary.provisionalScore = applyScoreBounds(rawProvisional, summary.basePoints, allowExceedBase, allowNegative);
  }

  // Discover active team numbers dynamically (always include 1..4 if students exist in them, plus any other positive team numbers)
  const teamIdsSet = new Set<number>([1, 2, 3, 4]);
  for (const summary of Object.values(studentSummaries)) {
    if (summary.teamId > 0) teamIdsSet.add(summary.teamId);
  }
  const sortedTeamIds = Array.from(teamIdsSet).sort((a, b) => a - b);

  const teamStats: FlexibleTeamWeekSummary[] = sortedTeamIds.map((teamId) => {
    const members = Object.values(studentSummaries).filter((s) => s.teamId === teamId);
    const memberCount = members.length;
    const totalBasePoints = members.reduce((sum, m) => sum + m.basePoints, 0);
    const commonViolationCount = members.reduce((sum, m) => sum + m.commonViolationCount, 0);
    const specialViolationCount = members.reduce((sum, m) => sum + m.specialViolationCount, 0);
    const totalViolationCount = members.reduce((sum, m) => sum + m.totalViolationCount, 0);
    const excusedAbsenceCount = members.reduce((sum, m) => sum + m.excusedAbsenceCount, 0);
    const unexcusedAbsenceCount = members.reduce((sum, m) => sum + m.unexcusedAbsenceCount, 0);
    const totalDeductionPoints = members.reduce((sum, m) => sum + m.approvedDeductionPoints, 0);
    const speakingCount = members.reduce((sum, m) => sum + m.speakingCount, 0);
    const totalSpeakingPoints = members.reduce((sum, m) => sum + m.approvedSpeakingPoints, 0);
    const otherBonusCount = members.reduce((sum, m) => sum + m.otherBonusCount, 0);
    const totalOtherBonusPoints = members.reduce((sum, m) => sum + m.approvedOtherBonusPoints, 0);
    const totalOfficialScore = members.reduce((sum, m) => sum + m.officialScore, 0);
    const totalProvisionalScore = members.reduce((sum, m) => sum + m.provisionalScore, 0);
    const pendingCount = members.reduce(
      (sum, m) => sum + m.pendingCount + m.needsConfirmationCount + m.needsRevisionCount,
      0
    );

    // No intermediate rounding; guard against divide-by-zero
    // excusedAbsenceCount NEVER affects team average or tie-breaker rates
    const averageOfficialScore = memberCount > 0 ? totalOfficialScore / memberCount : 0;
    const averageProvisionalScore = memberCount > 0 ? totalProvisionalScore / memberCount : 0;
    const specialViolationRate = memberCount > 0 ? specialViolationCount / memberCount : 0;
    const totalViolationRate = memberCount > 0 ? totalViolationCount / memberCount : 0;

    return {
      rank: 0,
      isTied: false,
      teamId,
      teamName: `Tổ ${teamId}`,
      memberCount,
      totalBasePoints,
      commonViolationCount,
      specialViolationCount,
      totalViolationCount,
      excusedAbsenceCount,
      unexcusedAbsenceCount,
      totalDeductionPoints,
      speakingCount,
      totalSpeakingPoints,
      otherBonusCount,
      totalOtherBonusPoints,
      totalOfficialScore,
      averageOfficialScore,
      totalProvisionalScore,
      averageProvisionalScore,
      pendingCount,
      specialViolationRate,
      totalViolationRate,
    };
  });

  // Rank teams: primary score desc -> specialViolationRate asc -> totalViolationRate asc -> tie
  const EPS = 1e-9;
  const activeTeams = teamStats.filter((t) => t.memberCount > 0);
  const emptyTeams = teamStats.filter((t) => t.memberCount === 0);

  const compareTeams = (a: FlexibleTeamWeekSummary, b: FlexibleTeamWeekSummary): number => {
    const scoreA = rankingMode === 'total' ? a.totalOfficialScore : a.averageOfficialScore;
    const scoreB = rankingMode === 'total' ? b.totalOfficialScore : b.averageOfficialScore;
    if (Math.abs(scoreB - scoreA) > EPS) return scoreB - scoreA;
    if (Math.abs(a.specialViolationRate - b.specialViolationRate) > EPS) {
      return a.specialViolationRate - b.specialViolationRate;
    }
    if (Math.abs(a.totalViolationRate - b.totalViolationRate) > EPS) {
      return a.totalViolationRate - b.totalViolationRate;
    }
    return a.teamId - b.teamId;
  };

  activeTeams.sort(compareTeams);

  for (let i = 0; i < activeTeams.length; i++) {
    const curr = activeTeams[i];
    if (i === 0) {
      curr.rank = 1;
      curr.isTied = false;
    } else {
      const prev = activeTeams[i - 1];
      const prevScore = rankingMode === 'total' ? prev.totalOfficialScore : prev.averageOfficialScore;
      const currScore = rankingMode === 'total' ? curr.totalOfficialScore : curr.averageOfficialScore;
      const sameScore = Math.abs(prevScore - currScore) <= EPS;
      const sameSpecialRate = Math.abs(prev.specialViolationRate - curr.specialViolationRate) <= EPS;
      const sameTotalRate = Math.abs(prev.totalViolationRate - curr.totalViolationRate) <= EPS;

      if (sameScore && sameSpecialRate && sameTotalRate) {
        curr.rank = prev.rank;
        curr.isTied = true;
        prev.isTied = true;
      } else {
        curr.rank = i + 1;
        curr.isTied = false;
      }
    }
  }

  for (const empty of emptyTeams) {
    empty.rank = 0;
    empty.isTied = false;
  }

  const orderedTeamStats = [...activeTeams, ...emptyTeams];

  return {
    weekNumber: safeWeek,
    weekId,
    weekLabel,
    isLocked: false,
    configVersion: config.version,
    basePoints,
    rankingMode,
    studentSummaries,
    teamStats: orderedTeamStats,
    pendingTotalCount,
  };
}

/** Old locked snapshots lack category detail; never reconstruct from mutable records. */
export function formatWeeklyApprovedViolations(summary: FlexibleStudentWeekSummary): string {
  if (!Array.isArray(summary.approvedViolationDetails)) return summary.totalViolationCount === 0
    ? 'Không có vi phạm đã duyệt' : 'Bản chốt cũ chưa lưu chi tiết';
  if (summary.approvedViolationDetails.length === 0) return summary.totalViolationCount === 0
    ? 'Không có vi phạm đã duyệt' : 'Chưa đủ chi tiết vi phạm';
  return summary.approvedViolationDetails.map(d => `${d.categoryName} (${d.count} lượt; −${formatFlexiblePoint(d.deductionPoints)}đ${d.severity === 'special' ? '; ĐB' : ''})`).join('; ');
}

/** Preserve historical speaking counts even if the selected rule disables new bonuses. */
export function showWeeklySpeakingColumn(members: FlexibleStudentWeekSummary[]): boolean {
  return members.some(m => m.speakingEnabled !== false || m.speakingCount > 0 || m.approvedSpeakingPoints !== 0);
}

export function buildFlexibleWeekLockSnapshot(params: {
  ownerUid: string;
  workspaceId: string;
  weekNumber: number;
  students: StudentRecord[];
  records: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  teamHistory?: FlexibleTeamHistoryRecord[];
  lockedBy: string;
}): FlexibleWeekSnapshot {
  const computed = calculateFlexibleWeekStandings({
    weekNumber: params.weekNumber,
    students: params.students,
    records: params.records,
    config: params.config,
    teamHistory: params.teamHistory,
    lockedSnapshot: null,
  });

  const memberRoster: FlexibleWeekRosterMember[] = params.students.map((st) => ({
    studentId: st.id,
    studentCode: st.code,
    fullName: st.fullName,
    teamId: resolveStudentTeamForWeek(st, computed.weekNumber, params.teamHistory || []),
    rosterOrder: st.rosterOrder,
  }));

  const nowMs = Date.now();
  return {
    id: computed.weekId,
    ownerUid: params.ownerUid,
    workspaceId: params.workspaceId,
    weekNumber: computed.weekNumber,
    weekLabel: computed.weekLabel,
    status: 'locked',
    configVersion: params.config.version,
    basePoints: params.config.basePoints,
    rankingMode: params.config.rankingMode,
    allowExceedBase: params.config.allowExceedBase,
    allowNegative: params.config.allowNegative,
    memberRoster,
    studentSummaries: computed.studentSummaries,
    teamStats: computed.teamStats,
    lockedBy: params.lockedBy,
    lockedAtMs: nowMs,
    reopenReason: '',
    reopenedBy: '',
    reopenedAtMs: 0,
    updatedAtMs: nowMs,
  };
}

export interface StudentViolationBreakdownRow {
  categoryId: string;
  categoryName: string;
  severity: 'normal' | 'special';
  count: number;
  totalDeductedPoints: number;
  latestEventDate: string;
  records: FlexibleEmulationRecord[];
}

export interface StudentWeeklyTrendPoint {
  weekNumber: number;
  weekLabel: string;
  officialScore: number;
  violationCount: number;
  commonViolationCount: number;
  specialViolationCount: number;
  excusedAbsenceCount: number;
  unexcusedAbsenceCount: number;
  speakingCount: number;
  otherBonusCount: number;
  deductionPoints: number;
  bonusPoints: number;
  isLocked: boolean;
}

export interface StudentFlexibleProfileAggregation {
  studentId: string;
  studentCode: string;
  studentName: string;
  filteredRecords: FlexibleEmulationRecord[];
  approvedRecords: FlexibleEmulationRecord[];
  pendingRecords: FlexibleEmulationRecord[];
  rejectedOrCancelledRecords: FlexibleEmulationRecord[];
  overview: {
    weeksCovered: number;
    totalAccumulatedScore: number;
    averageWeeklyScore: number | null;
    scoreBasis: 'locked_weeks' | 'date_range_not_week_score';
    unclosedWeeksWithRecords: number;
    totalViolationCount: number;
    commonViolationCount: number;
    specialViolationCount: number;
    excusedAbsenceCount: number;
    unexcusedAbsenceCount: number;
    totalDeductedPoints: number;
    totalSpeakingCount: number;
    totalSpeakingPoints: number;
    totalOtherBonusCount: number;
    totalOtherBonusPoints: number;
    pendingCount: number;
  };
  violationBreakdown: StudentViolationBreakdownRow[];
  excusedAbsenceRecords: FlexibleEmulationRecord[];
  unexcusedAbsenceRecords: FlexibleEmulationRecord[];
  positiveContributions: FlexibleEmulationRecord[];
  weeklySeries: StudentWeeklyTrendPoint[];
  trendSummary: {
    direction: 'improving' | 'stable' | 'needs_attention' | 'insufficient_data';
    label: string;
    detail: string;
  };
}

export interface StudentConductFilterOptions {
  mode: StudentConductTimeFilterMode;
  day?: string; // YYYY-MM-DD
  weekNumber?: number;
  month?: string; // YYYY-MM
  customFrom?: string; // YYYY-MM-DD
  customTo?: string; // YYYY-MM-DD
}

// Reports must not coerce missing/invalid weeks to week 1 (or clamp week 36 to 35).
function reportWeek(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 35 ? value : null;
}

function reportDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

function matchesTimeFilter(
  rec: FlexibleEmulationRecord,
  filter: StudentConductFilterOptions,
  semester1EndWeek: number
): boolean {
  const dateStr = reportDate(rec.eventDate);
  const weekNum = reportWeek(rec.weekNumber);
  switch (filter.mode) {
    case 'day':
      return dateStr !== null && dateStr === reportDate(filter.day);
    case 'week':
      return weekNum !== null && weekNum === reportWeek(filter.weekNumber);
    case 'month':
      return dateStr !== null && typeof filter.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(filter.month) && dateStr.startsWith(filter.month);
    case 'semester_1':
      return weekNum !== null && weekNum <= semester1EndWeek;
    case 'semester_2':
      return weekNum !== null && weekNum > semester1EndWeek;
    case 'custom': {
      const from = filter.customFrom ? reportDate(filter.customFrom) : null;
      const to = filter.customTo ? reportDate(filter.customTo) : null;
      if (!dateStr || (!from && !to) || (filter.customFrom && !from) || (filter.customTo && !to) || (from && to && from > to)) return false;
      return (!from || dateStr >= from) && (!to || dateStr <= to);
    }
    case 'academic_year':
      return true; // The caller supplies records of the selected workspace/year.
    default:
      return false;
  }
}

/**
 * Tổng hợp hồ sơ rèn luyện cá nhân theo thời gian cho đúng một học sinh (liên kết theo studentId / studentCode, KHÔNG ghép theo họ tên).
 */
export function aggregateStudentFlexibleProfile(params: {
  student: StudentRecord;
  allRecords: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  lockedSnapshots?: FlexibleWeekSnapshot[];
  filter: StudentConductFilterOptions;
}): StudentFlexibleProfileAggregation {
  const { student, allRecords, config, lockedSnapshots = [], filter } = params;
  const semester1EndWeek = config.semester1EndWeek || 18;

  // Strictly match by stable studentId (fallback studentCode ONLY when studentId matches or is empty)
  const studentOwnRecords = allRecords.filter((r) => {
    if (r.studentId && student.id && r.studentId === student.id) return true;
    if (!r.studentId && r.studentCode && student.code && r.studentCode === student.code) return true;
    return false;
  });

  // Deduplicate by record id
  const dedupMap = new Map<string, FlexibleEmulationRecord>();
  for (const r of studentOwnRecords) {
    if (!dedupMap.has(r.id)) dedupMap.set(r.id, r);
  }

  const filteredRecords = Array.from(dedupMap.values())
    .filter((r) => matchesTimeFilter(r, filter, semester1EndWeek))
    .sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || '') || (b.submittedAtMs || 0) - (a.submittedAtMs || 0));

  const approvedRecords = filteredRecords.filter((r) => r.status === 'approved');
  const pendingRecords = filteredRecords.filter(
    (r) => r.status === 'pending' || r.status === 'needs_confirmation' || r.status === 'needs_revision'
  );
  const rejectedOrCancelledRecords = filteredRecords.filter(
    (r) => r.status === 'rejected' || r.status === 'cancelled'
  );

  let commonViolationCount = 0;
  let specialViolationCount = 0;
  let excusedAbsenceCount = 0;
  let unexcusedAbsenceCount = 0;
  let totalDeductedPoints = 0;
  let totalSpeakingCount = 0;
  let totalSpeakingPoints = 0;
  let totalOtherBonusCount = 0;
  let totalOtherBonusPoints = 0;

  const breakdownMap = new Map<string, StudentViolationBreakdownRow>();
  const excusedAbsenceRecords: FlexibleEmulationRecord[] = [];
  const unexcusedAbsenceRecords: FlexibleEmulationRecord[] = [];
  const positiveContributions: FlexibleEmulationRecord[] = [];

  for (const rec of approvedRecords) {
    const qty = Math.max(1, Number(rec.quantity) || 1);
    const pts = getEffectiveApprovedPoints(rec);

    if (rec.eventType === 'excused_absence') {
      // BẤT BIẾN: Vắng có phép chỉ thống kê chuyên cần, tuyệt đối KHÔNG cộng vào vi phạm hay điểm trừ
      excusedAbsenceCount += qty;
      excusedAbsenceRecords.push(rec);
    } else if (rec.eventType === 'common_violation' || rec.eventType === 'special_violation') {
      if (rec.eventType === 'common_violation') {
        commonViolationCount += qty;
        if (isUnexcusedAbsenceRecord(rec)) {
          unexcusedAbsenceCount += qty;
          unexcusedAbsenceRecords.push(rec);
        }
      } else {
        specialViolationCount += qty;
      }
      totalDeductedPoints += pts;

      const catKey = `${rec.eventType}::${rec.categoryId || rec.categoryName}`;
      const existing = breakdownMap.get(catKey);
      if (existing) {
        existing.count += qty;
        existing.totalDeductedPoints += pts;
        if ((rec.eventDate || '') > existing.latestEventDate) {
          existing.latestEventDate = rec.eventDate || '';
        }
        existing.records.push(rec);
      } else {
        breakdownMap.set(catKey, {
          categoryId: rec.categoryId || catKey,
          categoryName: rec.categoryName || rec.originalContent,
          severity: rec.eventType === 'special_violation' ? 'special' : 'normal',
          count: qty,
          totalDeductedPoints: pts,
          latestEventDate: rec.eventDate || '',
          records: [rec],
        });
      }
    } else if (rec.eventType === 'speaking') {
      totalSpeakingCount += qty;
      totalSpeakingPoints += pts;
      positiveContributions.push(rec);
    } else if (rec.eventType === 'other_bonus') {
      totalOtherBonusCount += qty;
      totalOtherBonusPoints += pts;
      positiveContributions.push(rec);
    }
  }

  const violationBreakdown = Array.from(breakdownMap.values()).sort(
    (a, b) =>
      (b.severity === 'special' ? 1 : 0) - (a.severity === 'special' ? 1 : 0) ||
      b.count - a.count ||
      b.totalDeductedPoints - a.totalDeductedPoints
  );

  // Score is a full-week value. Only immutable locked snapshots establish one.
  // Day/month/custom filters select dated events, not full weeks; without a shared
  // academic calendar we must not assign a whole week's base score to those periods.
  const fullWeekMode = filter.mode === 'week' || filter.mode === 'semester_1' ||
    filter.mode === 'semester_2' || filter.mode === 'academic_year';
  const inWeekScope = (wk: number) => {
    switch (filter.mode) {
      case 'week': return wk === reportWeek(filter.weekNumber);
      case 'semester_1': return wk <= semester1EndWeek;
      case 'semester_2': return wk > semester1EndWeek;
      case 'academic_year': return true;
      default: return false;
    }
  };
  const lockedByWeek = new Map<number, FlexibleWeekSnapshot[]>();
  if (fullWeekMode) for (const snap of lockedSnapshots) {
    const wk = reportWeek(snap.weekNumber);
    if (wk === null || !inWeekScope(wk) || snap.status !== 'locked') continue;
    const list = lockedByWeek.get(wk) || [];
    list.push(snap);
    lockedByWeek.set(wk, list);
  }
  const weeklySeries: StudentWeeklyTrendPoint[] = [];
  for (const [wk, snaps] of Array.from(lockedByWeek.entries()).sort((a, b) => a[0] - b[0])) {
    // A conflicting duplicate snapshot is not a verified weekly score.
    if (snaps.length !== 1) continue;
    const snap = snaps[0];
    const summary = snap.studentSummaries?.[student.id] || snap.studentSummaries?.[student.code];
    if (!summary || (summary.studentId ? summary.studentId !== student.id : !student.code || summary.studentCode !== student.code) ||
        !Number.isFinite(summary.officialScore)) continue;
    weeklySeries.push({
      weekNumber: wk,
      weekLabel: buildWeekLabel(wk),
      officialScore: summary.officialScore,
      violationCount: summary.totalViolationCount,
      commonViolationCount: summary.commonViolationCount,
      specialViolationCount: summary.specialViolationCount,
      excusedAbsenceCount: summary.excusedAbsenceCount || 0,
      unexcusedAbsenceCount: summary.unexcusedAbsenceCount || 0,
      speakingCount: summary.speakingCount,
      otherBonusCount: summary.otherBonusCount,
      deductionPoints: summary.approvedDeductionPoints,
      bonusPoints: summary.totalApprovedBonusPoints,
      isLocked: true,
    });
  }
  const includedWeeks = new Set(weeklySeries.map(w => w.weekNumber));
  const unclosedWeeksWithRecords = fullWeekMode ? new Set(filteredRecords
    .filter(r => r.status === 'approved' || r.status === 'pending' || r.status === 'needs_confirmation' || r.status === 'needs_revision')
    .map(r => reportWeek(r.weekNumber))
    .filter((wk): wk is number => wk !== null && !includedWeeks.has(wk))).size : 0;
  const weeksCovered = weeklySeries.length;
  const totalAccumulatedScore = weeklySeries.reduce((sum, w) => sum + w.officialScore, 0);
  const averageWeeklyScore = weeksCovered > 0 ? totalAccumulatedScore / weeksCovered : null;

  let trendSummary: StudentFlexibleProfileAggregation['trendSummary'];
  if (weeklySeries.length < 2) {
    trendSummary = {
      direction: 'insufficient_data',
      label: fullWeekMode ? 'Chưa đủ dữ liệu tuần đã chốt' : 'Thống kê theo ngày sự việc',
      detail: fullWeekMode ? 'Cần ít nhất 2 tuần đã chốt có điểm hợp lệ để so sánh. Tuần chưa chốt không được tính điểm nền.' : 'Bộ lọc ngày/tháng/tùy chọn chỉ thống kê phiếu đã duyệt theo ngày; chưa có lịch năm học để quy đổi điểm nguyên tuần.',
    };
  } else {
    const mid = Math.floor(weeklySeries.length / 2);
    const firstHalf = weeklySeries.slice(0, mid);
    const secondHalf = weeklySeries.slice(mid);
    const avgFirstScore = firstHalf.reduce((s, w) => s + w.officialScore, 0) / firstHalf.length;
    const avgSecondScore = secondHalf.reduce((s, w) => s + w.officialScore, 0) / secondHalf.length;
    const avgFirstViol = firstHalf.reduce((s, w) => s + w.violationCount, 0) / firstHalf.length;
    const avgSecondViol = secondHalf.reduce((s, w) => s + w.violationCount, 0) / secondHalf.length;

    const scoreDelta = avgSecondScore - avgFirstScore;
    if (scoreDelta >= 5 || (avgSecondViol < avgFirstViol - 0.5 && scoreDelta >= 0)) {
      trendSummary = {
        direction: 'improving',
        label: 'Xu hướng tiến bộ',
        detail: `Điểm thi đua bình quân tăng từ ${formatFlexiblePoint(avgFirstScore)} lên ${formatFlexiblePoint(avgSecondScore)} điểm trong giai đoạn gần đây.`,
      };
    } else if (scoreDelta <= -5 || avgSecondViol > avgFirstViol + 0.5) {
      trendSummary = {
        direction: 'needs_attention',
        label: 'Cần quan tâm, nhắc nhở thêm',
        detail: `Điểm bình quân giảm từ ${formatFlexiblePoint(avgFirstScore)} xuống ${formatFlexiblePoint(avgSecondScore)} điểm; cần trao đổi thêm để hỗ trợ rèn luyện nề nếp.`,
      };
    } else {
      trendSummary = {
        direction: 'stable',
        label: 'Duy trì ổn định',
        detail: `Điểm bình quân duy trì ổn định quanh mức ${formatFlexiblePoint(avgSecondScore)} điểm qua ${weeklySeries.length} tuần theo dõi.`,
      };
    }
  }

  return {
    studentId: student.id,
    studentCode: student.code,
    studentName: student.fullName,
    filteredRecords,
    approvedRecords,
    pendingRecords,
    rejectedOrCancelledRecords,
    overview: {
      weeksCovered,
      totalAccumulatedScore,
      averageWeeklyScore,
      scoreBasis: fullWeekMode ? 'locked_weeks' : 'date_range_not_week_score',
      unclosedWeeksWithRecords,
      totalViolationCount: commonViolationCount + specialViolationCount,
      commonViolationCount,
      specialViolationCount,
      excusedAbsenceCount,
      unexcusedAbsenceCount,
      totalDeductedPoints,
      totalSpeakingCount,
      totalSpeakingPoints,
      totalOtherBonusCount,
      totalOtherBonusPoints,
      pendingCount: pendingRecords.length,
    },
    violationBreakdown,
    excusedAbsenceRecords,
    unexcusedAbsenceRecords,
    positiveContributions,
    weeklySeries,
    trendSummary,
  };
}

export interface StudentAttendanceCheckItem {
  id: string;
  studentId: string;
  studentCode?: string;
  date: string;
  status: 'present' | 'excused' | 'unexcused' | 'late';
  session?: string;
  note?: string;
}

/**
 * Đối chiếu chống ghi trùng Vắng có phép giữa Phân hệ Điểm danh hằng ngày và Phân hệ Thi đua linh hoạt.
 * - Khớp cùng học sinh + cùng ngày + (cùng tiết/buổi hoặc sổ điểm danh cả ngày) -> `exact_duplicate` (không đếm gấp đôi).
 * - Khớp cùng học sinh + cùng ngày nhưng thiếu/lệch thông tin buổi/tiết -> `needs_reconciliation` (gắn cờ cần đối chiếu).
 */
export function checkAttendanceExcusedDuplication(params: {
  studentId: string;
  studentCode?: string;
  studentName?: string;
  eventDate: string;
  subjectOrPeriod?: string;
  attendanceRecords?: AttendanceRecord[];
  studentAttendanceEntries?: StudentAttendanceCheckItem[];
  existingFlexibleRecords: FlexibleEmulationRecord[];
}): {
  status: 'unique' | 'exact_duplicate' | 'needs_reconciliation';
  note: string;
  attendanceRefId?: string;
} {
  const targetDate = String(params.eventDate || '').slice(0, 10);
  const normPeriod = stripVietnameseDiacritics(params.subjectOrPeriod || '');

  // 1. Check existing FlexibleEmulationRecord excused absences for same student & date (ignore rejected/cancelled)
  const sameDayFlex = params.existingFlexibleRecords.filter((r) => {
    if (r.eventType !== 'excused_absence') return false;
    if (r.status === 'rejected' || r.status === 'cancelled') return false;
    const sameStudent =
      r.studentId === params.studentId ||
      Boolean(params.studentCode && r.studentCode === params.studentCode);
    return sameStudent && String(r.eventDate || '').slice(0, 10) === targetDate;
  });

  if (sameDayFlex.length > 0) {
    const exactFlex = sameDayFlex.find((r) => {
      const existingPeriod = stripVietnameseDiacritics(r.subjectOrPeriod || '');
      return existingPeriod === normPeriod;
    });
    if (exactFlex) {
      return {
        status: 'exact_duplicate',
        note: `Đã có bản ghi Vắng có phép trùng ngày ${targetDate}${exactFlex.subjectOrPeriod ? ` (${exactFlex.subjectOrPeriod})` : ''} trong phân hệ thi đua — không nên ghi trùng lặp.`,
        attendanceRefId: exactFlex.attendanceRefId || exactFlex.id,
      };
    }
    return {
      status: 'needs_reconciliation',
      note: `Học sinh đã có bản ghi Vắng có phép ngày ${targetDate} ở buổi/tiết khác (${sameDayFlex[0].subjectOrPeriod || 'Chưa rõ tiết'}) — cần đối chiếu để tránh đếm trùng.`,
      attendanceRefId: sameDayFlex[0].attendanceRefId || sameDayFlex[0].id,
    };
  }

  // 2. Check structured per-student attendance entries (status === 'excused')
  const structuredMatches = (params.studentAttendanceEntries || []).filter((a) => {
    if (a.status !== 'excused') return false;
    const sameStudent =
      a.studentId === params.studentId ||
      Boolean(params.studentCode && a.studentCode === params.studentCode);
    return sameStudent && String(a.date || '').slice(0, 10) === targetDate;
  });

  if (structuredMatches.length > 0) {
    const matched = structuredMatches[0];
    const attSession = stripVietnameseDiacritics(matched.session || matched.note || '');
    if (!normPeriod || !attSession || attSession.includes(normPeriod) || normPeriod.includes(attSession)) {
      return {
        status: 'exact_duplicate',
        note: `Sổ điểm danh đã ghi nhận học sinh Vắng có phép ngày ${targetDate} (ID: ${matched.id}). Hệ thống liên kết cùng bản ghi, không tính trùng 2 lượt.`,
        attendanceRefId: matched.id,
      };
    }
    return {
      status: 'needs_reconciliation',
      note: `Sổ điểm danh đã có Vắng có phép ngày ${targetDate} (${matched.session || 'cả ngày'}) nhưng khác chi tiết tiết/buổi "${params.subjectOrPeriod}" — gắn cờ cần đối chiếu.`,
      attendanceRefId: matched.id,
    };
  }

  // 3. Check GVCN 360 daily AttendanceRecord summaries (`excusedCount > 0` and `absentSummary` mentions student)
  const normName = stripVietnameseDiacritics(params.studentName || '');
  const normCode = stripVietnameseDiacritics(params.studentCode || '');
  if (normName || normCode) {
    const summaryMatches = (params.attendanceRecords || []).filter((a) => {
      if (a.excusedCount <= 0) return false;
      if (String(a.date || '').slice(0, 10) !== targetDate) return false;
      const summaryNorm = stripVietnameseDiacritics(a.absentSummary || '');
      const mentionsStudent =
        (normName && summaryNorm.includes(normName)) ||
        (normCode && summaryNorm.includes(normCode));
      if (!mentionsStudent) return false;
      // Verify it's marked excused rather than unexcused in summary text
      const mentionsExcused =
        summaryNorm.includes('co phep') ||
        /\bcp\b/.test(summaryNorm) ||
        /\bp\b/.test(summaryNorm) ||
        a.unexcusedCount === 0;
      return mentionsExcused;
    });

    if (summaryMatches.length > 0) {
      const matched = summaryMatches[0];
      const attSession = stripVietnameseDiacritics(matched.session || '');
      if (!normPeriod || !attSession || attSession.includes(normPeriod) || normPeriod.includes(attSession)) {
        return {
          status: 'exact_duplicate',
          note: `Sổ điểm danh hằng ngày (${matched.session}, ${targetDate}) đã ghi nhận học sinh Vắng có phép — hệ thống liên kết cùng bản ghi, không tính trùng 2 lượt.`,
          attendanceRefId: matched.id,
        };
      }
      return {
        status: 'needs_reconciliation',
        note: `Sổ điểm danh ngày ${targetDate} (buổi ${matched.session}) đã có ghi nhận vắng có phép, khác chi tiết "${params.subjectOrPeriod}" — gắn cờ cần đối chiếu.`,
        attendanceRefId: matched.id,
      };
    }
  }

  return {
    status: 'unique',
    note: '',
  };
}

/**
 * Tạo bản vá chuyển đổi giữa Vắng không phép <-> Vắng có phép khi học sinh bổ sung/đính chính đơn xin phép.
 * Luôn giữ nguyên `originalContent` gốc và ghi rõ `adjustmentReason` để phục vụ audit log.
 */
export function buildAbsenceConversionPatch(params: {
  record: FlexibleEmulationRecord;
  targetType: 'excused_absence' | 'unexcused_absence';
  reason: string;
  config: FlexibleEmulationConfig;
  actorEmail: string;
  actorUid: string;
  nowMs?: number;
}): Partial<FlexibleEmulationRecord> {
  const now = params.nowMs ?? Date.now();
  const qty = Math.max(1, Number(params.record.quantity) || 1);
  if (params.targetType === 'excused_absence') {
    return {
      eventType: 'excused_absence',
      severity: 'neutral',
      categoryId: 'EXCUSED_ABSENCE',
      categoryName: 'Vắng có phép',
      configuredPoint: 0,
      approvedPoint: 0,
      status: 'approved',
      classificationNote: 'GVCN chuyển từ Vắng không phép sang Vắng có phép (hoàn lại điểm trừ, không tính là vi phạm).',
      adjustmentReason: params.reason.trim() || 'Chuyển sang Vắng có phép sau khi xác minh đơn xin phép.',
      approvedBy: params.actorEmail,
      approvedByUid: params.actorUid,
      approvedAtMs: now,
      updatedAtMs: now,
    };
  }

  const unexcusedCriterion =
    (params.config.commonViolations || []).find((c) => c.id === 'cv_unexcused_absence') ||
    DEFAULT_COMMON_VIOLATIONS.find((c) => c.id === 'cv_unexcused_absence')!;
  const unitPts =
    Number.isFinite(unexcusedCriterion.points) && unexcusedCriterion.points >= 0
      ? unexcusedCriterion.points
      : params.config.commonViolationPoints;

  return {
    eventType: 'common_violation',
    severity: 'normal',
    categoryId: 'cv_unexcused_absence',
    categoryName: unexcusedCriterion.name || 'Vắng không phép',
    configuredPoint: unitPts,
    approvedPoint: unitPts * qty,
    status: 'approved',
    classificationNote: 'GVCN chuyển từ Vắng có phép sang Vắng không phép sau khi kiểm tra lại chuyên cần.',
    adjustmentReason: params.reason.trim() || 'Chuyển sang Vắng không phép sau khi rà soát chuyên cần.',
    approvedBy: params.actorEmail,
    approvedByUid: params.actorUid,
    approvedAtMs: now,
    updatedAtMs: now,
  };
}

/**
 * Rà soát các bản ghi lịch sử bị lưu nhầm "Vắng có phép" thành vi phạm bị trừ điểm.
 * Chỉ đề xuất danh sách để GVCN xác nhận — TUYỆT ĐỐI KHÔNG tự động sửa dữ liệu hoặc phá tuần đã chốt.
 */
export function scanLegacyExcusedAbsenceViolations(
  records: FlexibleEmulationRecord[],
  config: FlexibleEmulationConfig,
  lockedWeekNumbers: Set<number> = new Set()
): {
  record: FlexibleEmulationRecord;
  isLockedWeek: boolean;
  suggestedAction: string;
}[] {
  const results: {
    record: FlexibleEmulationRecord;
    isLockedWeek: boolean;
    suggestedAction: string;
  }[] = [];

  for (const rec of records) {
    if (rec.eventType !== 'common_violation' && rec.eventType !== 'special_violation') continue;
    if (rec.status === 'rejected' || rec.status === 'cancelled') continue;
    const classified = classifySingleViolationText(
      rec.originalContent || rec.categoryName || '',
      config
    );
    if (classified.eventType === 'excused_absence') {
      const wk = parseWeekNumber(rec.weekNumber || rec.weekId);
      const isLockedWeek = lockedWeekNumbers.has(wk);
      results.push({
        record: rec,
        isLockedWeek,
        suggestedAction: isLockedWeek
          ? 'Tuần đã chốt — cần GVCN mở khóa tuần (ghi rõ lý do) trước khi chuyển sang Vắng có phép (0 điểm).'
          : 'Đề xuất chuyển sang Vắng có phép (0 điểm) để hoàn điểm và loại khỏi thống kê vi phạm.',
      });
    }
  }

  return results;
}

/** YEAR-03A: fail closed before the ordinary single/bulk approval transaction writes.
 * The caller must obtain the record and week document in the SAME transaction.
 * null means the transaction verified that the week document does not exist.
 */
export function validateFlexibleApprovalTransaction(
  expected: FlexibleEmulationRecord,
  actual: FlexibleEmulationRecord,
  serverWeek: Pick<FlexibleWeekSnapshot, 'ownerUid' | 'workspaceId' | 'weekNumber' | 'status'> | null,
  scope: { ownerUid: string; workspaceId: string; academicYearId: string },
  approvedPoint: number,
): number {
  const validText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  if (![scope.ownerUid, scope.workspaceId, scope.academicYearId].every(validText)) throw new Error('Thiếu phạm vi lớp hoặc năm học.');
  if (!expected || !actual || !validText(expected.id) || expected.id !== actual.id) throw new Error('Không khớp định danh phiếu.');
  if (actual.ownerUid !== scope.ownerUid || actual.workspaceId !== scope.workspaceId || actual.academicYearId !== scope.academicYearId) throw new Error('Phiếu không thuộc lớp hoặc năm học hiện tại.');
  if (!validText(actual.studentId) || !validText(actual.studentCode) || !validText(actual.classId)) throw new Error('Thiếu định danh phiếu hoặc học sinh.');
  if (!Number.isSafeInteger(actual.weekNumber) || actual.weekNumber < 1 || actual.weekNumber > 35 || actual.weekId !== buildWeekId(actual.weekNumber)) throw new Error('Tuần của phiếu không hợp lệ.');
  if (actual.status !== 'pending' || expected.status !== 'pending') throw new Error('Chỉ duyệt trực tiếp phiếu đang chờ duyệt; các trạng thái khác cần xử lý riêng.');
  // Firestore server timestamps are objects; updatedAtMs and all other record fields
  // are compared exactly, without coercing numbers or filling missing values.
  const ignored = new Set(['createdAt', 'updatedAt']);
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const key of keys) {
    if (!ignored.has(key) && !Object.is(expected[key as keyof FlexibleEmulationRecord], actual[key as keyof FlexibleEmulationRecord])) throw new Error('Phiếu đã thay đổi. Hãy tải lại và kiểm tra trước khi duyệt.');
  }
  if (!Number.isFinite(actual.updatedAtMs) || actual.updatedAtMs < 0) throw new Error('Thiếu thời điểm cập nhật phiếu.');
  if (serverWeek !== null) {
    if (!serverWeek || serverWeek.ownerUid !== scope.ownerUid || serverWeek.workspaceId !== scope.workspaceId || serverWeek.weekNumber !== actual.weekNumber) throw new Error('Không khớp phạm vi bản chốt tuần.');
    if (serverWeek.status !== 'reopened') throw new Error('Tuần đã chốt hoặc trạng thái tuần không hợp lệ.');
  }
  if (!['common_violation', 'special_violation', 'excused_absence', 'speaking', 'other_bonus'].includes(actual.eventType)) throw new Error('Loại phiếu không hợp lệ.');
  if (!Number.isSafeInteger(actual.quantity) || actual.quantity < 1 || actual.quantity > 100) throw new Error('Số lượt không hợp lệ.');
  if (!Number.isSafeInteger(actual.configVersion) || actual.configVersion < 1) throw new Error('Thiếu phiên bản quy chế của phiếu.');
  if (actual.eventType === 'excused_absence') return 0;
  if (typeof actual.configuredPoint !== 'number' || !Number.isFinite(actual.configuredPoint) || actual.configuredPoint < 0 || actual.configuredPoint > 10000) throw new Error('Mức điểm cấu hình của phiếu không hợp lệ.');
  if (typeof approvedPoint !== 'number' || !Number.isFinite(approvedPoint) || approvedPoint < 0 || approvedPoint > 10000 || (actual.eventType === 'other_bonus' && approvedPoint === 0)) throw new Error('Mức điểm duyệt không hợp lệ.');
  return approvedPoint;
}

/** YEAR-03B.1: validate a CP/KP correction against the server record and week lock. */
export function validateFlexibleAbsenceCorrection(
  expected: FlexibleEmulationRecord, actual: FlexibleEmulationRecord,
  serverWeek: Pick<FlexibleWeekSnapshot, 'ownerUid' | 'workspaceId' | 'weekNumber' | 'status'> | null,
  scope: { ownerUid: string; workspaceId: string; academicYearId: string },
  targetType: 'excused_absence' | 'unexcused_absence', reason: string,
  historicalConfig: FlexibleEmulationConfig | null,
): void {
  if (![scope.ownerUid, scope.workspaceId, scope.academicYearId, actual.id, actual.studentId, actual.studentCode, actual.classId].every(v => typeof v === 'string' && v.trim())) throw new Error('Thiếu định danh phiếu hoặc phạm vi.');
  if (actual.ownerUid !== scope.ownerUid || actual.workspaceId !== scope.workspaceId || actual.academicYearId !== scope.academicYearId || actual.id !== expected.id) throw new Error('Sai phạm vi phiếu.');
  if (!Number.isSafeInteger(actual.weekNumber) || actual.weekNumber < 1 || actual.weekNumber > 35 || actual.weekId !== buildWeekId(actual.weekNumber)) throw new Error('Tuần không hợp lệ.');
  if (!['pending', 'needs_confirmation', 'approved'].includes(actual.status)) throw new Error('Trạng thái phiếu không cho phép chuyển CP/KP.');
  for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    if (!['createdAt', 'updatedAt'].includes(key) && !Object.is(expected[key as keyof FlexibleEmulationRecord], actual[key as keyof FlexibleEmulationRecord])) throw new Error('Phiếu đã thay đổi. Hãy tải lại.');
  }
  if (!Number.isFinite(actual.updatedAtMs) || actual.updatedAtMs < 0 || !Number.isSafeInteger(actual.quantity) || actual.quantity < 1 || actual.quantity > 100 || !Number.isSafeInteger(actual.configVersion) || actual.configVersion < 1) throw new Error('Dữ liệu gốc thiếu hoặc sai định dạng.');
  if (serverWeek !== null && (serverWeek.ownerUid !== scope.ownerUid || serverWeek.workspaceId !== scope.workspaceId || serverWeek.weekNumber !== actual.weekNumber || serverWeek.status !== 'reopened')) throw new Error('Tuần đã chốt hoặc sai phạm vi bản chốt.');
  if (!['excused_absence', 'unexcused_absence'].includes(targetType) || typeof reason !== 'string' || !reason.trim()) throw new Error('Cần lý do xác minh CP/KP.');
  const text = stripVietnameseDiacritics(`${actual.categoryName || ''} ${actual.originalContent || ''}`);
  const absence = actual.eventType === 'excused_absence' || (['common_violation', 'special_violation'].includes(actual.eventType) && (['absence_needs_confirmation','cv_unexcused_absence','EXCUSED_ABSENCE'].includes(actual.categoryId) || /\b(vang|nghi hoc)\b/.test(text)));
  if (!absence) throw new Error('Phiếu không thuộc nghiệp vụ vắng học.');
  if (targetType === 'unexcused_absence') {
    const criteria = historicalConfig?.commonViolations?.filter(c => c.id === 'cv_unexcused_absence' && c.active) || [];
    if (!historicalConfig || historicalConfig.ownerUid !== scope.ownerUid || historicalConfig.workspaceId !== scope.workspaceId || !Number.isSafeInteger(historicalConfig.effectiveFromWeek) || historicalConfig.effectiveFromWeek < 1 || historicalConfig.effectiveFromWeek > actual.weekNumber || !Number.isSafeInteger(historicalConfig.version) || historicalConfig.version < 1 || criteria.length !== 1 || !Number.isFinite(criteria[0].points) || criteria[0].points < 0 || criteria[0].points * actual.quantity > 10000) throw new Error('Thiếu tiêu chí Vắng KP hợp lệ trong quy chế của tuần.');
  }
}

/** YEAR-03B.1: never finalize while a source in this week still needs a decision. */
export function validateFlexibleWeekCloseRecords(records: FlexibleEmulationRecord[], week: number, scope: {ownerUid: string; workspaceId: string; academicYearId: string}): void {
  if (!Number.isSafeInteger(week) || week < 1 || week > 35 || ![scope.ownerUid, scope.workspaceId, scope.academicYearId].every(v => typeof v === 'string' && v.trim())) throw new Error('Thiếu phạm vi hoặc tuần không hợp lệ.');
  const seen = new Set<string>();
  for (const rec of records) {
    if (rec.weekNumber !== week && rec.weekId !== buildWeekId(week)) continue;
    if (rec.weekNumber !== week || rec.weekId !== buildWeekId(week) || rec.ownerUid !== scope.ownerUid || rec.workspaceId !== scope.workspaceId || rec.academicYearId !== scope.academicYearId || !rec.id || seen.has(rec.id)) throw new Error('Có phiếu sai phạm vi, sai tuần hoặc trùng ID.');
    seen.add(rec.id);
    if (!['approved','rejected','cancelled'].includes(rec.status)) throw new Error('Còn phiếu chờ duyệt, cần xác minh hoặc cần chỉnh sửa. Chưa thể chốt tuần.');
    if (rec.status !== 'approved') continue;
    if (!Number.isSafeInteger(rec.quantity) || rec.quantity < 1 || rec.quantity > 100 || !Number.isFinite(rec.approvedPoint) || rec.approvedPoint < 0 || (rec.eventType === 'excused_absence' && rec.approvedPoint !== 0)) throw new Error('Có phiếu đã duyệt với điểm hoặc số lượt không hợp lệ; cần đối chiếu.');
  }
}

/** YEAR-04A.2: GVCN's in-session acknowledgement, not a team-leader submission.
 * Bind the four checkboxes to the exact scope, week, rule, roster and processed records.
 * No default completion for a team with zero records. No database write here.
 */
export interface FlexibleWeekCompletion {
  key: string;
  teams: number[];
}
export function buildFlexibleWeekCompletionKey(params: {
  scope: {ownerUid: string; workspaceId: string; academicYearId: string};
  week: number;
  config: FlexibleEmulationConfig | null | undefined;
  students: StudentRecord[];
  records: FlexibleEmulationRecord[];
  teamHistory: FlexibleTeamHistoryRecord[];
}): string {
  const {scope, week, config, students, records, teamHistory} = params;
  validateFlexibleWeekCloseRecords(records, week, scope);
  if (!config || config.ownerUid !== scope.ownerUid || config.workspaceId !== scope.workspaceId ||
      !Number.isSafeInteger(config.version) || config.version < 1 ||
      !Number.isSafeInteger(config.effectiveFromWeek) || config.effectiveFromWeek < 1 || config.effectiveFromWeek > week) {
    throw new Error('Chưa có quy chế lịch sử hợp lệ.');
  }
  const roster = students.map(st => ({id: st.id, code: st.code, fullName: st.fullName, rosterOrder: st.rosterOrder,
    team: resolveStudentTeamForWeek(st, week, teamHistory)})).sort((a,b) => a.id.localeCompare(b.id));
  if (!roster.length || roster.some(st => !st.id || ![1,2,3,4].includes(st.team)) || new Set(roster.map(st=>st.id)).size !== roster.length)
    throw new Error('Danh sách thành viên chưa hợp lệ; cần đối chiếu tổ.');
  const relevant = records.filter(r => r.weekNumber === week || r.weekId === buildWeekId(week)).slice().sort((a,b)=>a.id.localeCompare(b.id));
  // YEAR-04A.3: prevent an approved source from being silently dropped or assigned
  // via a conflicting code when the locked member table is produced. Rejected and
  // cancelled records are not scored. A legacy source with only a valid ID is
  // still attributable; never guess a student using name or a mismatching code.
  const approvedTypes = new Set(['common_violation', 'special_violation', 'excused_absence', 'speaking', 'other_bonus']);
  const rosterById = new Map(roster.map(st => [st.id, st]));
  const codes = new Map<string, number>();
  for (const st of roster) if (typeof st.code === 'string' && st.code.trim()) codes.set(st.code, (codes.get(st.code) || 0) + 1);
  for (const rec of relevant) {
    if (rec.status !== 'approved') continue;
    if (!approvedTypes.has(rec.eventType)) throw new Error('Có phiếu đã duyệt thuộc loại ghi nhận không hợp lệ; cần đối chiếu trước khi chốt.');
    const member = rosterById.get(rec.studentId);
    if (!member) throw new Error('Có phiếu đã duyệt không khớp thành viên trong danh sách tuần; cần đối chiếu hồ sơ trước khi chốt.');
    if (rec.studentCode !== undefined && rec.studentCode !== '') {
      if (typeof rec.studentCode !== 'string' || member.code !== rec.studentCode || codes.get(rec.studentCode) !== 1) {
        throw new Error('Có phiếu đã duyệt có mã học sinh mâu thuẫn hoặc trùng mã; cần đối chiếu trước khi chốt.');
      }
    }
  }
  return stableSnapshot({scope, week, config, roster, records: relevant});
}
export function hasFlexibleWeekCompletion(completion: FlexibleWeekCompletion | null | undefined, key: string): boolean {
  return !!key && !!completion && completion.key === key && Array.isArray(completion.teams) &&
    completion.teams.length === 4 && [1,2,3,4].every(team => completion.teams.includes(team));
}

export function evaluateFlexibleRecordEligibility(
  rec: FlexibleEmulationRecord,
  isWeekLockedFn: (weekNumber: number) => boolean,
  specialVerifiedMap: Record<string, boolean> = {},
  bonusPointInputs: Record<string, string> = {}
): { eligible: boolean; reason?: string } {
  if (!rec) return { eligible: false, reason: 'Bản ghi không tồn tại.' };
  if (rec.status === 'approved') return { eligible: false, reason: 'Bản ghi đã được phê duyệt trước đó.' };
  if (rec.status === 'rejected') return { eligible: false, reason: 'Bản ghi đã bị từ chối.' };
  if (rec.status === 'cancelled') return { eligible: false, reason: 'Bản ghi đã bị hủy.' };
  if (rec.status === 'needs_confirmation' || rec.status === 'needs_revision') {
    return { eligible: false, reason: 'Bản ghi thuộc diện cần xác minh hoặc cần chỉnh sửa, cần thao tác xử lý riêng.' };
  }
  if (isWeekLockedFn(rec.weekNumber)) {
    return { eligible: false, reason: `Tuần ${rec.weekNumber} đã chốt điểm (khóa tuần).` };
  }
  if (rec.eventType === 'special_violation' && !specialVerifiedMap[rec.id]) {
    return { eligible: false, reason: 'Vi phạm đặc biệt bắt buộc phải đánh dấu đã xác minh sự việc trước khi duyệt.' };
  }
  if (rec.eventType === 'other_bonus') {
    const pts = Number(bonusPointInputs[rec.id] || rec.approvedPoint || 0);
    if (!Number.isFinite(pts) || pts <= 0) {
      return { eligible: false, reason: 'Chưa nhập mức điểm cộng hợp lệ (> 0) cho đề xuất điểm cộng khác.' };
    }
  }
  return { eligible: true };
}

export function evaluateRoutineConfirmationEligibility(
  rec: FlexibleEmulationRecord,
  isWeekLockedFn: (weekNumber: number) => boolean
): { eligible: boolean; reason?: string } {
  if (!rec) return { eligible: false, reason: 'Bản ghi không tồn tại.' };
  // Chỉ chấp nhận needs_confirmation. Không chấp nhận needs_revision.
  if (rec.status !== 'needs_confirmation') {
    return { eligible: false, reason: 'Bản ghi không ở trạng thái cần xác nhận.' };
  }
  if (isWeekLockedFn(rec.weekNumber)) {
    return { eligible: false, reason: `Tuần ${rec.weekNumber} đã chốt điểm (khóa tuần).` };
  }
  const catId = String(rec.categoryId || '').toLowerCase();
  const textNoAccent = stripVietnameseDiacritics(`${rec.categoryName || ''} ${rec.originalContent || ''}`);

  if (
    catId.includes('absence') ||
    catId.includes('vang') ||
    catId.includes('nghi') ||
    catId.includes('absence_needs_confirmation') ||
    textNoAccent.includes('vang') ||
    textNoAccent.includes('nghi') ||
    textNoAccent.includes('cp') ||
    textNoAccent.includes('kp')
  ) {
    return { eligible: false, reason: 'Vắng học / chuyên cần chưa rõ CP/KP không được duyệt tự động là lỗi thường.' };
  }
  if (rec.eventType === 'special_violation' || catId.includes('special') || catId.includes('sp_')) {
    return { eligible: false, reason: 'Vi phạm đặc biệt cần xác minh riêng.' };
  }
  if (rec.eventType === 'other_bonus' || rec.eventType === 'speaking' || rec.eventType === 'excused_absence') {
    return { eligible: false, reason: 'Điểm cộng hoặc vắng có phép không thuộc nhóm vi phạm thường.' };
  }

  return { eligible: true };
}

export function formatFlexiblePoint(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(value.toFixed(maxDecimals));
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(maxDecimals).replace(/\.?0+$/, '');
}

export function generateBatchIdempotencyKey(prefix = 'flex'): string {
  const safePrefix = String(prefix || 'flex')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 24) || 'flex';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
      ? Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')
      : Math.random().toString(36).slice(2, 12);
  return `${safePrefix}_${Date.now().toString(36)}_${rand}`.slice(0, 80);
}

const SAFE_FLEX_DOC_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_FLEX_IDEMPOTENCY_REGEX = /^[a-zA-Z0-9_-]{4,80}$/;
const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const ALLOWED_FLEX_EVENT_TYPES = new Set<FlexibleEmulationRecord['eventType']>([
  'common_violation',
  'special_violation',
  'excused_absence',
  'speaking',
  'other_bonus',
]);

export interface FlexibleSubmissionItemInput {
  eventType: FlexibleEmulationRecord['eventType'];
  originalContent: string;
  normalizedContent: string;
  categoryId: string;
  categoryName: string;
  severity: 'normal' | 'special' | 'positive' | 'neutral';
  quantity: number;
  configuredPoint: number;
  needsConfirmation: boolean;
  classificationNote: string;
  note: string;
  source: 'team_leader_entry' | 'teacher_entry' | 'attendance_sync' | 'legacy_migration';
  attendanceRefId: string;
  needsReconciliation: boolean;
}

export interface FlexibleSubmissionPayload {
  ownerUid: string;
  workspaceId: string;
  classId: string;
  academicYearId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  teamId: number;
  weekId: string;
  weekNumber: number;
  weekLabel: string;
  eventDate: string;
  subjectOrPeriod: string;
  configVersion: number;
  idempotencyKey: string;
  items: FlexibleSubmissionItemInput[];
}

export interface FlexibleSubmissionValidationResult {
  valid: boolean;
  missingFields: string[];
  errorMessage: string;
}

export function buildFlexibleSubmissionFingerprint(
  draft: Omit<FlexibleSubmissionPayload, 'idempotencyKey'>
): string {
  const canonical = {
    ownerUid: String(draft.ownerUid || '').trim(),
    workspaceId: String(draft.workspaceId || '').trim(),
    classId: String(draft.classId || '').trim(),
    studentId: String(draft.studentId || '').trim(),
    studentCode: String(draft.studentCode || '').trim(),
    teamId: Number(draft.teamId) || 0,
    weekNumber: Number(draft.weekNumber) || 0,
    eventDate: String(draft.eventDate || '').trim(),
    subjectOrPeriod: String(draft.subjectOrPeriod || '').trim(),
    items: (draft.items || []).map((item) => ({
      eventType: item.eventType,
      originalContent: String(item.originalContent || '').trim(),
      categoryId: String(item.categoryId || '').trim(),
      severity: item.severity,
      quantity: Number(item.quantity) || 1,
      configuredPoint: item.eventType === 'excused_absence' ? 0 : Number(item.configuredPoint) || 0,
      needsConfirmation: item.needsConfirmation === true,
      note: String(item.note || '').trim(),
      attendanceRefId: String(item.attendanceRefId || '').trim(),
      needsReconciliation: item.needsReconciliation === true,
    })),
  };
  return JSON.stringify(canonical);
}

export function resolveBatchIdempotencyKey(
  pending: { fingerprint: string; key: string } | null,
  fingerprint: string,
  prefix = 'flex'
): { fingerprint: string; key: string; reused: boolean } {
  if (
    pending &&
    pending.fingerprint === fingerprint &&
    SAFE_FLEX_IDEMPOTENCY_REGEX.test(pending.key)
  ) {
    return { fingerprint, key: pending.key, reused: true };
  }
  return {
    fingerprint,
    key: generateBatchIdempotencyKey(prefix),
    reused: false,
  };
}

export function validateFlexibleSubmissionPayload(
  payload: Partial<FlexibleSubmissionPayload> | null | undefined
): FlexibleSubmissionValidationResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      valid: false,
      missingFields: ['payload'],
      errorMessage: 'Dữ liệu phiếu ghi nhận không hợp lệ.',
    };
  }

  const missingFields: string[] = [];
  const errors: string[] = [];

  const ownerUid = String(payload.ownerUid || '').trim();
  if (!ownerUid || !SAFE_FLEX_DOC_ID_REGEX.test(ownerUid)) {
    missingFields.push('ownerUid');
    errors.push('Thiếu mã định danh Giáo viên chủ nhiệm (ownerUid).');
  }

  const workspaceId = String(payload.workspaceId || '').trim();
  const classId = String(payload.classId || workspaceId).trim();
  if (!workspaceId || !SAFE_FLEX_DOC_ID_REGEX.test(workspaceId) || !classId) {
    missingFields.push('workspaceId');
    errors.push('Thiếu hoặc sai mã không gian lớp học (workspaceId/classId).');
  }

  const studentCode = String(payload.studentCode || payload.studentId || '').trim();
  const studentId = String(payload.studentId || studentCode).trim();
  if (
    !studentCode ||
    !SAFE_FLEX_DOC_ID_REGEX.test(studentCode) ||
    studentCode.length > 40 ||
    !studentId ||
    !SAFE_FLEX_DOC_ID_REGEX.test(studentId) ||
    studentId.length > 60
  ) {
    missingFields.push('studentCode');
    errors.push('Thiếu hoặc sai định dạng mã học sinh (studentCode/studentId).');
  }

  const studentName = String(payload.studentName || '').trim();
  if (!studentName) {
    missingFields.push('studentName');
    errors.push('Thiếu họ và tên học sinh (studentName).');
  }

  const teamId = Number(payload.teamId);
  if (!Number.isInteger(teamId) || teamId < 1 || teamId > 20) {
    missingFields.push('teamId');
    errors.push('Thiếu hoặc sai thông tin tổ thi đua (teamId phải là số nguyên từ 1 đến 20).');
  }

  const weekNumber = Number(payload.weekNumber);
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 35) {
    missingFields.push('weekNumber');
    errors.push('Thiếu hoặc sai tuần thi đua (weekNumber phải từ 1 đến 35).');
  }

  const weekId = String(payload.weekId || '').trim();
  if (!weekId) {
    missingFields.push('weekId');
    errors.push('Thiếu mã tuần thi đua (weekId).');
  }

  const eventDate = String(payload.eventDate || '').trim();
  if (!ISO_DATE_ONLY_REGEX.test(eventDate)) {
    missingFields.push('eventDate');
    errors.push('Thiếu hoặc sai định dạng ngày ghi nhận (eventDate phải theo dạng YYYY-MM-DD).');
  }

  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) {
    missingFields.push('items');
    errors.push('Chưa có mục ghi nhận thi đua nào trong danh sách (items).');
  } else {
    const validItemsCount = items.filter(
      (it) =>
        it &&
        typeof it === 'object' &&
        ALLOWED_FLEX_EVENT_TYPES.has(it.eventType) &&
        String(it.originalContent || '').trim().length > 0
    ).length;
    if (validItemsCount === 0) {
      missingFields.push('items.originalContent');
      errors.push('Danh sách ghi nhận không có mục nào chứa nội dung gốc hợp lệ (originalContent).');
    }
  }

  const idempotencyKey = String(payload.idempotencyKey || '').trim();
  if (!SAFE_FLEX_IDEMPOTENCY_REGEX.test(idempotencyKey)) {
    missingFields.push('idempotencyKey');
    errors.push('Thiếu hoặc sai định dạng mã chống gửi trùng lặp (idempotencyKey).');
  }

  return {
    valid: errors.length === 0,
    missingFields,
    errorMessage:
      errors.length === 0
        ? ''
        : errors.length === 1
          ? errors[0]
          : `Phiếu ghi nhận chưa hợp lệ: ${errors.join(' ')}`,
  };
}

export function getFlexibleEventTypeLabel(type: FlexibleEmulationRecord['eventType']): string {
  switch (type) {
    case 'common_violation':
      return 'Vi phạm thông thường';
    case 'special_violation':
      return 'Vi phạm đặc biệt';
    case 'excused_absence':
      return 'Vắng có phép (không trừ điểm)';
    case 'speaking':
      return 'Phát biểu xây dựng bài';
    case 'other_bonus':
      return 'Đề xuất điểm cộng khác';
  }
}

export function getFlexibleStatusMeta(status: FlexibleRecordStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'approved':
      return { label: 'Đã duyệt', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'pending':
      return { label: 'Chờ duyệt', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'needs_confirmation':
      return { label: 'Cần xác minh', badgeClass: 'bg-orange-50 text-orange-800 border-orange-300' };
    case 'needs_revision':
      return { label: 'Trả lại chỉnh sửa', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'rejected':
      return { label: 'Từ chối', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'cancelled':
      return { label: 'Đã hủy', badgeClass: 'bg-slate-100 text-slate-500 border-slate-200' };
  }
}

/** Read-only period report. Never reconstruct a locked score from current records or roster. */
export function aggregateFlexibleTeamPeriod(params: {
  snapshots: FlexibleWeekSnapshot[]; records: FlexibleEmulationRecord[];
  scope: {ownerUid: string; workspaceId: string; academicYearId: string};
  mode: 'month' | 'semester_1' | 'semester_2' | 'academic_year';
  month?: string; semester1EndWeek?: number;
}) {
  const {scope, mode, month, semester1EndWeek} = params;
  const monthly = mode === 'month';
  const validFilter = monthly ? /^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') : mode === 'academic_year' || (Number.isInteger(semester1EndWeek) && semester1EndWeek! >= 1 && semester1EndWeek! < 35);
  const rows = [1,2,3,4].map(teamId => ({teamId, weeks: 0, memberWeeks: 0, totalScore: 0, averageScore: null as number|null, common: 0, special: 0, excused: 0, deduction: 0, speaking: 0, speakingPoints: 0, otherPoints: 0, recordCount: 0}));
  const excludedWeeks: number[] = [], includedWeeks: number[] = [];
  let excludedRecords = 0;
  if (!validFilter) return {rows, includedWeeks, excludedWeeks, excludedRecords, validFilter};
  const inScope = (w: number) => mode === 'academic_year' || (mode === 'semester_1' ? w <= semester1EndWeek! : w > semester1EndWeek!);
  if (!monthly) {
    const grouped = new Map<number, FlexibleWeekSnapshot[]>();
    for (const s of params.snapshots) {
      const w = reportWeek(s.weekNumber);
      if (w === null || !inScope(w) || s.ownerUid !== scope.ownerUid || s.workspaceId !== scope.workspaceId) continue;
      grouped.set(w, [...(grouped.get(w) || []), s]);
    }
    for (const [w, snaps] of [...grouped].sort((a,b)=>a[0]-b[0])) {
      const s = snaps[0];
      if (snaps.length !== 1 || s.status !== 'locked' || !Array.isArray(s.teamStats) || s.teamStats.length !== 4 || new Set(s.teamStats.map(t=>t.teamId)).size !== 4 || s.teamStats.some(t=>!rows.some(r=>r.teamId===t.teamId) || !Number.isSafeInteger(t.memberCount) || t.memberCount < 0 || !Number.isFinite(t.totalOfficialScore) || (t.memberCount===0 && t.totalOfficialScore!==0) || ![t.commonViolationCount,t.specialViolationCount,t.excusedAbsenceCount,t.speakingCount].every(v=>Number.isSafeInteger(v)&&v>=0) || ![t.totalDeductionPoints,t.totalSpeakingPoints,t.totalOtherBonusPoints].every(v=>Number.isFinite(v)&&v>=0))) { excludedWeeks.push(w); continue; }
      includedWeeks.push(w);
      for (const t of s.teamStats) {
        const r = rows[t.teamId-1];
        if (t.memberCount>0) r.weeks++;
        r.memberWeeks += t.memberCount; r.totalScore += t.totalOfficialScore;
        r.common += t.commonViolationCount; r.special += t.specialViolationCount; r.excused += t.excusedAbsenceCount;
        r.deduction += t.totalDeductionPoints; r.speaking += t.speakingCount; r.speakingPoints += t.totalSpeakingPoints; r.otherPoints += t.totalOtherBonusPoints;
      }
    }
    for (const r of rows) if (r.memberWeeks>0) r.averageScore=r.totalScore/r.memberWeeks;
  } else {
    const grouped = new Map<string, FlexibleEmulationRecord[]>();
    for (const rec of params.records) {
      if (rec.ownerUid!==scope.ownerUid || rec.workspaceId!==scope.workspaceId || rec.academicYearId!==scope.academicYearId) continue;
      if (!rec.id) { if(rec.status==='approved') excludedRecords++; continue; }
      grouped.set(rec.id,[...(grouped.get(rec.id)||[]),rec]);
    }
    for (const copies of grouped.values()) {
      const rec = copies[0];
      if (!copies.some(x=>x.status==='approved' && reportDate(x.eventDate)?.startsWith(month!))) continue;
      if (copies.some(x=>stableSnapshot(x)!==stableSnapshot(rec))) { excludedRecords++; continue; }
      const r=rows.find(x=>x.teamId===rec.teamId);
      if (!r || !Number.isSafeInteger(rec.quantity) || rec.quantity<=0 || !['common_violation','special_violation','excused_absence','speaking','other_bonus'].includes(rec.eventType) || (rec.eventType!=='excused_absence' && (!Number.isFinite(rec.approvedPoint)||rec.approvedPoint<0))) { excludedRecords++; continue; }
      r.recordCount++;
      if(rec.eventType==='common_violation') {r.common+=rec.quantity;r.deduction+=rec.approvedPoint;}
      if(rec.eventType==='special_violation') {r.special+=rec.quantity;r.deduction+=rec.approvedPoint;}
      if(rec.eventType==='excused_absence') r.excused+=rec.quantity;
      if(rec.eventType==='speaking') {r.speaking+=rec.quantity;r.speakingPoints+=rec.approvedPoint;}
      if(rec.eventType==='other_bonus') r.otherPoints+=rec.approvedPoint;
    }
  }
  return {rows, includedWeeks, excludedWeeks, excludedRecords, validFilter};
}

// YEAR-05A: presentation policy only; existing permission checks remain mandatory.
export type EmulationMenuMode = 'abc' | 'flexible_points' | 'unknown';
export function resolveEmulationMenuMode(input: {
  verified: boolean; ownerUid: string; workspaceId: string;
  current: unknown; hasHistory?: boolean;
}): EmulationMenuMode {
  if (!input.verified || !input.ownerUid || !input.workspaceId) return 'unknown';
  if (input.current === null) return 'flexible_points';
  if (!input.current || typeof input.current !== 'object') return 'flexible_points';
  const c = input.current as Record<string, unknown>;
  if (c.ownerUid !== input.ownerUid || c.workspaceId !== input.workspaceId) return 'flexible_points';
  return c.emulationMethod === 'abc' || c.emulationMethod === 'flexible_points' ? (c.emulationMethod as 'abc' | 'flexible_points') : 'flexible_points';
}
const ABC_MENU_TABS = new Set(['emulation_standards', 'discipline', 'team_emulation', 'semester_emulation', 'emulation_history']);
const FLEX_MENU_TABS = new Set(['flexible_entry', 'flexible_standings', 'flexible_student_profile', 'monitor_emulation']);
export function isEmulationMenuTabVisible(tab: string, mode: EmulationMenuMode, teacherHistoryAccess = false): boolean {
  if (teacherHistoryAccess && mode !== 'unknown') return true;
  if (ABC_MENU_TABS.has(tab)) return mode === 'abc';
  if (FLEX_MENU_TABS.has(tab)) return mode === 'flexible_points';
  return true;
}

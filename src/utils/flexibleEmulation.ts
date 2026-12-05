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

export function createDefaultFlexibleEmulationConfig(
  overrides?: Partial<FlexibleEmulationConfig>
): FlexibleEmulationConfig {
  return {
    emulationMethod: 'abc',
    version: 1,
    effectiveFromWeek: 1,
    effectiveDate: new Date().toISOString().split('T')[0],
    updatedBy: '',
    updatedAtMs: Date.now(),
    basePoints: 100,
    commonViolationPoints: 10,
    speakingPoints: 5,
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
    ...overrides,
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
  if (Number.isFinite(record.approvedPoint) && record.approvedPoint > 0) {
    return record.approvedPoint;
  }
  if (record.eventType === 'other_bonus') {
    return Math.max(0, Number(record.approvedPoint) || 0);
  }
  return Math.max(0, (Number(record.configuredPoint) || 0) * qty);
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
        summary.approvedSpeakingPoints += pts;
        summary.totalApprovedBonusPoints += pts;
        summary.provisionalBonusPoints += pts;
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

  // Finalize student scores
  for (const summary of Object.values(studentSummaries)) {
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
    averageWeeklyScore: number;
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

function matchesTimeFilter(
  rec: FlexibleEmulationRecord,
  filter: StudentConductFilterOptions,
  semester1EndWeek: number
): boolean {
  const dateStr = (rec.eventDate || '').slice(0, 10);
  const weekNum = parseWeekNumber(rec.weekNumber || rec.weekId);

  switch (filter.mode) {
    case 'day':
      return Boolean(filter.day) && dateStr === filter.day;
    case 'week':
      return Boolean(filter.weekNumber) && weekNum === parseWeekNumber(filter.weekNumber || 1);
    case 'month':
      return Boolean(filter.month && dateStr.startsWith(filter.month));
    case 'semester_1':
      return weekNum <= semester1EndWeek;
    case 'semester_2':
      return weekNum > semester1EndWeek;
    case 'custom': {
      if (filter.customFrom && dateStr && dateStr < filter.customFrom) return false;
      if (filter.customTo && dateStr && dateStr > filter.customTo) return false;
      return true;
    }
    case 'academic_year':
    default:
      return true;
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

  // Build weekly series from weeks present in filtered approved records + locked snapshots in scope
  const lockedByWeek = new Map<number, FlexibleWeekSnapshot>();
  for (const snap of lockedSnapshots) {
    if (snap.status === 'locked') {
      lockedByWeek.set(parseWeekNumber(snap.weekNumber || snap.id), snap);
    }
  }

  const weekSet = new Set<number>();
  for (const r of filteredRecords) {
    weekSet.add(parseWeekNumber(r.weekNumber || r.weekId));
  }
  for (const snap of lockedSnapshots) {
    const wk = parseWeekNumber(snap.weekNumber || snap.id);
    if (filter.mode === 'week' && filter.weekNumber && wk !== parseWeekNumber(filter.weekNumber)) continue;
    if (filter.mode === 'semester_1' && wk > semester1EndWeek) continue;
    if (filter.mode === 'semester_2' && wk <= semester1EndWeek) continue;
    if (filter.mode === 'day' || filter.mode === 'month' || filter.mode === 'custom') continue;
    if (snap.status === 'locked' && (snap.studentSummaries?.[student.id] || snap.studentSummaries?.[student.code])) {
      weekSet.add(wk);
    }
  }
  if (filter.mode === 'week' && filter.weekNumber) {
    weekSet.add(parseWeekNumber(filter.weekNumber));
  }

  const sortedWeeks = Array.from(weekSet).sort((a, b) => a - b);

  const weeklySeries: StudentWeeklyTrendPoint[] = sortedWeeks.map((wk) => {
    const snap = lockedByWeek.get(wk);
    const snapSummary = snap?.studentSummaries?.[student.id] || snap?.studentSummaries?.[student.code];
    if (snap && snapSummary && filter.mode !== 'day' && filter.mode !== 'month' && filter.mode !== 'custom') {
      return {
        weekNumber: wk,
        weekLabel: buildWeekLabel(wk),
        officialScore: snapSummary.officialScore,
        violationCount: snapSummary.totalViolationCount,
        commonViolationCount: snapSummary.commonViolationCount,
        specialViolationCount: snapSummary.specialViolationCount,
        excusedAbsenceCount: snapSummary.excusedAbsenceCount || 0,
        unexcusedAbsenceCount: snapSummary.unexcusedAbsenceCount || 0,
        speakingCount: snapSummary.speakingCount,
        otherBonusCount: snapSummary.otherBonusCount,
        deductionPoints: snapSummary.approvedDeductionPoints,
        bonusPoints: snapSummary.totalApprovedBonusPoints,
        isLocked: true,
      };
    }

    const wkApproved = approvedRecords.filter((r) => parseWeekNumber(r.weekNumber || r.weekId) === wk);
    let wkCommon = 0;
    let wkSpecial = 0;
    let wkExcused = 0;
    let wkUnexcused = 0;
    let wkDeduct = 0;
    let wkSpeak = 0;
    let wkSpeakPts = 0;
    let wkOther = 0;
    let wkOtherPts = 0;
    for (const r of wkApproved) {
      const qty = Math.max(1, Number(r.quantity) || 1);
      const pts = getEffectiveApprovedPoints(r);
      if (r.eventType === 'excused_absence') {
        wkExcused += qty;
      } else if (r.eventType === 'common_violation') {
        wkCommon += qty;
        if (isUnexcusedAbsenceRecord(r)) wkUnexcused += qty;
        wkDeduct += pts;
      } else if (r.eventType === 'special_violation') {
        wkSpecial += qty;
        wkDeduct += pts;
      } else if (r.eventType === 'speaking') {
        wkSpeak += qty;
        wkSpeakPts += pts;
      } else if (r.eventType === 'other_bonus') {
        wkOther += qty;
        wkOtherPts += pts;
      }
    }
    const base = Number.isFinite(config.basePoints) ? config.basePoints : 100;
    const rawScore = base - wkDeduct + wkSpeakPts + wkOtherPts;
    const officialScore = applyScoreBounds(
      rawScore,
      base,
      config.allowExceedBase !== false,
      config.allowNegative !== false
    );

    return {
      weekNumber: wk,
      weekLabel: buildWeekLabel(wk),
      officialScore,
      violationCount: wkCommon + wkSpecial,
      commonViolationCount: wkCommon,
      specialViolationCount: wkSpecial,
      excusedAbsenceCount: wkExcused,
      unexcusedAbsenceCount: wkUnexcused,
      speakingCount: wkSpeak,
      otherBonusCount: wkOther,
      deductionPoints: wkDeduct,
      bonusPoints: wkSpeakPts + wkOtherPts,
      isLocked: false,
    };
  });

  const weeksCovered = weeklySeries.length;
  const totalAccumulatedScore = weeklySeries.reduce((sum, w) => sum + w.officialScore, 0);
  const averageWeeklyScore = weeksCovered > 0 ? totalAccumulatedScore / weeksCovered : config.basePoints;

  let trendSummary: StudentFlexibleProfileAggregation['trendSummary'];
  if (weeklySeries.length < 2) {
    trendSummary = {
      direction: 'insufficient_data',
      label: 'Chưa đủ dữ liệu so sánh nhiều tuần',
      detail: 'Cần từ 2 tuần có dữ liệu đã duyệt trở lên để theo dõi xu hướng rèn luyện theo thời gian.',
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

/**
 * CROSS-FAST-03C.4.3: FlexibleEmulationConfig to ScoreConfiguration Adapter
 * Pure adapter converting flexible emulation config and history into ScoreConfiguration
 * compatible with crossSourceCanonical.ts.
 * Implements strict scope validation, safe integer version/week checks, fail-closed conflict handling,
 * robust mapping for special/common violations, and no silent defaults for unconfigured or null points.
 */
import type { ScoreConfiguration } from './crossSourceCanonical';
import type { FlexibleEmulationConfig } from '../types/gvcn';

export interface ConfigAdaptationResult {
  config: ScoreConfiguration;
  valid: boolean;
  errors: string[];
  /** Exact historical record used for the preview; never a current/default fallback. */
  historical?: FlexibleEmulationConfig;
}

const nonBlank = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && value === value.trim();
const validWeek = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 35;
const validVersionNumber = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
const finiteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
function stableSnapshot(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (typeof value === 'number' && !Number.isFinite(value)) return `number:${String(value)}`;
  if (Array.isArray(value)) return '[' + value.map(stableSnapshot).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map(key => JSON.stringify(key) + ':' + stableSnapshot(record[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'undefined';
}
function configContent(record: FlexibleEmulationConfig): string {
  const { id, updatedBy, updatedAtMs, ...content } = record;
  return stableSnapshot(content);
}

export function adaptFlexibleConfigToScoreConfig(
  configRecord?: FlexibleEmulationConfig | null,
  weekNumber?: number,
  ownerUid?: string,
  workspaceId?: string,
  classId?: string,
  academicYearId?: string
): ConfigAdaptationResult {
  const errors: string[] = [];
  if (!configRecord) {
    return {
      config: {
        configVersion: 1,
        ownerUid: ownerUid || '',
        workspaceId: workspaceId || '',
        classId: classId || '',
        academicYearId: academicYearId || '',
        effectiveFromWeek: weekNumber || 1,
        effectiveThroughWeek: weekNumber || 1,
        excusedAbsencePoints: 0,
        unexcusedAbsencePoints: NaN,
        latenessPoints: NaN,
        cleaningOmissionPoints: NaN,
        speakingBonusPoints: NaN,
        otherBonusPoints: NaN,
      },
      valid: false,
      errors: ['Thiếu cấu hình thi đua linh hoạt.'],
    };
  }

  // The caller must supply every context identifier. Never derive missing context from a record.
  const recOwner = configRecord.ownerUid;
  const recWs = configRecord.workspaceId;
  const scopedRecord = configRecord as FlexibleEmulationConfig & { classId?: unknown; academicYearId?: unknown };
  if (![ownerUid, workspaceId, classId, academicYearId].every(nonBlank)) {
    errors.push('Thiếu định danh chủ sở hữu, workspace, lớp hoặc năm học trong ngữ cảnh.');
  }
  if (!nonBlank(recOwner) || !nonBlank(recWs) || recOwner !== ownerUid || recWs !== workspaceId) {
    errors.push('Cấu hình không đúng phạm vi chủ sở hữu/workspace.');
  }
  // Legacy records do not carry class/year metadata. Their scope must be proven by the UI's real workspace path.
  if (scopedRecord.classId !== undefined && scopedRecord.classId !== classId) errors.push('Cấu hình thuộc lớp khác hoặc thiếu định danh lớp.');
  if (scopedRecord.academicYearId !== undefined && scopedRecord.academicYearId !== academicYearId) errors.push('Cấu hình thuộc năm học khác hoặc thiếu định danh năm học.');
  const oUid = ownerUid || '';
  const wId = workspaceId || '';
  const clId = classId || '';
  const ayId = academicYearId || '';
  const wk = weekNumber;
  if (!validWeek(wk) || !validWeek(configRecord.effectiveFromWeek) || (validWeek(wk) && configRecord.effectiveFromWeek > wk)) {
    errors.push('Tuần sự việc hoặc tuần hiệu lực không hợp lệ.');
  }
  const versionNum = configRecord.version;
  if (!validVersionNumber(versionNum)) errors.push('Phiên bản cấu hình phải là số nguyên dương.');
  const validVersion = validVersionNumber(versionNum) ? versionNum : 1;

  let unexcused: number = NaN;
  let lateness: number = NaN;
  let cleaning: number = NaN;
  let speaking: number = NaN;
  let otherBonus: number = NaN;
  const customPoints: Record<string, number> = {};
  const customKinds: Record<string, 'deduction' | 'bonus' | 'neutral'> = {};

  if (Array.isArray(configRecord.commonViolations)) {
    for (const cv of configRecord.commonViolations) {
      if (!cv || cv.active !== true || !finiteNumber(cv.points)) continue;
      const pts = cv.points;
      if (!Number.isFinite(pts)) continue;
      const absPts = Math.abs(pts);
      const signedPts = absPts > 0 ? -absPts : 0;

      if (cv.id === 'cv_unexcused_absence') {
        unexcused = signedPts;
      } else if (cv.id === 'cv_late') {
        lateness = signedPts;
      } else if (cv.id === 'cv_no_duty') {
        cleaning = signedPts;
      }
      if (cv.id) {
        customPoints[cv.id] = signedPts;
        customKinds[cv.id] = 'deduction';
      }
    }
  }

  if (Array.isArray(configRecord.specialViolations)) {
    for (const sv of configRecord.specialViolations) {
      if (!sv || sv.active !== true || !finiteNumber(sv.points)) continue;
      const pts = sv.points;
      if (!Number.isFinite(pts)) continue;
      const absPts = Math.abs(pts);
      const signedPts = absPts > 0 ? -absPts : 0;
      if (sv.id) {
        customPoints[sv.id] = signedPts;
        customKinds[sv.id] = 'deduction';
      }
      if (sv.name) {
        const normName = sv.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
        customPoints[`vi pham dac biet:${normName}`] = signedPts;
        customKinds[`vi pham dac biet:${normName}`] = 'deduction';
        customPoints[`special violation:${normName}`] = signedPts;
        customKinds[`special violation:${normName}`] = 'deduction';
        customPoints[`vi phạm đặc biệt:${normName}`] = signedPts;
        customKinds[`vi phạm đặc biệt:${normName}`] = 'deduction';
        customPoints[`special_violation:${normName}`] = signedPts;
        customKinds[`special_violation:${normName}`] = 'deduction';
      }
    }
  }

  if (finiteNumber(configRecord.speakingPoints)) {
    const sp = configRecord.speakingPoints;
    if (Number.isFinite(sp)) {
      speaking = Math.abs(sp);
    }
  }

  const recordOtherBonus = (configRecord as any).otherBonusPoints;
  if (finiteNumber(recordOtherBonus)) {
    const ob = recordOtherBonus;
    if (Number.isFinite(ob)) {
      otherBonus = Math.abs(ob);
    }
  }

  return {
    config: {
      configVersion: validVersion,
      ownerUid: oUid,
      workspaceId: wId,
      classId: clId,
      academicYearId: ayId,
      effectiveFromWeek: wk ?? 1,
      effectiveThroughWeek: wk ?? 1,
      excusedAbsencePoints: 0,
      unexcusedAbsencePoints: unexcused,
      latenessPoints: lateness,
      cleaningOmissionPoints: cleaning,
      speakingBonusPoints: speaking,
      otherBonusPoints: otherBonus,
      customCategoryPoints: customPoints,
      customCategoryKinds: customKinds,
    },
    valid: errors.length === 0,
    errors,
  };
}

export function resolveEffectiveWeekConfig(
  history: FlexibleEmulationConfig[] | undefined,
  weekNumber: number,
  ownerUid: string,
  workspaceId: string,
  classId?: string,
  academicYearId?: string
): ConfigAdaptationResult {
  const reject = (message: string): ConfigAdaptationResult => ({
    ...adaptFlexibleConfigToScoreConfig(null, weekNumber, ownerUid, workspaceId, classId, academicYearId),
    errors: [message],
  });
  if (![ownerUid, workspaceId, classId, academicYearId].every(nonBlank)) return reject('Thiếu phạm vi ngữ cảnh bắt buộc.');
  if (!validWeek(weekNumber)) return reject('Tuần sự việc không hợp lệ.');
  if (!Array.isArray(history) || history.length === 0) return reject('Thiếu lịch sử cấu hình thi đua tuần từ workspace.');
  const byVersion = new Map<number, string>();
  for (const record of history) {
    if (!record || record.ownerUid !== ownerUid || record.workspaceId !== workspaceId || !validVersionNumber(record.version) || !validWeek(record.effectiveFromWeek)) return reject('Lịch sử chứa bản ghi sai phạm vi hoặc phiên bản/tuần không hợp lệ.');
    const scoped = record as FlexibleEmulationConfig & {classId?: unknown; academicYearId?: unknown};
    if ((scoped.classId !== undefined && scoped.classId !== classId) || (scoped.academicYearId !== undefined && scoped.academicYearId !== academicYearId)) return reject('Lịch sử chứa bản ghi sai lớp/năm học.');
    const content = configContent(record);
    // Different versions can legitimately revise the same effective week.
    // A single version must never represent two different rule contents or weeks.
    if (byVersion.has(record.version) && byVersion.get(record.version) !== content) return reject('Xung đột lịch sử: cùng phiên bản nhưng khác nội dung hoặc tuần hiệu lực.');
    byVersion.set(record.version, content);
  }
  // Choose the closest effective week, then its highest saved version.
  // The final comparison makes equivalent duplicate records order-independent.
  const selected = history.filter(h => h.effectiveFromWeek <= weekNumber).sort((a,b) => {
    const priority = b.effectiveFromWeek - a.effectiveFromWeek || b.version - a.version;
    if (priority) return priority;
    const sa = stableSnapshot(a), sb = stableSnapshot(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  })[0];
  if (!selected) return reject('Không có cấu hình có hiệu lực cho tuần sự việc.');
  const result = adaptFlexibleConfigToScoreConfig(selected, weekNumber, ownerUid, workspaceId, classId, academicYearId);
  return result.valid ? {...result, historical: selected} : result;
}

/** CROSS-FAST-03C.4.5: verified read model and exact-ID criterion checks (preview only). */
import type { FlexibleEmulationConfig, FlexibleEmulationRecord, StudentRecord, TicketRecord, AttendanceRecord } from '../types/gvcn';
import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';
import { resolveEffectiveWeekConfig } from './crossSourceCanonicalConfig';
import { classifyTeamLeaderCategory, normalizeCrossText } from './crossSourceNormalizer';
import { computePointsForEvent } from './crossSourceCanonical';
import { stableSnapshot, validateSessionPermissionsAndScope, type SessionContextScope, type VerifiedWeekConfig } from './canonicalPreviewSession';

export interface CanonicalPreviewReads {
  key: string;
  students?: StudentRecord[];
  tickets?: TicketRecord[];
  attendance?: AttendanceRecord[];
  records?: FlexibleEmulationRecord[];
  history?: FlexibleEmulationConfig[];
}
export function isVerifiedPreviewSnapshot(metadata?: {fromCache: boolean; hasPendingWrites: boolean}): boolean {
  return metadata?.fromCache === false && metadata?.hasPendingWrites === false;
}
export function previewReadsReady(reads: CanonicalPreviewReads, scopeKey: string, classProof: string): boolean {
  return !!scopeKey && reads.key === scopeKey && classProof === scopeKey &&
    [reads.students, reads.tickets, reads.attendance, reads.records, reads.history].every(Array.isArray);
}
export function resolveVerifiedPreviewWeek(history: FlexibleEmulationConfig[] | undefined, week: number, scope: SessionContextScope): { value: VerifiedWeekConfig | null; errors: string[]; historical?: FlexibleEmulationConfig } {
  if (!validateSessionPermissionsAndScope(scope).valid) return {value: null, errors: ['Chưa đủ quyền hoặc dữ liệu máy chủ chưa được xác minh.']};
  // No current/default entry may establish historical configuration.
  try {
    const records = Array.isArray(history) ? history.filter(h => h?.id !== 'current') : undefined;
    const result = resolveEffectiveWeekConfig(records, week, scope.ownerUid, scope.workspaceId, scope.classId, scope.academicYearId);
    if (!result.valid || !records) return {value: null, errors: result.errors};
    // Use the exact same record for points, criterion catalogue and session fingerprint.
    const historical = result.historical;
    if (!historical || historical.emulationMethod !== 'flexible_points') return {value: null, errors: ['Chưa có lịch sử Thi đua linh hoạt cho tuần này.']};
    return {value: {config: result.config, fingerprint: stableSnapshot(historical)}, historical, errors: []};
  } catch {
    return {value: null, errors: ['Lịch sử cấu hình có dữ liệu sai định dạng; cần đối chiếu.']};
  }
}
/** Confirm only criteria whose exact ID matches the historical catalogue and semantic key.
 * Do not invent points for unknown criteria or aggregate several speaking turns into one incident. */
export function validatePreviewCriterion(event: NormalizedCrossSourceEvent, rawRecords: FlexibleEmulationRecord[], resolved: ReturnType<typeof resolveVerifiedPreviewWeek>): string | null {
  if (!resolved.value || !resolved.historical) return 'Thiếu cấu hình lịch sử xác minh.';
  if (event.sourceCollection !== 'flexible_emulation_records') return null;
  const records = rawRecords.filter(r => r?.id === event.sourceRecordId);
  if (records.length !== 1) return 'Nguồn thi đua không khớp duy nhất.';
  const r = records[0], c = resolved.historical, id = event.sourceCategoryId, key = event.eventCategoryKey;
  if (!id || id !== r.categoryId || r.quantity !== 1) return 'Thiếu ID tiêu chí hoặc nguồn có nhiều lượt; cần đối chiếu riêng.';
  const projected = computePointsForEvent(key, event.eventDomain, resolved.value.config);
  if (r.eventType === 'excused_absence') return id === 'EXCUSED_ABSENCE' && key === 'excused_absence' && projected === 0 ? null : 'Tiêu chí vắng CP không khớp.';
  if (r.eventType === 'speaking') return id === 'speaking_bonus' && key === 'speaking_bonus' && typeof c.speakingPoints === 'number' && Number.isFinite(c.speakingPoints) ? null : 'Điểm phát biểu chưa xác định.';
  if (r.eventType === 'other_bonus') {
    const entries = (Array.isArray(c.otherBonusCatalog) ? c.otherBonusCatalog : []).filter(x => x?.id === id);
    const expected = 'other_bonus:' + JSON.stringify([id, normalizeCrossText(r.originalContent)]);
    return entries.length === 1 && entries[0].active === true && key === expected ? null : 'Tiêu chí điểm cộng không khớp hoặc đã ngừng hoạt động.';
  }
  const common = r.eventType === 'common_violation', special = r.eventType === 'special_violation';
  if (!common && !special) return 'Loại tiêu chí chưa xác định.';
  const commonEntries = Array.isArray(c.commonViolations) ? c.commonViolations : [];
  const specialEntries = Array.isArray(c.specialViolations) ? c.specialViolations : [];
  const entries = [...commonEntries, ...specialEntries].filter(x => x?.id === id);
  const bucket = common ? commonEntries : specialEntries;
  if (entries.length !== 1 || !bucket.some(x => x?.id === id) || entries[0].active !== true || typeof entries[0].points !== 'number' || !Number.isFinite(entries[0].points)) return 'Tiêu chí lịch sử thiếu, trùng hoặc ngừng hoạt động.';
  const criterion = entries[0];
  const fixed: Record<string,string> = {cv_late:'lateness', cv_no_duty:'cleaning_omission', cv_unexcused_absence:'unexcused_absence'};
  const keys = [criterion.name, ...(Array.isArray(criterion.synonyms) ? criterion.synonyms : [])].map(t => classifyTeamLeaderCategory(r.eventType, t).key);
  const expectedKeys = Object.prototype.hasOwnProperty.call(fixed,id) ? [fixed[id]] : keys;
  // Reject mismatched semantic keys, even when two criteria have similar names/points.
  if (!expectedKeys.includes(key)) return 'ID tiêu chí không tương ứng với loại sự việc chuẩn hóa.';
  if (projected !== null && projected !== -Math.abs(criterion.points)) return 'Mức điểm chuẩn hóa mâu thuẫn với tiêu chí lịch sử.';
  return null;
}

/**
 * CROSS-FAST-03C.4.5: Canonical Preview Session Helper (`src/utils/canonicalPreviewSession.ts`)
 * Pure utility implementing session-bound confirmation state, stable business data snapshots
 * (differentiating null/undefined/NaN and independent of key order), collision detection
 * (rejecting overlapping sourceEventId or duplicate incidentId without deleting existing groups),
 * and strict invalidation rules when scope, permissions, history config, or source content changes.
 */
import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';
import type { ScoreConfiguration, CanonicalEventRecord, DecisionInput, GroupingProposal } from './crossSourceCanonical';
import { evaluateGroupingProposal, buildCanonicalAggregation } from './crossSourceCanonical';

export function stableSnapshot(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return 'number:NaN';
    if (!Number.isFinite(value)) return `number:${String(value)}`;
    return `number:${value}`;
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableSnapshot).join(',') + ']';
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableSnapshot(record[k])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'undefined';
}

export interface SessionContextScope {
  ownerUid: string;
  workspaceId: string;
  classId: string;
  academicYearId: string;
  sessionKind: string;
  teacherAccessState: string;
  userRootReady: boolean;
  classConfigLoaded: boolean;
  needsFirstWorkspaceSetup: boolean;
  activeRoleId: string;
  isRealOfficer: boolean;
  isTeacherApproved: boolean;
}

export interface ConfirmedSessionGroup {
  canonicalEventId: string;
  incidentId: string;
  sources: NormalizedCrossSourceEvent[];
  sourceSnapshots: string[];
  weekNumber: number;
  configVersion: number;
  configSnapshot: string;
  proposal: GroupingProposal;
  decision: DecisionInput;
  canonicalRecord: CanonicalEventRecord;
  scopeSnapshot: string;
  linkSnapshot: string;
}

export function validateSessionPermissionsAndScope(scope: SessionContextScope): { valid: boolean; reason?: string } {
  if (!scope) return { valid: false, reason: 'Thiếu thông tin ngữ cảnh phiên.' };
  const { ownerUid, workspaceId, classId, academicYearId, sessionKind, teacherAccessState, userRootReady, classConfigLoaded, needsFirstWorkspaceSetup, activeRoleId, isRealOfficer, isTeacherApproved } = scope;
  if (![ownerUid, workspaceId, classId, academicYearId].every(nonBlank)) {
    return { valid: false, reason: 'Thiếu định danh ownerUid, workspaceId, classId hoặc academicYearId bắt buộc.' };
  }
  if (sessionKind !== 'teacher' || teacherAccessState !== 'approved' || userRootReady !== true || classConfigLoaded !== true || needsFirstWorkspaceSetup !== false || activeRoleId !== 'gvcn' || isRealOfficer !== false || isTeacherApproved !== true) {
    return { valid: false, reason: 'Không đủ quyền quản trị chính thức hoặc trạng thái giáo viên chưa được phê duyệt.' };
  }
  return { valid: true };
}

const nonBlank = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.trim() === v;
const validWeek = (v: number): boolean => Number.isSafeInteger(v) && v >= 1 && v <= 35;
export function createSourceSnapshot(source: NormalizedCrossSourceEvent): string {
  return stableSnapshot(source);
}
export type EvidenceLink = { original: NormalizedCrossSourceEvent; copy: NormalizedCrossSourceEvent };
export interface VerifiedWeekConfig { config: ScoreConfiguration; fingerprint: string; }
export type WeekConfigResolver = (week: number) => VerifiedWeekConfig | null;
// The legacy single-config input remains available for the original eight unit tests.
// Production callers must provide a verified resolver for every week.
type ConfigInput = ScoreConfiguration | WeekConfigResolver;
function resolve(input: ConfigInput, week: number, scope: SessionContextScope): VerifiedWeekConfig | null {
  if (!validWeek(week)) return null;
  const result = typeof input === 'function' ? input(week) : {config: input, fingerprint: stableSnapshot(input)};
  const c = result?.config;
  if (!result || !c || !nonBlank(result.fingerprint) || !Number.isSafeInteger(c.configVersion) || c.configVersion <= 0 ||
      !validWeek(c.effectiveFromWeek) || !validWeek(c.effectiveThroughWeek) || week < c.effectiveFromWeek || week > c.effectiveThroughWeek ||
      !sameScope(c, scope)) return null;
  return result;
}
function sameScope(e: Pick<SessionContextScope, 'ownerUid'|'workspaceId'|'classId'|'academicYearId'>, s: SessionContextScope) {
  return e.ownerUid === s.ownerUid && e.workspaceId === s.workspaceId && e.classId === s.classId && e.academicYearId === s.academicYearId;
}
function configSnapshot(v: VerifiedWeekConfig) { return stableSnapshot([v.config, v.fingerprint]); }
function linkSnapshot(ids: string[], links: EvidenceLink[]) {
  return stableSnapshot(links.filter(l => ids.includes(l.original.sourceEventId) || ids.includes(l.copy.sourceEventId)).map(l => stableSnapshot(l)).sort());
}
export function selectCurrentSources(ids: string[], all: NormalizedCrossSourceEvent[], scope: SessionContextScope, week: number, copies: NormalizedCrossSourceEvent[]): NormalizedCrossSourceEvent[] | null {
  if (!validWeek(week) || ids.length === 0 || new Set(ids).size !== ids.length || !ids.every(nonBlank)) return null;
  const selected: NormalizedCrossSourceEvent[] = [];
  for (const id of ids) {
    const matches = all.filter(e => e.sourceEventId === id);
    if (matches.length !== 1 || !sameScope(matches[0], scope) || matches[0].weekNumber !== week || copies.some(e => e.sourceEventId === id)) return null;
    selected.push(matches[0]);
  }
  return selected;
}
export type PreviewSourceGuard = (source: NormalizedCrossSourceEvent, week: number) => string | null;
export interface SessionProcessResult { confirmedGroups: ConfirmedSessionGroup[]; notice: string; }
export function revalidateConfirmedSessionGroups(existing: ConfirmedSessionGroup[], all: NormalizedCrossSourceEvent[], scope: SessionContextScope, configs: ConfigInput, copies: NormalizedCrossSourceEvent[], links: EvidenceLink[] = [], guard?: PreviewSourceGuard): SessionProcessResult {
  const permission = validateSessionPermissionsAndScope(scope);
  if (!permission.valid) return {confirmedGroups: [], notice: permission.reason || 'Mất quyền xác nhận.'};
  const valid: ConfirmedSessionGroup[] = [];
  const usedIds = new Set<string>(); const usedIncidents = new Set<string>();
  const scopeSnap = stableSnapshot(scope);
  for (const group of existing) {
    const v = resolve(configs, group.weekNumber, scope);
    const ids = group.sources.map(e => e.sourceEventId);
    const current = selectCurrentSources(ids, all, scope, group.weekNumber, copies);
    if (!v || !current || current.some(e => !!guard?.(e, group.weekNumber)) || scopeSnap !== group.scopeSnapshot || configSnapshot(v) !== group.configSnapshot ||
        group.configVersion !== v.config.configVersion || linkSnapshot(ids, links) !== group.linkSnapshot ||
        current.some((e,i) => createSourceSnapshot(e) !== group.sourceSnapshots[i]) ||
        ids.some(id => usedIds.has(id)) || usedIncidents.has(group.incidentId)) continue;
    valid.push(group); ids.forEach(id => usedIds.add(id)); usedIncidents.add(group.incidentId);
  }
  return {confirmedGroups: valid, notice: valid.length !== existing.length ? 'Đã hủy hiệu lực nhóm không còn đúng nguồn, liên kết, cấu hình lịch sử hoặc phạm vi. Cần GVCN xác nhận lại.' : ''};
}
export function processConfirmedSessionGroups(existing: ConfirmedSessionGroup[], all: NormalizedCrossSourceEvent[], proposed: GroupingProposal, decision: DecisionInput, scope: SessionContextScope, configs: ConfigInput, week: number, copies: NormalizedCrossSourceEvent[], links: EvidenceLink[] = [], guard?: PreviewSourceGuard): SessionProcessResult {
  const checked = revalidateConfirmedSessionGroups(existing, all, scope, configs, copies, links, guard);
  const valid = checked.confirmedGroups;
  const reject = (reason: string) => ({confirmedGroups: valid, notice: [checked.notice, reason].filter(Boolean).join(' ')});
  if (!validateSessionPermissionsAndScope(scope).valid) return reject('Không đủ quyền.');
  const v = resolve(configs, week, scope);
  if (!v || !proposed.validToMerge || !proposed.decision || stableSnapshot(proposed.decision) !== stableSnapshot(decision)) return reject('Cấu hình hoặc quyết định không khớp đề xuất.');
  const ids = proposed.sourceEvents.map(e => e.sourceEventId);
  const sources = selectCurrentSources(ids, all, scope, week, copies);
  if (!sources || sources.some((e,i) => createSourceSnapshot(e) !== createSourceSnapshot(proposed.sourceEvents[i]))) return reject('Nguồn không còn hợp lệ hoặc đã thay đổi.');
  const sourceError = sources.map(e => guard?.(e, week)).find(Boolean);
  if (sourceError) return reject(sourceError);
  if (valid.some(g => g.incidentId === decision.incidentId || g.sources.some(e => ids.includes(e.sourceEventId)))) return reject('Trùng định danh sự việc hoặc chồng lấn nguồn; giữ nguyên nhóm cũ.');
  const fresh = evaluateGroupingProposal(sources, v.config, true, scope.ownerUid, decision);
  if (!fresh.validToMerge || fresh.canonicalEventId !== proposed.canonicalEventId || fresh.configSnapshot !== proposed.configSnapshot) return reject('Đề xuất không còn hợp lệ.');
  const record = buildCanonicalAggregation(all, [fresh], v.config, scope.ownerUid).canonicalEvents[0];
  if (!record) return reject('Không thể tạo sự việc xem trước.');
  const group: ConfirmedSessionGroup = {canonicalEventId: record.canonicalEventId, incidentId: decision.incidentId,
    sources: fresh.sourceEvents, sourceSnapshots: fresh.sourceEvents.map(createSourceSnapshot), weekNumber: week,
    configVersion: v.config.configVersion, configSnapshot: configSnapshot(v), proposal: fresh, decision: {...decision}, canonicalRecord: record,
    scopeSnapshot: stableSnapshot(scope), linkSnapshot: linkSnapshot(ids, links)};
  return {confirmedGroups: [...valid,group], notice: [checked.notice, 'Đã xác nhận xem trước trong phiên; chưa ghi điểm.'].filter(Boolean).join(' ')};
}

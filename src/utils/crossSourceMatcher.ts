import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';

export type MatchStatus =
  | 'duplicate_submission'
  | 'exact_match'
  | 'potential_match_missing_time'
  | 'conflict_match'
  | 'independent'
  | 'insufficient_data';

export type MatchRecommendation =
  | 'duplicate_to_ignore'
  | 'link_recommended'
  | 'teacher_verification_required'
  | 'separate';

export interface EventMatchComparison {
  event1Id: string;
  event2Id: string;
  status: MatchStatus;
  recommendation: MatchRecommendation;
  reason: string;
}

export interface MatchAnalysisResult {
  totalEvents: number;
  comparisons: EventMatchComparison[];
  duplicateGroups: NormalizedCrossSourceEvent[][];
  potentialConflictGroups: NormalizedCrossSourceEvent[][];
  independentEvents: NormalizedCrossSourceEvent[];
  insufficientDataEvents: NormalizedCrossSourceEvent[];
}

export function compareTwoCrossSourceEvents(e1: NormalizedCrossSourceEvent, e2: NormalizedCrossSourceEvent): EventMatchComparison {
  // Check scope, active status and identity BEFORE interpreting repeated IDs.
  const result = (status: MatchStatus, recommendation: MatchRecommendation, reason: string): EventMatchComparison => ({event1Id:e1.sourceEventId,event2Id:e2.sourceEventId,status,recommendation,reason});
  if (!isActive(e1) || !isActive(e2)) return result('independent','separate','Phiếu bị từ chối hoặc hủy không tham gia đối chiếu hoạt động');
  if (scopeKey(e1) !== scopeKey(e2)) return result('independent','separate','Khác phạm vi lớp, năm học hoặc giáo viên');
  if (isInsufficient(e1) || isInsufficient(e2)) return result('insufficient_data','teacher_verification_required','Thiếu dữ liệu hoặc lỗi định danh/phạm vi');
  if (e1.sourceEventId === e2.sourceEventId) {
    if (snapshotKey(e1) === snapshotKey(e2)) return result('duplicate_submission','duplicate_to_ignore','Cùng một bản ghi nguồn được đọc lặp chính xác');
    return result('insufficient_data','teacher_verification_required','Cùng định danh nguồn nhưng khác nội dung hoặc phiên bản; cần đối chiếu');
  }

  // 5. Student check (must match studentId and studentCode)
  if (e1.studentId !== e2.studentId || e1.studentCode !== e2.studentCode) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'independent',
      recommendation: 'separate',
      reason: 'Khác học sinh',
    };
  }

  // 6. Date check
  if (e1.eventDate !== e2.eventDate) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'independent',
      recommendation: 'separate',
      reason: 'Khác ngày thực tế sự việc',
    };
  }

  // 7. Domain check
  if (e1.eventDomain !== e2.eventDomain) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'independent',
      recommendation: 'separate',
      reason: 'Khác lĩnh vực nghiệp vụ sự việc',
    };
  }

  // 8. Event Match Group compatibility
  if (e1.eventMatchGroup !== e2.eventMatchGroup) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'independent',
      recommendation: 'separate',
      reason: 'Hai sự việc thuộc bản chất hoặc nhóm nghiệp vụ khác nhau',
    };
  }

  // 9. Explicit time conflict checks (session, period, shift)
  const sessionConflict = e1.session !== 'unknown' && e2.session !== 'unknown' && e1.session !== e2.session;
  const periodConflict = e1.period !== null && e2.period !== null && e1.period !== e2.period;
  const shiftConflict = e1.dutyShiftId && e2.dutyShiftId && e1.dutyShiftId !== e2.dutyShiftId;

  if (sessionConflict || periodConflict || shiftConflict) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'independent',
      recommendation: 'separate',
      reason: 'Cùng học sinh, cùng ngày nhưng rõ ràng khác buổi, tiết hoặc ca trực',
    };
  }

  // 10. Absence conflict check (excused vs unexcused vs unverified absence)
  const isAbsenceGroup = e1.eventMatchGroup === 'absence' && e2.eventMatchGroup === 'absence';
  if (isAbsenceGroup && e1.eventCategoryKey !== e2.eventCategoryKey) {
    return {
      event1Id: e1.sourceEventId,
      event2Id: e2.sourceEventId,
      status: 'conflict_match',
      recommendation: 'teacher_verification_required',
      reason: `Mâu thuẫn trạng thái vắng (${e1.eventCategoryKey} vs ${e2.eventCategoryKey}); cần GVCN xác minh`,
    };
  }

  // For cleaning/labor a shared explicit duty shift is a time anchor;
  // otherwise require both explicit session and period.
  const sameSession = e1.session !== 'unknown' && e1.session === e2.session;
  const samePeriod = e1.period !== null && e1.period === e2.period;
  const sameShift = !!e1.dutyShiftId && e1.dutyShiftId === e2.dutyShiftId;
  const shiftMismatch = !!e1.dutyShiftId !== !!e2.dutyShiftId;
  const periodMismatch = (e1.period === null) !== (e2.period === null);
  const dutyDomain = e1.eventDomain === 'cleaning' || e1.eventDomain === 'labor';
  const timeComplete = sameSession && !shiftMismatch && !periodMismatch && (samePeriod || (dutyDomain && sameShift));
  if (e1.candidateKey && e1.candidateKey === e2.candidateKey && timeComplete) {
    return result('exact_match','link_recommended','Cùng nhóm sự việc và thời điểm xác định; đề nghị GVCN liên kết, không tự gộp');
  }
  // Missing or inconsistent candidate precision is never evidence of independence.
  return result('potential_match_missing_time','teacher_verification_required','Nghi trùng; thiếu hoặc chưa thống nhất thời điểm chi tiết, cần GVCN đối chiếu');
}

// A snapshot is not an incident identity. Changed versions must be reconciled.
const scopeKey = (e: NormalizedCrossSourceEvent) => JSON.stringify([e.ownerUid,e.workspaceId,e.classId,e.academicYearId]);
const isActive = (e: NormalizedCrossSourceEvent) => !['rejected','cancelled','canceled','withdrawn'].includes(e.sourceStatus) && !['rejected','cancelled'].includes(e.verificationStatus);
function isInsufficient(e: NormalizedCrossSourceEvent): boolean {
  const required = [e.ownerUid,e.workspaceId,e.classId,e.academicYearId,e.studentId,e.studentCode,e.eventDate,e.sourceEventId,e.sourceCollection,e.sourceRecordId,e.eventMatchGroup,e.eventCategoryKey];
  if (required.some(v => !v || !v.trim()) || !Number.isInteger(e.teamId) || e.teamId <= 0) return true;
  const d = new Date(e.eventDate+'T00:00:00Z');
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10) !== e.eventDate) return true;
  const note = (e.reconciliationNote || '').toLowerCase();
  return ['học sinh','định danh','tổ','phạm vi','id nguồn','thiếu nội dung','trạng thái nguồn chưa xác định'].some(t=>note.includes(t));
}
function snapshotKey(e: NormalizedCrossSourceEvent): string {
  return JSON.stringify([scopeKey(e),e.sourceEventId,e.sourceCollection,e.sourceRecordId,e.sourceItemId,e.sourceRole,e.studentId,e.studentCode,e.teamId,e.eventDate,e.weekNumber,e.session,e.period,e.dutyShiftId,e.eventDomain,e.eventCategoryKey,e.eventMatchGroup,e.originalContent,e.normalizedContent,e.sourceStatus,e.verificationStatus,e.needsReconciliation,e.reconciliationNote,e.configuredPoint,e.approvedPoint,e.candidateKey,e.sourceTicketId,e.attendanceRefId]);
}
export function analyzeCrossSourceEvents(events: NormalizedCrossSourceEvent[]): MatchAnalysisResult {
  const comparisons: EventMatchComparison[] = [];
  const duplicateMap = new Map<string, Set<number>>();
  const potentialConflictGroups: NormalizedCrossSourceEvent[][] = [];
  const matched = new Set<number>();
  const insufficient = new Set<number>();
  for (let i=0;i<events.length;i++) if(isActive(events[i]) && isInsufficient(events[i])) insufficient.add(i);
  for (let i=0;i<events.length;i++) {
    for(let j=i+1;j<events.length;j++) {
      const a=events[i], b=events[j];
      const c=compareTwoCrossSourceEvents(a,b);
      comparisons.push(c);
      if(c.status==='duplicate_submission') {
        const k=snapshotKey(a); const g=duplicateMap.get(k)||new Set<number>();
        g.add(i); g.add(j); duplicateMap.set(k,g); matched.add(i); matched.add(j);
      } else if(['exact_match','potential_match_missing_time','conflict_match'].includes(c.status)) {
        // Pairwise recommendations, never a transitive merge. One event can occur in several pairs.
        potentialConflictGroups.push([a,b]); matched.add(i); matched.add(j);
      } else if(c.status==='insufficient_data' && isActive(a) && isActive(b) && scopeKey(a)===scopeKey(b) && a.sourceEventId===b.sourceEventId) {
        insufficient.add(i); insufficient.add(j);
      }
    }
  }
  return {totalEvents:events.length,comparisons,
    duplicateGroups:[...duplicateMap.values()].map(g=>[...g].map(i=>events[i])).filter(g=>g.length>=2),
    potentialConflictGroups,
    independentEvents:events.filter((e,i)=>isActive(e)&&!matched.has(i)&&!insufficient.has(i)),
    insufficientDataEvents:events.filter((e,i)=>insufficient.has(i))};
}

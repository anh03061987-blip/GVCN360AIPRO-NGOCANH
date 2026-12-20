import {
  normalizeTeamLeaderRecordToEvent,
  normalizeClassMonitorRecordToEvents,
  normalizeLaborDeputyRecordToEvents,
  type StudentLookupRecord,
  type CrossSourceContext,
} from './crossSourceNormalizer';
import { analyzeCrossSourceEvents, compareTwoCrossSourceEvents, type MatchAnalysisResult } from './crossSourceMatcher';
import type { FlexibleEmulationRecord, TicketRecord, AttendanceRecord, StudentRecord } from '../types/gvcn';
import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';

export interface AggregateCrossSourceInput {
  flexibleRecords: FlexibleEmulationRecord[];
  tickets: TicketRecord[];
  attendanceRecords: AttendanceRecord[];
  students: StudentRecord[];
  context: CrossSourceContext;
}

export interface CrossSourceReviewReport {
  analysis: MatchAnalysisResult;
  allEvents: NormalizedCrossSourceEvent[];
  linkedEvidence: { original: NormalizedCrossSourceEvent; copy: NormalizedCrossSourceEvent }[];
  stats: {
    totalAnalyzed: number;
    duplicateSubmissionsCount: number;
    exactMatchesCount: number;
    potentialMissingTimeCount: number;
    conflictMatchesCount: number;
    insufficientDataCount: number;
    independentCount: number;
  };
}

export function aggregateAndAnalyzeCrossSourceData(input: AggregateCrossSourceInput): CrossSourceReviewReport {
  const c = input.context;
  const hasValidScope = c && typeof c.ownerUid === 'string' && c.ownerUid.trim() !== '' &&
                        typeof c.workspaceId === 'string' && c.workspaceId.trim() !== '' &&
                        typeof c.classId === 'string' && c.classId.trim() !== '' &&
                        typeof c.academicYearId === 'string' && c.academicYearId.trim() !== '';
  if (!hasValidScope) {
    return {
      analysis: {
        totalEvents: 0,
        comparisons: [],
        duplicateGroups: [],
        potentialConflictGroups: [],
        independentEvents: [],
        insufficientDataEvents: [],
      },
      allEvents: [],
      linkedEvidence: [],
      stats: {
        totalAnalyzed: 0,
        duplicateSubmissionsCount: 0,
        exactMatchesCount: 0,
        potentialMissingTimeCount: 0,
        conflictMatchesCount: 0,
        insufficientDataCount: 0,
        independentCount: 0,
      },
    };
  }

  const roster: StudentLookupRecord[] = (input.students || []).map(s => ({
    id: s.id,
    code: s.code || '',
    fullName: s.fullName || '',
    team: Number(s.team || 0),
  }));

  const events: NormalizedCrossSourceEvent[] = [];

  // 1. Normalize flexible emulation records (Team Leader - Thi đua 360)
  for (const rec of input.flexibleRecords || []) {
    if (!rec) continue;
    try {
      const ev = normalizeTeamLeaderRecordToEvent(rec, roster, input.context);
      if (ev) events.push(ev);
    } catch (e) {
      console.error('Error normalizing flexible record:', e);
    }
  }

  // 2. Normalize tickets (Class Monitor attendance & Labor Deputy hygiene)
  for (const rec of input.tickets || []) {
    if (!rec) continue;
    try {
      if (rec.type === 'diem_danh' || rec.type === 'ne_nep' || rec.attendanceDetails) {
        const evs = normalizeClassMonitorRecordToEvents(rec, roster, input.context);
        events.push(...evs);
      }
      if (rec.type === 'kiem_tra_ve_sinh' || rec.hygieneData) {
        const evs = normalizeLaborDeputyRecordToEvents(rec, roster, input.context);
        events.push(...evs);
      }
    } catch (e) {
      console.error('Error normalizing ticket:', e);
    }
  }

  // 3. Normalize official attendance ledger records
  for (const rec of input.attendanceRecords || []) {
    if (!rec) continue;
    try {
      const evs = normalizeClassMonitorRecordToEvents(rec, roster, input.context);
      events.push(...evs);
    } catch (e) {
      console.error('Error normalizing attendance record:', e);
    }
  }

  // 4. Run match analysis
  // An explicit link is evidence only when the original approved ticket and
  // ledger row agree. Preserve every row; exclude verified copies from matching.
  const linkedEvidence: CrossSourceReviewReport['linkedEvidence'] = [];
  const copies = new Set<NormalizedCrossSourceEvent>();
  for (const ledger of events.filter(e => e.sourceCollection === 'attendance')) {
    if (!ledger.sourceTicketId || ledger.needsReconciliation || ledger.session === 'unknown') continue;
    const candidates = events.filter(e => e.sourceCollection === 'tickets' && e.eventDomain === 'attendance' && e.sourceRecordId === ledger.sourceTicketId && e.studentId === ledger.studentId && e.studentCode === ledger.studentCode);
    const original = candidates.length === 1 ? candidates[0] : undefined;
    if (original && original.sourceStatus === 'approved' && !original.needsReconciliation && original.candidateKey && ledger.candidateKey && original.candidateKey === ledger.candidateKey && original.eventCategoryKey === ledger.eventCategoryKey && original.teamId === ledger.teamId) {
      linkedEvidence.push({original, copy: ledger}); copies.add(ledger);
    } else {
      ledger.needsReconciliation = true;
      ledger.reconciliationNote = [ledger.reconciliationNote, 'Liên kết phiếu gốc chưa xác minh hoặc dữ liệu không khớp'].filter(Boolean).join('; ');
    }
  }
  const analysis = analyzeCrossSourceEvents(events.filter(e => !copies.has(e)));

  let duplicateSubmissionsCount = 0;
  let exactMatchesCount = 0;
  let potentialMissingTimeCount = 0;
  let conflictMatchesCount = 0;

  for (const comp of analysis.comparisons) {
    if (comp.status === 'duplicate_submission') duplicateSubmissionsCount++;
    else if (comp.status === 'exact_match') exactMatchesCount++;
    else if (comp.status === 'potential_match_missing_time') potentialMissingTimeCount++;
    else if (comp.status === 'conflict_match') conflictMatchesCount++;
  }

  return {
    analysis,
    allEvents: events,
    linkedEvidence,
    stats: {
      totalAnalyzed: events.length,
      duplicateSubmissionsCount,
      exactMatchesCount,
      potentialMissingTimeCount,
      conflictMatchesCount,
      insufficientDataCount: analysis.insufficientDataEvents.length,
      independentCount: analysis.independentEvents.length,
    },
  };
}


// Pure presentation selectors: count pairs only from actual pair recommendations,
// never mark an incident independent merely because it differs from another pupil.
export function crossSourceLabel(e: NormalizedCrossSourceEvent): string {
  if (e.sourceCollection === 'attendance') return 'Sổ điểm danh chính thức';
  if (e.sourceRole === 'gvcn') return 'GVCN (người thực hiện)';
  if (e.sourceRole === 'lop_truong') return 'Lớp trưởng';
  if (e.sourceRole === 'lop_pho_lao_dong') return 'Phó lao động';
  if (/^to_truong_[1-9][0-9]*$/.test(e.sourceRole)) return 'Tổ trưởng Tổ ' + e.sourceRole.split('_').pop();
  return 'Nguồn chưa xác định';
}
export interface CrossSourceFilters { week: string; date: string; team: string; source: string; status: string }
export function selectCrossSourceReview(report: CrossSourceReviewReport, f: CrossSourceFilters) {
  const statuses = new Map<NormalizedCrossSourceEvent, Set<string>>();
  const add = (e: NormalizedCrossSourceEvent, s: string) => { const set = statuses.get(e) || new Set<string>(); set.add(s); statuses.set(e,set); };
  const pairGroups = report.analysis.potentialConflictGroups.map(group => ({group, comparison: compareTwoCrossSourceEvents(group[0],group[1])}));
  for (const {group, comparison} of pairGroups) for (const e of group) add(e, comparison.status);
  for (const group of report.analysis.duplicateGroups) for (const e of group) add(e,'duplicate_submission');
  for (const e of report.analysis.independentEvents) if (!e.needsReconciliation) add(e,'independent');
  for (const e of report.analysis.insufficientDataEvents) add(e,'insufficient_data');
  for (const e of report.allEvents) if(e.needsReconciliation) add(e,'needs_reconciliation');
  for (const {original,copy} of report.linkedEvidence) {
    add(original,'linked_evidence'); add(copy,'linked_evidence');
    for (const s of statuses.get(original) || []) if(s !== 'independent') add(copy,s);
  }
  const sourceMatches = (e: NormalizedCrossSourceEvent) => f.source === 'all' ||
    (f.source === 'team_leader' ? /^to_truong_[1-9][0-9]*$/.test(e.sourceRole) : f.source === 'attendance' ? e.sourceCollection === 'attendance' : f.source === 'unknown' ? crossSourceLabel(e) === 'Nguồn chưa xác định' : e.sourceRole === f.source);
  const basic = (e: NormalizedCrossSourceEvent) => {
    const week = f.week.match(/^(?:Tuần\s+)?(\d+)$/i)?.[1];
    const label = e.weekLabel?.match(/^(?:Tuần\s+)?(\d+)$/i)?.[1];
    if (f.week !== 'all' && !(week ? (Number(week) === e.weekNumber || (e.weekNumber == null && Number(week) === Number(label))) : e.weekLabel === f.week)) return false;
    return (!f.date || e.eventDate === f.date) && (f.team === 'all' || String(e.teamId) === f.team) && sourceMatches(e);
  };
  const basicWithEvidence = (e: NormalizedCrossSourceEvent) => basic(e) || report.linkedEvidence.some(l => l.original === e && basic(l.copy));
  const eligible = (e: NormalizedCrossSourceEvent) => f.status === 'all' || statuses.get(e)?.has(f.status) === true;
  const pairs = pairGroups.filter(({group,comparison}) => group.some(basicWithEvidence) && (f.status === 'all' || comparison.status === f.status || (f.status === 'needs_reconciliation' && group.some(e => basicWithEvidence(e) && e.needsReconciliation))));
  const duplicateGroups = report.analysis.duplicateGroups.filter(g => g.some(basicWithEvidence) && (f.status === 'all' || f.status === 'duplicate_submission'));
  const selected = new Set(report.allEvents.filter(e => basic(e) && eligible(e)));
  for (const {group} of pairs) for (const e of group) selected.add(e);
  for (const group of duplicateGroups) for (const e of group) selected.add(e);
  for (const {original,copy} of report.linkedEvidence) if(selected.has(original) || selected.has(copy)) { selected.add(original); selected.add(copy); }
  const filteredEvents = report.allEvents.filter(e => selected.has(e));
  return { statuses, pairs, duplicateGroups, filteredEvents, stats: {
    totalAnalyzed: filteredEvents.length,
    duplicateSubmissionsCount: duplicateGroups.length,
    exactMatchesCount: pairs.filter(p => p.comparison.status === 'exact_match').length,
    potentialMissingTimeCount: pairs.filter(p => p.comparison.status === 'potential_match_missing_time').length,
    conflictMatchesCount: pairs.filter(p => p.comparison.status === 'conflict_match').length,
    insufficientDataCount: filteredEvents.filter(e => statuses.get(e)?.has('insufficient_data')).length,
  }};
}

import test from 'node:test';
import assert from 'node:assert';
import {
  normalizeTeamLeaderRecordToEvent,
  normalizeClassMonitorRecordToEvents,
  normalizeLaborDeputyRecordToEvents,
  type StudentLookupRecord,
} from '../src/utils/crossSourceNormalizer';
import { compareTwoCrossSourceEvents, analyzeCrossSourceEvents } from '../src/utils/crossSourceMatcher';

const roster: StudentLookupRecord[] = [
  { id: 'S1', code: 'HS01', fullName: 'Nguyễn Văn An', team: 1 },
  { id: 'S2', code: 'HS02', fullName: 'Trần Thị Bình', team: 2 },
  { id: 'S3', code: 'HS03', fullName: 'Lê Hoàng Cường', team: 3 },
];

const context = { ownerUid: 'u1', workspaceId: '12D6', classId: '12D6', academicYearId: '2026-2027' };

test('1. Duplicate submission of same source event ID', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e1);
  assert.strictEqual(comparison.status, 'duplicate_submission');
  assert.strictEqual(comparison.recommendation, 'duplicate_to_ignore');
});

test('2. Class Monitor and Team Leader exact match on lateness in same session', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const cmEvents = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'late' }] }, roster, context);
  const comparison = compareTwoCrossSourceEvents(tl, cmEvents[0]);
  assert.strictEqual(comparison.status, 'exact_match');
  assert.strictEqual(comparison.recommendation, 'link_recommended');
});

test('3. Labor Deputy and Team Leader cleaning omission exact match', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Không trực nhật', status: 'approved' }, roster, context);
  const ldEvents = normalizeLaborDeputyRecordToEvents({ id: 'l1', date: '2026-12-13', status: 'approved', hygieneData: { sessionLabel: 'Sáng', evaluations: { 'Trần Thị Bình': 'Chưa hoàn thành' } } }, roster, context);
  const comparison = compareTwoCrossSourceEvents(tl, ldEvents[0]);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
});

test('4. Different students produce independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('5. Different classes or workspaces produce independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, { ...context, classId: '12D7' });
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('6. Different event dates produce independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-14', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('7. Different event domains produce independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'speaking', originalContent: 'Phát biểu', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('8. Explicit session conflict produces independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Chiều', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('9. Explicit period conflict produces independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 3', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('10. Explicit duty shift conflict produces independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', dutyShiftId: 'shift-A', eventType: 'common_violation', originalContent: 'Không trực', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', dutyShiftId: 'shift-B', eventType: 'common_violation', originalContent: 'Không trực', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('11. Conflict match between excused absence and unexcused absence', () => {
  const exc = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'excused_absence', originalContent: 'Vắng CP', status: 'approved' }, roster, context);
  const unex = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(exc, unex);
  assert.strictEqual(comparison.status, 'conflict_match');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('12. Potential match due to missing time precision', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const modifiedE2 = { ...e2, candidateKey: '', timePrecision: 'date_only' as const };
  const comparison = compareTwoCrossSourceEvents(e1, modifiedE2);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('13. Insufficient data due to missing event date', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventType: 'common_violation', originalContent: 'Vi phạm', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Vi phạm', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'insufficient_data');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('14. Insufficient data due to student reconciliation flag', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'INVALID', studentCode: '', studentName: 'Học sinh lạ', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Vi phạm', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Vi phạm', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'insufficient_data');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('15. Analyze batch events produces comprehensive summary', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const analysis = analyzeCrossSourceEvents([e1, e2]);
  assert.strictEqual(analysis.totalEvents, 2);
  assert.strictEqual(analysis.comparisons.length, 1);
  assert.strictEqual(analysis.comparisons[0].status, 'independent');
});

test('16. Simultaneous submissions from Team Leader and Class Monitor matched', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Vắng không phép', status: 'approved' }, roster, context);
  const cm = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'unexcused' }] }, roster, context)[0];
  const comparison = compareTwoCrossSourceEvents(tl, cm);
  assert.strictEqual(comparison.status, 'exact_match');
  assert.strictEqual(comparison.recommendation, 'link_recommended');
});

test('17. Labor Deputy cleaning vs Class Monitor attendance separation is independent', () => {
  const ld = normalizeLaborDeputyRecordToEvents({ id: 'l1', date: '2026-12-13', status: 'approved', hygieneData: { sessionLabel: 'Sáng', evaluations: { 'Nguyễn Văn An': 'Vắng không phép' } } }, roster, context)[0];
  const cm = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'unexcused' }] }, roster, context)[0];
  const comparison = compareTwoCrossSourceEvents(ld, cm);
  assert.strictEqual(comparison.status, 'independent');
});

test('18. Academic speaking event does not match violation event', () => {
  const spk = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'speaking', originalContent: 'Phát biểu', status: 'approved' }, roster, context);
  const vio = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(spk, vio);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('19. Unverified absence conflict with unexcused absence', () => {
  const unv = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng chưa xác minh', status: 'approved' }, roster, context);
  const unex = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng không phép', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(unv, unex);
  assert.strictEqual(comparison.status, 'conflict_match');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('20. Different academic years produce independent match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, { ...context, academicYearId: '2027-2028' });
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('21. Approved vs pending records compared successfully without crashing', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'pending' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'exact_match');
  assert.strictEqual(comparison.recommendation, 'link_recommended');
});

test('22. Same student different sessions on same day are independent', () => {
  const s1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const s2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Chiều', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(s1, s2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('23. Same student different periods on same day are independent', () => {
  const p1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 2', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const p2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 4', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(p1, p2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('24. Match analysis with multiple events handles list properly', () => {
  const events = [
    normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context),
    normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved' }, roster, context),
    normalizeTeamLeaderRecordToEvent({ id: 'f3', studentId: 'S3', studentCode: 'HS03', eventDate: '2026-12-13', session: 'Sáng', eventType: 'speaking', originalContent: 'Phát biểu', status: 'approved' }, roster, context),
  ];
  const result = analyzeCrossSourceEvents(events);
  assert.strictEqual(result.totalEvents, 3);
  assert.strictEqual(result.comparisons.length, 3);
});

test('25. Team Leader absence vs Class Monitor lateness domain separation is independent', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng không phép', status: 'approved' }, roster, context);
  const cm = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'late' }] }, roster, context)[0];
  const comparison = compareTwoCrossSourceEvents(tl, cm);
  assert.strictEqual(comparison.status, 'independent');
});

// --- CROSS-FAST-02A.2 SPECIFIC REGRESSION TESTS ---

test('26. Rejected record is ignored and does not participate in matching', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'rejected' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
});

test('27. Cancelled record is ignored and does not participate in matching', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'cancelled' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
});

test('28. Record lacking period vs record with explicit Period 1 classified as potential_match_missing_time', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context); // lacks period
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context); // has Period 1
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
});

test('29. Anti-chain grouping: Period 1 and Period 2 do not group together in potential conflict groups', () => {
  const eA = normalizeTeamLeaderRecordToEvent({ id: 'fA', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context); // lacks period
  const eB = normalizeTeamLeaderRecordToEvent({ id: 'fB', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context); // Period 1
  const eC = normalizeTeamLeaderRecordToEvent({ id: 'fC', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', subjectOrPeriod: 'Tiết 2', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context); // Period 2
  const analysis = analyzeCrossSourceEvents([eA, eB, eC]);
  for (const group of analysis.potentialConflictGroups) {
    const hasB = group.some(x => x.sourceRecordId === 'fB');
    const hasC = group.some(x => x.sourceRecordId === 'fC');
    assert.strictEqual(hasB && hasC, false);
  }
});

test('30. duplicateGroups only contains groups with >= 2 elements representing duplicate submissions', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const analysis = analyzeCrossSourceEvents([e1]);
  assert.strictEqual(analysis.duplicateGroups.length, 0);
});

// Restored ZIP69 regression coverage (one obsolete expectation corrected).
test('31. Rejected record is ignored and treated as independent/separate', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'rejected' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('32. Cancelled record is ignored and treated as independent/separate', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'cancelled' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('33. Two different violations for same student on same day are not grouped as duplicates', () => {
  const v1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Nói chuyện riêng', status: 'approved' }, roster, context);
  const v2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Không thuộc bài', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(v1, v2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('34. DuplicateGroups and PotentialConflictGroups populated accurately in analysis', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const cm = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'late' }] }, roster, context)[0];
  const analysis = analyzeCrossSourceEvents([tl, cm]);
  assert.strictEqual(analysis.duplicateGroups.length > 0 || analysis.potentialConflictGroups.length > 0, true);
});

test('35. IndependentEvents contains only truly independent events', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'approved' }, roster, context);
  const analysis = analyzeCrossSourceEvents([e1, e2]);
  assert.strictEqual(analysis.independentEvents.length, 2);
});

test('36. Attendance status conflict between excused and unexcused requires teacher verification', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'excused_absence', originalContent: 'Vắng CP', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'conflict_match');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('37. Different workspace ID prevents cross-workspace matching', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, { ...context, workspaceId: '12D7' });
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('38. Different owner UID prevents cross-owner matching', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, { ...context, ownerUid: 'u2' });
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
  assert.strictEqual(comparison.recommendation, 'separate');
});

test('39. Missing student ID flags insufficient data', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: '', studentCode: '', studentName: 'Unknown', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'insufficient_data');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('40. CandidateKey alone without time precision does not result in exact_match', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'unknown', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.notStrictEqual(comparison.status, 'exact_match');
});

test('41. Multiple records same student same day different content are independent', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Nói chuyện riêng', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'speaking', originalContent: 'Phát biểu tốt', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'independent');
});

test('42. Labor deputy cleaning and team leader cleaning without shift is potential', () => {
  const ld = normalizeLaborDeputyRecordToEvents({ id: 'l1', date: '2026-12-13', status: 'approved', hygieneData: { sessionLabel: 'Sáng', evaluations: { 'Nguyễn Văn An': 'Chưa hoàn thành' } } }, roster, context)[0];
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Không trực nhật', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(ld, tl);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
});

test('43. Unverified absence vs unexcused absence produces conflict match', () => {
  const unv = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng chưa xác minh', status: 'approved' }, roster, context);
  const unex = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng không phép', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(unv, unex);
  assert.strictEqual(comparison.status, 'conflict_match');
});

test('44. Insufficient data events collected properly in analysis result', () => {
  const bad = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: '', studentCode: '', eventDate: '', eventType: 'common_violation', originalContent: 'Test', status: 'approved' }, roster, context);
  const good = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const analysis = analyzeCrossSourceEvents([bad, good]);
  assert.strictEqual(analysis.insufficientDataEvents.length, 1);
});

test('45. Duplicate submission test between exact same source event ID', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e1);
  assert.strictEqual(comparison.status, 'duplicate_submission');
  assert.strictEqual(comparison.recommendation, 'duplicate_to_ignore');
});

// Additional adversarial regression cases from independent ZIP70 review.
const probe = (id:string, extra:Record<string,unknown>={}) => normalizeTeamLeaderRecordToEvent({id,studentId:'S1',studentCode:'HS01',eventDate:'2026-12-13',session:'Sáng',subjectOrPeriod:'Tiết 1',eventType:'common_violation',originalContent:'Đi muộn',status:'pending',...extra},roster,context);

test('46. Repeated identical source snapshots appear in duplicateGroups',()=>{
 const a=probe('repeat'); const r=analyzeCrossSourceEvents([a,{...a},{...a}]);
 assert.equal(r.duplicateGroups.length,1); assert.equal(r.duplicateGroups[0].length,3); assert.equal(r.independentEvents.length,0);
});
test('47. Same source ID across scopes is never a duplicate',()=>{
 const a=probe('repeat'); const b={...a,workspaceId:'OTHER'};
 assert.equal(compareTwoCrossSourceEvents(a,b).status,'independent'); assert.equal(analyzeCrossSourceEvents([a,b]).duplicateGroups.length,0);
});
test('48. Inactive repeated snapshot never becomes a duplicate or active independent record',()=>{
 const a=probe('dead',{status:'cancelled'}); const r=analyzeCrossSourceEvents([a,{...a}]);
 assert.equal(r.duplicateGroups.length,0); assert.equal(r.potentialConflictGroups.length,0); assert.equal(r.independentEvents.length,0);
});
test('49. Same source ID with changed status or student requires reconciliation',()=>{
 const a=probe('repeat'); for(const b of [{...a,sourceStatus:'approved'}, {...a,studentId:'S2',studentCode:'HS02'}]) {
  assert.equal(compareTwoCrossSourceEvents(a,b).status,'insufficient_data'); assert.equal(analyzeCrossSourceEvents([a,b]).insufficientDataEvents.length,2);
 }
});
test('50. Unknown session does not connect morning and afternoon',()=>{
 const a=probe('A',{session:'',subjectOrPeriod:'Tiết 1'}), b=probe('B'), c=probe('C',{session:'Chiều'});
 for(const order of [[a,b,c],[b,a,c],[c,b,a]]) {const r=analyzeCrossSourceEvents(order); assert.equal(r.potentialConflictGroups.length,2); for(const g of r.potentialConflictGroups) assert.equal(g.some(x=>x.sourceRecordId==='B')&&g.some(x=>x.sourceRecordId==='C'),false);}
});
test('51. Unknown shift does not connect different duty shifts',()=>{
 const cleaning=(id:string,shift:string)=>probe(id,{originalContent:'Không trực nhật',subjectOrPeriod:'',dutyShiftId:shift});
 const a=cleaning('A',''),b=cleaning('B','shift1'),c=cleaning('C','shift2'); const r=analyzeCrossSourceEvents([a,b,c]);
 assert.equal(r.potentialConflictGroups.length,2); assert.ok(r.potentialConflictGroups.every(g=>g.length===2&&g.some(x=>x.sourceRecordId==='A')));
});
test('52. Same duty shift and session can be exact, missing shift requires review',()=>{
 const a=probe('A',{originalContent:'Không trực nhật',subjectOrPeriod:'',dutyShiftId:'s1'}), b=probe('B',{originalContent:'Không trực nhật',subjectOrPeriod:'',dutyShiftId:'s1'}), c=probe('C',{originalContent:'Không trực nhật',subjectOrPeriod:'',dutyShiftId:''});
 assert.equal(compareTwoCrossSourceEvents(a,b).status,'exact_match'); assert.equal(compareTwoCrossSourceEvents(a,c).status,'potential_match_missing_time');
});
test('53. Invalid source record ID and unresolved student cannot be duplicate',()=>{
 const a=probe(''); assert.equal(compareTwoCrossSourceEvents(a,a).status,'insufficient_data'); assert.equal(analyzeCrossSourceEvents([a,a]).duplicateGroups.length,0);
 const b=probe('bad',{studentId:'INVALID'}); assert.equal(compareTwoCrossSourceEvents(b,b).status,'insufficient_data');
});
test('54. Same source record with different source items is not a duplicate submission',()=>{
 const a=probe('A');const b={...a,sourceEventId:a.sourceEventId+'item2',sourceItemId:'item2'};
 assert.equal(compareTwoCrossSourceEvents(a,b).status,'exact_match'); assert.equal(analyzeCrossSourceEvents([a,b]).duplicateGroups.length,0);
});
test('55. Incomplete period still cannot merge two known periods, regardless of order',()=>{
 const a=probe('A',{subjectOrPeriod:''}),b=probe('B'),c=probe('C',{subjectOrPeriod:'Tiết 2'});
 for(const order of [[a,b,c],[b,a,c],[c,b,a]]) {const r=analyzeCrossSourceEvents(order); assert.equal(r.potentialConflictGroups.length,2); assert.ok(r.potentialConflictGroups.every(g=>g.length===2&&g.some(x=>x.sourceRecordId==='A')));}
});

test('56. Legacy scenario 2: missing detailed time requires review', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const cmEvents = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'late' }] }, roster, context);
  const comparison = compareTwoCrossSourceEvents(tl, cmEvents[0]);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('57. Legacy scenario 3: missing detailed time requires review', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S2', studentCode: 'HS02', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Không trực nhật', status: 'approved' }, roster, context);
  const ldEvents = normalizeLaborDeputyRecordToEvents({ id: 'l1', date: '2026-12-13', status: 'approved', hygieneData: { sessionLabel: 'Sáng', evaluations: { 'Trần Thị Bình': 'Chưa hoàn thành' } } }, roster, context);
  const comparison = compareTwoCrossSourceEvents(tl, ldEvents[0]);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('58. Legacy scenario 16: missing detailed time requires review', () => {
  const tl = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Vắng không phép', status: 'approved' }, roster, context);
  const cm = normalizeClassMonitorRecordToEvents({ id: 't1', date: '2026-12-13', session: 'Sáng', status: 'approved', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'unexcused' }] }, roster, context)[0];
  const comparison = compareTwoCrossSourceEvents(tl, cm);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

test('59. Legacy scenario 21: missing detailed time requires review', () => {
  const e1 = normalizeTeamLeaderRecordToEvent({ id: 'f1', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'approved' }, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent({ id: 'f2', studentId: 'S1', studentCode: 'HS01', eventDate: '2026-12-13', session: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'pending' }, roster, context);
  const comparison = compareTwoCrossSourceEvents(e1, e2);
  assert.strictEqual(comparison.status, 'potential_match_missing_time');
  assert.strictEqual(comparison.recommendation, 'teacher_verification_required');
});

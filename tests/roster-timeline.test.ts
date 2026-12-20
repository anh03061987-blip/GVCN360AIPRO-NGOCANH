/**
 * Comprehensive Test Suite for ROSTER-TIMELINE (ROSTER-FAST-01)
 * Tests at least 25+ scenarios including active roster by date, class size, team grouping,
 * week intersection, study intervals, and anomaly detection.
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  assessRosterAtDate,
  isValidDateString,
  compareDates,
  getActiveStudentsAtDate,
  getClassSizeAtDate,
  getStudentsPerTeamAtDate,
  getStudentsIntersectingWeek,
  getStudentStudyIntervals,
  detectRosterAnomalies,
  type StudentProfile,
  type RosterEvent,
  type RosterTimelineContext,
} from '../src/utils/rosterTimeline';
import {
  convertStudentRecordToProfile,
  validateBaselineConfirmation,
  validatePreviewEvent,
  rosterBaselineKey,
  getPreviewRows,
  pendingArrivalProfiles,
} from '../src/utils/rosterPreviewHelper';

const context: RosterTimelineContext = {
  workspaceId: 'workspace_test_cls',
  academicYearId: '2026-2027',
  academicYearStart: '2026-09-07',
  academicYearEnd: '2027-05-31',
};

// Generate 46 mock students for base tests
const baseProfiles: StudentProfile[] = Array.from({ length: 46 }, (_, i) => ({
  id: `S${i + 1}`,
  code: `HS${String(i + 1).padStart(2, '0')}`,
  fullName: `Học Sinh ${i + 1}`,
  initialTeam: (i % 4) + 1,
  initialStatus: 'enrolled',
  workspaceId: 'workspace_test_cls',
  academicYearId: '2026-2027',
}));

test('1. isValidDateString validates YYYY-MM-DD correctly', () => {
  assert.strictEqual(isValidDateString('2026-09-07'), true);
  assert.strictEqual(isValidDateString('2026-02-28'), true);
  assert.strictEqual(isValidDateString('2026-02-31'), false); // Invalid calendar date
  assert.strictEqual(isValidDateString('2026/09/07'), false);
  assert.strictEqual(isValidDateString('not-a-date'), false);
  assert.strictEqual(isValidDateString(''), false);
});

test('2. compareDates compares dates correctly', () => {
  assert.strictEqual(compareDates('2026-09-07', '2026-11-21') < 0, true);
  assert.strictEqual(compareDates('2026-11-21', '2026-09-07') > 0, true);
  assert.strictEqual(compareDates('2026-09-07', '2026-09-07'), 0);
});

test('3. Start date 07/09/2026 has exactly 46 students', () => {
  const sizeInfo = getClassSizeAtDate(baseProfiles, [], '2026-09-07', context);
  assert.strictEqual(sizeInfo.initialSize, 46);
  assert.strictEqual(sizeInfo.currentSize, 46);
  assert.strictEqual(sizeInfo.activeStudents.length, 46);
});

test('4. Through 20/11/2026 still 46 students (no events)', () => {
  const sizeInfo = getClassSizeAtDate(baseProfiles, [], '2026-11-20', context);
  assert.strictEqual(sizeInfo.currentSize, 46);
});

test('5. From 21/11/2026 size becomes 45 when student S46 leaves on 2026-11-21', () => {
  const events: RosterEvent[] = [
    {
      id: 'e1',
      studentId: 'S46',
      studentCode: 'HS46',
      eventType: 'transferred_out',
      effectiveDate: '2026-11-21',
      reason: 'Chuyển trường theo gia đình',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const beforeLeave = getClassSizeAtDate(baseProfiles, events, '2026-11-20', context);
  assert.strictEqual(beforeLeave.currentSize, 46);

  const afterLeave = getClassSizeAtDate(baseProfiles, events, '2026-11-21', context);
  assert.strictEqual(afterLeave.currentSize, 45);
});

test('6. Preserve profile of student who left (S46 is still in baseProfiles)', () => {
  const studentS46 = baseProfiles.find(p => p.id === 'S46');
  assert.notStrictEqual(studentS46, undefined);
  assert.strictEqual(studentS46?.fullName, 'Học Sinh 46');
  assert.strictEqual(studentS46?.code, 'HS46');
});

test('7. Team change mid-week updates team assignment correctly', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_team',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'team_changed',
      effectiveDate: '2026-10-10',
      newTeam: 3,
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const teamsBefore = getStudentsPerTeamAtDate(baseProfiles, events, '2026-10-09', context);
  const teamOfS1Before = Object.entries(teamsBefore).find(([t, list]) => list.some(s => s.id === 'S1'))?.[0];
  assert.strictEqual(Number(teamOfS1Before), 1); // initial team for S1 is (0%4)+1 = 1

  const teamsAfter = getStudentsPerTeamAtDate(baseProfiles, events, '2026-10-11', context);
  const teamOfS1After = Object.entries(teamsAfter).find(([t, list]) => list.some(s => s.id === 'S1'))?.[0];
  assert.strictEqual(Number(teamOfS1After), 3);
});

test('8. Transfer in mid-year adds new student to active roster', () => {
  const newStudent: StudentProfile = {
    id: 'S_NEW',
    code: 'HS99',
    fullName: 'Học Sinh Mới',
    initialTeam: 2,
    initialStatus: 'transferred_in',
    workspaceId: 'workspace_test_cls',
    academicYearId: '2026-2027',
  };
  const profilesWithNew = [...baseProfiles, newStudent];
  const events: RosterEvent[] = [
    {
      id: 'e_in',
      studentId: 'S_NEW',
      studentCode: 'HS99',
      eventType: 'transferred_in',
      effectiveDate: '2026-10-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const sizeBefore = getClassSizeAtDate(profilesWithNew, events, '2026-09-25', context);
  assert.strictEqual(sizeBefore.currentSize, 46); // S_NEW not yet active

  const sizeAfter = getClassSizeAtDate(profilesWithNew, events, '2026-10-02', context);
  assert.strictEqual(sizeAfter.currentSize, 47); // S_NEW is active
});

test('9. Leave and return (dropout then returned later)', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_drop',
      studentId: 'S2',
      studentCode: 'HS02',
      eventType: 'dropped_out',
      effectiveDate: '2026-10-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
    {
      id: 'e_return',
      studentId: 'S2',
      studentCode: 'HS02',
      eventType: 'returned',
      effectiveDate: '2026-10-15',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-09-20', context).some(s => s.id === 'S2'), true);
  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-10-05', context).some(s => s.id === 'S2'), false);
  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-10-20', context).some(s => s.id === 'S2'), true);
});

test('10. Students intersecting a specific week', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_leave',
      studentId: 'S3',
      studentCode: 'HS03',
      eventType: 'transferred_out',
      effectiveDate: '2026-10-10',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  // Week after leave: 2026-10-12 to 2026-10-18
  const intersectingWeek = getStudentsIntersectingWeek(baseProfiles, events, '2026-10-12', '2026-10-18', context);
  assert.strictEqual(intersectingWeek.some(s => s.id === 'S3'), false); // S3 left before this week

  // Week including leave date: 2026-10-05 to 2026-10-11
  const intersectingWeek2 = getStudentsIntersectingWeek(baseProfiles, events, '2026-10-05', '2026-10-11', context);
  assert.strictEqual(intersectingWeek2.some(s => s.id === 'S3'), true); // S3 studied part of the week
});

test('11. Student study intervals calculation', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_out',
      studentId: 'S4',
      studentCode: 'HS04',
      eventType: 'transferred_out',
      effectiveDate: '2026-11-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const profile = baseProfiles.find(p => p.id === 'S4')!;
  const intervals = getStudentStudyIntervals(profile, events, context.academicYearStart, context.academicYearEnd);
  assert.strictEqual(intervals.length, 1);
  assert.strictEqual(intervals[0].startDate, '2026-09-07');
  assert.strictEqual(intervals[0].endDate, '2026-10-31'); // Ngày hiệu lực nghỉ không còn học
});

test('12. Detect anomaly: invalid date format in event', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_bad',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'transferred_out',
      effectiveDate: '2026-02-31', // invalid date
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(baseProfiles, events, context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'invalid_date'), true);
});

test('13. Detect anomaly: overlapping events (active student enrolled again)', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_enr',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'enrolled',
      effectiveDate: '2026-10-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(baseProfiles, events, context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'overlapping_events'), true);
});

test('14. Detect anomaly: leave before enroll (student inactive leaves again)', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_leave',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'transferred_out',
      effectiveDate: '2026-09-10',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
    {
      id: 'e_leave2',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'dropped_out',
      effectiveDate: '2026-09-15',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(baseProfiles, events, context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'leave_before_enroll'), true);
});

test('15. Detect anomaly: duplicate student identifier in profiles', () => {
  const duplicateProfiles: StudentProfile[] = [
    ...baseProfiles,
    {
      id: 'S1', // Duplicate ID
      code: 'HS999',
      fullName: 'Trùng ID',
      initialTeam: 1,
      initialStatus: 'enrolled',
    },
  ];

  const anomalies = detectRosterAnomalies(duplicateProfiles, [], context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'duplicate_identifier'), true);
});

test('16. Detect anomaly: scope mismatch between profile workspace and context', () => {
  const mismatchProfiles: StudentProfile[] = [
    {
      id: 'S_MIS',
      code: 'HS_MIS',
      fullName: 'Sai Phạm Vi',
      initialTeam: 1,
      initialStatus: 'enrolled',
      workspaceId: 'other_workspace',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(mismatchProfiles, [], context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'scope_mismatch'), true);
});

test('17. Detect anomaly: insufficient historical evidence (leave event without initial status or enrollment)', () => {
  const incompleteProfiles: StudentProfile[] = [
    {
      id: 'S_INC',
      code: 'HS_INC',
      fullName: 'Thiếu Lịch Sử',
      initialTeam: 1,
      // initialStatus missing / undefined
    },
  ];
  const events: RosterEvent[] = [
    {
      id: 'e_leave',
      studentId: 'S_INC',
      studentCode: 'HS_INC',
      eventType: 'transferred_out',
      effectiveDate: '2026-09-15',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(incompleteProfiles, events, context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'insufficient_evidence'), true);
});

test('18. Incomplete history without initial status does not default to enrolled', () => {
  const unconfirmedProfile: StudentProfile = {
    id: 'S_UNC',
    code: 'HS_UNC',
    fullName: 'Chưa Xác Nhận',
    initialTeam: 1,
    // initialStatus not set
  };

  const active = getActiveStudentsAtDate([unconfirmedProfile], [], '2026-09-07', context);
  assert.strictEqual(active.length, 0); // Not assumed active without evidence
});

test('19. No hardcoded class 12D6 in business logic (works with any workspaceId)', () => {
  const customContext: RosterTimelineContext = {
    workspaceId: 'class_10A1',
    academicYearId: '2026-2027',
    academicYearStart: '2026-09-07',
    academicYearEnd: '2027-05-31',
  };
  const customProfiles: StudentProfile[] = [
    {
      id: 'A1',
      code: '10A1_01',
      fullName: 'Học Sinh 10A1',
      initialTeam: 1,
      initialStatus: 'enrolled',
      workspaceId: 'class_10A1',
      academicYearId: '2026-2027',
    },
  ];

  const active = getActiveStudentsAtDate(customProfiles, [], '2026-09-07', customContext);
  assert.strictEqual(active.length, 1);
  assert.strictEqual(active[0].fullName, 'Học Sinh 10A1');
});

test('20. Event date outside academic year range triggers invalid date anomaly', () => {
  const events: RosterEvent[] = [
    {
      id: 'e_out_range',
      studentId: 'S1',
      studentCode: 'HS01',
      eventType: 'transferred_out',
      effectiveDate: '2026-07-01', // Before academic year start
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const anomalies = detectRosterAnomalies(baseProfiles, events, context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'invalid_date'), true);
});

test('21. Multiple consecutive events (leave then return then leave again)', () => {
  const events: RosterEvent[] = [
    {
      id: 'e1',
      studentId: 'S5',
      studentCode: 'HS05',
      eventType: 'transferred_out',
      effectiveDate: '2026-10-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
    {
      id: 'e2',
      studentId: 'S5',
      studentCode: 'HS05',
      eventType: 'returned',
      effectiveDate: '2026-10-10',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
    {
      id: 'e3',
      studentId: 'S5',
      studentCode: 'HS05',
      eventType: 'dropped_out',
      effectiveDate: '2026-11-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-09-10', context).some(s => s.id === 'S5'), true);
  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-10-05', context).some(s => s.id === 'S5'), false);
  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-10-20', context).some(s => s.id === 'S5'), true);
  assert.strictEqual(getActiveStudentsAtDate(baseProfiles, events, '2026-11-10', context).some(s => s.id === 'S5'), false);
});

test('22. Missing required fields in profile anomaly detection', () => {
  const invalidProfile: StudentProfile = {
    id: '',
    code: '',
    fullName: '',
  };

  const anomalies = detectRosterAnomalies([invalidProfile], [], context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'missing_required_fields'), true);
});

test('23. Students grouped by team correctly at various dates with team change events', () => {
  const events: RosterEvent[] = [
    {
      id: 'et1',
      studentId: 'S1', // Initial team 1
      studentCode: 'HS01',
      eventType: 'team_changed',
      effectiveDate: '2026-10-01',
      newTeam: 4,
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const teamsAtOct2 = getStudentsPerTeamAtDate(baseProfiles, events, '2026-10-02', context);
  assert.strictEqual(teamsAtOct2[4]?.some(s => s.id === 'S1'), true);
  assert.strictEqual(teamsAtOct2[1]?.some(s => s.id === 'S1'), false);
});

test('24. Study intervals handle multiple active segments correctly', () => {
  const events: RosterEvent[] = [
    {
      id: 'e1',
      studentId: 'S6',
      studentCode: 'HS06',
      eventType: 'transferred_out',
      effectiveDate: '2026-10-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
    {
      id: 'e2',
      studentId: 'S6',
      studentCode: 'HS06',
      eventType: 'returned',
      effectiveDate: '2026-11-01',
      workspaceId: 'workspace_test_cls',
      academicYearId: '2026-2027',
    },
  ];

  const profile = baseProfiles.find(p => p.id === 'S6')!;
  const intervals = getStudentStudyIntervals(profile, events, context.academicYearStart, context.academicYearEnd);
  assert.strictEqual(intervals.length, 2);
  assert.strictEqual(intervals[0].startDate, '2026-09-07');
  assert.strictEqual(intervals[0].endDate, '2026-09-30'); // Ngày hiệu lực nghỉ không còn học
  assert.strictEqual(intervals[1].startDate, '2026-11-01');
  assert.strictEqual(intervals[1].endDate, '2027-05-31');
});

test('25. Duplicate student code in profiles anomaly detection', () => {
  const duplicateCodes: StudentProfile[] = [
    ...baseProfiles,
    {
      id: 'S_UNIQUE',
      code: 'HS01', // Duplicate code with S1
      fullName: 'Trùng Mã',
      initialTeam: 1,
      initialStatus: 'enrolled',
    },
  ];

  const anomalies = detectRosterAnomalies(duplicateCodes, [], context.academicYearStart, context.academicYearEnd, context);
  assert.strictEqual(anomalies.some(a => a.anomalyType === 'duplicate_identifier'), true);
});

test('26. Convert StudentRecord to StudentProfile correctly', () => {
  const sampleRecord = { id: 'SR1', code: 'HS01', fullName: 'Nguyễn Văn A', team: 2 };
  const profile = convertStudentRecordToProfile(sampleRecord as any, 'workspace_test_cls', '2026-2027');
  assert.strictEqual(profile.id, 'SR1');
  assert.strictEqual(profile.code, 'HS01');
  assert.strictEqual(profile.initialTeam, 2);
  // Conversion is not a confirmation of historical enrollment.
  assert.strictEqual(profile.initialStatus, 'unknown');
});

test('27. Baseline confirmation validation and scope check', () => {
  const validCheck = validateBaselineConfirmation(baseProfiles, '2026-09-07', '2027-05-31', 'workspace_test_cls', '2026-2027');
  assert.strictEqual(validCheck.valid, true);

  const invalidCheck = validateBaselineConfirmation([], '2026-02-30', '2027-05-31', '', '');
  assert.strictEqual(invalidCheck.valid, false);
  assert.strictEqual(invalidCheck.errors.length > 0, true);
});

test('28. Fluctuation preview validation and conflict rejection', () => {
  const previewEvent: RosterEvent = {
    id: 'prev_1',
    reason: 'Synthetic preview fixture',
    studentId: 'S1',
    studentCode: 'HS01',
    eventType: 'transferred_out',
    effectiveDate: '2026-10-01',
    workspaceId: context.workspaceId,
    academicYearId: context.academicYearId,
  };
  const validation = validatePreviewEvent(previewEvent, [], baseProfiles, context);
  assert.strictEqual(validation.valid, true);

  // Out of academic year date should be invalid
  const invalidDateEvent = { ...previewEvent, effectiveDate: '2025-01-01' };
  const valInvalid = validatePreviewEvent(invalidDateEvent, [], baseProfiles, context);
  assert.strictEqual(valInvalid.valid, false);
});

test('29. Scope verification rejects records outside workspace scope', () => {
  const outOfScopeProfile: StudentProfile = {
    id: 'S_OUT',
    code: 'HS_OUT',
    fullName: 'Ngoại Phạm Vi',
    initialTeam: 1,
    initialStatus: 'enrolled',
    workspaceId: 'other_class',
  };
  const active = getActiveStudentsAtDate([outOfScopeProfile], [], '2026-09-07', context);
  assert.strictEqual(active.length, 0);
});

// ROSTER-FAST-01.1 regression suite. All fixtures are synthetic.
const one = baseProfiles[0];
const two = baseProfiles[1];
const leave: RosterEvent = {id:'r1',studentId:one.id,studentCode:one.code,eventType:'dropped_out',effectiveDate:'2026-11-21',workspaceId:context.workspaceId,academicYearId:context.academicYearId};
const assess = (ps:StudentProfile[],es:RosterEvent[],d='2026-11-21',ctx=context)=>assessRosterAtDate(ps,es,d,ctx);
test('26. Effective exit date is excluded from study intervals and day intersection',()=>{
  assert.equal(getStudentStudyIntervals(one,[leave],context.academicYearStart,context.academicYearEnd)[0].endDate,'2026-11-20');
  assert.equal(getStudentsIntersectingWeek([one],[leave],'2026-11-21','2026-11-21',context).length,0);
  assert.equal(getStudentsIntersectingWeek([one],[leave],'2026-11-20','2026-11-21',context).length,1);
});
test('27. Exit at start of year has no active interval',()=>{
  const e={...leave,effectiveDate:context.academicYearStart};
  assert.equal(getStudentStudyIntervals(one,[e],context.academicYearStart,context.academicYearEnd).length,0);
  assert.equal(assess([one],[e],context.academicYearStart).readyForOfficialUse,true);
});
test('28. Before year start and after year end cannot produce official roster',()=>{
  for(const d of ['2026-09-06','2027-06-01']){const r=assess([one],[],d);assert.equal(r.activeStudents.length,0);assert.equal(r.readyForOfficialUse,false);}
});
test('29. Wrong ID/code pair cannot mutate either student',()=>{
  const r=assess([one,two],[{...leave,studentCode:two.code}]);
  assert.equal(r.readyForOfficialUse,false);assert.equal(r.activeStudents.length,0);
  assert.ok(r.anomalies.some(a=>a.anomalyType==='identity_mismatch'));
});
test('30. Unknown event student cannot silently disappear',()=>{
  assert.equal(assess([one],[{...leave,studentId:'missing',studentCode:'missing'}]).readyForOfficialUse,false);
});
test('31. Foreign workspace team change cannot affect grouping',()=>{
  const e:RosterEvent={...leave,eventType:'team_changed',newTeam:4,workspaceId:'other'};
  assert.equal(getStudentsPerTeamAtDate([one],[e],'2026-11-22',context)[1].length,1);
  assert.equal(assess([one],[e]).readyForOfficialUse,false);
});
test('32. Foreign year leave cannot affect daily or weekly active roster',()=>{
  const e={...leave,academicYearId:'2025-2026'};
  assert.equal(assess([one],[e]).activeStudents.length,1);
  assert.equal(getStudentsIntersectingWeek([one],[e],'2026-11-23','2026-11-29',context).length,1);
  assert.equal(assess([one],[e]).readyForOfficialUse,false);
});
test('33. Foreign profile excluded from weekly list',()=>{
  assert.equal(getStudentsIntersectingWeek([{...one,workspaceId:'other'}],[],'2026-11-23','2026-11-29',context).length,0);
});
test('34. Missing team is never guessed as team 1',()=>{
  const p={...one,initialTeam:undefined};const r=assess([p],[]);
  assert.equal(r.readyForOfficialUse,false);assert.ok(r.anomalies.some(a=>a.anomalyType==='invalid_team'));
  assert.deepEqual(getStudentsPerTeamAtDate([p],[],'2026-11-22',context),{});
});
test('35. Duplicate profiles not counted twice',()=>{
  const r=assess([one,{...one}],[]);assert.equal(r.activeStudents.length,0);assert.equal(r.readyForOfficialUse,false);
});
test('36. Unknown profile without events is explicitly flagged',()=>{
  const r=assess([{...one,initialStatus:undefined}],[]);assert.equal(r.readyForOfficialUse,false);assert.ok(r.anomalies.some(a=>a.anomalyType==='insufficient_evidence'));
});
test('37. Same-day conflicting leave and return are order-independent',()=>{
  const e:RosterEvent={...leave,id:'r2',eventType:'returned'};
  for(const events of [[leave,e],[e,leave]]){const r=assess([one],events);assert.equal(r.readyForOfficialUse,false);assert.equal(r.activeStudents.length,0);}
});
test('38. Invalid calendar date is not silently ignored in official projection',()=>{
  const r=assess([one],[{...leave,effectiveDate:'2026-02-31'}]);assert.equal(r.readyForOfficialUse,false);
});
test('39. Duplicate event IDs across students block official projection',()=>{
  const r=assess([one,two],[leave,{...leave,studentId:two.id,studentCode:two.code}]);assert.equal(r.readyForOfficialUse,false);
});
test('40. Team change while inactive cannot resurrect or assign student',()=>{
  const r=assess([one],[leave,{...leave,id:'r2',eventType:'team_changed',effectiveDate:'2026-11-22',newTeam:3}],'2026-11-23');assert.equal(r.readyForOfficialUse,false);
});
test('41. Unrecognized event type rejected',()=>{
  assert.equal(assess([one],[{...leave,eventType:'bogus' as RosterEvent['eventType']}]).readyForOfficialUse,false);
});
test('42. Missing scope or inverted year rejected',()=>{
  for(const c of [{...context,workspaceId:''},{...context,academicYearEnd:'2026-01-01'}]) assert.equal(assess([one],[],'2026-11-21',c).readyForOfficialUse,false);
});
test('43. Inverted week rejected; outside-year week empty',()=>{
  assert.equal(getStudentsIntersectingWeek([one],[],'2026-11-23','2026-11-22',context).length,0);
  assert.equal(getStudentsIntersectingWeek([one],[],'2027-06-01','2027-06-07',context).length,0);
});
test('44. Explicit new enrolment can establish timeline without assumed initial enrollment',()=>{
  const p={...one,initialStatus:undefined};const e:RosterEvent={...leave,eventType:'transferred_in',newTeam:2};
  assert.equal(assess([p],[e],'2026-11-20').activeStudents.length,0);
  const r=assess([p],[e]);assert.equal(r.activeStudents[0].initialTeam,2);assert.equal(r.readyForOfficialUse,true);
});
test('45. Replay is pure and preserves original profile and event arrays',()=>{
  const p={...one};const e:RosterEvent={...leave,eventType:'team_changed',newTeam:4};const before=JSON.stringify([p,e]);
  assert.equal(assess([p],[e]).activeStudents[0].initialTeam,4);assert.equal(JSON.stringify([p,e]),before);
});
test('46. Profile from another academic year explicitly flagged',()=>{
  assert.ok(assess([{...one,academicYearId:'2025-2026'}],[]).anomalies.some(a=>a.anomalyType==='scope_mismatch'));
});
test('47. Returning without prior enrollment evidence is blocked',()=>{
  assert.equal(assess([{...one,initialStatus:'unknown'}],[{...leave,eventType:'returned'}]).readyForOfficialUse,false);
});
test('48. Academic-year boundary dates inclusive; leave day absent',()=>{
  const r=assess(baseProfiles,[{...leave,studentId:baseProfiles[45].id,studentCode:baseProfiles[45].code}],'2026-11-20');assert.equal(r.activeStudents.length,46);assert.equal(r.readyForOfficialUse,true);
  assert.equal(assess(baseProfiles,[{...leave,studentId:baseProfiles[45].id,studentCode:baseProfiles[45].code}]).activeStudents.length,45);
});

test('49. Empty roster cannot be treated as a confirmed official class',()=>{
  assert.equal(assess([],[]).readyForOfficialUse,false);
});

// ROSTER-FAST-02A.2: real helper regression tests, all synthetic.
const previewBase=baseProfiles.slice(0,2);
const pLeave={...leave,reason:'Synthetic test'};
const confirmBase=(ps:StudentProfile[],c=context)=>validateBaselineConfirmation(ps,c.academicYearStart,c.academicYearEnd,c.workspaceId,c.academicYearId);
test('preview: conversion never guesses missing code, team or enrollment',()=>{
 const p=convertStudentRecordToProfile({id:'x',code:'',fullName:'Test',team:0} as any,context.workspaceId,context.academicYearId);
 assert.equal(p.code,'');assert.equal(p.initialTeam,undefined);assert.equal(p.initialStatus,'unknown');assert.equal(confirmBase([p]).valid,false);
});
test('preview: missing name stays missing',()=>{const p=convertStudentRecordToProfile({id:'x',code:'c',fullName:'',team:1} as any,context.workspaceId,context.academicYearId);assert.equal(p.fullName,'');assert.equal(confirmBase([{...p,initialStatus:'enrolled'}]).valid,false);});
test('preview: fractional team rejected',()=>assert.equal(confirmBase([{...one,initialTeam:1.5}]).valid,false));
test('preview: unknown enrollment rejected',()=>assert.equal(confirmBase([{...one,initialStatus:'unknown'}]).valid,false));
test('preview: duplicate ID or code rejected',()=>{assert.equal(confirmBase([one,{...two,id:one.id}]).valid,false);assert.equal(confirmBase([one,{...two,code:one.code}]).valid,false);});
test('preview: missing or foreign profile scope rejected',()=>{for(const p of [{...one,workspaceId:undefined},{...one,academicYearId:'old'},{...one,workspaceId:'other'}])assert.equal(confirmBase([p]).valid,false);});
test('preview: key binds owner, scope, dates and all roster fields',()=>{const k=rosterBaselineKey('teacher',context,previewBase);for(const [u,c,ps] of [['other',context,previewBase],['teacher',{...context,workspaceId:'other'},previewBase],['teacher',{...context,academicYearId:'old'},previewBase],['teacher',{...context,academicYearEnd:'2027-06-01'},previewBase],['teacher',{...context,academicYearStart:'2026-09-08'},previewBase],['teacher',context,[{...one,initialTeam:4},two]],['teacher',context,[{...one,code:'other'},two]],['teacher',context,[{...one,initialStatus:'transferred_in'},two]]] as [string,RosterTimelineContext,StudentProfile[]][])assert.notEqual(rosterBaselineKey(u,c,ps),k);assert.equal(rosterBaselineKey('teacher',context,[two,one]),k);});
test('preview: rejects conflicting identity and foreign scope',()=>{for(const e of [{...pLeave,studentCode:two.code},{...pLeave,workspaceId:'other'},{...pLeave,academicYearId:'old'}])assert.equal(validatePreviewEvent(e,[],previewBase,context).valid,false);});
test('preview: rejects missing reason and duplicate event ID',()=>{assert.equal(validatePreviewEvent({...pLeave,reason:''},[],previewBase,context).valid,false);assert.equal(validatePreviewEvent(pLeave,[pLeave],previewBase,context).valid,false);});
test('preview: leave effective date filter excludes future exits',()=>{assert.equal(getPreviewRows(previewBase,[pLeave],'2026-11-20',context,'all','dropped_out').length,0);assert.equal(getPreviewRows(previewBase,[pLeave],'2026-11-21',context,'all','dropped_out').length,1);});
test('preview: team filter changes at effective date',()=>{const e:RosterEvent={...pLeave,eventType:'team_changed',newTeam:4};assert.equal(getPreviewRows(previewBase,[e],'2026-11-20',context,'4').length,0);assert.equal(getPreviewRows(previewBase,[e],'2026-11-21',context,'4')[0].profile.id,one.id);});
test('preview: transferred-in student needs explicit join event',()=>{const ps:StudentProfile[]=[one,{...two,initialStatus:'transferred_in'}];assert.equal(confirmBase(ps).valid,true);assert.equal(pendingArrivalProfiles(ps,[]).length,1);assert.deepEqual(getPreviewRows(ps,[],'2026-11-20',context),[]);const e:RosterEvent={...pLeave,id:'arrival',studentId:two.id,studentCode:two.code,eventType:'transferred_in',newTeam:2};assert.equal(validatePreviewEvent(e,[],ps,context).valid,true);assert.equal(getPreviewRows(ps,[e],'2026-11-20',context,'all','active').length,1);assert.equal(getPreviewRows(ps,[e],'2026-11-21',context,'all','active').length,2);});
test('preview: separate pending arrival does not block a valid exit',()=>{const ps:StudentProfile[]=[one,{...two,initialStatus:'transferred_in'}];assert.equal(validatePreviewEvent(pLeave,[],ps,context).valid,true);});
test('preview: return supersedes prior exit at selected date',()=>{const e:RosterEvent={...pLeave,id:'return',eventType:'returned',effectiveDate:'2026-12-01',newTeam:3};assert.equal(getPreviewRows(previewBase,[pLeave,e],'2026-11-30',context,'all','dropped_out').length,1);assert.equal(getPreviewRows(previewBase,[pLeave,e],'2026-12-01',context,'3','returned').length,1);assert.equal(getPreviewRows(previewBase,[pLeave,e],'2026-12-01',context,'all','dropped_out').length,0);});
test('preview: invalid target or conflicting history never shows partial counts as complete',()=>{assert.deepEqual(getPreviewRows(previewBase,[],'2026-09-06',context),[]);assert.deepEqual(getPreviewRows(previewBase,[pLeave,{...pLeave,id:'conflict',eventType:'returned'}],'2026-11-21',context),[]);});

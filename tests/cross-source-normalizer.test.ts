import test from 'node:test';
import assert from 'node:assert';
import {
  normalizeTeamLeaderRecordToEvent,
  normalizeClassMonitorRecordToEvents,
  normalizeLaborDeputyRecordToEvents,
  type StudentLookupRecord,
} from '../src/utils/crossSourceNormalizer';

const roster: StudentLookupRecord[] = [
  { id: 'S1', code: 'HS01', fullName: 'Nguyễn Văn An', team: 1 },
  { id: 'S2', code: 'HS02', fullName: 'Trần Thị Bình', team: 2 },
  { id: 'S3', code: 'HS03', fullName: 'Nguyễn Văn An', team: 3 }, // Same name test
  { id: 'S4', code: 'HS04', fullName: 'Lê Hoàng Cường', team: 4 },
];

const context = { ownerUid: 'u1', workspaceId: '12D6', classId: '12D6', academicYearId: '2026-2027' };

test('1. Six English attendance status types in attendanceDetails', () => {
  const ticket = {
    id: 't_att',
    date: '2026-12-13',
    session: 'Sáng',
    status: 'approved',
    attendanceDetails: [
      { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'present' },
      { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'unknown' },
      { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'late' },
      { studentId: 'S2', studentCode: 'HS02', studentName: 'Trần Thị Bình', status: 'excused' },
      { studentId: 'S4', studentCode: 'HS04', studentName: 'Lê Hoàng Cường', status: 'unexcused' },
      { studentId: 'S4', studentCode: 'HS04', studentName: 'Lê Hoàng Cường', status: 'unverified' },
    ],
  };

  const events = normalizeClassMonitorRecordToEvents(ticket, roster, context);
  assert.strictEqual(events.length, 4); // present and unknown are filtered out
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'lateness'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'excused_absence'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'unexcused_absence'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'unverified_absence'), true);
});

test('2. Seven actual hygiene evaluation statuses', () => {
  const rosterForHygiene: StudentLookupRecord[] = [
    { id: 'S1', code: 'HS01', fullName: 'Học Sinh A', team: 1 },
    { id: 'S2', code: 'HS02', fullName: 'Học Sinh B', team: 2 },
    { id: 'S3', code: 'HS03', fullName: 'Học Sinh C', team: 3 },
    { id: 'S4', code: 'HS04', fullName: 'Học Sinh D', team: 4 },
    { id: 'S5', code: 'HS05', fullName: 'Học Sinh E', team: 1 },
    { id: 'S6', code: 'HS06', fullName: 'Học Sinh F', team: 2 },
    { id: 'S7', code: 'HS07', fullName: 'Học Sinh G', team: 3 },
  ];
  const ticket = {
    id: 't_hyg',
    date: '2026-12-13',
    hygieneData: {
      sessionLabel: 'Sáng',
      evaluations: {
        'Học Sinh A': 'Chưa kiểm tra',
        'Học Sinh B': 'Hoàn thành tốt',
        'Học Sinh C': 'Hoàn thành',
        'Học Sinh D': 'Chưa hoàn thành',
        'Học Sinh E': 'Vắng có phép',
        'Học Sinh F': 'Vắng không phép',
        'Học Sinh G': 'Vắng chưa xác minh',
      },
    },
  };

  const events = normalizeLaborDeputyRecordToEvents(ticket, rosterForHygiene, context);
  assert.strictEqual(events.length, 4); // Chưa hoàn thành, Vắng CP, Vắng KP, Vắng chưa xác minh
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'cleaning_omission'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'excused_absence'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'unexcused_absence'), true);
  assert.strictEqual(events.some(e => e.eventCategoryKey === 'unverified_absence'), true);
});

test('3. Ticket with date but missing eventDate', () => {
  const ticket = {
    id: 't_date',
    date: '2026-12-13',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'late' }],
  };
  const events = normalizeClassMonitorRecordToEvents(ticket, roster, context);
  assert.strictEqual(events[0].eventDate, '2026-12-13');
  assert.strictEqual(events[0].timePrecision !== 'missing_date', true);
});

test('4. Missing date must not take current date', () => {
  const ticket = {
    id: 't_nodate',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'late' }],
  };
  const events = normalizeClassMonitorRecordToEvents(ticket, roster, context);
  assert.strictEqual(events[0].eventDate, '');
  assert.strictEqual(events[0].timePrecision, 'missing_date');
  assert.strictEqual(events[0].needsReconciliation, true);
});

test('5. studentId and studentCode conflict flagged as reconciliation', () => {
  const ticket = {
    id: 't_conf',
    date: '2026-12-13',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS02', studentName: 'Nguyễn Văn An', status: 'late' }],
  };
  const events = normalizeClassMonitorRecordToEvents(ticket, roster, context);
  assert.strictEqual(events[0].needsReconciliation, true);
});

test('6. Two students with same name (ambiguous)', () => {
  const ticket = {
    id: 't_samename',
    date: '2026-12-13',
    hygieneData: {
      evaluations: {
        'Nguyễn Văn An': 'Chưa hoàn thành',
      },
    },
  };
  const events = normalizeLaborDeputyRecordToEvents(ticket, roster, context);
  assert.strictEqual(events[0].needsReconciliation, true);
});

test('7. Two violations with different content in same period', () => {
  const r1 = normalizeTeamLeaderRecordToEvent(
    { id: 'f1', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Nói chuyện', status: 'pending' },
    roster,
    context
  );
  const r2 = normalizeTeamLeaderRecordToEvent(
    { id: 'f2', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Không thuộc bài', status: 'pending' },
    roster,
    context
  );

  assert.notStrictEqual(r1.sourceEventId, r2.sourceEventId);
});

test('8. Two different shifts/periods in the same session', () => {
  const p1 = normalizeTeamLeaderRecordToEvent(
    { id: 'fp1', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 1', eventType: 'common_violation', originalContent: 'Trễ', status: 'pending' },
    roster,
    context
  );
  const p2 = normalizeTeamLeaderRecordToEvent(
    { id: 'fp2', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', subjectOrPeriod: 'Tiết 3', eventType: 'common_violation', originalContent: 'Trễ', status: 'pending' },
    roster,
    context
  );

  assert.notStrictEqual(p1.candidateKey, p2.candidateKey);
});

test('9. Lateness from two different sources in same session', () => {
  const tl = normalizeTeamLeaderRecordToEvent(
    { id: 'ftl', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', subjectOrPeriod: 'Sáng', eventType: 'common_violation', originalContent: 'Đi muộn', status: 'pending' },
    roster,
    context
  );
  const cm = normalizeClassMonitorRecordToEvents(
    { id: 'fcm', date: '2026-12-13', session: 'Sáng', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'late' }] },
    roster,
    context
  )[0];

  assert.strictEqual(tl.candidateKey, cm.candidateKey);
});

test('10. Absence from class vs absence from cleaning on the same day', () => {
  const abs = normalizeClassMonitorRecordToEvents(
    { id: 't_abs', date: '2026-12-13', attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'unexcused' }] },
    roster,
    context
  )[0];
  const cln = normalizeLaborDeputyRecordToEvents(
    { id: 't_cln', date: '2026-12-13', hygieneData: { evaluations: { 'Nguyễn Văn An': 'Vắng không phép' } } },
    roster,
    context
  )[0];

  assert.notStrictEqual(abs.candidateKey, cln.candidateKey);
});

test('11. Excused vs unexcused absence grouping', () => {
  const exc = normalizeTeamLeaderRecordToEvent(
    { id: 'fe', studentId: 'S2', studentCode: 'HS02', studentName: 'Trần Thị Bình', eventDate: '2026-12-13', eventType: 'excused_absence', originalContent: 'Vắng CP', status: 'approved', configuredPoint: 0 },
    roster,
    context
  );
  const unex = normalizeTeamLeaderRecordToEvent(
    { id: 'fu', studentId: 'S2', studentCode: 'HS02', studentName: 'Trần Thị Bình', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Vắng KP', status: 'approved', configuredPoint: 20 },
    roster,
    context
  );

  assert.strictEqual(exc.pointDeductionApplied, 0);
  assert.strictEqual(unex.pointDeductionApplied, 0);
  assert.strictEqual(unex.configuredPoint, 20);
  assert.strictEqual(exc.candidateKey, unex.candidateKey);
});

test('12. Speaking and other_bonus are not violations', () => {
  const spk = normalizeTeamLeaderRecordToEvent(
    { id: 'fs', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', eventType: 'speaking', originalContent: 'Phát biểu', configuredPoint: 5, status: 'approved' },
    roster,
    context
  );
  assert.strictEqual(spk.pointDeductionApplied, 0);
});

test('13. Non-approved status does not generate official point deductions', () => {
  const pen = normalizeTeamLeaderRecordToEvent(
    { id: 'fp', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Vi phạm', configuredPoint: 20, status: 'pending' },
    roster,
    context
  );
  assert.strictEqual(pen.pointDeductionApplied, 0);
});

test('14. Two different classes or academic years produce different candidate keys', () => {
  const c1 = normalizeTeamLeaderRecordToEvent(
    { id: 'c1', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Lỗi', status: 'pending' },
    roster,
    { ownerUid: 'u1', workspaceId: '12D6', classId: '12D6', academicYearId: '2026-2027' }
  );
  const c2 = normalizeTeamLeaderRecordToEvent(
    { id: 'c2', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Lỗi', status: 'pending' },
    roster,
    { ownerUid: 'u1', workspaceId: '12A1', classId: '12A1', academicYearId: '2026-2027' }
  );
  assert.notStrictEqual(c1.candidateKey, c2.candidateKey);
});

test('15. Running normalization multiple times yields identical sourceEventId (stable)', () => {
  const rec = { id: 'stable1', studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', eventDate: '2026-12-13', eventType: 'common_violation', originalContent: 'Lỗi', status: 'pending' };
  const e1 = normalizeTeamLeaderRecordToEvent(rec, roster, context);
  const e2 = normalizeTeamLeaderRecordToEvent(rec, roster, context);
  assert.strictEqual(e1.sourceEventId, e2.sourceEventId);
});

test('16. Attendance ticket with attendanceDetails processed correctly', () => {
  const ticket = {
    id: 't_ledger',
    date: '2026-12-13',
    session: 'Sáng',
    attendanceDetails: [
      { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'late' },
    ],
  };
  const events = normalizeClassMonitorRecordToEvents(ticket, roster, context);
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].studentCode, 'HS01');
});

// Independent regression cases (fictional fixtures only; no Firestore).
const base = { id:'reg1', studentId:'S2',studentCode:'HS02',studentName:'Trần Thị Bình',eventDate:'2026-12-13',subjectOrPeriod:'Sáng',eventType:'common_violation',originalContent:'Đi muộn',status:'approved',configuredPoint:10,approvedPoint:0 };
const team = (overrides:Record<string,unknown>={}, c=context) => normalizeTeamLeaderRecordToEvent({...base,...overrides},roster,c);
const attendance = (status:string, extra:Record<string,unknown>={}) => normalizeClassMonitorRecordToEvents({id:'att1',date:'2026-12-13',session:'Sáng',status:'approved',attendanceDetails:[{studentId:'S2',studentCode:'HS02',status}],...extra},roster,context)[0];
const hygiene = (status:string,extra:Record<string,unknown>={}) => normalizeLaborDeputyRecordToEvents({id:'hyg1',date:'2026-12-13',status:'approved',hygieneData:{sessionLabel:'Sáng',evaluations:{'Trần Thị Bình':status},...extra}},roster,context)[0];
test('17. Zero approved point stays zero; no automatic deduction or canonical ID',()=>{const e=team();assert.equal(e.approvedPoint,0);assert.equal(e.configuredPoint,10);assert.equal(e.pointDeductionApplied,0);assert.equal(e.canonicalEventId,undefined);});
test('18. No fixed points in approved attendance or hygiene',()=>{for(const e of [attendance('late'),attendance('unexcused'),hygiene('Không thực hiện'),hygiene('Vắng không phép')]){assert.equal(e.pointDeductionApplied,0);assert.equal(e.configuredPoint,null);assert.equal(e.approvedPoint,null);}});
test('19. Vietnamese CP/KP/conflict are grouped correctly, distinct from lateness',()=>{const es=[attendance('Vắng có phép'),attendance('Vắng không phép'),attendance('Vắng chưa xác minh')];assert.deepEqual(es.map(e=>e.eventCategoryKey),['excused_absence','unexcused_absence','unverified_absence']);assert.ok(es.every(e=>e.candidateKey===es[0].candidateKey));assert.notEqual(es[0].candidateKey,attendance('late').candidateKey);assert.equal(es[2].needsReconciliation,true);});
test('20. Vắng trực nhật and vắng học are separate, even same student and session',()=>{const a=team({originalContent:'Vắng trực nhật không phép'});assert.equal(a.eventDomain,'cleaning');assert.equal(a.candidateKey,hygiene('Vắng không phép').candidateKey);assert.notEqual(a.candidateKey,attendance('unexcused').candidateKey);});
test('21. Không trực matches Không thực hiện; separate shift ID remains distinct',()=>{const a=team({originalContent:'Không trực',dutyShiftId:'shift-A'}),b=hygiene('Không thực hiện',{dutyShiftId:'shift-A'}),c=hygiene('Không thực hiện',{dutyShiftId:'shift-B'});assert.equal(a.candidateKey,b.candidateKey);assert.notEqual(b.candidateKey,c.candidateKey);});
test('22. Different ordinary violations in same period do not share candidate key',()=>{assert.notEqual(team({originalContent:'Nói chuyện riêng'}).candidateKey,team({originalContent:'Không thuộc bài'}).candidateKey);});
test('23. Unmatched ID cannot silently fall back to unique name',()=>{const a=team({studentId:'WRONG',studentCode:''});assert.equal(a.needsReconciliation,true);assert.equal(a.teamId,0);assert.equal(a.candidateKey,'');});
test('24. Invalid calendar date and missing scope cannot produce candidate keys',()=>{assert.equal(team({eventDate:'2026-02-30'}).candidateKey,'');assert.equal(team({},{...context,ownerUid:''}).candidateKey,'');assert.equal(team({workspaceId:'other'}).candidateKey,'');});
test('25. Owner scope and exact ID case are preserved',()=>{assert.notEqual(team().candidateKey,team({},{...context,ownerUid:'u2'}).candidateKey);assert.notEqual(team({id:'Ab-C'}).sourceEventId,team({id:'ab_c'}).sourceEventId);});
test('26. Do not infer lesson number from grade or weekday; handle English session',()=>{assert.equal(team({subjectOrPeriod:'Sáng thứ 2 Toán 12'}).period,null);assert.equal(attendance('late',{session:'afternoon'}).session,'afternoon');assert.equal(team({subjectOrPeriod:'Tiết 3'}).timePrecision,'date_period');});
test('27. Official attendance ledger is distinct source, missing link requires review',()=>{const d={studentId:'S2',studentCode:'HS02',status:'late'};const e=normalizeClassMonitorRecordToEvents({id:'att1',date:'2026-12-13',session:'Sáng',details:[d]},roster,context)[0];assert.equal(e.sourceCollection,'attendance');assert.equal(e.needsReconciliation,true);assert.notEqual(e.sourceEventId,attendance('late').sourceEventId);const linked=normalizeClassMonitorRecordToEvents({id:'att1',date:'2026-12-13',session:'Sáng',sourceTicketId:'ticket1',details:[d]},roster,context)[0];assert.equal(linked.sourceTicketId,'ticket1');assert.equal(linked.canonicalEventId,undefined);});
test('28. Stable item identity across reorder and hygiene object insertion order',()=>{const ds=[{studentId:'S2',studentCode:'HS02',status:'late'},{studentId:'S4',studentCode:'HS04',status:'unexcused'}];const a=attendance('late',{attendanceDetails:ds});const b=attendance('late',{attendanceDetails:[...ds].reverse()});const all=normalizeClassMonitorRecordToEvents({id:'att1',date:'2026-12-13',session:'Sáng',status:'approved',attendanceDetails:[...ds].reverse()},roster,context);assert.equal(a.sourceEventId,all.find(x=>x.studentId==='S2')?.sourceEventId);assert.notEqual(a.sourceEventId,b.sourceEventId);});
test('29. Non-approved records and unresolved absence never apply points',()=>{for(const status of ['pending','needs_confirmation','needs_revision','rejected','cancelled']){const e=team({status,approvedPoint:10});assert.equal(e.pointDeductionApplied,0);assert.equal(e.approvedPoint,null);assert.equal(e.sourceStatus,status);}const unknown=team({originalContent:'Vắng',status:'approved',approvedPoint:10});assert.equal(unknown.eventCategoryKey,'unverified_absence');assert.equal(unknown.needsReconciliation,true);assert.equal(unknown.pointDeductionApplied,0);});
test('30. Explicit positive event type wins over descriptive text',()=>{const e=team({eventType:'speaking',originalContent:'Phát biểu về việc đi muộn'}),b=team({eventType:'other_bonus',originalContent:'Tham gia lao động'});assert.equal(e.eventCategoryKey,'speaking_bonus');assert.equal(e.eventDomain,'academic');assert.equal(b.eventDomain,'academic');assert.equal(b.pointDeductionApplied,0);});
test('31. Keep original source metadata and attendance reference',()=>{const e=team({source:'attendance_sync',attendanceRefId:'att-1',categoryId:'cv_late',categoryName:'Đi học muộn'});assert.equal(e.sourceKind,'attendance_sync');assert.equal(e.attendanceRefId,'att-1');assert.equal(e.sourceCategoryId,'cv_late');});
test('32. Unknown attendance / hygiene state never invents an event',()=>{assert.equal(attendance('not-a-status'),undefined);assert.equal(hygiene('Chưa kiểm tra'),undefined);assert.equal(hygiene('Hoàn thành tốt'),undefined);assert.equal(hygiene('Trạng thái lạ'),undefined);});

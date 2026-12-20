import test from 'node:test';
import assert from 'node:assert';
import { aggregateAndAnalyzeCrossSourceData, selectCrossSourceReview, crossSourceLabel } from '../src/utils/crossSourceAggregator';
import type { CrossSourceContext } from '../src/utils/crossSourceNormalizer';

const roster: any[] = [
  { id: 'S1', code: 'HS01', fullName: 'Nguyễn Văn An', team: 1 },
  { id: 'S2', code: 'HS02', fullName: 'Trần Thị Bình', team: 2 },
  { id: 'S3', code: 'HS03', fullName: 'Lê Hoàng Cường', team: 3 },
  { id: 'S4', code: 'HS04', fullName: 'Nguyễn Văn An', team: 4 }, // Same name (ambiguous)
  { id: 'S5', code: '', fullName: 'Học sinh Có ID Thiếu Mã', team: 1 }, // Student with ID but missing code
];

const context: CrossSourceContext = {
  ownerUid: 'u1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
};

test('1. ClassId and workspace context matching correctly', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.totalAnalyzed, 1);
  assert.strictEqual(report.allEvents[0].classId, '12D6');
  assert.strictEqual(report.allEvents[0].workspaceId, '12D6');
});

test('2. Team Leader and Class Monitor exact match finds exact match status', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const tickets: any[] = [
    {
      id: 't1',
      type: 'diem_danh',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      status: 'approved',
      attendanceDetails: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'late' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets,
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.exactMatchesCount, 1);
  const comp = report.analysis.comparisons.find(c => c.status === 'exact_match');
  assert.ok(comp, 'Expected exact_match comparison to be present');
});

test('3. Three records: Team Leader, Class Monitor, and Attendance ledger linked to same ticket', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const tickets: any[] = [
    {
      id: 't1',
      type: 'diem_danh',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      status: 'approved',
      attendanceDetails: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'late' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const attendanceRecords: any[] = [
    {
      id: 'att1',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      sourceTicketId: 't1',
      details: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'late' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets,
    attendanceRecords,
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.totalAnalyzed, 3);
  assert.strictEqual(report.stats.exactMatchesCount, 1);
  assert.strictEqual(report.linkedEvidence.length, 1);
  assert.strictEqual(report.analysis.totalEvents, 2);
});

test('4. Attendance ledger missing source link requires reconciliation', () => {
  const attendanceRecords: any[] = [
    {
      id: 'att_old',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      details: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'unexcused' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords: [],
    tickets: [],
    attendanceRecords,
    students: roster,
    context,
  });

  assert.strictEqual(report.allEvents[0].needsReconciliation, true);
  assert.ok(report.allEvents[0].reconciliationNote?.includes('Sổ điểm danh thiếu liên kết phiếu gốc'));
});

test('5. Student with ID but missing code is flagged as needs reconciliation / insufficient', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f95',
      studentId: 'S5',
      studentCode: '',
      studentName: 'Học sinh Có ID Thiếu Mã',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.allEvents[0].needsReconciliation, true);
});

test('6. Filtering weeks 21, 30, 35 correctly', () => {
  const flexibleRecords: any[] = [
    {
      id: 'w21',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2027-02-01',
      weekNumber: 21,
      weekLabel: 'Tuần 21',
      eventType: 'common_violation',
      originalContent: 'Tuần 21',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
    {
      id: 'w30',
      studentId: 'S2',
      studentCode: 'HS02',
      eventDate: '2027-04-01',
      weekNumber: 30,
      weekLabel: 'Tuần 30',
      eventType: 'common_violation',
      originalContent: 'Tuần 30',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
    {
      id: 'w35',
      studentId: 'S3',
      studentCode: 'HS03',
      eventDate: '2027-05-20',
      weekNumber: 35,
      weekLabel: 'Tuần 35',
      eventType: 'common_violation',
      originalContent: 'Tuần 35',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.allEvents.filter(e => e.weekNumber === 21).length, 1);
  assert.strictEqual(report.allEvents.filter(e => e.weekNumber === 30).length, 1);
  assert.strictEqual(report.allEvents.filter(e => e.weekNumber === 35).length, 1);
});

test('7. Different class or academic year produces no matches across scopes', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D7',
      classId: '12D7',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.totalAnalyzed, 1);
  assert.strictEqual(report.stats.exactMatchesCount, 0);
});

test('Hồi quy ZIP75: 1. ClassId and workspace context matching correctly', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.totalAnalyzed, 1);
  assert.strictEqual(report.allEvents[0].classId, '12D6');
  assert.strictEqual(report.allEvents[0].workspaceId, '12D6');
});


test('Hồi quy ZIP75: 2. Team Leader and Class Monitor exact match on same student same time', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const tickets: any[] = [
    {
      id: 't1',
      type: 'diem_danh',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      status: 'approved',
      attendanceDetails: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'late' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets,
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.exactMatchesCount, 1);
});


test('Hồi quy ZIP75: 3. Labor Deputy and Team Leader cleaning event', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f2',
      studentId: 'S2',
      studentCode: 'HS02',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Không trực nhật',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const tickets: any[] = [
    {
      id: 'l1',
      type: 'kiem_tra_ve_sinh',
      date: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      status: 'approved',
      hygieneData: {
        sessionLabel: 'Sáng',
        evaluations: { 'Trần Thị Bình': 'Chưa hoàn thành' },
      },
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets,
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.potentialMissingTimeCount, 1);
});


test('Hồi quy ZIP75: 4. Two violations same content different period are independent', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Nói chuyện',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
    {
      id: 'f2',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 3',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Nói chuyện',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.independentCount, 2);
});


test('Hồi quy ZIP75: 5. CP/KP attendance conflict matches correctly', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'excused_absence',
      originalContent: 'Vắng CP',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
    {
      id: 'f2',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Vắng KP',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.conflictMatchesCount, 1);
});


test('Hồi quy ZIP75: 6. Attendance ticket and official ledger with same origin and explicit period', () => {
  const tickets: any[] = [
    {
      id: 't10',
      type: 'diem_danh',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      status: 'approved',
      attendanceDetails: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'unexcused' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const attendanceRecords: any[] = [
    {
      id: 'att10',
      date: '2026-12-13',
      session: 'Sáng',
      subjectOrPeriod: 'Tiết 1',
      weekNumber: 13,
      sourceTicketId: 't10',
      details: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'unexcused' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords: [],
    tickets,
    attendanceRecords,
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.exactMatchesCount, 0);
  assert.strictEqual(report.linkedEvidence.length, 1);
});


test('Hồi quy ZIP75: 7. Old attendance ledger lacking link ID requires reconciliation', () => {
  const attendanceRecords: any[] = [
    {
      id: 'att11',
      date: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      details: [
        { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', teamId: 1, status: 'unexcused' },
      ],
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords: [],
    tickets: [],
    attendanceRecords,
    students: roster,
    context,
  });

  assert.strictEqual(report.allEvents[0].needsReconciliation, true);
});


test('Hồi quy ZIP75: 8. Student lacking code or team goes to insufficient data', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f99',
      studentId: 'S5',
      studentCode: '',
      studentName: 'Học sinh Thiếu Mã',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.insufficientDataCount, 1);
});


test('Hồi quy ZIP75: 9. Two students with same name (ambiguous) flagged as needs reconciliation', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f98',
      studentId: '',
      studentCode: '',
      studentName: 'Nguyễn Văn An', // Matches S1 and S4
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.allEvents[0].needsReconciliation, true);
});


test('Hồi quy ZIP75: 10. Rejected or cancelled records are ignored and do not participate in matching', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'rejected',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.exactMatchesCount, 0);
  assert.strictEqual(report.stats.duplicateSubmissionsCount, 0);
});


test('Hồi quy ZIP75: 11. Different class or academic year produces no matches across scopes', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f1',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      session: 'Sáng',
      weekNumber: 13,
      eventType: 'common_violation',
      originalContent: 'Đi muộn',
      status: 'approved',
      workspaceId: '12D7', // Different workspace
      classId: '12D7',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  assert.strictEqual(report.stats.totalAnalyzed, 1);
  assert.strictEqual(report.stats.exactMatchesCount, 0);
});


test('Hồi quy ZIP75: 12. Week 13 and Week 14 filtering and aggregation', () => {
  const flexibleRecords: any[] = [
    {
      id: 'f13',
      studentId: 'S1',
      studentCode: 'HS01',
      eventDate: '2026-12-13',
      weekNumber: 13,
      weekLabel: 'Tuần 13',
      eventType: 'common_violation',
      originalContent: 'Vi phạm tuần 13',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
    {
      id: 'f14',
      studentId: 'S2',
      studentCode: 'HS02',
      eventDate: '2026-12-20',
      weekNumber: 14,
      weekLabel: 'Tuần 14',
      eventType: 'common_violation',
      originalContent: 'Vi phạm tuần 14',
      status: 'approved',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    },
  ];

  const report = aggregateAndAnalyzeCrossSourceData({
    flexibleRecords,
    tickets: [],
    attendanceRecords: [],
    students: roster,
    context,
  });

  const week13Events = report.allEvents.filter(e => e.weekNumber === 13);
  const week14Events = report.allEvents.filter(e => e.weekNumber === 14);

  assert.strictEqual(week13Events.length, 1);
  assert.strictEqual(week14Events.length, 1);
  assert.strictEqual(week13Events[0].weekLabel, 'Tuần 13');
  assert.strictEqual(week14Events[0].weekLabel, 'Tuần 14');
});

const baseFilters = {week:'all',date:'',team:'all',source:'all',status:'all'};
const fRecord = (id:string, studentId='S1', studentCode='HS01', week=13):any => ({id,studentId,studentCode,eventDate:'2026-12-13',session:'Sáng',subjectOrPeriod:'Tiết 1',weekNumber:week,eventType:'common_violation',originalContent:'Đi muộn',status:'approved',submittedByRole:'to_truong_1',...context});
const tRecord = ():any => ({id:'t1',type:'diem_danh',date:'2026-12-13',session:'Sáng',subjectOrPeriod:'Tiết 1',weekNumber:13,status:'approved',submittedByRole:'lop_truong',attendanceDetails:[{studentId:'S1',studentCode:'HS01',status:'late'}],...context});
const ledgerRecord = ():any => ({id:'att1',date:'2026-12-13',session:'Sáng',subjectOrPeriod:'Tiết 1',weekNumber:13,sourceTicketId:'t1',details:[{studentId:'S1',studentCode:'HS01',status:'late'}],...context});
const makeReport = (flexibleRecords:any[]=[fRecord('f1')],tickets:any[]=[tRecord()],attendanceRecords:any[]=[])=> aggregateAndAnalyzeCrossSourceData({flexibleRecords,tickets,attendanceRecords,students:roster,context});
test('Lọc exact_match: giữ nguồn đối chứng và thống kê đúng cặp',()=>{
  const report=makeReport([fRecord('f1'),fRecord('f2','S2','HS02')]);
  const view=selectCrossSourceReview(report,{...baseFilters,source:'lop_truong',status:'exact_match'});
  assert.equal(view.pairs.length,1); assert.equal(view.filteredEvents.length,2); assert.equal(view.stats.exactMatchesCount,1);
});
test('Không gán độc lập cho một sự việc đã khớp chỉ vì có học sinh khác',()=>{
  const report=makeReport([fRecord('f1'),fRecord('f2','S2','HS02')]);
  const view=selectCrossSourceReview(report,{...baseFilters,status:'independent'});
  assert.deepEqual(view.filteredEvents.map(e=>e.sourceRecordId),['f2']);
});
test('Lọc tuần 21/30/35 dùng số thực, thống kê theo lọc',()=>{
  const report=makeReport([fRecord('f21','S1','HS01',21),fRecord('f30','S2','HS02',30),fRecord('f35','S3','HS03',35)],[]);
  for (const w of [21,30,35]) {const v=selectCrossSourceReview(report,{...baseFilters,week:`Tuần ${w}`}); assert.equal(v.stats.totalAnalyzed,1); assert.equal(v.filteredEvents[0].weekNumber,w);}
});
test('Lọc sổ điểm danh vẫn giữ phiếu gốc và Tổ trưởng đối chứng',()=>{
  const report=makeReport([fRecord('f1')],[tRecord()],[ledgerRecord()]);
  const v=selectCrossSourceReview(report,{...baseFilters,source:'attendance',status:'exact_match'});
  assert.equal(report.linkedEvidence.length,1); assert.equal(v.stats.exactMatchesCount,1); assert.equal(v.filteredEvents.length,3);
});
test('Không liên kết bản sao mâu thuẫn CP/KP',()=>{
  const t=tRecord(); t.attendanceDetails[0].status='excused'; const l=ledgerRecord(); l.details[0].status='unexcused';
  const r=makeReport([], [t],[l]); assert.equal(r.linkedEvidence.length,0); assert.equal(r.stats.conflictMatchesCount,1); assert.ok(r.allEvents[1].needsReconciliation);
});
test('Không liên kết bản sao sai phạm vi hoặc khác buổi',()=>{
  for(const override of [{workspaceId:'other'},{session:'Chiều'}]) {const r=makeReport([],[tRecord()],[{...ledgerRecord(),...override}]); assert.equal(r.linkedEvidence.length,0);}
});
test('Không liên kết phiếu gốc bị từ chối',()=>{const r=makeReport([],[{...tRecord(),status:'rejected'}],[ledgerRecord()]);assert.equal(r.linkedEvidence.length,0);assert.ok(r.allEvents[1].needsReconciliation);});
test('Không coi sổ thiếu liên kết là sự việc độc lập đã xác minh',()=>{const l=ledgerRecord();delete l.sourceTicketId;const r=makeReport([],[],[l]);assert.equal(selectCrossSourceReview(r,{...baseFilters,status:'independent'}).filteredEvents.length,0);assert.equal(selectCrossSourceReview(r,{...baseFilters,status:'needs_reconciliation'}).filteredEvents.length,1);});
test('Phân biệt nguồn báo cáo bằng vai trò thực, không suy diễn GVCN là tổ trưởng',()=>{const r=makeReport([{...fRecord('f1'),submittedByRole:'gvcn'},fRecord('f2')],[tRecord()]);assert.deepEqual(r.allEvents.map(crossSourceLabel),['GVCN (người thực hiện)','Tổ trưởng Tổ 1','Lớp trưởng']);});

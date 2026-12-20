import test from 'node:test';
import assert from 'node:assert';
import { prepareAttendanceRecordFromTicket, cleanAttendanceRecordForFirestore, validateExistingAttendanceForSync } from '../src/utils/attendanceSync';
import type { CrossSourceContext } from '../src/utils/crossSourceNormalizer';

const roster: any[] = [
  { id: 'S1', code: 'HS01', fullName: 'Nguyễn Văn An', team: 1 },
  { id: 'S2', code: 'HS02', fullName: 'Trần Thị Bình', team: 2 },
];

const context: CrossSourceContext = {
  ownerUid: 'u1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
};

test('1. Prepare attendance record from valid attendance ticket successfully', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    totalStudents: 2, presentCount: 2, excusedCount: 0, unexcusedCount: 0, lateCount: 1,
    attendanceDetails: [
      { studentId: 'S1', studentCode: 'HS01', studentName: 'Nguyễn Văn An', status: 'late' },
      { studentId: 'S2', studentCode: 'HS02', studentName: 'Trần Thị Bình', status: 'present' },
    ],
  };

  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, true);
  assert.strictEqual(result.attendanceRecord?.sourceTicketId, 't1');
  assert.strictEqual(result.attendanceRecord?.presentCount, 2);
  assert.strictEqual(result.attendanceRecord?.lateCount, 1);
});

test('2. Missing session fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('Buổi'));
});

test('3. Non-existent or invalid date format fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '13-12-2026', // wrong format
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('ngày'));
});

test('4. Mismatched ownerUid fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u_other',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('ownerUid'));
});

test('5. Duplicate students in attendance details fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [
      { studentId: 'S1', studentCode: 'HS01', status: 'present' },
      { studentId: 'S1', studentCode: 'HS01', status: 'present' }, // duplicate
    ],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('trùng lặp'));
});

test('6. Invalid status fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'super_status' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('Trạng thái'));
});

test('7. Non-existent student fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S99', studentCode: 'HS99', studentName: 'Ghost', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('không tồn tại'));
});

test('8. Missing ticket ID fails validation', () => {
  const ticket: any = {
    id: '',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('định danh phiếu'));
});

test('9. Summary report lacking detailed list fails validation', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    // no attendanceDetails or details
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('chi tiết điểm danh'));
});

test('10. Clean attendance record for Firestore strips prohibited fields like id, workspaceId', () => {
  const rec: any = {
    id: 'att_t1',
    date: '2026-12-13',
    session: 'Sáng',
    totalStudents: 2,
    presentCount: 2,
    excusedCount: 0,
    unexcusedCount: 0,
    lateCount: 0,
    absentSummary: 'Đầy đủ',
    recordedBy: 'Lớp trưởng',
    sourceTicketId: 't1',
    workspaceId: '12D6',
    classId: '12D6',
    academicYearId: '2026-2027',
    details: [],
  };

  const cleaned = cleanAttendanceRecordForFirestore(rec, 'u1', 'GVCN Duyệt');
  assert.strictEqual(cleaned.ownerUid, 'u1');
  assert.strictEqual((cleaned as any).id, undefined);
  assert.strictEqual((cleaned as any).workspaceId, undefined);
  assert.strictEqual((cleaned as any).classId, undefined);
  assert.strictEqual((cleaned as any).academicYearId, undefined);
  assert.strictEqual(cleaned.sourceTicketId, 't1');
});

test('ZIP81-2. Reject non-diem_danh ticket types', () => {
  const ticket: any = {
    id: 't1',
    type: 'thu_chi',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('diem_danh'));
});


test('ZIP81-3. Reject impossible calendar dates like February 31', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-02-31',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [{ studentId: 'S1', studentCode: 'HS01', status: 'present' }],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('lịch thực tế'));
});


test('ZIP81-4. Reject conflicting studentId and studentCode pointing to different students', () => {
  const ticket: any = {
    id: 't1',
    type: 'diem_danh',
    date: '2026-12-13',
    session: 'Sáng',
    ownerUid: 'u1',
    attendanceDetails: [
      { studentId: 'S1', studentCode: 'HS02', studentName: 'Nguyễn Văn An', status: 'present' },
    ],
  };
  const result = prepareAttendanceRecordFromTicket(ticket, roster, context);
  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('mâu thuẫn'));
});


test('ZIP81-6. Clean attendance record for Firestore omits weekLabel if missing and strips prohibited fields', () => {
  const rec: any = {
    id: 'att_t1',
    date: '2026-12-13',
    session: 'Sáng',
    totalStudents: 2,
    presentCount: 2,
    excusedCount: 0,
    unexcusedCount: 0,
    lateCount: 0,
    absentSummary: 'Đầy đủ',
    recordedBy: 'Lớp trưởng',
    sourceTicketId: 't1',
    workspaceId: '12D6',
    classId: '12D6',
    academicYearId: '2026-2027',
    details: [],
  };

  const cleaned = cleanAttendanceRecordForFirestore(rec, 'u1', 'GVCN Duyệt');
  assert.strictEqual(cleaned.ownerUid, 'u1');
  assert.strictEqual((cleaned as any).id, undefined);
  assert.strictEqual((cleaned as any).workspaceId, undefined);
  assert.strictEqual((cleaned as any).classId, undefined);
  assert.strictEqual((cleaned as any).academicYearId, undefined);
  assert.strictEqual((cleaned as any).weekLabel, undefined); // omitted because not present on rec
  assert.strictEqual(cleaned.sourceTicketId, 't1');
});

// Fixtures mirror writeMonitorTicket: owner and counts stored, document ID supplied
// from the snapshot; scope comes from the actual document path.
const fixture = () => ({id:'monitor_'+ 'a'.repeat(64),type:'diem_danh',date:'2026-12-13',session:'Sáng',ownerUid:'u1',weekLabel:'Tuần 14',totalStudents:2,presentCount:2,excusedCount:0,unexcusedCount:0,lateCount:1,unverifiedCount:0,attendanceDetails:[{studentId:'S1',studentCode:'HS01',studentName:'Nguyễn Văn An',teamId:1,status:'late',note:'Xe hỏng'},{studentId:'S2',studentCode:'HS02',studentName:'Trần Thị Bình',teamId:2,status:'present',note:''}]});
const prepare=(t:any=fixture(), r:any[]=roster, c=context)=>prepareAttendanceRecordFromTicket(t,r,c);
const record=()=>{const result=prepare();assert.equal(result.success,true);return result.attendanceRecord!;};
const ledger=()=>({...record(),ownerUid:'u1',createdAt:{seconds:1},updatedAt:{seconds:2}});
const invalid = (name:string, mutate:(t:any)=>void) => test(name,()=>{const t=fixture();mutate(t);assert.equal(prepare(t).success,false);});
invalid('Missing ownerUid',t=>delete t.ownerUid);
invalid('Wrong workspace',t=>t.workspaceId='other');
invalid('Wrong class',t=>t.classId='other');
invalid('Wrong academic year',t=>t.academicYearId='2025-2026');
invalid('Missing ticket type',t=>delete t.type);
invalid('Missing actual date',t=>{delete t.date;t.eventDate='2026-12-13';});
invalid('Source ID exceeds rules limit',t=>t.id='a'.repeat(101));
invalid('Invalid source ID characters',t=>t.id='a/b');
invalid('Bad explicit ID with correct name and code',t=>t.attendanceDetails[0].studentId='S99');
invalid('Bad explicit code with correct ID',t=>t.attendanceDetails[0].studentCode='HS99');
invalid('Name-only cannot match',t=>{delete t.attendanceDetails[0].studentId;delete t.attendanceDetails[0].studentCode;});
invalid('Missing code',t=>delete t.attendanceDetails[0].studentCode);
invalid('Wrong team in source',t=>t.attendanceDetails[0].teamId=2);
invalid('Missing student',t=>t.attendanceDetails.pop());
invalid('Wrong total',t=>t.totalStudents=46);
invalid('Wrong present count',t=>t.presentCount=1);
invalid('Wrong late count',t=>t.lateCount=0);
invalid('Wrong absence counts',t=>t.excusedCount=1);
invalid('Missing required count',t=>delete t.presentCount);
invalid('Unknown attendance',t=>t.attendanceDetails[0].status='unknown');
invalid('Unverified attendance',t=>t.attendanceDetails[0].status='unverified');
invalid('Unverified count contradicts details',t=>t.unverifiedCount=1);
invalid('Unknown count contradicts details',t=>t.unknownCount=1);
invalid('Null row fails without exception',t=>t.attendanceDetails[0]=null);
invalid('Invalid note type',t=>t.attendanceDetails[0].note={text:'x'});
test('Empty scope fails',()=>assert.equal(prepare(fixture(),roster,{...context,workspaceId:''}).success,false));
test('Year dash normalization',()=>assert.equal(prepare({...fixture(),academicYearId:'2026–2027'}).success,true));
test('Missing roster team fails',()=>assert.equal(prepare(fixture(),[{...roster[0],team:0},roster[1]]).success,false));
test('Duplicate roster codes fail',()=>assert.equal(prepare(fixture(),[roster[0],{...roster[1],code:'HS01'}]).success,false));
test('Duplicate roster IDs fail',()=>assert.equal(prepare(fixture(),[roster[0],{...roster[1],id:'S1'}]).success,false));
test('Historical roster mismatch is not silently corrected',()=>assert.equal(prepare(fixture(),[...roster,{id:'S3',code:'HS03',fullName:'HS C',team:1}]).success,false));
test('Document snapshot ID supplied independently of data',()=>{const {id,...data}=fixture();const snap={id,data:()=>data};assert.equal(prepare({...snap.data(),id:snap.id}).attendanceRecord?.sourceTicketId,id);});
test('Absent CP/KP counts match details',()=>{const t=fixture();t.attendanceDetails[0].status='excused';t.attendanceDetails[1].status='unexcused';t.presentCount=0;t.lateCount=0;t.excusedCount=1;t.unexcusedCount=1;const r=prepare(t);assert.equal(r.success,true);assert.equal(r.attendanceRecord?.excusedCount,1);});
test('Identical existing ledger, different row order, kept unchanged',()=>{const e=ledger();e.details!.reverse();const before=JSON.stringify(e);assert.equal(validateExistingAttendanceForSync(record(),e,'u1'),undefined);assert.equal(JSON.stringify(e),before);});
test('Existing ledger without source or details is blocked',()=>{const e=ledger();delete e.sourceTicketId;delete e.details;assert.ok(validateExistingAttendanceForSync(record(),e,'u1'));});
test('Different source blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),sourceTicketId:'other'},'u1')));
test('Same source with contradictory counts blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),presentCount:1},'u1')));
test('Same source with contradictory student status blocked',()=>{const e=ledger();e.details![0].status='present';assert.ok(validateExistingAttendanceForSync(record(),e,'u1'));});
test('Same source with missing details blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),details:[]},'u1')));
test('Same source with different owner blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),ownerUid:'other'},'u1')));
test('Same source with different session blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),session:'Chiều'},'u1')));
test('Same source with conflicting week blocked',()=>assert.ok(validateExistingAttendanceForSync(record(),{...ledger(),weekLabel:'Tuần 15'},'u1')));
test('Create payload exact allowlist, preserves timestamp argument and omits undefined',()=>{const ts={marker:'serverTimestamp'};const payload=cleanAttendanceRecordForFirestore(record(),'u1','GVCN',ts);assert.equal(payload.createdAt,ts);assert.deepEqual(Object.keys(payload).sort(),['ownerUid','date','session','totalStudents','presentCount','excusedCount','unexcusedCount','lateCount','absentSummary','recordedBy','sourceTicketId','details','weekLabel','createdAt'].sort());assert.ok(Object.values(payload).every(x=>x!==undefined));});

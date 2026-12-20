import test from 'node:test';
import assert from 'node:assert';
import { prepareDirectAttendanceRecord, validateExistingAttendanceInTransaction, attendanceDraftKey, fillUnrecordedPresent, localAttendanceDate, type DirectAttendanceInput } from '../src/utils/attendanceDirect';
import type { StudentRecord } from '../src/types/gvcn';

const roster: StudentRecord[] = [
  { id: 'S1', code: 'HS01', fullName: 'Nguyễn Văn An', team: 1, gender: 'Nam', dob: '2008-01-01', moetCode: 'M01', rosterOrder: 1, role: 'student', meritPoints: 0 },
  { id: 'S2', code: 'HS02', fullName: 'Trần Thị Bình', team: 2, gender: 'Nữ', dob: '2008-02-02', moetCode: 'M02', rosterOrder: 2, role: 'student', meritPoints: 0 },
];

test('1. Direct attendance success with present and late students', () => {
  const result = prepareDirectAttendanceRecord({
    date: '2026-12-13',
    session: 'Sáng',
    students: roster,
    draft: {
      S1: { status: 'present', note: '' },
      S2: { status: 'late', note: 'Đi muộn' },
    },
    ownerUid: 'u1',
    teacherName: 'Nguyễn Văn Giáo Viên',
  });

  assert.strictEqual(result.success, true);
  assert.strictEqual(result.attendanceRecord?.totalStudents, 2);
  assert.strictEqual(result.attendanceRecord?.presentCount, 2); // 1 present + 1 late
  assert.strictEqual(result.attendanceRecord?.lateCount, 1);
});

test('2. Unrecorded status blocks official save', () => {
  const result = prepareDirectAttendanceRecord({
    date: '2026-12-13',
    session: 'Sáng',
    students: roster,
    draft: {
      S1: { status: 'present', note: '' },
      S2: { status: 'unrecorded', note: '' },
    },
    ownerUid: 'u1',
    teacherName: 'Nguyễn Văn Giáo Viên',
  });

  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('chưa ghi nhận'));
});

test('3. Reject invalid calendar dates (e.g. 2026-02-31)', () => {
  const result = prepareDirectAttendanceRecord({
    date: '2026-02-31',
    session: 'Sáng',
    students: roster,
    draft: {
      S1: { status: 'present', note: '' },
      S2: { status: 'present', note: '' },
    },
    ownerUid: 'u1',
    teacherName: 'Nguyễn Văn Giáo Viên',
  });

  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('lịch thực tế'));
});

test('4. Reject duplicate students in roster', () => {
  const duplicateRoster = [...roster, roster[0]];
  const result = prepareDirectAttendanceRecord({
    date: '2026-12-13',
    session: 'Sáng',
    students: duplicateRoster,
    draft: {
      S1: { status: 'present', note: '' },
      S2: { status: 'present', note: '' },
    },
    ownerUid: 'u1',
    teacherName: 'Nguyễn Văn Giáo Viên',
  });

  assert.strictEqual(result.success, false);
  assert.ok(result.error?.includes('trùng lặp'));
});

const input = (): DirectAttendanceInput => ({ date:'2026-12-13',session:'Sáng',students:roster.map(s=>({...s})),draft:{S1:{status:'present',note:''},S2:{status:'late',note:'Đi muộn'}},ownerUid:'u1',teacherName:'Nguyễn Văn Giáo Viên' });
const payload = () => { const r=prepareDirectAttendanceRecord(input()); assert.ok(r.success && r.attendanceRecord); return r.attendanceRecord!; };
test('5. Transaction validation rejects overwriting synced ledger from Class Monitor', () => { const r=payload(); const v=validateExistingAttendanceInTransaction({...r,sourceTicketId:'t_class_monitor'},r); assert.equal(v.valid,false); assert.ok(v.error?.includes('Lớp trưởng')); });
test('6. Transaction validation allows identical idempotent save', () => { const r=payload(); assert.equal(validateExistingAttendanceInTransaction({...r,details:r.details.map(x=>({...x}))},r).valid,true); });
const invalid=(name:string, mutate:(i:DirectAttendanceInput)=>void)=>test(name,()=>{ const i=input(); mutate(i); assert.equal(prepareDirectAttendanceRecord(i).success,false); });
invalid('Reject empty owner',i=>i.ownerUid='');
invalid('Reject missing teacher name',i=>i.teacherName='');
invalid('Reject missing student ID',i=>i.students[0].id='');
invalid('Reject missing student code',i=>i.students[0].code='');
invalid('Reject duplicate codes',i=>i.students[1].code=i.students[0].code);
invalid('Reject missing name',i=>i.students[0].fullName='');
invalid('Reject missing team',i=>i.students[0].team=0);
invalid('Reject out of range team',i=>i.students[0].team=5);
invalid('Reject noninteger team',i=>i.students[0].team=1.5);
invalid('Reject unexpected draft student',i=>i.draft.S3={status:'present',note:''});
invalid('Reject missing draft student',i=>delete i.draft.S1);
invalid('Reject unknown status',i=>i.draft.S1.status='unknown');
invalid('Reject unverified status',i=>i.draft.S1.status='unverified');
invalid('Reject nonstring note',i=>{i.draft.S1.note=null as any;});
invalid('Reject invalid session',i=>{i.session='unknown' as any;});
invalid('Reject empty roster',i=>i.students=[]);
test('Create payload allowlist only; sourceTicketId and undefined absent',()=>{ const r=payload(); assert.deepEqual(Object.keys(r).sort(),['ownerUid','date','session','totalStudents','presentCount','excusedCount','unexcusedCount','lateCount','absentSummary','recordedBy','details'].sort()); assert.equal(Object.hasOwn(r,'sourceTicketId'),false); assert.equal(Object.values(r).includes(undefined as any),false); });
test('Late recorded in absentSummary and included in presentCount',()=>{const r=payload();assert.equal(r.presentCount,2);assert.equal(r.lateCount,1);assert.ok(r.absentSummary.includes('Đi muộn'));});
test('CP/KP totals consistent',()=>{const i=input();i.draft.S1.status='excused';i.draft.S2.status='unexcused';const r=prepareDirectAttendanceRecord(i).attendanceRecord!;assert.equal(r.presentCount,0);assert.equal(r.excusedCount,1);assert.equal(r.unexcusedCount,1);});
test('Missing ledger permits create',()=>assert.equal(validateExistingAttendanceInTransaction(null,payload()).valid,true));
test('Existing ledger with reversed detail order still identical',()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,details:[...r.details].reverse()},r).valid,true);});
test('Same totals but swapped student states rejected',()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,details:r.details.map((x,k)=>({...x,status:k?'present':'late'}))},r).valid,false);});
for (const [key,value] of [['ownerUid','other'],['date','2026-12-14'],['session','Chiều'],['totalStudents',3],['presentCount',1],['lateCount',0]] as const) test(`Ledger mismatch ${key} rejected`,()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,[key]:value},r).valid,false);});
for (const [key,value] of [['studentCode','other'],['studentName','other'],['teamId',4],['note','other']] as const) test(`Detail mismatch ${key} rejected`,()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,details:r.details.map((x,k)=>k?x:{...x,[key]:value})},r).valid,false);});
test('Ledger missing details rejected',()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,details:undefined},r).valid,false);});
test('Ledger duplicate IDs rejected',()=>{const r=payload();assert.equal(validateExistingAttendanceInTransaction({...r,details:[r.details[0],r.details[0]]},r).valid,false);});
test('Compare does not mutate existing ledger',()=>{const r=payload();const e={...r,createdAt:{seconds:1},updatedAt:{seconds:2}};const before=JSON.stringify(e);validateExistingAttendanceInTransaction(e,r);assert.equal(JSON.stringify(e),before);});
test('Draft keys isolate actor, owner, workspace, role, date, session',()=>{const base=['u','owner','ws','gvcn','2026-12-13','Sáng'] as const;const k=attendanceDraftKey(...base);for(let n=0;n<base.length;n++){const args=[...base] as [string,string,string,string,string,string];args[n]='other';assert.notEqual(attendanceDraftKey(...args),k);}});
test('Draft keys cannot collide through delimiter characters',()=>assert.notEqual(attendanceDraftKey('a:b','c','w','r','d','s'),attendanceDraftKey('a','b:c','w','r','d','s')));
test('Confirm present only fills unrecorded and keeps absent/late/note',()=>{const original={S1:{status:'excused' as const,note:'CP'},S2:{status:'late' as const,note:'late'},S3:{status:'unrecorded' as const,note:'note'}};const next=fillUnrecordedPresent(original,['S1','S2','S3','S4']);assert.deepEqual(next.S1,original.S1);assert.deepEqual(next.S2,original.S2);assert.deepEqual(next.S3,{status:'present',note:'note'});assert.deepEqual(next.S4,{status:'present',note:''});assert.equal(original.S3.status,'unrecorded');});
test('Calendar date uses local date parts',()=>assert.equal(localAttendanceDate(new Date(2026,11,15,0,5)), '2026-12-15'));

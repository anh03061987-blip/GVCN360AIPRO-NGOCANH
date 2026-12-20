/**
 * Comprehensive Test Suite for ROSTER-PERSISTENCE (ROSTER-FAST-02B)
 * Tests at least 20+ substantial scenarios including baseline payload preparation,
 * event persistence payloads, stable ID generation, validation rules, version conflicts,
 * and profile preservation.
 */

import test from 'node:test';
import assert from 'node:assert';
import {
  generateStableRosterEventId,
  prepareRosterSavePlan,
  sanitizePayload,
  prepareRosterBaselinePayload,
  prepareRosterEventPayload,
  validatePersistentBaseline,
  validatePersistentEvent,
  detectPersistenceVersionConflict,
  type RosterBaselineDoc,
  type RosterEventDoc,
} from '../src/utils/rosterPersistence';
import type { StudentProfile, RosterEvent, RosterTimelineContext } from '../src/utils/rosterTimeline';

const context: RosterTimelineContext = {
  workspaceId: '12D6',
  academicYearId: '2026-2027',
  academicYearStart: '2026-09-07',
  academicYearEnd: '2027-05-31',
};

const mockProfiles: StudentProfile[] = Array.from({ length: 46 }, (_, i) => ({
  id: `S${i + 1}`,
  code: `HS${String(i + 1).padStart(2, '0')}`,
  fullName: `Học Sinh ${i + 1}`,
  initialTeam: (i % 4) + 1,
  initialStatus: 'enrolled',
  workspaceId: '12D6',
  academicYearId: '2026-2027',
}));

test('1. Generate stable roster event ID correctly', () => {
  const id1 = generateStableRosterEventId('12D6', '2026-2027', 'S1', 'transferred_out', '2026-11-21');
  const id2 = generateStableRosterEventId('12D6', '2026-2027', 'S1', 'transferred_out', '2026-11-21');
  assert.strictEqual(id1, id2);
  assert.strictEqual(id1.includes('S1'), true);
  assert.strictEqual(id1.includes('transferred_out'), true);
});

test('2. Prepare roster baseline payload successfully', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  assert.strictEqual(baseline.id, 'baseline_12D6_2026-2027');
  assert.strictEqual(baseline.workspaceId, '12D6');
  assert.strictEqual(baseline.academicYearId, '2026-2027');
  assert.strictEqual(baseline.ownerUid, 'user_uid_123');
  assert.strictEqual(baseline.studentsCount, 46);
  assert.strictEqual(baseline.studentsSnapshot.length, 46);
  assert.strictEqual(baseline.version, 1);
});

test('3. Prepare roster baseline payload throws on missing ownerUid', () => {
  assert.throws(() => {
    prepareRosterBaselinePayload(mockProfiles, context, '', 1);
  });
});

test('4. Prepare roster event payload successfully', () => {
  const event: RosterEvent = {
    id: '',
    studentId: 'S46',
    studentCode: 'HS46',
    eventType: 'transferred_out',
    effectiveDate: '2026-11-21',
    reason: 'Chuyển trường',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
  };

  const payload = prepareRosterEventPayload(event, context, 'user_uid_123', 1);
  assert.strictEqual(payload.studentId, 'S46');
  assert.strictEqual(payload.version, 1);
  assert.notStrictEqual(payload.id, '');
});

test('5. Prepare roster event payload throws on missing studentId', () => {
  const event: RosterEvent = {
    id: '',
    studentId: '',
    studentCode: '',
    eventType: 'transferred_out',
    effectiveDate: '2026-11-21',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
  };

  assert.throws(() => {
    prepareRosterEventPayload(event, context, 'user_uid_123', 1);
  });
});

test('6. Validate persistent baseline document passes valid doc', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  const res = validatePersistentBaseline(baseline);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.errors.length, 0);
});

test('7. Validate persistent baseline document catches invalid fields', () => {
  const invalidDoc: Partial<RosterBaselineDoc> = {
    id: '',
    workspaceId: '',
    academicYearStart: 'invalid-date',
    studentsCount: -1,
    studentsSnapshot: [],
  };
  const res = validatePersistentBaseline(invalidDoc);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.errors.length >= 5, true);
});

test('8. Validate persistent event document passes valid doc', () => {
  const event: RosterEvent = {
    id: 'e1',
    studentId: 'S1',
    studentCode: 'HS01',
    eventType: 'dropped_out',
    effectiveDate: '2026-10-01',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
  };
  const eventDoc = prepareRosterEventPayload(event, context, 'user_uid_123', 1);

  const res = validatePersistentEvent(eventDoc);
  assert.strictEqual(res.valid, true);
});

test('9. Validate persistent event document catches invalid fields', () => {
  const invalidEvent: Partial<RosterEventDoc> = {
    id: '',
    studentId: '',
    effectiveDate: '2026-02-30',
    version: 0,
  };
  const res = validatePersistentEvent(invalidEvent);
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.errors.length > 0, true);
});

test('10. Detect persistence version conflict correctly', () => {
  assert.strictEqual(detectPersistenceVersionConflict(1, 1), false);
  assert.strictEqual(detectPersistenceVersionConflict(1, 2), true);
  assert.strictEqual(detectPersistenceVersionConflict(3, 2), true);
});

test('11. Profile preservation: student profiles remain intact after preparing baseline', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  assert.strictEqual(baseline.studentsSnapshot.find(p=>p.id==='S46')!.id, 'S46');
  assert.strictEqual(baseline.studentsSnapshot.find(p=>p.id==='S46')!.fullName, 'Học Sinh 46');
});

test('12. Sizing scenario: 46 down to 45 students persistence payload check', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  const leaveEvent: RosterEvent = {
    id: 'e_leave',
    studentId: 'S46',
    studentCode: 'HS46',
    eventType: 'transferred_out',
    effectiveDate: '2026-11-21',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
  };
  const eventPayload = prepareRosterEventPayload(leaveEvent, context, 'user_uid_123', 1);
  assert.strictEqual(baseline.studentsCount, 46);
  assert.strictEqual(eventPayload.studentId, 'S46');
  assert.strictEqual(eventPayload.eventType, 'transferred_out');
});

test('13. Wrong scope rejection in baseline payload creation', () => {
  const badContext = { ...context, workspaceId: '' };
  assert.throws(() => {
    prepareRosterBaselinePayload(mockProfiles, badContext, 'user_uid_123', 1);
  });
});

test('14. Duplicate save version increment check', () => {
  const b1 = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  const b2 = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 2);
  assert.strictEqual(b1.version, 1);
  assert.strictEqual(b2.version, 2);
  assert.strictEqual(b1.id, b2.id); // Same document ID, updated version
});

test('15. Stable ID rejects invalid workspace rather than replacing characters', () => {
  assert.throws(()=>generateStableRosterEventId('class/12@6', '2026-2027', 'S1', 'team_changed', '2026-10-01'));
});

test('16. Baseline students snapshot retains all initial properties', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'user_uid_123', 1);
  const firstStudent = baseline.studentsSnapshot[0];
  assert.strictEqual(firstStudent.id, 'S1');
  assert.strictEqual(firstStudent.code, 'HS01');
  assert.strictEqual(firstStudent.initialTeam, 1);
  assert.strictEqual(firstStudent.initialStatus, 'enrolled');
});

test('17. Event draft omits client-generated audit timestamp', () => {
  const event: RosterEvent = {
    id: '',
    studentId: 'S2',
    studentCode: 'HS02',
    eventType: 'returned',
    newTeam: 2,
    effectiveDate: '2026-10-15',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
  };
  const payload = prepareRosterEventPayload(event, context, 'user_uid_123', 1);
  assert.equal('persistedAt' in payload,false);
  assert.equal('adjustedAt' in payload,false);
});

test('18. Baseline payload includes confirmedBy metadata', () => {
  const baseline = prepareRosterBaselinePayload(mockProfiles, context, 'teacher_uid_999', 1);
  assert.strictEqual(baseline.confirmedBy, 'teacher_uid_999');
  assert.equal('confirmedAt' in baseline,false);
});

test('19. Validate persistent baseline catches missing snapshot array', () => {
  const badDoc = {
    id: 'baseline_12D6_2026-2027',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
    ownerUid: 'u1',
    academicYearStart: '2026-09-07',
    academicYearEnd: '2027-05-31',
    studentsCount: 1,
    studentsSnapshot: null as any,
    version: 1,
  };
  const res = validatePersistentBaseline(badDoc);
  assert.strictEqual(res.valid, false);
});

test('20. Validate persistent event catches missing eventType', () => {
  const badEvent = {
    id: 'e_bad',
    studentId: 'S1',
    effectiveDate: '2026-10-01',
    workspaceId: '12D6',
    academicYearId: '2026-2027',
    version: 1,
  };
  const res = validatePersistentEvent(badEvent as any);
  assert.strictEqual(res.valid, false);
});

const owner='teacher_1';
const leave:RosterEvent={id:'preview1',studentId:'S46',studentCode:'HS46',eventType:'dropped_out',effectiveDate:'2026-11-21',workspaceId:context.workspaceId,academicYearId:context.academicYearId,reason:'Chuyển sang học nghề'};
const plan=(events:RosterEvent[]=[leave])=>prepareRosterSavePlan(mockProfiles,events,context,owner,0);
test('21. Plan baseline and one new event without writing',()=>{const p=plan();assert.equal(p.baseline.studentsCount,46);assert.equal(p.newEvents.length,1);assert.equal(p.nextVersion,1);assert.equal(p.eventIds[0],p.newEvents[0].id);});
test('22. Reject wrong event scope',()=>assert.throws(()=>plan([{...leave,workspaceId:'other'}])));
test('23. Reject wrong year',()=>assert.throws(()=>plan([{...leave,academicYearId:'other'}])));
test('24. Reject out-of-year event',()=>assert.throws(()=>plan([{...leave,effectiveDate:'2026-09-01'}])));
test('25. Reject unknown event type',()=>assert.throws(()=>plan([{...leave,eventType:'other' as any}])));
test('26. Reject mismatched student code',()=>assert.throws(()=>plan([{...leave,studentCode:'HS01'}])));
test('27. Reject duplicate event with different preview ID',()=>assert.throws(()=>plan([leave,{...leave,id:'preview2'}])));
test('28. Reject contradictory history',()=>assert.throws(()=>plan([leave,{...leave,id:'preview2',effectiveDate:'2026-12-01'}])));
test('29. Same event different temporary ID yields same persistent ID',()=>assert.equal(plan().newEvents[0].id,plan([{...leave,id:'different'}]).newEvents[0].id));
test('30. Reject stale version',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles,[leave],context,owner,0,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents}));});
test('31. Repeated save same content is no-op',()=>{const p=plan();const r=prepareRosterSavePlan(mockProfiles,[leave],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents});assert.equal(r.noOp,true);assert.equal(r.nextVersion,1);assert.equal(r.newEvents.length,0);});
test('32. Reject removal of saved event',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles,[],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents}));});
test('33. Reject change to saved event reason',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles,[{...leave,reason:'changed'}],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents}));});
test('34. Reject incomplete server event manifest',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles,[leave],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:[]}));});
test('35. Reject altered baseline',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles.map((s,i)=>i===0?{...s,initialTeam:2}:s),[leave],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents}));});
test('36. Remove undefined recursively, retain null',()=>assert.deepEqual(sanitizePayload({a:undefined,b:{c:undefined,d:null}}),{b:{d:null}}));
test('37. No source audit time or undefined in prepared plan',()=>{const p=plan();assert.equal('newTeam' in p.newEvents[0],false);assert.equal('persistedAt' in p.newEvents[0],false);assert.equal('confirmedAt' in p.baseline,false);});
test('38. Reject invalid initial team',()=>assert.throws(()=>prepareRosterSavePlan(mockProfiles.map((s,i)=>i===0?{...s,initialTeam:undefined}:s),[leave],context,owner,0)));
test('39. Reject incomplete arrival history',()=>assert.throws(()=>prepareRosterSavePlan(mockProfiles.map((s,i)=>i===0?{...s,initialStatus:'transferred_in'}:s),[leave],context,owner,0)));
test('40. Reject blank reason',()=>assert.throws(()=>plan([{...leave,reason:' '}])));
test('41. Append new event without changing old event',()=>{const p=plan();const add:RosterEvent={...leave,id:'new',studentId:'S1',studentCode:'HS01',eventType:'team_changed',newTeam:2,effectiveDate:'2026-12-01'};const r=prepareRosterSavePlan(mockProfiles,[leave,add],context,owner,1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents});assert.equal(r.newEvents.length,1);assert.equal(r.nextVersion,2);});
test('42. Reject wrong owner of saved baseline',()=>{const p=plan();assert.throws(()=>prepareRosterSavePlan(mockProfiles,[leave],context,'other_owner',1,{baseline:p.baseline,eventIds:p.eventIds,events:p.newEvents}));});

/**
 * Comprehensive Test Suite for CROSS-FAST-03C.2 (Canonical Cross-Source Aggregation & Regression)
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  generateCanonicalEventId,
  computePointsForEvent,
  evaluateGroupingProposal as evaluateRaw,
  buildCanonicalAggregation,
  type ScoreConfiguration,
} from '../src/utils/crossSourceCanonical';
import type { NormalizedCrossSourceEvent } from '../src/types/crossSourceEvent';

const defaultConfig: ScoreConfiguration = {
  configVersion: 1, ownerUid:'teacher_1', workspaceId:'12D6', classId:'12D6', academicYearId:'2026-2027', effectiveFromWeek:1,effectiveThroughWeek:35,
  excusedAbsencePoints: 0,
  unexcusedAbsencePoints: -2,
  latenessPoints: -1,
  cleaningOmissionPoints: -1,
  speakingBonusPoints: 1,
  otherBonusPoints: 1,
  customCategoryPoints: { special_violation: -5 }, customCategoryKinds: { special_violation: 'deduction' },
};

const baseEvent: NormalizedCrossSourceEvent = {
  sourceEventId: 'src_1',
  candidateKey: 'cand_1',
  ownerUid: 'teacher_1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
  studentId: 'S1',
  studentCode: 'HS01',
  studentName: 'Học Sinh 1',
  teamId: 1,
  eventDate: '2026-11-20',
  weekNumber: 11,
  weekLabel: 'Tuần 11',
  session: 'morning',
  period: 1,
  eventDomain: 'attendance',
  eventCategoryKey: 'unexcused_absence',
  eventMatchGroup: 'absence',
  originalContent: 'Vắng không phép',
  normalizedContent: 'vang khong phep',
  sourceRole: 'lop_truong',
  sourceCollection: 'tickets',
  sourceRecordId: 'rec_1',
  sourceItemId: 'item_1',
  sourceStatus: 'approved',
  verificationStatus: 'approved',
  timePrecision: 'date_session_period',
  needsReconciliation: false,
  configuredPoint: -2,
  approvedPoint: -2,
  pointDeductionApplied: 0,
};

const decision=(incidentId:string,actor='teacher_1')=>({incidentId,confirmedBy:actor,confirmedAt:'2026-12-16T01:00:00Z'});
const evaluateGroupingProposal=(events:NormalizedCrossSourceEvent[],config:ScoreConfiguration,confirmed:boolean,actor:string)=>evaluateRaw(events,config,confirmed,actor,decision(events.map(e=>e.sourceEventId).sort().join('|'),actor));
test('1. Stable and distinct canonicalEventId generation across session/period/shift', () => {
  const id1 = generateCanonicalEventId('t1', 'w1', 'c1', 'y1', 's1', '2026-11-20', 'attendance', 'morning', 1, 'shift1', 'lateness','incident1');
  const id2 = generateCanonicalEventId('t1', 'w1', 'c1', 'y1', 's1', '2026-11-20', 'attendance', 'afternoon', 1, 'shift1', 'lateness','incident1');
  assert.notStrictEqual(id1, id2);
});

test('2. Excused absence always returns 0 points even if config specifies non-zero', () => {
  const badConfig: ScoreConfiguration = { ...defaultConfig, excusedAbsencePoints: 5 };
  assert.strictEqual(computePointsForEvent('excused_absence', 'attendance', badConfig), 0);
});

test('3. Compute points for unexcused absence uses config', () => {
  assert.strictEqual(computePointsForEvent('unexcused_absence', 'attendance', defaultConfig), -2);
});

test('4. Compute points for lateness uses config', () => {
  assert.strictEqual(computePointsForEvent('lateness', 'attendance', defaultConfig), -1);
});

test('5. Compute points for cleaning omission uses config', () => {
  assert.strictEqual(computePointsForEvent('cleaning_omission', 'cleaning', defaultConfig), -1);
});

test('6. Compute points for speaking bonus uses config', () => {
  assert.strictEqual(computePointsForEvent('speaking_bonus', 'academic', defaultConfig), 1);
});

test('7. Compute points for custom category uses config', () => {
  assert.strictEqual(computePointsForEvent('special_violation', 'emulation', defaultConfig), -5);
});

test('8. Evaluate grouping proposal succeeds when confirmed and matched', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', sourceRole: 'gvcn' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, true);
});

test('9. Evaluate grouping proposal fails without teacher confirmation', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, false, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('10. Reject grouping sources with different students', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', studentId: 'S2', studentCode: 'HS02' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('11. Reject grouping sources with different dates', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', eventDate: '2026-11-21' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('12. Reject grouping sources with cancelled or rejected status', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', sourceStatus: 'rejected' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('13. Reject grouping sources with session conflict', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', session: 'afternoon' as const };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('14. Reject grouping sources with period conflict', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', period: 3 };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(proposal.validToMerge, false);
});

test('15. Build canonical aggregation produces canonical record and orphan events', () => {
  const ev2 = { ...baseEvent, sourceEventId: 'src_2', sourceRole: 'gvcn' };
  const ev3 = { ...baseEvent, sourceEventId: 'src_3', studentId: 'S2', studentCode: 'HS02', studentName: 'Học Sinh 2' };
  const proposal = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([baseEvent, ev2, ev3], [proposal], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents.length, 1);
  assert.strictEqual(result.orphanEvents.length, 1);
});

test('16. One source cannot belong to two canonical events (conflict handling)', () => {
  const prop1 = evaluateGroupingProposal([baseEvent], defaultConfig, true, 'teacher_1');
  const prop2 = evaluateGroupingProposal([baseEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([baseEvent], [prop1, prop2], defaultConfig, 'teacher_1');
  assert.strictEqual(result.conflicts.length > 0, true);
});

test('17. Excused absence projects exactly 0 points', () => {
  const excusedEvent = { ...baseEvent, eventCategoryKey: 'excused_absence', approvedPoint:0, originalContent: 'Vắng có phép' };
  const prop = evaluateGroupingProposal([excusedEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([excusedEvent], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].projectedPoints, 0);
});

test('18. Bonus points project positive score', () => {
  const bonusEvent = { ...baseEvent, eventDomain: 'academic' as const, eventCategoryKey: 'speaking_bonus', eventMatchGroup:'speaking_bonus', originalContent: 'Phát biểu tốt' };
  const prop = evaluateGroupingProposal([bonusEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([bonusEvent], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].projectedPoints, 1);
});

test('19. Previously applied points recognized correctly', () => {
  const appliedEvent = { ...baseEvent, pointDeductionApplied: 0 as const };
  const prop = evaluateGroupingProposal([appliedEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([appliedEvent], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].previouslyAppliedPoints, null);
  assert.strictEqual(result.canonicalEvents[0].applicationStatus, 'unknown');
  assert.strictEqual(result.canonicalEvents[0].eligibleForOfficialApplication, false);
});

test('20. Audit trail recorded in confirmation info', () => {
  const prop = evaluateGroupingProposal([baseEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([baseEvent], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].confirmation.auditTrail.length > 0, true);
});

test('21. Score config change updates projected points', () => {
  const strictConfig: ScoreConfiguration = { ...defaultConfig, unexcusedAbsencePoints: -4 };
  const prop = evaluateGroupingProposal([baseEvent], strictConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([baseEvent], [prop], strictConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].projectedPoints, -4);
});

test('22. Unverified source flags reconciliation flag on canonical event', () => {
  const unverified = { ...baseEvent, eventCategoryKey: 'unverified_absence', originalContent: 'Vắng chưa xác minh' };
  const prop = evaluateGroupingProposal([unverified], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([unverified], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents.length, 0);
  assert.ok(result.conflicts.length);
  assert.strictEqual(computePointsForEvent('unverified_absence','attendance',defaultConfig),null);
});

test('23. Different classes cannot be merged', () => {
  const ev2 = { ...baseEvent, workspaceId: '12D7', classId: '12D7' };
  const prop = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(prop.validToMerge, false);
});

test('24. Different academic years cannot be merged', () => {
  const ev2 = { ...baseEvent, academicYearId: '2025-2026' };
  const prop = evaluateGroupingProposal([baseEvent, ev2], defaultConfig, true, 'teacher_1');
  assert.strictEqual(prop.validToMerge, false);
});

test('25. Empty event list returns empty aggregation', () => {
  const result = buildCanonicalAggregation([], [], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents.length, 0);
});

test('26. Multiple violations in a day for same student remain distinct canonical events', () => {
  const ev1 = { ...baseEvent, sourceEventId: 'v1', eventCategoryKey: 'lateness', eventMatchGroup:'lateness', originalContent: 'Đi muộn', session: 'morning' as const, period: 1 };
  const ev2 = { ...baseEvent, sourceEventId: 'v2', eventCategoryKey: 'lateness', eventMatchGroup:'lateness', originalContent: 'Đi muộn', session: 'afternoon' as const, period: 1 };
  const p1 = evaluateGroupingProposal([ev1], defaultConfig, true, 'teacher_1');
  const p2 = evaluateGroupingProposal([ev2], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([ev1, ev2], [p1, p2], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents.length, 2);
  assert.notEqual(result.canonicalEvents[0].canonicalEventId,result.canonicalEvents[1].canonicalEventId);
});

test('27. Duplicate sourceEventId handling in aggregation input', () => {
  const evDuplicate = { ...baseEvent, sourceEventId: 'src_1' };
  const p1 = evaluateGroupingProposal([baseEvent], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([baseEvent, evDuplicate], [p1], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents.length, 1);
});

test('28. Unapproved pending status source results in rejection during proposal evaluation', () => {
  const pendingEv = { ...baseEvent, sourceStatus: 'pending' };
  const prop = evaluateGroupingProposal([pendingEv], defaultConfig, true, 'teacher_1');
  assert.strictEqual(prop.validToMerge, false);
});

test('29. Cleaning omission category maps correctly to points', () => {
  const cleanEv = { ...baseEvent, eventDomain: 'cleaning' as const, eventCategoryKey: 'cleaning_omission', eventMatchGroup:'cleaning_omission' };
  const prop = evaluateGroupingProposal([cleanEv], defaultConfig, true, 'teacher_1');
  const result = buildCanonicalAggregation([cleanEv], [prop], defaultConfig, 'teacher_1');
  assert.strictEqual(result.canonicalEvents[0].projectedPoints, -1);
});

test('30. Actor UID mismatch rejects grouping proposal', () => {
  const prop = evaluateGroupingProposal([baseEvent], defaultConfig, true, 'wrong_teacher');
  assert.strictEqual(prop.validToMerge, false);
});

// Regression tests from ZIP 105 audit. All records are synthetic.
const alt={...baseEvent,sourceEventId:'src_2',sourceRecordId:'rec_2'};
const proposal=(events:NormalizedCrossSourceEvent[],id='D1',config=defaultConfig)=>evaluateRaw(events,config,true,'teacher_1',decision(id));
const aggregate=(events:NormalizedCrossSourceEvent[],props:ReturnType<typeof proposal>[],config=defaultConfig)=>buildCanonicalAggregation(events,props,config,'teacher_1');
test('31. Same time and category, distinct explicitly confirmed incidents have distinct IDs',()=>{
 const r=aggregate([baseEvent,alt],[proposal([baseEvent],'D1'),proposal([alt],'D2')]);assert.equal(r.canonicalEvents.length,2);assert.notEqual(r.canonicalEvents[0].canonicalEventId,r.canonicalEvents[1].canonicalEventId);
});
test('32. Appending a source with the same decision preserves preview ID',()=>{assert.equal(proposal([baseEvent]).canonicalEventId,proposal([alt,baseEvent]).canonicalEventId);});
test('33. Tuple encoding avoids delimiter collision',()=>{const f=(a:string,b:string)=>generateCanonicalEventId(a,b,'c','y','s','2026-11-20','attendance','morning',1,'','lateness','D');assert.notEqual(f('a_b','c'),f('a','b_c'));});
test('34. Missing source rejects entire group',()=>{const r=aggregate([baseEvent],[proposal([baseEvent,alt])]);assert.equal(r.canonicalEvents.length,0);assert.equal(Object.keys(r.sourceUsageMap).length,0);});
test('35. Changed snapshot rejects entire group',()=>{const r=aggregate([baseEvent,{...alt,originalContent:'changed'}],[proposal([baseEvent,alt])]);assert.equal(r.canonicalEvents.length,0);});
test('36. Conflicting duplicate snapshot rejects group even when original exists',()=>{const r=aggregate([baseEvent,alt,{...alt,approvedPoint:-3}],[proposal([baseEvent,alt])]);assert.equal(r.canonicalEvents.length,0);});
test('37. Tampered validToMerge flag is not authorization',()=>{const e={...alt,sourceStatus:'pending'};const p=proposal([baseEvent,e]);assert.equal(p.validToMerge,false);assert.equal(aggregate([baseEvent,e],[{...p,validToMerge:true}]).canonicalEvents.length,0);});
test('38. Tampered canonical ID rejected',()=>{assert.equal(aggregate([baseEvent],[{...proposal([baseEvent]),canonicalEventId:'fake'}]).canonicalEvents.length,0);});
test('39. Actor mismatch rejected at aggregation',()=>{assert.equal(buildCanonicalAggregation([baseEvent],[proposal([baseEvent])],defaultConfig,'other').canonicalEvents.length,0);});
test('40. Missing confirmation timestamp cannot synthesize confirmation',()=>{assert.equal(evaluateRaw([baseEvent],defaultConfig,true,'teacher_1').validToMerge,false);});
test('41. Missing time rejects even a single source',()=>{assert.equal(proposal([{...baseEvent,session:'unknown',timePrecision:'date_only',period:null}]).validToMerge,false);});
test('42. Pairwise potential match is not exact',()=>{assert.equal(proposal([baseEvent,{...alt,candidateKey:'other'}]).validToMerge,false);});
test('43. Pending verification and recorded sources remain unresolved',()=>{for(const e of [{...baseEvent,verificationStatus:'pending' as const},{...baseEvent,sourceStatus:'recorded',verificationStatus:'recorded' as const}])assert.equal(proposal([e]).validToMerge,false);});
test('44. CP/KP conflict rejects whole proposal',()=>{assert.equal(proposal([baseEvent,{...alt,eventCategoryKey:'excused_absence',approvedPoint:0}]).validToMerge,false);});
test('45. Different team or week rejects group',()=>{for(const e of [{...alt,teamId:2},{...alt,weekNumber:12}])assert.equal(proposal([baseEvent,e]).validToMerge,false);});
test('46. Overlap blocks both groups independently of ordering',()=>{const third={...alt,sourceEventId:'src_3'};const a=proposal([baseEvent,alt],'A'),b=proposal([alt,third],'B');const r=aggregate([baseEvent,alt,third],[a,b]);assert.equal(r.canonicalEvents.length,0);assert.deepEqual(r,aggregate([third,alt,baseEvent],[b,a]));});
test('47. Same decision ID cannot represent two disjoint groups in a batch',()=>{assert.equal(aggregate([baseEvent,alt],[proposal([baseEvent]),proposal([alt])]).canonicalEvents.length,0);});
test('48. Missing category, NaN and wrong sign never default to score',()=>{assert.equal(computePointsForEvent('not_configured','emulation',defaultConfig),null);assert.equal(computePointsForEvent('lateness','attendance',{...defaultConfig,latenessPoints:NaN}),null);assert.equal(computePointsForEvent('lateness','attendance',{...defaultConfig,latenessPoints:5}),null);});
test('49. Configuration scope, version and effective week validated',()=>{for(const c of [{...defaultConfig,workspaceId:'other'},{...defaultConfig,configVersion:0},{...defaultConfig,effectiveFromWeek:12}])assert.equal(proposal([baseEvent],'D1',c).validToMerge,false);});
test('50. Config change after confirmation requires new preview',()=>{assert.equal(aggregate([baseEvent],[proposal([baseEvent])],{...defaultConfig,unexcusedAbsencePoints:-8}).canonicalEvents.length,0);});
test('51. Historical scoring always unknown even when approvedPoint exists',()=>{const e=aggregate([baseEvent,alt],[proposal([baseEvent,alt])]).canonicalEvents[0];assert.equal(e.projectedPoints,-2);assert.equal(e.previouslyAppliedPoints,null);assert.equal(e.officialPoints,null);assert.equal(e.eligibleForOfficialApplication,false);assert.equal(e.needsReconciliation,true);});
test('52. Unknown category remains visible with null projected score',()=>{const e={...baseEvent,eventCategoryKey:'unmapped',eventMatchGroup:'unmapped'};assert.equal(aggregate([e],[proposal([e])]).canonicalEvents[0].projectedPoints,null);});
test('53. Identical duplicate reads and repeated source claims inside one proposal deduplicate',()=>{const r=aggregate([baseEvent,baseEvent],[proposal([baseEvent,baseEvent])]);assert.equal(r.canonicalEvents[0].sourceEventIds.length,1);assert.equal(r.orphanEvents.length,0);});
test('54. Invalid actual date rejected',()=>{assert.equal(proposal([{...baseEvent,eventDate:'2026-02-30'}]).validToMerge,false);});
test('55. Source field order is not a snapshot conflict',()=>{const reordered=Object.fromEntries(Object.entries(baseEvent).reverse()) as unknown as NormalizedCrossSourceEvent;assert.equal(aggregate([baseEvent,reordered],[proposal([baseEvent])]).canonicalEvents.length,1);});
test('56. CP source with historical nonzero approval needs reconciliation',()=>{assert.equal(proposal([{...baseEvent,eventCategoryKey:'excused_absence'}]).validToMerge,false);});
test('57. Same supplied time preserved; no automatic system timestamp',()=>{const r=aggregate([baseEvent],[proposal([baseEvent])]);assert.equal(r.canonicalEvents[0].confirmation.confirmedAt,decision('D1').confirmedAt);});
test('58. Unknown custom score sign is not inferred',()=>{assert.equal(computePointsForEvent('special_violation','emulation',{...defaultConfig,customCategoryKinds:undefined}),null);});

/**
 * Comprehensive Test Suite for CROSS-FAST-03C.4.4 (`canonical-preview-session.test.ts`)
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  stableSnapshot,
  validateSessionPermissionsAndScope,
  createSourceSnapshot,
  processConfirmedSessionGroups,
  type SessionContextScope,
} from '../src/utils/canonicalPreviewSession';
import type { NormalizedCrossSourceEvent } from '../src/types/crossSourceEvent';
import type { ScoreConfiguration, GroupingProposal, DecisionInput } from '../src/utils/crossSourceCanonical';
import { evaluateGroupingProposal } from '../src/utils/crossSourceCanonical';

const validScope: SessionContextScope = {
  ownerUid: 'teacher_1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
  sessionKind: 'teacher',
  teacherAccessState: 'approved',
  userRootReady: true,
  classConfigLoaded: true,
  needsFirstWorkspaceSetup: false,
  activeRoleId: 'gvcn',
  isRealOfficer: false,
  isTeacherApproved: true,
};

const sampleConfig: ScoreConfiguration = {
  configVersion: 1,
  ownerUid: 'teacher_1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
  effectiveFromWeek: 1,
  effectiveThroughWeek: 35,
  excusedAbsencePoints: 0,
  unexcusedAbsencePoints: -2,
  latenessPoints: -1,
  cleaningOmissionPoints: -1,
  speakingBonusPoints: 1,
  otherBonusPoints: 1,
};

const sampleEvent: NormalizedCrossSourceEvent = {
  sourceEventId: 'ev_1',
  ownerUid: 'teacher_1',
  workspaceId: '12D6',
  classId: '12D6',
  academicYearId: '2026-2027',
  studentId: 'st_1',
  studentCode: 'HS001',
  studentName: 'Nguyễn Văn A',
  teamId: 1,
  sourceCollection: 'flexible_records',
  sourceRecordId: 'rec_1',
  eventDomain: 'emulation',
  eventCategoryKey: 'lateness',
  eventMatchGroup: 'violation',
  candidateKey: 'k1',
  eventDate: '2026-11-16',
  weekNumber: 11,
  weekLabel: 'Tuần 11',
  session: 'morning',
  period: 1,
  timePrecision: 'date_session_period',
  sourceRole: 'team_leader',
  normalizedContent: 'di muon',
  originalContent: 'Đi muộn',
  sourceStatus: 'approved',
  verificationStatus: 'approved',
  needsReconciliation: false,
  reconciliationNote: '',
  pointDeductionApplied: 0,
  approvedPoint: null,
  configuredPoint: -1,
};

const sampleDecision: DecisionInput = {
  incidentId: 'inc_1',
  confirmedBy: 'teacher_1',
  confirmedAt: '2026-12-15T12:00:00.000Z',
};

const sampleProposal = evaluateGroupingProposal([sampleEvent], sampleConfig, true, 'teacher_1', sampleDecision);

test('1. Stable snapshot differentiates null, undefined and NaN correctly', () => {
  assert.notEqual(stableSnapshot(null), stableSnapshot(undefined));
  assert.notEqual(stableSnapshot(null), stableSnapshot(NaN));
  assert.strictEqual(stableSnapshot(NaN), 'number:NaN');
  assert.strictEqual(stableSnapshot(null), 'null');
  assert.strictEqual(stableSnapshot(undefined), 'undefined');
});

test('2. Stable snapshot is independent of object key order', () => {
  const objA = { b: 2, a: 1 };
  const objB = { a: 1, b: 2 };
  assert.strictEqual(stableSnapshot(objA), stableSnapshot(objB));
});

test('3. Validate session permissions and scope succeeds for approved gvcn', () => {
  const res = validateSessionPermissionsAndScope(validScope);
  assert.strictEqual(res.valid, true);
});

test('4. Validate session permissions rejects non-teacher or unapproved state', () => {
  const res = validateSessionPermissionsAndScope({ ...validScope, teacherAccessState: 'pending' });
  assert.strictEqual(res.valid, false);
});

test('5. Process confirmed session group successfully', () => {
  const result = processConfirmedSessionGroups(
    [],
    [sampleEvent],
    sampleProposal,
    sampleDecision,
    validScope,
    sampleConfig,
    11,
    []
  );
  assert.strictEqual(result.confirmedGroups.length, 1);
  assert.strictEqual(result.confirmedGroups[0].incidentId, 'inc_1');
});

test('6. Overlap with existing confirmed group source rejects new group and keeps old', () => {
  const initial = processConfirmedSessionGroups(
    [],
    [sampleEvent],
    sampleProposal,
    sampleDecision,
    validScope,
    sampleConfig,
    11,
    []
  );

  const event2: NormalizedCrossSourceEvent = { ...sampleEvent, sourceEventId: 'ev_2', originalContent: 'Đi muộn lần 2' };
  const decision2: DecisionInput = { incidentId: 'inc_2', confirmedBy: 'teacher_1', confirmedAt: new Date().toISOString() };
  const proposal2 = evaluateGroupingProposal([sampleEvent, event2], sampleConfig, true, 'teacher_1', decision2);

  const result = processConfirmedSessionGroups(
    initial.confirmedGroups,
    [sampleEvent, event2],
    proposal2,
    decision2,
    validScope,
    sampleConfig,
    11,
    []
  );

  // Should reject new group due to source overlap and keep the old group (length 1, inc_1)
  assert.strictEqual(result.confirmedGroups.length, 1);
  assert.strictEqual(result.confirmedGroups[0].incidentId, 'inc_1');
});

test('7. Duplicate incidentId is rejected', () => {
  const initial = processConfirmedSessionGroups(
    [],
    [sampleEvent],
    sampleProposal,
    sampleDecision,
    validScope,
    sampleConfig,
    11,
    []
  );

  const event2: NormalizedCrossSourceEvent = { ...sampleEvent, sourceEventId: 'ev_2' };
  const proposal2 = evaluateGroupingProposal([event2], sampleConfig, true, 'teacher_1', sampleDecision);

  const result = processConfirmedSessionGroups(
    initial.confirmedGroups,
    [sampleEvent, event2],
    proposal2,
    sampleDecision, // same incidentId 'inc_1'
    validScope,
    sampleConfig,
    11,
    []
  );

  assert.strictEqual(result.confirmedGroups.length, 1);
  assert.strictEqual(result.confirmedGroups[0].incidentId, 'inc_1');
});

test('8. Source content change invalidates confirmed session group', () => {
  const initial = processConfirmedSessionGroups(
    [],
    [sampleEvent],
    sampleProposal,
    sampleDecision,
    validScope,
    sampleConfig,
    11,
    []
  );

  const mutatedEvent = { ...sampleEvent, originalContent: 'Đã đổi nội dung' };
  const event3: NormalizedCrossSourceEvent = { ...sampleEvent, sourceEventId: 'ev_3', originalContent: 'Đi muộn 3' };
  const decision3: DecisionInput = { incidentId: 'inc_3', confirmedBy: 'teacher_1', confirmedAt: new Date().toISOString() };
  const proposal3 = evaluateGroupingProposal([event3], sampleConfig, true, 'teacher_1', decision3);

  const result = processConfirmedSessionGroups(
    initial.confirmedGroups,
    [mutatedEvent, event3],
    proposal3,
    decision3,
    validScope,
    sampleConfig,
    11,
    []
  );

  // Old group invalidated because source snapshot changed; new group added (total 1, inc_3)
  assert.strictEqual(result.confirmedGroups.length, 1);
  assert.strictEqual(result.confirmedGroups[0].incidentId, 'inc_3');
});

// CROSS-FAST-03C.4.5: independent regressions; all eight original tests retained.
import { revalidateConfirmedSessionGroups, selectCurrentSources } from '../src/utils/canonicalPreviewSession';
import { isVerifiedPreviewSnapshot, previewReadsReady, resolveVerifiedPreviewWeek, validatePreviewCriterion } from '../src/utils/canonicalPreviewInputs';
import type { FlexibleEmulationConfig, FlexibleEmulationRecord } from '../src/types/gvcn';
const fixtureHistory = (version: number, week: number, points: number): FlexibleEmulationConfig => ({
  id: `v${version}`, ownerUid: validScope.ownerUid, workspaceId: validScope.workspaceId,
  emulationMethod:'flexible_points', version, effectiveFromWeek:week, effectiveDate:'2026-09-07', updatedBy:'teacher_1', updatedAtMs:1,
  basePoints:100, commonViolationPoints:10, speakingPoints:1, rankingMode:'total', allowExceedBase:true, allowNegative:true,
  commonViolationRequiresApproval:true, speakingRequiresApproval:true, semester1EndWeek:18,
  commonViolations:[{id:'cv_late',name:'Đi muộn',synonyms:['Đi học muộn'],points,active:true}], specialViolations:[], otherBonusCatalog:[]
});
const history = [fixtureHistory(1,1,10),fixtureHistory(2,12,20)];
const resolveHistory = (h: FlexibleEmulationConfig[]) => (week:number) => resolveVerifiedPreviewWeek(h,week,validScope).value;
const resolver = resolveHistory(history);
const ev2 = {...sampleEvent,sourceEventId:'ev_2',sourceRecordId:'rec_2',weekNumber:12,eventDate:'2026-11-23'};
const dec2 = {...sampleDecision,incidentId:'inc_2'};
const p1 = evaluateGroupingProposal([sampleEvent],resolver(11)!.config,true,validScope.ownerUid,sampleDecision);
const p2 = evaluateGroupingProposal([ev2],resolver(12)!.config,true,validScope.ownerUid,dec2);
const first = processConfirmedSessionGroups([], [sampleEvent,ev2],p1,sampleDecision,validScope,resolver,11,[]).confirmedGroups;
const both = processConfirmedSessionGroups(first,[sampleEvent,ev2],p2,dec2,validScope,resolver,12,[]).confirmedGroups;
const recheck = (events: NormalizedCrossSourceEvent[] = [sampleEvent,ev2], scope=validScope, configs=resolver, copies:NormalizedCrossSourceEvent[]=[]) => revalidateConfirmedSessionGroups(both,events,scope,configs,copies).confirmedGroups;
const check = (proposal=p1, decision=sampleDecision, week=11, events=[sampleEvent,ev2], copies:NormalizedCrossSourceEvent[]=[]) => processConfirmedSessionGroups([],events,proposal,decision,validScope,resolver,week,copies).confirmedGroups;
test('9. Revoked permission clears all groups, even on rejected proposal',()=>assert.equal(processConfirmedSessionGroups(both,[sampleEvent,ev2],p1,sampleDecision,{...validScope,isTeacherApproved:false},resolver,11,[]).confirmedGroups.length,0));
test('10. Cross-week resolver preserves earlier group with correct configuration',()=>{assert.equal(first.length,1);assert.equal(both.length,2);assert.deepEqual(both.map(g=>g.canonicalRecord.projectedPoints),[-10,-20]);});
test('11. Verification change invalidates source and its group',()=>{assert.notEqual(createSourceSnapshot(sampleEvent),createSourceSnapshot({...sampleEvent,verificationStatus:'rejected'}));assert.deepEqual(recheck([{...sampleEvent,verificationStatus:'rejected'},ev2]).map(g=>g.incidentId),['inc_2']);});
test('12. Source criterion ID is snapshotted',()=>assert.notEqual(createSourceSnapshot({...sampleEvent,sourceCategoryId:'a'}),createSourceSnapshot({...sampleEvent,sourceCategoryId:'b'})));
test('13. Source academic year is snapshotted and scope checked',()=>{const altered={...sampleEvent,academicYearId:'2027-2028'};assert.notEqual(createSourceSnapshot(sampleEvent),createSourceSnapshot(altered));assert.equal(recheck([altered,ev2]).length,1);});
test('14. Reject proposal/decision mismatch',()=>assert.equal(check(p1,dec2).length,0));
test('15. Reject wrong week',()=>assert.equal(check(p1,sampleDecision,12).length,0));
test('16. Valid control, preview only',()=>{assert.equal(check().length,1);assert.equal(check()[0].canonicalRecord.eligibleForOfficialApplication,false);assert.equal(check()[0].canonicalRecord.officialPoints,null);});
test('17. Missing earlier source invalidates only its group',()=>assert.deepEqual(recheck([ev2]).map(g=>g.incidentId),['inc_2']));
test('18. Exact duplicate ID and conflicting ID both rejected',()=>{assert.equal(check(p1,sampleDecision,11,[sampleEvent,sampleEvent]).length,0);assert.equal(check(p1,sampleDecision,11,[sampleEvent,{...sampleEvent,originalContent:'Changed'}]).length,0);});
test('19. Linked copy cannot become independent incident',()=>assert.equal(check(p1,sampleDecision,11,[sampleEvent,ev2],[sampleEvent]).length,0));
test('20. Changed link invalidates original group even without changed source',()=>{const linked={original:sampleEvent,copy:ev2};const groups=revalidateConfirmedSessionGroups(first,[sampleEvent,ev2],validScope,resolver,[ev2],[linked]);assert.equal(groups.confirmedGroups.length,0);});
test('21. Existing linked evidence unchanged preserves group',()=>{const link={original:sampleEvent,copy:ev2};const g=processConfirmedSessionGroups([], [sampleEvent,ev2],p1,sampleDecision,validScope,resolver,11,[ev2],[link]).confirmedGroups;assert.equal(g.length,1);assert.equal(revalidateConfirmedSessionGroups(g,[sampleEvent,ev2],validScope,resolver,[ev2],[link]).confirmedGroups.length,1);});
test('22. Change of same-version historical content invalidates only affected week',()=>{const changed=resolveHistory([{...history[0],basePoints:120},history[1]]);assert.deepEqual(recheck(undefined,validScope,changed).map(g=>g.incidentId),['inc_2']);});
test('23. Missing historical week clears only unverifiable group',()=>assert.deepEqual(recheck(undefined,validScope,resolveHistory([history[1]])).map(g=>g.incidentId),['inc_2']));
test('24. Changing scope invalidates both groups',()=>assert.equal(recheck(undefined,{...validScope,workspaceId:'other'}).length,0));
test('25. Cache, pending writes and missing metadata not verified',()=>{assert.equal(isVerifiedPreviewSnapshot({fromCache:true,hasPendingWrites:false}),false);assert.equal(isVerifiedPreviewSnapshot({fromCache:false,hasPendingWrites:true}),false);assert.equal(isVerifiedPreviewSnapshot(undefined),false);assert.equal(isVerifiedPreviewSnapshot({fromCache:false,hasPendingWrites:false}),true);});
test('26. Read readiness requires exact key and all verified collections',()=>{const reads={key:'s',students:[],tickets:[],attendance:[],records:[],history:[]};assert.equal(previewReadsReady(reads,'s','s'),true);assert.equal(previewReadsReady(reads,'x','x'),false);assert.equal(previewReadsReady(reads,'s','x'),false);assert.equal(previewReadsReady({...reads,history:undefined},'s','s'),false);});
test('27. Current config never replaces history',()=>{assert.equal(resolveVerifiedPreviewWeek([{...history[0],id:'current'}],11,validScope).value,null);assert.equal(resolveVerifiedPreviewWeek([],11,validScope).value,null);});
test('28. Wrong workspace or unverified class cannot resolve history',()=>{assert.equal(resolveVerifiedPreviewWeek(history,11,{...validScope,workspaceId:'wrong'}).value,null);assert.equal(resolveVerifiedPreviewWeek(history,11,{...validScope,classConfigLoaded:false}).value,null);});
test('29. Overlap and reused incident ID preserve existing earlier group',()=>{assert.deepEqual(processConfirmedSessionGroups(first,[sampleEvent,ev2],p1,sampleDecision,validScope,resolver,11,[]).confirmedGroups.map(g=>g.incidentId),['inc_1']);const wrong=evaluateGroupingProposal([ev2],resolver(12)!.config,true,validScope.ownerUid,sampleDecision);assert.equal(processConfirmedSessionGroups(first,[sampleEvent,ev2],wrong,sampleDecision,validScope,resolver,12,[]).confirmedGroups.length,1);});
test('30. Stale proposal with identical ID and changed source is rejected',()=>assert.equal(check(p1,sampleDecision,11,[{...sampleEvent,sourceCategoryId:'new'},ev2]).length,0));
test('31. Source snapshot includes sourceRecordId, precision and link metadata',()=>{for(const changed of [{sourceRecordId:'x'},{timePrecision:'date_session' as const},{sourceTicketId:'other'},{attendanceRefId:'other'}])assert.notEqual(createSourceSnapshot(sampleEvent),createSourceSnapshot({...sampleEvent,...changed}));});
test('32. Exact criterion mapping rejects wrong ID, inactive criterion and multi-turn record',()=>{const event={...sampleEvent,sourceCollection:'flexible_emulation_records',sourceCategoryId:'cv_late'};const rec={id:sampleEvent.sourceRecordId,categoryId:'cv_late',quantity:1,eventType:'common_violation'} as FlexibleEmulationRecord;const resolved=resolveVerifiedPreviewWeek(history,11,validScope);assert.equal(validatePreviewCriterion(event,[rec],resolved),null);assert.notEqual(validatePreviewCriterion({...event,sourceCategoryId:'cv_other'},[rec],resolved),null);assert.notEqual(validatePreviewCriterion(event,[{...rec,quantity:2}],resolved),null);const inactive=[{...history[0],commonViolations:[{...history[0].commonViolations[0],active:false}]},history[1]];assert.notEqual(validatePreviewCriterion(event,[rec],resolveVerifiedPreviewWeek(inactive,11,validScope)),null);});
test('33. Guard also invalidates previously confirmed group on source business change',()=>assert.equal(revalidateConfirmedSessionGroups(both,[sampleEvent,ev2],validScope,resolver,[],[],e=>e.sourceEventId==='ev_1'?'changed':null).confirmedGroups.length,1));
test('34. Source selection rejects wrong scope, week, missing or duplicate IDs',()=>{assert.equal(selectCurrentSources(['ev_1'],[sampleEvent],validScope,12,[]),null);assert.equal(selectCurrentSources(['ev_1'],[sampleEvent],{...validScope,classId:'wrong'},11,[]),null);assert.equal(selectCurrentSources(['missing'],[sampleEvent],validScope,11,[]),null);assert.equal(selectCurrentSources(['ev_1','ev_1'],[sampleEvent],validScope,11,[]),null);});
test('35. Malformed historical criteria cannot crash preview resolver',()=>{const malformed={...history[0],specialViolations:[{id:'sv_bad',active:true,points:10,name:42,synonyms:[]}]} as unknown as FlexibleEmulationConfig;assert.equal(resolveVerifiedPreviewWeek([malformed],11,validScope).value,null);});
test('36. Bonus category must match exact normalized source ID and content, with no invented points',()=>{const event={...sampleEvent,sourceCollection:'flexible_emulation_records',sourceCategoryId:'bn_help',eventDomain:'academic' as const,eventCategoryKey:'other_bonus:["bn_help","giup ban"]'};const rec={id:sampleEvent.sourceRecordId,categoryId:'bn_help',quantity:1,eventType:'other_bonus',originalContent:'Giúp bạn'} as FlexibleEmulationRecord;const h={...history[0],otherBonusCatalog:[{id:'bn_help',name:'Giúp bạn',description:'',active:true}]};const resolved=resolveVerifiedPreviewWeek([h],11,validScope);assert.equal(validatePreviewCriterion(event,[rec],resolved),null);assert.notEqual(validatePreviewCriterion({...event,eventCategoryKey:'other_bonus:["bn_other","giup ban"]'},[rec],resolved),null);const p=evaluateGroupingProposal([event],resolved.value!.config,true,validScope.ownerUid,sampleDecision);const g=processConfirmedSessionGroups([], [event],p,sampleDecision,validScope,()=>resolved.value,11,[],[],e=>validatePreviewCriterion(e,[rec],resolved)).confirmedGroups;assert.equal(g.length,1);assert.equal(g[0].canonicalRecord.projectedPoints,null);});
test('37. Malformed bonus catalogue fails closed',()=>{const event={...sampleEvent,sourceCollection:'flexible_emulation_records',sourceCategoryId:'bn_help',eventCategoryKey:'other_bonus:["bn_help","giup ban"]'};const rec={id:sampleEvent.sourceRecordId,categoryId:'bn_help',quantity:1,eventType:'other_bonus',originalContent:'Giúp bạn'} as FlexibleEmulationRecord;const h={...history[0],otherBonusCatalog:{}} as unknown as FlexibleEmulationConfig;assert.notEqual(validatePreviewCriterion(event,[rec],resolveVerifiedPreviewWeek([h],11,validScope)),null);});

// BUG-CFG-001: regression at the actual preview read-model boundary.
const revisionsSameWeek = [
  {...fixtureHistory(2,1,10),speakingPoints:5},
  {...fixtureHistory(3,1,15),speakingPoints:2},
  {...fixtureHistory(4,1,20),speakingPoints:2},
];
test('BUG-CFG-001: preview uses identical historical record for score, catalogue and fingerprint',()=>{
  const r=resolveVerifiedPreviewWeek(revisionsSameWeek,1,validScope);
  assert.equal(r.historical,revisionsSameWeek[2]); assert.equal(r.value?.config.configVersion,4); assert.equal(r.value?.config.latenessPoints,-20); assert.equal(r.value?.config.speakingBonusPoints,2);
  assert.equal(r.value?.fingerprint,stableSnapshot(revisionsSameWeek[2]));
  const event={...sampleEvent,weekNumber:1,sourceCollection:'flexible_emulation_records',sourceCategoryId:'cv_late'};
  const raw={id:event.sourceRecordId,categoryId:'cv_late',quantity:1,eventType:'common_violation'} as FlexibleEmulationRecord;
  assert.equal(validatePreviewCriterion(event,[raw],r),null);
});
test('BUG-CFG-001: history reordering cannot change preview fingerprint',()=>{
  assert.deepEqual(resolveVerifiedPreviewWeek(revisionsSameWeek,1,validScope).value,resolveVerifiedPreviewWeek([...revisionsSameWeek].reverse(),1,validScope).value);
});
test('BUG-CFG-001: current/default is ignored even if it has higher version',()=>{
  const current={...revisionsSameWeek[2],id:'current',version:999,speakingPoints:99};
  assert.equal(resolveVerifiedPreviewWeek([...revisionsSameWeek,current],1,validScope).value?.config.configVersion,4);
});
test('BUG-CFG-001: selected inactive criterion is not taken from previous revision',()=>{
  const v4={...revisionsSameWeek[2],commonViolations:[{...revisionsSameWeek[2].commonViolations[0],active:false}]};
  const event={...sampleEvent,weekNumber:1,sourceCollection:'flexible_emulation_records',sourceCategoryId:'cv_late'};
  const raw={id:event.sourceRecordId,categoryId:'cv_late',quantity:1,eventType:'common_violation'} as FlexibleEmulationRecord;
  assert.notEqual(validatePreviewCriterion(event,[raw],resolveVerifiedPreviewWeek([...revisionsSameWeek.slice(0,2),v4],1,validScope)),null);
});
test('BUG-CFG-001: new same-week revision invalidates preview only, leaves approved source untouched',()=>{
  const event={...sampleEvent};
  const approved = {...sampleEvent,sourceEventId:'approved_old',sourceRecordId:'approved_old',approvedPoint:-5,pointDeductionApplied:5 as any};
  const all=[event,approved], before=stableSnapshot(all);
  const r=resolveHistory(revisionsSameWeek); const proposal=evaluateGroupingProposal([event],r(11)!.config,true,validScope.ownerUid,sampleDecision);
  const groups=processConfirmedSessionGroups([], all,proposal,sampleDecision,validScope,r,11,[]).confirmedGroups;
  assert.equal(groups.length,1); assert.equal(groups[0].canonicalRecord.eligibleForOfficialApplication,false); assert.equal(groups[0].canonicalRecord.officialPoints,null);
  const changed=resolveHistory([...revisionsSameWeek,{...revisionsSameWeek[2],id:'v5',version:5,speakingPoints:3}]);
  assert.equal(revalidateConfirmedSessionGroups(groups,all,validScope,changed,[]).confirmedGroups.length,0);
  assert.equal(evaluateGroupingProposal([approved],changed(11)!.config,true,validScope.ownerUid,sampleDecision).validToMerge,false);
  assert.equal(stableSnapshot(all),before); assert.equal(approved.approvedPoint,-5);
});

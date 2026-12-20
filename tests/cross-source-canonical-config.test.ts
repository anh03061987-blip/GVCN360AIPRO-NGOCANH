/**
 * Comprehensive Test Suite for CROSS-FAST-03C.4.3 (Canonical Config Adapter & Regression Tests)
 */
import test from 'node:test';
import assert from 'node:assert';
import {
  adaptFlexibleConfigToScoreConfig,
  resolveEffectiveWeekConfig,
} from '../src/utils/crossSourceCanonicalConfig';
import {
  evaluateGroupingProposal,
  buildCanonicalAggregation,
  computePointsForEvent,
  type DecisionInput,
} from '../src/utils/crossSourceCanonical';
import { normalizeTeamLeaderRecordToEvent } from '../src/utils/crossSourceNormalizer';
import type { FlexibleEmulationConfig, FlexibleEmulationRecord } from '../src/types/gvcn';
import type { NormalizedCrossSourceEvent } from '../src/types/crossSourceEvent';

const sampleConfig: FlexibleEmulationConfig = {
  id: 'cfg_1',
  ownerUid: 'teacher_1',
  workspaceId: '12D6',
  emulationMethod: 'flexible_points',
  version: 1,
  effectiveFromWeek: 1,
  effectiveDate: '2026-09-07',
  updatedBy: 'teacher_1',
  updatedAtMs: Date.now(),
  basePoints: 100,
  commonViolationPoints: 0,
  speakingPoints: 1,
  rankingMode: 'total',
  allowExceedBase: false,
  allowNegative: true,
  commonViolationRequiresApproval: false,
  speakingRequiresApproval: false,
  semester1EndWeek: 18,
  commonViolations: [
    { id: 'cv_unexcused_absence', name: 'Vắng KP', synonyms: ['kp'], points: -2, active: true },
    { id: 'cv_late', name: 'Đi muộn', synonyms: ['tre'], points: -1, active: true },
    { id: 'cv_no_duty', name: 'Không trực', synonyms: ['truc'], points: -1, active: true },
  ],
  specialViolations: [
    { id: 'sv_1', name: 'Đánh nhau', synonyms: ['danh nhau'], points: -10, active: true },
  ],
  otherBonusCatalog: [],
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
  eventCategoryKey: 'cv_late',
  eventMatchGroup: 'violation',
  candidateKey: 'k1',
  eventDate: '2026-11-16',
  weekNumber: 11,
  weekLabel: 'Tuần 11',
  session: 'morning',
  period: 1,
  timePrecision: 'date_session_period',
  sourceRole: 'team_leader',
  normalizedContent: 'đi muộn 5 phút',
  originalContent: 'Đi muộn 5 phút',
  sourceStatus: 'approved',
  verificationStatus: 'approved',
  needsReconciliation: false,
  reconciliationNote: '',
  pointDeductionApplied: 0,
  approvedPoint: null,
  configuredPoint: -1,
};

const validDecision: DecisionInput = {
  incidentId: 'inc_1',
  confirmedBy: 'teacher_1',
  confirmedAt: '2026-12-15T10:00:00.000Z',
};

test('1. Adapt valid flexible config successfully', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.config.unexcusedAbsencePoints, -2);
  assert.strictEqual(res.config.latenessPoints, -1);
  assert.strictEqual(res.config.excusedAbsencePoints, 0);
  assert.strictEqual(res.config.speakingBonusPoints, 1);
});

test('2. Reject config with wrong ownerUid', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'other_teacher', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('3. Reject config with wrong workspaceId', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D7', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('4. Resolve effective week config from history successfully', () => {
  const history = [sampleConfig];
  const res = resolveEffectiveWeekConfig(history, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.config.configVersion, 1);
});

test('5. Handle missing history gracefully with error', () => {
  const res = resolveEffectiveWeekConfig([], 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.config.excusedAbsencePoints, 0);
});

test('6. Inactive common violation criteria ignored', () => {
  const inactiveConfig: FlexibleEmulationConfig = {
    ...sampleConfig,
    commonViolations: [
      { id: 'cv_unexcused_absence', name: 'Vắng KP', synonyms: ['kp'], points: -2, active: false },
    ],
  };
  const res = adaptFlexibleConfigToScoreConfig(inactiveConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(Number.isNaN(res.config.unexcusedAbsencePoints), true);
});

test('7. Special violation deduction correctly converted to negative sign', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.customCategoryPoints?.['sv_1'], -10);
});

test('8. Excused absence always returns 0 points in adapted score config', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.excusedAbsencePoints, 0);
});

test('9. Speaking points mapped correctly as positive number', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.speakingBonusPoints, 1);
});

test('10. Missing config record returns invalid result with informative error', () => {
  const res = adaptFlexibleConfigToScoreConfig(null, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.errors.length, 1);
});

test('11. History matching resolves appropriately', () => {
  const history = [sampleConfig];
  const res = resolveEffectiveWeekConfig(history, 1, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.configVersion, 1);
});

test('12. Multiple history records correctly resolved for week 11 taking version 2', () => {
  const c1 = { ...sampleConfig, effectiveFromWeek: 10, version: 1 };
  const c2 = { ...sampleConfig, effectiveFromWeek: 11, version: 2 };
  const res = resolveEffectiveWeekConfig([c1, c2], 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.configVersion, 2);
});

test('13. Unexcused absence deduction converted to negative sign once', () => {
  const posConfig: FlexibleEmulationConfig = {
    ...sampleConfig,
    commonViolations: [{ id: 'cv_unexcused_absence', name: 'KP', synonyms: ['kp'], points: 2, active: true }],
  };
  const res = adaptFlexibleConfigToScoreConfig(posConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.unexcusedAbsencePoints, -2);
});

test('14. Lateness deduction converted to negative sign once', () => {
  const posConfig: FlexibleEmulationConfig = {
    ...sampleConfig,
    commonViolations: [{ id: 'cv_late', name: 'TRE', synonyms: ['tre'], points: 1, active: true }],
  };
  const res = adaptFlexibleConfigToScoreConfig(posConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.latenessPoints, -1);
});

test('15. Cleaning omission deduction converted to negative sign once', () => {
  const posConfig: FlexibleEmulationConfig = {
    ...sampleConfig,
    commonViolations: [{ id: 'cv_no_duty', name: 'TRUCNHAT', synonyms: ['truc'], points: 1, active: true }],
  };
  const res = adaptFlexibleConfigToScoreConfig(posConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.cleaningOmissionPoints, -1);
});

test('16. Undefined or null history array handled cleanly', () => {
  const res = resolveEffectiveWeekConfig(undefined as any, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('17. Config version preserved in adapted score config', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.configVersion, 1);
});

test('18. Custom category points populated correctly', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.config.customCategoryPoints?.['cv_unexcused_absence'], -2);
});

test('19. Invalid numeric deduction results in NaN (not forced 0)', () => {
  const nanConfig: FlexibleEmulationConfig = {
    ...sampleConfig,
    commonViolations: [{ id: 'cv_late', name: 'TRE', synonyms: ['tre'], points: 'invalid' as any, active: true }],
  };
  const res = adaptFlexibleConfigToScoreConfig(nanConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(Number.isNaN(res.config.latenessPoints), true);
});

test('20. Config adaptation validates successfully on standard sample', () => {
  const res = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, true);
});

// ==================== NEW 6 REQUIRED CHECKS & INDEPENDENT TESTS ====================

test('New Check 1: Fractional week 11.5 rejected', () => {
  const res = resolveEffectiveWeekConfig([sampleConfig], 11.5, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('New Check 2: Fractional effectiveFromWeek 1.5 rejected', () => {
  const badWeekConfig = { ...sampleConfig, effectiveFromWeek: 1.5 };
  const res = resolveEffectiveWeekConfig([badWeekConfig], 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('New Check 3: Same version different speakingPoints triggers conflict (fail-closed)', () => {
  const c1 = { ...sampleConfig, effectiveFromWeek: 5, version: 1, speakingPoints: 1 };
  const c2 = { ...sampleConfig, effectiveFromWeek: 5, version: 1, speakingPoints: 2 };
  const res = resolveEffectiveWeekConfig([c1, c2], 10, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('New Check 4: Null points do not become zero (remains NaN)', () => {
  const nullPointsConfig = {
    ...sampleConfig,
    commonViolations: [{ id: 'cv_late', name: 'Muộn', synonyms: [], points: null as any, active: true }],
  };
  const res = adaptFlexibleConfigToScoreConfig(nullPointsConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(Number.isNaN(res.config.latenessPoints), true);
});

test('New Check 5: Version string "1" rejected', () => {
  const strVerConfig = { ...sampleConfig, version: '1' as any };
  const res = adaptFlexibleConfigToScoreConfig(strVerConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('New Check 6: Missing owner context / ownerUid on record rejected', () => {
  const missingOwner = { ...sampleConfig, ownerUid: '' };
  const res = adaptFlexibleConfigToScoreConfig(missingOwner, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  assert.strictEqual(res.valid, false);
});

test('New Check 7: Real normalizer for sv_1 / Đánh nhau maps to -10 with fixture deduction 10', () => {
  const record: FlexibleEmulationRecord = {
    id: 'rec_sv1',
    ownerUid: 'teacher_1',
    workspaceId: '12D6',
    classId: '12D6',
    academicYearId: '2026-2027',
    studentId: 'st_1',
    studentCode: 'HS001',
    studentName: 'Nguyễn Văn A',
    teamId: 1,
    weekId: 'w11',
    weekNumber: 11,
    weekLabel: 'Tuần 11',
    eventDate: '2026-11-16',
    subjectOrPeriod: 'Tiết 1',
    eventType: 'special_violation',
    originalContent: 'Đánh nhau',
    normalizedContent: 'Đánh nhau',
    categoryId: 'sv_1',
    categoryName: 'Vi phạm đặc biệt',
    severity: 'special',
    quantity: 1,
    configuredPoint: 10,
    approvedPoint: 10,
    configVersion: 1,
    status: 'approved',
    classificationNote: '',
    idempotencyKey: 'idemp_1',
    submittedBy: 'Trưởng tổ',
    submittedByUid: 'tl_1',
    submittedByRole: 'team_leader',
    submittedAtMs: Date.now(),
    approvedBy: 'GVCN',
    approvedByUid: 'teacher_1',
    approvedAtMs: Date.now(),
    adjustmentReason: '',
    note: '',
    updatedAtMs: Date.now(),
  };
  const normalized = normalizeTeamLeaderRecordToEvent(
    record,
    [{ id: 'st_1', code: 'HS001', fullName: 'Nguyễn Văn A', team: 1 } as any],
    {
      ownerUid: 'teacher_1',
      workspaceId: '12D6',
      classId: '12D6',
      academicYearId: '2026-2027',
    }
  );
  assert.strictEqual(normalized !== null, true);
  const adapted = adaptFlexibleConfigToScoreConfig(sampleConfig, 11, 'teacher_1', '12D6', '12D6', '2026-2027');
  const computed = computePointsForEvent(normalized!.eventCategoryKey, normalized!.eventDomain, adapted.config);
  assert.strictEqual(computed, -10);
});

// Independent regression checks for ZIP111 adapter candidate. UI scope provenance remains a separate gate.
const strictScope = ['teacher_1','12D6','12D6','2026-2027'] as const;
test('Independent: missing context owner rejected even if record has owner', () => {
  assert.equal(adaptFlexibleConfigToScoreConfig(sampleConfig,11,'','12D6','12D6','2026-2027').valid,false);
});
test('Independent: missing context workspace rejected', () => {
  assert.equal(adaptFlexibleConfigToScoreConfig(sampleConfig,11,'teacher_1','','12D6','2026-2027').valid,false);
});
test('Independent: missing context class rejected', () => {
  assert.equal(adaptFlexibleConfigToScoreConfig(sampleConfig,11,'teacher_1','12D6',undefined,'2026-2027').valid,false);
});
test('Independent: explicit different academic year rejected', () => {
  assert.equal(adaptFlexibleConfigToScoreConfig({...sampleConfig,academicYearId:'2025-2026'} as any,11,...strictScope).valid,false);
});
test('Independent: same version conflicting content across weeks rejected', () => {
  assert.equal(resolveEffectiveWeekConfig([sampleConfig,{...sampleConfig,effectiveFromWeek:2,speakingPoints:3}],11,...strictScope).valid,false);
});
test('Independent: string lateness points not numeric', () => {
  const config = {...sampleConfig,commonViolations:sampleConfig.commonViolations.map(c=>c.id==='cv_late'?{...c,points:'2' as any}:c)};
  assert.equal(computePointsForEvent('lateness','attendance',adaptFlexibleConfigToScoreConfig(config,11,...strictScope).config),null);
});
test('Independent: boolean speaking points not numeric', () => {
  assert.equal(computePointsForEvent('speaking_bonus','academic',adaptFlexibleConfigToScoreConfig({...sampleConfig,speakingPoints:true as any},11,...strictScope).config),null);
});
test('Independent: equivalent history property insertion order accepted', () => {
  const reversed = {...sampleConfig,commonViolations:sampleConfig.commonViolations.map(c=>({active:c.active,points:c.points,synonyms:c.synonyms,name:c.name,id:c.id}))};
  assert.equal(resolveEffectiveWeekConfig([sampleConfig,reversed],11,...strictScope).valid,true);
});
test('Independent: invalid older history record blocks partial history', () => {
  assert.equal(resolveEffectiveWeekConfig([sampleConfig,{...sampleConfig,version:2,effectiveFromWeek:1.5}],11,...strictScope).valid,false);
});
test('Independent: direct adapter rejects future effective week', () => {
  assert.equal(adaptFlexibleConfigToScoreConfig({...sampleConfig,effectiveFromWeek:12},11,...strictScope).valid,false);
});
test('Independent: missing year rejected in resolver', () => {
  assert.equal(resolveEffectiveWeekConfig([sampleConfig],11,'teacher_1','12D6','12D6').valid,false);
});

// BUG-CFG-001: fixture models the visible v2/v3/v4 history, not a Firestore export.
const cfg2 = {...sampleConfig,id:'v2',version:2,speakingPoints:5};
const cfg3 = {...sampleConfig,id:'v3',version:3,speakingPoints:2};
const cfg4 = {...sampleConfig,id:'v4',version:4,speakingPoints:2};
const revisions = [cfg2,cfg3,cfg4];
test('BUG-CFG-001: v2/v3/v4 same effective week resolves v4 (+2)', () => {
  const r = resolveEffectiveWeekConfig(revisions,1,...strictScope);
  assert.equal(r.valid,true); assert.equal(r.config.configVersion,4); assert.equal(r.config.speakingBonusPoints,2); assert.equal(r.historical,cfg4);
});
test('BUG-CFG-001: all six input permutations choose same version and catalogue', () => {
  for (const h of [[cfg2,cfg3,cfg4],[cfg2,cfg4,cfg3],[cfg3,cfg2,cfg4],[cfg3,cfg4,cfg2],[cfg4,cfg2,cfg3],[cfg4,cfg3,cfg2]]) {
    const r = resolveEffectiveWeekConfig(h,1,...strictScope); assert.equal(r.historical,cfg4); assert.equal(r.config.speakingBonusPoints,2);
  }
});
test('BUG-CFG-001: later effective week takes precedence and future config excluded', () => {
  const v5={...cfg4,id:'v5',version:5,effectiveFromWeek:12,speakingPoints:3};
  assert.equal(resolveEffectiveWeekConfig([...revisions,v5],11,...strictScope).config.configVersion,4);
  assert.equal(resolveEffectiveWeekConfig([...revisions,v5],12,...strictScope).config.configVersion,5);
});
test('BUG-CFG-001: retroactive revision of older week does not supersede newer effective week', () => {
  const v5={...cfg4,id:'v5',version:5,effectiveFromWeek:12}; const v6={...cfg4,id:'v6',version:6};
  assert.equal(resolveEffectiveWeekConfig([...revisions,v5,v6],12,...strictScope).historical,v5);
  assert.equal(resolveEffectiveWeekConfig([...revisions,v5,v6],11,...strictScope).historical,v6);
});
test('BUG-CFG-001: conflict within same version still blocks even if newer revision exists', () => {
  const r=resolveEffectiveWeekConfig([...revisions,{...cfg2,speakingPoints:99}],1,...strictScope); assert.equal(r.valid,false); assert.equal(r.historical,undefined);
});
test('BUG-CFG-001: equivalent duplicate metadata yields deterministic selected record', () => {
  const duplicate={...cfg4,id:'v4_copy',updatedAtMs:cfg4.updatedAtMs+1};
  assert.equal(resolveEffectiveWeekConfig([cfg4,duplicate],1,...strictScope).historical,resolveEffectiveWeekConfig([duplicate,cfg4],1,...strictScope).historical);
});
test('BUG-CFG-001: invalid scope in older or future record is never ignored', () => {
  assert.equal(resolveEffectiveWeekConfig([...revisions,{...cfg2,ownerUid:'other'}],1,...strictScope).valid,false);
  assert.equal(resolveEffectiveWeekConfig([...revisions,{...cfg4,version:5,effectiveFromWeek:12,workspaceId:'other'}],1,...strictScope).valid,false);
});
test('BUG-CFG-001: no eligible record remains invalid; history is not mutated', () => {
  const future={...cfg4,effectiveFromWeek:2}; assert.equal(resolveEffectiveWeekConfig([future],1,...strictScope).valid,false);
  const before=JSON.stringify(revisions); const frozen=Object.freeze([...revisions]) as unknown as FlexibleEmulationConfig[];
  resolveEffectiveWeekConfig(frozen,1,...strictScope); assert.equal(JSON.stringify(revisions),before);
});

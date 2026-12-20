import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVerifiedStudentEvidence, PEDAGOGICAL_TEST_SCENARIOS } from '../src/utils/pedagogicalAssistant';
import type { BuildEvidenceParams } from '../src/utils/pedagogicalAssistant';
import type { FlexibleWeekSnapshot, WeeklySnapshot } from '../src/types/gvcn';
const student = {...PEDAGOGICAL_TEST_SCENARIOS[0].student, id:'s1',code:'c1',fullName:'Học sinh A'};
const make = (week=1, score=96, patch:Partial<FlexibleWeekSnapshot>={}):FlexibleWeekSnapshot => ({
  id:`week_${week}`,ownerUid:'owner',workspaceId:'class-year',weekNumber:week,weekLabel:`Tuần ${week}`,status:'locked',configVersion:4,lockedAtMs:100,
  memberRoster:[{studentId:'s1',studentCode:'c1',fullName:'Học sinh A',teamId:1}],
  studentSummaries:{s1:{studentId:'s1',studentCode:'c1',studentName:'Học sinh A',teamId:1,officialScore:score,provisionalScore:999}},...patch
} as FlexibleWeekSnapshot);
const abc = (week=1, semesterLabel='Học kỳ I'):WeeklySnapshot => ({id:`abc_${week}`,weekNumber:week,weekLabel:`Tuần ${week}`,semesterLabel,lockedAtMs:100,records:{c1:{studentCode:'c1',studentName:'Học sinh A',team:1,rank:'A'}}} as unknown as WeeklySnapshot);
const params:BuildEvidenceParams={student,semester:'Học kỳ I',schoolYear:'2026–2027',activeSubjectSlug:'toan',activeSubjectName:'Toán',subjectScores:{},weeklySnapshots:[abc()],tickets:[],grade12Profiles:{},emulationMode:'flexible_points',flexibleWeekSnapshots:[make()],evidenceOwnerUid:'owner',evidenceWorkspaceId:'class-year',semester1EndWeek:18};
const run=(patch:Partial<BuildEvidenceParams>={})=>buildVerifiedStudentEvidence({...params,...patch});
const summary=(patch:Partial<BuildEvidenceParams>={})=>run(patch).internalEmulation;
test('360 uses frozen score, excludes ABC and provisional score',()=>{const e=run();assert.equal(e.internalEmulation.averageScore,96);assert.equal(e.internalEmulation.countA,0);assert.equal(e.internalEmulation.totalLockedWeeks,1);assert.ok(e.evidenceItems.some(s=>s.includes('360 nội bộ')&&s.includes('96.00')));assert.ok(!e.evidenceItems.some(s=>s.includes('A/B/C nội bộ')||s.includes('999')))});
test('ABC uses only ABC snapshots',()=>{const e=run({emulationMode:'abc'});assert.equal(e.internalEmulation.countA,1);assert.equal(e.internalEmulation.averageScore,null);assert.ok(!e.evidenceItems.some(s=>s.includes('360 nội bộ')))});
test('unknown mode suppresses both sources',()=>assert.equal(summary({emulationMode:'unknown'}).totalLockedWeeks,0));
test('zero approved score is real evidence',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,0)]}).averageScore,0));
test('negative approved score remains unchanged',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,-5)]}).averageScore,-5));
test('average across locked weeks',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,90),make(2,110)]}).averageScore,100));
test('reopened snapshot excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,96,{status:'reopened'})]}).totalLockedWeeks,0));
test('wrong owner or workspace excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,96,{ownerUid:'other'}),make(2,90,{workspaceId:'other'})]}).totalLockedWeeks,0));
test('no owner proof excludes 360',()=>assert.equal(summary({evidenceOwnerUid:undefined}).totalLockedWeeks,0));
test('duplicate weeks excluded rather than double counted',()=>assert.equal(summary({flexibleWeekSnapshots:[make(),make(1,98)]}).totalLockedWeeks,0));
test('invalid week or nonfinite score excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(36),make(2,NaN)]}).totalLockedWeeks,0));
test('wrong roster identity excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,96,{memberRoster:[{studentId:'other',studentCode:'c1',fullName:'Học sinh B',teamId:1}]})]}).totalLockedWeeks,0));
test('missing roster excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,96,{memberRoster:[]})]}).totalLockedWeeks,0));
test('ambiguous summaries excluded',()=>{const w=make();w.studentSummaries.other={...w.studentSummaries.s1,studentId:'other'};assert.equal(summary({flexibleWeekSnapshots:[w]}).totalLockedWeeks,0)});
test('semester boundary and annual report',()=>{const w=[make(18,80),make(19,120)];assert.equal(summary({flexibleWeekSnapshots:w}).averageScore,80);assert.equal(summary({flexibleWeekSnapshots:w,semester:'Học kỳ II'}).averageScore,120);assert.equal(summary({flexibleWeekSnapshots:w,semester:'Cả năm'}).averageScore,100)});
test('missing semester boundary fails closed; annual still works',()=>{assert.equal(summary({semester1EndWeek:undefined}).totalLockedWeeks,0);assert.equal(summary({semester1EndWeek:undefined,semester:'Cả năm'}).totalLockedWeeks,1)});
test('ABC semester II cannot leak into semester I',()=>assert.equal(summary({emulationMode:'abc',weeklySnapshots:[abc(19,'Học kỳ II')]}).totalLockedWeeks,0));
test('TEST snapshots excluded',()=>assert.equal(summary({flexibleWeekSnapshots:[make(1,96,{id:'TEST_week1'})]}).totalLockedWeeks,0));
test('build evidence never mutates historical snapshots',()=>{const before=JSON.stringify(params);run();run({emulationMode:'abc'});assert.equal(JSON.stringify(params),before)});

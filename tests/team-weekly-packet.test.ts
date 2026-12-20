import test from 'node:test';
import assert from 'node:assert/strict';
import type {FlexibleEmulationRecord} from '../src/types/gvcn';
import {teamPacketId, packetRecords, packetDigest, packetResolved, packetCanTransition, requirePacketMatch, requireWeekPackets, type TeamWeeklyPacket} from '../src/utils/teamWeeklyPacket';
const scope={ownerUid:'teacher',workspaceId:'12d6',academicYearId:'2026-2027'};
const rec=(id:string,patch:Partial<FlexibleEmulationRecord>={}):FlexibleEmulationRecord=>({...scope,id,studentId:id,studentCode:id,teamId:1,weekId:'week_15',weekNumber:15,eventType:'common_violation',originalContent:'Muộn',quantity:1,configuredPoint:10,configVersion:4,status:'pending',...patch}) as FlexibleEmulationRecord;
const pack=(patch:Partial<TeamWeeklyPacket>={}):TeamWeeklyPacket=>({...scope,teamId:1,weekNumber:15,weekId:'week_15',status:'submitted',revision:1,recordIds:[],contentDigest:'',noEvents:true,submittedByUid:'leader',reviewedByUid:'',reviewNote:'',...patch});
test('one stable team/week key; invalid ranges rejected',()=>{assert.equal(teamPacketId(15,1),'week_15_t1');assert.notEqual(teamPacketId(15,1),teamPacketId(15,2));assert.throws(()=>teamPacketId(36,1));assert.throws(()=>teamPacketId(1,0));});
test('records strictly scoped and sorted, cancelled excluded',()=>{assert.deepEqual(packetRecords([rec('b'),rec('a'),rec('c',{status:'cancelled'}),rec('d',{teamId:2})],scope,15,1).map(r=>r.id),['a','b']);assert.throws(()=>packetRecords([rec('a',{workspaceId:'wrong'})],scope,15,1));assert.throws(()=>packetRecords([rec('a',{weekId:'week_14'})],scope,15,1));});
test('direct teacher approval allowed without monitor review, monitor never approves',()=>{assert.equal(packetCanTransition('submitted','teacher','approved'),true);assert.equal(packetCanTransition('submitted','monitor','approved'),false);assert.equal(packetCanTransition('submitted','monitor','monitor_reviewed'),true);});
test('same key reused only after return; no double submission',()=>{assert.equal(packetCanTransition(undefined,'leader','submitted'),true);assert.equal(packetCanTransition('returned','leader','submitted'),true);assert.equal(packetCanTransition('submitted','leader','submitted'),false);assert.equal(packetCanTransition('approved','leader','submitted'),false);});
test('approval metadata does not change packet digest or create points',async()=>{assert.equal(await packetDigest([rec('a')]),await packetDigest([rec('a',{status:'approved',approvedPoint:10,approvedByUid:'teacher',updatedAtMs:123})]));assert.equal(packetResolved([rec('a')]),false);assert.equal(packetResolved([rec('a',{status:'approved'}),rec('b',{status:'rejected'})]),true);});
test('content edit, new record and cancellation change submitted digest',async()=>{const r=rec('a');const digest=await packetDigest([r]);const p=pack({recordIds:['a'],contentDigest:digest,noEvents:false});requirePacketMatch(p,[r],digest);assert.throws(()=>requirePacketMatch(p,[rec('a',{quantity:2})],'other'));assert.throws(()=>requirePacketMatch(p,[r,rec('b')],digest));assert.throws(()=>requirePacketMatch(p,[],digest));});
test('explicit zero events digest, not an inferred report',async()=>{const digest=await packetDigest([]);requirePacketMatch(pack({contentDigest:digest}),[],digest);assert.throws(()=>requirePacketMatch(pack({contentDigest:digest,noEvents:false}),[],digest));assert.equal(packetResolved([]),true);});
test('legacy weeks preserved, progressive packet weeks require all four confirmations',()=>{requireWeekPackets([null,null,null,null]);assert.throws(()=>requireWeekPackets([pack(),null,null,null]));requireWeekPackets([1,2,3,4].map(teamId=>pack({teamId,status:'approved'})));});
test('a reopened correction needs teacher return; monitor cannot return approved',()=>{assert.equal(packetCanTransition('approved','teacher','returned'),true);assert.equal(packetCanTransition('approved','monitor','returned'),false);});
test('3-tier workflow: leader submit -> monitor request revision -> leader resubmit', ()=>{
  assert.equal(packetCanTransition('submitted', 'monitor', 'monitor_requested_revision'), true);
  assert.equal(packetCanTransition('monitor_requested_revision', 'leader', 'submitted'), true);
});
test('3-tier workflow: direct teacher approval from submitted without monitor review, and monitor review flow', ()=>{
  assert.equal(packetCanTransition('submitted', 'teacher', 'approved'), true);
  assert.equal(packetCanTransition('submitted', 'monitor', 'monitor_reviewed'), true);
  assert.equal(packetCanTransition('monitor_reviewed', 'teacher', 'approved'), true);
});

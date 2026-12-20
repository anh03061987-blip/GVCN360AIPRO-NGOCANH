/** ROSTER-FAST-02B.6: Upgraded Firestore Transaction & State Management with strict server-only reads, manifest validation, and transaction revision checks */
import {
  doc,
  collection,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Firestore,
} from 'firebase/firestore';
import type { StudentProfile, RosterEvent, RosterTimelineContext } from './rosterTimeline';
import {
  prepareRosterSavePlan,
  prepareRosterBaselinePayload,
  validatePersistentBaseline,
  validatePersistentEvent,
  type RosterBaselineDoc,
  type RosterEventDoc,
} from './rosterPersistence';

export interface ExtendedRosterBaselineDoc extends RosterBaselineDoc {
  eventIds: string[];
  createdAt?: any;
  updatedAt?: any;
}

export function getRosterBaselineRef(db: Firestore, ownerUid: string, workspaceId: string, academicYearId: string) {
  return doc(db, 'users', ownerUid, 'workspaces', workspaceId, 'roster_baselines', `baseline_${workspaceId}_${academicYearId}`);
}

export function getRosterEventsCol(db: Firestore, ownerUid: string, workspaceId: string) {
  return collection(db, 'users', ownerUid, 'workspaces', workspaceId, 'roster_events');
}

// Emulator-only candidate. Never attach this module to the production UI before
// a trusted revision mechanism exists for ALL real student mutation paths.
function assertDemo(db: Firestore) {
  if (db.app.options.projectId !== 'demo-gvcn-roster') throw new Error('ROSTER_PRODUCTION_LOCKED');
}
function checkBaseline(b: ExtendedRosterBaselineDoc, id: string, owner: string, workspace: string, year: string) {
  if (!validatePersistentBaseline(b).valid || b.id !== id || b.ownerUid !== owner || b.workspaceId !== workspace || b.academicYearId !== year || !(b.createdAt instanceof Timestamp) || !(b.updatedAt instanceof Timestamp)) throw new Error('Mốc gốc sai phạm vi/schema.');
  if (!Array.isArray(b.eventIds) || b.eventIds.some(x => typeof x !== 'string' || !/^rev_[A-Za-z0-9_-]+$/.test(x) || x.length > 128) || new Set(b.eventIds).size !== b.eventIds.length) throw new Error('Manifest không hợp lệ.');
}
function checkEvent(e: RosterEventDoc, id: string, b: ExtendedRosterBaselineDoc) {
  if (!validatePersistentEvent(e).valid || e.id !== id || e.ownerUid !== b.ownerUid || e.workspaceId !== b.workspaceId || e.academicYearId !== b.academicYearId || e.version > b.version || !(e.persistedAt instanceof Timestamp)) throw new Error('Sự kiện sai phạm vi/schema.');
}
function verifyHistory(b: ExtendedRosterBaselineDoc, events: RosterEventDoc[]) {
  const context = {workspaceId:b.workspaceId,academicYearId:b.academicYearId,academicYearStart:b.academicYearStart,academicYearEnd:b.academicYearEnd};
  const profiles = b.studentsSnapshot.map(p=>({...p,initialStatus:p.initialStatus as StudentProfile['initialStatus'],workspaceId:b.workspaceId,academicYearId:b.academicYearId}));
  const history = events.map(e=>({...e,eventType:e.eventType as RosterEvent['eventType']}));
  const plan = prepareRosterSavePlan(profiles,history,context,b.ownerUid,b.version,{baseline:b,eventIds:b.eventIds,events});
  if (!plan.noOp) throw new Error('Lịch sử không nhất quán.');
}
export function getDemoRevisionRef(db: Firestore, ownerUid: string, workspaceId: string, academicYearId: string) {
  assertDemo(db);
  return doc(db,'users',ownerUid,'workspaces',workspaceId,'roster_fixture_revisions',academicYearId);
}
export async function loadSavedRosterState(db: Firestore, ownerUid: string, workspaceId: string, academicYearId: string) {
  assertDemo(db);
  const ref=getRosterBaselineRef(db,ownerUid,workspaceId,academicYearId);
  const snap=await getDocFromServer(ref);
  if(!snap.exists()) return {baseline:null,events:[] as RosterEventDoc[],version:0};
  const b=snap.data() as ExtendedRosterBaselineDoc;
  checkBaseline(b,snap.id,ownerUid,workspaceId,academicYearId);
  const events:RosterEventDoc[]=[];
  for(const id of b.eventIds){
    const e=await getDocFromServer(doc(getRosterEventsCol(db,ownerUid,workspaceId),id));
    if(!e.exists())throw new Error('Thiếu sự kiện trong manifest.');
    const data=e.data() as RosterEventDoc;checkEvent(data,e.id,b);events.push(data);
  }
  verifyHistory(b,events);
  const again=await getDocFromServer(ref);
  if(!again.exists() || again.data().version!==b.version || JSON.stringify(again.data().eventIds)!==JSON.stringify(b.eventIds))throw new Error('Dữ liệu thay đổi khi tải.');
  return {baseline:b,events,version:b.version};
}
export async function saveRosterTimelineTransaction(db: Firestore, profiles: StudentProfile[], events: RosterEvent[], context: RosterTimelineContext, ownerUid: string, expectedVersion: number, expectedFixtureRevision: number) {
  assertDemo(db);
  if(!Number.isSafeInteger(expectedFixtureRevision)||expectedFixtureRevision<1) throw new Error('Thiếu revision giả lập.');
  const ref=getRosterBaselineRef(db,ownerUid,context.workspaceId,context.academicYearId);
  const col=getRosterEventsCol(db,ownerUid,context.workspaceId);
  const desired=prepareRosterBaselinePayload(profiles,context,ownerUid,1);
  const canonical=(list: RosterBaselineDoc['studentsSnapshot'])=>JSON.stringify(list.map(p=>[p.id,p.code,p.fullName,p.initialTeam,p.initialStatus]).sort());
  return runTransaction(db,async tx=>{
    const revision=await tx.get(getDemoRevisionRef(db,ownerUid,context.workspaceId,context.academicYearId));
    const r=revision.data();
    if(!r || r.revision!==expectedFixtureRevision || !Array.isArray(r.studentsSnapshot) || canonical(r.studentsSnapshot)!==canonical(desired.studentsSnapshot))throw new Error('Revision giả lập hoặc danh sách thay đổi.');
    const snap=await tx.get(ref);
    let existing: {baseline:ExtendedRosterBaselineDoc;eventIds:string[];events:RosterEventDoc[]}|undefined;
    if(snap.exists()){
      const b=snap.data() as ExtendedRosterBaselineDoc;
      checkBaseline(b,snap.id,ownerUid,context.workspaceId,context.academicYearId);
      const old:RosterEventDoc[]=[];
      for(const id of b.eventIds){const e=await tx.get(doc(col,id));if(!e.exists())throw new Error('Thiếu sự kiện.');const data=e.data() as RosterEventDoc;checkEvent(data,e.id,b);old.push(data);}
      verifyHistory(b,old);existing={baseline:b,eventIds:b.eventIds,events:old};
    }
    const plan=prepareRosterSavePlan(profiles,events,context,ownerUid,expectedVersion,existing);
    if(plan.noOp)return {success:true,version:plan.nextVersion,noOp:true,savedEventsCount:0};
    for(const e of plan.newEvents){if((await tx.get(doc(col,e.id))).exists())throw new Error('Sự kiện ngoài manifest đã tồn tại.');}
    tx.set(ref,{...plan.baseline,eventIds:plan.eventIds,createdAt:existing?.baseline.createdAt??serverTimestamp(),updatedAt:serverTimestamp()});
    for(const e of plan.newEvents)tx.set(doc(col,e.id),{...e,persistedAt:serverTimestamp()});
    return {success:true,version:plan.nextVersion,noOp:false,savedEventsCount:plan.newEvents.length};
  });
}

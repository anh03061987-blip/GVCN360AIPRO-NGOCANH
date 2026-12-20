/** Emulator-only integration candidate. No real class data or credentials. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { StudentProfile, RosterEvent, RosterTimelineContext } from '../src/utils/rosterTimeline';
import { assessRosterAtDate } from '../src/utils/rosterTimeline';
import { prepareRosterBaselinePayload, generateStableRosterEventId } from '../src/utils/rosterPersistence';

test('ROSTER-FAST-02B.7 actual demo Firestore integration', async t => {
  if(process.env.RUN_ROSTER_EMULATOR !== '1') { t.skip('BLOCKED: set RUN_ROSTER_EMULATOR=1 only for local demo emulator'); return; }
  try { await fetch('http://127.0.0.1:8788/',{signal:AbortSignal.timeout(1500)}); }
  catch { assert.fail('EMULATOR_UNAVAILABLE: port 8788'); }
  // Imports happen only when explicitly running the emulator integration.
  const {initializeApp,deleteApp}=await import('firebase/app');
  const {getFirestore,connectFirestoreEmulator,doc,setDoc,getDocFromServer,updateDoc,deleteDoc,serverTimestamp,runTransaction,terminate}=await import('firebase/firestore');
  const {saveRosterTimelineTransaction:save,loadSavedRosterState:load,getRosterBaselineRef,getDemoRevisionRef,getRosterEventsCol}=await import('../src/utils/rosterTransaction');
  const suffix=randomUUID().replace(/-/g,'').slice(0,12);
  const owner='teacher_demo';
  const clients:{app:ReturnType<typeof initializeApp>;db:ReturnType<typeof getFirestore>}[]=[];
  function client(name:string,token?:{sub:string;role?:string;approved?:boolean;rosterFixtureAdmin?:boolean}){
    const app=initializeApp({projectId:'demo-gvcn-roster',apiKey:'demo-only'},`${name}_${suffix}`);
    const db=getFirestore(app);
    connectFirestoreEmulator(db,'127.0.0.1',8788,token?{mockUserToken:token}:{});
    clients.push({app,db});return db;
  }
  const db=client('owner',{sub:owner,role:'gvcn',approved:true});
  const tab2=client('tab2',{sub:owner,role:'gvcn',approved:true});
  const other=client('other',{sub:'teacher_other',role:'gvcn',approved:true});
  const officer=client('officer',{sub:owner,role:'lop_truong',approved:true});
  const guest=client('guest');
  const unapproved=client('unapproved',{sub:owner,role:'gvcn',approved:false});
  const admin=client('fixture',{sub:'fixture_admin',rosterFixtureAdmin:true});
  const c:RosterTimelineContext={workspaceId:`DEMO_${suffix}`,academicYearId:'2026-2027',academicYearStart:'2026-09-07',academicYearEnd:'2027-05-31'};
  const p:StudentProfile[]=Array.from({length:46},(_,i)=>({id:`S${i+1}`,code:`HS${i+1}`,fullName:`Demo ${i+1}`,initialTeam:i%4+1,initialStatus:'enrolled',workspaceId:c.workspaceId,academicYearId:c.academicYearId}));
  const event:RosterEvent={id:generateStableRosterEventId(c.workspaceId,c.academicYearId,'S46','dropped_out','2026-11-21'),studentId:'S46',studentCode:'HS46',eventType:'dropped_out',effectiveDate:'2026-11-21',reason:'Dữ liệu giả lập',workspaceId:c.workspaceId,academicYearId:c.academicYearId};
  const change:RosterEvent={id:generateStableRosterEventId(c.workspaceId,c.academicYearId,'S1','team_changed','2026-11-22'),studentId:'S1',studentCode:'HS1',eventType:'team_changed',newTeam:2,effectiveDate:'2026-11-22',reason:'Demo đổi tổ',workspaceId:c.workspaceId,academicYearId:c.academicYearId};
  const revision=getDemoRevisionRef(admin,owner,c.workspaceId,c.academicYearId);
  const student=doc(admin,'users',owner,'workspaces',c.workspaceId,'students','S46');
  const base=(d:typeof db)=>getRosterBaselineRef(d,owner,c.workspaceId,c.academicYearId);
  const ev=(d:typeof db)=>doc(getRosterEventsCol(d,owner,c.workspaceId),event.id);
  const snapshot=prepareRosterBaselinePayload(p,c,owner).studentsSnapshot;
  const opts={revision:1,studentsSnapshot:snapshot};
  const denied=(e:unknown)=>typeof e==='object' && e!==null && 'code' in e && e.code==='permission-denied';
  try {
    await setDoc(revision,opts); await setDoc(student,{code:'HS46',marker:'unchanged'});
    await t.test('save and reload 46 -> 45; persisted timestamp; idempotency',async()=>{
      assert.equal((await load(db,owner,c.workspaceId,c.academicYearId)).version,0);
      assert.equal((await save(db,p,[event],c,owner,0,1)).version,1);
      const state=await load(db,owner,c.workspaceId,c.academicYearId);
      assert.equal(state.version,1);assert.equal(state.events.length,1);assert.equal(state.baseline?.studentsCount,46);
      const profiles=state.baseline!.studentsSnapshot.map(s=>({...s,initialStatus:s.initialStatus as StudentProfile['initialStatus'],workspaceId:c.workspaceId,academicYearId:c.academicYearId}));
      const history=state.events.map(e=>({...e,eventType:e.eventType as RosterEvent['eventType']}));
      for(const [day,size] of [['2026-11-20',46],['2026-11-21',45]] as const){const a=assessRosterAtDate(profiles,history,day,c);assert.equal(a.readyForOfficialUse,true);assert.equal(a.activeStudents.length,size);}
      assert.equal((await save(db,p,[event],c,owner,1,1)).noOp,true);
    });
    await t.test('two simultaneous saves: one wins; createdAt stays unchanged',async()=>{
      const before=(await load(db,owner,c.workspaceId,c.academicYearId)).baseline!;
      const results=await Promise.allSettled([save(db,p,[event,change],c,owner,1,1),save(tab2,p,[event,change],c,owner,1,1)]);
      assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
      const after=await load(db,owner,c.workspaceId,c.academicYearId);assert.equal(after.version,2);assert.equal(after.events.length,2);assert.equal(after.baseline!.createdAt.toMillis(),before.createdAt.toMillis());
    });
    await t.test('revision change stops save; student document preserved',async()=>{
      await setDoc(revision,{...opts,revision:2});
      await assert.rejects(save(db,p,[event,change],c,owner,2,1),/Revision/);
      assert.equal((await load(db,owner,c.workspaceId,c.academicYearId)).version,2);
      assert.equal((await getDocFromServer(student)).data()?.marker,'unchanged');
    });
    await t.test('reject other teacher, officer, guest, unapproved; protect immutable history',async()=>{
      for(const d of [other,officer,guest,unapproved]){await assert.rejects(getDocFromServer(base(d)),denied);await assert.rejects(getDocFromServer(ev(d)),denied);}
      await assert.rejects(updateDoc(ev(db),{reason:'tamper'}),denied);await assert.rejects(deleteDoc(ev(db)),denied);await assert.rejects(deleteDoc(base(db)),denied);
      await assert.rejects(updateDoc(base(db),{studentsCount:1,version:3,updatedAt:serverTimestamp()}),denied);
    });
    await t.test('failed transaction rolls back baseline update',async()=>{
      await assert.rejects(runTransaction(db,async tx=>{const s=await tx.get(base(db));tx.update(base(db),{version:3,eventIds:[...s.data()!.eventIds,'rev_nonexistent'],updatedAt:serverTimestamp()});tx.delete(ev(db));}),denied);
      assert.equal((await load(db,owner,c.workspaceId,c.academicYearId)).version,2);
    });
    await t.test('loader rejects a missing manifest member (rules limitation demonstrated)',async()=>{
      const s=await getDocFromServer(base(db));await updateDoc(base(db),{version:3,eventIds:[...s.data()!.eventIds,'rev_missing'],updatedAt:serverTimestamp()});
      await assert.rejects(load(db,owner,c.workspaceId,c.academicYearId),/Thiếu sự kiện/);
    });
  } finally {for(const {db,app} of clients){await terminate(db);await deleteApp(app);}}
});

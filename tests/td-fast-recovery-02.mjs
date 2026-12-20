// Save as tests/td-fast-recovery-02.mjs. Local emulator only, never production.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const PROJECT = 'demo-gvcn-recovery';
const HOST = '127.0.0.1';
const FSPORT = 8687, AUTHPORT = 9699;
const config = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
const DB = config.firestoreDatabaseId;
assert.ok(DB && DB !== '(default)', 'Expected the named Firestore database');
const PREFIX = `projects/${PROJECT}/databases/${DB}/documents`;
const FS = `http://${HOST}:${FSPORT}/v1/${PREFIX}`;
const AUTH = `http://${HOST}:${AUTHPORT}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`;
if (process.argv.includes('--prepare')) {
  fs.writeFileSync('firebase.recovery-emulator.json', JSON.stringify({
    firestore: [{ database: DB, rules: 'firestore.rules' }],
    emulators: { firestore: {host: HOST, port: FSPORT}, auth: {host: HOST, port: AUTHPORT}, ui: {enabled: false}, singleProjectMode: true }
  }, null, 2));
  console.log('Prepared local-only config. Do NOT deploy this config.');
  process.exit(0);
}
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, `${HOST}:${FSPORT}`, 'Run with emulators:exec only');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, `${HOST}:${AUTHPORT}`, 'Auth emulator must be active');
const realFetch = globalThis.fetch.bind(globalThis);
const headers = token => ({'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})});
async function request(url, method='GET', token, body) {
  const u = new URL(url); assert.equal(u.hostname, HOST, 'Local network only');
  const resp = await realFetch(url, {method, headers:headers(token), ...(body === undefined ? {} : {body:JSON.stringify(body)}), signal:AbortSignal.timeout(15000)});
  const data = await resp.json().catch(()=>null);
  return {status:resp.status, data};
}
const value = v => Array.isArray(v) ? {arrayValue:{values:v.map(value)}} : typeof v === 'boolean' ? {booleanValue:v} : typeof v === 'number' ? {integerValue:String(v)} : {stringValue:String(v)};
const fields = obj => Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,value(v)]));
async function seed(path,obj) {
  // 'owner' is an EMULATOR ONLY administrative seed token; never used for test submissions.
  const r=await request(`${FS}/${path}`,'PATCH','owner',{fields:fields(obj)});
  assert.equal(r.status,200,`Fixture seed failed: ${r.status}`);
}
const runId=randomUUID().replaceAll('-','').slice(0,12);
const teacher=`teacher_${runId}`, workspace=`ws_${runId}`, root=`users/${teacher}`, ws=`${root}/workspaces/${workspace}`, col=`${ws}/flexible_emulation_records`;
const tokens=new Map(), users=[];
await seed(root,{uid:teacher,email:'teacher@example.test',displayName:'Synthetic teacher'});
await seed(ws,{ownerUid:teacher});
await seed(`teacher_access_requests/${teacher}`,{status:'approved'});
for(let team=1;team<=4;team++) {
  const email=`test${team}_${runId}@officers.gvcn360.app`;
  const signed=await request(AUTH,'POST',null,{email,password:'Local-test-only-123!',returnSecureToken:true});
  assert.equal(signed.status,200,'Auth emulator signup failed');
  const {localId:uid,idToken:token}=signed.data;
  assert.ok(uid && token);
  const identity={uid,sub:uid,email,email_verified:false,name:`Synthetic officer ${team}`};
  tokens.set(token,identity); users.push({team,uid,token,email});
  await seed(`officer_memberships/${uid}`,{officerUid:uid,teacherUid:teacher,workspaceId:workspace,active:true,assignedTeam:team,roles:[`to_truong_${team}`],studentName:`Synthetic officer ${team}`});
  await seed(`${ws}/students/TEST_${team}`,{ownerUid:teacher,code:`TEST_${team}`,fullName:`Synthetic student ${team}`,team});
}
// Route code is the actual ZIP55 source, not a mock of Firestore rules. Remap ONLY the
// project portion to the local demo emulator. Reject all external fetches.
let lastWrites=[];
globalThis.fetch=async(input,init={})=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(url.hostname===HOST) return realFetch(input,init);
  if(url.hostname!=='firestore.googleapis.com') throw new Error('EXTERNAL_NETWORK_BLOCKED_IN_TEST');
  const expected=`/v1/projects/${config.projectId}/databases/${DB}/documents`;
  assert.ok(url.pathname.startsWith(expected),'Unexpected Firestore database/path');
  const suffix=url.pathname.slice(expected.length);
  let body=init.body;
  if(suffix===':commit' && typeof body==='string') {
    const payload=JSON.parse(body);
    for(const w of payload.writes||[]) {
      if(w.update?.name) {
        const p=`projects/${config.projectId}/databases/${DB}/documents/`;
        assert.ok(w.update.name.startsWith(p));
        w.update.name=`${PREFIX}/${w.update.name.slice(p.length)}`;
      }
    }
    lastWrites=structuredClone(payload.writes||[]);
    body=JSON.stringify(payload);
  }
  return realFetch(`${FS}${suffix}${url.search}`,{...init,body});
};
const {createApiApp}=await import('../src/server/app.ts');
const app=createApiApp({verifyIdToken:async token=>{
  const ident=tokens.get(token); if(!ident) throw new Error('Unknown local test token');
  return ident;
}});
const server=await new Promise(resolve=>{const s=app.listen(0,HOST,()=>resolve(s));});
const api=`http://${HOST}:${server.address().port}/api/flexible-emulation/submit`;
const results=[];
async function check(name,fn) {
  try {await fn(); results.push({name,status:'PASS'});console.log(`[PASS] ${name}`);}
  catch(e){results.push({name,status:'FAIL',detail:e.message});console.error(`[FAIL] ${name}: ${e.message}`);}
}
function payload(team,kind='common_violation',key=`rec_${runId}_${team}`) {
  const absent=kind==='excused_absence';
  return {ownerUid:teacher,workspaceId:workspace,classId:workspace,academicYearId:'2026-2027',studentId:`TEST_${team}`,studentCode:`TEST_${team}`,studentName:`Synthetic student ${team}`,teamId:team,weekId:'week_12',weekNumber:12,weekLabel:'Tuần 12',eventDate:'2026-11-25',subjectOrPeriod:'Sáng - Tiết 1',configVersion:1,idempotencyKey:key,items:[{eventType:kind,originalContent:absent?'vắng cp':'trễ',normalizedContent:absent?'vang cp':'tre',categoryId:absent?'EXCUSED_ABSENCE':'COMMON_OTHER',categoryName:absent?'Vắng có phép':'Vi phạm thông thường',quantity:1,configuredPoint:absent?0:10,needsConfirmation:!absent,classificationNote:'Synthetic fixture',note:'',source:'team_leader_entry'}]};
}
const originals=new Map();
let sdkApp;
try {
  // Fail closed if emulator accidentally loads open rules for the named DB.
  const deny=await request(`${FS}/${root}`);
  assert.equal(deny.status,403,'Named DB rules not confirmed: anonymous root GET must be denied');
  console.log('[PASS] NAMED_DB_DENY_SENTINEL');
  for(const u of users) {
    const p=payload(u.team,u.team===3?'excused_absence':'common_violation');
    let sent;
    lastWrites=[];
    await check(`API_T${u.team}_CREATE_AND_READ`,async()=>{
      sent=await request(api,'POST',u.token,p);
      assert.equal(sent.status,200,`API HTTP ${sent.status}: ${sent.data?.code??'NO_JSON'}`);
      assert.equal(sent.data?.ok,true);
      const ids=sent.data.createdIds; assert.equal(ids.length,1);
      const read=await request(`${FS}/${col}/${ids[0]}`,'GET',u.token);
      assert.equal(read.status,200,'Independent read-back failed');
      const f=read.data.fields;
      assert.equal(f.approvedPoint.doubleValue??Number(f.approvedPoint.integerValue),0);
      assert.equal(f.submittedByUid.stringValue,u.uid);
      assert.equal(Number(f.teamId.integerValue),u.team);
      assert.ok(['pending','needs_confirmation'].includes(f.status.stringValue));
      assert.ok(f.createdAt.timestampValue && f.updatedAt.timestampValue);
      if(u.team===3) assert.equal(f.configuredPoint.doubleValue??Number(f.configuredPoint.integerValue),0);
    });
    if(lastWrites.length===1) originals.set(u.team,structuredClone(lastWrites[0]));
    if(sent?.status===200 && sent.data?.ok===true) await check(`API_T${u.team}_SAME_REQUEST_REPLAY`,async()=>{
      const again=await request(api,'POST',u.token,p);
      assert.equal(again.status,200); assert.equal(again.data?.deduplicated,true);
      assert.deepEqual(again.data.createdIds,sent.data.createdIds);
    });
    else console.log(`[NOT RUN] API_T${u.team}_SAME_REQUEST_REPLAY (create failed)`);
  }
  const officer=users[1], original=originals.get(2);
  if(!original) throw new Error('No actual REST write captured for team 2; cannot compare SDK or Rules');
  const makeWrite=(suffix,mutate)=>{
    const w=structuredClone(original); w.update.name=`${PREFIX}/${col}/${runId}_${suffix}`;
    w.update.fields.idempotencyKey={stringValue:`${runId}_${suffix}`};
    if(mutate) mutate(w.update.fields); return w;
  };
  await check('REST_DIRECT_CROSS_TEAM_DENIED',async()=>{
    const w=makeWrite('cross',f=>{f.teamId={integerValue:'2'};f.studentCode={stringValue:'TEST_3'};f.studentId={stringValue:'TEST_3'};});
    const r=await request(`${FS}:commit`,'POST',officer.token,{writes:[w]}); assert.equal(r.status,403);
  });
  await check('REST_DIRECT_SELF_APPROVAL_DENIED',async()=>{
    const w=makeWrite('self',f=>{f.status={stringValue:'approved'};f.approvedPoint={integerValue:'10'};});
    const r=await request(`${FS}:commit`,'POST',officer.token,{writes:[w]}); assert.equal(r.status,403);
  });
  await check('REST_DIRECT_ANONYMOUS_DENIED',async()=>{
    const r=await request(`${FS}:commit`,'POST',null,{writes:[makeWrite('anon')]}); assert.equal(r.status,403);
  });
  await check('REST_DIRECT_VALID_COMMIT',async()=>{
    const r=await request(`${FS}:commit`,'POST',officer.token,{writes:[makeWrite('direct')]}); assert.equal(r.status,200,`REST HTTP ${r.status} ${r.data?.error?.status??''}`);
  });
  // Compare SDK serverTimestamp with the exact captured backend field values,
  // preserving membership, record rules and named database. Separate test ID.
  const {initializeApp,deleteApp}=await import('firebase/app');
  const {getFirestore,connectFirestoreEmulator,doc,setDoc,serverTimestamp,getDocFromServer,terminate}=await import('firebase/firestore');
  sdkApp=initializeApp({projectId:PROJECT,apiKey:'demo-key'},`sdk_${runId}`);
  const db=getFirestore(sdkApp,DB);
  connectFirestoreEmulator(db,HOST,FSPORT,{mockUserToken:{sub:officer.uid,user_id:officer.uid,email:officer.email,email_verified:false,firebase:{sign_in_provider:'password'}}});
  try {
    await check('SDK_DIRECT_VALID_CREATE',async()=>{
      const w=makeWrite('sdk');const data={};
      for(const [k,v] of Object.entries(w.update.fields)) data[k]=v.stringValue??v.booleanValue??v.doubleValue??Number(v.integerValue);
      data.createdAt=serverTimestamp();data.updatedAt=serverTimestamp();
      const ref=doc(db,`${col}/${runId}_sdk`);
      await setDoc(ref,data);const read=await getDocFromServer(ref);assert.equal(read.exists(),true);assert.equal(read.data().approvedPoint,0);
    });
  } finally {await terminate(db);await deleteApp(sdkApp);}
  const teacherApp=initializeApp({projectId:PROJECT,apiKey:'demo-key'},`teacher_${runId}`);
  const teacherDb=getFirestore(teacherApp,DB);
  connectFirestoreEmulator(teacherDb,HOST,FSPORT,{mockUserToken:{sub:teacher,user_id:teacher,email:'teacher@example.test',email_verified:true,firebase:{sign_in_provider:'password'}}});
  try {
    if(results.some(r=>r.name==='API_T2_CREATE_AND_READ' && r.status==='PASS')) {
      await check('GVCN_READS_TEAM2_SUBMISSION',async()=>{
        const id=`rec_${runId}_2_0`;
        const snap=await getDocFromServer(doc(teacherDb,`${col}/${id}`));
        assert.equal(snap.exists(),true);assert.equal(snap.data().approvedPoint,0);
      });
    } else console.log('[NOT RUN] GVCN_READS_TEAM2_SUBMISSION (API create failed)');
  } finally {await terminate(teacherDb);await deleteApp(teacherApp);}
} finally {
  globalThis.fetch=realFetch;
  await new Promise(resolve=>server.close(resolve));
  console.log(JSON.stringify(results,null,2));
  if(results.some(r=>r.status==='FAIL')) process.exitCode=1;
}

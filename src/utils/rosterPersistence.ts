/** ROSTER-FAST-02B.3: pure, offline save planning. No Firebase writes or client-generated audit timestamps. */
import type { StudentProfile, RosterEvent, RosterTimelineContext } from './rosterTimeline';
import { validateBaselineConfirmation } from './rosterPreviewHelper';
import { isValidDateString, detectRosterAnomalies } from './rosterTimeline';
export interface RosterBaselineDoc {
  id:string; workspaceId:string; academicYearId:string; ownerUid:string;
  academicYearStart:string; academicYearEnd:string; studentsCount:number;
  studentsSnapshot:{id:string;code:string;fullName:string;initialTeam:number;initialStatus:string}[];
  version:number; confirmedBy:string;
}
export interface RosterEventDoc {
  id:string; studentId:string; studentCode:string; eventType:string; effectiveDate:string;
  reason?:string; newTeam?:number; workspaceId:string; academicYearId:string; ownerUid:string; adjustedBy:string; version:number;
  persistedAt?:any;
}
export interface PersistenceValidationResult {valid:boolean;errors:string[]}
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.trim()===v;
const ident=(v:unknown):v is string=>text(v)&&v.length<=64&&/^[A-Za-z0-9_-]+$/.test(v);
const ver=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1;
const eventTypes=new Set(['enrolled','transferred_in','transferred_out','dropped_out','returned','team_changed']);
const needsTeam=new Set(['enrolled','transferred_in','returned','team_changed']);
const team=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=4;
function ensure(ok:unknown,message:string):asserts ok {if(!ok)throw new Error(message);}
function baselineId(c:Pick<RosterTimelineContext,'workspaceId'|'academicYearId'>) {ensure(ident(c.workspaceId)&&ident(c.academicYearId),'Phạm vi không hợp lệ.');const id=`baseline_${c.workspaceId}_${c.academicYearId}`;ensure(id.length<=128,'ID mốc gốc quá dài.');return id;}
export function generateStableRosterEventId(workspaceId:string,academicYearId:string,studentId:string,eventType:string,effectiveDate:string):string {
  ensure(ident(workspaceId)&&ident(academicYearId)&&ident(studentId),'Định danh không hợp lệ.');
  ensure(eventTypes.has(eventType)&&isValidDateString(effectiveDate),'Loại hoặc ngày biến động không hợp lệ.');
  // Workspace is already a document path segment. Length-prefix year and student ID to avoid delimiter collisions.
  const id=`rev_${academicYearId.length}_${academicYearId}_${studentId.length}_${studentId}_${eventType}_${effectiveDate}`;
  ensure(id.length<=128,'ID biến động quá dài.');return id;
}
export function sanitizePayload<T>(obj:T):T {
  // Only used for plain draft data, never Firestore Timestamp or FieldValue.
  if(Array.isArray(obj)) {ensure(!obj.some(x=>x===undefined),'Mảng có giá trị undefined.');return obj.map(x=>sanitizePayload(x)) as T;}
  if(obj!==null&&typeof obj==='object') {ensure(Object.getPrototypeOf(obj)===Object.prototype,'Chỉ chấp nhận dữ liệu thuần.');return Object.fromEntries(Object.entries(obj).filter(([,v])=>v!==undefined).map(([k,v])=>[k,sanitizePayload(v)])) as T;}
  return obj;
}
export function prepareRosterBaselinePayload(profiles:StudentProfile[],context:RosterTimelineContext,ownerUid:string,currentVersion=1):RosterBaselineDoc {
  ensure(text(ownerUid)&&ownerUid.length<=128,'Thiếu định danh GVCN.');ensure(ver(currentVersion),'Phiên bản không hợp lệ.');
  const id=baselineId(context);
  const v=validateBaselineConfirmation(profiles,context.academicYearStart,context.academicYearEnd,context.workspaceId,context.academicYearId);
  ensure(v.valid,v.errors.join('; '));ensure(profiles.length<=500,'Danh sách quá lớn.');
  const studentsSnapshot=profiles.map(p=>{ensure(ident(p.id)&&text(p.code)&&p.code.length<=64,'Định danh học sinh không hợp lệ.');return {id:p.id,code:p.code,fullName:p.fullName,initialTeam:p.initialTeam!,initialStatus:p.initialStatus!};}).sort((a,b)=>a.id.localeCompare(b.id));
  return {id,workspaceId:context.workspaceId,academicYearId:context.academicYearId,ownerUid,academicYearStart:context.academicYearStart,academicYearEnd:context.academicYearEnd,studentsCount:profiles.length,studentsSnapshot,version:currentVersion,confirmedBy:ownerUid};
}
export function prepareRosterEventPayload(event:RosterEvent,context:RosterTimelineContext,ownerUid:string,currentVersion=1):RosterEventDoc {
  ensure(text(ownerUid)&&ownerUid.length<=128,'Thiếu định danh GVCN.');ensure(ver(currentVersion),'Phiên bản không hợp lệ.');
  ensure(event.workspaceId===context.workspaceId&&event.academicYearId===context.academicYearId,'Sai phạm vi biến động.');
  ensure(ident(event.studentId)&&text(event.studentCode)&&event.studentCode.length<=64,'Thiếu định danh học sinh.');
  ensure(isValidDateString(context.academicYearStart)&&isValidDateString(context.academicYearEnd)&&context.academicYearStart<context.academicYearEnd,'Mốc năm học không hợp lệ.');
  const id=generateStableRosterEventId(context.workspaceId,context.academicYearId,event.studentId,event.eventType,event.effectiveDate);
  ensure(event.effectiveDate>=context.academicYearStart&&event.effectiveDate<=context.academicYearEnd,'Biến động ngoài năm học.');
  if(needsTeam.has(event.eventType))ensure(team(event.newTeam),'Thiếu tổ hiệu lực.');else ensure(event.newTeam===undefined,'Loại biến động không nhận tổ mới.');
  return sanitizePayload({id,studentId:event.studentId,studentCode:event.studentCode,eventType:event.eventType,effectiveDate:event.effectiveDate,reason:event.reason?.trim()||undefined,newTeam:event.newTeam,workspaceId:context.workspaceId,academicYearId:context.academicYearId,ownerUid,adjustedBy:ownerUid,version:currentVersion});
}
export function validatePersistentBaseline(doc:Partial<RosterBaselineDoc>):PersistenceValidationResult {
  const errors:string[]=[];
  for(const [ok,msg] of [[text(doc.id),'ID'],[ident(doc.workspaceId),'workspace'],[ident(doc.academicYearId),'năm học'],[text(doc.ownerUid),'owner'],[isValidDateString(doc.academicYearStart as string),'ngày đầu'],[isValidDateString(doc.academicYearEnd as string),'ngày cuối'],[ver(doc.version),'phiên bản'],[Array.isArray(doc.studentsSnapshot)&&doc.studentsSnapshot.length===doc.studentsCount,'sĩ số'],[doc.confirmedBy===doc.ownerUid,'người xác nhận']])if(!ok)errors.push('Không hợp lệ: '+msg);
  if(!errors.length)try {
    const d=doc as RosterBaselineDoc;
    const c={workspaceId:d.workspaceId,academicYearId:d.academicYearId,academicYearStart:d.academicYearStart,academicYearEnd:d.academicYearEnd};
    const profiles=d.studentsSnapshot.map(p=>({...p,initialStatus:p.initialStatus as StudentProfile['initialStatus'],workspaceId:d.workspaceId,academicYearId:d.academicYearId}));
    const expected=prepareRosterBaselinePayload(profiles,c,d.ownerUid,d.version);ensure(d.id===expected.id,'ID mốc gốc sai.');
  }catch(e){errors.push(String(e));}
  return {valid:!errors.length,errors};
}
export function validatePersistentEvent(doc:Partial<RosterEventDoc>):PersistenceValidationResult {
  const errors:string[]=[];
  try {ensure(text(doc.ownerUid)&&doc.adjustedBy===doc.ownerUid&&ver(doc.version)&&text(doc.studentCode)&&doc.studentCode.length<=64,'Thiếu phạm vi/định danh/phiên bản.');ensure(doc.id===generateStableRosterEventId(doc.workspaceId!,doc.academicYearId!,doc.studentId!,doc.eventType!,doc.effectiveDate!),'ID sự kiện sai.');ensure(needsTeam.has(doc.eventType!)?team(doc.newTeam):doc.newTeam===undefined,'Tổ không hợp lệ.');}catch(e){errors.push(String(e));}
  return {valid:!errors.length,errors};
}
export function detectPersistenceVersionConflict(localVersion:number,serverVersion:number):boolean {return !Number.isSafeInteger(localVersion)||localVersion<0||!Number.isSafeInteger(serverVersion)||serverVersion<0||localVersion!==serverVersion;}
/** Pure validation/planning of a complete candidate history. No reads or writes. */
export function prepareRosterSavePlan(profiles:StudentProfile[],events:RosterEvent[],context:RosterTimelineContext,ownerUid:string,expectedVersion:number,existing?:{baseline:RosterBaselineDoc;eventIds:string[];events:RosterEventDoc[]}) {
  const actualVersion=existing?.baseline.version??0;
  ensure(!detectPersistenceVersionConflict(expectedVersion,actualVersion),'Xung đột phiên bản.');
  const version=actualVersion+1;
  const baseline=prepareRosterBaselinePayload(profiles,context,ownerUid,version);
  const candidate=events.map(e=>{ensure(text(e.reason),'Thiếu lý do biến động.');ensure(profiles.some(p=>p.id===e.studentId&&p.code===e.studentCode),'ID và mã không cùng hồ sơ.');return prepareRosterEventPayload(e,context,ownerUid,version);});
  ensure(new Set(candidate.map(e=>e.id)).size===candidate.length,'Trùng sự kiện.');
  const normalized=events.map((e,i)=>({...e,id:candidate[i].id}));
  const anomalies=detectRosterAnomalies(profiles,normalized,context.academicYearStart,context.academicYearEnd,context);
  ensure(!anomalies.length,anomalies.map(a=>a.description).join('; '));
  const compareBase=(b:RosterBaselineDoc)=>JSON.stringify([b.id,b.ownerUid,b.workspaceId,b.academicYearId,b.academicYearStart,b.academicYearEnd,b.studentsCount,b.confirmedBy,b.studentsSnapshot.map(p=>[p.id,p.code,p.fullName,p.initialTeam,p.initialStatus]).sort()]);
  const compareEvent=(e:RosterEventDoc)=>JSON.stringify([e.id,e.ownerUid,e.workspaceId,e.academicYearId,e.studentId,e.studentCode,e.eventType,e.effectiveDate,e.reason,e.newTeam,e.adjustedBy]);
  const oldIds=new Set<string>();
  if(existing){
    ensure(validatePersistentBaseline(existing.baseline).valid&&compareBase(existing.baseline)===compareBase(baseline),'Không được thay đổi danh sách gốc đã lưu.');
    const ids=existing.eventIds;ensure(new Set(ids).size===ids.length&&ids.length===existing.events.length,'Manifest sự kiện chưa đầy đủ.');
    for(const e of existing.events){ensure(validatePersistentEvent(e).valid&&e.version<=actualVersion&&ids.includes(e.id)&&!oldIds.has(e.id),'Sự kiện máy chủ không hợp lệ.');const next=candidate.find(c=>c.id===e.id);ensure(next&&compareEvent(e)===compareEvent(next),'Không được sửa/xóa sự kiện đã lưu.');oldIds.add(e.id);}
  }
  const newEvents=candidate.filter(e=>!oldIds.has(e.id));
  const noOp=!!existing&&newEvents.length===0;
  return {baseline:noOp?existing!.baseline:baseline,eventIds:candidate.map(e=>e.id).sort(),newEvents,noOp,expectedVersion,nextVersion:noOp?actualVersion:version};
}

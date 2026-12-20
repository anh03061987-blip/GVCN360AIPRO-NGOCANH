/** CROSS-FAST-03C.3: deterministic, fail-closed preview only. No authentication,
 * persistence, score writes or claim of historical application. */
import type { NormalizedCrossSourceEvent as Event } from '../types/crossSourceEvent';
import { compareTwoCrossSourceEvents } from './crossSourceMatcher';

/** Explicit, scoped adapter contract. Caller must select the effective historical
 * FlexibleEmulationConfig and map its actual criterion IDs/points/signs.
 * No automatic defaults or assumption that current configuration applies to old weeks. */
export interface ScoreConfiguration {
  configVersion: number;
  ownerUid: string; workspaceId: string; classId: string; academicYearId: string;
  effectiveFromWeek: number; effectiveThroughWeek: number;
  excusedAbsencePoints: number;
  unexcusedAbsencePoints: number; latenessPoints: number; cleaningOmissionPoints: number;
  speakingBonusPoints: number; otherBonusPoints: number;
  customCategoryPoints?: Record<string, number>;
  customCategoryKinds?: Record<string, 'deduction' | 'bonus' | 'neutral'>;
}
export interface DecisionInput {
  /** Stable ID allocated by caller for a distinct GVCN decision; never candidateKey.
   * Keep unchanged when later adding sources. Must be persisted by a future audited layer. */
  incidentId: string;
  confirmedBy: string;
  confirmedAt: string;
}
export interface CanonicalConfirmationInfo extends DecisionInput {
  approvalStatus: 'confirmed';
  auditTrail: { action: string; timestamp: string; actor: string; details: string }[];
}
export interface CanonicalEventRecord {
  canonicalEventId: string;
  ownerUid: string; workspaceId: string; classId: string; academicYearId: string;
  studentId: string; studentCode: string; studentName?: string; teamId: number;
  eventDate: string; weekNumber: number; session: Event['session']; period: number|null; dutyShiftId?: string;
  eventDomain: Event['eventDomain']; eventCategoryKey: string; eventMatchGroup: string;
  sourceEventIds: string[]; sources: Event[]; confirmation: CanonicalConfirmationInfo;
  projectedPoints: number | null;
  previouslyAppliedPoints: null; isApplied: null;
  applicationStatus: 'unknown'; eligibleForOfficialApplication: false; officialPoints: null;
  needsReconciliation: true; reconciliationReason: string; configVersion: number;
}
export interface GroupingProposal {
  canonicalEventId: string; sourceEvents: Event[]; reason: string;
  validToMerge: boolean; conflictNotes: string[];
  decision: DecisionInput | null; configSnapshot: string;
}
export interface CanonicalAggregationResult {
  canonicalEvents: CanonicalEventRecord[]; orphanEvents: Event[];
  sourceUsageMap: Record<string,string>; conflicts: {sourceEventId:string;reason:string}[];
}
const nonblank = (x:unknown): x is string => typeof x==='string' && x.trim().length>0 && x===x.trim();
const cmp = (a:string,b:string) => a<b?-1:a>b?1:0;
const own = (o:object,k:string) => Object.prototype.hasOwnProperty.call(o,k);
// Stable comparison independent of property insertion order; no lossy string normalization.
// Invalid numeric values cannot silently compare equal to null.
function snapshot(x:unknown): string {
  if (x === undefined) return 'undefined';
  if (typeof x==='number' && !Number.isFinite(x)) return `number:${String(x)}`;
  if (Array.isArray(x)) return '['+x.map(snapshot).join(',')+']';
  if (x && typeof x==='object') return '{'+Object.keys(x).sort(cmp).filter(k=>(x as Record<string,unknown>)[k]!==undefined).map(k=>JSON.stringify(k)+':'+snapshot((x as Record<string,unknown>)[k])).join(',')+'}';
  return JSON.stringify(x) ?? 'undefined';
}
function dateOK(v:string):boolean {
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+'T00:00:00Z'); return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
function instantOK(v:string):boolean {
  return typeof v==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(v) && dateOK(v.slice(0,10)) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === (v.includes('.')?v:v.replace('Z','.000Z'));
}
export function generateCanonicalEventId(ownerUid:string,workspaceId:string,classId:string,academicYearId:string,studentId:string,eventDate:string,domain:string,session:string,period:number|null,dutyShiftId:string,categoryKey:string,incidentId:string):string {
  if(![ownerUid,workspaceId,classId,academicYearId,studentId,domain,session,categoryKey,incidentId].every(nonblank)||!dateOK(eventDate)) return '';
  // Collision-free tuple for preview. A production store must choose a safe bounded document key.
  return 'can:'+JSON.stringify([ownerUid,workspaceId,classId,academicYearId,studentId,eventDate,domain,session,period,dutyShiftId,categoryKey,incidentId]);
}
function configMatches(e:Event,c:ScoreConfiguration):boolean {
  return !!c && Number.isSafeInteger(c.configVersion)&&c.configVersion>0 && [c.ownerUid,c.workspaceId,c.classId,c.academicYearId].every(nonblank) && c.ownerUid===e.ownerUid&&c.workspaceId===e.workspaceId&&c.classId===e.classId&&c.academicYearId===e.academicYearId && Number.isInteger(c.effectiveFromWeek)&&Number.isInteger(c.effectiveThroughWeek)&&c.effectiveFromWeek>=1&&c.effectiveThroughWeek<=35&&c.effectiveFromWeek<=c.effectiveThroughWeek&&e.weekNumber!==null&&e.weekNumber>=c.effectiveFromWeek&&e.weekNumber<=c.effectiveThroughWeek;
}
export function computePointsForEvent(categoryKey:string,_domain:string,config:ScoreConfiguration):number|null {
  if(categoryKey==='excused_absence') return 0;
  if(!config || categoryKey==='unverified_absence')return null;
  let val:unknown; let kind:'deduction'|'bonus'|'neutral'|undefined;
  switch(categoryKey){
    case 'unexcused_absence': val=config.unexcusedAbsencePoints;kind='deduction';break;
    case 'lateness': val=config.latenessPoints;kind='deduction';break;
    case 'cleaning_omission':val=config.cleaningOmissionPoints;kind='deduction';break;
    case 'speaking_bonus':val=config.speakingBonusPoints;kind='bonus';break;
    case 'other_bonus':val=config.otherBonusPoints;kind='bonus';break;
    default:
      if(config.customCategoryPoints&&config.customCategoryKinds&&own(config.customCategoryPoints,categoryKey)&&own(config.customCategoryKinds,categoryKey)){
        val=config.customCategoryPoints[categoryKey];kind=config.customCategoryKinds[categoryKey];
      }
  }
  if(typeof val!=='number'||!Number.isFinite(val))return null;
  return (kind==='deduction'&&val<=0)||(kind==='bonus'&&val>=0)||(kind==='neutral'&&val===0)?val:null;
}
function sourceProblems(e:Event,actor:string):string[] {
  const p:string[]=[];
  if(![e.sourceEventId,e.ownerUid,e.workspaceId,e.classId,e.academicYearId,e.studentId,e.studentCode,e.sourceCollection,e.sourceRecordId,e.eventCategoryKey,e.eventMatchGroup,e.candidateKey,e.originalContent].every(nonblank)||e.ownerUid!==actor||!Number.isInteger(e.teamId)||e.teamId<1||e.teamId>4) p.push('Thiếu hoặc sai định danh/phạm vi/tổ');
  if(!dateOK(e.eventDate)||e.weekNumber===null||!Number.isInteger(e.weekNumber)||e.weekNumber<1||e.weekNumber>35) p.push('Ngày hoặc tuần không hợp lệ');
  const duty=(e.eventDomain==='cleaning'||e.eventDomain==='labor')&&nonblank(e.dutyShiftId);
  if(!['morning','afternoon'].includes(e.session)||!(e.period!==null&&Number.isInteger(e.period)&&e.period>0||duty)||!['date_session_period','date_session'].includes(e.timePrecision)|| (e.period!==null&&e.timePrecision!=='date_session_period')|| (e.period===null&&!duty)) p.push('Thiếu thời điểm xác định');
  if(!['attendance','cleaning','labor','emulation','academic'].includes(e.eventDomain))p.push('Lĩnh vực không hợp lệ');
  if(e.sourceStatus!=='approved'||e.verificationStatus!=='approved'||e.needsReconciliation||e.reconciliationNote||e.pointDeductionApplied!==0)p.push('Nguồn chưa đủ điều kiện xác nhận');
  if(e.eventCategoryKey==='unverified_absence'||(e.eventMatchGroup==='absence'&&!['excused_absence','unexcused_absence'].includes(e.eventCategoryKey)))p.push('Trạng thái vắng chưa xác minh');
  if(['excused_absence','unexcused_absence'].includes(e.eventCategoryKey)&&e.eventMatchGroup!=='absence')p.push('Nhóm trạng thái vắng không nhất quán');
  if(e.eventCategoryKey==='excused_absence'&&e.approvedPoint!==null&&e.approvedPoint!==0)p.push('Điểm nguồn CP cần đối chiếu');
  return p;
}
export function evaluateGroupingProposal(sourceEvents:Event[],config:ScoreConfiguration,teacherConfirmed:boolean,actorUid:string,decision?:DecisionInput):GroupingProposal {
  const notes:string[]=[];
  const unique=new Map<string,Event>();
  for(const e of sourceEvents??[]){
    if(!e||!nonblank(e.sourceEventId)){notes.push('Nguồn thiếu ID');continue;}
    if(unique.has(e.sourceEventId)&&snapshot(unique.get(e.sourceEventId))!==snapshot(e))notes.push('Nguồn cùng ID khác nội dung');
    else unique.set(e.sourceEventId,e);
  }
  const events=[...unique.values()].sort((a,b)=>cmp(a.sourceEventId,b.sourceEventId));
  if(!events.length)notes.push('Danh sách nguồn rỗng');
  if(!teacherConfirmed||!nonblank(actorUid)||!decision||!nonblank(decision.incidentId)||decision.confirmedBy!==actorUid||!instantOK(decision.confirmedAt))notes.push('Thiếu xác nhận GVCN hợp lệ (kiểm tra nhất quán, không phải xác thực)');
  for(const e of events)notes.push(...sourceProblems(e,actorUid).map(s=>e.sourceEventId+': '+s));
  for(let i=0;i<events.length;i++)for(let j=i+1;j<events.length;j++){
    const a=events[i],b=events[j];
    if(a.studentId!==b.studentId||a.studentCode!==b.studentCode||a.teamId!==b.teamId||a.ownerUid!==b.ownerUid||a.workspaceId!==b.workspaceId||a.classId!==b.classId||a.academicYearId!==b.academicYearId||a.weekNumber!==b.weekNumber||a.eventDate!==b.eventDate||a.eventDomain!==b.eventDomain||a.eventCategoryKey!==b.eventCategoryKey||a.eventMatchGroup!==b.eventMatchGroup||a.session!==b.session||a.period!==b.period||(a.dutyShiftId??'')!==(b.dutyShiftId??'')||compareTwoCrossSourceEvents(a,b).status!=='exact_match')notes.push('Cặp nguồn không đủ căn cứ liên kết: '+a.sourceEventId+' / '+b.sourceEventId);
  }
  const first=events[0];
  // Configuration mismatches block preview rather than use current-week defaults.
  if(first&&!configMatches(first,config))notes.push('Cấu hình không đúng phạm vi/tuần/phiên bản');
  const id=first&&decision?generateCanonicalEventId(first.ownerUid,first.workspaceId,first.classId,first.academicYearId,first.studentId,first.eventDate,first.eventDomain,first.session,first.period,first.dutyShiftId??'',first.eventCategoryKey,decision.incidentId):'';
  if(!id)notes.push('Thiếu định danh quyết định');
  return {canonicalEventId:id,sourceEvents:events.map(e=>({...e})),reason:notes.length?'Cần đối chiếu':'Đề xuất xem trước đã xác nhận',validToMerge:notes.length===0,conflictNotes:notes,decision:decision?{...decision}:null,configSnapshot:snapshot(config)};
}
export function buildCanonicalAggregation(allEvents:Event[],proposals:GroupingProposal[],config:ScoreConfiguration,actorUid:string):CanonicalAggregationResult {
  const conflicts:CanonicalAggregationResult['conflicts']=[];
  const usage:Record<string,string>=Object.create(null);
  const canonicalEvents:CanonicalEventRecord[]=[];
  const byId=new Map<string,Map<string,Event>>();
  const report=(sourceEventId:string,reason:string)=>conflicts.push({sourceEventId,reason});
  for(const e of allEvents??[]){if(!e||!nonblank(e.sourceEventId)){report('','Nguồn thiếu ID');continue;}const group=byId.get(e.sourceEventId)??new Map();group.set(snapshot(e),e);byId.set(e.sourceEventId,group);}
  for(const [id,group] of byId)if(group.size>1)report(id,'Cùng ID nguồn nhưng khác nội dung');
  const claims=new Map<string,number>(), idClaims=new Map<string,number>(), decisionClaims=new Map<string,number>();
  for(const p of proposals){
    for(const id of new Set((p.sourceEvents??[]).map(e=>e.sourceEventId)))claims.set(id,(claims.get(id)??0)+1);
    if(p.canonicalEventId)idClaims.set(p.canonicalEventId,(idClaims.get(p.canonicalEventId)??0)+1);
    if(p.decision?.incidentId)decisionClaims.set(p.decision.incidentId,(decisionClaims.get(p.decision.incidentId)??0)+1);
  }
  for(const p of proposals){
    const ids=[...new Set((p.sourceEvents??[]).map(e=>e.sourceEventId))];
    const reject=(reason:string)=>{for(const id of ids.length?ids:[''])report(id,reason);};
    if(!p.validToMerge||!p.decision||p.configSnapshot!==snapshot(config)){reject('Đề xuất chưa hợp lệ hoặc cấu hình đã thay đổi');continue;}
    if(ids.some(id=>(claims.get(id)??0)>1)||(idClaims.get(p.canonicalEventId)??0)>1||(decisionClaims.get(p.decision.incidentId)??0)>1){reject('Các đề xuất chồng lấn nguồn hoặc định danh quyết định');continue;}
    if((p.sourceEvents??[]).some(e=>byId.get(e.sourceEventId)?.size!==1||!byId.get(e.sourceEventId)?.has(snapshot(e)))){reject('Nguồn không tồn tại, thay đổi hoặc xung đột; từ chối toàn nhóm');continue;}
    const events=ids.map(id=>[...byId.get(id)!.values()][0]);
    const verified=evaluateGroupingProposal(events,config,true,actorUid,p.decision);
    if(!verified.validToMerge||verified.canonicalEventId!==p.canonicalEventId){reject('Đề xuất không khớp kết quả kiểm tra lại');continue;}
    const first=verified.sourceEvents[0]; const points=computePointsForEvent(first.eventCategoryKey,first.eventDomain,config);
    for(const id of ids)usage[id]=verified.canonicalEventId;
    canonicalEvents.push({canonicalEventId:verified.canonicalEventId,ownerUid:first.ownerUid,workspaceId:first.workspaceId,classId:first.classId,academicYearId:first.academicYearId,studentId:first.studentId,studentCode:first.studentCode,studentName:first.studentName,teamId:first.teamId,eventDate:first.eventDate,weekNumber:first.weekNumber!,session:first.session,period:first.period,dutyShiftId:first.dutyShiftId,eventDomain:first.eventDomain,eventCategoryKey:first.eventCategoryKey,eventMatchGroup:first.eventMatchGroup,sourceEventIds:verified.sourceEvents.map(e=>e.sourceEventId),sources:verified.sourceEvents,confirmation:{...p.decision,approvalStatus:'confirmed',auditTrail:[{action:'canonical_group_preview',timestamp:p.decision.confirmedAt,actor:actorUid,details:`Xem trước ${ids.length} nguồn; chưa xác thực hoặc lưu quyết định.`}]},projectedPoints:points,previouslyAppliedPoints:null,isApplied:null,applicationStatus:'unknown',eligibleForOfficialApplication:false,officialPoints:null,needsReconciliation:true,reconciliationReason:points===null?'Thiếu cấu hình điểm hợp lệ; chưa xác minh lịch sử áp dụng':'Chưa xác minh lịch sử áp dụng điểm',configVersion:config.configVersion});
  }
  return {canonicalEvents:canonicalEvents.sort((a,b)=>cmp(a.canonicalEventId,b.canonicalEventId)),orphanEvents:[...byId.entries()].sort(([a],[b])=>cmp(a,b)).flatMap(([id,g])=>own(usage,id)?[]:[...g.entries()].sort(([a],[b])=>cmp(a,b)).map(([,e])=>e)),sourceUsageMap:usage,conflicts:conflicts.sort((a,b)=>cmp(a.sourceEventId,b.sourceEventId)||cmp(a.reason,b.reason))};
}

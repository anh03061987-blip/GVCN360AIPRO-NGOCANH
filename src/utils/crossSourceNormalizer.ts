import type { NormalizedCrossSourceEvent, EventDomain, EventSession, TimePrecision, VerificationStatus } from '../types/crossSourceEvent';

export interface StudentLookupRecord { id: string; code: string; fullName: string; team: number }
export interface CrossSourceContext { ownerUid: string; workspaceId: string; classId: string; academicYearId: string }
type Raw = Record<string, any>; // legacy source adapter; validation is explicit below
const str = (v: unknown): string => typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
const finite = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;
const key = (...parts: unknown[]) => JSON.stringify(parts);
const validScope = (c: CrossSourceContext) => [c.ownerUid,c.workspaceId,c.classId,c.academicYearId].every(x => typeof x === 'string' && x.trim() !== '');
export function normalizeCrossText(v: unknown): string {
  return str(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();
}
function dateOnly(v: unknown): string {
  const s = str(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  const d = new Date(s+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === s ? s : '';
}
function parseSession(v: unknown): EventSession {
  const s=normalizeCrossText(v);
  const a=/\b(sang|morning)\b/.test(s)||s==='s', b=/\b(chieu|afternoon)\b/.test(s)||s==='c';
  return a===b?'unknown':a?'morning':'afternoon';
}
export function parseSessionAndPeriod(sessionVal: unknown, periodOrSubject: unknown): { session: EventSession; period: number | null; precision: TimePrecision } {
  const explicit=parseSession(sessionVal), inferred=parseSession(periodOrSubject);
  const session=explicit!=='unknown' && inferred!=='unknown' && explicit!==inferred ? 'unknown' : explicit!=='unknown'?explicit:inferred;
  const raw=normalizeCrossText(periodOrSubject);
  const m=raw.match(/\btiet\s*([1-9][0-9]*)\b/) || raw.match(/^([1-9][0-9]*)$/);
  const period=m?Number(m[1]):null;
  return {session,period,precision:session!=='unknown'?(period!==null?'date_session_period':'date_session'):(period!==null?'date_period':'date_only')};
}
function absenceKey(v: unknown): string | undefined {
  const t=normalizeCrossText(v);
  if (['unverified','vang','vang hoc','vang truc','vang truc nhat','vang lao dong','vang chua xac minh','chua xac minh'].includes(t)||/\b(chua xac minh|chua ro|can xac minh)\b/.test(t)) return 'unverified_absence';
  const kp=t==='unexcused'||/\b(khong phep|vang kp|nghi kp|kp)\b/.test(t);
  const cp=t==='excused'||/\b(co phep|vang cp|nghi cp|cp)\b/.test(t);
  if(kp&&cp) return 'unverified_absence';
  if(kp) return 'unexcused_absence';
  if(cp) return 'excused_absence';
  return undefined;
}
export function determineEventDomain(text: string, eventType?: string): EventDomain {
  const t=normalizeCrossText(text), et=normalizeCrossText(eventType);
  if (et==='speaking'||et==='other bonus') return 'academic';
  if (/\b(lao dong|cong ich|trong cay)\b/.test(t)) return 'labor';
  if (/\b(truc nhat|ve sinh|quet lop|lau bang|vang truc|khong truc|bo truc)\b/.test(t)) return 'cleaning';
  if (et==='excused absence'||/\b(vang|di muon|tre|di tre|kp|cp|den muon)\b/.test(t)) return 'attendance';
  if (/\b(hoc tap|phat bieu|bai tap)\b/.test(t)) return 'academic';
  return 'emulation';
}
export function classifyTeamLeaderCategory(eventType: string, originalContent: string): { key: string; isExcused: boolean; isSpeaking: boolean; isBonus: boolean } {
  const t=normalizeCrossText(originalContent), et=normalizeCrossText(eventType);
  let k: string;
  if(et==='speaking') k='speaking_bonus';
  else if(et==='other bonus') k='other_bonus';
  else if(et==='excused absence') k=absenceKey(t)==='unexcused_absence'?'unverified_absence':'excused_absence';
  else if (/\b(vang|nghi)\b/.test(t) || ['cp','kp','excused','unexcused','unverified'].includes(t)) k=absenceKey(t)||'unverified_absence';
  else if (/^(tre|di tre|di muon|den muon|di hoc muon|di hoc tre)$/.test(t)) k='lateness';
  else if (/\b(khong truc|bo truc|khong thuc hien truc nhat|chua hoan thanh truc nhat|truc khong sach)\b/.test(t)) k='cleaning_omission';
  else k=`${et||'unclassified'}:${t||'unknown'}`;
  return {key:k,isExcused:k==='excused_absence',isSpeaking:k==='speaking_bonus',isBonus:k==='other_bonus'};
}
export function resolveStudentWithValidation(rawId: string, rawCode: string, rawName: string, roster: StudentLookupRecord[]): {studentId:string; studentCode:string; teamId:number; needsRec:boolean; note?:string} {
  const id=str(rawId),code=str(rawCode),name=normalizeCrossText(rawName);
  const unresolved=(note:string)=>({studentId:id,studentCode:code,teamId:0,needsRec:true,note});
  let matches:StudentLookupRecord[];
  if(id||code) {
    matches=roster.filter(s=>(!id||s.id===id)&&(!code||s.code===code));
    if(matches.length!==1) return unresolved('ID/mã học sinh không khớp duy nhất');
  } else {
    matches=roster.filter(s=>name && normalizeCrossText(s.fullName)===name);
    if(matches.length!==1) return unresolved('Họ tên không khớp duy nhất');
  }
  const s=matches[0];
  if(!s.id||!s.code||!Number.isInteger(s.team)||s.team<=0||roster.filter(x=>x.id===s.id).length!==1||roster.filter(x=>x.code===s.code).length!==1) return unresolved('Danh sách lớp thiếu hoặc trùng định danh/tổ');
  return {studentId:s.id,studentCode:s.code,teamId:s.team,needsRec:false};
}
export function generateStableSourceEventId(sourceCollection:string,recordId:string,itemId:string,studentId:string,context?:CrossSourceContext):string {
  // Exact case-sensitive source IDs; never normalize identifiers or use current time/random.
  return key(context?.ownerUid||'',context?.workspaceId||'',context?.classId||'',context?.academicYearId||'',sourceCollection,recordId,itemId,studentId);
}
export function generateCandidateKey(workspaceId:string,classId:string,academicYearId:string,studentCode:string,eventDate:string,domain:EventDomain,session:EventSession,period:number|null,ownerUid='',matchGroup='',dutyShiftId=''):string {
  if(!ownerUid||!workspaceId||!classId||!academicYearId||!studentCode||!dateOnly(eventDate)||!matchGroup) return '';
  return key(ownerUid,workspaceId,classId,academicYearId,studentCode,eventDate,domain,matchGroup,session,period,dutyShiftId);
}
const knownStatus=new Set(['pending','needs_confirmation','needs_revision','approved','rejected','cancelled','recorded']);
function groupFor(cat:string):string { return ['excused_absence','unexcused_absence','unverified_absence'].includes(cat)?'absence':cat; }
function project(rec:Raw, detail:Raw, roster:StudentLookupRecord[], c:CrossSourceContext, p:{collection:string; itemId:string; domain:EventDomain; category:string; content:string; date:unknown; session:unknown; period:unknown; role:string; shift?:string; note?:string; ledger?:boolean}):NormalizedCrossSourceEvent {
  const r=resolveStudentWithValidation(detail.studentId,detail.studentCode,detail.studentName,roster);
  const sp=parseSessionAndPeriod(p.session,p.period), eventDate=dateOnly(p.date), sourceRecordId=str(rec.id);
  const sourceStatus=str(rec.status)||(p.ledger?'recorded':'unknown');
  const notes=[r.note,p.note, !eventDate?'Thiếu hoặc sai ngày thực tế':'',sp.session==='unknown'?'Thiếu hoặc mâu thuẫn buổi':'',!sourceRecordId?'Thiếu ID nguồn':'',!validScope(c)?'Thiếu phạm vi lớp/năm học':'',p.category==='unverified_absence'?'Vắng chưa xác minh':'',rec.needsReconciliation?'Nguồn yêu cầu đối chiếu':''];
  const scopeConflict=(['ownerUid','workspaceId','classId','academicYearId'] as const).some(k=>str(rec[k])&&str(rec[k])!==c[k]);
  if(scopeConflict) notes.push('Phạm vi nguồn không khớp ngữ cảnh');
  if(detail.teamId!=null && r.teamId && Number(detail.teamId)!==r.teamId) notes.push('Tổ trong nguồn khác danh sách lớp');
  if(!knownStatus.has(sourceStatus)) notes.push('Trạng thái nguồn chưa xác định');
  const attendanceRefId=str(rec.attendanceRefId),sourceTicketId=str(rec.sourceTicketId);
  if(p.ledger&&!sourceTicketId) notes.push('Sổ điểm danh thiếu liên kết phiếu gốc');
  if(['excused_absence','unverified_absence'].includes(p.category) && sourceStatus==='approved' && finite(rec.approvedPoint)!==null && finite(rec.approvedPoint)!==0) notes.push('Điểm nguồn không phù hợp trạng thái vắng; cần GVCN đối chiếu');
  const matchGroup=groupFor(p.category);
  const candidateKey=r.needsRec||scopeConflict||!validScope(c)||!sourceRecordId||!eventDate ? '' : generateCandidateKey(c.workspaceId,c.classId,c.academicYearId,r.studentCode,eventDate,p.domain,sp.session,sp.period,c.ownerUid,matchGroup,p.shift);
  const needsReconciliation=notes.some(Boolean);
  return {sourceEventId:generateStableSourceEventId(p.collection,sourceRecordId,p.itemId,str(detail.studentId)||str(detail.studentCode)||str(detail.studentName),c),candidateKey,...c,studentId:r.studentId,studentCode:r.studentCode,studentName:str(detail.studentName)||undefined,teamId:r.teamId,eventDate,weekNumber:finite(rec.weekNumber),weekLabel:str(rec.weekLabel)||null,session:sp.session,period:sp.period,dutyShiftId:p.shift||undefined,eventDomain:p.domain,eventCategoryKey:p.category,eventMatchGroup:matchGroup,originalContent:p.content,normalizedContent:normalizeCrossText(p.content),sourceRole:p.role,sourceCollection:p.collection,sourceRecordId,sourceItemId:p.itemId,sourceStatus,sourceKind:str(rec.source)||undefined,sourceCategoryId:str(rec.categoryId)||undefined,sourceCategoryName:str(rec.categoryName)||undefined,attendanceRefId:attendanceRefId||undefined,sourceTicketId:sourceTicketId||undefined,verificationStatus:needsReconciliation?'needs_reconciliation':knownStatus.has(sourceStatus)?sourceStatus as VerificationStatus:'unknown',timePrecision:eventDate?sp.precision:'missing_date',needsReconciliation,configuredPoint:finite(rec.configuredPoint),approvedPoint:sourceStatus==='approved'?finite(rec.approvedPoint):null,pointDeductionApplied:0,reconciliationNote:notes.filter(Boolean).join('; ')||undefined};
}
export function normalizeTeamLeaderRecordToEvent(rec:Raw,roster:StudentLookupRecord[],c:CrossSourceContext):NormalizedCrossSourceEvent {
  const content=str(rec.originalContent), et=str(rec.eventType), classification=classifyTeamLeaderCategory(et,content);
  let domain=determineEventDomain(content,et);
  let category=classification.key;
  const cid=str(rec.categoryId);
  // Only use established semantic IDs as fallback; never override conflicting explicit absence evidence.
  if(category.startsWith('common violation:') && cid==='cv_late' && domain!=='cleaning' && domain!=='labor') {category='lateness';domain='attendance';}
  if(category.startsWith('common violation:') && cid==='cv_no_duty' && domain!=='attendance' && domain!=='labor') {category='cleaning_omission';domain='cleaning';}
  if(category.startsWith('common violation:') && cid==='cv_unexcused_absence' && domain!=='cleaning' && domain!=='labor') {category='unexcused_absence';domain='attendance';}
  if(category==='other_bonus') category='other_bonus:'+key(cid,normalizeCrossText(content));
  return project(rec,rec,roster,c,{collection:'flexible_emulation_records',itemId:'record',domain,category,content,date:rec.eventDate,session:rec.session,period:rec.subjectOrPeriod,role:str(rec.submittedByRole)||'unknown',shift:str(rec.dutyShiftId),note:!content?'Thiếu nội dung gốc':undefined});
}
export function normalizeClassMonitorRecordToEvents(rec:Raw,roster:StudentLookupRecord[],c:CrossSourceContext):NormalizedCrossSourceEvent[] {
  const ledger=!Array.isArray(rec.attendanceDetails)&&Array.isArray(rec.details);
  const details=ledger?rec.details:rec.attendanceDetails;
  if(!Array.isArray(details)) return [];
  const counts=new Map<string,number>();
  const identity=(d:Raw)=>str(d.studentId)||str(d.studentCode)?key(str(d.studentId),str(d.studentCode)):key(str(d.studentName));
  const occurrences=new Map<string,number>();
  for(const d of details) if(d&&typeof d==='object') counts.set(identity(d),(counts.get(identity(d))||0)+1);
  const results:NormalizedCrossSourceEvent[]=[];
  for(const d of details) {
    if(!d||typeof d!=='object') continue;
    const status=normalizeCrossText(d.status||d.type);
    if(['present','unknown','co mat','chua ghi nhan'].includes(status)) continue;
    const cat=['late','di muon','di tre','tre','di hoc muon','di hoc tre','co mat di muon'].includes(status)?'lateness':absenceKey(status);
    if(!cat) continue;
    const id=identity(d), repeated=(counts.get(id)||0)>1;
    const occurrenceKey=key(id,status); const occurrence=(occurrences.get(occurrenceKey)||0)+1; occurrences.set(occurrenceKey,occurrence);
    results.push(project(rec,d,roster,c,{collection:ledger?'attendance':'tickets',itemId:repeated?key(id,status,occurrence):id,domain:'attendance',category:cat,content:str(d.status||d.type),date:rec.date||rec.eventDate,session:rec.session,period:rec.subjectOrPeriod,role:ledger?'attendance_ledger':str(rec.submittedByRole)||'unknown',ledger,note:repeated?'Nhiều dòng cùng định danh trong phiếu':undefined}));
  }
  return results;
}
export function normalizeLaborDeputyRecordToEvents(rec:Raw,roster:StudentLookupRecord[],c:CrossSourceContext):NormalizedCrossSourceEvent[] {
  const h=rec.hygieneData;
  // New incident reports are management information only; legacy evaluations stay untouched.
  if (h?.kind === "incident_information") return [];
  if(!h||!h.evaluations||typeof h.evaluations!=='object'||Array.isArray(h.evaluations)) return [];
  const out:NormalizedCrossSourceEvent[]=[];
  for(const [studentName,value] of Object.entries(h.evaluations)) {
    const t=normalizeCrossText(value);
    if(['','chua kiem tra','hoan thanh tot','hoan thanh'].includes(t)) continue;
    const category=['chua hoan thanh','khong thuc hien','bo truc'].includes(t)?'cleaning_omission':absenceKey(t);
    if(!category) continue;
    out.push(project(rec,{studentName},roster,c,{collection:'tickets',itemId:key('hygiene',studentName),domain:'cleaning',category,content:str(value),date:rec.date||rec.eventDate,session:h.sessionLabel||rec.session,period:rec.subjectOrPeriod,shift:str(h.dutyShiftId||rec.dutyShiftId),role:str(rec.submittedByRole)||'unknown'}));
  }
  return out;
}

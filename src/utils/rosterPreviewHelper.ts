/** ROSTER-FAST-02A.2 — session-only, explicitly confirmed roster preview. */
import type { StudentRecord } from '../types/gvcn';
import type { StudentProfile, RosterEvent, RosterTimelineContext } from './rosterTimeline';
import { isValidDateString, detectRosterAnomalies, assessRosterAtDate } from './rosterTimeline';
export interface BaselineValidationResult { valid: boolean; errors: string[] }
export interface EventValidationResult { valid: boolean; error?: string }
export type BaselineChoice = 'enrolled' | 'transferred_in' | 'unknown';
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const validTeam = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4;
export function convertStudentRecordToProfile(record: StudentRecord, workspaceId: string, academicYearId: string): StudentProfile {
  return {id: record.id, code: record.code, fullName: record.fullName, gender: record.gender, dob: record.dob,
    initialTeam: validTeam(record.team) ? record.team : undefined, initialStatus: 'unknown', workspaceId, academicYearId};
}
/** Bind confirmation to the entire scope, dates, and baseline choices, not merely array length. */
export function rosterBaselineKey(ownerUid: string, context: RosterTimelineContext, profiles: StudentProfile[]): string {
  return JSON.stringify([ownerUid,context.workspaceId,context.academicYearId,context.academicYearStart,context.academicYearEnd,
    profiles.map(p=>JSON.stringify([p.id,p.code,p.fullName,p.initialTeam,p.initialStatus,p.workspaceId,p.academicYearId])).sort()]);
}
export function validateBaselineConfirmation(profiles: StudentProfile[], start: string,end: string,workspaceId: string,academicYearId: string): BaselineValidationResult {
  const errors: string[]=[];
  if(!text(workspaceId)||!text(academicYearId)) errors.push('Thiếu phạm vi lớp hoặc năm học.');
  if(!isValidDateString(start)||!isValidDateString(end)||start>=end) errors.push('Mốc năm học không hợp lệ.');
  if(!profiles.length) errors.push('Danh sách học sinh trống.');
  const ids=new Set<string>(), codes=new Set<string>();
  for(const p of profiles){
    if(!text(p.id)||!text(p.code)||!text(p.fullName)) errors.push(`Thiếu định danh/họ tên: ${p.fullName||p.id||'Hồ sơ chưa rõ'}.`);
    if(ids.has(p.id)||codes.has(p.code)) errors.push(`Trùng định danh: ${p.fullName}.`);
    ids.add(p.id);codes.add(p.code);
    if(p.workspaceId!==workspaceId||p.academicYearId!==academicYearId) errors.push(`Sai phạm vi: ${p.fullName}.`);
    if(p.initialStatus!=='enrolled'&&p.initialStatus!=='transferred_in') errors.push(`Chưa xác nhận trạng thái đầu năm: ${p.fullName}.`);
    if(!validTeam(p.initialTeam)) errors.push(`Chưa xác nhận tổ: ${p.fullName}.`);
  }
  return {valid:errors.length===0,errors};
}
/** A non-enrolled-at-start profile may await its first explicitly recorded joining event. */
export function pendingArrivalProfiles(profiles: StudentProfile[],events: RosterEvent[]) {
  return profiles.filter(p=>p.initialStatus==='transferred_in'&&!events.some(e=>e.studentId===p.id&&e.studentCode===p.code));
}
export function validatePreviewEvent(newEvent: RosterEvent,existingEvents: RosterEvent[],profiles: StudentProfile[],context: RosterTimelineContext): EventValidationResult {
  const baseline=validateBaselineConfirmation(profiles,context.academicYearStart,context.academicYearEnd,context.workspaceId,context.academicYearId);
  if(!baseline.valid) return {valid:false,error:baseline.errors.join(' ')};
  if(newEvent.workspaceId!==context.workspaceId||newEvent.academicYearId!==context.academicYearId) return {valid:false,error:'Biến động sai phạm vi.'};
  if(!text(newEvent.id)||!text(newEvent.studentId)||!text(newEvent.studentCode)||!profiles.some(p=>p.id===newEvent.studentId&&p.code===newEvent.studentCode)) return {valid:false,error:'ID và mã phải cùng xác định một học sinh.'};
  if(!text(newEvent.reason)) return {valid:false,error:'Cần nhập lý do biến động.'};
  const events=[...existingEvents,newEvent];
  const pending=pendingArrivalProfiles(profiles,events);
  const issues=detectRosterAnomalies(profiles,events,context.academicYearStart,context.academicYearEnd,context)
    .filter(a=>!(a.anomalyType==='insufficient_evidence'&&pending.some(p=>p.id===a.studentId&&p.code===a.studentCode)));
  return issues.length?{valid:false,error:issues.map(a=>a.description).join(' ')}:{valid:true};
}
export function getPreviewRows(profiles:StudentProfile[],events:RosterEvent[],targetDate:string,context:RosterTimelineContext,filterTeam='all',filterStatus='all') {
  const assessment=assessRosterAtDate(profiles,events,targetDate,context);
  if(!assessment.readyForOfficialUse) return [];
  const active=new Map(assessment.activeStudents.map(p=>[p.id,p]));
  return profiles.map(p=>{
    const past=events.filter(e=>e.studentId===p.id&&e.studentCode===p.code&&e.workspaceId===context.workspaceId&&e.academicYearId===context.academicYearId&&e.effectiveDate<=targetDate).sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate));
    const lastMembership=past.filter(e=>e.eventType!=='team_changed').at(-1);
    const isActive=active.has(p.id);
    const status=isActive?(lastMembership?.eventType==='returned'?'returned':lastMembership?.eventType==='transferred_in'?'transferred_in':'active'):(lastMembership?.eventType==='dropped_out'?'dropped_out':lastMembership?.eventType==='transferred_out'?'transferred_out':'not_yet_enrolled');
    const team=isActive?active.get(p.id)?.initialTeam:undefined;
    return {profile:p,isActive,status,team};
  }).filter(r=>(filterTeam==='all'||r.team===Number(filterTeam))&&(filterStatus==='all'||(filterStatus==='active'?r.isActive:r.status===filterStatus)));
}

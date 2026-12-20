/**
 * ROSTER-FAST-01: Roster Timeline & Student Fluctuation Management Utilities
 * Principles:
 * - One student - one event - accurate tracking over time.
 * - Do not delete student profiles upon leaving (preserve records).
 * - Do not hardcode class identifiers (e.g. '12D6') in business logic.
 * - Strict date validation, anomaly detection, team tracking, and active roster calculation by date.
 */

export type RosterEventType =
  | 'enrolled'
  | 'transferred_in'
  | 'transferred_out'
  | 'dropped_out'
  | 'returned'
  | 'team_changed';

export interface StudentProfile {
  id: string;
  code: string;
  fullName: string;
  gender?: string;
  dob?: string;
  initialTeam?: number;
  initialStatus?: 'enrolled' | 'transferred_in' | 'dropped_out' | 'unknown';
  workspaceId?: string;
  academicYearId?: string;
}

export interface RosterEvent {
  id: string;
  studentId: string;
  studentCode: string;
  eventType: RosterEventType;
  effectiveDate: string; // 'YYYY-MM-DD'
  reason?: string;
  newTeam?: number;
  workspaceId: string;
  academicYearId: string;
  adjustedBy?: string;
  adjustedAt?: string;
  note?: string;
}

export interface RosterTimelineContext {
  workspaceId: string;
  academicYearId: string;
  academicYearStart: string; // e.g. '2026-09-07'
  academicYearEnd: string;   // e.g. '2027-05-31'
}

export interface RosterAnomaly {
  studentId: string;
  studentCode: string;
  studentName: string;
  anomalyType: 
    | 'invalid_date' 
    | 'overlapping_events' 
    | 'leave_before_enroll' 
    | 'duplicate_identifier' 
    | 'scope_mismatch' 
    | 'insufficient_evidence'
    | 'missing_required_fields'
    | 'identity_mismatch'
    | 'invalid_team'
    | 'invalid_context'
    | 'invalid_event';
  description: string;
}

export interface StudyInterval {
  startDate: string;
  endDate: string; // inclusive: last day actually enrolled
  status: 'active' | 'left' | 'transferred_out' | 'dropped_out';
}

/** All calendar comparisons use validated YYYY-MM-DD strings, not local timestamps. */
export function isValidDateString(value: string): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split('-').map(Number);
  return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y,m,0)).getUTCDate();
}
export function compareDates(a: string,b: string): number { return a < b ? -1 : a > b ? 1 : 0; }
const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const team = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const validContext = (c: RosterTimelineContext): boolean => !!c && text(c.workspaceId) && text(c.academicYearId) && isValidDateString(c.academicYearStart) && isValidDateString(c.academicYearEnd) && c.academicYearStart <= c.academicYearEnd;
const within = (d: string,c: RosterTimelineContext) => isValidDateString(d) && d >= c.academicYearStart && d <= c.academicYearEnd;
const prevDay = (d: string) => { const t = new Date(d+'T00:00:00Z'); t.setUTCDate(t.getUTCDate()-1); return t.toISOString().slice(0,10); };
const joins = new Set<RosterEventType>(['enrolled','transferred_in','returned']);
const leaves = new Set<RosterEventType>(['transferred_out','dropped_out']);
const types = new Set<RosterEventType>([...joins,...leaves,'team_changed']);
const initialStatuses = new Set(['enrolled','transferred_in','dropped_out','unknown']);
interface History { profile: StudentProfile; intervals: StudyInterval[]; teamChanges: {date:string;team:number}[]; }
interface Evaluation { histories: History[]; anomalies: RosterAnomaly[]; }

/** One validation/replay path for daily, weekly, and team projections. Invalid histories
 * are excluded from preview and NEVER qualify an official roster. No cross-scope fallback. */
function evaluate(profiles: StudentProfile[], events: RosterEvent[], c: RosterTimelineContext): Evaluation {
  const anomalies: RosterAnomaly[] = [];
  const histories: History[] = [];
  const bad = new Set<StudentProfile>();
  function issue(type: RosterAnomaly['anomalyType'], description: string, p?: StudentProfile, e?: RosterEvent) {
    anomalies.push({studentId:p?.id || e?.studentId || '',studentCode:p?.code || e?.studentCode || '',studentName:p?.fullName || '',anomalyType:type,description});
    if(p) bad.add(p);
  }
  if(!validContext(c)) { issue('invalid_context','Thiếu phạm vi hoặc mốc năm học không hợp lệ.'); return {histories,anomalies}; }
  if(!profiles.length) issue('insufficient_evidence','Chưa có hồ sơ học sinh để xác nhận danh sách.');
  const byId = new Map<string,StudentProfile[]>(), byCode = new Map<string,StudentProfile[]>();
  for(const p of profiles) {
    if(!p || !text(p.id) || !text(p.code) || !text(p.fullName)) {issue('missing_required_fields','Hồ sơ thiếu định danh hoặc họ tên.',p); continue;}
    if((p.workspaceId !== undefined && p.workspaceId !== c.workspaceId) || (p.academicYearId !== undefined && p.academicYearId !== c.academicYearId)) {issue('scope_mismatch','Hồ sơ khác lớp hoặc năm học.',p);continue;}
    byId.set(p.id,[...(byId.get(p.id)||[]),p]); byCode.set(p.code,[...(byCode.get(p.code)||[]),p]);
    if(p.initialStatus !== undefined && !initialStatuses.has(p.initialStatus)) issue('invalid_event','Trạng thái ban đầu không hợp lệ.',p);
    if(p.initialTeam !== undefined && !team(p.initialTeam)) issue('invalid_team','Tổ ban đầu không hợp lệ.',p);
  }
  for(const m of [byId,byCode]) for(const list of m.values()) if(list.length>1) for(const p of list) issue('duplicate_identifier','Trùng ID hoặc mã học sinh.',p);
  const eventLists = new Map<StudentProfile,RosterEvent[]>();
  const eventIds = new Map<string,{e:RosterEvent,p?:StudentProfile}[]>();
  for(const e of events) {
    if(!e) {issue('invalid_event','Bản ghi biến động rỗng.');continue;}
    if(e.workspaceId !== c.workspaceId || e.academicYearId !== c.academicYearId) {issue('scope_mismatch','Sự kiện khác lớp hoặc năm học.',undefined,e);continue;}
    const a = byId.get(e.studentId)||[], b = byCode.get(e.studentCode)||[];
    const p = a.length===1 && b.length===1 && a[0]===b[0] ? a[0] : undefined;
    if(!p) {issue('identity_mismatch','ID và mã không cùng xác định một học sinh duy nhất.',undefined,e);for(const q of [...a,...b]) bad.add(q);continue;}
    if(!text(e.id)) {issue('missing_required_fields','Thiếu ID sự kiện.',p,e);continue;}
    eventIds.set(e.id,[...(eventIds.get(e.id)||[]),{e,p}]);
    if(!within(e.effectiveDate,c)) {issue('invalid_date','Ngày hiệu lực không hợp lệ hoặc ngoài năm học.',p,e);continue;}
    if(!types.has(e.eventType)) {issue('invalid_event','Loại biến động không hợp lệ.',p,e);continue;}
    if((e.newTeam !== undefined && !team(e.newTeam)) || (e.eventType==='team_changed' && !team(e.newTeam)) || (leaves.has(e.eventType) && e.newTeam!==undefined)) {issue('invalid_team','Thông tin tổ không phù hợp với biến động.',p,e);continue;}
    eventLists.set(p,[...(eventLists.get(p)||[]),e]);
  }
  for(const list of eventIds.values()) if(list.length>1) for(const {p,e} of list) issue('duplicate_identifier','Trùng ID sự kiện; cần xác minh bản ghi.',p,e);
  for(const p of profiles) {
    if(!p || bad.has(p)) continue;
    const list = [...(eventLists.get(p)||[])].sort((a,b)=>compareDates(a.effectiveDate,b.effectiveDate));
    let active = p.initialStatus==='enrolled';
    let hadEnrollment = active;
    let currentStart: string|undefined = active ? c.academicYearStart : undefined;
    let currentTeam = p.initialTeam;
    const intervals: StudyInterval[] = [];
    const teamChanges: History['teamChanges'] = [];
    if(active && !team(currentTeam)) issue('invalid_team','Thiếu tổ ban đầu đã xác nhận.',p);
    if(!active && !list.length) issue('insufficient_evidence','Chưa có căn cứ xác định lịch sử học.',p);
    for(let i=0;i<list.length;i++) {
      const e=list[i];
      if(i && list[i-1].effectiveDate===e.effectiveDate) {issue('overlapping_events','Nhiều biến động cùng ngày; cần xác minh thứ tự hoặc gộp thành một sự kiện hợp lệ.',p,e);continue;}
      if(joins.has(e.eventType)) {
        if(active || (e.eventType==='returned' && !hadEnrollment) || (e.eventType!=='returned' && hadEnrollment)) {issue('overlapping_events','Trạng thái vào học/quay lại không phù hợp lịch sử.',p,e);continue;}
        if(e.newTeam!==undefined) currentTeam=e.newTeam;
        if(!team(currentTeam)) {issue('invalid_team','Thiếu tổ tại ngày vào học.',p,e);continue;}
        active=true;hadEnrollment=true;currentStart=e.effectiveDate;
        teamChanges.push({date:e.effectiveDate,team:currentTeam});
      } else if(leaves.has(e.eventType)) {
        if(!active || !currentStart) {issue('leave_before_enroll','Nghỉ học khi chưa có trạng thái đang học.',p,e);if(!hadEnrollment) issue('insufficient_evidence','Thiếu căn cứ đã vào học.',p,e);continue;}
        // Effective leave day is NOT a day of study.
        if(currentStart<e.effectiveDate) intervals.push({startDate:currentStart,endDate:prevDay(e.effectiveDate),status:'active'});
        active=false;currentStart=undefined;
      } else {
        if(!active || !team(e.newTeam)) {issue('invalid_event','Không đổi tổ khi học sinh không đang học.',p,e);continue;}
        currentTeam=e.newTeam;teamChanges.push({date:e.effectiveDate,team:currentTeam});
      }
    }
    if(active && currentStart) intervals.push({startDate:currentStart,endDate:c.academicYearEnd,status:'active'});
    if(!bad.has(p)) histories.push({profile:p,intervals,teamChanges});
  }
  return {histories,anomalies};
}
function project(h: History,d: string): StudentProfile|undefined {
  if(!h.intervals.some(i=>i.startDate<=d && d<=i.endDate)) return undefined;
  let t=h.profile.initialTeam;
  for(const change of h.teamChanges) if(change.date<=d) t=change.team;
  return {...h.profile,initialTeam:t};
}
/** For official workflows, require readyForOfficialUse=true before using the roster; this is necessary, not sufficient.
 * Caller must independently verify owner, complete scoped data and confirmed baseline.
 * Other projections are previews only; never use their partial counts to write attendance or scores. */
export function assessRosterAtDate(profiles: StudentProfile[],events: RosterEvent[],targetDate: string,context: RosterTimelineContext) {
  const result=evaluate(profiles,events,context);
  if(!validContext(context) || !within(targetDate,context)) {
    return {activeStudents:[] as StudentProfile[],readyForOfficialUse:false,anomalies:[...result.anomalies,{studentId:'',studentCode:'',studentName:'',anomalyType:'invalid_date' as const,description:'Ngày cần xem ngoài phạm vi năm học.'}]};
  }
  const activeStudents=result.histories.map(h=>project(h,targetDate)).filter((v):v is StudentProfile=>v!==undefined);
  return {activeStudents,readyForOfficialUse:result.anomalies.length===0,anomalies:result.anomalies};
}
export function getActiveStudentsAtDate(profiles: StudentProfile[],events: RosterEvent[],targetDate: string,context: RosterTimelineContext): StudentProfile[] {
  return assessRosterAtDate(profiles,events,targetDate,context).activeStudents;
}
export function getClassSizeAtDate(profiles: StudentProfile[],events: RosterEvent[],targetDate: string,context: RosterTimelineContext) {
  const first=assessRosterAtDate(profiles,events,context.academicYearStart,context);
  const now=assessRosterAtDate(profiles,events,targetDate,context);
  return {initialSize:first.activeStudents.length,currentSize:now.activeStudents.length,activeStudents:now.activeStudents,readyForOfficialUse:now.readyForOfficialUse,anomalies:now.anomalies};
}
export function getStudentsPerTeamAtDate(profiles: StudentProfile[],events: RosterEvent[],targetDate: string,context: RosterTimelineContext): Record<number,StudentProfile[]> {
  const result: Record<number,StudentProfile[]>={};
  for(const p of getActiveStudentsAtDate(profiles,events,targetDate,context)) if(team(p.initialTeam)) (result[p.initialTeam]??=[]).push(p);
  return result;
}
export function getStudentsIntersectingWeek(profiles: StudentProfile[],events: RosterEvent[],weekStartDate: string,weekEndDate: string,context: RosterTimelineContext): StudentProfile[] {
  if(!validContext(context) || !isValidDateString(weekStartDate) || !isValidDateString(weekEndDate) || weekStartDate>weekEndDate) return [];
  const start=weekStartDate<context.academicYearStart?context.academicYearStart:weekStartDate;
  const end=weekEndDate>context.academicYearEnd?context.academicYearEnd:weekEndDate;
  if(start>end) return [];
  return evaluate(profiles,events,context).histories.filter(h=>h.intervals.some(i=>i.startDate<=end && i.endDate>=start)).map(h=>({...h.profile}));
}
/** For legacy four-argument calls, scope must be available on the profile.
 * Prefer passing explicit context. End date is inclusive, not the leave effective date. */
export function getStudentStudyIntervals(profile: StudentProfile,events: RosterEvent[],academicYearStart: string,academicYearEnd: string,context?: RosterTimelineContext): StudyInterval[] {
  const c=context??{workspaceId:profile.workspaceId??'',academicYearId:profile.academicYearId??'',academicYearStart,academicYearEnd};
  if(c.academicYearStart!==academicYearStart || c.academicYearEnd!==academicYearEnd) return [];
  // Only events possibly referring to this profile; identity mismatch is still checked.
  return evaluate([profile],events.filter(e=>!e || e.studentId===profile.id || e.studentCode===profile.code),c).histories[0]?.intervals??[];
}
export function detectRosterAnomalies(profiles: StudentProfile[],events: RosterEvent[],academicYearStart: string,academicYearEnd: string,context: RosterTimelineContext): RosterAnomaly[] {
  if(context.academicYearStart!==academicYearStart || context.academicYearEnd!==academicYearEnd) return [{studentId:'',studentCode:'',studentName:'',anomalyType:'invalid_context',description:'Mốc năm học mâu thuẫn.'}];
  return evaluate(profiles,events,context).anomalies;
}

import type { AttendanceRecord, StudentRecord } from '../types/gvcn';

export type DirectDraft = Record<string, { status: 'present' | 'excused' | 'unexcused' | 'late' | 'unrecorded'; note: string }>;
type Detail = NonNullable<AttendanceRecord['details']>[number];
export type DirectAttendancePayload = Pick<AttendanceRecord, 'date' | 'session' | 'totalStudents' | 'presentCount' | 'excusedCount' | 'unexcusedCount' | 'lateCount' | 'absentSummary' | 'recordedBy'> & { ownerUid: string; details: Detail[] };
export interface DirectAttendanceInput {
  date: string;
  session: 'Sáng' | 'Chiều';
  students: StudentRecord[];
  draft: Record<string, { status: string; note: string }>;
  ownerUid: string;
  teacherName: string;
}
export interface DirectAttendanceResult { success: boolean; attendanceRecord?: DirectAttendancePayload; error?: string }
const validText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v === v.trim();
const validTeam = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4;
const statusSet = new Set(['present', 'excused', 'unexcused', 'late']);
export function attendanceDraftKey(uid: string, ownerUid: string, workspaceId: string, role: string, date: string, session: string): string {
  return JSON.stringify([uid, ownerUid, workspaceId, role, date, session]);
}
export function fillUnrecordedPresent(draft: DirectDraft, ids: string[]): DirectDraft {
  const next = { ...draft };
  for (const id of ids) if (!next[id] || next[id].status === 'unrecorded') next[id] = { status: 'present', note: next[id]?.note ?? '' };
  return next;
}
export function localAttendanceDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
export function prepareDirectAttendanceRecord(input: DirectAttendanceInput): DirectAttendanceResult {
  const { date, session, students, draft, ownerUid, teacherName } = input;
  const fail = (error: string): DirectAttendanceResult => ({ success: false, error });
  if (!validText(ownerUid) || !validText(teacherName)) return fail('Thiếu định danh giáo viên.');
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Thiếu hoặc sai định dạng ngày điểm danh (YYYY-MM-DD).');
  const d = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10) !== date) return fail('Ngày điểm danh không tồn tại trên lịch thực tế.');
  if (session !== 'Sáng' && session !== 'Chiều') return fail('Buổi điểm danh phải là Sáng hoặc Chiều.');
  if (!Array.isArray(students) || !students.length || !draft || typeof draft !== 'object' || Array.isArray(draft)) return fail('Danh sách hoặc bản nháp điểm danh không hợp lệ.');
  const ids = new Set<string>(), codes = new Set<string>();
  let presentCount=0, excusedCount=0, unexcusedCount=0, lateCount=0;
  const details: Detail[] = [], summary: string[] = [];
  for (const st of students) {
    if (!st || !validText(st.id) || !validText(st.code) || !validText(st.fullName) || !validTeam(st.team)) return fail('Học sinh thiếu định danh hoặc tổ hợp lệ.');
    if (ids.has(st.id) || codes.has(st.code)) return fail('Phát hiện học sinh trùng lặp ID hoặc mã.');
    ids.add(st.id); codes.add(st.code);
    const entry = Object.hasOwn(draft,st.id) ? draft[st.id] : undefined;
    if (!entry || entry.status === 'unrecorded') return fail('Còn học sinh chưa ghi nhận trạng thái điểm danh. Không thể lưu chính thức.');
    if (!statusSet.has(entry.status) || typeof entry.note !== 'string') return fail('Trạng thái hoặc ghi chú điểm danh không hợp lệ.');
    const status = entry.status as Detail['status'];
    details.push({studentId:st.id,studentCode:st.code,studentName:st.fullName,teamId:st.team,status,note:entry.note});
    if (status==='present') presentCount++;
    else if (status==='late') { presentCount++; lateCount++; summary.push(`${st.fullName} (Đi muộn${entry.note?`: ${entry.note}`:''})`); }
    else if (status==='excused') { excusedCount++; summary.push(`${st.fullName} (Vắng CP${entry.note?`: ${entry.note}`:''})`); }
    else { unexcusedCount++; summary.push(`${st.fullName} (Vắng KP${entry.note?`: ${entry.note}`:''})`); }
  }
  if (Object.keys(draft).some(id=>!ids.has(id))) return fail('Bản nháp chứa học sinh ngoài danh sách.');
  return { success:true, attendanceRecord:{ ownerUid,date,session,totalStudents:students.length,presentCount,excusedCount,unexcusedCount,lateCount,absentSummary:(summary.join('; ')||'Đủ sĩ số, không có vắng/muộn').slice(0,2000),recordedBy:`GVCN ${teacherName}`.slice(0,120),details } };
}
// Read-only comparison: existing records are never overwritten, even if equivalent.
export function validateExistingAttendanceInTransaction(existingData: unknown, newRecord: DirectAttendancePayload): { valid: boolean; error?: string } {
  if (existingData === null) return { valid:true };
  const fail=(error:string)=>({valid:false,error});
  if (!existingData || typeof existingData !== 'object') return fail('Sổ điểm danh không hợp lệ.');
  const e = existingData as Record<string,unknown>;
  if (e.sourceTicketId !== undefined && e.sourceTicketId !== null && e.sourceTicketId !== '') return fail('Sổ điểm danh có liên kết phiếu Lớp trưởng hoặc nguồn khác. Không được ghi đè trực tiếp.');
  for (const k of ['ownerUid','date','session','totalStudents','presentCount','excusedCount','unexcusedCount','lateCount'] as const) if (e[k] !== newRecord[k]) return fail('Sổ điểm danh khác phạm vi hoặc số liệu. Yêu cầu GVCN xác minh.');
  if (!Array.isArray(e.details) || e.details.length !== newRecord.details.length || !e.details.length) return fail('Sổ điểm danh thiếu chi tiết. Yêu cầu GVCN xác minh.');
  const map = new Map(newRecord.details.map(row=>[row.studentId,row]));
  const seen = new Set<string>();
  for (const row of e.details) {
    if (!row || typeof row !== 'object' || !validText(row.studentId) || seen.has(row.studentId)) return fail('Sổ điểm danh có định danh thiếu hoặc trùng.');
    seen.add(row.studentId);
    const n=map.get(row.studentId);
    if (!n || row.studentCode!==n.studentCode || row.studentName!==n.studentName || row.teamId!==n.teamId || row.status!==n.status || (row.note??'')!==(n.note??'')) return fail('Sổ điểm danh khác chi tiết học sinh. Yêu cầu GVCN xác minh.');
  }
  return {valid:true};
}

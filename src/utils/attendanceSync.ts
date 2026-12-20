import type { AttendanceRecord, TicketRecord, StudentRecord } from '../types/gvcn';
import type { CrossSourceContext } from './crossSourceNormalizer';

export interface AttendanceSyncResult {
  attendanceRecord?: AttendanceRecord;
  success: boolean;
  error?: string;
}
const fail = (error: string): AttendanceSyncResult => ({ success: false, error });
const nonempty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(v) && !/^(temp_|att_sync_)/.test(v);
const codeKey = (v: string) => v.trim().toUpperCase();
const yearKey = (v: string) => v.replace(/[–—]/g, '-').replace(/\s/g, '');
const nameKey = (v: string) => v.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
const countFields = ['totalStudents', 'presentCount', 'excusedCount', 'unexcusedCount', 'lateCount'] as const;

/** Validate the latest ticket against the supplied roster. The caller must read the
 * official attendance document in the SAME transaction, not use cached UI records.
 * Historical roster mismatches fail closed until date-effective rosters exist. */
export function prepareAttendanceRecordFromTicket(
  ticket: TicketRecord | any,
  students: StudentRecord[],
  context: CrossSourceContext
): AttendanceSyncResult {
  const t = ticket;
  if (!t || t.type !== 'diem_danh') return fail('Chỉ chấp nhận đồng bộ phiếu điểm danh (diem_danh).');
  if (!context || ![context.ownerUid, context.workspaceId, context.classId, context.academicYearId].every(nonempty) ||
      !nonempty(t.ownerUid) || t.ownerUid !== context.ownerUid) return fail('Thiếu hoặc sai phạm vi ownerUid.');
  for (const key of ['workspaceId', 'classId', 'academicYearId'] as const) {
    if (t[key] !== undefined && (!nonempty(t[key]) || (key === 'academicYearId' ? yearKey(t[key]) !== yearKey(context[key]) : t[key] !== context[key]))) return fail(`Sai phạm vi ${key}.`);
  }
  if (!validId(t.id)) return fail('Thiếu hoặc sai định danh phiếu (ticket ID).');
  const date = t.date;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('Thiếu hoặc sai định dạng ngày điểm danh (YYYY-MM-DD).');
  const dt = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(dt.getTime()) || dt.toISOString().slice(0,10) !== date) return fail('Ngày điểm danh không tồn tại trên lịch thực tế.');
  if (t.session !== 'Sáng' && t.session !== 'Chiều') return fail('Buổi điểm danh phải là Sáng hoặc Chiều.');
  const raw = t.attendanceDetails;
  if (!Array.isArray(raw) || !raw.length) return fail('Báo cáo tổng hợp thiếu danh sách chi tiết điểm danh học sinh.');
  if (!Array.isArray(students) || !students.length) return fail('Thiếu danh sách học sinh theo thời điểm; cần xác minh.');
  const byId = new Map<string, StudentRecord>();
  const byCode = new Map<string, StudentRecord>();
  for (const s of students) {
    if (!nonempty(s.id) || !nonempty(s.code) || !nonempty(s.fullName)) return fail('Hồ sơ học sinh thiếu định danh; cần xác minh.');
    const code = codeKey(s.code);
    if (byId.has(s.id) || byCode.has(code)) return fail('Danh sách lớp có ID hoặc mã học sinh trùng lặp.');
    byId.set(s.id,s); byCode.set(code,s);
  }
  const seen = new Set<string>();
  const details: NonNullable<AttendanceRecord['details']> = [];
  const absent: string[] = [];
  let presentCount=0, excusedCount=0, unexcusedCount=0, lateCount=0;
  for (const item of raw) {
    if (!item || !nonempty(item.studentId) || !nonempty(item.studentCode)) return fail('Thiếu ID hoặc mã học sinh; cần xác minh.');
    const s = byId.get(item.studentId), byC = byCode.get(codeKey(item.studentCode));
    if (!s || !byC) return fail('ID hoặc mã học sinh không tồn tại trong danh sách lớp.');
    if (s.id !== byC.id) return fail('ID và mã học sinh mâu thuẫn.');
    if (seen.has(s.id)) return fail('Phát hiện học sinh trùng lặp trong phiếu.');
    seen.add(s.id);
    if (item.studentName !== undefined && (!nonempty(item.studentName) || nameKey(item.studentName) !== nameKey(s.fullName))) return fail('Tên học sinh không khớp định danh; cần xác minh.');
    if (!Number.isInteger(s.team) || s.team <= 0 || (item.teamId !== undefined && item.teamId !== s.team)) return fail('Thiếu tổ hoặc tổ không khớp lịch sử; cần xác minh.');
    const status = item.status;
    if (status === 'unverified' || status === 'unknown') return fail('Còn học sinh chưa xác minh hoặc chưa ghi nhận; cần GVCN xem xét.');
    if (!['present','excused','unexcused','late'].includes(status)) return fail('Trạng thái điểm danh không hợp lệ.');
    if (item.note !== undefined && typeof item.note !== 'string') return fail('Ghi chú điểm danh không hợp lệ.');
    if (status === 'present' || status === 'late') presentCount++;
    if (status === 'late') lateCount++;
    if (status === 'excused') { excusedCount++; absent.push(`${s.fullName} (CP)`); }
    if (status === 'unexcused') { unexcusedCount++; absent.push(`${s.fullName} (KP)`); }
    details.push({studentId:s.id,studentCode:s.code,studentName:s.fullName,teamId:s.team,status,note:item.note || ''});
  }
  if (details.length !== students.length) return fail('Danh sách điểm danh không khớp sĩ số theo danh sách lớp; cần xác minh lịch sử.');
  const counts = {totalStudents:details.length,presentCount,excusedCount,unexcusedCount,lateCount};
  for (const key of countFields) if (!Number.isInteger(t[key]) || t[key] !== counts[key]) return fail(`Số liệu ${key} thiếu hoặc không khớp chi tiết.`);
  for (const key of ['unverifiedCount','unknownCount']) if (t[key] !== undefined && t[key] !== 0) return fail(`Số liệu ${key} chưa được xác minh.`);
  const weekLabel = typeof t.weekLabel === 'string' && /^Tuần [1-9]\d*$/.test(t.weekLabel.trim()) && t.weekLabel.trim().length <= 40 ? t.weekLabel.trim() : undefined;
  return {success:true,attendanceRecord:{id:`att_${t.id}`,date,session:t.session,...counts,absentSummary:absent.join(', ') || 'Đầy đủ',recordedBy:nonempty(t.submittedByTitle)?t.submittedByTitle:'Lớp trưởng',sourceTicketId:t.id,...(weekLabel?{weekLabel}:{}),details}};
}

/** Returns an error for an existing ledger that cannot be proven identical to
 * this ticket. On success the caller must KEEP the existing document unchanged. */
export function validateExistingAttendanceForSync(record: AttendanceRecord, existing: any, ownerUid: string): string | undefined {
  if (!existing || existing.ownerUid !== ownerUid || existing.date !== record.date || existing.session !== record.session) return 'Sổ điểm danh sai phạm vi hoặc thời điểm; cần xác minh.';
  if (!validId(record.sourceTicketId) || existing.sourceTicketId !== record.sourceTicketId) return 'Sổ điểm danh đã có dữ liệu khác nguồn hoặc chưa rõ nguồn; cần xác minh.';
  if (countFields.some(k=>existing[k]!==record[k])) return 'Sổ điểm danh cùng nguồn nhưng số liệu mâu thuẫn; cần xác minh.';
  if (!Array.isArray(existing.details) || !Array.isArray(record.details) || existing.details.length !== record.details.length || !record.details.length) return 'Sổ điểm danh thiếu chi tiết; cần xác minh.';
  const fingerprint = (d: any[]) => {
    const map = new Map<string,string>();
    for (const item of d) {
      if (!item || !nonempty(item.studentId) || !nonempty(item.studentCode) || !nonempty(item.studentName) || map.has(item.studentId) || (item.note !== undefined && typeof item.note !== 'string')) return undefined;
      map.set(item.studentId, JSON.stringify([codeKey(item.studentCode),nameKey(item.studentName),item.teamId,item.status,item.note || '']));
    }
    return map;
  };
  const a=fingerprint(record.details), b=fingerprint(existing.details);
  if (!a || !b || a.size!==b.size || [...a].some(([id,value])=>b.get(id)!==value)) return 'Sổ điểm danh cùng nguồn nhưng chi tiết mâu thuẫn; cần xác minh.';
  if (existing.weekLabel && record.weekLabel && existing.weekLabel!==record.weekLabel) return 'Sổ điểm danh cùng nguồn nhưng tuần mâu thuẫn; cần xác minh.';
  return undefined;
}

/** Allowlisted create payload. The caller supplies Firestore serverTimestamp()
 * for createdAt and updatedAt. Never used to overwrite an existing ledger. */
export function cleanAttendanceRecordForFirestore(record: AttendanceRecord, ownerUid: string, recordedByText: string, createdAt?: any) {
  if (!validId(record.sourceTicketId)) throw new Error('Định danh phiếu nguồn không hợp lệ.');
  const payload = {
    ownerUid,date:record.date,session:record.session,totalStudents:record.totalStudents,
    presentCount:record.presentCount,excusedCount:record.excusedCount,unexcusedCount:record.unexcusedCount,lateCount:record.lateCount,
    absentSummary:record.absentSummary.slice(0,2000),recordedBy:(recordedByText || 'Lớp trưởng').slice(0,120),
    sourceTicketId:record.sourceTicketId,details:record.details || [],
    ...(record.weekLabel?{weekLabel:record.weekLabel}:{}),
    ...(createdAt!==undefined?{createdAt}:{}),
  };
  return payload;
}

import type { FlexibleEmulationRecord } from '../types/gvcn';

export type PacketStatus = 'submitted' | 'monitor_reviewed' | 'monitor_requested_revision' | 'returned' | 'approved' | 'prechecked';
export const labels: Record<PacketStatus, string> = {
  submitted: 'Đã gửi (Chờ rà soát / GVCN duyệt)',
  monitor_reviewed: 'Lớp trưởng đã rà soát',
  monitor_requested_revision: 'Lớp trưởng đề nghị sửa',
  returned: 'GVCN yêu cầu bổ sung',
  approved: 'GVCN đã xác nhận',
  prechecked: 'Lớp trưởng đã xem'
};
export interface PacketScope { ownerUid: string; workspaceId: string; academicYearId: string }
export interface TeamWeeklyPacket extends PacketScope {
  weekNumber: number; weekId: string; teamId: number; status: PacketStatus;
  revision: number; recordIds: string[]; contentDigest: string; noEvents: boolean;
  submittedByUid: string; reviewedByUid: string; reviewNote: string;
}
export function teamPacketId(week: number, team: number) {
  if (!Number.isInteger(week) || week < 1 || week > 35 || !Number.isInteger(team) || team < 1 || team > 4)
    throw new Error('Tuần hoặc tổ không hợp lệ.');
  return `week_${week}_t${team}`;
}
export function packetRecords(records: FlexibleEmulationRecord[], scope: PacketScope, week: number, team: number) {
  teamPacketId(week, team);
  const selected = records.filter(r => r.teamId === team && (r.weekNumber === week || r.weekId === `week_${week}`));
  if (selected.some(r => r.ownerUid !== scope.ownerUid || r.workspaceId !== scope.workspaceId ||
    r.academicYearId !== scope.academicYearId || r.weekNumber !== week || r.weekId !== `week_${week}`))
    throw new Error('Có bản ghi không khớp phạm vi hoặc tuần; cần đối chiếu.');
  return selected.filter(r => r.status !== 'cancelled').sort((a,b)=>a.id.localeCompare(b.id));
}
export function packetContent(rows: FlexibleEmulationRecord[]) {
  return JSON.stringify([...rows].sort((a,b)=>a.id.localeCompare(b.id)).map(r=>[
    r.id, r.studentId, r.studentCode, r.teamId, r.weekId, r.eventDate, r.subjectOrPeriod,
    r.eventType, r.originalContent, r.normalizedContent, r.categoryId, r.categoryName,
    r.quantity, r.configVersion, r.note, r.source ?? '', r.attendanceRefId ?? '',
    r.eventType === 'excused_absence' ? 0 : r.configuredPoint
  ]));
}
export async function packetDigest(rows: FlexibleEmulationRecord[]) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(packetContent(rows)));
  return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('');
}
export function packetResolved(rows: FlexibleEmulationRecord[]) {
  return rows.every(r=>r.status === 'approved' || r.status === 'rejected');
}
export function packetCanTransition(status: PacketStatus | undefined, role: 'leader'|'monitor'|'teacher', next: PacketStatus) {
  if (role === 'leader') return next === 'submitted' && (!status || status === 'returned' || status === 'monitor_requested_revision');
  if (role === 'monitor') return status === 'submitted' && (next === 'monitor_reviewed' || next === 'monitor_requested_revision');
  if (role === 'teacher') {
    const validCurrent = !status || ['submitted', 'monitor_reviewed', 'monitor_requested_revision', 'returned', 'prechecked', 'approved'].includes(status);
    return validCurrent && (next === 'approved' || next === 'returned');
  }
  return false;
}
export function requirePacketMatch(p: TeamWeeklyPacket, rows: FlexibleEmulationRecord[], digest: string) {
  if (p.contentDigest !== digest || JSON.stringify(p.recordIds) !== JSON.stringify(rows.map(r=>r.id)) || p.noEvents !== (rows.length === 0))
    throw new Error('Chi tiết đã thay đổi so với phiếu gửi. Cần trả lại và gửi lại phiếu.');
}
export function requireWeekPackets(packets: (TeamWeeklyPacket | null)[]) {
  if (packets.some(Boolean) && (packets.length !== 4 || packets.some(p=>p?.status !== 'approved')))
    throw new Error('Tuần đang dùng phiếu tổng kết tổ: cần đủ 4 phiếu đã được GVCN xác nhận.');
}


import type { FlexibleEmulationRecord, TicketRecord } from '../types/gvcn';

/** Reference only. Never convert a report into a point transaction. */
export const DEFAULT_HYGIENE_REQUIREMENTS = [
  'Quét sạch sàn phòng học',
  'Lau sạch bảng đen và khay phấn',
  'Sắp xếp bàn ghế ngay ngắn',
  'Đổ rác đúng giờ và vệ sinh thùng rác',
  'Vệ sinh hành lang',
  'Vệ sinh cửa ra vào và cửa sổ',
  'Sắp xếp dụng cụ vệ sinh đúng nơi quy định',
  'Vệ sinh bàn giáo viên và bục giảng',
  'Tắt quạt, đèn và thiết bị điện khi ra về',
] as const;
export const HYGIENE_INFORMATION_KIND = 'incident_information';
export function isManagementInformation(ticket: Pick<TicketRecord, 'type' | 'hygieneData'>): boolean {
  return ticket.type === 'diem_danh' || ticket.type === 'chi_doan' ||
    (ticket.type === 'kiem_tra_ve_sinh' && ticket.hygieneData?.kind === HYGIENE_INFORMATION_KIND);
}
export function formatHygieneIncident(input: { category: string; notes: string; weekLabel: string; date: string; session: string; related: string }): string {
  const category = input.category.trim(), notes = input.notes.trim(), related = input.related.trim();
  if (!category || !notes) throw new Error('Chọn nội dung và mô tả sự việc thực tế.');
  if (!/^Tuần ([1-9]|[12][0-9]|3[0-5])$/.test(input.weekLabel)) throw new Error('Tuần không hợp lệ.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isFinite(Date.parse(input.date)) || new Date(input.date).toISOString().slice(0,10) !== input.date) throw new Error('Ngày không hợp lệ.');
  if (!['sáng','chiều'].includes(input.session)) throw new Error('Buổi không hợp lệ.');
  const description = [`Thông tin lao động, vệ sinh: ${category}`, `Liên quan: ${related || 'Chưa xác định'}`, notes, 'Chỉ để GVCN nắm bắt; không tính điểm.'].join('\n');
  if (description.length > 2000) throw new Error('Nội dung quá dài.');
  return description;
}
export function groupPendingTeamWeeks(records: FlexibleEmulationRecord[]) {
  const groups = new Map<string, { key: string; weekNumber: number; teamId: number; records: FlexibleEmulationRecord[] }>();
  const seen = new Set<string>();
  for (const r of records) {
    const recordKey = JSON.stringify([r.ownerUid,r.workspaceId,r.classId,r.academicYearId,r.id]);
    if (!['pending','needs_confirmation','needs_revision'].includes(r.status) || seen.has(recordKey)) continue;
    seen.add(recordKey);
    // Scope in key even if a caller mistakenly mixes workspaces.
    const key = JSON.stringify([r.ownerUid,r.workspaceId,r.classId,r.academicYearId,r.weekNumber,r.teamId]);
    let group = groups.get(key);
    if (!group) { group = { key, weekNumber:r.weekNumber, teamId:r.teamId, records:[] }; groups.set(key,group); }
    group.records.push(r);
  }
  return [...groups.values()].sort((a,b)=>b.weekNumber-a.weekNumber||a.teamId-b.teamId);
}

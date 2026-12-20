// TD-FAST-02B.1A — conservative duplicate suspicion, not a scoring rule.
export type DuplicateEvent = {
  studentId?: string; studentCode?: string; eventDate?: string;
  subjectOrPeriod?: string; eventType?: string; originalContent?: string;
  status?: string; categoryId?: string;
};
export function normalizeDuplicateText(value: unknown): string {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}
function eventKey(e: DuplicateEvent): string {
  if (!['common_violation', 'special_violation', 'excused_absence'].includes(e.eventType || '')) return '';
  const t = normalizeDuplicateText(e.originalContent);
  if (/^(tre|di tre|di muon|den muon|di hoc muon|di hoc tre)$/.test(t)) return 'late';
  // Do not merge absence from class with absence from cleaning/labor.
  if (/\b(truc nhat|lao dong|truc lop|truc ve sinh)\b/.test(t)) return `text:${t}`;
  if (e.eventType === 'excused_absence' || e.categoryId === 'cv_unexcused_absence' ||
      /^(vang|vang hoc|vang cp|vang kp|vang co phep|vang khong phep|vang chua xac minh)( |$)/.test(t)) return 'absence';
  return t ? `text:${t}` : '';
}
function slot(t: unknown) {
  const s = normalizeDuplicateText(t);
  const morning = /\bsang\b/.test(s), afternoon = /\bchieu\b/.test(s);
  const shift = morning === afternoon ? '' : morning ? 'am' : 'pm';
  const m = s.match(/\btiet ([1-9][0-9]*)\b/);
  return { shift, period: m ? Number(m[1]) : 0 };
}
export function isSuspectedDuplicate(a: DuplicateEvent, b: DuplicateEvent): boolean {
  if (['cancelled','rejected'].includes(a.status || '') || ['cancelled','rejected'].includes(b.status || '')) return false;
  const sameStudent = Boolean(a.studentCode && b.studentCode && a.studentCode === b.studentCode) ||
    Boolean(a.studentId && b.studentId && a.studentId === b.studentId);
  if (!sameStudent || !a.eventDate || a.eventDate !== b.eventDate) return false;
  const k = eventKey(a);
  if (!k || k !== eventKey(b)) return false;
  const x = slot(a.subjectOrPeriod), y = slot(b.subjectOrPeriod);
  if (x.shift && y.shift && x.shift !== y.shift) return false;
  if (x.shift && x.shift === y.shift && x.period && y.period && x.period !== y.period) return false;
  return true;
}

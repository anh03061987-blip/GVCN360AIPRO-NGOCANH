// src/utils/schoolWeekCalendar.ts

function getVietnamDateParts(date = new Date()): { year: number; month: number; day: number; dayOfWeek: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  });
  const parts = formatter.formatToParts(date);
  let year = date.getFullYear();
  let month = date.getMonth() + 1;
  let day = date.getDate();
  for (const p of parts) {
    if (p.type === 'year') year = Number(p.value);
    if (p.type === 'month') month = Number(p.value);
    if (p.type === 'day') day = Number(p.value);
  }
  const vnDateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00`;
  const dayOfWeek = new Date(vnDateStr).getDay();
  return { year, month, day, dayOfWeek };
}

function parseDateString(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getFirstMondayOfSeptember(startingYear: number): Date {
  const sep1 = new Date(startingYear, 8, 1);
  const day = sep1.getDay();
  const diff = (1 - day + 7) % 7;
  return new Date(startingYear, 8, 1 + diff);
}

export function getDefaultWeek1Monday(schoolYear?: string): string {
  let startingYear = new Date().getFullYear();
  if (schoolYear) {
    const match = schoolYear.match(/(\d{4})/);
    if (match) startingYear = Number(match[1]);
  }
  const firstMon = getFirstMondayOfSeptember(startingYear);
  return formatDateString(firstMon);
}

export function getStoredWeek1Monday(workspaceId: string, schoolYear?: string): string {
  if (!workspaceId) return getDefaultWeek1Monday(schoolYear);
  const key = `gvcn360_week1_monday_${workspaceId}`;
  try {
    const stored = localStorage.getItem(key);
    if (stored && /^\d{4}-\d{2}-\d{2}$/.test(stored)) {
      return stored;
    }
  } catch {}
  return getDefaultWeek1Monday(schoolYear);
}

export function getCurrentSchoolWeek(workspaceId: string, schoolYear?: string): number {
  try {
    const week1Str = getStoredWeek1Monday(workspaceId, schoolYear);
    const week1Date = parseDateString(week1Str);
    
    const nowParts = getVietnamDateParts(new Date());
    const nowDate = new Date(nowParts.year, nowParts.month - 1, nowParts.day);

    const diffMs = nowDate.getTime() - week1Date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) return 1;
    const computedWeek = Math.floor(diffDays / 7) + 1;
    return Math.max(1, Math.min(35, computedWeek));
  } catch {
    return 1;
  }
}

export function calibrateCurrentSchoolWeek(workspaceId: string, targetWeekNumber: number, schoolYear?: string): string {
  if (!workspaceId || targetWeekNumber < 1 || targetWeekNumber > 35) return getDefaultWeek1Monday(schoolYear);
  
  const nowParts = getVietnamDateParts(new Date());
  const nowDate = new Date(nowParts.year, nowParts.month - 1, nowParts.day);
  
  const daysOffset = (targetWeekNumber - 1) * 7;
  const week1Date = new Date(nowDate.getTime());
  week1Date.setDate(week1Date.getDate() - daysOffset);
  
  const day = week1Date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  week1Date.setDate(week1Date.getDate() + diffToMonday);

  const newWeek1Str = formatDateString(week1Date);
  const key = `gvcn360_week1_monday_${workspaceId}`;
  try {
    localStorage.setItem(key, newWeek1Str);
  } catch {}
  return newWeek1Str;
}

export interface SchoolWeekDateRange {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string; // e.g. "28/09 – 04/10"
  days: { dateStr: string; shortLabel: string }[];
}

export function getSchoolWeekDateRange(week: number, workspaceId: string, schoolYear?: string): SchoolWeekDateRange {
  try {
    const week1Str = getStoredWeek1Monday(workspaceId, schoolYear);
    const week1Date = parseDateString(week1Str);
    const mondayMs = week1Date.getTime() + (week - 1) * 7 * 24 * 60 * 60 * 1000;
    const monday = new Date(mondayMs);
    const sunday = new Date(mondayMs + 6 * 24 * 60 * 60 * 1000);

    const startDate = formatDateString(monday);
    const endDate = formatDateString(sunday);

    const formatDayVi = (d: Date) => {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}`;
    };

    const label = `${formatDayVi(monday)} – ${formatDayVi(sunday)}`;

    const days: { dateStr: string; shortLabel: string }[] = [];
    const dayNames = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getTime() + i * 24 * 60 * 60 * 1000);
      const dateStr = formatDateString(d);
      const shortLabel = `${dayNames[i]} ${formatDayVi(d)}`;
      days.push({ dateStr, shortLabel });
    }

    return { startDate, endDate, label, days };
  } catch {
    const today = new Date();
    const startDate = formatDateString(today);
    const endDate = startDate;
    return {
      startDate,
      endDate,
      label: 'Tuần hiện tại',
      days: [{ dateStr: startDate, shortLabel: 'Hôm nay' }],
    };
  }
}

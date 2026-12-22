import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  GraduationCap,
  Printer,
  Save,
  Settings2,
  Sparkles,
} from 'lucide-react';
import type {
  ClassConfig,
  FlexibleEmulationConfig,
  FlexibleEmulationRecord,
  FlexibleWeekSnapshot,
  OfficialTt22Level,
  PedagogicalObservationRecord,
  PedagogicalSemester,
  StudentRecord,
} from '../../types/gvcn';

type ConductTerm = 'semester_1' | 'semester_2' | 'academic_year';
type ConductGrade = 'Tốt' | 'Khá' | 'Đạt' | 'Chưa đạt';

interface ConductThresholds {
  totScore: number;
  totMaxViolations: number;
  khaScore: number;
  khaMaxViolations: number;
  datScore: number;
}

interface ConductEntry {
  grade: ConductGrade;
  note: string;
}

export interface TermConductRatingPanelProps {
  students: StudentRecord[];
  records: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  weekSnapshots: FlexibleWeekSnapshot[];
  classConfig: ClassConfig;
  ownerUid: string;
  workspaceId: string;
  teacherEmail?: string;
  observationsById?: Record<string, PedagogicalObservationRecord>;
  onSaveObservation?: (record: PedagogicalObservationRecord) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

const DEFAULT_THRESHOLDS: ConductThresholds = {
  totScore: 90,
  totMaxViolations: 2,
  khaScore: 75,
  khaMaxViolations: 5,
  datScore: 60,
};

function termToSemester(term: ConductTerm): PedagogicalSemester {
  if (term === 'semester_1') return 'Học kỳ I';
  if (term === 'semester_2') return 'Học kỳ II';
  return 'Cả năm';
}

function getObservationDocId(studentCode: string, term: ConductTerm): string {
  const safeCode = (studentCode || 'HS').replace(/[^a-zA-Z0-9_-]/g, '_');
  const suffix = term === 'semester_1' ? 'HK1' : term === 'semester_2' ? 'HK2' : 'CN';
  return `${safeCode}_${suffix}`.slice(0, 120);
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isConductGrade(v: string): v is ConductGrade {
  return v === 'Tốt' || v === 'Khá' || v === 'Đạt' || v === 'Chưa đạt';
}

export function TermConductRatingPanel({
  students,
  records,
  config,
  weekSnapshots,
  classConfig,
  ownerUid,
  workspaceId,
  teacherEmail,
  observationsById = {},
  onSaveObservation,
  onToast,
}: TermConductRatingPanelProps) {
  const semester1End = Math.max(1, Math.min(34, Number(config.semester1EndWeek) || 18));
  const [term, setTerm] = useState<ConductTerm>('semester_1');
  const [showThresholds, setShowThresholds] = useState(false);
  const [thresholds, setThresholds] = useState<ConductThresholds>(DEFAULT_THRESHOLDS);
  const [isSavingCloud, setIsSavingCloud] = useState(false);
  const [dirtyStudentIds, setDirtyStudentIds] = useState<Record<string, boolean>>({});

  const thresholdStorageKey = `gvcn360_tt22_thresholds_${ownerUid}_${workspaceId}`;
  const entryStorageKey = `gvcn360_tt22_entries_${ownerUid}_${workspaceId}_${term}`;

  const [entriesMap, setEntriesMap] = useState<Record<string, ConductEntry>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(thresholdStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ConductThresholds>;
        setThresholds({
          totScore: Number.isFinite(parsed.totScore) ? Number(parsed.totScore) : 90,
          totMaxViolations: Number.isFinite(parsed.totMaxViolations) ? Number(parsed.totMaxViolations) : 2,
          khaScore: Number.isFinite(parsed.khaScore) ? Number(parsed.khaScore) : 75,
          khaMaxViolations: Number.isFinite(parsed.khaMaxViolations) ? Number(parsed.khaMaxViolations) : 5,
          datScore: Number.isFinite(parsed.datScore) ? Number(parsed.datScore) : 60,
        });
      }
    } catch {
      // Ignore invalid local cache
    }
  }, [thresholdStorageKey]);

  const updateThresholds = (next: ConductThresholds) => {
    setThresholds(next);
    try {
      localStorage.setItem(thresholdStorageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  useEffect(() => {
    let localEntries: Record<string, ConductEntry> = {};
    try {
      const raw = localStorage.getItem(entryStorageKey);
      if (raw) localEntries = JSON.parse(raw) as Record<string, ConductEntry>;
    } catch {
      localEntries = {};
    }

    const merged: Record<string, ConductEntry> = { ...localEntries };
    for (const st of students) {
      const docId = getObservationDocId(st.code, term);
      const obs = observationsById[docId];
      if (obs && isConductGrade(obs.officialConduct)) {
        merged[st.id] = {
          grade: obs.officialConduct,
          note: merged[st.id]?.note || obs.verifiedStrengths || '',
        };
      }
    }
    setEntriesMap(merged);
    setDirtyStudentIds({});
  }, [entryStorageKey, observationsById, students, term]);

  const persistLocalEntries = (next: Record<string, ConductEntry>) => {
    setEntriesMap(next);
    try {
      localStorage.setItem(entryStorageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const rangeBounds = useMemo(() => {
    if (term === 'semester_1') return { minWeek: 1, maxWeek: semester1End, label: `Học kỳ I (Tuần 1 – ${semester1End})` };
    if (term === 'semester_2') return { minWeek: semester1End + 1, maxWeek: 35, label: `Học kỳ II (Tuần ${semester1End + 1} – 35)` };
    return { minWeek: 1, maxWeek: 35, label: 'Cả năm học (Tuần 1 – 35)' };
  }, [term, semester1End]);

  const basePoints = Number.isFinite(config.basePoints) && config.basePoints > 0 ? config.basePoints : 100;

  const rows = useMemo(() => {
    const approvedInTerm = records.filter(
      (r) =>
        r.status === 'approved' &&
        r.weekNumber >= rangeBounds.minWeek &&
        r.weekNumber <= rangeBounds.maxWeek
    );

    const lockedInTerm = weekSnapshots.filter(
      (s) =>
        s.status === 'locked' &&
        s.weekNumber >= rangeBounds.minWeek &&
        s.weekNumber <= rangeBounds.maxWeek
    );

    const sortedStudents = [...students].sort(
      (a, b) =>
        (a.rosterOrder ?? Number.MAX_SAFE_INTEGER) - (b.rosterOrder ?? Number.MAX_SAFE_INTEGER) ||
        a.fullName.localeCompare(b.fullName, 'vi')
    );

    return sortedStudents.map((st, idx) => {
      let totalViolations = 0;
      let totalSpecialViolations = 0;
      let totalPositiveEvents = 0;
      const weeklyScores: number[] = [];
      const seenLockedWeeks = new Set<number>();

      // Ưu tiên điểm chính thức từ tuần đã chốt
      for (const snap of lockedInTerm) {
        const sum = snap.studentSummaries?.[st.id] || snap.studentSummaries?.[st.code];
        if (sum && typeof sum.officialScore === 'number') {
          seenLockedWeeks.add(snap.weekNumber);
          weeklyScores.push(sum.officialScore);
          totalViolations += (sum.commonViolationCount || 0) + (sum.specialViolationCount || 0);
          totalSpecialViolations += sum.specialViolationCount || 0;
          totalPositiveEvents += (sum.speakingCount || 0) + (sum.otherBonusCount || 0);
        }
      }

      // Tính bổ sung từ phiếu đã duyệt cho các tuần chưa chốt
      const unlockedWeekMap = new Map<number, number>();
      for (const r of approvedInTerm) {
        if (r.studentId !== st.id && r.studentCode !== st.code) continue;
        if (seenLockedWeeks.has(r.weekNumber)) continue;

        const qty = Math.max(1, Number(r.quantity) || 1);
        const pts = Math.max(0, Number(r.approvedPoint ?? r.configuredPoint ?? 0));
        if (!unlockedWeekMap.has(r.weekNumber)) {
          unlockedWeekMap.set(r.weekNumber, basePoints);
        }
        const curr = unlockedWeekMap.get(r.weekNumber) ?? basePoints;

        if (r.eventType === 'common_violation') {
          totalViolations += qty;
          unlockedWeekMap.set(r.weekNumber, curr - pts);
        } else if (r.eventType === 'special_violation') {
          totalViolations += qty;
          totalSpecialViolations += qty;
          unlockedWeekMap.set(r.weekNumber, curr - pts);
        } else if (r.eventType === 'speaking' || r.eventType === 'other_bonus') {
          totalPositiveEvents += qty;
          unlockedWeekMap.set(r.weekNumber, curr + pts);
        }
      }

      unlockedWeekMap.forEach((score) => {
        const normalized = config.allowNegative ? score : Math.max(0, score);
        weeklyScores.push(config.allowExceedBase ? normalized : Math.min(basePoints, normalized));
      });

      const avgScore =
        weeklyScores.length > 0
          ? Number((weeklyScores.reduce((acc, v) => acc + v, 0) / weeklyScores.length).toFixed(1))
          : basePoints;

      let suggested: ConductGrade = 'Tốt';
      if (
        avgScore >= thresholds.totScore &&
        totalViolations <= thresholds.totMaxViolations &&
        totalSpecialViolations === 0
      ) {
        suggested = 'Tốt';
      } else if (avgScore >= thresholds.khaScore && totalViolations <= thresholds.khaMaxViolations) {
        suggested = 'Khá';
      } else if (avgScore >= thresholds.datScore) {
        suggested = 'Đạt';
      } else {
        suggested = 'Chưa đạt';
      }

      const saved = entriesMap[st.id];
      const finalGrade: ConductGrade = saved?.grade && isConductGrade(saved.grade) ? saved.grade : suggested;
      const note = saved?.note ?? '';

      return {
        stt: idx + 1,
        student: st,
        studentId: st.id,
        studentCode: st.code,
        fullName: st.fullName,
        team: st.team || 1,
        weeksCount: weeklyScores.length,
        avgScore,
        totalViolations,
        totalSpecialViolations,
        totalPositiveEvents,
        suggested,
        grade: finalGrade,
        note,
        isManualOverride: Boolean(saved && saved.grade !== suggested),
        isDirty: Boolean(dirtyStudentIds[st.id]),
      };
    });
  }, [
    students,
    records,
    weekSnapshots,
    rangeBounds.minWeek,
    rangeBounds.maxWeek,
    basePoints,
    config.allowNegative,
    config.allowExceedBase,
    thresholds,
    entriesMap,
    dirtyStudentIds,
  ]);

  const summary = useMemo(() => {
    const counts: Record<ConductGrade, number> = {
      Tốt: 0,
      Khá: 0,
      Đạt: 0,
      'Chưa đạt': 0,
    };
    rows.forEach((r) => {
      counts[r.grade]++;
    });
    const total = rows.length || 1;
    return {
      total: rows.length,
      counts,
      percents: {
        Tốt: Math.round((counts.Tốt / total) * 100),
        Khá: Math.round((counts.Khá / total) * 100),
        Đạt: Math.round((counts.Đạt / total) * 100),
        'Chưa đạt': Math.round((counts['Chưa đạt'] / total) * 100),
      },
    };
  }, [rows]);

  const handleApplyAllSuggested = () => {
    const next: Record<string, ConductEntry> = { ...entriesMap };
    const nextDirty: Record<string, boolean> = { ...dirtyStudentIds };
    rows.forEach((r) => {
      next[r.studentId] = {
        grade: r.suggested,
        note: next[r.studentId]?.note || '',
      };
      nextDirty[r.studentId] = true;
    });
    persistLocalEntries(next);
    setDirtyStudentIds(nextDirty);
    onToast(`Đã áp dụng mức gợi ý cho ${rows.length} học sinh (${rangeBounds.label}).`);
  };

  const handleChangeGrade = (studentId: string, grade: ConductGrade, currentNote: string) => {
    const next = {
      ...entriesMap,
      [studentId]: { grade, note: currentNote },
    };
    persistLocalEntries(next);
    setDirtyStudentIds((prev) => ({ ...prev, [studentId]: true }));
  };

  const handleChangeNote = (studentId: string, currentGrade: ConductGrade, note: string) => {
    const next = {
      ...entriesMap,
      [studentId]: { grade: currentGrade, note },
    };
    persistLocalEntries(next);
    setDirtyStudentIds((prev) => ({ ...prev, [studentId]: true }));
  };

  const handleSaveToCloud = async () => {
    if (!onSaveObservation) {
      onToast('Đã lưu tạm trên trình duyệt (chưa có kết nối lưu trữ đám mây).', 'success');
      return;
    }
    const semesterLabel = termToSemester(term);
    const dirtyRows = rows.filter((r) => dirtyStudentIds[r.studentId] || !observationsById[getObservationDocId(r.studentCode, term)]);
    if (dirtyRows.length === 0) {
      onToast('Tất cả xếp loại đã được đồng bộ lên đám mây.');
      return;
    }
    setIsSavingCloud(true);
    let savedCount = 0;
    try {
      for (const r of dirtyRows) {
        const docId = getObservationDocId(r.studentCode, term);
        const existing = observationsById[docId];
        const payload: PedagogicalObservationRecord = {
          id: docId,
          studentId: r.studentId,
          studentCode: r.studentCode,
          moetCode: r.student.moetCode || existing?.moetCode || '',
          semester: semesterLabel,
          officialConduct: r.grade as OfficialTt22Level,
          officialAcademic: existing?.officialAcademic || '',
          verifiedStrengths: (r.note || existing?.verifiedStrengths || '').slice(0, 1200),
          verifiedImprovements: existing?.verifiedImprovements || '',
          verifiedAchievements: existing?.verifiedAchievements || '',
          verifiedIncidentNote: existing?.verifiedIncidentNote || '',
          incidentStatus: existing?.incidentStatus || 'none',
          sourceLabel: 'Xếp loại Rèn luyện 360 (Thông tư 22)',
          confirmedByEmail: teacherEmail || existing?.confirmedByEmail || 'gvcn',
          confirmedAtMs: Date.now(),
        };
        await onSaveObservation(payload);
        savedCount++;
      }
      setDirtyStudentIds({});
      onToast(`Đã đồng bộ xếp loại Rèn luyện cho ${savedCount} học sinh lên đám mây.`);
    } catch (err) {
      onToast(
        err instanceof Error
          ? `Đã lưu tạm trên máy. Lỗi đồng bộ đám mây: ${err.message}`
          : 'Không thể đồng bộ toàn bộ lên đám mây lúc này.',
        'error'
      );
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleExportExcel = () => {
    const excelRows = rows.map((r) => ({
      STT: r.stt,
      'Mã học sinh': r.studentCode,
      'Mã định danh Bộ': r.student.moetCode || '',
      'Họ và tên': r.fullName,
      Tổ: `Tổ ${r.team}`,
      'Số tuần có dữ liệu': r.weeksCount,
      'Điểm TB tuần 360': r.avgScore,
      'Tổng lượt vi phạm': r.totalViolations,
      'Vi phạm đặc biệt': r.totalSpecialViolations,
      'Phát biểu / Việc tốt': r.totalPositiveEvents,
      'Mức gợi ý': r.suggested,
      'Xếp loại Rèn luyện (TT22)': r.grade,
      'Ghi chú GVCN': r.note,
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      [`BẢNG XẾP LOẠI RÈN LUYỆN (THÔNG TƯ 22) — ${rangeBounds.label.toUpperCase()}`],
      [`Trường: ${classConfig.schoolName || ''} • Lớp: ${classConfig.className || ''} • Năm học: ${classConfig.schoolYear || ''}`],
      [`Tổng hợp: ${summary.total} HS | Tốt: ${summary.counts.Tốt} (${summary.percents.Tốt}%) | Khá: ${summary.counts.Khá} (${summary.percents.Khá}%) | Đạt: ${summary.counts.Đạt} (${summary.percents.Đạt}%) | Chưa đạt: ${summary.counts['Chưa đạt']} (${summary.percents['Chưa đạt']}%)`],
      [],
    ]);
    XLSX.utils.sheet_add_json(ws, excelRows, { origin: 'A5' });
    ws['!cols'] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 18 },
      { wch: 24 },
      { wch: 8 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 12 },
      { wch: 20 },
      { wch: 28 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'XepLoaiRenLuyen_TT22');
    const safeClass = (classConfig.className || 'Lop').replace(/[^a-zA-Z0-9_-]/g, '');
    XLSX.writeFile(wb, `XepLoaiRenLuyen_${term}_${safeClass}.xlsx`);
    onToast('Đã xuất file Excel đối chiếu vnEdu.');
  };

  const handlePrintPdf = () => {
    const printWin = window.open('', '_blank', 'width=1120,height=780');
    if (!printWin) {
      onToast('Trình duyệt đã chặn cửa sổ in. Vui lòng cho phép mở cửa sổ bật lên để In / Lưu PDF.', 'error');
      return;
    }

    const bodyRows = rows
      .map(
        (r) => `
        <tr>
          <td style="text-align:center;">${r.stt}</td>
          <td>${escapeHtml(r.studentCode)}</td>
          <td style="font-weight:600;">${escapeHtml(r.fullName)}</td>
          <td style="text-align:center;">Tổ ${r.team}</td>
          <td style="text-align:right;font-weight:600;">${r.avgScore}</td>
          <td style="text-align:center;">${r.totalViolations}${r.totalSpecialViolations > 0 ? ` (${r.totalSpecialViolations} ĐB)` : ''}</td>
          <td style="text-align:center;">${r.totalPositiveEvents}</td>
          <td style="text-align:center;">${escapeHtml(r.suggested)}</td>
          <td style="text-align:center;font-weight:700;">${escapeHtml(r.grade)}</td>
          <td>${escapeHtml(r.note)}</td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Xếp loại Rèn luyện ${escapeHtml(classConfig.className || '')} — ${escapeHtml(rangeBounds.label)}</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    body { font-family: "Times New Roman", Arial, sans-serif; color: #111827; font-size: 11px; margin: 0; }
    h1 { font-size: 16px; margin: 0 0 4px; text-align: center; text-transform: uppercase; }
    .meta { text-align: center; font-size: 11px; margin-bottom: 10px; color: #334155; }
    .stats { display: flex; justify-content: center; gap: 18px; margin-bottom: 10px; font-weight: 700; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #475569; padding: 5px 6px; vertical-align: middle; }
    th { background: #e2e8f0; font-weight: 700; text-align: center; }
    .signatures { display: flex; justify-content: space-between; margin-top: 24px; padding: 0 36px; font-size: 12px; text-align: center; }
    .sig-name { margin-top: 52px; font-weight: 700; }
  </style>
</head>
<body>
  <h1>Bảng Xếp loại Rèn luyện Học sinh (Thông tư 22)</h1>
  <div class="meta">
    ${escapeHtml(classConfig.schoolName || '')} • Lớp ${escapeHtml(classConfig.className || '')} • Năm học ${escapeHtml(classConfig.schoolYear || '')} • ${escapeHtml(rangeBounds.label)}
  </div>
  <div class="stats">
    <span>Sĩ số: ${summary.total}</span>
    <span>Tốt: ${summary.counts.Tốt} (${summary.percents.Tốt}%)</span>
    <span>Khá: ${summary.counts.Khá} (${summary.percents.Khá}%)</span>
    <span>Đạt: ${summary.counts.Đạt} (${summary.percents.Đạt}%)</span>
    <span>Chưa đạt: ${summary.counts['Chưa đạt']} (${summary.percents['Chưa đạt']}%)</span>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;">STT</th>
        <th style="width:86px;">Mã HS</th>
        <th>Họ và tên</th>
        <th style="width:48px;">Tổ</th>
        <th style="width:72px;">Điểm TB 360</th>
        <th style="width:78px;">Vi phạm</th>
        <th style="width:76px;">PB / Việc tốt</th>
        <th style="width:68px;">Gợi ý</th>
        <th style="width:80px;">Xếp loại</th>
        <th>Ghi chú GVCN</th>
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="signatures">
    <div>
      <div><strong>XÁC NHẬN CỦA NHÀ TRƯỜNG</strong></div>
      <div class="sig-name">Hiệu trưởng / Phó Hiệu trưởng</div>
    </div>
    <div>
      <div>Ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}</div>
      <div><strong>GIÁO VIÊN CHỦ NHIỆM</strong></div>
      <div class="sig-name">${escapeHtml(classConfig.teacherName || 'GVCN')}</div>
    </div>
  </div>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  const dirtyCount = Object.values(dirtyStudentIds).filter(Boolean).length;

  return (
    <div className="space-y-5">
      {/* Header & controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#102744] flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-[#0C9BA6]" />
              <span>Xếp loại Rèn luyện (Hạnh kiểm) theo Thông tư 22</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Tự động tổng hợp từ phiếu Thi đua 360 đã duyệt & các tuần đã chốt để gợi ý xếp loại. Thay đổi được lưu tự động trên máy và có thể đồng bộ lên đám mây.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn kỳ xếp loại"
              value={term}
              onChange={(e) => setTerm(e.target.value as ConductTerm)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#102744]"
            >
              <option value="semester_1">Học kỳ I (Tuần 1 – {semester1End})</option>
              <option value="semester_2">Học kỳ II (Tuần {semester1End + 1} – 35)</option>
              <option value="academic_year">Cả năm (Tuần 1 – 35)</option>
            </select>

            <button
              type="button"
              onClick={() => setShowThresholds((v) => !v)}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Ngưỡng gợi ý</span>
            </button>

            <button
              type="button"
              onClick={handleApplyAllSuggested}
              className="px-3.5 py-2 rounded-xl bg-[#006B55] hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Áp dụng toàn bộ theo gợi ý</span>
            </button>

            {onSaveObservation && (
              <button
                type="button"
                disabled={isSavingCloud}
                onClick={() => void handleSaveToCloud()}
                className="px-3.5 py-2 rounded-xl bg-[#102744] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {isSavingCloud
                    ? 'Đang lưu...'
                    : dirtyCount > 0
                      ? `Lưu đám mây (${dirtyCount})`
                      : 'Đồng bộ đám mây'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Excel đối chiếu vnEdu</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In / Lưu PDF</span>
            </button>
          </div>
        </div>

        {showThresholds && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-emerald-900">Tốt: điểm ≥</span>
              <input
                type="number"
                value={thresholds.totScore}
                onChange={(e) => updateThresholds({ ...thresholds, totScore: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-emerald-900">Tốt: tối đa VP</span>
              <input
                type="number"
                min={0}
                value={thresholds.totMaxViolations}
                onChange={(e) => updateThresholds({ ...thresholds, totMaxViolations: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-sky-900">Khá: điểm ≥</span>
              <input
                type="number"
                value={thresholds.khaScore}
                onChange={(e) => updateThresholds({ ...thresholds, khaScore: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-sky-900">Khá: tối đa VP</span>
              <input
                type="number"
                min={0}
                value={thresholds.khaMaxViolations}
                onChange={(e) => updateThresholds({ ...thresholds, khaMaxViolations: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-amber-900">Đạt: điểm ≥</span>
              <input
                type="number"
                value={thresholds.datScore}
                onChange={(e) => updateThresholds({ ...thresholds, datScore: Number(e.target.value) || 0 })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold"
              />
            </label>
          </div>
        )}
      </div>

      {/* 4 Summary KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs space-y-1">
          <div className="text-xs font-bold text-emerald-800 uppercase tracking-wide">Tốt</div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-emerald-900 tabular-nums">{summary.counts.Tốt}</span>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full tabular-nums">
              {summary.percents.Tốt}%
            </span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-sky-200 p-4 shadow-xs space-y-1">
          <div className="text-xs font-bold text-sky-800 uppercase tracking-wide">Khá</div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-sky-900 tabular-nums">{summary.counts.Khá}</span>
            <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full tabular-nums">
              {summary.percents.Khá}%
            </span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs space-y-1">
          <div className="text-xs font-bold text-amber-800 uppercase tracking-wide">Đạt</div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-amber-900 tabular-nums">{summary.counts.Đạt}</span>
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full tabular-nums">
              {summary.percents.Đạt}%
            </span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-xs space-y-1">
          <div className="text-xs font-bold text-rose-800 uppercase tracking-wide">Chưa đạt</div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-extrabold text-rose-900 tabular-nums">{summary.counts['Chưa đạt']}</span>
            <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full tabular-nums">
              {summary.percents['Chưa đạt']}%
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Giai đoạn: <strong className="text-[#102744]">{rangeBounds.label}</strong> • Sĩ số: <strong>{summary.total} HS</strong> • Điểm nền: <strong>{basePoints}đ</strong>
          </span>
          <span className="flex items-center gap-1 text-emerald-700 font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Tự động lưu trên máy • Nhấn &ldquo;Lưu đám mây&rdquo; để đồng bộ đa thiết bị</span>
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#102744] text-white text-left">
                <th className="py-3 px-3 text-center whitespace-nowrap">STT</th>
                <th className="py-3 px-3 whitespace-nowrap">Họ và tên</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Tổ</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Điểm TB tuần 360</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Lượt vi phạm</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Phát biểu / Việc tốt</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Gợi ý</th>
                <th className="py-3 px-3 text-center whitespace-nowrap bg-teal-900/70">Xếp loại GVCN</th>
                <th className="py-3 px-3 whitespace-nowrap min-w-[200px]">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500">
                    Chưa có học sinh trong lớp để tổng hợp xếp loại.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.studentId} className="hover:bg-teal-50/30 transition-colors">
                    <td className="py-2.5 px-3 text-center font-semibold text-slate-500 tabular-nums">{r.stt}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-extrabold text-[#102744]">{r.fullName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{r.studentCode}</div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">Tổ {r.team}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-teal-800 tabular-nums">
                      {r.avgScore}đ
                      {r.weeksCount > 0 && (
                        <div className="text-[10px] font-medium text-slate-400">{r.weeksCount} tuần</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums">
                      <span className={r.totalViolations > 0 ? 'text-rose-700 font-bold' : 'text-slate-500'}>
                        {r.totalViolations}
                      </span>
                      {r.totalSpecialViolations > 0 && (
                        <div className="text-[10px] text-rose-600 font-bold">({r.totalSpecialViolations} ĐB)</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-emerald-700 tabular-nums">
                      {r.totalPositiveEvents}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                          r.suggested === 'Tốt'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.suggested === 'Khá'
                              ? 'bg-sky-100 text-sky-800'
                              : r.suggested === 'Đạt'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {r.suggested}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center bg-teal-50/25">
                      <select
                        aria-label={`Xếp loại ${r.fullName}`}
                        value={r.grade}
                        onChange={(e) => handleChangeGrade(r.studentId, e.target.value as ConductGrade, r.note)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold ${
                          r.grade === 'Tốt'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : r.grade === 'Khá'
                              ? 'bg-sky-50 border-sky-300 text-sky-900'
                              : r.grade === 'Đạt'
                                ? 'bg-amber-50 border-amber-300 text-amber-900'
                                : 'bg-rose-50 border-rose-300 text-rose-900'
                        }`}
                      >
                        <option value="Tốt">Tốt</option>
                        <option value="Khá">Khá</option>
                        <option value="Đạt">Đạt</option>
                        <option value="Chưa đạt">Chưa đạt</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={r.note}
                        onChange={(e) => handleChangeNote(r.studentId, r.grade, e.target.value)}
                        placeholder="Ghi chú lý do điều chỉnh..."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-teal-600"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

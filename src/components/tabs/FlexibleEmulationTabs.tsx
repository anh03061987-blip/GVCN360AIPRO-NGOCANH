import { TeamWeeklyPacketPanel } from './TeamWeeklyPacketPanel';
import { TermConductRatingPanel } from './TermConductRatingPanel';
import { groupPendingTeamWeeks } from '../../utils/leanWorkflow';
import { isSuspectedDuplicate } from '../../utils/flexibleDuplicate';
import { getSchoolWeekDateRange } from '../../utils/schoolWeekCalendar';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  Edit3,
  FileSpreadsheet,
  Filter,
  HelpCircle,
  History,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  GraduationCap,
  Printer,
  Trophy,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClassConfig,
  FlexibleAuditLogRecord,
  FlexibleBonusCriterion,
  FlexibleEmulationAiAnalysisResponse,
  FlexibleEmulationConfig,
  FlexibleEmulationRecord,
  FlexibleEventType,
  FlexibleNeutralCriterion,
  FlexibleTeamHistoryRecord,
  FlexibleViolationCriterion,
  FlexibleWeekSnapshot,
  ParsedViolationPreviewItem,
  PedagogicalObservationRecord,
  StudentConductTimeFilterMode,
  StudentRecord,
} from '../../types/gvcn';
import {
  DEFAULT_NEUTRAL_CRITERIA,
  aggregateStudentFlexibleProfile,
  aggregateFlexibleTeamPeriod,
  buildFlexibleSubmissionFingerprint,
  buildFlexibleWeekCompletionKey,
  hasFlexibleWeekCompletion,
  type FlexibleWeekCompletion,
  buildWeekId,
  buildWeekLabel,
  calculateHistoricalFlexibleStandings,
  resolveHistoricalFlexibleWeek,
  checkAttendanceExcusedDuplication,
  classifySingleViolationText,
  formatFlexiblePoint,
  formatWeeklyApprovedViolations,
  showWeeklySpeakingColumn,
  getFlexibleEventTypeLabel,
  getFlexibleStatusMeta,
  isUnexcusedAbsenceRecord,
  parseAndClassifyViolationText,
  parseWeekNumber,
  resolveBatchIdempotencyKey,
  scanLegacyExcusedAbsenceViolations,
  validateFlexibleConfig,
  validateSpeakingEntry,
  MAX_SPEAKING_TURNS_PER_SUBMISSION,
  validateFlexibleSubmissionPayload,
  evaluateFlexibleRecordEligibility,
  evaluateRoutineConfirmationEligibility,
  normalizeParticipationConfig,
  calculateParticipationScore,
  resolveWeeklyParticipationConfig,
  type FlexibleSubmissionItemInput,
  type FlexibleSubmissionPayload,
} from '../../utils/flexibleEmulation';
import { fetchAuthenticatedJson } from '../../firebase';

const ALL_WEEKS = Array.from({ length: 35 }, (_, i) => i + 1);

function formatDateTimeVi(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

// ============================================================================
// 1. TAB CẤU HÌNH PHƯƠNG THỨC & QUY CHẾ THI ĐUA LINH HOẠT 360
// ============================================================================

export interface FlexibleConfigTabProps {
  config: FlexibleEmulationConfig;
  configHistory: FlexibleEmulationConfig[];
  records: FlexibleEmulationRecord[];
  weekSnapshots: FlexibleWeekSnapshot[];
  classConfig: ClassConfig;
  isTeacher: boolean;
  onSaveConfig: (nextConfig: FlexibleEmulationConfig, reason: string) => Promise<void>;
  onConvertLegacyExcusedRecord: (record: FlexibleEmulationRecord, reason: string) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

export function FlexibleConfigTab({
  config,
  configHistory,
  records,
  weekSnapshots,
  classConfig,
  isTeacher,
  onSaveConfig,
  onConvertLegacyExcusedRecord,
  onToast,
}: FlexibleConfigTabProps) {
  const [draft, setDraft] = useState<FlexibleEmulationConfig>(() => ({
    ...config,
    neutralCriteria:
      config.neutralCriteria && config.neutralCriteria.length > 0
        ? config.neutralCriteria.map((n) => ({ ...n, synonyms: [...n.synonyms] }))
        : DEFAULT_NEUTRAL_CRITERIA.map((n) => ({ ...n, synonyms: [...n.synonyms] })),
  }));
  const [saveReason, setSaveReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmedMethodChange, setConfirmedMethodChange] = useState('');
  const [showBackupMethod, setShowBackupMethod] = useState(false);
  const methodChangeKey = JSON.stringify([config.version, config.updatedAtMs, draft.emulationMethod, draft.effectiveFromWeek]);
  React.useEffect(()=>{setConfirmedMethodChange('');}, [methodChangeKey]);
  const [newCommonName, setNewCommonName] = useState('');
  const [newCommonSynonyms, setNewCommonSynonyms] = useState('');
  const [newCommonPoints, setNewCommonPoints] = useState(config.commonViolationPoints || 10);
  const [newSpecialName, setNewSpecialName] = useState('');
  const [newSpecialSynonyms, setNewSpecialSynonyms] = useState('');
  const [newSpecialPoints, setNewSpecialPoints] = useState(50);
  const [newBonusName, setNewBonusName] = useState('');
  const [newBonusDesc, setNewBonusDesc] = useState('');
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const pConf = normalizeParticipationConfig(draft.participationConfig, draft.speakingPoints);
  const [testPreviewTurns, setTestPreviewTurns] = useState<number>(1);
  const testPreviewScore = calculateParticipationScore(testPreviewTurns, pConf);

  React.useEffect(() => {
    setDraft({
      ...config,
      neutralCriteria:
        config.neutralCriteria && config.neutralCriteria.length > 0
          ? config.neutralCriteria.map((n) => ({ ...n, synonyms: [...n.synonyms] }))
          : DEFAULT_NEUTRAL_CRITERIA.map((n) => ({ ...n, synonyms: [...n.synonyms] })),
    });
  }, [config]);

  const lockedWeeksSet = useMemo(() => {
    const s = new Set<number>();
    weekSnapshots.forEach((w) => {
      if (w.status === 'locked') s.add(parseWeekNumber(w.weekNumber || w.id));
    });
    return s;
  }, [weekSnapshots]);

  const legacyExcusedScan = useMemo(
    () => scanLegacyExcusedAbsenceViolations(records, draft, lockedWeeksSet),
    [records, draft, lockedWeeksSet]
  );

  const handleSave = async () => {
    if (!isTeacher) {
      onToast('Chỉ GVCN mới có quyền cập nhật quy chế thi đua.', 'error');
      return;
    }
    const check = validateFlexibleConfig(draft);
    if (!check.valid) {
      onToast(check.errors[0] || 'Cấu hình chưa hợp lệ.', 'error');
      return;
    }
    if (draft.emulationMethod !== config.emulationMethod && confirmedMethodChange !== methodChangeKey) {
      onToast('Hãy xác nhận phương thức và tuần hiệu lực mới trước khi lưu.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      const normalizedNeutral: FlexibleNeutralCriterion[] = (
        draft.neutralCriteria && draft.neutralCriteria.length > 0
          ? draft.neutralCriteria
          : DEFAULT_NEUTRAL_CRITERIA
      ).map((n) => ({
        ...n,
        points: 0,
      }));
      await onSaveConfig(
        {
          ...draft,
          neutralCriteria: normalizedNeutral,
        },
        saveReason.trim() || `Cập nhật quy chế Thi đua linh hoạt 360 (áp dụng từ Tuần ${draft.effectiveFromWeek})`
      );
      setSaveReason('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddCommon = () => {
    const name = newCommonName.trim();
    if (!name) return;
    const synonyms = newCommonSynonyms
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const nextItem: FlexibleViolationCriterion = {
      id: `cv_custom_${Date.now().toString(36)}`,
      name,
      synonyms: synonyms.length > 0 ? synonyms : [name.toLowerCase()],
      points: Math.max(0, Number(newCommonPoints) || draft.commonViolationPoints),
      active: true,
    };
    setDraft((prev) => ({
      ...prev,
      commonViolations: [...prev.commonViolations, nextItem],
    }));
    setNewCommonName('');
    setNewCommonSynonyms('');
  };

  const handleAddSpecial = () => {
    const name = newSpecialName.trim();
    if (!name) return;
    const synonyms = newSpecialSynonyms
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const nextItem: FlexibleViolationCriterion = {
      id: `sp_custom_${Date.now().toString(36)}`,
      name,
      synonyms: synonyms.length > 0 ? synonyms : [name.toLowerCase()],
      points: Math.max(0, Number(newSpecialPoints) || 50),
      active: true,
    };
    setDraft((prev) => ({
      ...prev,
      specialViolations: [...prev.specialViolations, nextItem],
    }));
    setNewSpecialName('');
    setNewSpecialSynonyms('');
  };

  const handleAddBonus = () => {
    const name = newBonusName.trim();
    if (!name) return;
    const nextItem: FlexibleBonusCriterion = {
      id: `bn_custom_${Date.now().toString(36)}`,
      name,
      description: newBonusDesc.trim() || 'GVCN xem xét và nhập mức điểm cộng khi kiểm duyệt.',
      active: true,
    };
    setDraft((prev) => ({
      ...prev,
      otherBonusCatalog: [...prev.otherBonusCatalog, nextItem],
    }));
    setNewBonusName('');
    setNewBonusDesc('');
  };

  const neutralList = draft.neutralCriteria || DEFAULT_NEUTRAL_CRITERIA;

  return (
    <div className="space-y-6">
      {/* Banner chọn phương thức thi đua */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#102744] flex items-center gap-2">
              <Settings className="w-5 h-5 text-[#0C9BA6]" />
              <span>{config.emulationMethod === 'flexible_points' ? 'Quy chế thi đua 360' : 'Cấu hình phương thức & quy chế thi đua'}</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Lớp <strong>{classConfig.className || 'Hiện tại'}</strong> ({classConfig.schoolYear || 'Năm học hiện tại'}) • Phiên bản quy chế hiện tại:{' '}
              <span className="font-bold text-[#0C9BA6]">v{config.version}</span> (áp dụng từ Tuần {config.effectiveFromWeek}). Chuyển đổi phương thức{' '}
              <strong>không làm mất</strong> dữ liệu lịch sử của cả hai bộ thi đua.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold self-start">
            <ShieldCheck className="w-4 h-4" />
            <span>
              Đang bật: {config.emulationMethod === 'flexible_points' ? 'Thi đua linh hoạt 360' : 'Thi đua xếp loại A, B, C'}
            </span>
          </span>
        </div>

        <div className={`grid grid-cols-1 gap-4 ${config.emulationMethod === 'flexible_points' ? '' : 'md:grid-cols-2'}`}>
          {config.emulationMethod !== 'flexible_points' && (
            <button
              type="button"
              disabled={!isTeacher || isSaving}
              onClick={() => setDraft(p => ({...p, emulationMethod: 'abc'}))}
              className={`text-left p-4 rounded-2xl border-2 transition-all ${
                draft.emulationMethod === 'abc'
                  ? 'border-[#102744] bg-slate-50 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              } disabled:opacity-60`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#102744]">Phương thức 1: Thi đua xếp loại A, B, C</span>
                {draft.emulationMethod === 'abc' && (
                  <span className="px-2 py-0.5 rounded bg-[#102744] text-white text-[11px] font-bold">{draft.emulationMethod === config.emulationMethod ? 'Đang dùng' : 'Chưa lưu'}</span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Giữ nguyên bộ tiêu chuẩn A, B, C truyền thống, bảng chốt tuần A/B/C và tổng hợp học kỳ đang hoạt động ổn định.
              </p>
            </button>
          )}

          <button
            type="button"
            disabled={!isTeacher || isSaving}
            onClick={() => setDraft(p => ({...p, emulationMethod: 'flexible_points'}))}
            className={`text-left p-4 rounded-2xl border-2 transition-all ${
              draft.emulationMethod === 'flexible_points'
                ? 'border-[#0C9BA6] bg-teal-50/50 shadow-xs'
                : 'border-slate-200 hover:border-teal-300 bg-white'
            } disabled:opacity-60`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#0C9BA6]">Phương thức 2: Thi đua tích lũy điểm linh hoạt 360</span>
              {draft.emulationMethod === 'flexible_points' && (
                <span className="px-2 py-0.5 rounded bg-[#0C9BA6] text-white text-[11px] font-bold">{draft.emulationMethod === config.emulationMethod ? 'Đang dùng' : 'Chưa lưu'}</span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              Mỗi học sinh có điểm nền linh hoạt, 4 tổ trưởng ghi nhận nhiều lượt vi phạm/phát biểu/việc tốt, tự động nhận diện{' '}
              <strong>Vắng có phép = 0 điểm</strong>, kiểm duyệt GVCN và hồ sơ rèn luyện 360 theo thời gian.
            </p>
          </button>
        </div>
      </div>

      {draft.emulationMethod !== config.emulationMethod && isTeacher && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="font-bold text-amber-900">Phương thức mới chưa lưu. Áp dụng từ:</span>
          <select aria-label="Tuần hiệu lực phương thức mới" disabled={isSaving} value={draft.effectiveFromWeek} onChange={e=>setDraft(p=>({...p,effectiveFromWeek:parseWeekNumber(e.target.value)}))} className="rounded-lg border bg-white p-2">{ALL_WEEKS.map(w=><option key={w} value={w}>Tuần {w}</option>)}</select>
          <label className="flex w-full items-start gap-2 text-xs text-amber-900"><input type="checkbox" checked={confirmedMethodChange === methodChangeKey} disabled={isSaving} onChange={e=>setConfirmedMethodChange(e.target.checked ? methodChangeKey : '')}/> Tôi đã kiểm tra tuần hiệu lực; quy chế xem trước các tuần chưa chốt có thể thay đổi.</label>
          <button type="button" disabled={isSaving || confirmedMethodChange !== methodChangeKey} onClick={()=>void handleSave()} className="rounded-lg bg-[#006B55] text-white font-bold px-3 py-2 disabled:opacity-50">Lưu phương thức và quy chế</button>
          <button type="button" disabled={isSaving} onClick={()=>setDraft(p=>({...p,emulationMethod:config.emulationMethod}))} className="rounded-lg border bg-white px-3 py-2">Hủy đổi phương thức</button>
          <p className="w-full text-xs text-amber-900">Kiểm tra tuần hiệu lực trước khi lưu. Việc lưu tạo phiên bản mới; không xóa dữ liệu lịch sử. Các tham số 360 bên dưới vẫn được giữ để sử dụng khi cần.</p>
        </div>
      )}


      {/* Tham số cốt lõi */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <h3 className="font-bold text-base text-[#102744]">1. Thông số điểm & nguyên tắc tính điểm</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Điểm nền mỗi học sinh / tuần</span>
            <input
              type="number"
              min={0}
              max={10000}
              disabled={!isTeacher}
              value={draft.basePoints}
              onChange={(e) => setDraft((p) => ({ ...p, basePoints: Number(e.target.value) || 0 }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#102744]"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Điểm trừ mặc định (vi phạm thường)</span>
            <input
              type="number"
              min={0}
              max={1000}
              disabled={!isTeacher}
              value={draft.commonViolationPoints}
              onChange={(e) => {
                const nextPts = Number(e.target.value) || 0;
                setDraft((p) => ({
                  ...p,
                  commonViolationPoints: nextPts,
                  commonViolations: p.commonViolations.map((c) =>
                    c.points === p.commonViolationPoints ? { ...c, points: nextPts } : c
                  ),
                }));
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-amber-700"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Cách xếp hạng 4 tổ</span>
            <select
              disabled={!isTeacher}
              value={draft.rankingMode}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  rankingMode: e.target.value === 'total' ? 'total' : 'average',
                }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-800 bg-white"
            >
              <option value="average">Theo điểm bình quân tổ (Khuyên dùng)</option>
              <option value="total">Theo tổng điểm chính thức của tổ</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Áp dụng phiên bản mới từ Tuần</span>
            <select
              disabled={!isTeacher}
              value={draft.effectiveFromWeek}
              onChange={(e) => setDraft((p) => ({ ...p, effectiveFromWeek: parseWeekNumber(e.target.value) }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
            >
              {ALL_WEEKS.map((w) => (
                <option key={w} value={w}>
                  Tuần {w}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Tuần kết thúc Học kỳ I</span>
            <select
              disabled={!isTeacher}
              value={draft.semester1EndWeek}
              onChange={(e) => setDraft((p) => ({ ...p, semester1EndWeek: Number(e.target.value) || 18 }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
            >
              {Array.from({ length: 24 }, (_, i) => i + 10).map((w) => (
                <option key={w} value={w}>
                  Tuần {w}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Tuần kết thúc Học kỳ II / Năm học</span>
            <select
              disabled={!isTeacher}
              value={draft.semester2EndWeek ?? 35}
              onChange={(e) => setDraft((p) => ({ ...p, semester2EndWeek: Number(e.target.value) || 35 }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
            >
              {Array.from({ length: 15 }, (_, i) => i + 21).map((w) => (
                <option key={w} value={w}>
                  Tuần {w}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="text-xs text-slate-500 italic pt-1">
          Tóm tắt khung thời gian: Học kỳ I (Tuần 1 – Tuần {draft.semester1EndWeek}) • Học kỳ II (Tuần {draft.semester1EndWeek + 1} – Tuần {draft.semester2EndWeek ?? 35}) • Cả năm (Tuần 1 – Tuần {draft.semester2EndWeek ?? 35}).
        </p>

        {/* Cấu hình tính điểm phát biểu linh hoạt (ZIP141C) */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-base text-[#102744] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0C9BA6]" />
                <span>Cấu hình tính điểm phát biểu linh hoạt (Theo lớp &amp; theo tuần)</span>
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Tùy chỉnh linh hoạt số điểm/lượt, giới hạn trần, mức tối thiểu và hình thức trừ điểm nếu phát biểu thiếu.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200 self-start">
              <input
                type="checkbox"
                disabled={!isTeacher}
                checked={pConf.enabled}
                onChange={(e) => setDraft(p => ({
                  ...p,
                  participationConfig: { ...pConf, enabled: e.target.checked }
                }))}
                className="w-4 h-4 accent-emerald-600"
              />
              <span className="text-xs font-bold text-emerald-900">
                {pConf.enabled ? 'Đang bật tính điểm phát biểu' : 'Đã tắt tính điểm phát biểu'}
              </span>
            </label>
          </div>

          {/* Preset 1-touch */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-bold text-slate-700">Mô hình cài đặt nhanh (Preset 1 chạm):</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={!isTeacher}
                onClick={() => setDraft(p => ({
                  ...p,
                  participationConfig: { ...pConf, enabled: false, minTurnsPerWeek: 0, shortfallPenaltyMode: 'none' }
                }))}
                className="p-2.5 rounded-xl border text-left text-xs bg-slate-50 hover:bg-slate-100 border-slate-200 disabled:opacity-50"
              >
                <div className="font-bold text-slate-800">Không tính phát biểu</div>
                <div className="text-[11px] text-slate-500">Tắt cộng/trừ điểm phát biểu</div>
              </button>
              <button
                type="button"
                disabled={!isTeacher}
                onClick={() => setDraft(p => ({
                  ...p,
                  participationConfig: { ...pConf, enabled: true, maxTurnsMode: 'unlimited', minTurnsPerWeek: 0, shortfallPenaltyMode: 'none' }
                }))}
                className="p-2.5 rounded-xl border text-left text-xs bg-emerald-50/50 hover:bg-emerald-50 border-emerald-200 disabled:opacity-50"
              >
                <div className="font-bold text-emerald-900">Cộng tự do, không giới hạn</div>
                <div className="text-[11px] text-emerald-700">Không tối thiểu, không trần</div>
              </button>
              <button
                type="button"
                disabled={!isTeacher}
                onClick={() => setDraft(p => ({
                  ...p,
                  participationConfig: { ...pConf, enabled: true, maxTurnsMode: 'unlimited', minTurnsPerWeek: 2, shortfallPenaltyMode: 'fixed', shortfallPenaltyPoints: 1 }
                }))}
                className="p-2.5 rounded-xl border text-left text-xs bg-teal-50/50 hover:bg-teal-50 border-teal-200 disabled:opacity-50"
              >
                <div className="font-bold text-teal-900">Có tối thiểu &amp; trừ nếu thiếu</div>
                <div className="text-[11px] text-teal-700">Tối thiểu 2 lượt/tuần, trừ cố định</div>
              </button>
              <button
                type="button"
                disabled={!isTeacher}
                onClick={() => setDraft(p => ({
                  ...p,
                  participationConfig: { ...pConf, enabled: true, maxTurnsMode: 'capped', maxTurnsPerWeek: 5, minTurnsPerWeek: 0, shortfallPenaltyMode: 'none' }
                }))}
                className="p-2.5 rounded-xl border text-left text-xs bg-sky-50/50 hover:bg-sky-50 border-sky-200 disabled:opacity-50"
              >
                <div className="font-bold text-sky-900">Giới hạn trần lượt/tuần</div>
                <div className="text-[11px] text-sky-700">Tối đa tính điểm 5 lượt/tuần</div>
              </button>
            </div>
          </div>

          {pConf.enabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>Điểm cộng mỗi lượt phát biểu</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  disabled={!isTeacher}
                  value={pConf.pointsPerTurn}
                  onChange={(e) => setDraft(p => ({
                    ...p,
                    participationConfig: { ...pConf, pointsPerTurn: Number(e.target.value) || 0 }
                  }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-emerald-700"
                />
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>Chế độ giới hạn số lượt</span>
                <select
                  disabled={!isTeacher}
                  value={pConf.maxTurnsMode}
                  onChange={(e) => setDraft(p => ({
                    ...p,
                    participationConfig: { ...pConf, maxTurnsMode: e.target.value as 'unlimited' | 'capped' }
                  }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  <option value="unlimited">Không giới hạn số lượt</option>
                  <option value="capped">Có trần tối đa mỗi tuần</option>
                </select>
              </label>

              {pConf.maxTurnsMode === 'capped' && (
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Số lượt tối đa tính điểm / tuần</span>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    disabled={!isTeacher}
                    value={pConf.maxTurnsPerWeek ?? 5}
                    onChange={(e) => setDraft(p => ({
                      ...p,
                      participationConfig: { ...pConf, maxTurnsPerWeek: Number(e.target.value) || 5 }
                    }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-800"
                  />
                </label>
              )}

              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>Số lượt tối thiểu yêu cầu / tuần</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  disabled={!isTeacher}
                  value={pConf.minTurnsPerWeek}
                  onChange={(e) => setDraft(p => ({
                    ...p,
                    participationConfig: { ...pConf, minTurnsPerWeek: Number(e.target.value) || 0 }
                  }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-800"
                />
              </label>

              <label className="space-y-1 text-xs font-semibold text-slate-700">
                <span>Xử lý khi phát biểu thiếu tối thiểu</span>
                <select
                  disabled={!isTeacher}
                  value={pConf.shortfallPenaltyMode}
                  onChange={(e) => setDraft(p => ({
                    ...p,
                    participationConfig: { ...pConf, shortfallPenaltyMode: e.target.value as any }
                  }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                >
                  <option value="none">Không trừ điểm (Chỉ nhắc nhở)</option>
                  <option value="fixed">Trừ điểm cố định nếu thiếu</option>
                  <option value="per_missing_turn">Trừ điểm theo mỗi lượt thiếu</option>
                </select>
              </label>

              {pConf.shortfallPenaltyMode !== 'none' && (
                <label className="space-y-1 text-xs font-semibold text-slate-700">
                  <span>Mức điểm trừ (số dương)</span>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={50}
                    disabled={!isTeacher}
                    value={pConf.shortfallPenaltyPoints}
                    onChange={(e) => setDraft(p => ({
                      ...p,
                      participationConfig: { ...pConf, shortfallPenaltyPoints: Number(e.target.value) || 0 }
                    }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-rose-700"
                  />
                </label>
              )}
            </div>
          )}

          {/* Live Preview Calculator */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#102744]">Mô phỏng tính thử trực tiếp (Live Preview):</span>
              <div className="flex items-center gap-2 text-xs">
                <span>Số lượt phát biểu thực tế của HS:</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={testPreviewTurns}
                  onChange={(e) => setTestPreviewTurns(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 px-2 py-1 rounded-lg border bg-white font-bold text-center"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700 pt-1">
              <span>Thực tính: <strong className="text-emerald-700">{testPreviewScore.countedTurns} lượt</strong></span>
              <span>Điểm cộng: <strong className="text-emerald-800">+{testPreviewScore.bonusPoints}đ</strong></span>
              {testPreviewScore.penaltyPoints > 0 && (
                <span>Trừ thiếu {testPreviewScore.missingTurns} lượt: <strong className="text-rose-700">-{testPreviewScore.penaltyPoints}đ</strong></span>
              )}
              <span>Thực nhận net: <strong className="text-[#006B55]">{testPreviewScore.netPoints >= 0 ? `+${testPreviewScore.netPoints}` : testPreviewScore.netPoints}đ</strong></span>
              <span className="text-slate-500 italic">({testPreviewScore.summaryLabel})</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isTeacher}
              checked={draft.allowExceedBase}
              onChange={(e) => setDraft((p) => ({ ...p, allowExceedBase: e.target.checked }))}
              className="w-4 h-4 accent-[#0C9BA6]"
            />
            <span>Cho phép tổng điểm tuần vượt quá điểm nền</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isTeacher}
              checked={draft.allowNegative}
              onChange={(e) => setDraft((p) => ({ ...p, allowNegative: e.target.checked }))}
              className="w-4 h-4 accent-[#0C9BA6]"
            />
            <span>Cho phép điểm tuần xuống dưới 0 (âm) khi vi phạm nhiều</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isTeacher}
              checked={draft.commonViolationRequiresApproval}
              onChange={(e) => setDraft((p) => ({ ...p, commonViolationRequiresApproval: e.target.checked }))}
              className="w-4 h-4 accent-[#0C9BA6]"
            />
            <span>Vi phạm thông thường bắt buộc GVCN duyệt</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isTeacher}
              checked={draft.speakingRequiresApproval}
              onChange={(e) => setDraft((p) => ({ ...p, speakingRequiresApproval: e.target.checked }))}
              className="w-4 h-4 accent-[#0C9BA6]"
            />
            <span>Phát biểu xây dựng bài bắt buộc GVCN duyệt</span>
          </label>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-medium text-sky-900 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isTeacher}
              checked={draft.excusedAbsenceRequiresApproval !== false}
              onChange={(e) => setDraft((p) => ({ ...p, excusedAbsenceRequiresApproval: e.target.checked }))}
              className="w-4 h-4 accent-[#0C9BA6]"
            />
            <span>Ghi nhận Vắng có phép (0đ) cần GVCN xác nhận chuyên cần</span>
          </label>
        </div>
      </div>

      {/* Nhóm 2: Ghi nhận chuyên cần KHÔNG TRỪ ĐIỂM (EXCUSED_ABSENCE) */}
      <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-sky-950 flex items-center gap-2">
              <CalendarCheck2 className="w-5 h-5 text-sky-700" />
              <span>2. Nhóm Ghi nhận chuyên cần không trừ điểm (Bất biến = 0 điểm)</span>
            </h3>
            <p className="text-xs text-sky-900/90 mt-0.5">
              Vắng có phép luôn là dữ liệu chuyên cần trung tính: <strong>0 điểm trừ</strong>, không tính là lỗi vi phạm, không ảnh hưởng xếp hạng tổ.
              GVCN có thể bổ sung thêm cách viết tắt/từ đồng nghĩa thường gặp của lớp.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-sky-800 text-xs font-bold">
            Điểm trừ cố định: 0 điểm
          </span>
        </div>

        {neutralList.map((nc, idx) => (
          <div key={nc.id} className="p-3.5 rounded-xl bg-white border border-sky-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[11px] font-mono font-bold">
                  {nc.id}
                </span>
                <span className="font-bold text-sm text-[#102744]">{nc.name}</span>
              </div>
              <span className="text-xs font-bold text-sky-700">0 điểm (Không trừ điểm)</span>
            </div>
            <label className="block space-y-1 text-xs text-slate-600">
              <span className="font-semibold">Từ đồng nghĩa nhận diện tự động (ngăn cách bằng dấu phẩy):</span>
              <textarea
                rows={2}
                disabled={!isTeacher}
                value={(nc.synonyms || []).join(', ')}
                onChange={(e) => {
                  const syns = e.target.value
                    .split(/[,;\n]+/)
                    .map((s) => s.trim())
                    .filter(Boolean);
                  setDraft((prev) => {
                    const list = [...(prev.neutralCriteria || DEFAULT_NEUTRAL_CRITERIA)];
                    list[idx] = { ...list[idx], synonyms: syns, points: 0 };
                    return { ...prev, neutralCriteria: list };
                  });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-800"
              />
            </label>
          </div>
        ))}
      </div>

      {/* Nhóm 3 & 4: Vi phạm thông thường & Vi phạm đặc biệt */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Vi phạm thông thường */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-[#102744] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>3. Danh mục Vi phạm thông thường ({draft.commonViolations.length})</span>
            </h3>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {draft.commonViolations.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!isTeacher}
                    checked={item.active}
                    onChange={(e) =>
                      setDraft((p) => {
                        const arr = [...p.commonViolations];
                        arr[idx] = { ...arr[idx], active: e.target.checked };
                        return { ...p, commonViolations: arr };
                      })
                    }
                    className="w-4 h-4 accent-[#0C9BA6]"
                  />
                  <input
                    type="text"
                    disabled={!isTeacher}
                    value={item.name}
                    onChange={(e) =>
                      setDraft((p) => {
                        const arr = [...p.commonViolations];
                        arr[idx] = { ...arr[idx], name: e.target.value };
                        return { ...p, commonViolations: arr };
                      })
                    }
                    className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800"
                  />
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-slate-500">Trừ</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      disabled={!isTeacher}
                      value={item.points}
                      onChange={(e) =>
                        setDraft((p) => {
                          const arr = [...p.commonViolations];
                          arr[idx] = { ...arr[idx], points: Math.max(0, Number(e.target.value) || 0) };
                          return { ...p, commonViolations: arr };
                        })
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 text-xs font-bold text-amber-900 text-right"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  disabled={!isTeacher}
                  value={(item.synonyms || []).join(', ')}
                  onChange={(e) =>
                    setDraft((p) => {
                      const arr = [...p.commonViolations];
                      arr[idx] = {
                        ...arr[idx],
                        synonyms: e.target.value
                          .split(/[,;]+/)
                          .map((s) => s.trim())
                          .filter(Boolean),
                      };
                      return { ...p, commonViolations: arr };
                    })
                  }
                  placeholder="Từ đồng nghĩa ngăn cách bởi dấu phẩy..."
                  className="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-600"
                />
              </div>
            ))}
          </div>
          {isTeacher && (
            <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newCommonName}
                onChange={(e) => setNewCommonName(e.target.value)}
                placeholder="Tên lỗi thông thường mới..."
                className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={newCommonSynonyms}
                onChange={(e) => setNewCommonSynonyms(e.target.value)}
                placeholder="Từ đồng nghĩa..."
                className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="number"
                min={0}
                value={newCommonPoints}
                onChange={(e) => setNewCommonPoints(Number(e.target.value) || 0)}
                className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-right"
              />
              <button
                type="button"
                onClick={handleAddCommon}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#102744] hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm</span>
              </button>
            </div>
          )}
        </div>

        {/* Vi phạm đặc biệt */}
        <div className="rounded-2xl bg-white border border-rose-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-rose-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>4. Danh mục Vi phạm đặc biệt ({draft.specialViolations.length})</span>
            </h3>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
              Bắt buộc GVCN xác minh
            </span>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {draft.specialViolations.map((item, idx) => (
              <div key={item.id} className="p-3 rounded-xl bg-rose-50/40 border border-rose-200 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!isTeacher}
                    checked={item.active}
                    onChange={(e) =>
                      setDraft((p) => {
                        const arr = [...p.specialViolations];
                        arr[idx] = { ...arr[idx], active: e.target.checked };
                        return { ...p, specialViolations: arr };
                      })
                    }
                    className="w-4 h-4 accent-rose-600"
                  />
                  <input
                    type="text"
                    disabled={!isTeacher}
                    value={item.name}
                    onChange={(e) =>
                      setDraft((p) => {
                        const arr = [...p.specialViolations];
                        arr[idx] = { ...arr[idx], name: e.target.value };
                        return { ...p, specialViolations: arr };
                      })
                    }
                    className="flex-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-xs font-bold text-rose-950"
                  />
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] text-rose-700">Trừ</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      disabled={!isTeacher}
                      value={item.points}
                      onChange={(e) =>
                        setDraft((p) => {
                          const arr = [...p.specialViolations];
                          arr[idx] = { ...arr[idx], points: Math.max(0, Number(e.target.value) || 0) };
                          return { ...p, specialViolations: arr };
                        })
                      }
                      className="w-16 px-2 py-1 rounded-lg border border-rose-300 bg-white text-xs font-bold text-rose-700 text-right"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  disabled={!isTeacher}
                  value={(item.synonyms || []).join(', ')}
                  onChange={(e) =>
                    setDraft((p) => {
                      const arr = [...p.specialViolations];
                      arr[idx] = {
                        ...arr[idx],
                        synonyms: e.target.value
                          .split(/[,;]+/)
                          .map((s) => s.trim())
                          .filter(Boolean),
                      };
                      return { ...p, specialViolations: arr };
                    })
                  }
                  placeholder="Từ đồng nghĩa..."
                  className="w-full px-2.5 py-1 rounded-lg border border-rose-200 bg-white text-[11px] text-slate-600"
                />
              </div>
            ))}
          </div>
          {isTeacher && (
            <div className="pt-2 border-t border-rose-200 grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newSpecialName}
                onChange={(e) => setNewSpecialName(e.target.value)}
                placeholder="Tên vi phạm đặc biệt mới..."
                className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={newSpecialSynonyms}
                onChange={(e) => setNewSpecialSynonyms(e.target.value)}
                placeholder="Từ đồng nghĩa..."
                className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="number"
                min={0}
                value={newSpecialPoints}
                onChange={(e) => setNewSpecialPoints(Number(e.target.value) || 0)}
                className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-right"
              />
              <button
                type="button"
                onClick={handleAddSpecial}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Nhóm 5: Danh mục điểm cộng khác */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-[#102744] flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-600" />
            <span>5. Danh mục gợi ý Điểm cộng khác / Việc làm tốt</span>
          </h3>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
            Mức điểm cộng chỉ do GVCN nhập khi duyệt
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {draft.otherBonusCatalog.map((b, idx) => (
            <div key={b.id} className="p-3 rounded-xl bg-emerald-50/40 border border-emerald-200 flex items-start gap-2.5">
              <input
                type="checkbox"
                disabled={!isTeacher}
                checked={b.active}
                onChange={(e) =>
                  setDraft((p) => {
                    const arr = [...p.otherBonusCatalog];
                    arr[idx] = { ...arr[idx], active: e.target.checked };
                    return { ...p, otherBonusCatalog: arr };
                  })
                }
                className="w-4 h-4 mt-0.5 accent-emerald-600"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs text-slate-900">{b.name}</div>
                <div className="text-[11px] text-slate-600">{b.description}</div>
              </div>
            </div>
          ))}
        </div>
        {isTeacher && (
          <div className="pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={newBonusName}
              onChange={(e) => setNewBonusName(e.target.value)}
              placeholder="Tên nhóm việc làm tốt mới..."
              className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="text"
              value={newBonusDesc}
              onChange={(e) => setNewBonusDesc(e.target.value)}
              placeholder="Mô tả ngắn..."
              className="sm:col-span-5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={handleAddBonus}
              className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm</span>
            </button>
          </div>
        )}
      </div>

      {/* Thanh lưu cấu hình phiên bản mới */}
      {isTeacher && (
        <div className="rounded-2xl bg-slate-900 text-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1 space-y-1">
            <div className="text-xs font-bold text-teal-300">Lưu phiên bản quy chế mới (v{config.version + 1})</div>
            <input
              type="text"
              value={saveReason}
              onChange={(e) => setSaveReason(e.target.value)}
              placeholder="Ghi chú lý do điều chỉnh quy chế (tùy chọn)..."
              className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-300"
            />
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="px-5 py-2.5 rounded-xl bg-[#0C9BA6] hover:bg-teal-500 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
          >
            {isSaving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Lưu quy chế phiên bản v{config.version + 1}</span>
          </button>
        </div>
      )}

      {/* Công cụ rà soát dữ liệu lịch sử Vắng có phép bị ghi nhầm thành vi phạm */}
      {isTeacher && legacyExcusedScan.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-bold text-sm text-amber-950">
                Phát hiện {legacyExcusedScan.length} bản ghi lịch sử có nội dung “Vắng có phép” nhưng từng lưu là Vi phạm
              </h3>
              <p className="text-xs text-amber-900 mt-0.5">
                Hệ thống không tự ý sửa dữ liệu cũ. GVCN có thể xem và xác nhận chuyển từng bản ghi chưa chốt tuần sang{' '}
                <strong>Vắng có phép (0 điểm)</strong> để hoàn điểm chính xác.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {legacyExcusedScan.map(({ record, isLockedWeek, suggestedAction }) => (
              <div
                key={record.id}
                className="p-3 rounded-xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {record.studentName} ({record.weekLabel} • {record.eventDate}) — “{record.originalContent}”
                  </div>
                  <div className="text-slate-600">{suggestedAction}</div>
                </div>
                <button
                  type="button"
                  disabled={isLockedWeek || convertingId === record.id}
                  onClick={async () => {
                    setConvertingId(record.id);
                    try {
                      await onConvertLegacyExcusedRecord(
                        record,
                        'Rà soát dữ liệu lịch sử: chuyển Vắng có phép về nhóm chuyên cần trung tính (0 điểm).'
                      );
                    } finally {
                      setConvertingId(null);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold shrink-0 disabled:opacity-50"
                >
                  {isLockedWeek ? 'Tuần đã chốt' : 'Chuyển sang Vắng có phép (0đ)'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lịch sử phiên bản cấu hình */}
      {configHistory.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-2">
          <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
            <History className="w-4 h-4 text-slate-500" />
            <span>Lịch sử phiên bản quy chế ({configHistory.length})</span>
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3">Phiên bản</th>
                  <th className="py-2 pr-3">Áp dụng từ</th>
                  <th className="py-2 pr-3">Điểm nền / VP thường / Phát biểu</th>
                  <th className="py-2 pr-3">Xếp hạng</th>
                  <th className="py-2">Cập nhật</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {configHistory.slice(0, 8).map((c) => (
                  <tr key={c.id || `v_${c.version}`}>
                    <td className="py-2 pr-3 font-bold text-[#0C9BA6]">v{c.version}</td>
                    <td className="py-2 pr-3">Tuần {c.effectiveFromWeek}</td>
                    <td className="py-2 pr-3">
                      {c.basePoints}đ / -{c.commonViolationPoints}đ / +{c.speakingPoints}đ
                    </td>
                    <td className="py-2 pr-3">{c.rankingMode === 'total' ? 'Tổng điểm' : 'Bình quân'}</td>
                    <td className="py-2 text-slate-500">{formatDateTimeVi(c.updatedAtMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Phương thức dự phòng (A/B/C) - thu gọn ở cuối trang khi đang chạy 360 */}
      {config.emulationMethod === 'flexible_points' && (
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 shadow-xs space-y-3">
          <button
            type="button"
            onClick={() => setShowBackupMethod((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <span className="font-bold text-sm text-[#102744] flex items-center gap-2">
              <Settings className="w-4 h-4 text-slate-600" />
              <span>Phương thức dự phòng (A/B/C)</span>
            </span>
            {showBackupMethod || draft.emulationMethod === 'abc' ? (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {(showBackupMethod || draft.emulationMethod === 'abc') && (
            <div className="space-y-3 pt-1">
              <p className="text-xs text-slate-600 leading-relaxed">
                Hệ thống vẫn bảo lưu toàn bộ dữ liệu và lịch sử Thi đua A/B/C truyền thống để GVCN có thể chuyển đổi trở lại bất cứ lúc nào nếu cần thiết.
              </p>
              <button
                type="button"
                disabled={!isTeacher || isSaving}
                onClick={() => setDraft((p) => ({ ...p, emulationMethod: 'abc' }))}
                className={`w-full text-left p-4 rounded-2xl border-2 transition-all ${
                  draft.emulationMethod === 'abc'
                    ? 'border-[#102744] bg-white shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#102744]">Phương thức 1: Thi đua xếp loại A, B, C</span>
                  {draft.emulationMethod === 'abc' && (
                    <span className="px-2 py-0.5 rounded bg-[#102744] text-white text-[11px] font-bold">Chưa lưu</span>
                  )}
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  Giữ nguyên bộ tiêu chuẩn A, B, C truyền thống, bảng chốt tuần A/B/C và tổng hợp học kỳ đang hoạt động ổn định.
                </p>
              </button>
              {draft.emulationMethod !== config.emulationMethod && isTeacher && (
                <p className="text-xs font-semibold text-amber-800">
                  Đã chọn phương thức dự phòng A/B/C — vui lòng kiểm tra tuần hiệu lực, xác nhận và bấm Lưu ở đầu trang.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. TAB GHI NHẬN THI ĐUA LINH HOẠT CHO TỔ TRƯỞNG (TỔ 1-4) & GVCN
// ============================================================================

export interface FlexibleTeamEntryTabProps {
  students: StudentRecord[];
  config: FlexibleEmulationConfig;
  verifiedHistory?: FlexibleEmulationConfig[];
  records: FlexibleEmulationRecord[];
  attendanceRecords: AttendanceRecord[];
  classConfig: ClassConfig;
  ownerUid: string;
  workspaceId: string;
  isTeacher: boolean;
  isTeacherActing?: boolean;
  previewMode?: boolean;
  assignedTeam: number | null;
  currentWeekNumber: number;
  onCancelOwnRecord?: (record: FlexibleEmulationRecord) => Promise<void>;
  isWeekLocked?: (weekNumber: number) => boolean;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

export function FlexibleTeamEntryTab({
  students,
  config: currentConfig,
  verifiedHistory,
  records,
  attendanceRecords,
  classConfig,
  ownerUid,
  workspaceId,
  isTeacher,
  isTeacherActing = false,
  previewMode = false,
  assignedTeam,
  currentWeekNumber,
  onCancelOwnRecord,
  isWeekLocked,
  onToast,
}: FlexibleTeamEntryTabProps) {
  if (!isTeacher && (!assignedTeam || assignedTeam < 1 || assignedTeam > 4)) {
    return (
      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-8 text-center space-y-3">
        <h3 className="text-base font-bold text-rose-900">Lỗi phân quyền tổ phụ trách (BUG-TD-001)</h3>
        <p className="text-xs text-rose-700">
          Tài khoản cán bộ lớp hiện chưa được gán tổ phụ trách hợp lệ (assignedTeam = {String(assignedTeam)}). Hệ thống đã chặn quyền truy cập để bảo đảm an toàn dữ liệu. Vui lòng liên hệ GVCN kiểm tra lại tài khoản.
        </p>
      </div>
    );
  }

  const [selectedTeam, setSelectedTeam] = useState<number>(assignedTeam && assignedTeam > 0 ? assignedTeam : 1);

  React.useEffect(() => {
    if (assignedTeam && assignedTeam > 0) {
      setSelectedTeam(assignedTeam);
    }
  }, [assignedTeam]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [weekNumber, setWeekNumber] = useState<number>(currentWeekNumber || 1);
  const weekRule = useMemo(() => resolveHistoricalFlexibleWeek(verifiedHistory, weekNumber,
    {ownerUid, workspaceId, academicYearId: classConfig.schoolYear}), [verifiedHistory, weekNumber, ownerUid, workspaceId, classConfig.schoolYear]);
  // Current config is only a rendering fallback for hidden controls, never a submission rule.
  const config = weekRule.config || currentConfig;
  const [classifiedRule, setClassifiedRule] = useState<FlexibleEmulationConfig | null>(null);
  const [classifiedWeek, setClassifiedWeek] = useState<number | null>(null);

  const [eventDate, setEventDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const weekRange = useMemo(
    () => getSchoolWeekDateRange(weekNumber, workspaceId, classConfig.schoolYear),
    [weekNumber, workspaceId, classConfig.schoolYear]
  );

  React.useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    if (today >= weekRange.startDate && today <= weekRange.endDate) {
      setEventDate(today);
    } else {
      setEventDate(weekRange.startDate);
    }
  }, [weekNumber, weekRange.startDate, weekRange.endDate]);
  const [subjectOrPeriod, setSubjectOrPeriod] = useState<string>('');
  const [rawViolationText, setRawViolationText] = useState<string>('');
  const [previewRows, setPreviewRows] = useState<ParsedViolationPreviewItem[]>([]);
  const [speakingTurns, setSpeakingTurns] = useState<number>(0);
  const [speakingNote, setSpeakingNote] = useState<string>('');
  const speakingEntry = validateSpeakingEntry(config.speakingPoints, speakingTurns);
  React.useEffect(() => {
    if (weekRule.config && config.speakingPoints === 0) { setSpeakingTurns(0); setSpeakingNote(''); }
  }, [weekRule.config, config.speakingPoints]);
  const [bonusCategoryId, setBonusCategoryId] = useState<string>('');
  const [bonusDescription, setBonusDescription] = useState<string>('');
  const [generalNote, setGeneralNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitErrorMsg, setSubmitErrorMsg] = useState<string | null>(null);
  const submissionBusyRef = React.useRef(false);
  const pendingIdempotencyRef = React.useRef<{ fingerprint: string; key: string } | null>(null);

  const effectiveTeam = !isTeacher && assignedTeam && assignedTeam > 0 ? assignedTeam : selectedTeam;
  const [packetEntry,setPacketEntry]=useState<{key:string;allowed:boolean}>({key:'',allowed:false});
  const handlePacketEntryState=React.useCallback((key:string,allowed:boolean)=>setPacketEntry(p=>p.key===key&&p.allowed===allowed?p:{key,allowed}),[]);
  const packetScopeKey=`${ownerUid}/${workspaceId}/${classConfig.schoolYear}/${weekNumber}/leader/${effectiveTeam}`;
  const maySaveDetail=isTeacher||isTeacherActing||previewMode||(packetEntry.key===packetScopeKey&&packetEntry.allowed);
  const [entryMode, setEntryMode] = useState<'table' | 'single'>('table');
  const [batchRows, setBatchRows] = useState<Record<string, { violationText: string; speakingTurns: number; bonusText: string }>>({});
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchProgress, setBatchProgress] = useState<string>('');
  const [batchRowErrors, setBatchRowErrors] = useState<Record<string, string>>({});


  const teamStudents = useMemo(
    () =>
      students
        .filter((s) => {
          if (Number(s.team) !== effectiveTeam) return false;
          if (s.enrollmentStatus === 'left' && s.leftDate && eventDate >= s.leftDate) {
            return false;
          }
          return true;
        })
        .sort((a, b) => (a.rosterOrder ?? 999) - (b.rosterOrder ?? 999) || a.fullName.localeCompare(b.fullName, 'vi')),
    [students, effectiveTeam, eventDate]
  );

  React.useEffect(() => {
    if (teamStudents.length > 0 && !teamStudents.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(teamStudents[0].id);
    }
  }, [teamStudents, selectedStudentId]);

  const activeStudent = useMemo(
    () => teamStudents.find((s) => s.id === selectedStudentId) || null,
    [teamStudents, selectedStudentId]
  );

  const enrichWithAttendanceCheck = React.useCallback(
    (items: ParsedViolationPreviewItem[]): ParsedViolationPreviewItem[] => {
      if (!activeStudent) return items;
      return items.map((item) => {
        if (item.eventType !== 'excused_absence') {
          return {
            ...item,
            attendanceDuplicateStatus: 'unique',
            attendanceDuplicateNote: undefined,
            attendanceRefId: undefined,
          };
        }
        const dup = checkAttendanceExcusedDuplication({
          studentId: activeStudent.id,
          studentCode: activeStudent.code,
          studentName: activeStudent.fullName,
          eventDate,
          subjectOrPeriod,
          attendanceRecords,
          existingFlexibleRecords: records,
        });
        return {
          ...item,
          configuredPoint: 0,
          severity: 'neutral',
          attendanceDuplicateStatus: dup.status,
          attendanceDuplicateNote: dup.note || undefined,
          attendanceRefId: dup.attendanceRefId,
        };
      });
    },
    [activeStudent, attendanceRecords, eventDate, records, subjectOrPeriod]
  );

  React.useEffect(() => {
    const parsed = weekRule.config ? parseAndClassifyViolationText(rawViolationText, weekRule.config) : [];
    setPreviewRows(enrichWithAttendanceCheck(parsed));
    setClassifiedRule(weekRule.config);
    setClassifiedWeek(weekNumber);
  }, [rawViolationText, weekRule.config, weekNumber, enrichWithAttendanceCheck]);

  const handleRowEventTypeChange = (tempId: string, nextType: 'common_violation' | 'special_violation' | 'excused_absence') => {
    setPreviewRows((prev) =>
      enrichWithAttendanceCheck(
        prev.map((row) => {
          if (row.tempId !== tempId) return row;
          if (nextType === 'excused_absence') {
            return {
              ...row,
              eventType: 'excused_absence',
              severity: 'neutral',
              categoryId: 'EXCUSED_ABSENCE',
              categoryName: 'Vắng có phép',
              configuredPoint: 0,
              needsConfirmation: false,
              classificationNote: 'Đã chọn nhóm Vắng có phép (chuyên cần trung tính — 0 điểm trừ).',
            };
          }
          if (nextType === 'special_violation') {
            const firstSp = config.specialViolations.find((s) => s.active);
            return {
              ...row,
              eventType: 'special_violation',
              severity: 'special',
              categoryId: firstSp?.id || 'sp_custom',
              categoryName: firstSp?.name || 'Vi phạm đặc biệt',
              configuredPoint: firstSp?.points ?? 0,
              needsConfirmation: !firstSp,
              classificationNote: 'Chuyển nhóm Vi phạm đặc biệt (chờ GVCN xác minh).',
            };
          }
          return {
            ...row,
            eventType: 'common_violation',
            severity: 'normal',
            categoryId: row.categoryId === 'EXCUSED_ABSENCE' ? 'cv_unexcused_absence' : row.categoryId,
            categoryName: row.categoryId === 'EXCUSED_ABSENCE' ? 'Vắng không phép' : row.categoryName,
            configuredPoint: config.commonViolationPoints,
            needsConfirmation: false,
            classificationNote: 'Chuyển nhóm Vi phạm thông thường.',
          };
        })
      )
    );
  };

  const handleRowContentChange = (tempId: string, newContent: string) => {
    setPreviewRows((prev) =>
      enrichWithAttendanceCheck(
        prev.map((row, idx) => {
          if (row.tempId !== tempId) return row;
          const reclassified = classifySingleViolationText(newContent, config, idx);
          return { ...reclassified, tempId: row.tempId };
        })
      )
    );
  };

  const handleRemovePreviewRow = (tempId: string) => {
    setPreviewRows((prev) => prev.filter((r) => r.tempId !== tempId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionBusyRef.current) return;
    if (!maySaveDetail) { onToast("Phiếu tuần đang khóa hoặc chưa xác minh máy chủ. Nếu cần bổ sung, đề nghị GVCN trả lại phiếu.", "error"); return; }
    setSubmitErrorMsg(null);
    if (!weekRule.config || classifiedRule !== weekRule.config || classifiedWeek !== weekNumber) {
      const msg = weekRule.error || 'Quy chế vừa thay đổi, vui lòng kiểm tra lại nội dung trước khi gửi.';
      setSubmitErrorMsg(msg); onToast(msg, 'error'); return;
    }

    if (!activeStudent) {
      const msg = 'Vui lòng chọn học sinh thuộc tổ cần ghi nhận trước khi gửi.';
      setSubmitErrorMsg(msg);
      onToast(msg, 'error');
      return;
    }

    const submitItems: FlexibleSubmissionItemInput[] = [];
    const sourceTag = (isTeacher || isTeacherActing) ? 'teacher_entry' : 'team_leader_entry';
    let skippedDuplicateExcusedCount = 0;

    for (const row of previewRows) {
      if (!row.originalContent.trim()) continue;
      if (row.eventType === 'excused_absence' && row.attendanceDuplicateStatus === 'exact_duplicate') {
        // Không ghi trùng lặp bản ghi vắng có phép đã tồn tại
        skippedDuplicateExcusedCount += 1;
        continue;
      }
      submitItems.push({
        eventType: row.eventType,
        originalContent: row.originalContent.trim(),
        normalizedContent: row.normalizedContent,
        categoryId: row.eventType === 'excused_absence' ? 'EXCUSED_ABSENCE' : row.categoryId,
        categoryName: row.eventType === 'excused_absence' ? 'Vắng có phép' : row.categoryName,
        severity: row.eventType === 'excused_absence' ? 'neutral' : row.severity,
        quantity: 1,
        configuredPoint: row.eventType === 'excused_absence' ? 0 : row.configuredPoint,
        needsConfirmation: row.needsConfirmation,
        classificationNote: row.attendanceDuplicateNote
          ? `${row.classificationNote} | ${row.attendanceDuplicateNote}`
          : row.classificationNote,
        note: generalNote.trim(),
        source: sourceTag,
        attendanceRefId: row.attendanceRefId || '',
        needsReconciliation: row.attendanceDuplicateStatus === 'needs_reconciliation',
      });
    }

    if (!speakingEntry.valid) {
      const msg = 'Điểm phát biểu hoặc số lượt không hợp lệ. Nhập số nguyên từ 0 đến ' + MAX_SPEAKING_TURNS_PER_SUBMISSION + ', không tự làm tròn.';
      setSubmitErrorMsg(msg); onToast(msg, 'error'); return;
    }
    if (speakingEntry.quantity > 0) {
      submitItems.push({
        eventType: 'speaking',
        originalContent: speakingNote.trim()
          ? `Phát biểu xây dựng bài (${speakingTurns} lượt): ${speakingNote.trim()}`
          : `Phát biểu xây dựng bài (${speakingTurns} lượt)`,
        normalizedContent: `phat bieu xay dung bai ${speakingTurns} luot`,
        categoryId: 'speaking_bonus',
        categoryName: 'Phát biểu xây dựng bài',
        severity: 'positive',
        quantity: speakingEntry.quantity,
        configuredPoint: Number(config.speakingPoints) || 0,
        needsConfirmation: false,
        classificationNote: `${speakingTurns} lượt × +${config.speakingPoints}đ = +${speakingTurns * config.speakingPoints}đ (chờ GVCN duyệt).`,
        note: generalNote.trim(),
        source: sourceTag,
        attendanceRefId: '',
        needsReconciliation: false,
      });
    }

    if (bonusDescription.trim()) {
      const bonusCat = config.otherBonusCatalog.find((b) => b.id === bonusCategoryId);
      submitItems.push({
        eventType: 'other_bonus',
        originalContent: bonusDescription.trim(),
        normalizedContent: bonusDescription.trim().toLowerCase(),
        categoryId: bonusCat?.id || 'bn_other',
        categoryName: bonusCat?.name || 'Đề xuất điểm cộng khác',
        severity: 'positive',
        quantity: 1,
        configuredPoint: 0, // Tổ trưởng không nhập điểm — chỉ GVCN nhập khi duyệt
        needsConfirmation: false,
        classificationNote: 'Đề xuất việc làm tốt / điểm cộng khác — GVCN quyết định mức điểm cộng khi kiểm duyệt.',
        note: generalNote.trim(),
        source: sourceTag,
        attendanceRefId: '',
        needsReconciliation: false,
      });
    }

    if (submitItems.length === 0) {
      const msg =
        skippedDuplicateExcusedCount > 0
          ? 'Các bản ghi Vắng có phép bạn nhập đều đã tồn tại trên sổ điểm danh (đã tự động bỏ qua để tránh trùng). Không còn mục nào khác để gửi.'
          : 'Thiếu danh sách nội dung ghi nhận: vui lòng nhập ít nhất 1 mục vi phạm, vắng có phép, lượt phát biểu hoặc đề xuất điểm cộng khác.';
      setSubmitErrorMsg(msg);
      onToast(msg, 'error');
      return;
    }

    const resolvedStudentId = String(activeStudent.id || activeStudent.code || '').trim();
    const resolvedStudentCode = String(activeStudent.code || activeStudent.id || '').trim();
    const resolvedWeekNumber = parseWeekNumber(weekNumber);

    const draftPayload: Omit<FlexibleSubmissionPayload, 'idempotencyKey'> = {
      ownerUid: String(ownerUid || '').trim(),
      workspaceId: String(workspaceId || '').trim(),
      classId: String(workspaceId || '').trim(),
      academicYearId: String(classConfig.schoolYear || '').trim(),
      studentId: resolvedStudentId,
      studentCode: resolvedStudentCode,
      studentName: String(activeStudent.fullName || '').trim(),
      teamId: effectiveTeam,
      weekId: buildWeekId(resolvedWeekNumber),
      weekNumber: resolvedWeekNumber,
      weekLabel: buildWeekLabel(resolvedWeekNumber),
      eventDate: String(eventDate || '').trim(),
      subjectOrPeriod: subjectOrPeriod.trim(),
      configVersion: weekRule.config.version,
      items: submitItems,
    };

    const fingerprint = buildFlexibleSubmissionFingerprint(draftPayload);
    const resolvedIdem = resolveBatchIdempotencyKey(
      pendingIdempotencyRef.current,
      fingerprint,
      `t${effectiveTeam}w${resolvedWeekNumber}`
    );
    pendingIdempotencyRef.current = {
      fingerprint: resolvedIdem.fingerprint,
      key: resolvedIdem.key,
    };

    const submissionPayload: FlexibleSubmissionPayload = {
      ...draftPayload,
      idempotencyKey: resolvedIdem.key,
    };

    const validation = validateFlexibleSubmissionPayload(submissionPayload);
    if (!validation.valid) {
      setSubmitErrorMsg(validation.errorMessage);
      onToast(validation.errorMessage, 'error');
      return;
    }

    if (previewMode) {
      onToast('GVCN xem trước: mô phỏng gửi phiếu, không ghi dữ liệu thật.');
      return;
    }
    submissionBusyRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetchAuthenticatedJson<{
        ok: boolean;
        deduplicated?: boolean;
        createdIds?: string[];
        code?: string;
        error?: string;
        missingFields?: string[];
      }>('/api/flexible-emulation/submit', {
        method: 'POST',
        body: submissionPayload,
      });

      if (!res.ok || !res.data?.ok) {
        const errMsg = res.data?.error || res.error || 'Không gửi được ghi nhận thi đua lên máy chủ.';
        setSubmitErrorMsg(errMsg);
        onToast(errMsg, 'error');
        // Giữ nguyên pendingIdempotencyRef để nếu gửi lại do lỗi mạng sẽ tái sử dụng đúng idempotencyKey
        return;
      }

      pendingIdempotencyRef.current = null;
      setSubmitErrorMsg(null);
      onToast(
        res.data.deduplicated
          ? 'Ghi nhận này đã được lưu trước đó (hệ thống đã tự động chống gửi trùng lặp).'
          : `Đã gửi ${res.data.createdIds?.length || submitItems.length} mục ghi nhận cho ${activeStudent.fullName} lên Trung tâm Kiểm duyệt (chờ GVCN duyệt).`
      );
      setRawViolationText('');
      setPreviewRows([]);
      setSpeakingTurns(0);
      setSpeakingNote('');
      setBonusDescription('');
      setGeneralNote('');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi kết nối khi gửi ghi nhận thi đua.';
      setSubmitErrorMsg(errMsg);
      onToast(errMsg, 'error');
    } finally {
      submissionBusyRef.current = false;
      setIsSubmitting(false);
    }
  };

  const updateBatchRow = (
    studentId: string,
    patch: Partial<{ violationText: string; speakingTurns: number; bonusText: string }>
  ) => {
    setBatchRows((prev) => {
      const cur = prev[studentId] || { violationText: '', speakingTurns: 0, bonusText: '' };
      return { ...prev, [studentId]: { ...cur, ...patch } };
    });
    setBatchRowErrors((prev) => {
      if (!prev[studentId]) return prev;
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
  };

  const batchFilledCount = useMemo(
    () =>
      teamStudents.filter((st) => {
        const row = batchRows[st.id];
        return row && (row.violationText.trim().length > 0 || row.speakingTurns > 0 || row.bonusText.trim().length > 0);
      }).length,
    [teamStudents, batchRows]
  );

  const handleBatchSubmit = async () => {
    if (batchSubmitting || isSubmitting) return;
    if (!maySaveDetail) {
      onToast('Phiếu tuần đang chờ duyệt hoặc chưa mở khóa. Chỉ bổ sung sau khi phiếu được trả lại.', 'error');
      return;
    }
    if (!weekRule.config) {
      onToast(weekRule.error || 'Chưa có quy chế hợp lệ cho tuần này.', 'error');
      return;
    }
    const targetStudents = teamStudents.filter((st) => {
      const row = batchRows[st.id];
      return row && (row.violationText.trim().length > 0 || row.speakingTurns > 0 || row.bonusText.trim().length > 0);
    });
    if (targetStudents.length === 0) {
      onToast('Vui lòng nhập ít nhất 1 mục (vi phạm, vắng có phép, phát biểu hoặc việc tốt) cho ít nhất 1 học sinh trong bảng.', 'error');
      return;
    }
    if (previewMode) {
      onToast(`Chế độ xem trước: mô phỏng lưu bảng cho ${targetStudents.length} học sinh (không ghi dữ liệu thật).`);
      return;
    }

    setBatchSubmitting(true);
    setBatchProgress(`Đang chuẩn bị lưu 0/${targetStudents.length} học sinh...`);
    const sourceTagBatch = (isTeacher || isTeacherActing) ? 'teacher_entry' : 'team_leader_entry';
    const resolvedWeekNumber = parseWeekNumber(weekNumber);
    const activeRule = weekRule.config;
    let savedStudents = 0;
    let totalSavedItems = 0;
    const newErrors: Record<string, string> = {};
    const savedIds: string[] = [];

    try {
      for (let idx = 0; idx < targetStudents.length; idx++) {
        const st = targetStudents[idx];
        const row = batchRows[st.id] || { violationText: '', speakingTurns: 0, bonusText: '' };
        setBatchProgress(`Đang lưu ${idx + 1}/${targetStudents.length}: ${st.fullName}...`);

        const submitItems: FlexibleSubmissionItemInput[] = [];
        if (row.violationText.trim()) {
          const parsed = parseAndClassifyViolationText(row.violationText, activeRule);
          for (const item of parsed) {
            if (!item.originalContent.trim()) continue;
            if (item.eventType === 'excused_absence') {
              const dup = checkAttendanceExcusedDuplication({
                studentId: st.id,
                studentCode: st.code,
                studentName: st.fullName,
                eventDate,
                subjectOrPeriod,
                attendanceRecords,
                existingFlexibleRecords: records,
              });
              if (dup.status === 'exact_duplicate') continue;
              submitItems.push({
                eventType: 'excused_absence',
                originalContent: item.originalContent.trim(),
                normalizedContent: item.normalizedContent,
                categoryId: 'EXCUSED_ABSENCE',
                categoryName: 'Vắng có phép',
                severity: 'neutral',
                quantity: 1,
                configuredPoint: 0,
                needsConfirmation: item.needsConfirmation,
                classificationNote: dup.note ? `${item.classificationNote} | ${dup.note}` : item.classificationNote,
                note: generalNote.trim(),
                source: sourceTagBatch,
                attendanceRefId: dup.attendanceRefId || '',
                needsReconciliation: dup.status === 'needs_reconciliation',
              });
            } else {
              submitItems.push({
                eventType: item.eventType,
                originalContent: item.originalContent.trim(),
                normalizedContent: item.normalizedContent,
                categoryId: item.categoryId,
                categoryName: item.categoryName,
                severity: item.severity,
                quantity: 1,
                configuredPoint: item.configuredPoint,
                needsConfirmation: item.needsConfirmation,
                classificationNote: item.classificationNote,
                note: generalNote.trim(),
                source: sourceTagBatch,
                attendanceRefId: '',
                needsReconciliation: false,
              });
            }
          }
        }

        if (row.speakingTurns > 0) {
          const spCheck = validateSpeakingEntry(activeRule.speakingPoints, row.speakingTurns);
          if (!spCheck.valid) {
            newErrors[st.id] = 'Số lượt phát biểu không hợp lệ.';
            continue;
          }
          if (spCheck.quantity > 0) {
            submitItems.push({
              eventType: 'speaking',
              originalContent: `Phát biểu xây dựng bài (${spCheck.quantity} lượt)`,
              normalizedContent: `phat bieu xay dung bai ${spCheck.quantity} luot`,
              categoryId: 'speaking_bonus',
              categoryName: 'Phát biểu xây dựng bài',
              severity: 'positive',
              quantity: spCheck.quantity,
              configuredPoint: Number(activeRule.speakingPoints) || 0,
              needsConfirmation: false,
              classificationNote: `${spCheck.quantity} lượt × +${activeRule.speakingPoints}đ = +${spCheck.quantity * activeRule.speakingPoints}đ (chờ GVCN duyệt).`,
              note: generalNote.trim(),
              source: sourceTagBatch,
              attendanceRefId: '',
              needsReconciliation: false,
            });
          }
        }

        if (row.bonusText.trim()) {
          submitItems.push({
            eventType: 'other_bonus',
            originalContent: row.bonusText.trim(),
            normalizedContent: row.bonusText.trim().toLowerCase(),
            categoryId: 'bn_other',
            categoryName: 'Đề xuất điểm cộng khác',
            severity: 'positive',
            quantity: 1,
            configuredPoint: 0,
            needsConfirmation: false,
            classificationNote: 'Đề xuất việc làm tốt / điểm cộng khác — GVCN quyết định mức điểm cộng khi kiểm duyệt.',
            note: generalNote.trim(),
            source: sourceTagBatch,
            attendanceRefId: '',
            needsReconciliation: false,
          });
        }

        if (submitItems.length === 0) {
          savedIds.push(st.id);
          continue;
        }

        const resolvedStudentId = String(st.id || st.code || '').trim();
        const resolvedStudentCode = String(st.code || st.id || '').trim();
        const draftPayload: Omit<FlexibleSubmissionPayload, 'idempotencyKey'> = {
          ownerUid: String(ownerUid || '').trim(),
          workspaceId: String(workspaceId || '').trim(),
          classId: String(workspaceId || '').trim(),
          academicYearId: String(classConfig.schoolYear || '').trim(),
          studentId: resolvedStudentId,
          studentCode: resolvedStudentCode,
          studentName: String(st.fullName || '').trim(),
          teamId: effectiveTeam,
          weekId: buildWeekId(resolvedWeekNumber),
          weekNumber: resolvedWeekNumber,
          weekLabel: buildWeekLabel(resolvedWeekNumber),
          eventDate: String(eventDate || '').trim(),
          subjectOrPeriod: subjectOrPeriod.trim(),
          configVersion: activeRule.version,
          items: submitItems,
        };
        const fp = buildFlexibleSubmissionFingerprint(draftPayload);
        const idemKey = `tbl_t${effectiveTeam}w${resolvedWeekNumber}_${resolvedStudentCode}_${fp.slice(0, 12)}_${Date.now().toString(36)}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 72);
        const payload: FlexibleSubmissionPayload = { ...draftPayload, idempotencyKey: idemKey };
        const validation = validateFlexibleSubmissionPayload(payload);
        if (!validation.valid) {
          newErrors[st.id] = validation.errorMessage;
          continue;
        }

        const res = await fetchAuthenticatedJson<{ ok: boolean; createdIds?: string[]; error?: string }>(
          '/api/flexible-emulation/submit',
          { method: 'POST', body: payload }
        );
        if (!res.ok || !res.data?.ok) {
          newErrors[st.id] = res.data?.error || res.error || 'Không gửi được lên máy chủ.';
          continue;
        }
        savedStudents += 1;
        totalSavedItems += res.data.createdIds?.length || submitItems.length;
        savedIds.push(st.id);
      }

      if (savedIds.length > 0) {
        setBatchRows((prev) => {
          const next = { ...prev };
          for (const sid of savedIds) delete next[sid];
          return next;
        });
      }
      setBatchRowErrors(newErrors);
      const errCount = Object.keys(newErrors).length;
      if (errCount === 0) {
        onToast(`Đã lưu bảng Tổ ${effectiveTeam} (${savedStudents} học sinh, ${totalSavedItems} mục). Bạn có thể chuyển sang tab "2. Phiếu tổng hợp tuần" để gửi chốt tuần.`);
      } else {
        onToast(`Đã lưu ${savedStudents} học sinh; còn ${errCount} học sinh gặp lỗi (xem dòng báo đỏ trong bảng).`, 'error');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Lỗi kết nối khi lưu bảng tổ.', 'error');
    } finally {
      setBatchSubmitting(false);
      setBatchProgress('');
    }
  };

  const recentTeamRecords = useMemo(
    () =>
      records
        .filter((r) => r.teamId === effectiveTeam && parseWeekNumber(r.weekNumber || r.weekId) === weekNumber)
        .sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0)),
    [records, effectiveTeam, weekNumber]
  );

  const [teamSubTab, setTeamSubTab] = useState<'details' | 'packets'>('details');
  const [submittedPacketCount, setSubmittedPacketCount] = useState<number>(0);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-[#102744] to-[#0C9BA6] text-white p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-teal-200" />
            <span>Ghi nhận Thi đua Linh hoạt 360 - <span className="whitespace-nowrap">Tổ {effectiveTeam}</span></span>
          </h2>
          <p className="text-xs text-teal-100 mt-1">
            Nhập nhiều nội dung ngăn cách bằng dấu phẩy (,), chấm phẩy (;) hoặc xuống dòng. Hệ thống tự động tách từng lượt và nhận diện{' '}
            <strong>Vắng có phép = 0 điểm</strong> (không tính là lỗi vi phạm).
          </p>
        </div>
        <div className="text-xs bg-white/15 border border-white/20 rounded-xl px-3.5 py-2 shrink-0">
          {weekRule.config ? <>Tuần {weekNumber} • v{config.version} • Điểm nền: <strong>{config.basePoints}đ</strong> • VP thường: <strong>-{config.commonViolationPoints}đ</strong> • Phát biểu:{' '}
          <strong>{config.speakingPoints === 0 ? 'Không xét' : `+${config.speakingPoints}đ`}</strong> • Vắng CP: <strong>0đ</strong></> : <strong>Chưa có quy chế tuần hợp lệ</strong>}
        </div>
      </div>

      {/* Subtabs as requested */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTeamSubTab('details')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              teamSubTab === 'details'
                ? 'bg-[#102744] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            1. Ghi nhận chi tiết
          </button>
          <button
            type="button"
            onClick={() => setTeamSubTab('packets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
              teamSubTab === 'packets'
                ? 'bg-[#102744] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <span>2. Phiếu tổng hợp tuần (4 Tổ)</span>
            <span className="px-2.5 py-0.5 rounded bg-teal-600 text-white text-[11px] font-extrabold">
              Đã nộp: {submittedPacketCount}/4 tổ
            </span>
          </button>
        </div>
      </div>

      {teamSubTab === 'packets' ? (
        <TeamWeeklyPacketPanel
          ownerUid={ownerUid}
          workspaceId={workspaceId}
          academicYearId={classConfig.schoolYear}
          role={isTeacher ? 'teacher' : 'leader'}
          records={records}
          weekNumber={weekNumber}
          teamId={effectiveTeam}
          preview={previewMode}
          actingByTeacher={isTeacherActing}
          isWeekLocked={isWeekLocked}
          onEntryState={handlePacketEntryState}
          busyEntry={isSubmitting}
          ruleReady={!!weekRule.config}
          onPacketsStatus={setSubmittedPacketCount}
          onToast={onToast}
        />
      ) : (
        <>
      {isTeacherActing && !previewMode && (
        <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-sm font-semibold text-teal-900">
          GVCN đang thao tác thay Tổ trưởng Tổ {effectiveTeam} — dữ liệu ghi nhận và phiếu tổng hợp tuần sẽ được lưu thật lên máy chủ.
        </div>
      )}
      {previewMode && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">GVCN xem trước Tổ trưởng — chỉ mô phỏng, không gửi hoặc hủy phiếu thật.</div>}
      {!maySaveDetail && <p className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">Đang xác minh phiếu tuần hoặc phiếu đã gửi. Chỉ bổ sung chi tiết sau khi phiếu được trả lại.</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEntryMode('table')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === 'table'
                ? 'bg-[#0C9BA6] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Nhập theo Bảng cả Tổ (Nhanh)
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('single')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              entryMode === 'single'
                ? 'bg-[#0C9BA6] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Nhập lẻ từng học sinh (Chi tiết)
          </button>
        </div>
        <span className="text-xs text-slate-500 px-2">
          Sĩ số Tổ {effectiveTeam}: <strong>{teamStudents.length} HS</strong>
        </span>
      </div>

      {entryMode === 'table' ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Phạm vi Tổ</span>
              <select
                disabled={!isTeacher}
                value={effectiveTeam}
                onChange={(e) => {
                  if (isTeacher) setSelectedTeam(Number(e.target.value) || 1);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-[#102744] disabled:bg-slate-100"
              >
                {[1, 2, 3, 4].map((t) => (
                  <option key={t} value={t}>Tổ {t}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Tuần thi đua</span>
              <select
                value={weekNumber}
                onChange={(e) => setWeekNumber(parseWeekNumber(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
              >
                {ALL_WEEKS.map((w) => {
                  const rng = getSchoolWeekDateRange(w, workspaceId, classConfig.schoolYear);
                  return (
                    <option key={w} value={w}>
                      Tuần {w} ({rng.label})
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Ngày ghi nhận</span>
              <input
                type="date"
                value={eventDate}
                min={weekRange.startDate}
                max={weekRange.endDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex flex-wrap items-center gap-1 pt-1">
                {weekRange.days.map((d) => (
                  <button
                    key={d.dateStr}
                    type="button"
                    onClick={() => setEventDate(d.dateStr)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      eventDate === d.dateStr
                        ? 'bg-[#0C9BA6] text-white border-[#0C9BA6]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {d.shortLabel}
                  </button>
                ))}
              </div>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Môn / Tiết / Buổi (tùy chọn)</span>
              <input
                type="text"
                value={subjectOrPeriod}
                onChange={(e) => setSubjectOrPeriod(e.target.value)}
                placeholder="VD: Tổng hợp cả tuần..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
          </div>

          {!weekRule.config ? (
            <p className="text-xs text-rose-700" role="alert">{weekRule.error} Chưa thể gửi ghi nhận.</p>
          ) : (
            <>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                      <th className="py-2.5 px-2.5 w-10 text-center">STT</th>
                      <th className="py-2.5 px-2.5 min-w-[160px]">Học sinh</th>
                      <th className="py-2.5 px-2.5 min-w-[230px]">Vi phạm / Vắng có phép (ngăn cách dấu phẩy)</th>
                      <th className="py-2.5 px-2.5 w-32 text-center">Phát biểu (lượt)</th>
                      <th className="py-2.5 px-2.5 min-w-[170px]">Việc làm tốt / Ghi chú</th>
                      <th className="py-2.5 px-2.5 w-24 text-right">Tạm tính</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teamStudents.map((st, idx) => {
                      const row = batchRows[st.id] || { violationText: '', speakingTurns: 0, bonusText: '' };
                      const parsedItems = row.violationText.trim()
                        ? parseAndClassifyViolationText(row.violationText, weekRule.config!)
                        : [];
                      const violationDelta = parsedItems.reduce(
                        (sum, it) => sum + (it.eventType === 'excused_absence' ? 0 : it.configuredPoint),
                        0
                      );
                      const speakDelta = config.speakingPoints > 0 ? row.speakingTurns * config.speakingPoints : 0;
                      const netDelta = violationDelta + speakDelta;
                      const rowErr = batchRowErrors[st.id];
                      return (
                        <tr key={st.id} className={rowErr ? 'bg-rose-50/70' : 'hover:bg-slate-50/70'}>
                          <td className="py-2 px-2.5 text-center font-semibold text-slate-500">
                            {st.rosterOrder ?? idx + 1}
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="font-bold text-[#102744]">{st.fullName}</div>
                            <div className="text-[11px] text-slate-400">{st.code}</div>
                            {rowErr && <div className="text-[11px] text-rose-700 font-semibold mt-0.5">{rowErr}</div>}
                          </td>
                          <td className="py-2 px-2.5">
                            <input
                              type="text"
                              disabled={batchSubmitting}
                              value={row.violationText}
                              onChange={(e) => updateBatchRow(st.id, { violationText: e.target.value })}
                              placeholder="VD: đi muộn, vắng có phép..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:border-[#0C9BA6] focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={batchSubmitting || config.speakingPoints === 0 || row.speakingTurns <= 0}
                                onClick={() => updateBatchRow(st.id, { speakingTurns: Math.max(0, row.speakingTurns - 1) })}
                                className="w-6 h-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={MAX_SPEAKING_TURNS_PER_SUBMISSION}
                                disabled={batchSubmitting || config.speakingPoints === 0}
                                value={row.speakingTurns}
                                onChange={(e) =>
                                  updateBatchRow(st.id, {
                                    speakingTurns: Math.max(0, Math.min(MAX_SPEAKING_TURNS_PER_SUBMISSION, Math.floor(Number(e.target.value) || 0))),
                                  })
                                }
                                className="w-12 text-center py-1 rounded border border-slate-300 text-xs font-bold disabled:bg-slate-100"
                              />
                              <button
                                type="button"
                                disabled={batchSubmitting || config.speakingPoints === 0 || row.speakingTurns >= MAX_SPEAKING_TURNS_PER_SUBMISSION}
                                onClick={() => updateBatchRow(st.id, { speakingTurns: Math.min(MAX_SPEAKING_TURNS_PER_SUBMISSION, row.speakingTurns + 1) })}
                                className="w-6 h-6 rounded border border-slate-300 bg-white font-bold text-slate-700 disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-2.5">
                            <input
                              type="text"
                              disabled={batchSubmitting}
                              value={row.bonusText}
                              onChange={(e) => updateBatchRow(st.id, { bonusText: e.target.value })}
                              placeholder="Việc tốt (GVCN duyệt điểm)..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:border-[#0C9BA6] focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right font-extrabold">
                            <span
                              className={
                                netDelta > 0
                                  ? 'text-emerald-700'
                                  : netDelta < 0
                                    ? 'text-rose-700'
                                    : 'text-slate-400'
                              }
                            >
                              {netDelta === 0 ? '0đ' : formatFlexiblePoint(netDelta)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <input
                  type="text"
                  value={generalNote}
                  onChange={(e) => setGeneralNote(e.target.value)}
                  placeholder="Ghi chú chung của bảng tổ gửi GVCN (tùy chọn)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={batchSubmitting || batchFilledCount === 0}
                    onClick={() => { setBatchRows({}); setBatchRowErrors({}); }}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-40"
                  >
                    Xóa nháp bảng
                  </button>
                  <button
                    type="button"
                    disabled={!maySaveDetail || batchSubmitting || batchFilledCount === 0}
                    onClick={() => void handleBatchSubmit()}
                    className="px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {batchSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>
                      {batchSubmitting
                        ? batchProgress || 'Đang lưu...'
                        : isTeacherActing
                          ? `Lưu bảng Tổ ${effectiveTeam} (${batchFilledCount} HS • GVCN thay mặt)`
                          : `Lưu bảng Tổ ${effectiveTeam} (${batchFilledCount} HS)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamSubTab('packets')}
                    className="px-3.5 py-2 rounded-xl bg-[#102744] hover:bg-slate-800 text-white text-xs font-bold"
                  >
                    Gửi phiếu chốt tuần →
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Phạm vi Tổ</span>
            <select
              disabled={!isTeacher}
              value={effectiveTeam}
              onChange={(e) => {
                if (isTeacher) {
                  setSelectedTeam(Number(e.target.value) || 1);
                }
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-[#102744] disabled:bg-slate-100 disabled:opacity-95 disabled:cursor-not-allowed"
            >
              {[1, 2, 3, 4].map((t) => (
                <option key={t} value={t}>
                  Tổ {t}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700 lg:col-span-2">
            <span>Học sinh (chỉ hiển thị thành viên Tổ {effectiveTeam})</span>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900"
            >
              {teamStudents.length === 0 ? (
                <option value="">Chưa có học sinh trong Tổ {effectiveTeam}</option>
              ) : (
                teamStudents.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.code})
                  </option>
                ))
              )}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Tuần thi đua</span>
            <select
              value={weekNumber}
              onChange={(e) => setWeekNumber(parseWeekNumber(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
            >
              {ALL_WEEKS.map((w) => {
                const rng = getSchoolWeekDateRange(w, workspaceId, classConfig.schoolYear);
                return (
                  <option key={w} value={w}>
                    Tuần {w} ({rng.label})
                  </option>
                );
              })}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-slate-700">
            <span>Ngày ghi nhận</span>
            <input
              type="date"
              value={eventDate}
              min={weekRange.startDate}
              max={weekRange.endDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex flex-wrap items-center gap-1 pt-1">
              {weekRange.days.map((d) => (
                <button
                  key={d.dateStr}
                  type="button"
                  onClick={() => setEventDate(d.dateStr)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    eventDate === d.dateStr
                      ? 'bg-[#0C9BA6] text-white border-[#0C9BA6]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {d.shortLabel}
                </button>
              ))}
            </div>
          </label>
        </div>

        {!weekRule.config ? <p className="text-xs text-rose-700" role="alert">{weekRule.error} Chưa thể gửi ghi nhận.</p> : <>
        <label className="block space-y-1 text-xs font-semibold text-slate-700">
          <span>Môn học / Tiết học / Buổi (tùy chọn)</span>
          <input
            type="text"
            value={subjectOrPeriod}
            onChange={(e) => setSubjectOrPeriod(e.target.value)}
            placeholder="Ví dụ: Tiết 1 - Toán, Sáng Thứ 2, Giờ truy bài..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </label>

        {/* Ô nhập nhiều lượt vi phạm & chuyên cần */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-[#102744]">
              A. Ghi nhận vi phạm / chuyên cần (nhập nhiều nội dung ngăn cách bằng dấu phẩy, chấm phẩy hoặc xuống dòng)
            </label>
            <span className="text-[11px] text-slate-500">
              VD: <code className="bg-slate-100 px-1.5 py-0.5 rounded">đi muộn, không làm bài tập, vắng có phép, nói chuyện riêng</code>
            </span>
          </div>
          <textarea
            rows={3}
            value={rawViolationText}
            onChange={(e) => setRawViolationText(e.target.value)}
            placeholder="Nhập các hành vi hoặc vắng có phép... Ví dụ: Đi học muộn, vắng có phép, không học bài"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
          />

          {/* Bảng xem trước phân loại trực quan */}
          {previewRows.length > 0 && (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="bg-slate-100 px-3.5 py-2 text-xs font-bold text-[#102744] flex items-center justify-between">
                <span>Bảng xem trước phân loại tự động ({previewRows.length} mục) — Có thể sửa/xóa trước khi gửi</span>
                <span className="text-[11px] font-medium text-slate-600">
                  Vắng có phép luôn hiển thị 0 điểm và tách khỏi vi phạm
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                      <th className="py-2 px-3 w-10">STT</th>
                      <th className="py-2 px-3">Nội dung gốc (có thể sửa)</th>
                      <th className="py-2 px-3">Chuẩn hóa</th>
                      <th className="py-2 px-3">Phân loại</th>
                      <th className="py-2 px-3 text-right">Điểm trừ</th>
                      <th className="py-2 px-3">Trạng thái</th>
                      <th className="py-2 px-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row, idx) => {
                      const isExcused = row.eventType === 'excused_absence';
                      const isSpecial = row.eventType === 'special_violation';
                      const isDup = row.attendanceDuplicateStatus === 'exact_duplicate';
                      const isReconcile = row.attendanceDuplicateStatus === 'needs_reconciliation';
                      return (
                        <tr
                          key={row.tempId}
                          className={
                            isDup
                              ? 'bg-slate-100/80 text-slate-500'
                              : isExcused
                                ? 'bg-sky-50/60'
                                : isSpecial
                                  ? 'bg-rose-50/50'
                                  : row.needsConfirmation
                                    ? 'bg-orange-50/50'
                                    : ''
                          }
                        >
                          <td className="py-2 px-3 font-bold">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={row.originalContent}
                              onChange={(e) => handleRowContentChange(row.tempId, e.target.value)}
                              className="w-full min-w-[160px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-900"
                            />
                            {row.attendanceDuplicateNote && (
                              <div className={`mt-1 text-[11px] font-medium ${isDup ? 'text-slate-600' : 'text-amber-800'}`}>
                                {row.attendanceDuplicateNote}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{row.normalizedContent}</td>
                          <td className="py-2 px-3">
                            <div className="space-y-1">
                              <select
                                value={row.eventType}
                                onChange={(e) =>
                                  handleRowEventTypeChange(
                                    row.tempId,
                                    e.target.value as 'common_violation' | 'special_violation' | 'excused_absence'
                                  )
                                }
                                className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                              >
                                <option value="common_violation">Vi phạm thông thường</option>
                                <option value="special_violation">Vi phạm đặc biệt</option>
                                <option value="excused_absence">Vắng có phép – không trừ điểm</option>
                              </select>
                              <div className="text-[11px] text-slate-600 font-medium">{row.categoryName}</div>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-bold whitespace-nowrap">
                            {isExcused ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300">
                                <CalendarCheck2 className="w-3 h-3" />
                                <span>0đ (Không trừ)</span>
                              </span>
                            ) : row.needsConfirmation && row.configuredPoint === 0 ? (
                              <span className="text-orange-700">0đ (Chờ xác minh)</span>
                            ) : (
                              <span className={isSpecial ? 'text-rose-700' : 'text-amber-700'}>
                                -{row.configuredPoint}đ
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            {isDup ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold">
                                Trùng điểm danh (Tự bỏ qua)
                              </span>
                            ) : isExcused ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-200 font-bold">
                                <CalendarCheck2 className="w-3 h-3" />
                                <span>{isReconcile ? 'Vắng CP • Cần đối chiếu' : 'Vắng có phép – không trừ điểm'}</span>
                              </span>
                            ) : isSpecial ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 font-bold">
                                <ShieldAlert className="w-3 h-3" />
                                <span>Đặc biệt • GVCN xác minh</span>
                              </span>
                            ) : row.needsConfirmation ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-300 font-bold">
                                <HelpCircle className="w-3 h-3" />
                                <span>Cần xác nhận</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Chờ duyệt</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemovePreviewRow(row.tempId)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              title="Xóa dòng này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Phát biểu & Đề xuất việc làm tốt */}
        <div className={`grid grid-cols-1 ${speakingEntry.enabled ? 'md:grid-cols-2' : ''} gap-4 pt-2 border-t border-slate-200`}>
          {speakingEntry.enabled && <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-900">B. Tổng lượt phát biểu trong tuần</span>
              <span className="text-xs font-bold text-emerald-700">
                +{speakingTurns * config.speakingPoints}đ ({speakingTurns} × {config.speakingPoints}đ)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSpeakingTurns((v) => Math.max(0, v - 1))}
                className="w-8 h-8 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-800"
              >
                -
              </button>
              <input
                type="number"
                min={0}
                max={MAX_SPEAKING_TURNS_PER_SUBMISSION}
                step={1}
                value={speakingTurns}
                onChange={(e) => setSpeakingTurns(Number(e.target.value))}
                className="w-20 px-2 py-1.5 rounded-lg border border-emerald-300 bg-white text-center font-bold text-sm"
              />
              <button
                type="button"
                disabled={speakingTurns >= MAX_SPEAKING_TURNS_PER_SUBMISSION}
                onClick={() => setSpeakingTurns((v) => v < MAX_SPEAKING_TURNS_PER_SUBMISSION ? v + 1 : v)}
                className="w-8 h-8 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-800"
              >
                +
              </button>
              <input
                type="text"
                value={speakingNote}
                onChange={(e) => setSpeakingNote(e.target.value)}
                placeholder="Ghi chú (tùy chọn)..."
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs"
              />
            </div>
            <p className="text-[11px] text-emerald-800">Nhập tổng lượt chưa gửi của tuần; kiểm tra bản ghi đã gửi để không cộng trùng. Tối đa {MAX_SPEAKING_TURNS_PER_SUBMISSION} lượt mỗi lần gửi theo giới hạn API.</p>
          </div>}

          <div className="p-4 rounded-xl bg-teal-50/50 border border-teal-200 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-950">C. Đề xuất Điểm cộng khác / Việc làm tốt</span>
              <span className="text-[11px] text-teal-700 font-semibold">GVCN sẽ nhập điểm khi duyệt</span>
            </div>
            <select
              value={bonusCategoryId}
              onChange={(e) => setBonusCategoryId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-teal-200 bg-white text-xs"
            >
              <option value="">-- Chọn nhóm việc làm tốt --</option>
              {config.otherBonusCatalog
                .filter((b) => b.active)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={bonusDescription}
              onChange={(e) => setBonusDescription(e.target.value)}
              placeholder="Mô tả cụ thể việc làm tốt (không tự nhập điểm)..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-teal-200 bg-white text-xs"
            />
          </div>
        </div>

        {submitErrorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800 font-medium flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{submitErrorMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
          <input
            type="text"
            value={generalNote}
            onChange={(e) => setGeneralNote(e.target.value)}
            placeholder="Ghi chú chung của Tổ trưởng gửi GVCN (tùy chọn)..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
          />
          <button
            type="submit"
            disabled={!maySaveDetail || isSubmitting || !activeStudent || !weekRule.config || classifiedRule !== weekRule.config || classifiedWeek !== weekNumber}
            className="px-5 py-2.5 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 disabled:opacity-50"
          >
            {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isSubmitting ? 'Đang gửi...' : previewMode ? 'Gửi thử (không ghi dữ liệu)' : isTeacherActing ? `Lưu ghi nhận (GVCN thay Tổ ${effectiveTeam})` : 'Lưu ghi nhận chi tiết'}</span>
          </button>
        </div>
        </>}
      </form>
      )}

      {!isTeacher && <TeamWeeklyPacketPanel ownerUid={ownerUid} workspaceId={workspaceId} academicYearId={classConfig.schoolYear} role="leader" records={records} weekNumber={weekNumber} teamId={effectiveTeam} preview={previewMode} actingByTeacher={isTeacherActing} isWeekLocked={isWeekLocked} onEntryState={handlePacketEntryState} busyEntry={isSubmitting || batchSubmitting} ruleReady={!!weekRule.config} onToast={onToast}/>}
      {/* Danh sách đã gửi của tổ trong tuần */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-sm text-[#102744]">
          Bản ghi đã gửi của Tổ {effectiveTeam} — Tuần {weekNumber} ({recentTeamRecords.length})
        </h3>
        {recentTeamRecords.length === 0 ? (
          <div className="text-xs text-slate-500 py-6 text-center">
            Chưa có bản ghi thi đua linh hoạt nào cho Tổ {effectiveTeam} trong Tuần {weekNumber}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3">Ngày</th>
                  <th className="py-2 pr-3">Học sinh</th>
                  <th className="py-2 pr-3">Loại</th>
                  <th className="py-2 pr-3">Nội dung gốc</th>
                  <th className="py-2 pr-3 text-right">Điểm</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                  <th className="py-2 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTeamRecords.map((rec) => {
                  const stMeta = getFlexibleStatusMeta(rec.status);
                  const canCancel =
                    !previewMode && maySaveDetail && onCancelOwnRecord &&
                    (rec.status === 'pending' || rec.status === 'needs_confirmation' || rec.status === 'needs_revision');
                  return (
                    <tr key={rec.id}>
                      <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{rec.eventDate}</td>
                      <td className="py-2 pr-3 font-bold text-slate-900">{rec.studentName}</td>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold ${
                            rec.eventType === 'excused_absence'
                              ? 'bg-sky-50 text-sky-800 border-sky-200'
                              : rec.eventType === 'special_violation'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : rec.eventType === 'common_violation'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {getFlexibleEventTypeLabel(rec.eventType)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 max-w-xs">
                        <div className="font-medium text-slate-800">{rec.originalContent}</div>
                        {rec.adjustmentReason && (
                          <div className="text-[11px] text-sky-700 mt-0.5">Phản hồi GVCN: {rec.adjustmentReason}</div>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right font-bold whitespace-nowrap">
                        {rec.eventType === 'excused_absence'
                          ? '0đ'
                          : rec.eventType === 'common_violation' || rec.eventType === 'special_violation'
                            ? `-${rec.status === 'approved' ? rec.approvedPoint : rec.configuredPoint}đ`
                            : rec.eventType === 'other_bonus' && rec.status !== 'approved'
                              ? 'GVCN nhập'
                              : `+${rec.status === 'approved' ? rec.approvedPoint : rec.configuredPoint * rec.quantity}đ`}
                      </td>
                      <td className="py-2 pr-3">
                        <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-bold ${stMeta.badgeClass}`}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td className="py-2 text-right">
                        {canCancel && (
                          <button
                            type="button"
                            onClick={() => void onCancelOwnRecord(rec)}
                            className="text-rose-600 hover:underline font-semibold"
                          >
                            Hủy gửi
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}

// ============================================================================
// 3. PANEL KIỂM DUYỆT THI ĐUA LINH HOẠT (6 NHÓM + CHUYỂN ĐỔI KP<->CP + AUDIT LOG)
// ============================================================================

export interface FlexibleModerationPanelProps {
  records: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  auditLogs: FlexibleAuditLogRecord[];
  classConfig: ClassConfig;
  isTeacher: boolean;
  onApproveRecord: (record: FlexibleEmulationRecord, approvedPoint: number, note?: string) => Promise<void>;
  onBulkApproveCommon: (records: FlexibleEmulationRecord[]) => Promise<void>;
  onUpdateRecordDecision: (
    record: FlexibleEmulationRecord,
    decision: 'needs_revision' | 'rejected',
    reason: string
  ) => Promise<void>;
  onConvertAbsence: (
    record: FlexibleEmulationRecord,
    targetType: 'excused_absence' | 'unexcused_absence',
    reason: string
  ) => Promise<void>;
  onReclassifyRecord: (
    record: FlexibleEmulationRecord,
    nextType: 'common_violation' | 'special_violation' | 'excused_absence',
    reason: string
  ) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error') => void;
  isWeekLocked?: (weekNumber: number) => boolean;
}

type ModerationQueueKey =
  | 'all_pending'
  | 'needs_review'
  | 'all_approved';

export function FlexibleModerationPanel({
  records,
  config,
  auditLogs,
  classConfig,
  isTeacher,
  onApproveRecord,
  onBulkApproveCommon,
  onUpdateRecordDecision,
  onConvertAbsence,
  onReclassifyRecord,
  onToast,
  isWeekLocked,
}: FlexibleModerationPanelProps) {
  const [queue, setQueue] = useState<ModerationQueueKey>('all_pending');
  const [moderationSubView, setModerationSubView] = useState<'queue' | 'batch_group'>('queue');
  const [activeSpecialPickerId, setActiveSpecialPickerId] = useState<string | null>(null);
  const [bonusPointInputs, setBonusPointInputs] = useState<Record<string, string>>({});
  const [specialVerifiedMap, setSpecialVerifiedMap] = useState<Record<string, boolean>>({});
  const [reasonInputs, setReasonInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isBulkBusy, setIsBulkBusy] = useState(false);
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);
  const [showBulkConfirmModal, setShowBulkConfirmModal] = useState(false);
  const [selectedRoutineConfirmationIds, setSelectedRoutineConfirmationIds] = useState<string[]>([]);
  const [showRoutineConfirmModal, setShowRoutineConfirmModal] = useState(false);

  const isWkLockedFn = useMemo(() => isWeekLocked || ((wk: number) => false), [isWeekLocked]);

  const suspectedIds = useMemo(() => {
    const ids = new Set<string>();
    const groups = new Map<string, FlexibleEmulationRecord[]>();
    for (const r of records) {
      const k = r.eventDate;
      const group = groups.get(k) || [];
      for (const other of group) if (isSuspectedDuplicate(r, other)) { ids.add(r.id); ids.add(other.id); }
      group.push(r); groups.set(k, group);
    }
    return ids;
  }, [records]);
  const duplicateReason = 'Nghi trùng sự việc — cần đối chiếu, không duyệt hoặc tính điểm lần hai.';
  const checkDuplicateAwareEligibility = (...args: Parameters<typeof evaluateFlexibleRecordEligibility>) =>
    suspectedIds.has(args[0].id) ? { eligible: false, reason: duplicateReason } : evaluateFlexibleRecordEligibility(...args);
  const checkDuplicateAwareRoutine = (...args: Parameters<typeof evaluateRoutineConfirmationEligibility>) =>
    suspectedIds.has(args[0].id) ? { eligible: false, reason: duplicateReason } : evaluateRoutineConfirmationEligibility(...args);

  const pendingBuckets = useMemo(() => {
    const isPending = (r: FlexibleEmulationRecord) =>
      r.status === 'pending' || r.status === 'needs_confirmation' || r.status === 'needs_revision';

    return {
      common_violation: records.filter(
        (r) => r.eventType === 'common_violation' && r.status === 'pending'
      ),
      special_violation: records.filter(
        (r) => r.eventType === 'special_violation' && isPending(r) && r.status !== 'needs_confirmation'
      ),
      excused_absence: records.filter(
        (r) => r.eventType === 'excused_absence' && isPending(r)
      ),
      speaking: records.filter((r) => r.eventType === 'speaking' && isPending(r)),
      other_bonus: records.filter((r) => r.eventType === 'other_bonus' && isPending(r)),
      needs_confirmation: records.filter((r) => r.status === 'needs_confirmation' || r.status === 'needs_revision'),
      all_approved: records.filter((r) => r.status === 'approved').slice(0, 80),
    };
  }, [records]);

  const routineConfirmationEligibleList = useMemo(() => {
    return pendingBuckets.needs_confirmation.filter(
      (r) => checkDuplicateAwareRoutine(r, isWkLockedFn).eligible
    );
  }, [pendingBuckets.needs_confirmation, isWkLockedFn, suspectedIds]);

  // All eligible pending records across queues checked via unified eligibility function
  const allEligiblePendingRecords = useMemo(() => {
    const allPending = [
      ...pendingBuckets.common_violation,
      ...pendingBuckets.special_violation,
      ...pendingBuckets.excused_absence,
      ...pendingBuckets.speaking,
      ...pendingBuckets.other_bonus,
    ];
    return allPending.filter((r) => {
      const check = checkDuplicateAwareEligibility(r, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
      return check.eligible;
    });
  }, [pendingBuckets, isWkLockedFn, specialVerifiedMap, bonusPointInputs, suspectedIds]);

  const allPendingList = useMemo(() => {
    const list = [
      ...pendingBuckets.needs_confirmation,
      ...pendingBuckets.special_violation,
      ...pendingBuckets.common_violation,
      ...pendingBuckets.excused_absence,
      ...pendingBuckets.speaking,
      ...pendingBuckets.other_bonus,
    ];
    const uniqueMap = new Map<string, FlexibleEmulationRecord>();
    list.forEach((r) => uniqueMap.set(r.id, r));
    const uniqueList = Array.from(uniqueMap.values());
    return uniqueList.sort((a, b) => {
      const score = (r: FlexibleEmulationRecord) => {
        if (r.status === 'needs_confirmation' || r.status === 'needs_revision') return 0;
        if (r.eventType === 'special_violation') return 1;
        return 2;
      };
      return score(a) - score(b);
    });
  }, [pendingBuckets]);

  const safeAutoApproveEligibleList = useMemo(() => {
    const candidates = [
      ...pendingBuckets.common_violation,
      ...pendingBuckets.excused_absence,
      ...pendingBuckets.speaking,
      ...pendingBuckets.other_bonus,
    ];
    return candidates.filter((r) => {
      const check = checkDuplicateAwareEligibility(r, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
      return check.eligible && r.eventType !== 'special_violation' && r.status !== 'needs_confirmation' && r.status !== 'needs_revision';
    });
  }, [pendingBuckets, isWkLockedFn, specialVerifiedMap, bonusPointInputs, suspectedIds]);

  const handleSafeAutoApproveAll = () => {
    const ids = safeAutoApproveEligibleList.map((r) => r.id);
    if (ids.length === 0) {
      onToast('Không có bản ghi thông thường nào đủ điều kiện duyệt nhanh.', 'error');
      return;
    }
    setSelectedRecordIds(ids);
    setShowBulkConfirmModal(true);
  };

  const needsReviewList = useMemo(() => {
    const list = [...pendingBuckets.needs_confirmation, ...pendingBuckets.special_violation];
    const uniqueMap = new Map<string, FlexibleEmulationRecord>();
    list.forEach((r) => uniqueMap.set(r.id, r));
    return Array.from(uniqueMap.values());
  }, [pendingBuckets]);

  const queueTabs: { key: ModerationQueueKey; label: string; count: number; color: string }[] = [
    { key: 'all_pending', label: 'Chờ duyệt', count: allPendingList.length, color: 'teal' },
    { key: 'needs_review', label: 'Cần xem kỹ', count: needsReviewList.length, color: 'orange' },
    { key: 'all_approved', label: 'Đã duyệt gần đây', count: pendingBuckets.all_approved.length, color: 'slate' },
  ];

  const activeList = queue === 'all_pending' ? allPendingList : queue === 'needs_review' ? needsReviewList : pendingBuckets.all_approved;

  const getRecordTypeBadge = (r: FlexibleEmulationRecord) => {
    if (r.eventType === 'special_violation') return <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[11px] font-bold">Vi phạm đặc biệt</span>;
    if (r.eventType === 'excused_absence') return <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[11px] font-bold">Vắng CP (0đ)</span>;
    if (r.eventType === 'speaking') return <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">Phát biểu</span>;
    if (r.eventType === 'other_bonus') return <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 text-[11px] font-bold">Điểm cộng</span>;
    if (r.status === 'needs_confirmation' || r.status === 'needs_revision') return <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[11px] font-bold">Cần xác nhận</span>;
    return <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold">Vi phạm thường</span>;
  };
  const teamWeekGroups = useMemo(() => groupPendingTeamWeeks(records), [records]);

  const eligibleActiveList = useMemo(() => {
    return activeList.filter(
      (r) => checkDuplicateAwareEligibility(r, isWkLockedFn, specialVerifiedMap, bonusPointInputs).eligible
    );
  }, [activeList, isWkLockedFn, specialVerifiedMap, bonusPointInputs, suspectedIds]);

  const handleToggleSelectAllQueue = (checked: boolean) => {
    if (checked) {
      const eligibleIds = eligibleActiveList.map((r) => r.id);
      setSelectedRecordIds((prev) => Array.from(new Set([...prev, ...eligibleIds])));
    } else {
      const activeIds = new Set(activeList.map((r) => r.id));
      setSelectedRecordIds((prev) => prev.filter((id) => !activeIds.has(id)));
    }
  };

  const handleToggleSelectRecord = (id: string, checked: boolean) => {
    if (checked) {
      const rec = records.find((r) => r.id === id);
      if (rec) {
        const check = checkDuplicateAwareEligibility(rec, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
        if (!check.eligible) {
          onToast(check.reason || 'Bản ghi không đủ điều kiện chọn.', 'error');
          return;
        }
      }
      setSelectedRecordIds((prev) => Array.from(new Set([...prev, id])));
    } else {
      setSelectedRecordIds((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleToggleSelectAllRoutine = (checked: boolean) => {
    if (checked) {
      const ids = routineConfirmationEligibleList.map((r) => r.id);
      setSelectedRoutineConfirmationIds((prev) => Array.from(new Set([...prev, ...ids])));
    } else {
      const activeIds = new Set(routineConfirmationEligibleList.map((r) => r.id));
      setSelectedRoutineConfirmationIds((prev) => prev.filter((id) => !activeIds.has(id)));
    }
  };

  const handleToggleSelectRoutineRecord = (id: string, checked: boolean) => {
    if (checked) {
      const rec = records.find((r) => r.id === id);
      if (rec) {
        const check = checkDuplicateAwareRoutine(rec, isWkLockedFn);
        if (!check.eligible) {
          onToast(check.reason || 'Bản ghi không đủ điều kiện xác nhận lỗi thường.', 'error');
          return;
        }
      }
      setSelectedRoutineConfirmationIds((prev) => Array.from(new Set([...prev, id])));
    } else {
      setSelectedRoutineConfirmationIds((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleBulkApproveSelected = async () => {
    if (selectedRecordIds.length === 0) {
      onToast('Vui lòng chọn ít nhất một bản ghi hợp lệ để duyệt.', 'error');
      return;
    }
    setShowBulkConfirmModal(true);
  };

  const handleBulkApproveAllEligible = async () => {
    const eligibleIds = allEligiblePendingRecords.map((r) => r.id);
    if (eligibleIds.length === 0) {
      onToast('Không có bản ghi nào đủ điều kiện duyệt hàng loạt.', 'error');
      return;
    }
    setSelectedRecordIds(eligibleIds);
    setShowBulkConfirmModal(true);
  };

  const executeBulkApprove = async () => {
    const recordsToProcess = records.filter((r) => selectedRecordIds.includes(r.id) && r.status !== 'approved');
    if (recordsToProcess.length === 0) {
      onToast('Không có bản ghi hợp lệ nào để duyệt.', 'error');
      setShowBulkConfirmModal(false);
      return;
    }

    setIsBulkBusy(true);
    console.info('FLEX_BATCH_APPROVAL_START', { count: recordsToProcess.length });
    let successCount = 0;
    let skippedCount = 0;
    let failCount = 0;
    const failureReasons: string[] = [];

    for (const rec of recordsToProcess) {
      const eligibility = checkDuplicateAwareEligibility(rec, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
      if (!eligibility.eligible) {
        skippedCount++;
        continue;
      }
      try {
        let pts = 0;
        if (rec.eventType === 'excused_absence') {
          pts = 0;
        } else if (rec.eventType === 'other_bonus') {
          pts = Number(bonusPointInputs[rec.id] || rec.approvedPoint || 0);
          if (pts <= 0) pts = Number(rec.configuredPoint) || 0;
        } else {
          pts = Math.max(0, Number(rec.configuredPoint) * Math.max(1, Number(rec.quantity) || 1));
        }
        await onApproveRecord(rec, pts, 'Phê duyệt hàng loạt 360');
        successCount++;
      } catch (err) {
        failCount++;
        const errMsg = err instanceof Error ? err.message : 'Lỗi không xác định';
        failureReasons.push(`${rec.studentName}: ${errMsg}`);
        console.warn('FLEX_BATCH_APPROVAL_ERROR_ITEM', rec.id, err);
      }
    }

    setIsBulkBusy(false);
    setShowBulkConfirmModal(false);
    setSelectedRecordIds([]);
    console.info('FLEX_BATCH_APPROVAL_SUCCESS', { successCount, skippedCount, failCount });
    if (successCount > 0) {
      onToast(
        `Đã duyệt thành công ${successCount} bản ghi thi đua linh hoạt.` +
          `${skippedCount > 0 ? ` Bỏ qua ${skippedCount}` : ''}` +
          `${failCount > 0 ? ` Lỗi ${failCount}` : ''}`
      );
    } else {
      onToast(
        `Không có bản ghi nào được duyệt thành công.` +
          `${skippedCount > 0 ? ` Bỏ qua ${skippedCount}` : ''}` +
          `${failCount > 0 ? ` Lỗi: ${failureReasons[0] || 'Không rõ'}` : ''}`,
        'error'
      );
    }
  };

  const handleBulkApproveRoutineFromConfirmation = async () => {
    const recordsToProcess = records.filter(
      (r) => selectedRoutineConfirmationIds.includes(r.id) && (r.status === 'needs_confirmation' || r.status === 'needs_revision')
    );
    if (recordsToProcess.length === 0) {
      onToast('Vui lòng chọn ít nhất một bản ghi lỗi thường cần xác nhận.', 'error');
      setShowRoutineConfirmModal(false);
      return;
    }

    setIsBulkBusy(true);
    let successCount = 0;
    let skippedCount = 0;
    let failCount = 0;
    const failureReasons: string[] = [];

    for (const rec of recordsToProcess) {
      const check = checkDuplicateAwareRoutine(rec, isWkLockedFn);
      if (!check.eligible) {
        skippedCount++;
        continue;
      }
      try {
        const pts = Number(config.commonViolationPoints) || 10;
        await onReclassifyRecord(
          rec,
          'common_violation',
          `GVCN xác nhận và duyệt hàng loạt nhóm cần xác nhận thành vi phạm thường (-${pts}đ).`
        );
        successCount++;
      } catch (err) {
        failCount++;
        const errMsg = err instanceof Error ? err.message : 'Lỗi xử lý';
        failureReasons.push(`${rec.studentName}: ${errMsg}`);
        console.warn('FLEX_BATCH_ROUTINE_ERROR', rec.id, err);
      }
    }

    setIsBulkBusy(false);
    setShowRoutineConfirmModal(false);
    setSelectedRoutineConfirmationIds([]);
    if (successCount > 0) {
      onToast(
        `Đã xác nhận và duyệt thành công ${successCount} bản ghi thành vi phạm thường!` +
          `${skippedCount > 0 ? ` Bỏ qua ${skippedCount}` : ''}` +
          `${failCount > 0 ? ` Lỗi ${failCount}` : ''}`
      );
    } else {
      onToast(
        `Không có bản ghi nào được duyệt thành công.` +
          `${skippedCount > 0 ? ` Bỏ qua ${skippedCount}` : ''}` +
          `${failCount > 0 ? ` Lỗi: ${failureReasons[0] || 'Không rõ'}` : ''}`,
        'error'
      );
    }
  };

  const handleApproveSingle = async (rec: FlexibleEmulationRecord) => {
    if (!isTeacher) return;
    const check = checkDuplicateAwareEligibility(rec, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
    if (!check.eligible) {
      onToast(check.reason || 'Bản ghi không đủ điều kiện duyệt.', 'error');
      return;
    }

    let pts = 0;
    if (rec.eventType === 'excused_absence') {
      pts = 0; // Khóa cứng 0 điểm
    } else if (rec.eventType === 'other_bonus') {
      const parsed = Number(bonusPointInputs[rec.id]);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        onToast('Vui lòng nhập mức điểm cộng hợp lệ (> 0) trước khi duyệt đề xuất điểm cộng khác.', 'error');
        return;
      }
      pts = parsed;
    } else {
      pts = Math.max(0, Number(rec.configuredPoint) * Math.max(1, Number(rec.quantity) || 1));
    }

    setBusyId(rec.id);
    try {
      await onApproveRecord(rec, pts, reasonInputs[rec.id]?.trim());
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 2 nút chuyển chế độ gọn trên cùng một thanh tiêu đề */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setModerationSubView('queue')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors ${
            moderationSubView === 'queue' ? 'bg-[#102744] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          Danh sách chờ duyệt ({allPendingList.length})
        </button>
        {isTeacher && (
          <button
            type="button"
            onClick={() => setModerationSubView('batch_group')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors ${
              moderationSubView === 'batch_group' ? 'bg-[#102744] text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Duyệt gộp theo tổ và tuần ({teamWeekGroups.length})
          </button>
        )}
      </div>

      {moderationSubView === 'batch_group' && isTeacher ? (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3">
          <h3 className="font-bold text-[#102744]">Duyệt gộp theo tổ và tuần</h3>
          <p className="text-xs text-slate-600">GVCN xem trực tiếp tất cả bản ghi đã gửi. Nhóm này là cách hiển thị gọn, chưa phải phiếu chốt tuần; kiểm tra chống trùng và quyền duyệt từng bản ghi vẫn được giữ nguyên.</p>
          {teamWeekGroups.length===0?<p className="text-sm">Không có bản ghi chờ xử lý.</p>:teamWeekGroups.map(group=>{
            const eligible=group.records.filter(r=>checkDuplicateAwareEligibility(r,isWkLockedFn,specialVerifiedMap,bonusPointInputs).eligible);
            return <details key={group.key} className="border rounded-xl p-3">
              <summary className="cursor-pointer font-bold text-sm">Tuần {group.weekNumber} – Tổ {group.teamId}: {group.records.length} bản ghi · {eligible.length} đủ điều kiện</summary>
              <div className="mt-3 space-y-1 max-h-80 overflow-y-auto">{group.records.map(r=><div key={r.id} className="text-xs border-b pb-2"><strong>{r.studentName}</strong> · {r.categoryName} × {r.quantity}<div>{checkDuplicateAwareEligibility(r,isWkLockedFn,specialVerifiedMap,bonusPointInputs).eligible?'Đủ điều kiện duyệt':checkDuplicateAwareEligibility(r,isWkLockedFn,specialVerifiedMap,bonusPointInputs).reason||'Cần xử lý riêng'}</div></div>)}</div>
              <button disabled={isBulkBusy||eligible.length===0} type="button" className="mt-3 rounded-lg px-3 py-2 bg-teal-700 text-white text-xs font-bold disabled:opacity-50" onClick={()=>{setSelectedRecordIds(eligible.map(r=>r.id));setShowBulkConfirmModal(true);}}>Xem và duyệt {eligible.length} bản ghi đủ điều kiện</button>
            </details>
          })}
        </section>
      ) : (
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        {isTeacher && safeAutoApproveEligibleList.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-teal-50 border border-teal-200 rounded-2xl mb-3">
            <div className="text-xs text-teal-900">
              Có <strong>{safeAutoApproveEligibleList.length}</strong> bản ghi thông thường đủ điều kiện duyệt nhanh (an toàn 2 tầng: tự động loại trừ vi phạm đặc biệt và mục cần xác nhận thủ công).
            </div>
            <button
              type="button"
              disabled={isBulkBusy}
              onClick={handleSafeAutoApproveAll}
              className="px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Duyệt nhanh bản ghi hợp lệ ({safeAutoApproveEligibleList.length})</span>
            </button>
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#102744] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#0C9BA6]" />
              <span>Kiểm duyệt Thi đua Linh hoạt 360</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Điểm chính thức chỉ cập nhật sau khi GVCN phê duyệt. <strong>Vắng có phép</strong> luôn khóa 0 điểm và cho phép chuyển đổi qua lại với{' '}
              <strong>Vắng không phép</strong> kèm lịch sử kiểm duyệt.
            </p>
          </div>
          {/* Bulk Action Bar for all eligible records across queues */}
          {isTeacher && queue !== 'all_approved' && activeList.length > 0 && (
            <div className="w-full flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-2xl mt-3">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={eligibleActiveList.length === 0}
                    checked={
                      eligibleActiveList.length > 0 &&
                      eligibleActiveList.every((r) => selectedRecordIds.includes(r.id))
                    }
                    onChange={(e) => handleToggleSelectAllQueue(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 disabled:opacity-30 cursor-pointer"
                  />
                  <span>Chọn tất cả hợp lệ trang này ({eligibleActiveList.length})</span>
                </label>
                <span className="text-xs text-slate-500">Đã chọn: <strong>{selectedRecordIds.length}</strong> bản ghi</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedRecordIds([])}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 text-xs font-bold"
                >
                  Bỏ chọn tất cả
                </button>
                <button
                  type="button"
                  disabled={isBulkBusy || selectedRecordIds.length === 0}
                  onClick={handleBulkApproveSelected}
                  className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>Duyệt các phiếu đã chọn ({selectedRecordIds.length})</span>
                </button>
                <button
                  type="button"
                  disabled={isBulkBusy || allEligiblePendingRecords.length === 0}
                  onClick={handleBulkApproveAllEligible}
                  className="px-4 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Duyệt tất cả phiếu đủ điều kiện ({allEligiblePendingRecords.length})</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6 tab nhóm kiểm duyệt */}
        <div className="flex flex-wrap gap-2">
          {queueTabs.map((t) => {
            const active = queue === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setQueue(t.key)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 ${
                  active
                    ? 'bg-[#102744] text-white border-[#102744]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-800 border border-slate-200'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Danh sách mục cần duyệt */}
        {activeList.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            Không có bản ghi nào trong nhóm này.
          </div>
        ) : (
          <div className="space-y-3">
            {activeList.map((rec) => {
              const stMeta = getFlexibleStatusMeta(rec.status);
              const isExcused = rec.eventType === 'excused_absence';
              const isBusy = busyId === rec.id;
              const eligibility = checkDuplicateAwareEligibility(rec, isWkLockedFn, specialVerifiedMap, bonusPointInputs);
              const routineEligibility = checkDuplicateAwareRoutine(rec, isWkLockedFn);
              const isChecked = selectedRecordIds.includes(rec.id);

              const isAbsenceRelated =
                isExcused ||
                rec.eventType === 'excused_absence' ||
                rec.categoryId?.toLowerCase().includes('absence') ||
                rec.originalContent.toLowerCase().includes('vang') ||
                rec.originalContent.toLowerCase().includes('nghi');

              return (
                <div
                  key={rec.id}
                  className={`p-4 rounded-xl border space-y-3 ${
                    isExcused
                      ? 'bg-sky-50/40 border-sky-200'
                      : rec.eventType === 'special_violation'
                        ? 'bg-rose-50/40 border-rose-200'
                        : 'bg-slate-50/60 border-slate-200'
                  }`}
                >
                  {/* Top section: student info, content, points */}
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1">
                      {isTeacher && queue !== 'all_approved' && (
                        <input
                          type="checkbox"
                          disabled={!eligibility.eligible}
                          checked={isChecked && !suspectedIds.has(rec.id)}
                          onChange={(e) => handleToggleSelectRecord(rec.id, e.target.checked)}
                          className="rounded text-orange-600 focus:ring-orange-500 w-4 h-4 mt-1 shrink-0 disabled:opacity-30 cursor-pointer"
                          title={eligibility.reason || 'Chọn bản ghi'}
                        />
                      )}
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#102744]">{rec.studentName}</span>
                          {getRecordTypeBadge(rec)}
                          <span className="text-xs text-slate-500">
                            (Tổ {rec.teamId} • Tuần {rec.weekNumber || rec.weekLabel} • {rec.eventDate}
                            {rec.subjectOrPeriod ? ` • ${rec.subjectOrPeriod}` : ''})
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${stMeta.badgeClass}`}>
                            {stMeta.label}
                          </span>
                          {suspectedIds.has(rec.id) && <span className="px-2 py-1 rounded bg-rose-100 text-rose-800 text-xs font-bold">Nghi trùng sự việc</span>}
                          {rec.needsReconciliation && (
                            <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold">
                              Cần đối chiếu điểm danh
                            </span>
                          )}
                          {!eligibility.eligible && rec.status !== 'approved' && (
                            <span className="text-[11px] text-rose-600 font-medium bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                              ⚠️ {eligibility.reason}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-800">
                          <span className="font-semibold text-slate-500">Nội dung gốc: </span>
                          <strong>{rec.originalContent}</strong>
                          <span className="mx-2 text-slate-300">|</span>
                          <span className="font-semibold text-slate-500">Nhóm: </span>
                          <span className="font-bold">{rec.categoryName}</span>
                        </div>
                        {rec.classificationNote && (
                          <div className="text-[11px] text-slate-600">{rec.classificationNote}</div>
                        )}
                        <div className="text-[11px] text-slate-500">
                          Người gửi: <strong>{rec.submittedBy}</strong> ({rec.submittedByRole}) • Lúc {formatDateTimeVi(rec.submittedAtMs)}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {isExcused ? (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-100 border border-sky-300 text-sky-900 text-xs font-bold">
                          <CalendarCheck2 className="w-3.5 h-3.5" />
                          <span>0đ (Khóa không trừ)</span>
                        </div>
                      ) : rec.eventType === 'other_bonus' ? (
                        <div className="text-xs font-bold text-emerald-700">
                          {rec.status === 'approved' ? `+${rec.approvedPoint}đ` : 'Chờ GVCN nhập điểm cộng'}
                        </div>
                      ) : rec.eventType === 'speaking' ? (
                        <div className="text-sm font-extrabold text-emerald-700">
                          +{rec.status === 'approved' ? rec.approvedPoint : rec.configuredPoint * rec.quantity}đ ({rec.quantity} lượt)
                        </div>
                      ) : (
                        <div className={`text-sm font-extrabold ${rec.eventType === 'special_violation' ? 'text-rose-700' : 'text-amber-700'}`}>
                          -{rec.status === 'approved' ? rec.approvedPoint : rec.configuredPoint * rec.quantity}đ
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom action bar: self-wrapping when width is low */}
                  {isTeacher && rec.status !== 'approved' && (
                    <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                      {rec.eventType === 'special_violation' && (
                        <label className="flex items-center gap-1.5 text-xs font-bold text-rose-800 bg-white px-2.5 py-1.5 rounded-lg border border-rose-300 cursor-pointer shadow-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(specialVerifiedMap[rec.id])}
                            onChange={(e) =>
                              setSpecialVerifiedMap((p) => ({ ...p, [rec.id]: e.target.checked }))
                            }
                            className="w-3.5 h-3.5 accent-rose-600"
                          />
                          <span>Đã xác minh sự việc</span>
                        </label>
                      )}

                      {rec.eventType === 'other_bonus' && (
                        <input
                          type="number"
                          min={1}
                          max={500}
                          placeholder="Nhập điểm cộng (+đ)"
                          value={bonusPointInputs[rec.id] || ''}
                          onChange={(e) =>
                            setBonusPointInputs((p) => ({ ...p, [rec.id]: e.target.value }))
                          }
                          className="w-36 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-bold text-emerald-800"
                        />
                      )}

                      <input
                        type="text"
                        placeholder="Ghi chú / lý do điều chỉnh..."
                        value={reasonInputs[rec.id] || ''}
                        onChange={(e) =>
                          setReasonInputs((p) => ({ ...p, [rec.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />

                      <button
                        type="button"
                        disabled={isBusy || suspectedIds.has(rec.id)}
                        onClick={() => void handleApproveSingle(rec)}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50 shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isExcused ? 'Xác nhận Vắng CP (0đ)' : 'Phê duyệt'}</span>
                      </button>

                      {/* Nút xử lý nhanh 1 chạm */}
                      <button
                        type="button"
                        disabled={isBusy || suspectedIds.has(rec.id)}
                        onClick={async () => {
                          setBusyId(rec.id);
                          try {
                            await onApproveRecord(rec, 0, 'Chốt nhanh 1 chạm: Vắng có phép (0đ)');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 text-xs font-bold shadow-xs"
                      >
                        Vắng CP (0đ)
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || suspectedIds.has(rec.id)}
                        onClick={async () => {
                          const pts = Number(config.commonViolationPoints) || 10;
                          setBusyId(rec.id);
                          try {
                            if (rec.eventType === 'excused_absence' || rec.status === 'needs_confirmation' || rec.status === 'needs_revision') {
                              await onReclassifyRecord(rec, 'common_violation', `Chốt nhanh 1 chạm: Vắng không phép (-${pts}đ)`);
                            } else {
                              await onApproveRecord(rec, pts, `Chốt nhanh 1 chạm: Vắng không phép (-${pts}đ)`);
                            }
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold shadow-xs"
                      >
                        Vắng KP (-{config.commonViolationPoints || 10}đ)
                      </button>

                      <div className="relative inline-block">
                        <button
                          type="button"
                          disabled={isBusy || suspectedIds.has(rec.id)}
                          onClick={() => setActiveSpecialPickerId(activeSpecialPickerId === rec.id ? null : rec.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 text-xs font-bold shadow-xs flex items-center gap-1"
                        >
                          <span>VP đặc biệt ▾</span>
                        </button>
                        {activeSpecialPickerId === rec.id && (
                          <div className="absolute left-0 bottom-full mb-1 w-72 bg-white rounded-xl border border-slate-300 shadow-xl p-3 z-30 space-y-2 text-xs">
                            <div className="font-bold text-[#102744]">Chọn mức Vi phạm đặc biệt:</div>
                            <div className="space-y-1 max-h-40 overflow-y-auto">
                              {(config.specialViolations && config.specialViolations.length > 0 ? config.specialViolations : [{ id: 'default_sp', name: 'Vi phạm đặc biệt / Kỷ luật', points: 50 }]).map((sp) => (
                                <button
                                  key={sp.id}
                                  type="button"
                                  onClick={async () => {
                                    setActiveSpecialPickerId(null);
                                    setBusyId(rec.id);
                                    try {
                                      await onReclassifyRecord(
                                        rec,
                                        'special_violation',
                                        reasonInputs[rec.id]?.trim() || `Chốt nhanh VP đặc biệt: ${sp.name} (-${sp.points}đ)`
                                      );
                                      await onApproveRecord(rec, Number(sp.points) || 50, `Phê duyệt nhanh VP đặc biệt: ${sp.name} (-${sp.points}đ)`);
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="w-full text-left p-2 rounded-lg hover:bg-rose-50 border border-slate-100 flex items-center justify-between"
                                >
                                  <span className="font-semibold text-slate-800">{sp.name}</span>
                                  <span className="font-bold text-rose-700">-{sp.points}đ</span>
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveSpecialPickerId(null)}
                              className="w-full py-1 text-center text-slate-500 hover:text-slate-800 text-[11px]"
                            >
                              Đóng
                            </button>
                          </div>
                        )}
                      </div>

                      {isAbsenceRelated && (
                        <button
                          type="button"
                          disabled={isBusy || suspectedIds.has(rec.id)}
                          onClick={async () => {
                            setBusyId(rec.id);
                            try {
                              await onReclassifyRecord(
                                rec,
                                'excused_absence',
                                reasonInputs[rec.id]?.trim() || 'GVCN xác minh học sinh nghỉ có phép (0 điểm).'
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs"
                        >
                          Chuyển Vắng CP (0đ)
                        </button>
                      )}

                      {rec.status === 'needs_confirmation' && (
                        <button
                          type="button"
                          disabled={isBusy || suspectedIds.has(rec.id)}
                          onClick={async () => {
                            setBusyId(rec.id);
                            try {
                              await onReclassifyRecord(
                                rec,
                                'common_violation',
                                reasonInputs[rec.id]?.trim() ||
                                  `GVCN xác minh vi phạm thông thường (-${config.commonViolationPoints}đ).`
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs"
                        >
                          Duyệt lỗi thường (-{config.commonViolationPoints}đ)
                        </button>
                      )}

                      {suspectedIds.has(rec.id) && <button type="button" disabled={isBusy || !reasonInputs[rec.id]?.trim()} onClick={async () => {
                        setBusyId(rec.id);
                        try { await onUpdateRecordDecision(rec, 'rejected', reasonInputs[rec.id].trim()); }
                        finally { setBusyId(null); }
                      }} className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold disabled:opacity-50">Từ chối phiếu trùng (ghi lý do trước)</button>}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          const reason = prompt('Nhập lý do từ chối / trả lại chỉnh sửa:');
                          if (!reason || !reason.trim()) return;
                          setBusyId(rec.id);
                          try {
                            await onUpdateRecordDecision(rec, 'needs_revision', reason.trim());
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold"
                      >
                        Trả lại sửa
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Nhật ký kiểm duyệt & chuyển đổi */}
      <details className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs group">
        <summary className="font-bold text-sm text-[#102744] flex items-center gap-2 cursor-pointer list-none select-none">
          <History className="w-4 h-4 text-slate-500" />
          <span>Xem Nhật ký kiểm duyệt ({auditLogs.length} bản ghi)</span>
          <span className="text-xs font-normal text-slate-400 ml-auto group-open:rotate-180 transition-transform">▼</span>
        </summary>
        <div className="pt-3 mt-3 border-t border-slate-100 space-y-3">
          {auditLogs.length === 0 ? (
            <div className="text-xs text-slate-500">Chưa có lịch sử kiểm duyệt thi đua linh hoạt.</div>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
              {auditLogs.slice(0, 30).map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-bold text-[#102744]">{log.action}: </span>
                    <span className="text-slate-700">{log.summary}</span>
                    {log.reason && <span className="text-slate-500"> — Lý do: {log.reason}</span>}
                  </div>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    {log.actorEmail} • {formatDateTimeVi(log.timestampMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </details>

      {/* Modal xác nhận duyệt hàng loạt */}
      {showBulkConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-extrabold text-[#102744] flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span>Xác nhận phê duyệt hàng loạt Thi đua linh hoạt 360</span>
              </h3>
              <button type="button" onClick={() => setShowBulkConfirmModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <div>Lớp: <strong>{classConfig.className}</strong> • Năm học: <strong>{classConfig.schoolYear || '2026-2027'}</strong></div>
                <div>Số bản ghi đã chọn: <strong className="text-emerald-700">{selectedRecordIds.length}</strong></div>
                <div>Số bản ghi đủ điều kiện chờ duyệt trong lựa chọn: <strong className="text-[#0C9BA6]">{records.filter(r => selectedRecordIds.includes(r.id) && r.status === 'pending').length}</strong></div>
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                {selectedRecordIds.map(id => {
                  const r = records.find(item => item.id === id);
                  if (!r) return null;
                  const isEligible = r.status === 'pending';
                  return (
                    <div key={r.id} className="p-3 flex items-center justify-between gap-2 hover:bg-slate-50">
                      <div>
                        <div className="font-bold text-[#102744]">{r.studentName} (Tổ {r.teamId})</div>
                        <div className="text-[11px] text-slate-500">{r.weekLabel} • {r.categoryName || r.eventType} • {r.originalContent}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${isEligible ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                        {isEligible ? 'Đủ điều kiện' : `Trạng thái: ${r.status}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-slate-600 italic">
                Lưu ý: Hệ thống sẽ tự động bỏ qua các phiếu không còn ở trạng thái chờ duyệt hoặc chưa đủ xác minh đặc biệt. Vắng có phép được gán 0đ.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t">
              <button
                type="button"
                onClick={() => setShowBulkConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => void executeBulkApprove()}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs disabled:opacity-50 flex items-center gap-2"
              >
                {isBulkBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{isBulkBusy ? 'Đang xử lý...' : 'Xác nhận duyệt hàng loạt'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showRoutineConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-extrabold text-[#102744] flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-amber-600" />
                <span>Xác nhận và duyệt vi phạm thường hàng loạt ({selectedRoutineConfirmationIds.length} bản ghi)</span>
              </h3>
              <button type="button" onClick={() => setShowRoutineConfirmModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
                <p className="font-bold">Quy chế áp dụng:</p>
                <p>Điểm trừ vi phạm thường: <strong>-{config.commonViolationPoints}đ</strong> (theo cấu hình phiên bản hiện hành). Không thay đổi nội dung gốc.</p>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {records
                  .filter((r) => selectedRoutineConfirmationIds.includes(r.id))
                  .map((rec) => (
                    <div key={rec.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#102744]">{rec.studentName} <span className="text-slate-500 font-normal">({rec.weekLabel} • {rec.eventDate})</span></div>
                        <div className="text-slate-700 mt-0.5">Nội dung gốc: <strong>{rec.originalContent}</strong></div>
                      </div>
                      <div className="text-right shrink-0 font-extrabold text-amber-700">
                        -{config.commonViolationPoints}đ
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => setShowRoutineConfirmModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 hover:bg-slate-300 font-bold text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isBulkBusy || selectedRoutineConfirmationIds.length === 0}
                onClick={() => void handleBulkApproveRoutineFromConfirmation()}
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                {isBulkBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{isBulkBusy ? 'Đang xử lý...' : `Xác nhận và Duyệt (${selectedRoutineConfirmationIds.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. BẢNG XẾP HẠNG THI ĐUA 4 TỔ (ĐỦ 15 CỘT + CHỐT/MỞ TUẦN + BIỂU ĐỒ + EXCEL)
// ============================================================================

export interface FlexibleTeamStandingsTabProps {
  students: StudentRecord[];
  records: FlexibleEmulationRecord[];
  verifiedHistory?: FlexibleEmulationConfig[];
  ownerUid: string;
  workspaceId: string;
  teamHistory: FlexibleTeamHistoryRecord[];
  weekSnapshots: FlexibleWeekSnapshot[];
  classConfig: ClassConfig;
  isTeacher: boolean;
  verifiedCloseSources: boolean;
  onLockWeek: (weekNumber: number, completion: FlexibleWeekCompletion) => Promise<void>;
  onReopenWeek: (weekNumber: number, reason: string) => Promise<void>;
  onSelectStudentProfile?: (student: StudentRecord) => void;
}

export function FlexibleTeamStandingsTab({
  students,
  records,
  verifiedHistory,
  ownerUid,
  workspaceId,
  teamHistory,
  weekSnapshots,
  classConfig,
  isTeacher,
  verifiedCloseSources,
  onLockWeek,
  onReopenWeek,
  onSelectStudentProfile,
}: FlexibleTeamStandingsTabProps) {
  const [weekNumber, setWeekNumber] = useState<number>(1);
  const [expandedTeamId, setExpandedTeamId] = useState<number | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [isLocking, setIsLocking] = useState(false);

  const currentSnapshot = useMemo(
    () => weekSnapshots.find((w) => parseWeekNumber(w.weekNumber || w.id) === weekNumber) || null,
    [weekSnapshots, weekNumber]
  );

  const scope = useMemo(() => ({ownerUid, workspaceId, academicYearId: classConfig.schoolYear}), [ownerUid, workspaceId, classConfig.schoolYear]);
  const weekRule = useMemo(() => resolveHistoricalFlexibleWeek(verifiedHistory, weekNumber, scope), [verifiedHistory, weekNumber, scope]);
  const resolvedStandings = useMemo(() => calculateHistoricalFlexibleStandings({
    weekNumber, students, records, teamHistory,
    lockedSnapshot: currentSnapshot?.status === 'locked' ? currentSnapshot : null,
  }, verifiedHistory, scope), [weekNumber, students, records, teamHistory, currentSnapshot, verifiedHistory, scope]);
  // Empty placeholder is never rendered as a score or exported.
  const standings: NonNullable<typeof resolvedStandings> = resolvedStandings || {weekNumber, weekId: buildWeekId(weekNumber), weekLabel: buildWeekLabel(weekNumber), basePoints: 0, rankingMode: 'average', isLocked: false, configVersion: 0, teamStats: [], studentSummaries: {}, pendingTotalCount: 0};

  // Teacher confirms the actual reports received from all four leaders; no inference from zero records.
  const completionCheck = useMemo(() => {
    if (!isTeacher || standings.isLocked) return {key: '', reason: ''};
    if (!verifiedCloseSources) return {key: '', reason: 'Chưa xác minh được dữ liệu máy chủ. Hãy kiểm tra kết nối và tải lại bảng.'};
    if (!resolvedStandings) return {key: '', reason: weekRule.error || 'Chưa có quy chế lịch sử hợp lệ.'};
    try { return {key: buildFlexibleWeekCompletionKey({scope, week: weekNumber, config: weekRule.config, students, records, teamHistory}), reason: ''}; }
    catch (err) { return {key: '', reason: err instanceof Error ? err.message : 'Chưa đủ điều kiện xác nhận 4 tổ.'}; }
  }, [isTeacher, verifiedCloseSources, standings.isLocked, resolvedStandings, scope, weekNumber, weekRule.config, weekRule.error, students, records, teamHistory]);
  const completionKey = completionCheck.key;
  const [completion, setCompletion] = useState<FlexibleWeekCompletion>({key: '', teams: []});
  React.useEffect(() => { setCompletion({key: completionKey, teams: []}); }, [completionKey]);
  const confirmedTeams = completion.key === completionKey && completionKey ? completion.teams : [];
  const allTeamsConfirmed = hasFlexibleWeekCompletion(completion, completionKey);

  const comparisonWeeks = useMemo(() => {
    const wks = new Set<number>([weekNumber]);
    records.forEach(r => { if (Number.isSafeInteger(r.weekNumber) && r.weekNumber >= 1 && r.weekNumber <= 35) wks.add(r.weekNumber); });
    weekSnapshots.forEach(s => { if (Number.isSafeInteger(s.weekNumber) && s.weekNumber >= 1 && s.weekNumber <= 35) wks.add(s.weekNumber); });
    return Array.from(wks).sort((a,b) => a-b).slice(-6).flatMap(wk => {
      const snap = weekSnapshots.find(s => s.weekNumber === wk && s.status === 'locked') || null;
      const computed = calculateHistoricalFlexibleStandings({weekNumber: wk, students, records, teamHistory, lockedSnapshot: snap}, verifiedHistory, scope);
      return computed ? [computed] : [];
    });
  }, [weekNumber, records, weekSnapshots, students, verifiedHistory, scope, teamHistory]);

  const [periodMode, setPeriodMode] = useState<'month' | 'semester_1' | 'semester_2' | 'academic_year'>('academic_year');
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'}).slice(0,7));
  // Do not guess a semester boundary if historic regulations disagree.
  const semesterBoundaries = [...new Set((verifiedHistory || []).map(c => c.semester1EndWeek))];
  const periodBoundary = semesterBoundaries.length === 1 ? semesterBoundaries[0] : undefined;
  const periodReport = useMemo(() => aggregateFlexibleTeamPeriod({snapshots:weekSnapshots, records, scope, mode:periodMode, month:periodMonth, semester1EndWeek:periodBoundary}), [weekSnapshots, records, scope, periodMode, periodMonth, periodBoundary]);
  const periodLabel = periodMode === 'month' ? `Tháng ${periodMonth}` : periodMode === 'semester_1' ? `Học kỳ I (đến tuần ${periodBoundary ?? '—'})` : periodMode === 'semester_2' ? `Học kỳ II (sau tuần ${periodBoundary ?? '—'})` : 'Cả năm học';
  const exportPeriod = () => {
    if (!isTeacher || !periodReport.validFilter) return;
    const monthly = periodMode === 'month';
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(periodReport.rows.map(r => ({'Tổ':`Tổ ${r.teamId}`, ...(monthly ? {'Phiếu đã duyệt':r.recordCount} : {'Tuần có thành viên':r.weeks,'Lượt HS-tuần':r.memberWeeks,'Tổng điểm đã chốt':r.weeks ? r.totalScore : '—','Bình quân HS-tuần':r.averageScore === null ? '—' : Number(r.averageScore.toFixed(2))}), 'Lỗi thường':r.common,'Lỗi đặc biệt':r.special,'Vắng CP':r.excused,'Điểm trừ':r.deduction,'Lượt phát biểu':r.speaking,'Điểm phát biểu':r.speakingPoints,'Điểm cộng khác':r.otherPoints})), {origin:'A5'} as any);
    XLSX.utils.sheet_add_aoa(sheet, [[periodLabel], [monthly?'Thống kê phiếu theo ngày ghi trên phiếu và tổ ghi trên phiếu; không phải điểm chốt tháng.':'Chỉ tổng hợp bản chốt hợp lệ; bình quân = tổng điểm / lượt học sinh-tuần.'], [monthly?`Phiếu loại vì dữ liệu bất hợp lệ: ${periodReport.excludedRecords}`:`Tuần sử dụng: ${periodReport.includedWeeks.join(', ') || 'Không có'}; tuần loại: ${periodReport.excludedWeeks.join(', ') || 'Không có'}`]], {origin:'A1'});
    XLSX.utils.book_append_sheet(wb,sheet,'TongHop4To');
    XLSX.writeFile(wb, `ThiDua4To_${periodMode}_${monthly?periodMonth:classConfig.schoolYear}.xlsx`);
  };

  const handleExportExcel = () => {
    if (!resolvedStandings) return;
    const rows = standings.teamStats.map((t) => ({
      'Hạng': t.rank > 0 ? (t.isTied ? `Đồng hạng ${t.rank}` : t.rank) : '—',
      'Tổ': t.teamName,
      'Sĩ số': t.memberCount,
      'Tổng điểm nền': t.totalBasePoints,
      'Lỗi thông thường': t.commonViolationCount,
      'Lỗi đặc biệt': t.specialViolationCount,
      'Tổng lượt vi phạm': t.totalViolationCount,
      'Số lượt vắng có phép (0đ)': t.excusedAbsenceCount,
      'Tổng điểm trừ': t.totalDeductionPoints,
      'Lượt phát biểu': t.speakingCount,
      'Điểm phát biểu': t.totalSpeakingPoints,
      'Lượt điểm cộng khác': t.otherBonusCount,
      'Điểm cộng khác': t.totalOtherBonusPoints,
      'Tổng điểm chính thức': Number(t.totalOfficialScore.toFixed(2)),
      'Điểm bình quân tổ': Number(t.averageOfficialScore.toFixed(2)),
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, `ThiDua_Tuan_${weekNumber}`);
    // Detail sheets are teacher-only, using the same approved/snapshot data as the screen.
    if (isTeacher) {
      for (const team of standings.teamStats) {
        const members = Object.values(standings.studentSummaries)
          .filter(m => m.teamId === team.teamId)
          .sort((a, b) => (a.rosterOrder ?? Number.MAX_SAFE_INTEGER) - (b.rosterOrder ?? Number.MAX_SAFE_INTEGER) || a.studentName.localeCompare(b.studentName, 'vi'));
        const speaking = showWeeklySpeakingColumn(members);
        const detailRows = members.map((m, i) => ({
          'STT': i + 1,
          'Học sinh': m.studentName,
          'Vi phạm đã duyệt': formatWeeklyApprovedViolations(m),
          'Lỗi thường': m.commonViolationCount,
          'Lỗi đặc biệt': m.specialViolationCount,
          'Vắng CP (0đ)': m.excusedAbsenceCount,
          'Điểm trừ': m.approvedDeductionPoints,
          ...(speaking ? {'Lượt phát biểu': m.speakingCount, 'Điểm phát biểu': m.approvedSpeakingPoints} : {}),
          'Cộng khác': m.approvedOtherBonusPoints,
          'Điểm tuần': m.officialScore,
        }));
        const detailSheet = XLSX.utils.json_to_sheet(detailRows, {origin: 'A5'} as any);
        XLSX.utils.sheet_add_aoa(detailSheet, [
          [`Tổng kết ${team.teamName} — Tuần ${weekNumber}`],
          [`${standings.isLocked ? 'Đã chốt' : 'Dự kiến từ phiếu đã duyệt, chưa chốt'} — Quy chế v${standings.configVersion}`],
          ['Sĩ số', team.memberCount, 'Tổng điểm', team.totalOfficialScore, 'Bình quân', team.memberCount > 0 ? Number(team.averageOfficialScore.toFixed(2)) : '—'],
        ], {origin: 'A1'});
        detailSheet['!cols'] = [{wch:6}, {wch:29}, {wch:55}, ...Array(speaking ? 8 : 6).fill({wch:15})];
        XLSX.utils.book_append_sheet(wb, detailSheet, `To_${team.teamId}`);
      }
    }
    XLSX.writeFile(wb, `ThiDuaLinhHoat_${classConfig.className || 'Lop'}_Tuan${weekNumber}_${standings.isLocked ? 'DaChot' : 'DuKien'}.xlsx`);
  };

  const expandedMembers = useMemo(() => {
    if (expandedTeamId === null) return [];
    return Object.values(standings.studentSummaries)
      .filter((s) => s.teamId === expandedTeamId)
      .sort((a, b) => (a.rosterOrder ?? Number.MAX_SAFE_INTEGER) - (b.rosterOrder ?? Number.MAX_SAFE_INTEGER) || a.studentName.localeCompare(b.studentName, 'vi'));
  }, [expandedTeamId, standings.studentSummaries]);
  const showMemberSpeaking = showWeeklySpeakingColumn(expandedMembers);

  return (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-[#102744] flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>Bảng xếp hạng Thi đua Linh hoạt 4 Tổ — Tuần {weekNumber}</span>
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {resolvedStandings ? <>Quy chế v{standings.configVersion}{standings.isLocked ? " (đã chốt)" : " (dự kiến)"} • Xếp hạng theo <strong>{standings.rankingMode === 'total' ? 'Tổng điểm tổ' : 'Điểm bình quân tổ'}</strong> (ưu tiên phụ: tỷ lệ lỗi đặc biệt thấp hơn → tổng tỷ lệ vi phạm thấp hơn).{' '}
                <strong>Vắng có phép</strong> hiển thị riêng (0đ) và không làm giảm điểm hay thứ hạng tổ.</> : <span className="text-rose-700">{weekRule.error || "Không đủ dữ liệu lịch sử tuần."}</span>}
              </p>
            </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={weekNumber}
            onChange={(e) => setWeekNumber(parseWeekNumber(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#102744]"
          >
            {ALL_WEEKS.map((w) => {
              const isLk = weekSnapshots.some((s) => parseWeekNumber(s.weekNumber || s.id) === w && s.status === 'locked');
              return (
                <option key={w} value={w}>
                  Tuần {w} {isLk ? ' (Đã chốt)' : ''}
                </option>
              );
            })}
          </select>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!resolvedStandings}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>

          {isTeacher && !standings.isLocked && (
            <button
              type="button"
              disabled={isLocking || !resolvedStandings || !weekRule.config || !allTeamsConfirmed}
              onClick={async () => {
                setIsLocking(true);
                try {
                  await onLockWeek(weekNumber, completion);
                } finally {
                  setIsLocking(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-[#102744] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Chốt điểm Tuần {weekNumber}</span>
            </button>
          )}

          {isTeacher && standings.isLocked && (
            <button
              type="button"
              onClick={() => setShowReopenBox((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 text-xs font-bold flex items-center gap-1.5"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Mở khóa tuần</span>
            </button>
          )}
        </div>
      </div>

      {isTeacher && !standings.isLocked && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-[#102744]">GVCN xác nhận hoàn thành ghi nhận — Tuần {weekNumber} ({confirmedTeams.length}/4 tổ)</strong>
            <span className="text-slate-500">Chỉ trong phiên • Không phải phiếu xác nhận trực tuyến của Tổ trưởng</span>
          </div>
          <p className="text-slate-600">Đánh dấu sau khi từng Tổ trưởng báo đã tổng hợp xong và GVCN đã xử lý các phiếu. Tổ không có vi phạm cũng cần xác nhận. Nếu dữ liệu thay đổi, kiểm tra và xác nhận lại.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[1,2,3,4].map(team => (
              <label key={team} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                <input type="checkbox" checked={confirmedTeams.includes(team)} disabled={!completionKey || isLocking}
                  onChange={e => { const checked = e.target.checked; setCompletion(prev => {
                    const old = prev.key === completionKey ? prev.teams : [];
                    return {key: completionKey, teams: checked ? [...new Set([...old, team])] : old.filter(t=>t !== team)};
                  }); }} />
                <span>Tổ {team} — đã hoàn tất</span>
              </label>
            ))}
          </div>
          {!completionKey && <p role="alert" className="text-amber-800">{completionCheck.reason || 'Chưa đủ điều kiện xác nhận.'}</p>}
          {completionKey && !allTeamsConfirmed && <p className="text-amber-800">Cần xác nhận đủ 4 tổ trước khi chốt. Điểm hiện tại chỉ là dự kiến.</p>}
        </div>
      )}

      {standings.isLocked && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold">
            <Lock className="w-4 h-4 text-emerald-700" />
            <span>
              Tuần {weekNumber} đã chốt bất biến (quy chế v{standings.configVersion}) — thay đổi quy chế hoặc chuyển tổ sau này sẽ không làm lệch bảng điểm này.
            </span>
          </div>
          {currentSnapshot?.lockedAtMs ? <span>Chốt lúc: {formatDateTimeVi(currentSnapshot.lockedAtMs)}</span> : null}
        </div>
      )}

      {isTeacher && standings.isLocked && standings.pendingTotalCount > 0 && (
        <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          Còn {standings.pendingTotalCount} phiếu chưa xử lý thuộc tuần đã chốt. Bảng điểm lịch sử vẫn giữ nguyên; GVCN cần đối chiếu trước khi công bố lại hoặc mở khóa có lý do.
        </p>
      )}

      {showReopenBox && isTeacher && standings.isLocked && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <input
            type="text"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Nhập lý do bắt buộc mở khóa Tuần để điều chỉnh..."
            className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs"
          />
          <button
            type="button"
            disabled={!reopenReason.trim() || isLocking}
            onClick={async () => {
              setIsLocking(true);
              try {
                await onReopenWeek(weekNumber, reopenReason.trim());
                setReopenReason('');
                setShowReopenBox(false);
              } finally {
                setIsLocking(false);
              }
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
          >
            Xác nhận mở khóa
          </button>
        </div>
      )}

      {/* Bảng 15 cột chuẩn */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#102744] text-white text-left">
                <th className="py-3 px-2.5 whitespace-nowrap">1. Hạng</th>
                <th className="py-3 px-2.5 whitespace-nowrap">2. Tổ</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">3. Sĩ số</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">4. Điểm nền</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">5. Lỗi thường</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">6. Lỗi đặc biệt</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">7. Tổng VP</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap bg-sky-900/70">8. Vắng CP (0đ)</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">9. Tổng trừ</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">10. Lượt PB</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">11. Điểm PB</th>
                <th className="py-3 px-2.5 text-center whitespace-nowrap">12. Cộng khác</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">13. Điểm cộng khác</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">14. Tổng điểm CT</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap bg-[#0C9BA6]">15. Bình quân tổ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {standings.teamStats.map((t) => {
                const isExpanded = expandedTeamId === t.teamId;
                return (
                  <React.Fragment key={t.teamId}>
                    <tr
                      onClick={() => setExpandedTeamId(isExpanded ? null : t.teamId)}
                      className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-2.5 font-extrabold">
                        {t.rank === 1 ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            {t.isTied ? 'Đồng hạng 1' : 'Hạng 1'}
                          </span>
                        ) : t.rank > 0 ? (
                          <span className="text-slate-700">{t.isTied ? `Đồng hạng ${t.rank}` : `Hạng ${t.rank}`}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-2.5 font-bold text-[#102744] whitespace-nowrap">
                        <button type="button" aria-expanded={isExpanded} aria-controls="flexible-team-member-summary"
                          onClick={e => { e.stopPropagation(); setExpandedTeamId(isExpanded ? null : t.teamId); }}
                          className="flex items-center gap-1 rounded-md px-2 py-1 border border-teal-200 text-[#006B55] bg-teal-50 hover:bg-teal-100 font-bold">
                          {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          <span>{t.teamName} · {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-2.5 text-center font-semibold">{t.memberCount}</td>
                      <td className="py-3 px-2.5 text-right text-slate-600">{formatFlexiblePoint(t.totalBasePoints)}</td>
                      <td className="py-3 px-2.5 text-center text-amber-700 font-semibold">{t.commonViolationCount}</td>
                      <td className="py-3 px-2.5 text-center text-rose-700 font-bold">{t.specialViolationCount}</td>
                      <td className="py-3 px-2.5 text-center font-bold text-slate-900">{t.totalViolationCount}</td>
                      <td className="py-3 px-2.5 text-center bg-sky-50/70 font-bold text-sky-800">{t.excusedAbsenceCount}</td>
                      <td className="py-3 px-2.5 text-right text-rose-700 font-semibold">
                        {t.totalDeductionPoints > 0 ? `-${formatFlexiblePoint(t.totalDeductionPoints)}` : '0'}
                      </td>
                      <td className="py-3 px-2.5 text-center text-emerald-700 font-semibold">{t.speakingCount}</td>
                      <td className="py-3 px-2.5 text-right text-emerald-700 font-semibold">
                        {t.totalSpeakingPoints > 0 ? `+${formatFlexiblePoint(t.totalSpeakingPoints)}` : '0'}
                      </td>
                      <td className="py-3 px-2.5 text-center text-teal-700 font-semibold">{t.otherBonusCount}</td>
                      <td className="py-3 px-2.5 text-right text-teal-700 font-semibold">
                        {t.totalOtherBonusPoints > 0 ? `+${formatFlexiblePoint(t.totalOtherBonusPoints)}` : '0'}
                      </td>
                      <td className="py-3 px-2.5 text-right font-extrabold text-[#102744]">
                        {formatFlexiblePoint(t.totalOfficialScore)}
                      </td>
                      <td className="py-3 px-2.5 text-right font-extrabold text-[#0C9BA6] bg-teal-50/40">
                        <div>{formatFlexiblePoint(t.averageOfficialScore)}</div>
                        {t.pendingCount > 0 && (
                          <div className="text-[10px] font-medium text-amber-700">
                            Tạm tính: {formatFlexiblePoint(t.averageProvisionalScore)} ({t.pendingCount} chờ duyệt)
                          </div>
                        )}
                      </td>
                    </tr>

                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {standings.teamStats.filter(t => t.teamId === expandedTeamId).map(t => (
        <section key={t.teamId} id="flexible-team-member-summary" className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex flex-wrap gap-2 mb-3" aria-label="Chọn tổ xem chi tiết">
            {standings.teamStats.map(team => (
              <button key={team.teamId} type="button" aria-pressed={expandedTeamId === team.teamId}
                onClick={() => setExpandedTeamId(team.teamId)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${expandedTeamId === team.teamId ? 'bg-[#006B55] text-white border-[#006B55]' : 'bg-white text-[#006B55] border-teal-200 hover:bg-teal-50'}`}>
                {team.teamName}
              </button>
            ))}
          </div>
                          <div className="text-sm font-extrabold text-[#102744] mb-3">
                            Tổng kết thành viên {t.teamName} — Tuần {weekNumber} • {standings.isLocked ? "Đã chốt" : "Dự kiến từ phiếu đã duyệt, chưa chốt"}
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm bg-white rounded-xl border border-slate-200">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500 text-left">
                                  <th className="py-2 px-3">Học sinh</th>
                                  <th className="py-2 px-3 text-right text-[#102744] whitespace-nowrap">{standings.isLocked ? "Điểm đã chốt" : "Điểm dự kiến"}</th>
                                  {isTeacher && <th className="py-2 px-3">Vi phạm đã duyệt (loại, lượt, điểm trừ)</th>}
                                  <th className="py-2 px-3 text-center">Lỗi thường / ĐB</th>
                                  <th className="py-2 px-3 text-center">Vắng CP (0đ)</th>
                                  <th className="py-2 px-3 text-right">Điểm trừ</th>
                                  {showMemberSpeaking && <th className="py-2 px-3 text-center">Phát biểu (lượt / điểm)</th>}
                                  <th className="py-2 px-3 text-right">Cộng khác</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {expandedMembers.map((m) => {
                                  const studentObj = students.find((s) => s.id === m.studentId || s.code === m.studentCode);
                                  return (
                                    <tr key={m.studentId} className="hover:bg-slate-50">
                                      <td className="py-2 px-3 font-extrabold text-[#006B55]">
                                        {studentObj && onSelectStudentProfile ? (
                                          <button
                                            type="button"
                                            onClick={() => onSelectStudentProfile(studentObj)}
                                            className="hover:underline text-left font-extrabold text-[#006B55]"
                                          >
                                            {m.studentName}
                                          </button>
                                        ) : (
                                          m.studentName
                                        )}
                                      </td>
                                      <td className="py-2 px-3 text-right font-extrabold text-[#102744] bg-teal-50/40">
                                        {formatFlexiblePoint(m.officialScore)}
                                      </td>
                                      {isTeacher && <td className="py-2 px-3 max-w-sm whitespace-normal break-words">{formatWeeklyApprovedViolations(m)}</td>}
                                      <td className="py-2 px-3 text-center">
                                        {m.commonViolationCount} /{' '}
                                        <span className={m.specialViolationCount > 0 ? 'text-rose-700 font-bold' : ''}>
                                          {m.specialViolationCount}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-center text-sky-800 font-semibold">{m.excusedAbsenceCount}</td>
                                      <td className="py-2 px-3 text-right text-rose-700">
                                        {m.approvedDeductionPoints > 0 ? `-${formatFlexiblePoint(m.approvedDeductionPoints)}` : '0'}
                                      </td>
                                      {showMemberSpeaking && <td className="py-2 px-3 text-center text-emerald-700">{m.speakingCount} lượt / +{formatFlexiblePoint(m.approvedSpeakingPoints)}đ</td>}
                                      <td className="py-2 px-3 text-right text-emerald-700">+{formatFlexiblePoint(m.approvedOtherBonusPoints)}đ</td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg bg-white border border-slate-200 p-3 text-sm">
                            <span>Sĩ số: <strong>{t.memberCount}</strong></span>
                            <span>Tổng điểm tổ: <strong>{formatFlexiblePoint(t.totalOfficialScore)}đ</strong></span>
                            <span>Điểm bình quân: <strong className="text-[#0C9BA6]">{t.memberCount > 0 ? `${formatFlexiblePoint(t.averageOfficialScore)}đ` : '—'}</strong></span>
                          </div>
                          {!standings.isLocked && <p className="mt-2 text-xs text-amber-800">Chưa chốt tuần; không dùng bảng này để kết luận tổ đã hoàn thành nhập liệu. Còn {standings.pendingTotalCount} phiếu chưa xử lý trong bảng tính.</p>}
                          {standings.isLocked && expandedMembers.some(m => !Array.isArray(m.approvedViolationDetails)) && <p className="mt-2 text-xs text-slate-600">Bản chốt cũ chỉ lưu tổng số lỗi và điểm. Không truy ngược phiếu hiện tại để điền tên lỗi lịch sử.</p>}
                          <p className="mt-2 text-xs text-slate-600">Chỉ GVCN xem chi tiết tiêu chí. Khi trình chiếu, cân nhắc nội dung phù hợp để phản hồi mang tính xây dựng.</p>
        </section>
      ))}
      {/* Biểu đồ so sánh các tuần gần đây */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#0C9BA6]" />
          <span>So sánh điểm bình quân 4 tổ qua các tuần</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {comparisonWeeks.map((cw) => (
            <div key={cw.weekId} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#102744]">
                <span>{cw.weekLabel}</span>
                {cw.isLocked && <span className="text-[10px] text-emerald-700">Đã chốt</span>}
              </div>
              {cw.teamStats
                .filter((t) => t.memberCount > 0)
                .map((t) => {
                  const pct = Math.max(8, Math.min(100, (t.averageOfficialScore / Math.max(1, cw.basePoints * 1.2)) * 100));
                  return (
                    <div key={t.teamId} className="space-y-0.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">{t.teamName}</span>
                        <span className="font-bold text-[#102744]">{formatFlexiblePoint(t.averageOfficialScore)}đ</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${t.rank === 1 ? 'bg-[#0C9BA6]' : 'bg-[#102744]/75'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      </div>

      {isTeacher && <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#102744]">Tổng hợp thi đua 4 tổ theo giai đoạn</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Giai đoạn báo cáo" value={periodMode} onChange={e=>setPeriodMode(e.target.value as typeof periodMode)} className="px-3 py-2 rounded-xl border border-slate-300 text-sm">
              <option value="month">Tháng</option><option value="semester_1">Học kỳ I</option><option value="semester_2">Học kỳ II</option><option value="academic_year">Cả năm học</option>
            </select>
            {periodMode==='month' && <input aria-label="Tháng báo cáo" type="month" value={periodMonth} onChange={e=>setPeriodMonth(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-sm"/>}
            <button type="button" disabled={!periodReport.validFilter} onClick={exportPeriod} className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-300 text-xs font-bold disabled:opacity-40">Xuất Excel giai đoạn</button>
          </div>
        </div>
        {!periodReport.validFilter ? <p className="text-sm text-amber-800">Chưa xác định được mốc học kỳ thống nhất trong lịch sử quy chế hoặc tháng chưa hợp lệ. Không tự suy diễn.</p> : <>
          <p className="text-xs text-slate-600">{periodLabel} • {periodMode==='month'?'Thống kê phiếu đã duyệt theo ngày và tổ ghi trên phiếu. Chưa có lịch tuần học dùng chung nên không quy đổi điểm nền/điểm bình quân tháng.':'Chỉ lấy bản chốt tuần hợp lệ. Bình quân = tổng điểm / tổng lượt học sinh-tuần; không dùng sĩ số hiện tại để tính lại.'}</p>
          <p className="text-xs text-slate-600">{periodMode==='month'?`Phiếu bị loại vì dữ liệu bất hợp lệ: ${periodReport.excludedRecords}.`:`Tuần sử dụng: ${periodReport.includedWeeks.join(', ') || 'Chưa có'} • Tuần loại (mở lại, trùng hoặc dữ liệu thiếu): ${periodReport.excludedWeeks.join(', ') || 'Không có'}.`}</p>
          <div className="overflow-x-auto"><table className="w-full text-xs text-left whitespace-nowrap"><thead className="bg-slate-100 text-[#102744]"><tr>{['Tổ',...(periodMode==='month'?['Phiếu đã duyệt']:['Tuần có HS','Lượt HS-tuần','Tổng điểm','Bình quân']), 'Lỗi thường','Lỗi ĐB','Vắng CP','Điểm trừ','Lượt PB','Điểm PB','Cộng khác'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{periodReport.rows.map(r=><tr key={r.teamId}><td className="p-2 font-extrabold text-[#006B55]">Tổ {r.teamId}</td>{periodMode==='month'?<td className="p-2">{r.recordCount}</td>:<><td className="p-2">{r.weeks}</td><td className="p-2">{r.memberWeeks}</td><td className="p-2">{r.weeks?formatFlexiblePoint(r.totalScore):'—'}</td><td className="p-2 font-bold">{r.averageScore===null?'—':formatFlexiblePoint(r.averageScore)}</td></>}{[r.common,r.special,r.excused,r.deduction,r.speaking,r.speakingPoints,r.otherPoints].map((v,i)=><td key={i} className="p-2">{formatFlexiblePoint(v)}</td>)}</tr>)}</tbody></table></div>
        </>}
      </section>}
    </div>
  );
}

// ============================================================================
// 5. HỒ SƠ CÁ NHÂN HỌC SINH: TAB "THI ĐUA VÀ QUÁ TRÌNH RÈN LUYỆN" (4 KHU VỰC + AI)
// ============================================================================

export interface StudentFlexibleConductTabProps {
  students: StudentRecord[];
  initialStudentId?: string;
  records: FlexibleEmulationRecord[];
  config: FlexibleEmulationConfig;
  weekSnapshots: FlexibleWeekSnapshot[];
  classConfig: ClassConfig;
  ownerUid: string;
  workspaceId: string;
  isTeacher?: boolean;
  teacherEmail?: string;
  observationsById?: Record<string, PedagogicalObservationRecord>;
  onSaveObservation?: (record: PedagogicalObservationRecord) => Promise<void>;
  geminiConnected: boolean;
  onOpenGeminiSetup?: () => void;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

export function StudentFlexibleConductTab({
  students,
  initialStudentId,
  records,
  config,
  weekSnapshots,
  classConfig,
  ownerUid,
  workspaceId,
  isTeacher = false,
  teacherEmail,
  observationsById,
  onSaveObservation,
  geminiConnected,
  onOpenGeminiSetup,
  onToast,
}: StudentFlexibleConductTabProps) {
  const [conductSubTab, setConductSubTab] = useState<'profile' | 'term_rating'>('profile');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(initialStudentId || students[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<StudentConductTimeFilterMode>('academic_year');
  const [filterDay, setFilterDay] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [filterWeek, setFilterWeek] = useState<number>(1);
  const [filterMonth, setFilterMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [customFrom, setCustomFrom] = useState<string>('');
  const [customTo, setCustomTo] = useState<string>('');
  const [expandedViolationKey, setExpandedViolationKey] = useState<string | null>(null);
  const [showExcusedDetail, setShowExcusedDetail] = useState<boolean>(false);
  const [teacherAiNote, setTeacherAiNote] = useState<string>('');
  const [aiResult, setAiResult] = useState<FlexibleEmulationAiAnalysisResponse | null>(null);
  const [editableAiDraft, setEditableAiDraft] = useState<string>('');
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);

  React.useEffect(() => {
    if (initialStudentId && students.some((s) => s.id === initialStudentId)) {
      setSelectedStudentId(initialStudentId);
    } else if (!selectedStudentId && students[0]) {
      setSelectedStudentId(students[0].id);
    }
  }, [initialStudentId, students, selectedStudentId]);

  const filteredStudentsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return students;
    return students.filter(
      (s) => s.fullName.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || filteredStudentsList[0] || null,
    [students, selectedStudentId, filteredStudentsList]
  );

  const profile = useMemo(() => {
    if (!activeStudent) return null;
    return aggregateStudentFlexibleProfile({
      student: activeStudent,
      allRecords: records,
      config,
      lockedSnapshots: weekSnapshots,
      filter: {
        mode: filterMode,
        day: filterDay,
        weekNumber: filterWeek,
        month: filterMonth,
        customFrom,
        customTo,
      },
    });
  }, [activeStudent, records, config, weekSnapshots, filterMode, filterDay, filterWeek, filterMonth, customFrom, customTo]);

  const timeRangeLabel = useMemo(() => {
    switch (filterMode) {
      case 'day':
        return `Ngày ${filterDay}`;
      case 'week':
        return `Tuần ${filterWeek}`;
      case 'month':
        return `Tháng ${filterMonth}`;
      case 'semester_1':
        return `Học kỳ I (Tuần 1 – ${config.semester1EndWeek})`;
      case 'semester_2':
        return `Học kỳ II (Từ Tuần ${config.semester1EndWeek + 1})`;
      case 'custom':
        return `Từ ${customFrom || '...'} đến ${customTo || '...'}`;
      default:
        return `Cả năm học ${classConfig.schoolYear || ''}`;
    }
  }, [filterMode, filterDay, filterWeek, filterMonth, customFrom, customTo, config.semester1EndWeek, classConfig.schoolYear]);

  const handleGenerateAiRemark = async () => {
    if (!activeStudent || !profile) return;
    if (!geminiConnected) {
      onToast('Bạn chưa kết nối Gemini API key cá nhân. Vẫn có thể xem đầy đủ số liệu và tự ghi nhận xét bình thường.', 'error');
      return;
    }
    setIsGeneratingAi(true);
    try {
      const res = await fetchAuthenticatedJson<FlexibleEmulationAiAnalysisResponse & { error?: string }>(
        '/api/gemini/flexible-emulation-analysis',
        {
          method: 'POST',
          body: {
            classId: workspaceId,
            ownerUid,
            studentLabel: `Học sinh ${activeStudent.code} (${activeStudent.fullName})`,
            className: classConfig.className,
            schoolYear: classConfig.schoolYear,
            timeRangeLabel,
            overview: profile.overview,
            violationBreakdown: profile.violationBreakdown.map((v) => ({
              categoryName: v.categoryName,
              severity: v.severity,
              count: v.count,
              totalDeductedPoints: v.totalDeductedPoints,
              latestEventDate: v.latestEventDate,
            })),
            positiveContributions: profile.positiveContributions.slice(0, 20).map((p) => ({
              eventDate: p.eventDate,
              eventType: p.eventType,
              content: p.originalContent,
              approvedPoint: p.approvedPoint,
            })),
            weeklySeries: profile.weeklySeries.map((w) => ({
              weekLabel: w.weekLabel,
              officialScore: w.officialScore,
              violationCount: w.violationCount,
              speakingCount: w.speakingCount,
              otherBonusCount: w.otherBonusCount,
            })),
            teacherNote: teacherAiNote.trim(),
          },
        }
      );
      if (!res.ok || !res.data || res.data.error) {
        onToast(res.data?.error || res.error || 'Không tạo được nhận xét AI lúc này.', 'error');
        return;
      }
      setAiResult(res.data);
      setEditableAiDraft(
        res.data.semesterCommentDraft || res.data.monthlyCommentDraft || res.data.weeklyCommentDraft || ''
      );
      onToast('Đã tạo gợi ý nhận xét sư phạm từ dữ liệu đã xác minh.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không gọi được trợ lý AI lúc này.', 'error');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  if (!activeStudent || !profile) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
        Chưa có học sinh nào trong lớp để hiển thị hồ sơ rèn luyện.
      </div>
    );
  }

  const subTabBar = isTeacher ? (
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      <button
        type="button"
        onClick={() => setConductSubTab('profile')}
        className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all ${
          conductSubTab === 'profile'
            ? 'bg-[#102744] text-white shadow-sm'
            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
        }`}
      >
        <UserCheck className="w-4 h-4 text-teal-300" />
        <span>Hồ sơ từng học sinh</span>
      </button>
      <button
        type="button"
        onClick={() => setConductSubTab('term_rating')}
        className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all ${
          conductSubTab === 'term_rating'
            ? 'bg-[#006B55] text-white shadow-sm'
            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
        }`}
      >
        <GraduationCap className="w-4 h-4 text-teal-200" />
        <span>Xếp loại Rèn luyện (HK I / HK II / Cả năm)</span>
      </button>
    </div>
  ) : null;

  if (isTeacher && conductSubTab === 'term_rating') {
    return (
      <div className="space-y-5">
        {subTabBar}
        <TermConductRatingPanel
          students={students}
          records={records}
          config={config}
          weekSnapshots={weekSnapshots}
          classConfig={classConfig}
          ownerUid={ownerUid}
          workspaceId={workspaceId}
          teacherEmail={teacherEmail}
          observationsById={observationsById}
          onSaveObservation={onSaveObservation}
          onToast={onToast}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {subTabBar}
      {/* Thanh chọn học sinh & 7 bộ lọc thời gian */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#102744] flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#0C9BA6]" />
              <span>Hồ sơ Thi đua & Quá trình Rèn luyện Cá nhân</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Liên kết chặt theo mã học sinh (<code>{activeStudent.code}</code>) • Tổ {activeStudent.team} • Giai đoạn:{' '}
              <strong>{timeRangeLabel}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên/mã HS..."
                className="pl-8 pr-3 py-2 rounded-xl border border-slate-300 text-xs w-44"
              />
            </div>
            <select
              value={activeStudent.id}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setAiResult(null);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#102744] min-w-[220px]"
            >
              {filteredStudentsList.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.fullName} — Tổ {st.team} ({st.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 7 bộ lọc thời gian */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
          {(
            [
              ['day', 'Ngày'],
              ['week', 'Tuần'],
              ['month', 'Tháng'],
              ['semester_1', 'Học kỳ I'],
              ['semester_2', 'Học kỳ II'],
              ['academic_year', 'Cả năm học'],
              ['custom', 'Tùy chọn'],
            ] as [StudentConductTimeFilterMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                filterMode === mode
                  ? 'bg-[#0C9BA6] text-white border-[#0C9BA6]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}

          {filterMode === 'day' && (
            <input
              type="date"
              value={filterDay}
              onChange={(e) => setFilterDay(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
            />
          )}
          {filterMode === 'week' && (
            <select
              value={filterWeek}
              onChange={(e) => setFilterWeek(parseWeekNumber(e.target.value))}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
            >
              {ALL_WEEKS.map((w) => (
                <option key={w} value={w}>
                  Tuần {w}
                </option>
              ))}
            </select>
          )}
          {filterMode === 'month' && (
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
            />
          )}
          {filterMode === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2 py-1.5 rounded-xl border border-slate-300 text-xs"
              />
              <span className="text-xs text-slate-500">→</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2 py-1.5 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* 4 Khu vực A / B / C / D tách biệt rõ ràng */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* KHU VỰC A: THỐNG KÊ VI PHẠM (KHÔNG GỘP VẮNG CÓ PHÉP) */}
        <div className="rounded-2xl bg-white border border-amber-200 p-4 shadow-xs space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
            A. Thống kê Vi phạm (Không gồm Vắng có phép)
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-[#102744]">{profile.overview.totalViolationCount}</span>
            <span className="text-xs font-bold text-rose-700">
              Tổng trừ: -{formatFlexiblePoint(profile.overview.totalDeductedPoints)}đ
            </span>
          </div>
          <div className="text-xs text-slate-600 flex items-center justify-between pt-1 border-t border-slate-100">
            <span>Thông thường: <strong>{profile.overview.commonViolationCount}</strong></span>
            <span>Đặc biệt: <strong className="text-rose-700">{profile.overview.specialViolationCount}</strong></span>
          </div>
        </div>

        {/* KHU VỰC B: THỐNG KÊ CHUYÊN CẦN (TÁCH RIÊNG VẮNG CÓ PHÉP = 0 ĐIỂM) */}
        <div className="rounded-2xl bg-sky-50/70 border border-sky-200 p-4 shadow-xs space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-900 flex items-center gap-1.5">
            <CalendarCheck2 className="w-4 h-4 text-sky-700" />
            <span>B. Thống kê Chuyên cần</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowExcusedDetail((v) => !v)}
              className="text-left p-2.5 rounded-xl bg-white border border-sky-200 hover:border-sky-400 transition-all"
            >
              <div className="text-[11px] font-semibold text-sky-800">Vắng có phép (0đ)</div>
              <div className="text-2xl font-extrabold text-sky-900">{profile.overview.excusedAbsenceCount}</div>
              <div className="text-[10px] text-sky-700 underline">Bấm xem lịch sử</div>
            </button>
            <div className="p-2.5 rounded-xl bg-white border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-800">Vắng không phép</div>
              <div className="text-2xl font-extrabold text-amber-900">{profile.overview.unexcusedAbsenceCount}</div>
              <div className="text-[10px] text-slate-500">Tính theo quy chế lớp</div>
            </div>
          </div>
        </div>

        {/* KHU VỰC C: ĐÓNG GÓP TÍCH CỰC */}
        <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200 p-4 shadow-xs space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-900">
            C. Đóng góp tích cực & Điểm bình quân tuần đã chốt
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-3xl font-extrabold text-emerald-800">
              {profile.overview.averageWeeklyScore === null ? '—' : `${formatFlexiblePoint(profile.overview.averageWeeklyScore)}đ`}
            </span>
            <span className="text-xs font-bold text-emerald-700">
              +{formatFlexiblePoint(profile.overview.totalSpeakingPoints + profile.overview.totalOtherBonusPoints)}đ cộng
            </span>
          </div>
          <p className="text-[11px] text-slate-600">
            {profile.overview.scoreBasis === 'date_range_not_week_score'
              ? 'Chỉ thống kê phiếu theo ngày; chưa quy đổi điểm nguyên tuần.'
              : `${profile.overview.weeksCovered} tuần có điểm đã chốt • ${profile.overview.unclosedWeeksWithRecords} tuần có phiếu nhưng chưa có điểm chốt hợp lệ. Tổng điểm chốt: ${profile.overview.weeksCovered ? formatFlexiblePoint(profile.overview.totalAccumulatedScore) + 'đ' : '—'}.`}
          </p>
          <div className="text-xs text-slate-700 flex items-center justify-between pt-1 border-t border-emerald-200/60">
            <span>Phát biểu: <strong>{profile.overview.totalSpeakingCount} lượt</strong></span>
            <span>Việc tốt: <strong>{profile.overview.totalOtherBonusCount} lượt</strong></span>
          </div>
        </div>
      </div>

      {/* Chi tiết Khu vực B: Lịch sử Vắng có phép (khi bấm vào) */}
      {showExcusedDetail && (
        <div className="rounded-2xl bg-white border border-sky-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-sky-950 flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-sky-700" />
              <span>Chi tiết lịch sử Vắng có phép ({profile.excusedAbsenceRecords.length} lượt — Không trừ điểm, không tính vi phạm)</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowExcusedDetail(false)}
              className="text-xs text-slate-500 hover:text-slate-800 font-bold"
            >
              Đóng
            </button>
          </div>
          {profile.excusedAbsenceRecords.length === 0 ? (
            <div className="text-xs text-slate-500">Học sinh không có lượt vắng có phép nào trong giai đoạn này.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 pr-3">Ngày</th>
                    <th className="py-2 pr-3">Tuần</th>
                    <th className="py-2 pr-3">Tiết / Buổi</th>
                    <th className="py-2 pr-3">Nội dung gốc</th>
                    <th className="py-2 pr-3">Điểm trừ</th>
                    <th className="py-2">Người ghi / Xác nhận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profile.excusedAbsenceRecords.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{r.eventDate}</td>
                      <td className="py-2 pr-3">{r.weekLabel}</td>
                      <td className="py-2 pr-3">{r.subjectOrPeriod || '—'}</td>
                      <td className="py-2 pr-3 font-medium text-slate-800">{r.originalContent}</td>
                      <td className="py-2 pr-3 font-bold text-sky-700">0đ (Trung tính)</td>
                      <td className="py-2 text-slate-500">
                        {r.submittedBy} / {r.approvedBy || 'GVCN'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Bảng tổng hợp từng loại vi phạm (bấm để xem chi tiết từng lần) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-sm text-[#102744]">
          Chi tiết Khu vực A — Tổng hợp theo từng loại vi phạm (bấm vào từng dòng để xem chi tiết từng lượt)
        </h3>
        {profile.violationBreakdown.length === 0 ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-medium">
            Học sinh không ghi nhận vi phạm đã duyệt nào trong giai đoạn {timeRangeLabel}.
          </div>
        ) : (
          <div className="space-y-2">
            {profile.violationBreakdown.map((row) => {
              const key = `${row.severity}_${row.categoryId}`;
              const open = expandedViolationKey === key;
              return (
                <div key={key} className="rounded-xl border border-slate-200 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedViolationKey(open ? null : key)}
                    className="w-full px-4 py-3 bg-slate-50 hover:bg-slate-100 flex items-center justify-between text-xs font-bold text-left"
                  >
                    <div className="flex items-center gap-2">
                      {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span className={row.severity === 'special' ? 'text-rose-700' : 'text-[#102744]'}>
                        {row.categoryName}
                      </span>
                      {row.severity === 'special' && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">Đặc biệt</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      <span>{row.count} lần</span>
                      <span className="text-rose-700">-{formatFlexiblePoint(row.totalDeductedPoints)}đ</span>
                      <span className="text-slate-500 font-normal hidden sm:inline">Gần nhất: {row.latestEventDate}</span>
                    </div>
                  </button>
                  {open && (
                    <div className="p-3 bg-white divide-y divide-slate-100 text-xs">
                      {row.records.map((r) => (
                        <div key={r.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div>
                            <span className="font-semibold text-slate-700">
                              [{r.eventDate} • {r.weekLabel}{r.subjectOrPeriod ? ` • ${r.subjectOrPeriod}` : ''}]
                            </span>{' '}
                            <span>{r.originalContent}</span>
                          </div>
                          <div className="text-slate-500 whitespace-nowrap">
                            -{r.approvedPoint}đ • Ghi: {r.submittedBy} • Duyệt: {r.approvedBy}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Khu vực D: Diễn biến theo tuần + Biểu đồ xu hướng */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#0C9BA6]" />
            <span>Khu vực D — Quá trình rèn luyện theo tuần đã chốt</span>
          </h3>
          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
              profile.trendSummary.direction === 'improving'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : profile.trendSummary.direction === 'needs_attention'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            {profile.trendSummary.label}
          </span>
        </div>
        <p className="text-xs text-slate-600">{profile.trendSummary.detail}</p>

        {profile.weeklySeries.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {profile.weeklySeries.map((wk) => {
              const barPct = Math.max(10, Math.min(100, (wk.officialScore / Math.max(1, config.basePoints * 1.2)) * 100));
              return (
                <div key={wk.weekNumber} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-[#102744]">
                    <span>{wk.weekLabel}</span>
                    <span>{formatFlexiblePoint(wk.officialScore)}đ</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-[#0C9BA6] rounded-full" style={{ width: `${barPct}%` }} />
                  </div>
                  <div className="text-[11px] text-slate-600 flex justify-between">
                    <span>VP: {wk.violationCount}</span>
                    <span>CP: {wk.excusedAbsenceCount}</span>
                    <span>PB: {wk.speakingCount}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Trợ lý AI nhận xét quá trình rèn luyện (tách biệt hoàn toàn — không chặn khi chưa có Gemini Key) */}
      <div className="rounded-2xl bg-white border border-teal-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0C9BA6]" />
              <span>Trợ lý AI gợi ý nhận xét quá trình rèn luyện (Tùy chọn)</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Thống kê phiếu đã duyệt và điểm các tuần đã chốt được tách riêng; không suy diễn tuần thiếu dữ liệu hoặc tự áp đặt xếp loại thay GVCN.
            </p>
          </div>
          {geminiConnected ? (
            <button
              type="button"
              disabled={isGeneratingAi}
              onClick={() => void handleGenerateAiRemark()}
              className="px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              {isGeneratingAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isGeneratingAi ? 'Đang phân tích...' : 'Tạo gợi ý nhận xét AI'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-medium">
                Chưa kết nối Gemini AI — Mọi số liệu thi đua vẫn hoạt động đầy đủ
              </span>
              {onOpenGeminiSetup && (
                <button
                  type="button"
                  onClick={onOpenGeminiSetup}
                  className="px-3 py-1.5 rounded-xl bg-[#102744] text-white text-xs font-bold"
                >
                  Kết nối AI
                </button>
              )}
            </div>
          )}
        </div>

        <input
          type="text"
          value={teacherAiNote}
          onChange={(e) => setTeacherAiNote(e.target.value)}
          placeholder="Ghi chú thêm của GVCN trước khi tạo gợi ý AI (tùy chọn)..."
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
        />

        {aiResult && (
          <div className="space-y-3 pt-2 border-t border-slate-200 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200">
                <div className="font-bold text-emerald-900 mb-1">Điểm mạnh nổi bật</div>
                <p className="text-slate-700 leading-relaxed">{aiResult.strengths}</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200">
                <div className="font-bold text-amber-900 mb-1">Điểm cần lưu ý / khắc phục</div>
                <p className="text-slate-700 leading-relaxed">{aiResult.recurringViolations}</p>
              </div>
              <div className="p-3 rounded-xl bg-sky-50/60 border border-sky-200">
                <div className="font-bold text-sky-900 mb-1">Xu hướng tiến bộ</div>
                <p className="text-slate-700 leading-relaxed">{aiResult.progressTrend}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-[#102744] mb-1">Gợi ý biện pháp sư phạm</div>
                <p className="text-slate-700 leading-relaxed">{aiResult.pedagogicalMeasures}</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-[#102744]">Bản nháp nhận xét (GVCN chỉnh sửa tự do trước khi dùng):</label>
              <textarea
                rows={4}
                value={editableAiDraft}
                onChange={(e) => setEditableAiDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800"
              />
              <div className="text-[11px] text-slate-500 italic">{aiResult.disclaimer}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

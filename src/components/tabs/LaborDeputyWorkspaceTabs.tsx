import React, { useMemo, useState, useEffect, useRef } from 'react';
import { DEFAULT_HYGIENE_REQUIREMENTS, HYGIENE_INFORMATION_KIND, formatHygieneIncident } from '../../utils/leanWorkflow';
import {
  LayoutDashboard,
  Calendar,
  ClipboardCheck,
  Award,
  Users,
  FileText,
  History,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  FilePlus2,
  ListChecks,
  Send,
  ShieldCheck,
  Building,
  CheckSquare,
  Package,
  Plus,
  Trash2,
  Printer,
  Search,
  Filter,
  RefreshCw,
  Clock,
  X,
  Edit3,
  Sun,
  Moon,
  Check,
  Eye,
} from 'lucide-react';
import type {
  ClassConfig,
  OfficerMembershipRecord,
  StudentRecord,
  TicketRecord,
  EmulationStandards,
} from '../../types/gvcn';

interface LaborDeputyTabProps {
  classConfig: ClassConfig;
  membership: OfficerMembershipRecord;
  currentUserUid: string;
  students: StudentRecord[];
  tickets: TicketRecord[];
  emulationStandards: EmulationStandards;
  scheduleDrafts?: Record<string, any>;
  hygieneDrafts?: Record<string, any>;
  onSaveScheduleDraft?: (weekLabel: string, draftData: any) => Promise<boolean>;
  onDeleteScheduleDraft?: (weekLabel: string) => Promise<boolean>;
  onSaveHygieneDraft?: (weekLabel: string, dayLabel: string, sessionLabel: string, draftData: any) => Promise<boolean>;
  onNavigate: (tabId: string) => void;
  addToast: (message: string, type?: 'success' | 'error') => void;
  onSubmitTicket?: (ticketData: any) => Promise<boolean> | void;
  currentWeekLabel?: string;
}

export function LaborDashboardTab({
  classConfig,
  membership,
  currentUserUid,
  students,
  tickets,
  onNavigate,
}: LaborDeputyTabProps) {
  const myTickets = useMemo(
    () => tickets.filter((t) => t.submittedByUid === currentUserUid || t.type === 'ne_nep' || t.type === 'lich_truc_nhat' || t.type === 'kiem_tra_ve_sinh' || t.type === 'lao_dong_tap_the' || t.type === 'quan_ly_tai_san'),
    [tickets, currentUserUid]
  );

  return (
    <div className="space-y-6">
      {/* Banner Phó lao động */}
      <div className="rounded-3xl bg-gradient-to-r from-[#065f46] via-[#047857] to-[#0d9488] text-white p-6 sm:p-8 shadow-xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/15 border border-white/20 text-xs font-bold text-emerald-100">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {classConfig.schoolName} • Năm học {classConfig.schoolYear} • GVCN: {classConfig.teacherName}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              KHÔNG GIAN PHÓ LAO ĐỘNG – LỚP {classConfig.className}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl">
              Phân công trực nhật, quan sát vệ sinh, quản lý tài sản và báo cáo sự việc cần thiết cho GVCN. Không tính điểm trực tiếp.
            </p>
          </div>
          <div className="bg-white/10 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/20 text-right">
            <div className="text-xs text-emerald-200">Cán bộ phụ trách</div>
            <div className="text-base font-bold">{membership.studentName || 'Phó lao động'}</div>
            <div className="text-xs text-emerald-300">Chức vụ: Phó lao động</div>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-white/15">
          <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm border border-white/15">
            <div className="text-emerald-200 text-xs font-medium">Sĩ số lớp</div>
            <div className="text-2xl font-black mt-1">{students.length} học sinh</div>
            <div className="text-xs text-emerald-300 mt-1">4 Tổ trực nhật</div>
          </div>
          <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm border border-white/15">
            <div className="text-emerald-200 text-xs font-medium">Lịch trực nhật</div>
            <div className="text-2xl font-black mt-1">Đã phân công</div>
            <div className="text-xs text-emerald-300 mt-1">Theo buổi Sáng / Chiều</div>
          </div>
          <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm border border-white/15">
            <div className="text-emerald-200 text-xs font-medium">Phiếu & Lịch trực đã gửi</div>
            <div className="text-2xl font-black mt-1">{myTickets.length} phiếu</div>
            <div className="text-xs text-emerald-300 mt-1">Chờ duyệt & đã duyệt</div>
          </div>
          <div className="bg-white/10 rounded-2xl p-4 backdrop-blur-sm border border-white/15">
            <div className="text-emerald-200 text-xs font-medium">Theo dõi vệ sinh</div>
            <div className="text-2xl font-black mt-1 text-emerald-300">Khi phát sinh</div>
            <div className="text-xs text-emerald-300 mt-1">Không bắt buộc báo cáo</div>
          </div>
        </div>
      </div>

      {/* 6 Mục chính của Phó lao động */}
      <div>
        <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-emerald-600" />
          <span>6 Mục Quản lý chuyên trách Phó lao động</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* 1. Lịch trực nhật */}
          <div
            onClick={() => onNavigate('labor_schedule')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <Calendar className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-emerald-700 transition-colors">
                1. Lịch trực nhật
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Phân công trực nhật theo ngày và buổi học (Sáng/Chiều), trực bổ sung, điều chỉnh thủ công & gửi GVCN duyệt.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-emerald-700 pt-3 border-t border-slate-100">
              <span>Mở lịch trực nhật</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>

          {/* 2. Sự việc vệ sinh */}
          <div
            onClick={() => onNavigate('labor_hygiene')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <CheckSquare className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                2. Sự việc vệ sinh
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Chỉ báo cáo khi phát hiện vấn đề; không cần đánh dấu đạt hằng ngày.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-teal-700 pt-3 border-t border-slate-100">
              <span>Ghi nhận sự việc</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>

          {/* 3. Quản lý tài sản */}
          <div
            onClick={() => onNavigate('labor_assets')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <Package className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-cyan-700 transition-colors">
                3. Quản lý tài sản
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Kiểm tra bàn ghế, bóng đèn, quạt trần, rèm cửa, thiết bị tivi/máy chiếu phòng học.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-cyan-700 pt-3 border-t border-slate-100">
              <span>Kiểm kê tài sản</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>

          {/* 4. Lao động tập thể */}
          <div
            onClick={() => onNavigate('labor_collective')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 transition-colors">
                4. Lao động tập thể
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Lập kế hoạch và theo dõi các hoạt động lao động công ích toàn trường, tổng vệ sinh trường lớp.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-indigo-700 pt-3 border-t border-slate-100">
              <span>Lao động tập thể</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>

          {/* 5. Tổng hợp tuần */}
          <div
            onClick={() => onNavigate('labor_report')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-amber-700 transition-colors">
                5. Tổng hợp tuần
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Xem tổng hợp tự động từ lịch và thông tin phát sinh, không cần lập thêm báo cáo.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-amber-700 pt-3 border-t border-slate-100">
              <span>Xem tổng hợp tuần</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>

          {/* 6. Lịch sử báo cáo */}
          <div
            onClick={() => onNavigate('labor_history')}
            className="group bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center font-bold mb-4 group-hover:scale-110 transition-transform">
                <History className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900 group-hover:text-rose-700 transition-colors">
                6. Lịch sử báo cáo
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Tra cứu lịch sử các lịch trực nhật, phiếu kiểm tra và phản hồi xét duyệt từ GVCN.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between text-xs font-semibold text-rose-700 pt-3 border-t border-slate-100">
              <span>Xem lịch sử</span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// LD-RECOVERY-03: read both the previously accepted schedule schema and the
// shortened recovery schema. No Firestore writes happen during normalization.
const DUTY_DAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const dutyDateAt = (start: string, offset: number): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '')) return '';
  const date = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== start) return '';
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
const formatDutyDate = (iso: string): string => iso ? iso.split('-').reverse().join('/') : '';
const isDutyMonday = (iso: string): boolean => !!dutyDateAt(iso, 0) && new Date(`${iso}T00:00:00Z`).getUTCDay() === 1;
const normalDutyName = (value: any): string => typeof value === 'string' ? value : (typeof value?.fullName === 'string' ? value.fullName : '');
function readLaborSchedule(raw: any, students: StudentRecord[]) {
  const draft = raw?.draftData || raw || {};
  const issues: string[] = [];
  const modes = ['flexible', 'team_only', 'team_plus_supp', 'supp_only'];
  const legacyMode = !!draft.assignmentMode && !modes.includes(draft.assignmentMode);
  const start = typeof draft.weekStartDate === 'string' ? draft.weekStartDate : '';
  const regularAssignments: Record<string, string[]> = {};
  for (const [key, list] of Object.entries(draft.regularAssignments || {})) {
    if (!DUTY_DAYS.some(day => key === `${day}_sáng` || key === `${day}_chiều`) || !Array.isArray(list) || list.some(v => !normalDutyName(v))) {
      issues.push('Có phân công thường xuyên không tương thích. Cần đối chiếu bản gốc trước khi ghi lại.');
    }
    if (Array.isArray(list)) regularAssignments[key] = list.map(normalDutyName).filter(Boolean);
  }
  const supplementalDuties = (Array.isArray(draft.supplementalDuties) ? draft.supplementalDuties : []).map((entry: any, idx: number) => {
    const st = students.find(s => s.code === entry.studentCode || s.fullName === entry.studentName);
    const dates = Array.isArray(entry.dates) ? entry.dates : DUTY_DAYS.filter((day, i) => entry.date === day || (!!start && dutyDateAt(start, i) === entry.date));
    const sessions = Array.isArray(entry.sessions) ? entry.sessions : (entry.session ? [entry.session] : []);
    if (!entry.studentName || !dates.length || !sessions.length || dates.some((d: string) => !DUTY_DAYS.includes(d)) || sessions.some((v: string) => !['sáng','chiều'].includes(v))) {
      issues.push('Có lượt trực bổ sung thiếu ngày/buổi hợp lệ. Cần đối chiếu bản gốc trước khi ghi lại.');
    }
    return { id: String(entry.id || `legacy_supp_${idx}`), studentName: String(entry.studentName || ''), studentCode: String(entry.studentCode || st?.code || ''), team: Number(entry.team || st?.team || 0), dates, sessions, task: String(entry.task || ''), reason: String(entry.reason || ''), notes: String(entry.notes || '') };
  });
  const daySessions: Record<string, { morning: boolean; afternoon: boolean }> = {};
  for (const day of DUTY_DAYS) {
    const saved = draft.daySessions?.[day];
    const assigned = (session: string) => (regularAssignments[`${day}_${session}`]?.length || 0) > 0 || supplementalDuties.some((entry: any) => entry.dates.includes(day) && entry.sessions.includes(session));
    daySessions[day] = saved ? { morning: !!saved.morning, afternoon: !!saved.afternoon } : { morning: assigned('sáng'), afternoon: assigned('chiều') };
  }
  return { ...draft, assignmentMode: (modes.includes(draft.assignmentMode) ? draft.assignmentMode : 'flexible') as 'flexible' | 'team_only' | 'team_plus_supp' | 'supp_only', selectedDutyTeam: String(draft.selectedDutyTeam || ''), studentsPerShift: Number(draft.studentsPerShift || draft.studentPerSession || 3), weekStartDate: start, regularAssignments, supplementalDuties, daySessions, dayNotes: draft.dayNotes || {}, legacyMode, issues: [...new Set(issues)] };
}

export function LaborScheduleTab({
  classConfig,
  membership,
  currentUserUid,
  students,
  tickets,
  scheduleDrafts,
  onSaveScheduleDraft,
  onDeleteScheduleDraft,
  onNavigate,
  addToast,
  onSubmitTicket,
  currentWeekLabel,
}: LaborDeputyTabProps) {
  const laborDeputyStudentName = useMemo(() => {
    if (membership?.roles?.includes('lop_pho_lao_dong') && membership.studentName && membership.studentName !== 'Phó lao động') {
      return membership.studentName;
    }
    const found = students.find(s => {
      return s.role === 'lop_pho_lao_dong' || s.secondRole === 'lop_pho_lao_dong' || (Array.isArray(s.roles) && s.roles.includes('lop_pho_lao_dong'));
    });
    if (found?.fullName) return found.fullName;
    if (membership?.studentName && membership.studentName !== 'Phó lao động') {
      return membership.studentName;
    }
    return 'Người lập lịch';
  }, [students, membership]);

  const [selectedWeek, setSelectedWeek] = useState(currentWeekLabel || 'Tuần 1');
  useEffect(() => {
    if (currentWeekLabel) setSelectedWeek(currentWeekLabel);
  }, [currentWeekLabel]);
  const [includeSignature, setIncludeSignature] = useState(true);
  const [assignmentMode, setAssignmentMode] = useState<'team_only' | 'team_plus_supp' | 'supp_only' | 'flexible'>('flexible');
  const [selectedDutyTeam, setSelectedDutyTeam] = useState<string>(''); // '1' | '2' | '3' | '4' | ''
  const daysList = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  // Session configuration per day: day -> { morning: boolean, afternoon: boolean }
  const [daySessions, setDaySessions] = useState<Record<string, { morning: boolean; afternoon: boolean }>>({
    'Thứ Hai': { morning: true, afternoon: false },
    'Thứ Ba': { morning: true, afternoon: false },
    'Thứ Tư': { morning: true, afternoon: false },
    'Thứ Năm': { morning: true, afternoon: false },
    'Thứ Sáu': { morning: true, afternoon: false },
    'Thứ Bảy': { morning: true, afternoon: false },
  });

  // Number of students per shift
  const [studentsPerShift, setStudentsPerShift] = useState<number>(3);

  // Regular assignments: key = `${day}_${session}` (e.g. "Thứ Hai_sáng", "Thứ Hai_chiều") -> student names
  const [regularAssignments, setRegularAssignments] = useState<Record<string, string[]>>({});
  const [dayNotes, setDayNotes] = useState<Record<string, string>>({}); // key = `${day}_${session}` -> note

  // Supplemental duties
  const [supplementalDuties, setSupplementalDuties] = useState<Array<{
    id: string;
    studentName: string;
    studentCode: string;
    team: number;
    dates: string[];
    sessions: string[]; // ['sáng'] or ['chiều'] or ['sáng', 'chiều']
    task: string;
    reason: string;
    notes: string;
  }>>([]);

  const [weekStartDate, setWeekStartDate] = useState<string>('');
  const weekEndDate = dutyDateAt(weekStartDate, 5);
  const [draftIssues, setDraftIssues] = useState<string[]>([]);
  const [legacyMode, setLegacyMode] = useState(false);
  const dayDatesMap = useMemo(() => {
    const map: Record<string, { dateIso: string; dateFormatted: string }> = {};
    DUTY_DAYS.forEach((dayName, idx) => {
      const dateIso = dutyDateAt(weekStartDate, idx);
      if (dateIso) map[dayName] = { dateIso, dateFormatted: formatDutyDate(dateIso) };
    });
    return map;
  }, [weekStartDate]);

  // Auto load/reset draft when selectedWeek or scheduleDrafts changes
  useEffect(() => {
    if (scheduleDrafts && scheduleDrafts[selectedWeek]) {
      const draft = readLaborSchedule(scheduleDrafts[selectedWeek], students);
      setDraftIssues(draft.issues);
      setLegacyMode(draft.legacyMode);
      const shiftsCount = Object.keys(draft.regularAssignments || {}).length;
      const regCount = Object.values(draft.regularAssignments || {}).reduce((acc: number, list: any) => acc + (Array.isArray(list) ? list.length : 0), 0);
      const suppCount = (draft.supplementalDuties || []).length;
      console.log(`[DRAFT_RESTORE_OK] week=${selectedWeek}, shifts=${shiftsCount}, regCount=${regCount}, suppCount=${suppCount}`);
      setAssignmentMode(draft.assignmentMode || 'flexible');
      setSelectedDutyTeam(draft.selectedDutyTeam || '');
      setDaySessions(draft.daySessions || {
        'Thứ Hai': { morning: true, afternoon: false },
        'Thứ Ba': { morning: true, afternoon: false },
        'Thứ Tư': { morning: true, afternoon: false },
        'Thứ Năm': { morning: true, afternoon: false },
        'Thứ Sáu': { morning: true, afternoon: false },
        'Thứ Bảy': { morning: true, afternoon: false },
      });
      setStudentsPerShift(draft.studentsPerShift || 3);
      setRegularAssignments(draft.regularAssignments || {});
      setDayNotes(draft.dayNotes || {});
      setSupplementalDuties(draft.supplementalDuties || []);
      setWeekStartDate(draft.weekStartDate || '');
    } else {
      setAssignmentMode('flexible');
      setSelectedDutyTeam('');
      setDaySessions({
        'Thứ Hai': { morning: true, afternoon: false },
        'Thứ Ba': { morning: true, afternoon: false },
        'Thứ Tư': { morning: true, afternoon: false },
        'Thứ Năm': { morning: true, afternoon: false },
        'Thứ Sáu': { morning: true, afternoon: false },
        'Thứ Bảy': { morning: true, afternoon: false },
      });
      setStudentsPerShift(3);
      setRegularAssignments({});
      setDayNotes({});
      setSupplementalDuties([]);
      setWeekStartDate('');
      setDraftIssues([]);
      setLegacyMode(false);
    }
  }, [selectedWeek, JSON.stringify(scheduleDrafts?.[selectedWeek] || null)]);
  // Modals
  const [showSupplementalModal, setShowSupplementalModal] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const handleDeleteDraftClick = () => {
    console.log('[DRAFT_DELETE_CLICK]', selectedWeek);
    setShowDeleteModal(true);
  };

  const handleConfirmDeleteDraft = async () => {
    console.log('[DRAFT_DELETE_START]', selectedWeek);
    if (typeof onDeleteScheduleDraft === 'function') {
      try {
        const success = await onDeleteScheduleDraft(selectedWeek);
        if (success) {
          console.log('[DRAFT_DELETE_OK]', selectedWeek);
          setRegularAssignments({});
          setSupplementalDuties([]);
          setDayNotes({});
          setAssignmentMode('flexible');
          setSelectedDutyTeam('');
          setDraftIssues([]);
          setLegacyMode(false);
          addToast(`Đã xóa bản nháp ${selectedWeek} thành công trên Firestore!`, 'success');
        } else {
          console.error('[DRAFT_DELETE_ERROR]', selectedWeek, 'Server verify failed');
          addToast(`Xóa bản nháp ${selectedWeek} chưa hoàn tất.`, 'error');
        }
      } catch (err) {
        console.error('[DRAFT_DELETE_ERROR]', selectedWeek, err);
        addToast(`Xóa bản nháp ${selectedWeek} thất bại.`, 'error');
      }
    } else {
      addToast('Chưa kết nối chức năng xóa bản nháp.', 'error');
    }
    setShowDeleteModal(false);
  };

  const handleManualRestoreClick = () => {
    console.log('[DRAFT_MANUAL_RESTORE_CLICK]', selectedWeek);
    const draft = scheduleDrafts?.[selectedWeek];
    if (!draft) {
      console.error('[DRAFT_MANUAL_RESTORE_ERROR]', selectedWeek, 'No draft found');
      addToast(`Chưa có bản nháp nào được lưu trên Firestore cho ${selectedWeek}.`, 'error');
      return;
    }
    if (Object.keys(regularAssignments).length > 0 || supplementalDuties.length > 0) {
      setShowRestoreModal(true);
      return;
    }
    executeRestoreDraft(draft);
  };

  const executeRestoreDraft = (raw: any) => {
    try {
      if (!raw) throw new Error('Không có bản nháp');
      const draft = readLaborSchedule(raw, students);
      setDraftIssues(draft.issues);
      setLegacyMode(draft.legacyMode);
      setAssignmentMode(draft.assignmentMode || 'flexible');
      setSelectedDutyTeam(draft.selectedDutyTeam || '');
      setDaySessions(draft.daySessions || {});
      setStudentsPerShift(draft.studentsPerShift || 3);
      setRegularAssignments(draft.regularAssignments || {});
      setDayNotes(draft.dayNotes || {});
      setSupplementalDuties(draft.supplementalDuties || []);
      setWeekStartDate(draft.weekStartDate || '');
      console.log('[DRAFT_MANUAL_RESTORE_OK]', selectedWeek);
      addToast(`Đã khôi phục bản nháp đã lưu cho ${selectedWeek}!`, 'success');
    } catch (err) {
      console.error('[DRAFT_MANUAL_RESTORE_ERROR]', selectedWeek, err);
      addToast(`Khôi phục bản nháp thất bại.`, 'error');
    }
    setShowRestoreModal(false);
  };

  const handlePrintClick = () => {
    console.log('[PRINT_CLICK]', selectedWeek);
    setShowPrintModal(true);
    console.log('[PRINT_PREVIEW_READY]', selectedWeek);
  };

  const validateScheduleForWrite = () => {
    if (draftIssues.length) { addToast('Bản nháp có dữ liệu chưa tương thích; cần đối chiếu bản gốc trước khi lưu hoặc gửi.', 'error'); return false; }
    if (!isDutyMonday(weekStartDate)) { addToast('Vui lòng chọn đúng ngày Thứ Hai bắt đầu tuần.', 'error'); return false; }
    if (legacyMode) { addToast('Vui lòng xác nhận lại hình thức phân công của bản nháp phiên bản cũ.', 'error'); return false; }
    if ((assignmentMode === 'team_only' || assignmentMode === 'team_plus_supp') && !selectedDutyTeam) { addToast('Vui lòng chọn tổ trực.', 'error'); return false; }
    if (assignmentMode === 'supp_only' && Object.values(regularAssignments).some(list => list.length > 0)) { addToast('Còn học sinh trực thường xuyên. Hãy điều chỉnh lịch trước khi chọn chỉ trực bổ sung.', 'error'); return false; }
    return true;
  };

  const handleDirectPrint = () => {
    if (!validateScheduleForWrite()) return;
    const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch] || ch));
    const modeLabel = assignmentMode === 'flexible' ? 'Phân công linh hoạt toàn lớp' : assignmentMode === 'team_only' ? `Trực theo tổ ${selectedDutyTeam}` : assignmentMode === 'team_plus_supp' ? `Trực theo tổ ${selectedDutyTeam} + Trực bổ sung` : 'Chỉ trực bổ sung';
    const rows = DUTY_DAYS.flatMap(day => {
      const cfg = daySessions[day];
      const sessions = [...(cfg?.morning ? ['sáng'] : []), ...(cfg?.afternoon ? ['chiều'] : [])];
      return sessions.map(session => {
        const key = `${day}_${session}`;
        const supplemental = supplementalDuties.filter(item => item.dates.includes(day) && item.sessions.includes(session)).map(item => `${item.studentName}${item.task ? ` (${item.task})` : ''}`).join('; ');
        return `<tr><td>${esc(day)}<br>${esc(dayDatesMap[day]?.dateFormatted || '')}</td><td>${esc(session)}</td><td>${esc((regularAssignments[key] || []).join(', ') || '—')}</td><td>${esc(supplemental || '—')}</td><td>${esc(dayNotes[key] || 'Vệ sinh phòng học sạch sẽ')}</td></tr>`;
      });
    }).join('');
    const gvcnSigBlock = classConfig.teacherSignature && includeSignature
      ? `<div style="height:62px; display:flex; align-items:center; justify-content:center; margin: 2px 0;"><img src="${classConfig.teacherSignature}" style="max-height:58px; max-width:180px; object-fit:contain; -webkit-print-color-adjust:exact; print-color-adjust:exact;" /></div>`
      : `<div class="space"></div>`;
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Lịch trực nhật ${esc(selectedWeek)}</title><style>
      @page{size:A4 landscape;margin:12mm} *{box-sizing:border-box} body{font-family:"Times New Roman",serif;color:#111;font-size:12pt;margin:0;padding:0} h1,h2,p{text-align:center;margin:5px 0} h1{font-size:14pt} h2{font-size:15pt} table{border-collapse:collapse;width:100%;table-layout:fixed;margin-top:14px} th,td{border:1px solid #9aa7b7;padding:7px;vertical-align:top;overflow-wrap:break-word} th{background:#edf2f7} thead{display:table-header-group} tr{break-inside:avoid} .sign{break-inside:avoid;margin-top:16px} .sign td{width:50%;border:0;text-align:center} .space{height:18mm} .small{font-size:10pt} .status{font-size:10pt;text-align:center} @media print{body{padding:0}}
      </style></head><body><h1>${esc(classConfig.schoolName)} – LỚP ${esc(classConfig.className)}</h1><p>Năm học ${esc(classConfig.schoolYear)}</p><h2>BẢNG PHÂN CÔNG LỊCH TRỰC NHẬT VÀ VỆ SINH – ${esc(selectedWeek.toUpperCase())}</h2><p>Từ ngày ${esc(formatDutyDate(weekStartDate))} đến ngày ${esc(formatDutyDate(weekEndDate))}</p><p>Hình thức: ${esc(modeLabel)}</p><p>Giáo viên chủ nhiệm: ${esc(classConfig.teacherName)}</p><p class="status">Bản in từ lịch đang xem – đối chiếu trạng thái phê duyệt tại Trung tâm kiểm duyệt.</p><table><colgroup><col style="width:12%"><col style="width:7%"><col style="width:34%"><col style="width:27%"><col style="width:20%"></colgroup><thead><tr><th>Thứ / Ngày</th><th>Buổi</th><th>Học sinh trực thường xuyên</th><th>Học sinh trực bổ sung</th><th>Nhiệm vụ &amp; Ghi chú</th></tr></thead><tbody>${rows}</tbody></table><table class="sign"><tr><td><b>Ý KIẾN GVCN</b><br><i class="small">(Ký, ghi rõ họ tên)</i>${gvcnSigBlock}<b>${esc(classConfig.teacherName)}</b></td><td><b>PHÓ LAO ĐỘNG</b><br><i class="small">(Ký, ghi rõ họ tên)</i><div class="space"></div><b>${esc(laborDeputyStudentName)}</b></td></tr></table><script>window.onload = function() { window.print(); };</script></body></html>`;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(html);
      printWindow.document.close();
    } else {
      addToast('Trình duyệt đã chặn cửa sổ bật lên (popup). Vui lòng cho phép popup để in.', 'error');
    }
  };

  const handleDownloadPrintHtml = () => {
    if (!validateScheduleForWrite()) return;
    const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch] || ch));
    const modeLabel = assignmentMode === 'flexible' ? 'Phân công linh hoạt toàn lớp' : assignmentMode === 'team_only' ? `Trực theo tổ ${selectedDutyTeam}` : assignmentMode === 'team_plus_supp' ? `Trực theo tổ ${selectedDutyTeam} + Trực bổ sung` : 'Chỉ trực bổ sung';
    const rows = DUTY_DAYS.flatMap(day => {
      const cfg = daySessions[day];
      const sessions = [...(cfg?.morning ? ['sáng'] : []), ...(cfg?.afternoon ? ['chiều'] : [])];
      return sessions.map(session => {
        const key = `${day}_${session}`;
        const supplemental = supplementalDuties.filter(item => item.dates.includes(day) && item.sessions.includes(session)).map(item => `${item.studentName}${item.task ? ` (${item.task})` : ''}`).join('; ');
        return `<tr><td>${esc(day)}<br>${esc(dayDatesMap[day]?.dateFormatted || '')}</td><td>${esc(session)}</td><td>${esc((regularAssignments[key] || []).join(', ') || '—')}</td><td>${esc(supplemental || '—')}</td><td>${esc(dayNotes[key] || 'Vệ sinh phòng học sạch sẽ')}</td></tr>`;
      });
    }).join('');
    const gvcnSigBlock = classConfig.teacherSignature && includeSignature
      ? `<div style="height:62px; display:flex; align-items:center; justify-content:center; margin: 2px 0;"><img src="${classConfig.teacherSignature}" style="max-height:58px; max-width:180px; object-fit:contain; -webkit-print-color-adjust:exact; print-color-adjust:exact;" /></div>`
      : `<div class="space"></div>`;
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Lịch trực nhật ${esc(selectedWeek)}</title><style>
      @page{size:A4 landscape;margin:12mm} *{box-sizing:border-box} body{font-family:"Times New Roman",serif;color:#111;font-size:12pt;margin:0} h1,h2,p{text-align:center;margin:5px 0} h1{font-size:14pt} h2{font-size:15pt} table{border-collapse:collapse;width:100%;table-layout:fixed;margin-top:14px} th,td{border:1px solid #9aa7b7;padding:7px;vertical-align:top;overflow-wrap:break-word} th{background:#edf2f7} thead{display:table-header-group} tr{break-inside:avoid} .sign{break-inside:avoid;margin-top:16px} .sign td{width:50%;border:0;text-align:center} .space{height:18mm} .small{font-size:10pt} .status{font-size:10pt;text-align:center} @media screen{body{padding:18px}} @media print{body{padding:0}}
      </style></head><body><h1>${esc(classConfig.schoolName)} – LỚP ${esc(classConfig.className)}</h1><p>Năm học ${esc(classConfig.schoolYear)}</p><h2>BẢNG PHÂN CÔNG LỊCH TRỰC NHẬT VÀ VỆ SINH – ${esc(selectedWeek.toUpperCase())}</h2><p>Từ ngày ${esc(formatDutyDate(weekStartDate))} đến ngày ${esc(formatDutyDate(weekEndDate))}</p><p>Hình thức: ${esc(modeLabel)}</p><p>Giáo viên chủ nhiệm: ${esc(classConfig.teacherName)}</p><p class="status">Bản in từ lịch đang xem – đối chiếu trạng thái phê duyệt tại Trung tâm kiểm duyệt.</p><table><colgroup><col style="width:12%"><col style="width:7%"><col style="width:34%"><col style="width:27%"><col style="width:20%"></colgroup><thead><tr><th>Thứ / Ngày</th><th>Buổi</th><th>Học sinh trực thường xuyên</th><th>Học sinh trực bổ sung</th><th>Nhiệm vụ &amp; Ghi chú</th></tr></thead><tbody>${rows}</tbody></table><table class="sign"><tr><td><b>Ý KIẾN GVCN</b><br><i class="small">(Ký, ghi rõ họ tên)</i>${gvcnSigBlock}<b>${esc(classConfig.teacherName)}</b></td><td><b>PHÓ LAO ĐỘNG</b><br><i class="small">(Ký, ghi rõ họ tên)</i><div class="space"></div><b>${esc(laborDeputyStudentName)}</b></td></tr></table></body></html>`;
    try {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `LICH_TRUC_NHAT_${classConfig.className}_${selectedWeek.replace(/\s+/g, '_')}.html`;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      addToast('Đã yêu cầu tải bản in HTML. Kiểm tra thư mục tải xuống.', 'success');
    } catch (err) { console.error('[LABOR_HTML_EXPORT_ERROR]', err); addToast('Không tạo được bản in HTML.', 'error'); }
  };

  const [targetKeyForAdd, setTargetKeyForAdd] = useState<string>('Thứ Hai_sáng'); // `${day}_${session}`
  const [addStudentSearch, setAddStudentSearch] = useState('');
  const [addStudentTeamFilter, setAddStudentTeamFilter] = useState('all');
  const [selectedAddStudentIds, setSelectedAddStudentIds] = useState<string[]>([]);

  // Supplemental modal state
  const [suppStudentSearch, setSuppStudentSearch] = useState('');
  const [suppFilterTeam, setSuppFilterTeam] = useState<string>('all');
  const [selectedSuppStudentIds, setSelectedSuppStudentIds] = useState<string[]>([]);
  const [suppDates, setSuppDates] = useState<string[]>(['Thứ Hai']);
  const [suppSessions, setSuppSessions] = useState<string[]>(['sáng']); // ['sáng'] | ['chiều'] | ['sáng', 'chiều']
  const [suppTask, setSuppTask] = useState('Quét lớp');
  const [suppReason, setSuppReason] = useState('');
  const [suppNotes, setSuppNotes] = useState('');

  // Eligible students for duty based on assignmentMode and selectedDutyTeam
  const availableDutyStudents = useMemo(() => {
    if (assignmentMode === 'supp_only') return [];
    if ((assignmentMode === 'team_only' || assignmentMode === 'team_plus_supp') && selectedDutyTeam) {
      const tNum = Number(selectedDutyTeam);
      return students.filter((s) => Number(s.team) === tNum);
    }
    return students;
  }, [students, assignmentMode, selectedDutyTeam]);

  // Auto assign regular duty with exact studentsPerShift per active session
  const handleAutoAssignRegular = () => {
    if (availableDutyStudents.length === 0) {
      addToast('Không có học sinh phù hợp với tổ đã chọn.', 'error');
      return;
    }
    const newAssignments: Record<string, string[]> = {};
    let studentIndex = 0;

    daysList.forEach((day) => {
      const cfg = daySessions[day] || { morning: false, afternoon: false };
      const sessionsToAssign: string[] = [];
      if (cfg.morning) sessionsToAssign.push('sáng');
      if (cfg.afternoon) sessionsToAssign.push('chiều');

      sessionsToAssign.forEach((session) => {
        const key = `${day}_${session}`;
        const assigned: string[] = [];
        for (let i = 0; i < Math.max(1, studentsPerShift); i++) {
          const st = availableDutyStudents[studentIndex % availableDutyStudents.length];
          if (st && !assigned.includes(st.fullName)) {
            assigned.push(st.fullName);
          }
          studentIndex++;
        }
        newAssignments[key] = assigned;
      });
    });

    setRegularAssignments(newAssignments);
    addToast(`Đã tự động phân công lịch nháp ${selectedWeek} theo số lượng học sinh thiết lập!`, 'success');
  };

  const handleConfirmAddStudentToSession = () => {
    if (selectedAddStudentIds.length === 0) {
      addToast('Vui lòng chọn ít nhất một học sinh.', 'error');
      return;
    }
    setRegularAssignments((prev) => {
      const currentList = prev[targetKeyForAdd] || [];
      const addedNames = selectedAddStudentIds.map((id) => students.find((s) => s.id === id || s.code === id)?.fullName).filter(Boolean) as string[];
      const merged = Array.from(new Set([...currentList, ...addedNames]));
      return { ...prev, [targetKeyForAdd]: merged };
    });
    setShowAddStudentModal(false);
    setSelectedAddStudentIds([]);
    addToast('Đã thêm học sinh vào buổi trực!', 'success');
  };

  const handleRemoveStudentFromSession = (key: string, studentName: string) => {
    setRegularAssignments((prev) => {
      const list = prev[key] || [];
      return { ...prev, [key]: list.filter((n) => n !== studentName) };
    });
    addToast(`Đã xóa ${studentName} khỏi buổi trực (Hồ sơ học sinh giữ nguyên).`, 'success');
  };

  const handleClearSessionAssignments = (key: string) => {
    setRegularAssignments((prev) => ({ ...prev, [key]: [] }));
    addToast(`Đã xóa phân công của buổi này.`, 'success');
  };

  const handleAddSupplementalDuty = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSuppStudentIds.length === 0) {
      addToast('Vui lòng chọn ít nhất một học sinh trực bổ sung.', 'error');
      return;
    }
    if (suppDates.length === 0 || suppSessions.length === 0) {
      addToast('Vui lòng chọn ít nhất một ngày và một buổi thực hiện.', 'error');
      return;
    }

    const newEntries = selectedSuppStudentIds.map((stId) => {
      const st = students.find((s) => s.id === stId || s.code === stId);
      return {
        id: 'supp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        studentName: st?.fullName || stId,
        studentCode: st?.code || '',
        team: st?.team || 1,
        dates: [...suppDates],
        sessions: [...suppSessions],
        task: suppTask,
        reason: suppReason.trim() || 'Nhiệm vụ phát sinh / hỗ trợ trực nhật',
        notes: suppNotes.trim(),
      };
    });

    setSupplementalDuties((prev) => [...prev, ...newEntries]);
    setShowSupplementalModal(false);
    setSelectedSuppStudentIds([]);
    setSuppReason('');
    setSuppNotes('');
    addToast('Đã thêm học sinh trực nhật bổ sung vào lịch nháp!', 'success');
  };

  // Submit schedule as ticket to Moderation Center (Chờ GVCN duyệt)
  const handleSubmitScheduleToModeration = async () => {
    if (!validateScheduleForWrite()) return;
    if (typeof onSubmitTicket === 'function') {
      const modeLabel = assignmentMode === 'flexible' ? 'Phân công linh hoạt toàn lớp' : assignmentMode === 'team_only' ? `Trực theo tổ ${selectedDutyTeam}` : assignmentMode === 'team_plus_supp' ? `Trực theo tổ ${selectedDutyTeam} + Trực bổ sung` : 'Chỉ trực bổ sung';
      const scheduleData = {
        assignmentMode,
        selectedDutyTeam,
        daySessions,
        studentsPerShift,
        regularAssignments,
        dayNotes,
        supplementalDuties,
        weekStartDate,
        weekEndDate,
        dayDatesMap,
      };
      const schedulePayload = {
        type: 'lich_truc_nhat',
        typeLabel: 'Lịch Trực nhật & Vệ sinh',
        studentName: `Lịch trực ${selectedWeek} (${modeLabel})`,
        category: `Lịch trực nhật linh hoạt (Sáng/Chiều)`,
        weekLabel: selectedWeek,
        date: weekStartDate || new Date().toISOString().split('T')[0],
        description: `Phân công lịch trực ${selectedWeek} (${modeLabel}) theo ngày và buổi học (Sáng/Chiều) từ ${weekStartDate || '—'} đến ${weekEndDate || '—'} với ${supplementalDuties.length} lượt trực bổ sung. Chờ GVCN duyệt.`,
        submittedByRole: membership.roles?.includes('lop_pho_lao_dong') ? 'lop_pho_lao_dong' : (membership.roles?.[0] || 'lop_pho_lao_dong'),
        submittedByTitle: 'Phó lao động',
        submittedByUid: currentUserUid,
        status: 'pending', // Mặc định CHỜ GVCN DUYỆT tại Trung tâm kiểm duyệt
        scheduleData,
        createdAtMs: Date.now(),
      };
      try {
        const success = await onSubmitTicket(schedulePayload);
        if (success) {
          addToast('Đã gửi Lịch trực nhật lên Trung tâm kiểm duyệt (Chờ GVCN duyệt)!', 'success');
        }
      } catch (err) {
        addToast('Lỗi gửi lịch trực nhật. Vui lòng thử lại.', 'error');
      }
    } else {
      addToast('Chưa kết nối chức năng gửi/lưu lịch.', 'error');
    }
  };

  // Duty counts statistics per student (Regular vs Supplemental)
  const studentDutyStats = useMemo(() => {
    const stats: Record<string, { regular: number; supplemental: number }> = {};
    students.forEach((s) => {
      stats[s.fullName] = { regular: 0, supplemental: 0 };
    });

    Object.values(regularAssignments).forEach((names) => {
      names.forEach((name) => {
        if (!stats[name]) stats[name] = { regular: 0, supplemental: 0 };
        stats[name].regular += 1; // each shift count
      });
    });

    supplementalDuties.forEach((item) => {
      if (!stats[item.studentName]) stats[item.studentName] = { regular: 0, supplemental: 0 };
      stats[item.studentName].supplemental += item.dates.length * item.sessions.length;
    });

    return stats;
  }, [students, regularAssignments, supplementalDuties]);

  // Total duty shifts this week
  const totalDutyShifts = useMemo(() => {
    let count = 0;
    Object.values(regularAssignments).forEach((list) => {
      count += list.length;
    });
    supplementalDuties.forEach((item) => {
      count += item.dates.length * item.sessions.length;
    });
    return count;
  }, [regularAssignments, supplementalDuties]);

  const filteredAddStudents = useMemo(() => {
    return students.filter((s) => {
      const matchName = s.fullName.toLowerCase().includes(addStudentSearch.toLowerCase()) || s.code.toLowerCase().includes(addStudentSearch.toLowerCase());
      const matchTeam = addStudentTeamFilter === 'all' || Number(s.team) === Number(addStudentTeamFilter);
      return matchName && matchTeam;
    });
  }, [students, addStudentSearch, addStudentTeamFilter]);

  const filteredSuppStudents = useMemo(() => {
    return students.filter((s) => {
      const matchName = s.fullName.toLowerCase().includes(suppStudentSearch.toLowerCase()) || s.code.toLowerCase().includes(suppStudentSearch.toLowerCase());
      const matchTeam = suppFilterTeam === 'all' || Number(s.team) === Number(suppFilterTeam);
      return matchName && matchTeam;
    });
  }, [students, suppStudentSearch, suppFilterTeam]);

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            <span>Lịch Trực Nhật Linh Hoạt (Sáng / Chiều) – Lớp {classConfig.className}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Thiết lập buổi học trong tuần, số học sinh trực mỗi buổi, phân công linh hoạt và gửi GVCN duyệt.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
            <span>Tuần từ (Thứ Hai):</span>
            <input
              type="date"
              value={weekStartDate}
              onChange={(e) => setWeekStartDate(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono font-bold bg-white"
            />
          </div>

          <select
            value={selectedWeek}
            onChange={(e) => setSelectedWeek(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 font-bold text-xs bg-slate-50 text-slate-800"
          >
            {Array.from({ length: 35 }, (_, wIdx) => `Tuần ${wIdx + 1}`).map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <select
              value={assignmentMode}
              onChange={(e) => { setAssignmentMode(e.target.value as any); setLegacyMode(false); }}
              className="px-3 py-2 rounded-xl border border-emerald-300 font-bold text-xs bg-emerald-50 text-emerald-900"
            >
              <option value="flexible">Phân công linh hoạt toàn lớp</option>
              <option value="team_only">Trực nhật theo tổ</option>
              <option value="team_plus_supp">Trực theo tổ + Trực bổ sung</option>
              <option value="supp_only">Chỉ trực bổ sung (Không bắt buộc tổ)</option>
            </select>

            {(assignmentMode === 'team_only' || assignmentMode === 'team_plus_supp') && (
              <select
                value={selectedDutyTeam}
                onChange={(e) => setSelectedDutyTeam(e.target.value)}
                className="px-3 py-2 rounded-xl border border-teal-300 font-bold text-xs bg-teal-50 text-teal-900"
              >
                <option value="">-- Chọn tổ --</option>
                <option value="1">Tổ 1</option>
                <option value="2">Tổ 2</option>
                <option value="3">Tổ 3</option>
                <option value="4">Tổ 4</option>
              </select>
            )}
          </div>

          <button
            onClick={() => setShowSupplementalModal(true)}
            className="px-3.5 py-2 rounded-xl bg-teal-700 text-white hover:bg-teal-800 text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Trực bổ sung</span>
          </button>
          <button
            onClick={handleSubmitScheduleToModeration}
            className="px-4 py-2 rounded-xl bg-amber-600 text-white hover:bg-amber-700 text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Gửi GVCN Duyệt</span>
          </button>
          <button
            onClick={async () => {
              if (!validateScheduleForWrite()) return;
              if (typeof onSaveScheduleDraft === 'function') {
                const nowMs = Date.now();
                const updatedAtFormatted = new Date(nowMs).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date(nowMs).toLocaleDateString('vi-VN');
                await onSaveScheduleDraft(selectedWeek, {
                  assignmentMode,
                  selectedDutyTeam,
                  daySessions,
                  studentsPerShift,
                  regularAssignments,
                  dayNotes,
                  supplementalDuties,
                  weekStartDate,
                  weekEndDate,
                  dayDatesMap,
                  updatedAtMs: nowMs,
                  updatedAtFormatted,
                });
              } else {
                addToast('Chưa kết nối chức năng gửi/lưu lịch.', 'error');
              }
            }}
            className="px-3 py-2 rounded-xl bg-teal-50 text-teal-800 hover:bg-teal-100 text-xs font-bold border border-teal-200 flex items-center gap-1"
          >
            <span>Lưu nháp</span>
          </button>
          {scheduleDrafts && scheduleDrafts[selectedWeek] ? (
            <button
              onClick={handleManualRestoreClick}
              title={scheduleDrafts[selectedWeek]?.updatedAtFormatted ? `Lưu gần nhất: ${scheduleDrafts[selectedWeek].updatedAtFormatted}` : 'Bản nháp đã lưu'}
              className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold border border-emerald-200 flex items-center gap-1"
            >
              <span>Khôi phục bản nháp đã lưu</span>
              {scheduleDrafts[selectedWeek]?.updatedAtFormatted && (
                <span className="text-[10px] bg-emerald-100 text-emerald-900 px-1 rounded font-mono">
                  ({scheduleDrafts[selectedWeek].updatedAtFormatted})
                </span>
              )}
            </button>
          ) : (
            <button
              onClick={() => addToast(`Chưa có bản nháp nào được lưu trên Firestore cho ${selectedWeek}.`, 'error')}
              className="px-3 py-2 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold border border-slate-200 cursor-not-allowed"
              title="Chưa có bản nháp được lưu"
            >
              <span>Khôi phục bản nháp đã lưu</span>
            </button>
          )}
          <button
            onClick={handleDeleteDraftClick}
            className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold border border-rose-200 flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa nháp</span>
          </button>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 select-none cursor-pointer">
            <input
              type="checkbox"
              checked={includeSignature}
              onChange={(e) => setIncludeSignature(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
            />
            <span>Kèm chữ ký GVCN khi in</span>
          </label>
          <button
            onClick={handlePrintClick}
            className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In lịch</span>
          </button>
          <button
            onClick={() => onNavigate('labor_dashboard')}
            className="px-3 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
          >
            ← Tổng quan
          </button>
        </div>
      </div>

      {legacyMode && <div className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs">Bản nháp từ phiên bản khác: danh sách được giữ nguyên khi đọc; vui lòng chọn lại hình thức phân công. <button type="button" className="underline font-bold" onClick={() => setLegacyMode(false)}>Xác nhận phân công linh hoạt toàn lớp</button></div>}
      {draftIssues.length > 0 && <div className="p-3 rounded-xl bg-rose-50 text-rose-900 text-xs">{draftIssues.join(' ')} Bản gốc vẫn được giữ trên máy chủ; chưa cho phép lưu đè.</div>}
      {!isDutyMonday(weekStartDate) && <div className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs">Chọn ngày Thứ Hai đúng với tuần đã chọn trước khi lưu hoặc gửi. Không tự gán ngày cho lịch hồi cứu.</div>}
      {/* 1. Thiết lập lịch học trong tuần (Sáng / Chiều) & Số học sinh trực nhật */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <Sun className="w-4 h-4 text-amber-500" />
          <span>1. Thiết lập buổi học trong tuần (Sáng / Chiều)</span>
        </h3>
        <p className="text-xs text-slate-500">Tích chọn buổi học thực tế cho từng ngày từ Thứ Hai đến Thứ Bảy:</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {daysList.map((day) => {
            const cfg = daySessions[day] || { morning: true, afternoon: false };
            return (
              <div key={day} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800 text-xs">{day} {dayDatesMap[day]?.dateFormatted || '(chưa chọn ngày)'}</div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.morning}
                      onChange={(e) =>
                        setDaySessions({
                          ...daySessions,
                          [day]: { ...cfg, morning: e.target.checked },
                        })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span className="flex items-center gap-1 text-slate-700"><Sun className="w-3.5 h-3.5 text-amber-500" /> Buổi sáng</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cfg.afternoon}
                      onChange={(e) =>
                        setDaySessions({
                          ...daySessions,
                          [day]: { ...cfg, afternoon: e.target.checked },
                        })
                      }
                      className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                    />
                    <span className="flex items-center gap-1 text-slate-700"><Moon className="w-3.5 h-3.5 text-indigo-500" /> Buổi chiều</span>
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* 2. Số học sinh trực nhật & Nút Tự động phân công ngay phía trên */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold text-slate-800">Số học sinh trực nhật mỗi buổi:</label>
            <div className="flex items-center border border-slate-300 rounded-xl bg-white overflow-hidden shadow-2xs">
              <button
                type="button"
                onClick={() => setStudentsPerShift((p) => Math.max(1, p - 1))}
                className="px-3 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-xs"
              >
                -
              </button>
              <input
                type="number"
                min={1}
                max={15}
                value={studentsPerShift}
                onChange={(e) => setStudentsPerShift(Math.max(1, Number(e.target.value) || 1))}
                className="w-12 text-center text-xs font-bold focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setStudentsPerShift((p) => p + 1)}
                className="px-3 py-1 bg-slate-100 text-slate-700 hover:bg-slate-200 font-bold text-xs"
              >
                +
              </button>
            </div>
          </div>

          <button
            onClick={handleAutoAssignRegular}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold flex items-center gap-2 shadow-sm"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Tự động phân công lịch nháp</span>
          </button>
        </div>
      </div>

      {/* Schedule Table View by Day & Session */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">Bảng Lịch Trực Nhật Chi Tiết – {selectedWeek}</h3>
          <span className="text-xs text-slate-500 font-medium">Tổng số lượt trực tuần: {totalDutyShifts} lượt</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                <th className="p-3.5 font-bold w-32">Ngày / Thứ</th>
                <th className="p-3.5 font-bold w-28">Buổi học</th>
                <th className="p-3.5 font-bold">Học sinh trực thường xuyên</th>
                <th className="p-3.5 font-bold">Học sinh trực bổ sung</th>
                <th className="p-3.5 font-bold w-48">Nhiệm vụ & Ghi chú</th>
                <th className="p-3.5 font-bold text-center w-32">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {daysList.map((day) => {
                const cfg = daySessions[day] || { morning: false, afternoon: false };
                const activeSessions: string[] = [];
                if (cfg.morning) activeSessions.push('sáng');
                if (cfg.afternoon) activeSessions.push('chiều');

                if (activeSessions.length === 0) return null;

                return activeSessions.map((session, sIdx) => {
                  const key = `${day}_${session}`;
                  const regularList = regularAssignments[key] || [];
                  const suppForSession = supplementalDuties.filter((item) => item.dates.includes(day) && item.sessions.includes(session));

                  return (
                    <tr key={key} className="hover:bg-slate-50/80 transition-colors">
                      {sIdx === 0 && (
                        <td rowSpan={activeSessions.length} className="p-3.5 font-bold text-slate-900 whitespace-nowrap align-top bg-slate-50/50 border-r border-slate-100">
                          <div>{day}</div>
                          <div className="text-[11px] font-normal text-slate-500 font-mono mt-0.5">{dayDatesMap[day]?.dateFormatted || ''}</div>
                        </td>
                      )}
                      <td className="p-3.5 font-bold text-slate-700 capitalize flex items-center gap-1.5 align-top">
                        {session === 'sáng' ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
                        <span>{session}</span>
                      </td>
                      <td className="p-3.5 text-slate-800 align-top">
                        {regularList.length === 0 ? (
                          <span className="text-slate-400 italic">Chưa phân công</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {regularList.map((name, i) => (
                              <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-medium border border-emerald-200">
                                <span>{name}</span>
                                <button
                                  onClick={() => handleRemoveStudentFromSession(key, name)}
                                  className="text-emerald-700 hover:text-rose-600 font-bold"
                                  title="Xóa học sinh"
                                >
                                  ×
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-slate-800 align-top">
                        {suppForSession.length === 0 ? (
                          <span className="text-slate-400 italic">Không có</span>
                        ) : (
                          <div className="space-y-1">
                            {suppForSession.map((supp) => (
                              <div key={supp.id} className="px-2.5 py-1 rounded-lg bg-teal-50 text-teal-900 font-medium border border-teal-200 flex items-center justify-between">
                                <span>{supp.studentName} (Tổ {supp.team}) – {supp.task}</span>
                                <button
                                  onClick={() => setSupplementalDuties((prev) => prev.filter((p) => p.id !== supp.id))}
                                  className="text-rose-600 hover:text-rose-800 text-[10px] ml-2 font-bold"
                                >
                                  Xóa
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3.5 text-slate-700 align-top space-y-1.5">
                        <input
                          type="text"
                          value={dayNotes[key] || ''}
                          onChange={(e) => setDayNotes({ ...dayNotes, [key]: e.target.value })}
                          placeholder="Nhiệm vụ / Ghi chú buổi..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="p-3.5 text-center align-top">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => {
                              setTargetKeyForAdd(key);
                              setShowAddStudentModal(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-bold"
                          >
                            + Thêm
                          </button>
                          <button
                            onClick={() => handleClearSessionAssignments(key)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 text-[11px] font-bold"
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Thống kê lượt trực của học sinh */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>Thống kê số lượt trực của học sinh ({selectedWeek})</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {students.map((st) => {
            const counts = studentDutyStats[st.fullName] || { regular: 0, supplemental: 0 };
            if (counts.regular === 0 && counts.supplemental === 0) return null;
            return (
              <div key={st.id || st.code} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900">{st.fullName}</div>
                  <div className="text-[11px] text-slate-500">Tổ {st.team} • {st.code}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-emerald-700">{counts.regular} buổi thường xuyên</div>
                  {counts.supplemental > 0 && (
                    <div className="text-[11px] font-bold text-teal-700">{counts.supplemental} buổi bổ sung</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Thêm Học Sinh Vào Buổi */}
      {showAddStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                Thêm học sinh trực nhật buổi ({targetKeyForAdd.replace('_', ' – ')})
              </h3>
              <button onClick={() => setShowAddStudentModal(false)} className="text-slate-400 hover:text-slate-600 font-bold">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={addStudentSearch}
                    onChange={(e) => setAddStudentSearch(e.target.value)}
                    placeholder="Tìm tên hoặc mã học sinh..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <select
                  value={addStudentTeamFilter}
                  onChange={(e) => setAddStudentTeamFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                >
                  <option value="all">Tất cả tổ</option>
                  <option value="1">Tổ 1</option>
                  <option value="2">Tổ 2</option>
                  <option value="3">Tổ 3</option>
                  <option value="4">Tổ 4</option>
                </select>
              </div>

              <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-2xl p-2 space-y-1 bg-slate-50">
                {filteredAddStudents.map((st) => {
                  const isChecked = selectedAddStudentIds.includes(st.id || st.code);
                  return (
                    <label key={st.id || st.code} className="flex items-center justify-between p-2 rounded-xl hover:bg-white cursor-pointer">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const val = st.id || st.code;
                            if (e.target.checked) setSelectedAddStudentIds((prev) => [...prev, val]);
                            else setSelectedAddStudentIds((prev) => prev.filter((id) => id !== val));
                          }}
                          className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                        />
                        <span className="text-xs font-bold text-slate-800">{st.fullName}</span>
                      </div>
                      <span className="text-[11px] text-slate-500">Tổ {st.team} • {st.code}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  onClick={() => setShowAddStudentModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  onClick={handleConfirmAddStudentToSession}
                  className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm"
                >
                  Xác nhận Thêm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm Trực Bổ Sung */}
      {showSupplementalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-teal-700" />
                <span>Thêm học sinh trực nhật bổ sung ({selectedWeek})</span>
              </h3>
              <button
                onClick={() => setShowSupplementalModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSupplementalDuty} className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={suppStudentSearch}
                    onChange={(e) => setSuppStudentSearch(e.target.value)}
                    placeholder="Tìm tên hoặc mã học sinh..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
                  />
                </div>
                <select
                  value={suppFilterTeam}
                  onChange={(e) => setSuppFilterTeam(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                >
                  <option value="all">Tất cả các tổ</option>
                  <option value="1">Tổ 1</option>
                  <option value="2">Tổ 2</option>
                  <option value="3">Tổ 3</option>
                  <option value="4">Tổ 4</option>
                </select>
              </div>

              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-2xl p-3 space-y-1 bg-slate-50">
                {filteredSuppStudents.map((st) => {
                  const isChecked = selectedSuppStudentIds.includes(st.id || st.code);
                  return (
                    <label
                      key={st.id || st.code}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-white cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const val = st.id || st.code;
                            if (e.target.checked) setSelectedSuppStudentIds((prev) => [...prev, val]);
                            else setSelectedSuppStudentIds((prev) => prev.filter((id) => id !== val));
                          }}
                          className="rounded text-teal-600 focus:ring-teal-500 w-4 h-4"
                        />
                        <span className="text-xs font-bold text-slate-800">{st.fullName}</span>
                      </div>
                      <span className="text-[11px] text-slate-500">Tổ {st.team} • {st.code}</span>
                    </label>
                  );
                })}
              </div>

              {/* Select Days */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Chọn ngày thực hiện:</label>
                <div className="flex flex-wrap gap-2">
                  {daysList.map((day) => {
                    const isSelected = suppDates.includes(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => {
                          if (isSelected) setSuppDates((prev) => prev.filter((d) => d !== day));
                          else setSuppDates((prev) => [...prev, day]);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          isSelected
                            ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Select Sessions */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">Chọn buổi học:</label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={suppSessions.includes('sáng')}
                      onChange={(e) => {
                        if (e.target.checked) setSuppSessions((prev) => Array.from(new Set([...prev, 'sáng'])));
                        else setSuppSessions((prev) => prev.filter((s) => s !== 'sáng'));
                      }}
                      className="rounded text-teal-600 w-4 h-4"
                    />
                    <span>Buổi sáng</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={suppSessions.includes('chiều')}
                      onChange={(e) => {
                        if (e.target.checked) setSuppSessions((prev) => Array.from(new Set([...prev, 'chiều'])));
                        else setSuppSessions((prev) => prev.filter((s) => s !== 'chiều'));
                      }}
                      className="rounded text-teal-600 w-4 h-4"
                    />
                    <span>Buổi chiều</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nhiệm vụ trực bổ sung</label>
                  <select
                    value={suppTask}
                    onChange={(e) => setSuppTask(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-slate-50"
                  >
                    <option value="Quét lớp">Quét lớp</option>
                    <option value="Lau bảng">Lau bảng</option>
                    <option value="Đổ rác">Đổ rác</option>
                    <option value="Sắp xếp bàn ghế">Sắp xếp bàn ghế</option>
                    <option value="Vệ sinh hành lang">Vệ sinh hành lang</option>
                    <option value="Vệ sinh khu vực được giao">Vệ sinh khu vực được giao</option>
                    <option value="Nhiệm vụ khác">Nhiệm vụ khác</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Lý do / Khắc phục vi phạm</label>
                  <input
                    type="text"
                    value={suppReason}
                    onChange={(e) => setSuppReason(e.target.value)}
                    placeholder="VD: Khắc phục lỗi trực nhật không sạch..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú (Tùy chọn)</label>
                <input
                  type="text"
                  value={suppNotes}
                  onChange={(e) => setSuppNotes(e.target.value)}
                  placeholder="Ghi chú thêm cho GVCN..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-teal-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowSupplementalModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-700 text-white hover:bg-teal-800 rounded-xl text-xs font-bold shadow-sm"
                >
                  Thêm Trực Bổ Sung
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Khu vực In lịch thực tế (A4 ngang print view) */}
      <div className="hidden print:block space-y-4 p-8 bg-white text-black text-xs font-sans">
        <div className="text-center space-y-1 pb-4 border-b border-slate-300">
          <div className="font-bold uppercase text-sm">{classConfig.schoolName} • Lớp {classConfig.className}</div>
          <div className="text-base font-extrabold text-[#102744]">BẢNG PHÂN CÔNG LỊCH TRỰC NHẬT VÀ VỆ SINH — {selectedWeek.toUpperCase()}</div>
          <div className="text-slate-600">
            Khoảng thời gian: Từ ngày <strong>{weekStartDate ? formatDutyDate(weekStartDate) : '—'}</strong> đến ngày <strong>{weekEndDate ? formatDutyDate(weekEndDate) : '—'}</strong>
          </div>
          <div className="text-slate-600">Hình thức phân công: <strong>{assignmentMode === 'flexible' ? 'Phân công linh hoạt toàn lớp' : assignmentMode === 'team_only' ? `Trực theo tổ ${selectedDutyTeam}` : assignmentMode === 'team_plus_supp' ? `Trực theo tổ ${selectedDutyTeam} + Trực bổ sung` : 'Chỉ trực bổ sung'}</strong></div>
          <div className="pt-1 font-bold text-amber-700">
            {scheduleDrafts?.[selectedWeek] ? 'TRẠNG THÁI: ĐÃ LƯU NHÁP' : 'TRẠNG THÁI: CHƯA ĐƯỢC PHÊ DUYỆT'}
          </div>
        </div>

        <table className="w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-800">
              <th className="border border-slate-300 p-2">Thứ / Ngày</th>
              <th className="border border-slate-300 p-2">Buổi</th>
              <th className="border border-slate-300 p-2">Học sinh trực thường xuyên</th>
              <th className="border border-slate-300 p-2">Học sinh trực bổ sung</th>
              <th className="border border-slate-300 p-2">Nhiệm vụ & Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {daysList.map((day) => {
              const cfg = daySessions[day] || { morning: false, afternoon: false };
              const activeSessions: string[] = [];
              if (cfg.morning) activeSessions.push('sáng');
              if (cfg.afternoon) activeSessions.push('chiều');
              if (activeSessions.length === 0) return null;

              const dayDateStr = dayDatesMap[day]?.dateFormatted || '';

              return activeSessions.map((session, sIdx) => {
                const key = `${day}_${session}`;
                const regularList = regularAssignments[key] || [];
                const suppForSession = supplementalDuties.filter((item) => item.dates.includes(day) && item.sessions.includes(session));

                return (
                  <tr key={key}>
                    {sIdx === 0 && (
                      <td rowSpan={activeSessions.length} className="border border-slate-300 p-2 font-bold align-top">
                        {day} <br/><span className="font-normal text-[11px]">{dayDateStr}</span>
                      </td>
                    )}
                    <td className="border border-slate-300 p-2 capitalize align-top">{session}</td>
                    <td className="border border-slate-300 p-2 align-top">{regularList.join(', ') || '—'}</td>
                    <td className="border border-slate-300 p-2 align-top">
                      {suppForSession.length === 0 ? '—' : suppForSession.map(s => `${s.studentName} (${s.task})`).join('; ')}
                    </td>
                    <td className="border border-slate-300 p-2 align-top">{dayNotes[key] || 'Vệ sinh phòng học sạch sẽ'}</td>
                  </tr>
                );
              });
            })}
          </tbody>
        </table>

        <div className="flex justify-between pt-8 text-center text-xs">
          <div>
            <div className="font-bold">Ý KIẾN GVCN</div>
            <div className="h-16 flex items-center justify-center">
              {classConfig.teacherSignature && includeSignature ? (
                <img src={classConfig.teacherSignature} alt="Chữ ký GVCN" className="max-h-14 object-contain" />
              ) : null}
            </div>
            <div className="font-bold">{classConfig.teacherName}</div>
          </div>
          <div>
            <div className="font-bold">PHÓ LAO ĐỘNG</div>
            <div className="h-16"></div>
            <div className="font-bold">Người lập lịch</div>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <Trash2 className="w-6 h-6" />
              <h3 className="text-lg font-extrabold text-slate-900">Xác nhận xóa bản nháp</h3>
            </div>
            <p className="text-xs text-slate-600">
              Bạn có chắc chắn muốn xóa bản nháp <strong>{selectedWeek}</strong> trên Firestore không? Hành động này sẽ xóa dữ liệu nháp của tuần này nhưng không ảnh hưởng đến lịch đã được duyệt hoặc phiếu gửi GVCN.
            </p>
            <div className="flex justify-end gap-3 pt-3">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
              >
                Hủy
              </button>
              <button
                onClick={handleConfirmDeleteDraft}
                className="px-4 py-2 bg-rose-600 text-white hover:bg-rose-700 rounded-xl text-xs font-bold shadow-sm"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Confirmation Modal (Dirty state replacement) */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-emerald-600">
              <Sparkles className="w-6 h-6" />
              <h3 className="text-lg font-extrabold text-slate-900">Xác nhận khôi phục bản nháp</h3>
            </div>
            <p className="text-xs text-slate-600">
              Đang có dữ liệu thay đổi chưa lưu trên màn hình. Bạn có muốn thay thế toàn bộ dữ liệu đang nhập bằng bản nháp đã lưu gần nhất ({scheduleDrafts?.[selectedWeek]?.updatedAtFormatted || 'gần đây'}) không?
            </p>
            <div className="flex justify-end gap-3 pt-3">
              <button
                onClick={() => setShowRestoreModal(false)}
                className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
              >
                Hủy
              </button>
              <button
                onClick={() => executeRestoreDraft(scheduleDrafts?.[selectedWeek])}
                className="px-4 py-2 bg-emerald-600 text-white hover:bg-emerald-700 rounded-xl text-xs font-bold shadow-sm"
              >
                Đồng ý khôi phục
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl space-y-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-wider text-teal-700">{classConfig.schoolName} • Lớp {classConfig.className}</div>
                <h3 className="text-xl font-extrabold text-slate-900">Xem trước bản in Lịch trực nhật — {selectedWeek.toUpperCase()}</h3>
              </div>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeSignature}
                    onChange={(e) => setIncludeSignature(e.target.checked)}
                    className="rounded border-slate-300 text-teal-600 focus:ring-teal-500 w-4 h-4"
                  />
                  <span>Kèm chữ ký GVCN</span>
                </label>
                <button onClick={handleDirectPrint} className="px-4 py-2 rounded-xl bg-[#0C9BA6] text-white hover:bg-teal-700 text-xs font-bold flex items-center gap-1.5 shadow-sm">
                  <Printer className="w-4 h-4" />
                  <span>In / Lưu PDF</span>
                </button>
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold"
                >
                  Đóng
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-600">Nhấn In / Lưu PDF, chọn khổ giấy A4 ngang và bỏ Đầu trang & chân trang để in trực tiếp hoặc Lưu dưới dạng PDF.</p>
            {/* Print Preview Content */}
            <div id="labor-print-preview-container" className="space-y-4 p-6 bg-slate-50 rounded-2xl border border-slate-200 text-xs font-sans text-slate-900">
              <div className="text-center space-y-1 pb-4 border-b border-slate-300">
                <div className="font-bold uppercase text-sm">{classConfig.schoolName} • Lớp {classConfig.className} • Năm học {classConfig.schoolYear}</div>
                <div className="text-base font-extrabold text-[#102744]">BẢNG PHÂN CÔNG LỊCH TRỰC NHẬT VÀ VỆ SINH — {selectedWeek.toUpperCase()}</div>
                <div className="text-slate-600">
                  Khoảng thời gian: Từ ngày <strong>{weekStartDate ? formatDutyDate(weekStartDate) : '—'}</strong> đến ngày <strong>{weekEndDate ? formatDutyDate(weekEndDate) : '—'}</strong>
                </div>
                <div className="text-slate-600">Hình thức phân công: <strong>{assignmentMode === 'flexible' ? 'Phân công linh hoạt toàn lớp' : assignmentMode === 'team_only' ? `Trực theo tổ ${selectedDutyTeam}` : assignmentMode === 'team_plus_supp' ? `Trực theo tổ ${selectedDutyTeam} + Trực bổ sung` : 'Chỉ trực bổ sung'}</strong></div>
              </div>

              <table className="w-full border-collapse border border-slate-400 text-xs bg-white">
                <thead>
                  <tr className="bg-slate-100 text-slate-800">
                    <th className="border border-slate-300 p-2">Thứ / Ngày</th>
                    <th className="border border-slate-300 p-2">Buổi</th>
                    <th className="border border-slate-300 p-2">Học sinh trực thường xuyên</th>
                    <th className="border border-slate-300 p-2">Học sinh trực bổ sung</th>
                    <th className="border border-slate-300 p-2">Nhiệm vụ & Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {daysList.map((day) => {
                    const cfg = daySessions[day] || { morning: false, afternoon: false };
                    const activeSessions: string[] = [];
                    if (cfg.morning) activeSessions.push('sáng');
                    if (cfg.afternoon) activeSessions.push('chiều');
                    if (activeSessions.length === 0) return null;

                    const dayDateStr = dayDatesMap[day]?.dateFormatted || '';

                    return activeSessions.map((session, sIdx) => {
                      const key = `${day}_${session}`;
                      const regularList = regularAssignments[key] || [];
                      const suppForSession = supplementalDuties.filter((item) => item.dates.includes(day) && item.sessions.includes(session));

                      return (
                        <tr key={key}>
                          {sIdx === 0 && (
                            <td rowSpan={activeSessions.length} className="border border-slate-300 p-2 font-bold align-top bg-slate-50">
                              {day} <br/><span className="font-normal text-[11px]">{dayDateStr}</span>
                            </td>
                          )}
                          <td className="border border-slate-300 p-2 capitalize align-top">{session}</td>
                          <td className="border border-slate-300 p-2 align-top">{regularList.join(', ') || '—'}</td>
                          <td className="border border-slate-300 p-2 align-top">
                            {suppForSession.length === 0 ? '—' : suppForSession.map(s => `${s.studentName} (${s.task})`).join('; ')}
                          </td>
                          <td className="border border-slate-300 p-2 align-top">{dayNotes[key] || 'Vệ sinh phòng học sạch sẽ'}</td>
                        </tr>
                      );
                    });
                  })}
                </tbody>
              </table>

              <div className="flex justify-between pt-8 text-center text-xs">
                <div>
                  <div className="font-bold">Ý KIẾN GVCN</div>
                  <div className="h-16 flex items-center justify-center my-1">
                    {classConfig.teacherSignature && includeSignature ? (
                      <img src={classConfig.teacherSignature} alt="Chữ ký GVCN" className="h-14 sm:h-16 max-w-[200px] object-contain border-0" />
                    ) : null}
                  </div>
                  <div className="font-bold">{classConfig.teacherName}</div>
                </div>
                <div>
                  <div className="font-bold">PHÓ LAO ĐỘNG</div>
                  <div className="h-16"></div>
                  <div className="font-bold">{laborDeputyStudentName}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function LaborHygieneTab({
  classConfig, currentUserUid, tickets, hygieneDrafts, addToast, onSubmitTicket, onNavigate, currentWeekLabel,
}: LaborDeputyTabProps) {
  const [week, setWeek] = useState(currentWeekLabel || 'Tuần 1');
  useEffect(() => {
    if (currentWeekLabel) setWeek(currentWeekLabel);
  }, [currentWeekLabel]);
  const [date, setDate] = useState(() => new Date().toLocaleDateString('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'}));
  const [session, setSession] = useState<'sáng'|'chiều'>('sáng');
  const [category, setCategory] = useState('');
  const [notes, setNotes] = useState('');
  const [related, setRelated] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyRef.current) return;
    try {
      const description = formatHygieneIncident({category, notes, weekLabel:week, date, session, related});
      if (!onSubmitTicket) throw new Error('Chưa kết nối chức năng gửi thông tin.');
      busyRef.current = true; setBusy(true);
      const ok = await onSubmitTicket({
        type:'kiem_tra_ve_sinh', typeLabel:'Thông tin sự việc vệ sinh',
        studentName:'Thông tin lao động, vệ sinh', category, weekLabel:week, date, description,
        submittedByRole:'lop_pho_lao_dong', submittedByTitle:'Phó lao động', submittedByUid:currentUserUid,
        status:'pending', createdAtMs:Date.now(),
        hygieneData:{kind:HYGIENE_INFORMATION_KIND, weekLabel:week, sessionLabel:session, notes:notes.trim(), related:related.trim()},
      });
      if (ok === true) {setCategory('');setNotes('');setRelated('');}
    } catch (err) { addToast(err instanceof Error ? err.message : 'Không gửi được thông tin.', 'error'); }
    finally {busyRef.current=false;setBusy(false);}
  };
  const history = tickets.filter(t=>t.type==='kiem_tra_ve_sinh' && t.weekLabel===week);
  return <div className="space-y-5">
    <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-900">Sự việc lao động, vệ sinh – {classConfig.className}</h1>
        <button onClick={()=>onNavigate('labor_schedule')} className="px-3 py-2 bg-teal-100 text-teal-900 rounded-xl text-xs font-bold">Lịch phân công</button>
      </div>
      <p className="text-sm text-slate-600">Chỉ ghi nhận khi phát sinh sự việc cần báo. Nếu vệ sinh tốt, không cần gửi báo cáo. Nội dung này không tự động cộng hoặc trừ điểm thi đua.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs font-bold">Tuần<select className="block w-full p-2 border rounded-lg mt-1" required value={week} onChange={e=>setWeek(e.target.value)}><option value="">Chọn tuần</option>{Array.from({length:35},(_,i)=><option key={i}>Tuần {i+1}</option>)}</select></label>
          <label className="text-xs font-bold">Ngày xảy ra<input className="block w-full p-2 border rounded-lg mt-1" type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
          <label className="text-xs font-bold">Buổi<select className="block w-full p-2 border rounded-lg mt-1" value={session} onChange={e=>setSession(e.target.value as 'sáng'|'chiều')}><option value="sáng">Sáng</option><option value="chiều">Chiều</option></select></label>
        </div>
        <label className="block text-xs font-bold">Nội dung liên quan<select required className="block w-full p-2 border rounded-lg mt-1" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Chọn nội dung</option>{DEFAULT_HYGIENE_REQUIREMENTS.map(x=><option key={x}>{x}</option>)}<option>Sự việc khác</option></select></label>
        <label className="block text-xs font-bold">Người / nhóm liên quan (nếu đã biết)<input maxLength={200} className="block w-full p-2 border rounded-lg mt-1" placeholder="Không bắt buộc; không tự quy trách nhiệm" value={related} onChange={e=>setRelated(e.target.value)}/></label>
        <label className="block text-xs font-bold">Mô tả sự việc<textarea required maxLength={1500} rows={4} className="block w-full p-2 border rounded-lg mt-1" value={notes} onChange={e=>setNotes(e.target.value)}/></label>
        <p className="text-xs text-slate-500">Phản hồi thông tin cần thiết cho tổ trưởng để đối chiếu khi tổng hợp thi đua tuần.</p>
        <button disabled={busy||!week||!category||!notes.trim()} className="px-4 py-2 bg-teal-700 text-white rounded-xl font-bold text-sm disabled:opacity-50" type="submit">{busy?'Đang gửi…':'Gửi thông tin GVCN'}</button>
      </form>
    </div>
    <div className="bg-white rounded-2xl border p-5 space-y-3">
      <h2 className="font-bold">Thông tin đã gửi – {week}</h2>
      {history.length===0?<p className="text-sm text-slate-500">Chưa ghi nhận sự việc; không đồng nghĩa đã xác nhận vệ sinh đạt.</p>:history.map(t=><div key={t.id} className="border rounded-lg p-3 text-sm"><strong>{t.date} · {t.typeLabel}</strong><p className="whitespace-pre-wrap">{t.description}</p></div>)}
      {Object.entries(hygieneDrafts||{}).length>0&&<details className="border-t pt-3"><summary className="text-sm font-bold cursor-pointer">Bản nháp kiểm tra cũ (chỉ xem, bảo toàn dữ liệu)</summary>{Object.entries(hygieneDrafts||{}).map(([key,d])=><details key={key} className="mt-2"><summary>{key}</summary><pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(d,null,2)}</pre></details>)}</details>}
    </div>
  </div>;
}

export function LaborAssetsTab({
  classConfig,
  membership,
  currentUserUid,
  addToast,
  onSubmitTicket,
  onNavigate,
}: LaborDeputyTabProps) {
  const [assets, setAssets] = useState<Array<{
    id: string;
    name: string;
    qty: string;
    location: string;
    status: string;
    notes: string;
    lastInspectionDate?: string;
    inspections?: Array<{
      id: string;
      date: string;
      inspector: string;
      actualQty: number;
      goodCount: number;
      damagedCount: number;
      missingCount: number;
      condition: string;
      notes: string;
      proposedAction: string;
    }>;
  }>>([
    { id: 'as_1', name: 'Bàn ghế học sinh', qty: '45 bộ', location: 'Phòng học 12D6', status: 'Tốt', notes: 'Đầy đủ, chắc chắn', inspections: [] },
    { id: 'as_2', name: 'Bàn ghế giáo viên', qty: '1 bộ', location: 'Bục giảng', status: 'Tốt', notes: 'Sạch sẽ, nguyên vẹn', inspections: [] },
    { id: 'as_3', name: 'Quạt trần phòng học', qty: '6 cái', location: 'Trần phòng học', status: 'Tốt', notes: 'Hoạt động tốt cả 6 quạt', inspections: [] },
    { id: 'as_4', name: 'Bóng đèn tuýp', qty: '8 bóng', location: 'Trần phòng học', status: 'Tốt', notes: 'Sáng đủ ánh sáng', inspections: [] },
    { id: 'as_5', name: 'Rèm cửa sổ', qty: '4 bộ', location: 'Cửa sổ hai bên', status: 'Tốt', notes: 'Sạch sẽ, kéo trơn tru', inspections: [] },
    { id: 'as_6', name: 'Tivi / Máy chiếu', qty: '1 bộ', location: 'Tường chính', status: 'Tốt', notes: 'Kết nối cáp bình thường', inspections: [] },
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showInspectModal, setShowInspectModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [activeAsset, setActiveAsset] = useState<any>(null);

  const [inspDate, setInspDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [actualQty, setActualQty] = useState<number>(1);
  const [goodCount, setGoodCount] = useState<number>(1);
  const [damagedCount, setDamagedCount] = useState<number>(0);
  const [missingCount, setMissingCount] = useState<number>(0);
  const [inspCondition, setInspCondition] = useState<string>('Tốt');
  const [inspNotes, setInspNotes] = useState('');
  const [inspProposedAction, setInspProposedAction] = useState('');

  const [assetName, setAssetName] = useState('');
  const [assetQty, setAssetQty] = useState('');
  const [assetLocation, setAssetLocation] = useState('Phòng học 12D6');
  const [assetStatus, setAssetStatus] = useState('Tốt');
  const [assetNotes, setAssetNotes] = useState('');

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetName.trim() || !assetQty.trim()) {
      addToast('Vui lòng nhập tên tài sản và số lượng.', 'error');
      return;
    }
    const newItem = {
      id: 'as_' + Date.now(),
      name: assetName.trim(),
      qty: assetQty.trim(),
      location: assetLocation.trim(),
      status: assetStatus,
      notes: assetNotes.trim(),
      inspections: [],
    };
    setAssets((prev) => [...prev, newItem]);
    setAssetName('');
    setAssetQty('');
    setAssetNotes('');
    setShowAddModal(false);
    addToast('Đã thêm tài sản mới vào danh mục kiểm kê!', 'success');
  };

  const handleOpenInspect = (item: any) => {
    setActiveAsset(item);
    setInspDate(new Date().toISOString().split('T')[0]);
    setActualQty(1);
    setGoodCount(1);
    setDamagedCount(0);
    setMissingCount(0);
    setInspCondition(item.status || 'Tốt');
    setInspNotes('');
    setInspProposedAction('');
    setShowInspectModal(true);
  };

  const handleSaveInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAsset) return;

    const newInspectionRecord = {
      id: 'insp_' + Date.now(),
      date: inspDate,
      inspector: membership.studentName || 'Phó lao động',
      actualQty: Number(actualQty) || 0,
      goodCount: Number(goodCount) || 0,
      damagedCount: Number(damagedCount) || 0,
      missingCount: Number(missingCount) || 0,
      condition: inspCondition,
      notes: inspNotes.trim(),
      proposedAction: inspProposedAction.trim(),
    };

    setAssets((prev) =>
      prev.map((a) => {
        if (a.id === activeAsset.id) {
          const updatedInspections = [newInspectionRecord, ...(a.inspections || [])];
          return {
            ...a,
            status: inspCondition,
            lastInspectionDate: inspDate,
            inspections: updatedInspections,
          };
        }
        return a;
      })
    );

    setShowInspectModal(false);
    addToast(`Đã cập nhật kiểm tra tài sản "${activeAsset.name}" thành công!`, 'success');
  };

  const handleReportIssue = async (item: { name: string; status: string; location: string }) => {
    if (typeof onSubmitTicket === 'function') {
      const payload = {
        type: 'quan_ly_tai_san' as const,
        typeLabel: 'Đề xuất Xử lý Tài sản',
        studentName: `Phòng học ${classConfig.className}`,
        category: 'Hư hỏng / Cần sửa chữa tài sản',
        date: new Date().toISOString().split('T')[0],
        description: `Báo cáo tình trạng thiết bị "${item.name}" tại ${item.location}: ${item.status}. Kính đề nghị GVCN xem xét xử lý.`,
        submittedByRole: membership.roles?.[0] || 'lop_pho_lao_dong',
        submittedByTitle: 'Phó lao động',
        submittedByUid: currentUserUid,
        status: 'pending' as const,
        createdAtMs: Date.now(),
      };
      await onSubmitTicket(payload);
    } else {
      addToast(`Đã gửi báo cáo sự cố tài sản "${item.name}" cho GVCN.`, 'success');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-cyan-600" />
            <span>Quản lý tài sản phòng học – {classConfig.className}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Kiểm kê định kỳ thiết bị, bàn ghế phòng học và đề xuất sửa chữa.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-cyan-600 text-white hover:bg-cyan-700 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm tài sản</span>
          </button>
          <button
            onClick={() => onNavigate('labor_dashboard')}
            className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
          >
            ← Tổng quan
          </button>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Thêm mục tài sản mới</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddAsset} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên tài sản / Thiết bị</label>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder="Ví dụ: Máy điều hòa, Loa lớp..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số lượng</label>
                  <input
                    type="text"
                    required
                    value={assetQty}
                    onChange={(e) => setAssetQty(e.target.value)}
                    placeholder="Ví dụ: 2 cái, 1 bộ..."
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={assetStatus}
                    onChange={(e) => setAssetStatus(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-bold bg-white text-slate-800"
                  >
                    <option value="Tốt">Tốt</option>
                    <option value="Hư hỏng nhẹ">Hư hỏng nhẹ</option>
                    <option value="Hư hỏng nặng">Hư hỏng nặng</option>
                    <option value="Cần sửa chữa">Cần sửa chữa</option>
                    <option value="Mất">Mất</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Vị trí</label>
                <input
                  type="text"
                  value={assetLocation}
                  onChange={(e) => setAssetLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú</label>
                <textarea
                  rows={2}
                  value={assetNotes}
                  onChange={(e) => setAssetNotes(e.target.value)}
                  placeholder="Ghi chú chi tiết..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 text-xs font-bold shadow-sm"
                >
                  Lưu tài sản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInspectModal && activeAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Cập nhật kiểm tra tài sản</h3>
                <p className="text-xs text-slate-500">{activeAsset.name} — {activeAsset.location}</p>
              </div>
              <button onClick={() => setShowInspectModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveInspection} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ngày kiểm tra</label>
                  <input
                    type="date"
                    required
                    value={inspDate}
                    onChange={(e) => setInspDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tình trạng chung</label>
                  <select
                    value={inspCondition}
                    onChange={(e) => setInspCondition(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-bold bg-white text-slate-800"
                  >
                    <option value="Tốt">Tốt</option>
                    <option value="Hư hỏng nhẹ">Hư hỏng nhẹ</option>
                    <option value="Hư hỏng nặng">Hư hỏng nặng</option>
                    <option value="Cần sửa chữa">Cần sửa chữa</option>
                    <option value="Mất">Mất</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Thực tế</label>
                  <input
                    type="number"
                    min={0}
                    value={actualQty}
                    onChange={(e) => setActualQty(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Số lượng tốt</label>
                  <input
                    type="number"
                    min={0}
                    value={goodCount}
                    onChange={(e) => setGoodCount(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Hư hỏng</label>
                  <input
                    type="number"
                    min={0}
                    value={damagedCount}
                    onChange={(e) => setDamagedCount(parseInt(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Ghi chú kiểm tra</label>
                <textarea
                  rows={2}
                  value={inspNotes}
                  onChange={(e) => setInspNotes(e.target.value)}
                  placeholder="Ghi chú chi tiết tình trạng..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Đề xuất xử lý / Sửa chữa</label>
                <input
                  type="text"
                  value={inspProposedAction}
                  onChange={(e) => setInspProposedAction(e.target.value)}
                  placeholder="Ví dụ: Đề nghị thay bóng đèn mới..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-cyan-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowInspectModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-cyan-600 text-white hover:bg-cyan-700 text-xs font-bold shadow-sm"
                >
                  Lưu kết quả kiểm tra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showHistoryModal && activeAsset && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Lịch sử kiểm tra tài sản</h3>
                <p className="text-xs text-slate-500">{activeAsset.name} — {activeAsset.location}</p>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              {(!activeAsset.inspections || activeAsset.inspections.length === 0) ? (
                <div className="text-center py-8 text-slate-400 text-xs">Chưa có lịch sử kiểm tra nào được ghi nhận.</div>
              ) : (
                activeAsset.inspections.map((insp: any) => (
                  <div key={insp.id} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span>Ngày: {insp.date}</span>
                      <span className={`px-2 py-0.5 rounded text-[11px] ${insp.condition === 'Tốt' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                        {insp.condition}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Thực tế: {insp.actualQty} (Tốt: {insp.goodCount}, Hư: {insp.damagedCount}, Thiếu: {insp.missingCount}) • Người kiểm tra: {insp.inspector}
                    </div>
                    {insp.notes && <div className="text-[11px] text-slate-700 italic">Ghi chú: {insp.notes}</div>}
                    {insp.proposedAction && <div className="text-[11px] text-cyan-700 font-medium">Đề xuất: {insp.proposedAction}</div>}
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowHistoryModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">Danh mục tài sản thiết bị ({assets.length} mục)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {assets.map((item) => (
            <div key={item.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">{item.name}</span>
                  <span className="px-2 py-0.5 rounded bg-cyan-50 text-cyan-800 text-[11px] font-bold">
                    {item.qty}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">Vị trí: {item.location}</div>
                <div className={`text-[11px] font-bold ${item.status === 'Tốt' ? 'text-emerald-600' : 'text-rose-600'}`}>
                  Tình trạng: {item.status}
                </div>
                <div className="text-[11px] text-slate-500">
                  Kiểm tra gần nhất: {item.lastInspectionDate || 'Chưa kiểm tra'}
                </div>
                {item.notes && <div className="text-[11px] text-slate-600 italic">Ghi chú: {item.notes}</div>}
              </div>

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-1">
                <button
                  onClick={() => handleOpenInspect(item)}
                  className="px-2.5 py-1 rounded-lg bg-cyan-50 text-cyan-700 hover:bg-cyan-100 text-[11px] font-bold border border-cyan-200"
                >
                  Kiểm tra
                </button>
                <button
                  onClick={() => {
                    setActiveAsset(item);
                    setShowHistoryModal(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-[11px] font-bold"
                >
                  Lịch sử ({item.inspections?.length || 0})
                </button>
                <button
                  onClick={() => handleReportIssue(item)}
                  className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-[11px] font-bold border border-amber-200 flex items-center gap-1"
                >
                  <Send className="w-3 h-3" />
                  <span>Báo cáo GVCN</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LaborCollectiveTab({
  classConfig,
  membership,
  currentUserUid,
  students,
  addToast,
  onSubmitTicket,
  onNavigate,
}: LaborDeputyTabProps) {
  const [activities, setActivities] = useState<Array<{
    id: string;
    title: string;
    date: string;
    session: string;
    location: string;
    task: string;
    status: string;
  }>>([
    { id: 'act_1', title: 'Tổng vệ sinh sân trường & bồn hoa khu vực A', date: '2026-12-11', session: 'sáng', location: 'Sân trường khu A', task: 'Quét rác, nhổ cỏ, chăm sóc cây', status: 'Đang thực hiện' },
    { id: 'act_2', title: 'Tổng vệ sinh phòng học & hành lang khối 12', date: '2026-12-18', session: 'chiều', location: 'Khu vực hành lang tầng 2', task: 'Cọ rửa sàn, lau kính cửa sổ', status: 'Chưa triển khai' },
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [actTitle, setActTitle] = useState('');
  const [actDate, setActDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [actSession, setActSession] = useState('sáng');
  const [actLocation, setActLocation] = useState('Sân trường THPT Hòa Đa');
  const [actTask, setActTask] = useState('Tổng vệ sinh công ích');

  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actTitle.trim()) {
      addToast('Vui lòng nhập tên hoạt động lao động.', 'error');
      return;
    }
    const newAct = {
      id: 'act_' + Date.now(),
      title: actTitle.trim(),
      date: actDate,
      session: actSession,
      location: actLocation.trim(),
      task: actTask.trim(),
      status: 'Chưa triển khai',
    };
    setActivities((prev) => [...prev, newAct]);
    setActTitle('');
    setShowAddModal(false);
    addToast('Đã lập kế hoạch lao động tập thể thành công!', 'success');
  };

  const handleUpdateStatus = (id: string, newStatus: string) => {
    setActivities((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status: newStatus } : a))
    );
    addToast('Đã cập nhật trạng thái thực hiện hoạt động!', 'success');
  };

  const handleSendCollectiveReport = async (act: any) => {
    if (typeof onSubmitTicket === 'function') {
      const payload = {
        type: 'lao_dong_tap_the' as const,
        typeLabel: 'Báo cáo Lao động Tập thể',
        studentName: act.title,
        category: 'Lao động công ích toàn trường',
        date: act.date,
        description: `Báo cáo hoạt động "${act.title}" tại ${act.location} (${act.session}). Trạng thái: ${act.status}. Nhiệm vụ: ${act.task}. Kính trình GVCN ghi nhận.`,
        submittedByRole: membership.roles?.[0] || 'lop_pho_lao_dong',
        submittedByTitle: 'Phó lao động',
        submittedByUid: currentUserUid,
        status: 'pending' as const,
        createdAtMs: Date.now(),
      };
      await onSubmitTicket(payload);
    } else {
      addToast(`Đã gửi báo cáo lao động tập thể "${act.title}" cho GVCN.`, 'success');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-indigo-600" />
            <span>Lao động tập thể & Công ích – {classConfig.className}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Lập kế hoạch, cập nhật trạng thái thực hiện và theo dõi tham gia lao động công ích.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Lập hoạt động mới</span>
          </button>
          <button
            onClick={() => onNavigate('labor_dashboard')}
            className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
          >
            ← Tổng quan
          </button>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Lập hoạt động lao động tập thể</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddActivity} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Tên hoạt động</label>
                <input
                  type="text"
                  required
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  placeholder="Ví dụ: Tổng vệ sinh sân trường..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ngày thực hiện</label>
                  <input
                    type="date"
                    required
                    value={actDate}
                    onChange={(e) => setActDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Buổi</label>
                  <select
                    value={actSession}
                    onChange={(e) => setActSession(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-bold bg-white text-slate-800"
                  >
                    <option value="sáng">Sáng</option>
                    <option value="chiều">Chiều</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Địa điểm</label>
                <input
                  type="text"
                  value={actLocation}
                  onChange={(e) => setActLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nhiệm vụ cụ thể</label>
                <input
                  type="text"
                  value={actTask}
                  onChange={(e) => setActTask(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 text-xs font-bold shadow-sm"
                >
                  Lưu hoạt động
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">Danh sách hoạt động lao động tập thể ({activities.length})</h3>
        <div className="space-y-3">
          {activities.map((act) => (
            <div key={act.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-900">{act.title}</div>
                <div className="text-[11px] text-slate-500">
                  Thời gian: {act.date} ({act.session}) • Địa điểm: {act.location}
                </div>
                <div className="text-[11px] text-indigo-700 font-medium">Nhiệm vụ: {act.task}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={act.status}
                  onChange={(e) => handleUpdateStatus(act.id, e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-indigo-200 text-xs font-bold bg-indigo-50 text-indigo-900"
                >
                  <option value="Chưa triển khai">Chưa triển khai</option>
                  <option value="Đang thực hiện">Đang thực hiện</option>
                  <option value="Hoàn thành một phần">Hoàn thành một phần</option>
                  <option value="Đã hoàn thành">Đã hoàn thành</option>
                  <option value="Đang duy trì định kỳ">Đang duy trì định kỳ</option>
                  <option value="Tạm hoãn">Tạm hoãn</option>
                  <option value="Đã hủy">Đã hủy</option>
                </select>
                <button
                  onClick={() => handleSendCollectiveReport(act)}
                  className="px-3.5 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl text-xs font-bold shadow-sm flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi GVCN</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LaborReportTab({classConfig,tickets,onNavigate,currentWeekLabel}: LaborDeputyTabProps) {
  const [week,setWeek]=useState(currentWeekLabel || 'Tuần 1');
  useEffect(() => {
    if (currentWeekLabel) setWeek(currentWeekLabel);
  }, [currentWeekLabel]);
  const weekTickets=tickets.filter(t=>t.weekLabel===week && (t.submittedByRole==='lop_pho_lao_dong'||t.type==='lich_truc_nhat'||t.type==='kiem_tra_ve_sinh'));
  const incidents=weekTickets.filter(t=>t.type==='kiem_tra_ve_sinh'&&t.hygieneData?.kind===HYGIENE_INFORMATION_KIND);
  return <div className="bg-white rounded-3xl border p-6 space-y-4">
    <h1 className="text-xl font-bold">Tổng hợp lao động – {classConfig.className}</h1>
    <p className="text-sm text-slate-600">Tự tổng hợp từ lịch và thông tin đã gửi; không yêu cầu thêm báo cáo tuần.</p>
    <div className="flex gap-3"><select className="border rounded-lg p-2" value={week} onChange={e=>setWeek(e.target.value)}>{Array.from({length:35},(_,i)=><option key={i}>Tuần {i+1}</option>)}</select><button className="rounded-lg bg-slate-100 px-3" onClick={()=>onNavigate('labor_dashboard')}>Tổng quan</button></div>
    <p className="font-bold">Sự việc phát sinh đã báo: {incidents.length}</p>
    {weekTickets.length===0?<p>Chưa có dữ liệu tuần này.</p>:weekTickets.map(t=><div key={t.id} className="border rounded-lg p-3"><strong>{t.typeLabel} · {t.date}</strong><p className="whitespace-pre-wrap text-sm">{t.description}</p></div>)}
    <p className="text-xs text-slate-500">Không có báo cáo không phải xác nhận hoàn thành; không tính điểm từ báo cáo này.</p>
  </div>;
}

export function LaborHistoryTab({
  classConfig,
  tickets,
  currentUserUid,
  onNavigate,
}: LaborDeputyTabProps) {
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');

  const myTickets = useMemo(() => {
    return tickets.filter((t) => {
      const isMine = t.submittedByUid === currentUserUid || t.type === 'ne_nep' || t.type === 'lich_truc_nhat' || t.type === 'kiem_tra_ve_sinh' || t.type === 'lao_dong_tap_the' || t.type === 'quan_ly_tai_san';
      if (!isMine) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterType !== 'all' && t.type !== filterType) return false;
      return true;
    });
  }, [tickets, currentUserUid, filterStatus, filterType]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <History className="w-5 h-5 text-rose-600" />
            <span>Lịch sử báo cáo & Lịch trực nhật – {classConfig.className}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">Xem lại lịch sử các lịch trực nhật, phiếu vệ sinh, tài sản và báo cáo đã gửi kèm phản hồi GVCN.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 font-bold text-xs bg-slate-50 text-slate-800"
          >
            <option value="all">Tất cả loại phiếu</option>
            <option value="lich_truc_nhat">Lịch trực nhật</option>
            <option value="kiem_tra_ve_sinh">Kiểm tra vệ sinh</option>
            <option value="quan_ly_tai_san">Tài sản</option>
            <option value="lao_dong_tap_the">Lao động tập thể</option>
            <option value="ne_nep">Nề nếp / Báo cáo</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 font-bold text-xs bg-slate-50 text-slate-800"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">GVCN đã duyệt</option>
            <option value="needs_revision">Cần sửa đổi</option>
            <option value="rejected">Đã từ chối</option>
          </select>

          <button
            onClick={() => onNavigate('labor_dashboard')}
            className="px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl text-xs font-bold"
          >
            ← Tổng quan
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-sm">Danh mục lịch & phiếu đã gửi ({myTickets.length})</h3>
        {myTickets.length === 0 ? (
          <div className="text-center py-12 text-slate-400 text-xs">Không có phiếu hoặc báo cáo nào phù hợp với bộ lọc.</div>
        ) : (
          <div className="space-y-3">
            {myTickets.map((tk) => {
              const statusBg = tk.status === 'approved' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' : tk.status === 'rejected' ? 'bg-rose-100 text-rose-900 border-rose-300' : tk.status === 'needs_revision' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-slate-100 text-slate-800 border-slate-300';
              const statusText = tk.status === 'approved' ? 'GVCN đã duyệt' : tk.status === 'rejected' ? 'Đã từ chối' : tk.status === 'needs_revision' ? 'Cần sửa đổi' : 'Chờ GVCN duyệt';

              return (
                <div key={tk.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{tk.typeLabel || tk.type}</span>
                      <span className="text-[11px] text-slate-500">• Ngày: {tk.date}</span>
                      {tk.weekLabel && <span className="text-[11px] text-indigo-600 font-medium">• {tk.weekLabel}</span>}
                    </div>
                    <div className="text-[11px] text-slate-700">{tk.description || tk.criterionText || 'Không có mô tả'}</div>
                    {tk.reviewedByTeacher && (
                      <div className="text-[11px] text-emerald-700 font-medium">
                        GVCN phản hồi: {tk.reviewedByTeacher} {tk.reviewNote ? `(${tk.reviewNote})` : ''}
                      </div>
                    )}
                  </div>
                  <span className={`px-3 py-1 rounded-lg text-xs font-bold border shrink-0 ${statusBg}`}>
                    {statusText}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
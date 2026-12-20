import React, { useMemo, useState } from 'react';
import {
  Users,
  ClipboardCheck,
  FileText,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  Lock,
  Sparkles,
  ListChecks,
  Eye,
  XCircle,
  RefreshCw,
  Edit3,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCircle,
  LayoutDashboard,
  Trophy,
  Calendar,
} from 'lucide-react';
import { ROLES } from '../../constants/gvcnConstants';
import type {
  AttendanceRecord,
  ClassConfig,
  OfficerMembershipRecord,
  StudentRecord,
  TicketRecord,
  FlexibleEmulationRecord,
  FlexibleEmulationConfig,
} from '../../types/gvcn';
import {
  formatFlexiblePoint,
  getFlexibleStatusMeta,
} from '../../utils/flexibleEmulation';

function formatTicketStatus(status: TicketRecord['status']) {
  if (status === 'approved') {
    return {
      label: 'GVCN đã duyệt',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    };
  }
  if (status === 'needs_revision') {
    return {
      label: 'GVCN yêu cầu sửa',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    };
  }
  if (status === 'rejected') {
    return {
      label: 'GVCN từ chối',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    };
  }
  return {
    label: 'Chờ GVCN duyệt',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  };
}

function getTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const pick = (type: string) => parts.find(p => p.type === type)?.value || '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

// LT-FAST-02A: manual week selection until a shared school calendar is configured.
const MONITOR_WEEK_OPTIONS = Array.from({ length: 35 }, (_, i) => `Tuần ${i + 1}`);
function normalizeMonitorWeek(value: string): string | null {
  const match = /^(?:Tuần\s+)?([1-9][0-9]*)$/iu.exec(value.trim());
  if (!match) return null;
  const label = `Tuần ${Number(match[1])}`;
  return MONITOR_WEEK_OPTIONS.includes(label) ? label : null;
}

function extractTeamReportsForDate(tickets: TicketRecord[], targetDate: string) {
  const byTeam: Record<number, TicketRecord[]> = { 1: [], 2: [], 3: [], 4: [] };
  tickets.forEach((t) => {
    if (t.type !== 'diem_danh') return;
    if (targetDate && t.date !== targetDate) return;
    const match = /^to_truong_([1-4])$/.exec(t.submittedByRole || '');
    if (match) {
      const teamNum = Number(match[1]);
      byTeam[teamNum].push(t);
    }
  });
  return byTeam;
}

// ============================================================================
// 1. TỔNG QUAN LỚP TRƯỞNG
// ============================================================================
interface MonitorOverviewTabProps {
  classConfig: ClassConfig;
  membership: OfficerMembershipRecord;
  currentUserUid: string;
  students: StudentRecord[];
  tickets: TicketRecord[];
  attendanceRecords: AttendanceRecord[];
  showFlexibleShortcut?: boolean;
  onNavigate: (tabId: string) => void;
}

export function MonitorOverviewTab({
  classConfig,
  membership,
  currentUserUid,
  students,
  tickets,
  attendanceRecords,
  showFlexibleShortcut = false,
  onNavigate,
}: MonitorOverviewTabProps) {
  const today = getTodayIso();

  const rosterStats = useMemo(() => {
    const male = students.filter((s) => s.gender === 'Nam').length;
    const female = students.filter((s) => s.gender === 'Nữ').length;
    const teamCounts = [1, 2, 3, 4].map(
      (team) => students.filter((s) => Number(s.team) === team).length
    );
    return { total: students.length, male, female, teamCounts };
  }, [students]);

  const teamReportsToday = useMemo(
    () => extractTeamReportsForDate(tickets, today),
    [tickets, today]
  );

  const reportedTeamCount = useMemo(
    () => [1, 2, 3, 4].filter((t) => teamReportsToday[t].length > 0).length,
    [teamReportsToday]
  );

  const myTickets = useMemo(
    () => tickets.filter((t) => Boolean(currentUserUid) && t.submittedByUid === currentUserUid && t.submittedByRole === 'lop_truong' && ['diem_danh', 'ne_nep'].includes(t.type)),
    [tickets, currentUserUid]
  );

  const myTodayAttendanceSummary = useMemo(
    () => myTickets.some((t) => t.type === 'diem_danh' && t.date === today),
    [myTickets, today]
  );

  const myTodayClassReport = useMemo(
    () => myTickets.some((t) => t.type === 'ne_nep' && t.date === today),
    [myTickets, today]
  );

  const latestOfficialAttendance = [...attendanceRecords].sort((a,b) => b.date.localeCompare(a.date) || (a.session === b.session ? 0 : a.session === 'Chiều' ? -1 : 1))[0] || null;
  const missingTeams = [1, 2, 3, 4].filter((t) => teamReportsToday[t].length === 0);

  return (
    <div className="space-y-6">
      {/* Banner Không gian làm việc Lớp trưởng */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0f172a] via-[#102744] to-[#0C9BA6] text-white p-6 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/15 border border-white/20 text-xs font-bold text-teal-100">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {classConfig.schoolName} • Năm học {classConfig.schoolYear} • GVCN: {classConfig.teacherName}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              KHÔNG GIAN LÀM VIỆC LỚP TRƯỞNG – LỚP {classConfig.className}
            </h1>
            <p className="text-xs sm:text-sm text-teal-100/95">
              Xin chào <strong>{membership.studentName}</strong> {membership.nickname ? <> (<code>{membership.nickname}</code>)</> : null}.
              Mọi báo cáo gửi từ không gian này sẽ được chuyển trực tiếp vào Trung tâm kiểm duyệt của GVCN.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('monitor_attendance')}
              className="px-4 py-2.5 rounded-xl bg-white text-[#102744] hover:bg-teal-50 text-xs font-bold shadow-xs flex items-center gap-2"
            >
              <ClipboardCheck className="w-4 h-4 text-[#0C9BA6]" />
              <span>Điểm danh nhanh / Báo cáo 4 tổ</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('monitor_report')}
              className="px-4 py-2.5 rounded-xl bg-teal-400/20 hover:bg-teal-400/30 border border-white/25 text-white text-xs font-bold flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              <span>Báo cáo tình hình lớp</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Thẻ thống kê cơ bản (tuyệt đối không lộ điểm số hay SĐT phụ huynh) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Sĩ số cơ bản</span>
            <Users className="w-4 h-4 text-[#0C9BA6]" />
          </div>
          <div className="text-3xl font-extrabold text-[#102744]">{rosterStats.total}</div>
          <div className="text-xs text-slate-600">
            Nam: <strong>{rosterStats.male}</strong> • Nữ: <strong>{rosterStats.female}</strong>
          </div>
          <div className="flex flex-wrap gap-1 pt-1">
            {rosterStats.teamCounts.map((cnt, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700"
              >
                Tổ {idx + 1}: {cnt}
              </span>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Số tổ đã gửi báo cáo hôm nay</span>
            <ClipboardCheck className="w-4 h-4 text-[#0C9BA6]" />
          </div>
          <div className="text-3xl font-extrabold text-[#102744]">{reportedTeamCount} / 4</div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[1, 2, 3, 4].map((teamNum) => {
              const hasSent = teamReportsToday[teamNum].length > 0;
              return (
                <span
                  key={teamNum}
                  className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                    hasSent
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  Tổ {teamNum}: {hasSent ? 'Đã gửi' : 'Chưa'}
                </span>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Chuyên cần chính thức gần nhất</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          {latestOfficialAttendance ? (
            <>
              <div className="text-2xl font-extrabold text-emerald-700">
                {latestOfficialAttendance.presentCount}/{latestOfficialAttendance.totalStudents}
              </div>
              <div className="text-xs text-slate-600">
                Ngày {latestOfficialAttendance.date} ({latestOfficialAttendance.session})
              </div>
              <div className="text-[11px] text-slate-500 line-clamp-2">
                {latestOfficialAttendance.totalStudents !== students.length && <span className="block text-amber-700">Sĩ số của bản ghi lịch sử: {latestOfficialAttendance.totalStudents}; hiện tại: {students.length}.</span>}{latestOfficialAttendance.absentSummary}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500 pt-2">
              Chưa có bản ghi sổ điểm danh chính thức nào được GVCN chốt.
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Báo cáo bạn đã gửi GVCN</span>
            <Send className="w-4 h-4 text-[#0C9BA6]" />
          </div>
          <div className="text-3xl font-extrabold text-[#102744]">{myTickets.length}</div>
          <div className="text-xs text-slate-600 flex flex-wrap gap-2">
            <span className="text-sky-700 font-semibold">
              Chờ duyệt: {myTickets.filter((t) => t.status === 'pending').length}
            </span>
            <span className="text-emerald-700 font-semibold">
              Đã duyệt: {myTickets.filter((t) => t.status === 'approved').length}
            </span><span>Cần sửa: {myTickets.filter(t=>t.status==='needs_revision').length}</span><span>Từ chối: {myTickets.filter(t=>t.status==='rejected').length}</span>
          </div>
        </div>
      </div>

      {/* Các phân hệ nghiệp vụ Lớp trưởng đã hoàn thiện */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0C9BA6]" />
          <span>Hệ thống phân hệ nghiệp vụ Lớp trưởng</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 text-xs font-bold">
          {[
            { id: 'monitor_overview', label: '1. Tổng quan', icon: LayoutDashboard },
            { id: 'monitor_attendance', label: '2. Điểm danh', icon: ClipboardCheck },
            { id: 'monitor_teams', label: '3. Báo cáo 4 tổ', icon: Users },
            { id: 'monitor_emulation', label: '4. Thi đua 360', icon: Trophy },
            { id: 'monitor_report', label: '5. Báo cáo lớp', icon: FileText },
            { id: 'monitor_tickets', label: '6. Phiếu đã gửi', icon: Send },
            { id: 'monitor_account', label: '7. Tài khoản', icon: UserCircle },
          ].filter(m=>m.id !== 'monitor_emulation' || showFlexibleShortcut).map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onNavigate(m.id)}
                className="p-3 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 text-[#102744] flex flex-col items-center text-center gap-1.5 transition-all shadow-2xs"
              >
                <Icon className="w-5 h-5 text-[#0C9BA6]" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Nhiệm vụ đang chờ thực hiện & Phiếu đã gửi gần nhất */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
          <div className="flex items-center gap-2 font-bold text-sm text-[#102744]">
            <ListChecks className="w-4 h-4 text-[#0C9BA6]" />
            <span>Nhiệm vụ đang chờ thực hiện ({today})</span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div
              className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                missingTeams.length === 0
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50/80 border-amber-200 text-amber-950'
              }`}
            >
              <div>
                <div className="font-bold">
                  {missingTeams.length === 0
                    ? 'Cả 4 tổ đã gửi báo cáo điểm danh hôm nay'
                    : `Đôn đốc Tổ ${missingTeams.join(', ')} gửi báo cáo điểm danh`}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Báo cáo 4 tổ dùng để đối chiếu; không bắt buộc chờ đủ 4 tổ.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('monitor_attendance')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[#102744] font-bold shrink-0"
              >
                Xem
              </button>
            </div>

            <div
              className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                myTodayAttendanceSummary
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div>
                <div className="font-bold">
                  {myTodayAttendanceSummary
                    ? 'Đã gửi báo cáo tổng hợp chuyên cần hôm nay'
                    : 'Gửi báo cáo tổng hợp điểm danh hằng ngày'}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Tổng hợp có mặt, vắng, muộn, chưa xác minh để GVCN kiểm tra.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('monitor_attendance')}
                className="px-2.5 py-1.5 rounded-lg bg-[#0C9BA6] text-white font-bold shrink-0"
              >
                {myTodayAttendanceSummary ? 'Xem lại' : 'Thực hiện'}
              </button>
            </div>

            <div
              className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                myTodayClassReport
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <div>
                <div className="font-bold">
                  {myTodayClassReport
                    ? 'Đã gửi báo cáo tình hình lớp hôm nay'
                    : 'Gửi báo cáo tình hình lớp trong ngày'}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  Cập nhật nề nếp tập thể, việc tích cực và nội dung đề xuất GVCN hỗ trợ.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('monitor_report')}
                className="px-2.5 py-1.5 rounded-lg bg-[#102744] text-white font-bold shrink-0"
              >
                {myTodayClassReport ? 'Gửi thêm' : 'Soạn báo cáo'}
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#102744]">
              <Send className="w-4 h-4 text-[#0C9BA6]" />
              <span>Những báo cáo Lớp trưởng đã gửi GVCN</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('monitor_tickets')}
              className="text-xs font-bold text-[#0C9BA6] hover:underline"
            >
              Xem tất cả ({myTickets.length})
            </button>
          </div>

          {myTickets.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              Bạn chưa gửi báo cáo nào cho GVCN. Hãy bắt đầu từ mục <strong>Theo dõi chuyên cần</strong> hoặc{' '}
              <strong>Báo cáo tình hình lớp</strong>.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {myTickets.slice(0, 5).map((t) => {
                const st = formatTicketStatus(t.status);
                return (
                  <div key={t.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#102744]">{t.category}</span>
                        <span className="text-[11px] text-slate-400">• {t.date}</span>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 whitespace-pre-line">
                        {t.description}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border shrink-0 ${st.badgeClass}`}
                    >
                      {st.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. THEO DÕI CHUYÊN CẦN (LỚP TRƯỞNG)
// ============================================================================
type QuickStatus = 'unknown' | 'present' | 'excused' | 'unexcused' | 'late' | 'unverified';
const QUICK_LABELS: Record<QuickStatus, string> = { unknown: 'Chưa ghi nhận', present: 'Có mặt', excused: 'Vắng CP', unexcused: 'Vắng KP', late: 'Đi muộn', unverified: 'Vắng chưa xác minh' };
export interface MonitorAttendancePayload {
  date: string;
  session: 'Sáng' | 'Chiều';
  weekLabel: string;
  totalStudents: number;
  presentCount: number;
  excusedCount: number;
  unexcusedCount: number;
  lateCount: number;
  unverifiedCount: number;
  unknownCount: number;
  issuesForTeacher: string;
  direct: boolean;
  details: string;
  attendanceDetails?: {
    studentId: string;
    studentCode: string;
    studentName: string;
    teamId: number;
    status: QuickStatus;
    note?: string;
  }[];
}
interface MonitorAttendanceTabProps {
  classConfig: ClassConfig;
  allowDirectClassAttendance: boolean;
  previewMode: boolean;
  students: StudentRecord[];
  tickets: TicketRecord[];
  attendanceRecords: AttendanceRecord[];
  onSubmitAttendanceSummary: (payload: MonitorAttendancePayload) => Promise<void>;
  onSaveDraft?: (date: string, session: string, draft: any) => Promise<boolean>;
  onRestoreDraft?: (date: string, session: string) => Promise<any>;
  onDeleteDraft?: (date: string, session: string) => Promise<boolean>;
}
export function MonitorAttendanceTab({classConfig, allowDirectClassAttendance, previewMode, students, tickets, attendanceRecords, onSubmitAttendanceSummary, onSaveDraft, onRestoreDraft, onDeleteDraft}: MonitorAttendanceTabProps) {
  const [attendanceDate, setAttendanceDate] = useState(getTodayIso);
  const [attendanceSession, setAttendanceSession] = useState<'Sáng' | 'Chiều'>('Sáng');
  const [teamFilter, setTeamFilter] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');
  const [sortByTeam, setSortByTeam] = useState(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  type Draft = { entries: Record<string, {status: QuickStatus; note: string}>; weekLabel: string; issues: string; counts: {present: number; excused: number; unexcused: number; late: number; unverified: number} };
  const empty = (): Draft => ({entries:{}, weekLabel:'', issues:'', counts:{present:0, excused:0, unexcused:0, late:0, unverified:0}});
  const key = `${attendanceDate}_${attendanceSession}`;
  const [drafts,setDrafts] = useState<Record<string,Draft>>({});
  const draft = drafts[key] || empty();
  const update = (fn: (old:Draft)=>Draft) => setDrafts(prev=>({...prev,[key]:fn(prev[key] || empty())}));
  const [busy,setBusy] = useState(false);
  const submitting = React.useRef(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [lastSent,setLastSent] = useState<Record<string,string>>({});
  const direct = allowDirectClassAttendance || previewMode;
  const orderedStudents = useMemo(() => students.map((student, index) => ({ student, index })).sort((a,b) => {
    const rank = (student: StudentRecord) => typeof student.rosterOrder === 'number' && Number.isFinite(student.rosterOrder) ? student.rosterOrder : Number.MAX_SAFE_INTEGER;
    return rank(a.student) - rank(b.student) || a.index - b.index;
  }).map(({student}) => student), [students]);
  const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('vi').replace(/đ/g,'d');
  const visible = orderedStudents.filter(s => (teamFilter==='all'||String(s.team)===teamFilter) && fold(s.fullName).includes(fold(studentSearch.trim())));
  if (sortByTeam) visible.sort((a,b) => Number(a.team)-Number(b.team));
  const getEntry = (id:string) => draft.entries[id] || {status:'unknown' as QuickStatus,note:''};
  const counts = direct ? { present: students.filter(s=>['present','late'].includes(getEntry(s.id).status)).length, excused:students.filter(s=>getEntry(s.id).status==='excused').length, unexcused:students.filter(s=>getEntry(s.id).status==='unexcused').length, late:students.filter(s=>getEntry(s.id).status==='late').length, unverified:students.filter(s=>getEntry(s.id).status==='unverified').length } : draft.counts;
  const unknownCount = students.length - counts.present - counts.excused - counts.unexcused - counts.unverified;
  const teamReports = useMemo(()=>{
    const byTeam = extractTeamReportsForDate(tickets, attendanceDate);
    const other = attendanceSession==='Sáng'?'chiều':'sáng';
    Object.keys(byTeam).forEach(k=>{const n=Number(k);byTeam[n]=byTeam[n].filter(t=> !t.category.toLocaleLowerCase('vi').includes(other));});
    return byTeam;
  },[tickets,attendanceDate,attendanceSession]);
  const validateAttendanceCounts = (c: { present: number; excused: number; unexcused: number; late: number; unverified: number }) => {
    const { present, excused, unexcused, late, unverified } = c;
    if (!Number.isInteger(present) || present < 0 ||
        !Number.isInteger(excused) || excused < 0 ||
        !Number.isInteger(unexcused) || unexcused < 0 ||
        !Number.isInteger(late) || late < 0 ||
        !Number.isInteger(unverified) || unverified < 0) {
      return { valid: false, message: 'Tất cả số lượng phải là số nguyên không âm.', unknownCount: 0 };
    }
    const sumAbsences = excused + unexcused + unverified;
    const assignedTotal = present + sumAbsences;
    if (assignedTotal > students.length) {
      return { valid: false, message: `Tổng số học sinh có mặt (${present}) và vắng (${sumAbsences}) là ${assignedTotal}, vượt quá sĩ số lớp (${students.length}). Vui lòng kiểm tra lại.`, unknownCount: 0 };
    }
    if (late > present) {
      return { valid: false, message: `Số học sinh đi muộn (${late}) không được lớn hơn số học sinh có mặt (${present}).`, unknownCount: 0 };
    }
    const unk = students.length - assignedTotal;
    if (unk < 0) {
      return { valid: false, message: 'Số học sinh chưa ghi nhận không được âm.', unknownCount: 0 };
    }
    return { valid: true, message: '', unknownCount: unk };
  };

  const submit = async (e:React.FormEvent) => {
    e.preventDefault(); if(submitting.current)return; setError('');setMessage('');
    const normalizedWeek = normalizeMonitorWeek(draft.weekLabel);
    if(!attendanceDate || !normalizedWeek) {setError('Chọn ngày và tuần học đúng theo kế hoạch của GVCN.');return;}
    const val = validateAttendanceCounts(counts);
    if (!val.valid) {
      setError(val.message);
      return;
    }
    if(val.unknownCount === students.length){setError('Cần có ít nhất một học sinh đã ghi nhận.');return;}
    const details = direct ? students.filter(s=>(getEntry(s.id).status!=='present' && getEntry(s.id).status!=='unknown') || getEntry(s.id).note.trim()).map(s=>{const en=getEntry(s.id);return `${s.fullName}: ${QUICK_LABELS[en.status]}${en.note.trim()?' ('+en.note.trim()+')':''}`;}).join('; ') : '';
    const unknownNames=direct?students.filter(s=>getEntry(s.id).status==='unknown').map(s=>s.fullName).join(', '):'';
    const attendanceDetails = direct ? students.map(s => {
      const en = getEntry(s.id);
      return {
        studentId: s.id,
        studentCode: s.code || '',
        studentName: s.fullName,
        teamId: Number(s.team) || 1,
        status: en.status,
        note: en.note.trim(),
      };
    }) : [];
    const payload:MonitorAttendancePayload={date:attendanceDate,session:attendanceSession,weekLabel:normalizedWeek,totalStudents:students.length,presentCount:counts.present,excusedCount:counts.excused,unexcusedCount:counts.unexcused,lateCount:counts.late,unverifiedCount:counts.unverified,unknownCount:val.unknownCount,issuesForTeacher:draft.issues.trim(),direct,details:[details,unknownNames?'Chưa ghi nhận: '+unknownNames:''].filter(Boolean).join(' | '), attendanceDetails};
    const sig=JSON.stringify(payload); if(lastSent[key]===sig){setError('Nội dung này đã được gửi trong phiên hiện tại.');return;}
    submitting.current=true;setBusy(true);
    try {if(!previewMode) await onSubmitAttendanceSummary(payload);setLastSent(prev=>({...prev,[key]:sig}));setMessage(previewMode?'Đã mô phỏng gửi báo cáo trong Preview. Không ghi Firestore, GVCN sẽ không nhận phiếu thử này.':'Máy chủ đã xác nhận phiếu chờ GVCN duyệt.');}catch(err){setError(err instanceof Error?err.message:'Không gửi được báo cáo.');}finally{submitting.current=false;setBusy(false);}
  };
  return <div className="space-y-6">
    <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <h2 className="text-lg font-extrabold text-[#102744]">{direct?'Điểm danh nhanh toàn lớp':'Tổng hợp chuyên cần'} – Lớp {classConfig.className}</h2>
      {previewMode&&<p className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs">Xem trước bằng tài khoản GVCN – chỉ mô phỏng nhập và gửi, không ghi dữ liệu. Đăng nhập tài khoản Lớp trưởng thật để gửi phiếu thực tế.</p>}
      <p className="text-xs text-slate-600">Không cần chờ 4 Tổ trưởng. Báo cáo tổ ở bên dưới dùng để đối chiếu. Đi muộn được tính trong có mặt. Hỗ trợ lưu nháp, khôi phục và xóa nháp trên máy chủ.</p>
      
      {/* Draft persistence controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
        <div>
          {lastSavedTime ? <>Đã lưu nháp máy chủ lúc: <strong className="text-emerald-700">{lastSavedTime}</strong></> : 'Bản nháp hiện tại chưa lưu lên máy chủ trong phiên này.'}
        </div>
        <div className="flex flex-wrap gap-2">
          {onSaveDraft && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setError(''); setMessage('');
                const val = validateAttendanceCounts(counts);
                if (!val.valid) {
                  setError(val.message);
                  return;
                }
                setBusy(true);
                try {
                  const ok = await onSaveDraft(attendanceDate, attendanceSession, draft);
                  if (ok) setLastSavedTime(new Date().toLocaleTimeString('vi-VN'));
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Lưu nháp thất bại.');
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold"
            >
              Lưu nháp máy chủ
            </button>
          )}
          {onRestoreDraft && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setError(''); setMessage(''); setBusy(true);
                try {
                  const res = await onRestoreDraft(attendanceDate, attendanceSession);
                  if (res && res.draftData) {
                    setDrafts(prev => ({ ...prev, [key]: res.draftData }));
                    if (res.serverTime) setLastSavedTime(res.serverTime);
                    setMessage('Đã khôi phục bản nháp từ máy chủ thành công!');
                  } else {
                    setMessage('Không có bản nháp đã lưu cho ngày và buổi này.');
                  }
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Khôi phục nháp thất bại.');
                } finally {
                  setBusy(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-900 font-bold"
            >
              Khôi phục nháp
            </button>
          )}
          {onDeleteDraft && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setShowDeleteModal(true)}
              className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-bold"
            >
              Xóa nháp
            </button>
          )}
        </div>
      </div>

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <h3 className="text-base font-extrabold text-[#102744]">Xác nhận xóa bản nháp máy chủ</h3>
            <p className="text-xs text-slate-600">
              Bạn có chắc chắn muốn xóa vĩnh viễn bản nháp điểm danh ngày <strong>{attendanceDate}</strong> ({attendanceSession}) trên máy chủ không? Thao tác này không thể hoàn tác.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowDeleteModal(false);
                  setError(''); setMessage(''); setBusy(true);
                  try {
                    if (onDeleteDraft) {
                      const ok = await onDeleteDraft(attendanceDate, attendanceSession);
                      if (ok) {
                        setDrafts(prev => ({ ...prev, [key]: empty() }));
                        setLastSavedTime(null);
                        setMessage('Đã xóa bản nháp trên máy chủ.');
                      }
                    }
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Xóa nháp thất bại.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      <fieldset disabled={busy} className="space-y-4">
      <div className="flex flex-wrap gap-3 items-end">
        <label className="text-xs font-semibold">Ngày <input required type="date" value={attendanceDate} onChange={e=>{setAttendanceDate(e.target.value);setMessage('');setError('');}} className="block border rounded-lg p-2"/></label>
        <label className="text-xs font-semibold">Buổi <select value={attendanceSession} onChange={e=>{setAttendanceSession(e.target.value as 'Sáng'|'Chiều');setMessage('');setError('');}} className="block border rounded-lg p-2"><option>Sáng</option><option>Chiều</option></select></label>
        <label className="text-xs font-semibold">Tuần học <select required value={draft.weekLabel} onChange={e=>{update(d=>({...d,weekLabel:e.target.value}));setError('');setMessage('');}} className="block border border-slate-300 rounded-lg p-2 bg-white"><option value="">Chọn tuần học</option>{MONITOR_WEEK_OPTIONS.map(w=><option key={w} value={w}>{w}</option>)}</select></label>
      </div>

      {(() => {
        const currentVal = validateAttendanceCounts(counts);
        const displayUnknown = currentVal.valid ? currentVal.unknownCount : 'Dữ liệu không hợp lệ';
        return (
          <>
            {!currentVal.valid && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 text-xs font-bold border border-rose-200 flex items-center gap-2">
                <span>⚠️ Dữ liệu không hợp lệ: {currentVal.message}</span>
              </div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
              {[
                ['Sĩ số', students.length],
                ['Có mặt (gồm đi muộn)', counts.present],
                ['Vắng CP', counts.excused],
                ['Vắng KP', counts.unexcused],
                ['Đi muộn', counts.late],
                ['Vắng chưa xác minh', counts.unverified],
                ['Chưa ghi nhận', displayUnknown],
              ].map(([label, n]) => (
                <div
                  key={String(label)}
                  className={`p-3 rounded-xl border ${
                    label === 'Chưa ghi nhận' && !currentVal.valid
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-slate-50'
                  }`}
                >
                  <div>{label}</div>
                  <strong className="text-lg">{typeof n === 'number' ? Number(n).toString() : n}</strong>
                </div>
              ))}
            </div>
          </>
        );
      })()}

      {direct ? <>
        <div className="flex flex-wrap gap-2 items-center"><button type="button" onClick={()=>update(d=>({...d,entries:{...d.entries,...Object.fromEntries(students.filter(s=>!d.entries[s.id]||d.entries[s.id].status==='unknown').map(s=>[s.id,{status:'present' as QuickStatus,note:d.entries[s.id]?.note||''}]))}}))} className="px-3 py-2 rounded-lg bg-teal-700 text-white text-xs font-bold">Xác nhận học sinh chưa ghi nhận có mặt (toàn lớp)</button><select value={teamFilter} onChange={e=>setTeamFilter(e.target.value)} className="border rounded-lg p-2 text-xs"><option value="all">Tất cả 4 tổ</option>{[1,2,3,4].map(t=><option key={t} value={t}>Tổ {t}</option>)}</select><input aria-label="Tìm học sinh" value={studentSearch} onChange={e=>setStudentSearch(e.target.value)} placeholder="Tìm tên học sinh" className="border border-slate-300 rounded-lg p-2 text-xs"/><label className="text-xs flex items-center gap-1"><input type="checkbox" checked={sortByTeam} onChange={e=>setSortByTeam(e.target.checked)}/> Sắp theo tổ</label></div>
        <div className="max-h-96 overflow-auto border rounded-xl"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-100"><tr><th className="p-2">STT lớp</th><th className="p-2">Học sinh</th><th>Tổ</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead><tbody>{visible.map(s=>{const entry=getEntry(s.id);return <tr key={s.id} className="border-t border-slate-200"><td className="p-2 text-slate-600">{s.rosterOrder ?? '—'}</td><td className="p-2 font-semibold">{s.fullName}</td><td>{s.team}</td><td><select value={entry.status} onChange={e=>update(d=>({...d,entries:{...d.entries,[s.id]:{...entry,status:e.target.value as QuickStatus}}}))} className="border rounded p-1">{Object.entries(QUICK_LABELS).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></td><td><input value={entry.note} onChange={e=>update(d=>({...d,entries:{...d.entries,[s.id]:{...entry,note:e.target.value}}}))} className="border rounded p-1 w-full" placeholder="Ghi chú"/></td></tr>})}</tbody></table></div>
      </> : <><p className="text-xs text-amber-800">Quyền điểm danh trực tiếp đang tắt. GVCN có thể bật trong Quản lý tài khoản Cán bộ lớp. Bạn vẫn có thể gửi số liệu tổng hợp thực tế.</p><div className="grid grid-cols-2 md:grid-cols-5 gap-2">{(['present','excused','unexcused','late','unverified'] as const).map(k=><label key={k} className="text-xs">{QUICK_LABELS[k]}<input type="number" min={0} max={students.length} value={draft.counts[k]} onChange={e=>{const valNum = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0); update(d=>({...d,counts:{...d.counts,[k]:valNum}}));}} onBlur={e=>{const valNum = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0); update(d=>({...d,counts:{...d.counts,[k]:valNum}}));}} className="block w-full border rounded p-2"/></label>)}</div></>}
      <textarea value={draft.issues} onChange={e=>update(d=>({...d,issues:e.target.value}))} rows={3} placeholder="Thông tin cần GVCN đối chiếu..." className="w-full border rounded-xl p-3 text-sm"/>
      {(() => {
        const valCheck = validateAttendanceCounts(counts);
        return (
          <button type="submit" disabled={busy||students.length===0||!valCheck.valid} className="px-4 py-2 rounded-xl bg-[#0C9BA6] text-white font-bold text-sm disabled:opacity-50">
            {busy?'Đang gửi...':previewMode?'Gửi thử (không ghi dữ liệu)':valCheck.unknownCount>0?'Gửi báo cáo tạm thời GVCN':'Gửi báo cáo điểm danh GVCN'}
          </button>
        );
      })()}
      </fieldset>
      {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}{message&&<p role="status" className="text-sm text-teal-800">{message}</p>}
    </form>
      {/* Phần 1: Báo cáo điểm danh từ 4 tổ trưởng (CHỈ ĐỌC) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#0C9BA6]" />
            <span>Báo cáo 4 Tổ trưởng – {attendanceDate} · {attendanceSession}</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
            Chỉ đọc · Phiếu thiếu buổi cần đối chiếu; không tự duyệt
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[1, 2, 3, 4].map((teamNum) => {
            const list = teamReports[teamNum];
            const teamSize = students.filter((s) => Number(s.team) === teamNum).length;
            return (
              <div
                key={teamNum}
                className={`rounded-2xl border p-4 space-y-2 ${
                  list.length > 0
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-amber-50/40 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#102744]">
                    Tổ {teamNum}{' '}
                    <span className="text-xs font-normal text-slate-500">({teamSize} HS)</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                      list.length > 0
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-amber-100 text-amber-800 border-amber-200'
                    }`}
                  >
                    {list.length > 0 ? `Đã gửi (${list.length})` : 'Chưa gửi báo cáo'}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có phiếu điểm danh từ Tổ trưởng Tổ {teamNum} cho ngày {attendanceDate}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {list.map((t) => {
                      const st = formatTicketStatus(t.status);
                      return (
                        <div
                          key={t.id}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#102744]">{t.category}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.badgeClass}`}>
                              {st.label}
                            </span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">{t.description}</p>
                          <div className="text-[11px] text-slate-400">Người gửi: {t.submittedByTitle}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Phần 4: Lịch sử sổ điểm danh chính thức (chỉ đọc) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <h3 className="font-bold text-sm text-[#102744]">
          Lịch sử Sổ điểm danh chính thức đã được GVCN chốt ({attendanceRecords.length})
        </h3>
        {attendanceRecords.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có bản ghi điểm danh chính thức nào.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {attendanceRecords.slice(0, 10).map((rec) => (
              <div
                key={rec.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <span className="font-bold text-[#102744]">
                    {rec.date} ({rec.session})
                  </span>
                  <span className="ml-2 text-emerald-700 font-bold">
                    Có mặt: {rec.presentCount}/{rec.totalStudents}
                  </span>
                  <span className="ml-2 text-slate-600">— {rec.absentSummary}</span>
                </div>
                <span className="text-slate-400 shrink-0">{rec.recordedBy}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>;
}

// ============================================================================
// 3. BÁO CÁO TÌNH HÌNH LỚP (LỚP TRƯỞNG)
// ============================================================================
interface MonitorClassReportTabProps {
  classConfig: ClassConfig;
  previewMode: boolean;
  onSubmitClassReport: (payload: {
    date: string;
    weekLabel: string;
    generalSituation: string;
    studyAndDiscipline: string;
    upcomingTasks: string;
    positiveHighlights: string;
    teacherSupportProposals: string;
  }) => Promise<void>;
}

export function MonitorClassReportTab({
  classConfig,
  onSubmitClassReport,
  previewMode,
}: MonitorClassReportTabProps) {
  const [date, setDate] = useState(getTodayIso());
  const [weekLabel, setWeekLabel] = useState('');
  const [generalSituation, setGeneralSituation] = useState('');
  const [studyAndDiscipline, setStudyAndDiscipline] = useState('');
  const [upcomingTasks, setUpcomingTasks] = useState('');
  const [positiveHighlights, setPositiveHighlights] = useState('');
  const [teacherSupportProposals, setTeacherSupportProposals] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice,setNotice]=useState('');
  const sending=React.useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(sending.current)return;
    setError('');setNotice('');
    const normalizedWeek = normalizeMonitorWeek(weekLabel);
    if(!date || !normalizedWeek) {setError('Chọn ngày và nhập tuần học đúng theo kế hoạch.');return;}
    if (!generalSituation.trim()) {
      setError('Vui lòng nhập nội dung Tình hình chung trong ngày trước khi gửi GVCN.');
      return;
    }

    if(previewMode){setNotice('Đã mô phỏng gửi báo cáo. Không ghi Firestore; cần tài khoản Lớp trưởng thật để gửi GVCN.');return;}
    sending.current=true;setIsSubmitting(true);
    try {
      await onSubmitClassReport({
        date,
        weekLabel: normalizedWeek,
        generalSituation: generalSituation.trim(),
        studyAndDiscipline: studyAndDiscipline.trim(),
        upcomingTasks: upcomingTasks.trim(),
        positiveHighlights: positiveHighlights.trim(),
        teacherSupportProposals: teacherSupportProposals.trim(),
      });
      setNotice('Máy chủ đã xác nhận phiếu chờ duyệt.');
      setGeneralSituation('');
      setStudyAndDiscipline('');
      setUpcomingTasks('');
      setPositiveHighlights('');
      setTeacherSupportProposals('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể gửi báo cáo tình hình lớp.');
    } finally {
      sending.current=false;setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5"
    >
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#0C9BA6]" />
          <span>Báo cáo tình hình lớp {classConfig.className} gửi GVCN</span>
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          Ghi nhận tình hình chung trong ngày, học tập – nề nếp tập thể, việc tích cực và nội dung đề xuất GVCN hỗ trợ.
        </p>
      </div>

      {previewMode && <p className="p-3 bg-amber-50 rounded-xl text-xs text-amber-900">Chế độ xem trước – gửi thử không ghi Firestore.</p>}
      {notice && <p role="status" className="text-sm text-teal-800">{notice}</p>}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Ngày báo cáo *</label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Tuần học</label>
          <select
            required
            value={weekLabel}
            onChange={(e) => { setWeekLabel(e.target.value); setError(''); setNotice(''); }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">Chọn tuần học</option>
            {MONITOR_WEEK_OPTIONS.map(w => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          1. Tình hình chung trong ngày *
        </label>
        <textarea
          rows={3}
          required
          value={generalSituation}
          onChange={(e) => setGeneralSituation(e.target.value)}
          placeholder="Ví dụ: Lớp ổn định sĩ số, vệ sinh trực nhật sạch sẽ, 5 tiết học diễn ra nghiêm túc..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          2. Tình hình học tập và nề nếp tập thể (ở mức tập thể)
        </label>
        <textarea
          rows={3}
          value={studyAndDiscipline}
          onChange={(e) => setStudyAndDiscipline(e.target.value)}
          placeholder="Ví dụ: Tiết Toán và Ngữ văn lớp phát biểu tích cực; giờ truy bài đầu buổi cần nhắc nhở Tổ 2 giữ trật tự hơn..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            3. Công việc lớp cần thực hiện
          </label>
          <textarea
            rows={3}
            value={upcomingTasks}
            onChange={(e) => setUpcomingTasks(e.target.value)}
            placeholder="Ví dụ: Chuẩn bị tiết sinh hoạt lớp thứ Bảy, phân công trực nhật tuần tới..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-emerald-700 mb-1">
            4. Ghi nhận những việc tích cực
          </label>
          <textarea
            rows={3}
            value={positiveHighlights}
            onChange={(e) => setPositiveHighlights(e.target.value)}
            placeholder="Ví dụ: Tổ 1 hoàn thành tốt trực nhật sớm, nhiều bạn hỗ trợ nhau ôn bài trước giờ kiểm tra..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-[#102744] mb-1">
          5. Những nội dung đề xuất GVCN hỗ trợ
        </label>
        <textarea
          rows={2}
          value={teacherSupportProposals}
          onChange={(e) => setTeacherSupportProposals(e.target.value)}
          placeholder="Ví dụ: Đề xuất cô trao đổi thêm với Tổ 3 về kế hoạch trực nhật hoặc sắp xếp lại sơ đồ chỗ ngồi..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#0C9BA6]"
        />
      </div>

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#102744] to-[#0C9BA6] hover:opacity-95 disabled:opacity-60 text-white text-sm font-bold shadow-xs flex items-center gap-2"
        >
          <Send className="w-4 h-4" />
          <span>{isSubmitting ? 'Đang gửi báo cáo...' : previewMode ? 'Gửi thử (không ghi dữ liệu)' : 'Gửi Báo cáo tình hình lớp cho GVCN'}</span>
        </button>
      </div>
    </form>
  );
}

// ============================================================================
// 4. PHIẾU ĐÃ GỬI (LỚP TRƯỞNG) — Hỗ trợ sửa và gửi lại phiếu bị GVCN yêu cầu bổ sung
// ============================================================================
interface MonitorSentTicketsTabProps {
  currentUserUid: string;
  tickets: TicketRecord[];
  onResubmitRevisedTicket: (
    ticket: TicketRecord,
    updates: { category: string; date: string; description: string }
  ) => Promise<void>;
}

export function MonitorSentTicketsTab({
  currentUserUid,
  tickets,
  onResubmitRevisedTicket,
}: MonitorSentTicketsTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | TicketRecord['status']>('all');
  const [editingTicketId, setEditingTicketId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [isSavingRevision, setIsSavingRevision] = useState(false);
  const [revisionError, setRevisionError] = useState('');

  const myTickets = useMemo(() => {
    const own = tickets.filter((t) => Boolean(currentUserUid) && t.submittedByUid === currentUserUid && t.submittedByRole === 'lop_truong' && ['diem_danh', 'ne_nep'].includes(t.type));
    if (statusFilter === 'all') return own;
    return own.filter((t) => t.status === statusFilter);
  }, [tickets, currentUserUid, statusFilter]);

  const startEditingRevision = (t: TicketRecord) => {
    setEditingTicketId(t.id);
    setEditCategory(t.category || '');
    setEditDate(t.date || getTodayIso());
    setEditDescription(t.description || '');
    setRevisionError('');
  };

  const handleSaveRevision = async (t: TicketRecord) => {
    setRevisionError('');
    if (!editDescription.trim()) {
      setRevisionError('Vui lòng nhập nội dung báo cáo đã bổ sung trước khi gửi lại GVCN.');
      return;
    }
    setIsSavingRevision(true);
    try {
      await onResubmitRevisedTicket(t, {
        category: editCategory.trim() || t.category,
        date: editDate || t.date,
        description: editDescription.trim(),
      });
      setEditingTicketId(null);
    } catch (err) {
      setRevisionError(err instanceof Error ? err.message : 'Không thể gửi lại phiếu đã sửa.');
    } finally {
      setIsSavingRevision(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
            <Send className="w-5 h-5 text-[#0C9BA6]" />
            <span>Phiếu Lớp trưởng đã gửi GVCN</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Theo dõi trạng thái phê duyệt từ GVCN. Với phiếu ở trạng thái <strong>GVCN yêu cầu sửa</strong>, bạn có thể chỉnh sửa và gửi lại để GVCN duyệt.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'pending', label: 'Chờ duyệt' },
              { id: 'approved', label: 'Đã duyệt' },
              { id: 'needs_revision', label: 'Cần sửa' },
              { id: 'rejected', label: 'Từ chối' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                statusFilter === f.id
                  ? 'bg-[#102744] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {myTickets.length === 0 ? (
        <div className="text-sm text-slate-500 py-10 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
          Không có phiếu nào trong trạng thái đã chọn.
        </div>
      ) : (
        <div className="space-y-3">
          {myTickets.map((t) => {
            const st = formatTicketStatus(t.status);
            const isEditing = editingTicketId === t.id;
            return (
              <div
                key={t.id}
                className="p-4 rounded-2xl border border-slate-200 hover:border-teal-200 transition-all space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#102744]/10 text-[#102744] text-[11px] font-bold">
                      {t.typeLabel}
                    </span>
                    <span className="font-bold text-sm text-[#102744]">{t.category}</span>
                    <span className="text-xs text-slate-400">• Ngày {t.date}</span>
                    {t.weekLabel && (
                      <span className="text-xs text-slate-400">• {t.weekLabel}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border inline-flex items-center gap-1 ${st.badgeClass}`}
                    >
                      {t.status === 'approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : t.status === 'rejected' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : t.status === 'needs_revision' ? (
                        <RefreshCw className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{st.label}</span>
                    </span>
                    {t.status === 'needs_revision' && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditingRevision(t)}
                        className="px-3 py-1 rounded-lg bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Sửa & gửi lại</span>
                      </button>
                    )}
                  </div>
                </div>

                {isEditing ? (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="text-xs font-bold text-amber-900">
                      Chỉnh sửa phiếu theo yêu cầu bổ sung của GVCN (sau khi gửi lại, phiếu sẽ về trạng thái Chờ GVCN duyệt)
                    </div>
                    {revisionError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        {revisionError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Tiêu đề / Hạng mục</label>
                        <input
                          type="text"
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          maxLength={140}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Ngày báo cáo</label>
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Nội dung đã bổ sung *</label>
                      <textarea
                        rows={4}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        maxLength={1950}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTicketId(null)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        disabled={isSavingRevision}
                        onClick={() => void handleSaveRevision(t)}
                        className="px-4 py-1.5 rounded-xl bg-[#102744] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSavingRevision ? 'Đang gửi lại...' : 'Gửi lại cho GVCN duyệt'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {t.description}
                  </p>
                )}

                {t.reviewedByTeacher && (
                  <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    Người kiểm duyệt: <strong>{t.reviewedByTeacher}</strong>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. TÀI KHOẢN (LỚP TRƯỞNG)
// ============================================================================
interface MonitorAccountTabProps {
  classConfig: ClassConfig;
  membership: OfficerMembershipRecord;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
}

export function MonitorAccountTab({
  classConfig,
  membership,
  onOpenChangePassword,
  onSignOut,
}: MonitorAccountTabProps) {
  const roleTitles = (membership.roles || []).map(
    (r) => ROLES.find((def) => def.id === r)?.title || r
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-5 bg-gradient-to-r from-[#0f172a] via-[#102744] to-[#0C9BA6] text-white flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <UserCircle className="w-8 h-8 text-teal-200" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold">{membership.studentName}</h2>
            <p className="text-xs text-teal-100 mt-0.5">
              Nickname đăng nhập: <code className="font-mono font-bold bg-white/15 px-2 py-0.5 rounded">{membership.nickname}</code>
            </p>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-xs text-slate-500">Trường & Lớp phụ trách</div>
              <div className="font-bold text-[#102744] mt-0.5">
                Lớp {classConfig.className} — {classConfig.schoolName}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Năm học {classConfig.schoolYear}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-xs text-slate-500">Giáo viên chủ nhiệm</div>
              <div className="font-bold text-[#102744] mt-0.5">{classConfig.teacherName}</div>
              <div className="text-xs text-slate-500 mt-0.5">Mã học sinh: {membership.studentCode}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-xs text-slate-500">Chức vụ được GVCN cấp</div>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {roleTitles.map((title) => (
                  <span
                    key={title}
                    className="px-2.5 py-1 rounded-lg bg-[#102744] text-white text-xs font-bold"
                  >
                    {title}
                  </span>
                ))}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="text-xs text-slate-500">Phạm vi chuyên cần</div>
              <div className="font-bold text-[#102744] mt-0.5 text-xs sm:text-sm">
                {membership.allowDirectClassAttendance
                  ? 'Tổng hợp 4 tổ + Điểm danh trực tiếp toàn lớp (GVCN đã bật)'
                  : 'Tổng hợp báo cáo chuyên cần từ 4 Tổ trưởng (mặc định)'}
              </div>
              {membership.lastLoginAtMs && (
                <div className="text-[11px] text-slate-500 mt-1">
                  Đăng nhập gần nhất: {new Date(membership.lastLoginAtMs).toLocaleString('vi-VN')}
                </div>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-teal-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[#0C9BA6] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Tài khoản được xác thực thật qua Firebase Authentication và bảo vệ quyền hạn theo Firestore Security Rules. Mọi phiếu gửi lên đều cần GVCN kiểm duyệt trước khi cập nhật sổ chính thức.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onOpenChangePassword}
              className="px-4 py-2.5 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-xs"
            >
              <KeyRound className="w-4 h-4" />
              <span>Đổi mật khẩu</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-sm font-bold inline-flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Đăng xuất an toàn</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. BÁO CÁO CỦA CÁC TỔ TRƯỞNG (LỚP TRƯỞNG)
// ============================================================================
interface MonitorTeamReportsTabProps {
  tickets: TicketRecord[];
  classConfig: ClassConfig;
  students: StudentRecord[];
}

export function MonitorTeamReportsTab({ tickets, classConfig, students }: MonitorTeamReportsTabProps) {
  const [filterDate, setFilterDate] = useState(getTodayIso);
  const [filterTeam, setFilterTeam] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  const teamTickets = useMemo(() => {
    return tickets.filter(t => {
      const isTeamReport = t.submittedByRole && t.submittedByRole.startsWith('to_truong_');
      if (!isTeamReport) return false;
      const matchDate = !filterDate || t.date === filterDate;
      const matchTeam = filterTeam === 'all' || (
        t.submittedByRole === `to_truong_${filterTeam}` ||
        String(t.description).includes(`Tổ ${filterTeam}`)
      );
      const matchStatus = filterStatus === 'all' || t.status === filterStatus;
      return matchDate && matchTeam && matchStatus;
    });
  }, [tickets, filterDate, filterTeam, filterStatus]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#102744]">Báo cáo chi tiết của 4 Tổ trưởng – Lớp {classConfig.className}</h2>
            <p className="text-xs text-slate-600 mt-0.5">Theo dõi toàn bộ báo cáo chuyên cần và nề nếp do 4 Tổ trưởng gửi lên để đối chiếu và xác minh bổ sung.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium"/>
            <select value={filterTeam} onChange={e => setFilterTeam(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả 4 Tổ</option>
              <option value="1">Tổ 1</option>
              <option value="2">Tổ 2</option>
              <option value="3">Tổ 3</option>
              <option value="4">Tổ 4</option>
            </select>
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả trạng thái</option>
              <option value="pending">Chờ GVCN duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="needs_revision">Cần sửa</option>
              <option value="rejected">Từ chối</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(num => {
            const list = teamTickets.filter(t => t.submittedByRole === `to_truong_${num}` || String(t.description).includes(`Tổ ${num}`));
            const teamSize = students.filter(s => Number(s.team) === num).length;
            return (
              <div key={num} className={`rounded-2xl border p-4 space-y-3 ${list.length > 0 ? 'bg-teal-50/40 border-teal-200' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-[#102744]">Tổ {num} <span className="text-xs font-normal text-slate-500">({teamSize} HS)</span></div>
                  <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${list.length > 0 ? 'bg-teal-100 text-teal-800 border-teal-200' : 'bg-slate-200 text-slate-600 border-slate-300'}`}>
                    {list.length > 0 ? `${list.length} phiếu` : 'Chưa có báo cáo'}
                  </span>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">Chưa phát sinh báo cáo trong ngày {filterDate || 'này'}.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {list.map(t => {
                      const st = formatTicketStatus(t.status);
                      return (
                        <div key={t.id} className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1 shadow-2xs">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[#102744] truncate">{t.category}</span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.badgeClass}`}>{st.label}</span>
                          </div>
                          <p className="text-slate-600 line-clamp-3 leading-relaxed">{t.description}</p>
                          <div className="text-[11px] text-slate-400">Gửi bởi: {t.submittedByTitle}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 4. THI ĐUA LINH HOẠT 360 (LỚP TRƯỞNG)
// ============================================================================
interface MonitorFlexibleEmulationTabProps {
  flexibleRecords: FlexibleEmulationRecord[];
  flexibleConfig: FlexibleEmulationConfig;
  students: StudentRecord[];
  classConfig: ClassConfig;
}

export function MonitorFlexibleEmulationTab({ flexibleRecords, flexibleConfig, students, classConfig }: MonitorFlexibleEmulationTabProps) {
  const [selectedTeam, setSelectedTeam] = useState('all');
  const [selectedWeek, setSelectedWeek] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const availableWeeks = useMemo(() => {
    const set = new Set<string>();
    flexibleRecords.forEach(r => {
      if (r.weekLabel) set.add(r.weekLabel);
    });
    return Array.from(set).sort();
  }, [flexibleRecords]);

  const filteredRecords = useMemo(() => {
    return flexibleRecords.filter(r => {
      const matchTeam = selectedTeam === 'all' || String(r.teamId) === selectedTeam;
      const matchWeek = selectedWeek === 'all' || r.weekLabel === selectedWeek;
      const matchStatus = selectedStatus === 'all' || r.status === selectedStatus;
      return matchTeam && matchWeek && matchStatus;
    });
  }, [flexibleRecords, selectedTeam, selectedWeek, selectedStatus]);

  const totalPoints = useMemo(() => {
    return filteredRecords.reduce((acc, r) => {
      if (r.status === 'approved') {
        return acc + Number(r.approvedPoint || 0);
      }
      return acc;
    }, 0);
  }, [filteredRecords]);

  const approvedCount = useMemo(() => {
    return filteredRecords.filter(r => r.status === 'approved').length;
  }, [filteredRecords]);

  const pendingCount = useMemo(() => {
    return filteredRecords.filter(r => r.status === 'pending').length;
  }, [filteredRecords]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#102744]">Theo dõi Thi đua linh hoạt 360 – Lớp {classConfig.className}</h2>
            <p className="text-xs text-slate-600 mt-0.5">Chế độ đọc dữ liệu thi đua linh hoạt toàn lớp để Lớp trưởng theo dõi tình hình nề nếp (Chỉ tính điểm các phiếu đã được GVCN phê duyệt).</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={selectedWeek} onChange={e => setSelectedWeek(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả các tuần</option>
              {availableWeeks.map(w => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
            <select value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả 4 Tổ</option>
              <option value="1">Tổ 1</option>
              <option value="2">Tổ 2</option>
              <option value="3">Tổ 3</option>
              <option value="4">Tổ 4</option>
            </select>
            <select value={selectedStatus} onChange={e => setSelectedStatus(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả trạng thái</option>
              <option value="approved">Đã duyệt (tính điểm)</option>
              <option value="pending">Chờ GVCN duyệt</option>
              <option value="needs_revision">Cần sửa</option>
              <option value="rejected">Từ chối / Hủy</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl border bg-slate-50">
            <div>Tổng bản ghi lọc</div>
            <strong className="text-lg text-[#102744]">{filteredRecords.length}</strong>
          </div>
          <div className="p-3 rounded-xl border bg-teal-50 border-teal-200 text-teal-900">
            <div>Điểm điều chỉnh chính thức</div>
            <strong className="text-lg font-mono">{formatFlexiblePoint ? formatFlexiblePoint(totalPoints) : totalPoints}đ</strong>
            <div className="text-[10px] text-teal-700 mt-0.5">({approvedCount} phiếu đã duyệt, bỏ qua phiếu chưa duyệt)</div>
          </div>
          <div className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-900">
            <div>Phiếu chờ duyệt</div>
            <strong className="text-lg font-mono">{pendingCount}</strong>
          </div>
          <div className="p-3 rounded-xl border bg-slate-50">
            <div>Phương pháp thi đua</div>
            <strong className="text-sm font-bold text-[#102744]">{flexibleConfig.emulationMethod === 'flexible_points' ? 'Thi đua linh hoạt 360' : 'Hệ thống A/B/C'}</strong>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="text-xs text-slate-500 py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-1">
            <p className="font-bold text-slate-700">Chưa có bản ghi Thi đua linh hoạt 360 nào khớp với bộ lọc hiện tại.</p>
            <p className="text-[11px] text-slate-400">Vui lòng chọn lại tuần, tổ hoặc trạng thái khác ở phía trên.</p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs uppercase">
                  <th className="py-3 px-3">Tuần & Ngày</th>
                  <th className="py-3 px-3">Học sinh / Tổ</th>
                  <th className="py-3 px-3">Loại sự việc / Hạng mục</th>
                  <th className="py-3 px-3">Điểm đề xuất / Duyệt</th>
                  <th className="py-3 px-3">Trạng thái</th>
                  <th className="py-3 px-3">Người ghi nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredRecords.map(r => {
                  const meta = getFlexibleStatusMeta ? getFlexibleStatusMeta(r.status) : { label: r.status, badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' };
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#102744]">{r.weekLabel}</div>
                        <div className="text-[11px] text-slate-400">{r.eventDate}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#102744]">{r.studentName}</div>
                        <div className="text-[11px] text-slate-500">Tổ {r.teamId} • {r.studentCode}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{r.categoryName || r.eventType}</div>
                        <p className="text-slate-600 mt-0.5 line-clamp-2">{r.originalContent || r.classificationNote}</p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-[#0C9BA6]">
                          Đề xuất: {formatFlexiblePoint ? formatFlexiblePoint(r.configuredPoint) : r.configuredPoint}đ
                        </div>
                        <div className="font-mono font-bold text-emerald-700">
                          Duyệt: {r.status === 'approved' ? (formatFlexiblePoint ? formatFlexiblePoint(r.approvedPoint) : r.approvedPoint) + 'đ' : 'Chưa tính'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border inline-block ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-500 text-[11px]">
                        {r.submittedBy || 'Tổ trưởng'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. XÁC MINH THÔNG TIN (LỚP TRƯỞNG)
// ============================================================================
interface MonitorVerifyTabProps {
  tickets: TicketRecord[];
  students: StudentRecord[];
  classConfig: ClassConfig;
  onProposeVerification: (ticketId: string, verificationData: { status: 'cp' | 'kp' | 'pending'; note: string }) => Promise<void>;
}

export function MonitorVerifyTab({ tickets, students, classConfig, onProposeVerification }: MonitorVerifyTabProps) {
  const [filterWeek, setFilterWeek] = useState('all');
  const [filterTeam, setFilterTeam] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<'cp' | 'kp' | 'pending'>('pending');
  const [verifyNote, setVerifyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableWeeks = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach(t => {
      if (t.weekLabel) set.add(t.weekLabel);
    });
    return Array.from(set).sort();
  }, [tickets]);

  const verifyTickets = useMemo(() => {
    return tickets.filter(t => {
      const isAttendanceOrReport = t.type === 'diem_danh' || t.category.toLowerCase().includes('điểm danh') || t.description.toLowerCase().includes('vắng');
      if (!isAttendanceOrReport) return false;
      const matchWeek = filterWeek === 'all' || t.weekLabel === filterWeek;
      const matchTeam = filterTeam === 'all' || (t.submittedByRole === `to_truong_${filterTeam}` || t.description.includes(`Tổ ${filterTeam}`));
      const matchStatus = filterStatus === 'all' || (
        filterStatus === 'unverified' ? (!t.verificationProposal || t.verificationProposal.status === 'pending') :
        t.verificationProposal?.status === filterStatus
      );
      return matchWeek && matchTeam && matchStatus;
    });
  }, [tickets, filterWeek, filterTeam, filterStatus]);

  const handleSendProposal = async (ticketId: string) => {
    if (!verifyNote.trim()) {
      alert('Vui lòng nhập ghi chú hoặc căn cứ xác minh.');
      return;
    }
    setSubmitting(true);
    try {
      await onProposeVerification(ticketId, { status: verifyStatus, note: verifyNote.trim() });
      setVerifyNote('');
      setSelectedTicketId(null);
    } catch (e: any) {
      alert(e?.message || 'Có lỗi khi gửi đề xuất.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#102744]">Xác minh thông tin chuyên cần – Lớp {classConfig.className}</h2>
            <p className="text-xs text-slate-600 mt-0.5">Đối chiếu học sinh vắng, phiếu điểm danh chưa đầy đủ và đề xuất xác minh CP / KP gửi GVCN (Không tự sửa phiếu Tổ trưởng, không tự duyệt chính thức).</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={filterWeek} onChange={e => setFilterWeek(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả các tuần</option>
              {availableWeeks.map(w => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
            <select value={filterTeam} onChange={e => setFilterTeam(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả 4 Tổ</option>
              <option value="1">Tổ 1</option>
              <option value="2">Tổ 2</option>
              <option value="3">Tổ 3</option>
              <option value="4">Tổ 4</option>
            </select>
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="border rounded-xl px-3 py-1.5 bg-white font-medium">
              <option value="all">Tất cả trạng thái xác minh</option>
              <option value="unverified">Chưa xác minh / Chờ xác minh</option>
              <option value="cp">Đề xuất Vắng có phép (CP)</option>
              <option value="kp">Đề xuất Vắng không phép (KP)</option>
            </select>
          </div>
        </div>

        {verifyTickets.length === 0 ? (
          <div className="text-xs text-slate-500 py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-1">
            <p className="font-bold text-slate-700">Không có phiếu điểm danh nào cần xác minh trong phạm vi lọc.</p>
            <p className="text-[11px] text-slate-400">Tất cả báo cáo vắng đã được xử lý hoặc chưa phát sinh.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {verifyTickets.map(t => {
              const st = formatTicketStatus(t.status);
              const proposal = t.verificationProposal;
              const isSelected = selectedTicketId === t.id;
              return (
                <div key={t.id} className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-2xs text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-[#102744]">{t.category}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-500 font-medium">{t.weekLabel} ({t.date})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-lg font-bold border ${st.badgeClass}`}>{st.label}</span>
                      {proposal ? (
                        <span className={`px-2.5 py-1 rounded-lg font-bold border ${proposal.status === 'cp' ? 'bg-teal-100 text-teal-800 border-teal-200' : proposal.status === 'kp' ? 'bg-rose-100 text-rose-800 border-rose-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                          Đề xuất: {proposal.status === 'cp' ? 'Có phép (CP)' : proposal.status === 'kp' ? 'Không phép (KP)' : 'Chờ xác minh'}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg font-bold border bg-slate-100 text-slate-700 border-slate-200">
                          Chưa có đề xuất
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">{t.description}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 text-[11px]">
                    <div>Gửi bởi: <strong className="text-slate-700">{t.submittedByTitle}</strong></div>
                    {proposal && (
                      <div className="text-teal-800 font-medium">
                        Lớp trưởng đề xuất: {proposal.note} ({proposal.proposedByTitle})
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                    {!isSelected ? (
                      <button
                        type="button"
                        onClick={() => { setSelectedTicketId(t.id); setVerifyStatus(proposal?.status || 'cp'); setVerifyNote(proposal?.note || ''); }}
                        className="px-3.5 py-1.5 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{proposal ? 'Sửa đề xuất xác minh' : 'Lập đề xuất xác minh CP / KP'}</span>
                      </button>
                    ) : (
                      <div className="w-full bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-3 mt-2">
                        <div className="font-bold text-[#102744]">Đề xuất xác minh chuyên cần cho phiếu này:</div>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                            <input type="radio" name={`v_${t.id}`} checked={verifyStatus === 'cp'} onChange={() => setVerifyStatus('cp')} />
                            <span className="text-teal-800 font-bold">Vắng có phép (CP - Không trừ điểm 360)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                            <input type="radio" name={`v_${t.id}`} checked={verifyStatus === 'kp'} onChange={() => setVerifyStatus('kp')} />
                            <span className="text-rose-800 font-bold">Vắng không phép (KP)</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
                            <input type="radio" name={`v_${t.id}`} checked={verifyStatus === 'pending'} onChange={() => setVerifyStatus('pending')} />
                            <span className="text-amber-800 font-bold">Tiếp tục chờ xác minh</span>
                          </label>
                        </div>
                        <input
                          type="text"
                          value={verifyNote}
                          onChange={e => setVerifyNote(e.target.value)}
                          placeholder="Nhập ghi chú hoặc căn cứ xác minh (VD: Phụ huynh gọi điện xin phép GVCN ngày...)..."
                          className="w-full border rounded-xl px-3 py-2 bg-white text-xs font-medium"
                          maxLength={300}
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedTicketId(null)}
                            className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleSendProposal(t.id)}
                            className="px-4 py-1.5 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white font-bold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{submitting ? 'Đang gửi...' : 'Gửi đề xuất cho GVCN'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

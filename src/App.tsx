import { TeamWeeklyPacketPanel } from './components/tabs/TeamWeeklyPacketPanel';
import { teamPacketId, requireWeekPackets, packetRecords, packetDigest, requirePacketMatch, type TeamWeeklyPacket } from './utils/teamWeeklyPacket';
import { isManagementInformation, HYGIENE_INFORMATION_KIND } from './utils/leanWorkflow';
import { isSuspectedDuplicate } from './utils/flexibleDuplicate';
import { prepareDirectAttendanceRecord, validateExistingAttendanceInTransaction, attendanceDraftKey, localAttendanceDate, type DirectDraft } from './utils/attendanceDirect';
import { prepareAttendanceRecordFromTicket, cleanAttendanceRecordForFirestore, validateExistingAttendanceForSync } from './utils/attendanceSync';
import { getCurrentSchoolWeek, calibrateCurrentSchoolWeek } from './utils/schoolWeekCalendar';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  runTransaction,
  writeBatch,
  query,
  where,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  FilePlus2,
  CheckCircle2,
  Settings,
  Sparkles,
  AlertCircle,
  LogOut,
  Menu,
  X,
  Award,
  BookOpen,
  DollarSign,
  Calendar,
  History,
  FileSpreadsheet,
  ClipboardCheck,
  GraduationCap,
  MessageSquareHeart,
  FileBarChart2,
  Bot,
  Trophy,
  Scale,
  ListChecks,
  Aperture,
  KeyRound,
  FileText,
  Send,
  UserCircle,
  Camera,
} from 'lucide-react';
import {
  auth,
  db,
  testConnection,
  handleFirestoreError,
  OperationType,
  signOutUser,
  fetchAuthenticatedJson,
  getAuthBearerHeaders,
  getTeamFromOfficerRoles,
  isOfficerAuthEmail,
  nicknameToDocId,
  normalizeOfficerNickname,
  provisionOfficerAuthCredential,
  verifyOfficerActivationOnBackend,
} from './firebase';
import {
  DEFAULT_EMULATION_STANDARDS,
  ROLES,
  TICKET_TYPES,
  normalizeSlug,
} from './constants/gvcnConstants';
import type {
  AttendanceRecord,
  AuditLogRecord,
  ClassConfig,
  ClassPlanRecord,
  EmulationAdjustmentLog,
  EmulationRank,
  EmulationStandards,
  ErrorLogRecord,
  FlexibleAuditLogRecord,
  FlexibleEmulationConfig,
  FlexibleEmulationRecord,
  FlexibleTeamHistoryRecord,
  FlexibleWeekSnapshot,
  Grade12Profile,
  KnowledgeTopic,
  OfficerAccountRecord,
  OfficerMembershipRecord,
  OfficerRoleId,
  ParentMessageRecord,
  PedagogicalObservationRecord,
  PermissionAuditLogRecord,
  QuickCheckLevel,
  QuickCheckRecord,
  ReportCardCommentRecord,
  RoleAssignmentHistoryRecord,
  RoleAssignmentRecord,
  SavedWorkspace,
  StudentPiiRecord,
  StudentRecord,
  SubjectScoreRecord,
  TeacherAccessRequest,
  TeacherAccessStatus,
  TeacherApprovalAuditLog,
  TeacherKeyPublicStatus,
  TicketRecord,
  TicketType,
  VneduImportLog,
  WeeklyEmulationDraftEntry,
  WeeklySnapshot,
  YouthActivityRecord,
  ClassMemoryRecord,
} from './types/gvcn';
import {
  AuthGate,
  PendingTeacherGate,
  NewTeacherSetupGate,
  OfficerChangePasswordModal,
} from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  AdjustRankModal,
  BatchConfirmModal,
  BulkStudentModal,
  ConfirmDeleteAllStudentsModal,
  Grade12Modal,
  StudentModal,
} from './components/Modals';
import { RosterOrderUpdateModal } from './components/RosterOrderUpdateModal';
import {
  OfficerReconciliationModal,
  type BatchActivationPositionResult,
} from './components/OfficerReconciliationModal';
import {
  AttendanceTab,
  DashboardTab,
  RolesTab,
  StudentsTab,
} from './components/tabs/DashboardAndRosterTabs';
import {
  DisciplineTab,
  EmulationHistoryTab,
  EmulationStandardsTab,
  SemesterEmulationTab,
  TeamEmulationTab,
  TicketsTab,
} from './components/tabs/EmulationTabs';
import {
  FlexibleConfigTab,
  FlexibleModerationPanel,
  FlexibleTeamEntryTab,
  FlexibleTeamStandingsTab,
  StudentFlexibleConductTab,
} from './components/tabs/FlexibleEmulationTabs';
import {
  DEFAULT_NEUTRAL_CRITERIA,
  buildAbsenceConversionPatch,
  buildFlexibleWeekLockSnapshot,
  buildFlexibleWeekCompletionKey,
  hasFlexibleWeekCompletion,
  type FlexibleWeekCompletion,
  buildWeekId,
  createDefaultFlexibleEmulationConfig,
  parseWeekNumber,
  resolveConfigForWeek,
  resolveHistoricalFlexibleWeek,
  validateFlexibleApprovalTransaction,
  validateFlexibleAbsenceCorrection,
  validateFlexibleWeekCloseRecords,
  resolveEmulationMenuMode, isEmulationMenuTabVisible, type EmulationMenuMode,
} from './utils/flexibleEmulation';
import { ModerationTab } from './components/tabs/ModerationTab';
import { CrossSourceReviewPanel } from './components/CrossSourceReviewPanel';
import { stableSnapshot } from './utils/canonicalPreviewSession';
import { isVerifiedPreviewSnapshot, previewReadsReady, type CanonicalPreviewReads } from './utils/canonicalPreviewInputs';
import {
  AiAnalysisTab,
  ConfigTab,
  FundTab,
  Grade12Tab,
  ParentCommTab,
  PlansAndYouthTab,
  ReportsTab,
  VneduImportTab,
} from './components/tabs/OperationsAndReportsTabs';
import { MySubjectTab, type SubjectSubTab } from './components/tabs/MySubjectTab';
import { PedagogicalAssistantTab } from './components/tabs/PedagogicalAssistantTab';
import { LuckyWheelTab } from './components/tabs/LuckyWheelTab';
import { ClassMemoriesTab } from './components/tabs/ClassMemoriesTab';
import {
  MonitorOverviewTab,
  type MonitorAttendancePayload,
  MonitorAttendanceTab,
  MonitorTeamReportsTab,
  MonitorFlexibleEmulationTab,
  MonitorVerifyTab,
  MonitorClassReportTab,
  MonitorSentTicketsTab,
  MonitorAccountTab,
} from './components/tabs/MonitorWorkspaceTabs';
import {
  LaborDashboardTab,
  LaborScheduleTab,
  LaborHygieneTab,
  LaborAssetsTab,
  LaborCollectiveTab,
  LaborReportTab,
  LaborHistoryTab,
} from './components/tabs/LaborDeputyWorkspaceTabs';
import {
  GeminiKeySetupPanel,
  INITIAL_GEMINI_KEY_STATUS,
  fetchTeacherGeminiKeyStatus,
  getStoredPreferredGeminiModel,
  type TeacherGeminiKeyStatus,
} from './components/GeminiKeySetupPanel';
import {
  ROLE_ID_TO_LABEL,
  VALID_CLASS_OFFICER_ROLES,
  areRoleListsEqual,
  buildParsedStudentRows,
  compareStudentsByRosterOrder,
  detectColumnMappingWarnings,
  detectStudentHeaderAndMapping,
  extractSheetMatrix,
  formatDobToDmy,
  formatStudentRolesLabel,
  getStudentMoetCode,
  getStudentRoles,
  isMissingPlaceholderValue,
  isValidOfficerRoleId,
  normalizeNameKey,
  parseDelimitedTextToMatrix,
  parseExcelStudentRoles,
  parsePositiveIntStt,
  readStudentWorkbook,
  reconcileStudentImportRows,
  studentRolesToLegacyFields,
  type LegacyResolutionAction,
  type ParsedStudentRow,
  type RosterOrderReconciliationAnalysis,
  type StudentColumnMapping,
  type StudentExcelColumnKey,
} from './utils/studentExcelImport';
import {
  analyzeOfficerPositionsAndAccounts,
  evaluateEightPointActivationCheck,
  validateOfficerReconciliationDraft,
  type OfficerLiveMembershipStatus,
} from './utils/officerReconciliation';
import {
  autoDetectVneduHeaderAndMapping,
  buildAutoReconcileBatch,
  buildParsedVneduRows,
  buildVneduColumnDescriptors,
  extractVneduSheetMatrix,
  getVneduScoreDocId,
  getVneduSubjectLabel,
  normalizeNameForCompare, finalScoreFingerprint, finalResultPatch, type FinalResultEntry,
  parseVneduDelimitedText,
  readVneduWorkbook,
  reconcileVneduRows,
  sliceStudentTableRows,
  type VneduAssessmentMode,
  type VneduColumnDescriptor,
  type VneduColumnRole,
  type VneduMergeSpan,
  type VneduRowResolution,
  type VneduSemester,
  type VneduVerifiedLink,
  type VneduVerifiedLinkStore,
} from './utils/vneduScoreImport';
import type { FinalLinkCandidate } from './utils/vneduFinalWorkbook';

const EMPTY_CLASS_CONFIG: ClassConfig = {
  teacherName: '',
  subject: '',
  schoolName: '',
  className: '',
  schoolYear: '2026–2027',
  fundBalance: 0,
  updatedAt: null,
};

type UsageGuideSection = { id: string; title: string; steps: string[]; tabs: string[] };

// Nội dung hướng dẫn thuần văn bản, không lấy hồ sơ học sinh hoặc ghi dữ liệu.
function getUsageGuideSections(roles: readonly string[], mode: EmulationMenuMode, teacher: boolean): UsageGuideSection[] {
  const result: UsageGuideSection[] = [];
  const add = (id: string, title: string, steps: string[], tabs: string[] = []) => result.push({ id, title, steps, tabs });
  add('start', 'Bắt đầu và bảo mật', teacher ? [
    'Đăng nhập bằng tài khoản Google của giáo viên; chọn đúng lớp và năm học trước khi thao tác.',
    'Gemini API cá nhân là bước tùy chọn cho tính năng AI. Có thể tiếp tục quản lý lớp khi chưa kết nối. Không chia sẻ API key hoặc khóa mã hóa.',
    'Không sử dụng dữ liệu thật để thử nghiệm chốt tuần, xóa hồ sơ hoặc đổi phương thức thi đua.'
  ] : [
    'Đăng nhập bằng tài khoản cán bộ lớp do GVCN cấp; kiểm tra đúng lớp, vai trò và tổ được giao.',
    'Nếu kiêm nhiệm nhiều chức vụ, chọn đúng vai trò trước khi gửi phiếu. Không dùng chung tài khoản hoặc mật khẩu.',
    'Nếu thiếu quyền hoặc không thấy chức năng, báo GVCN; không sử dụng tài khoản của người khác.'
  ], teacher ? ['config', 'gemini_key'] : ['monitor_account']);
  if (mode === 'unknown') add('unknown', 'Chưa xác minh phương thức thi đua', ['Chưa đủ căn cứ xác định A/B/C hay 360. Không nhập hoặc chốt điểm bằng quy chế tự suy đoán. Kiểm tra lại kết nối và liên hệ GVCN nếu cần.'], teacher ? ['flexible_config'] : []);
  if (teacher) {
    add('setup', '1. Thiết lập lớp và phân quyền', [
      'Vào Cấu hình Lớp & Năm học để kiểm tra thông tin lớp. Hồ sơ học sinh hỗ trợ nhập Excel và thứ tự STT Excel; đối chiếu mã và họ tên trước khi lưu.',
      'Kiểm tra phân tổ, biến động sĩ số và tài khoản cán bộ lớp tại Phân quyền 9 vị trí. Không xóa hồ sơ học sinh nghỉ học nếu cần giữ lịch sử.',
      'Vào Phương thức & quy chế thi đua, kiểm tra phương thức và tuần hiệu lực. Chỉ lưu phiên bản mới khi thực sự cần đổi quy chế; không đổi để thử giao diện trên lớp thật.'
    ], ['config','students','roles','flexible_config']);
    add('daily', '2. Quản lý lớp hằng ngày', ['Điểm danh đúng ngày, đối chiếu thông tin có phép/không phép. Kiểm tra báo cáo và đề xuất của cán bộ lớp; chỉ duyệt khi đủ căn cứ.', 'Theo dõi lịch trực nhật, sổ quỹ và hoạt động Chi đoàn theo các chức năng được phân quyền.'], ['attendance','tickets','moderation','fund','plans']);
    if (mode === 'flexible_points') {
      add('teacher360', '3. Thi đua 360 – ghi nhận, duyệt và chốt tuần', [
        'Chọn đúng tuần, kiểm tra quy chế hiệu lực. Tổ trưởng có thể ghi nhận trong tuần hoặc tổng hợp trước buổi sinh hoạt; không yêu cầu học sinh ghi từng giờ/tiết phát biểu.',
        'Trong Trung tâm kiểm duyệt, kiểm tra nội dung, số lượt, CP/KP, điểm cộng/trừ và nguồn có nguy cơ trùng. Chỉ dùng Duyệt tất cả đối với các phiếu đủ điều kiện.',
        'Vào Bảng xếp hạng 4 Tổ (360), xác nhận từng tổ sau khi Tổ trưởng báo đã hoàn tất, kể cả tổ không có vi phạm. Xác nhận này hiện chỉ lưu trong phiên GVCN.',
        'Kiểm tra đủ bốn tổ, không còn phiếu cần xử lý và danh sách thành viên đúng. Chỉ nhấn Chốt điểm khi kết quả đã được đối chiếu. Không mở khóa tuần cũ nếu chưa có lý do và kiểm tra dữ liệu.'
      ], ['flexible_entry','moderation','flexible_standings']);
      add('report360', '4. Tổng kết tuần và báo cáo theo giai đoạn', [
        'Chọn tuần đã chốt, mở Xem chi tiết hoặc chọn từng tổ; kiểm tra vi phạm, số lượt phát biểu (nếu có áp dụng), điểm tuần, tổng điểm và bình quân tổ.',
        'Xuất Excel khi cần. Phân biệt điểm dự kiến với điểm đã chốt; chỉ trình chiếu thông tin phù hợp để học sinh rút kinh nghiệm, không công khai ghi chú nhạy cảm.',
        'Hồ sơ Rèn luyện 360 và báo cáo 4 tổ hỗ trợ các giai đoạn. Học kỳ/cả năm dùng tuần đã chốt; báo cáo tổ theo tháng hiện thống kê phiếu theo ngày, chưa có điểm bình quân tháng chính thức.'
      ], ['flexible_standings','flexible_student_profile']);
    }
    if (mode === 'abc') add('teacherABC','3. Thi đua A/B/C – xếp loại và tổng kết', [
      'Kiểm tra Tiêu chuẩn thi đua A/B/C và minh chứng của học sinh; đối chiếu đề xuất của Tổ trưởng trong Trung tâm kiểm duyệt.',
      'Chọn đúng tuần tại Thi đua cá nhân A/B/C, hoàn thiện xếp loại rồi chốt sổ khi đủ căn cứ. Xem Thi đua 4 tổ và Tổng hợp học kỳ A/B/C.',
      'Không dùng điểm 360 để tự quy đổi sang A/B/C. Khi cần đối chiếu phương thức cũ, GVCN có thể hiện cả hai menu; đây không phải chế độ chỉ đọc.'
    ], ['emulation_standards','moderation','discipline','team_emulation','semester_emulation']);
    add('profile', '5. Theo dõi và nhận xét từng học sinh', ['Vào Hồ sơ học sinh, chuyển Danh sách – Dạng thẻ, tìm đúng em và mở Hồ sơ hoặc Nhận xét.', 'Kiểm tra dữ liệu thực tế, đọc lại nội dung AI đề xuất (nếu đã kết nối) trước khi lưu hoặc gửi; không tự động công bố nhận xét cho phụ huynh.'], ['students','parent_comm']);
    add('tools', '6. Công cụ và bảo toàn dữ liệu', ['Dùng Tổng hợp điểm học tập để cập nhật kết quả các môn cuối kỳ hoặc cả năm; nhập điểm chi tiết từng môn là tùy chọn. Môn tôi dạy và theo dõi học tập sử dụng theo nhu cầu. Đối chiếu mã học sinh, không nhập đè khi chưa kiểm tra.', 'Sao lưu trước khi làm sạch dữ liệu thử hoặc nhập bù. Giữ lịch sử quy chế, điểm đã duyệt, hồ sơ và phân quyền.'], ['my_subject','vnedu_import','reports']);
  } else {
    if (roles.includes('lop_truong')) add('monitor','Lớp trưởng', [
      'Vào Tổng quan Lớp trưởng và Điểm danh hằng ngày; chọn đúng ngày và kiểm tra đủ thành viên. Chỉ đánh dấu có phép khi đã xác minh.',
      'Theo dõi báo cáo 4 Tổ trưởng, xác minh các trường hợp còn thiếu; gửi báo cáo tình hình lớp cho GVCN và xem trạng thái Phiếu đã gửi.',
      'Nếu được yêu cầu chỉnh sửa, bổ sung đúng nội dung và gửi lại. Không tự duyệt cuối cùng hoặc chốt điểm thay GVCN.'
    ], ['monitor_overview','monitor_attendance','monitor_teams','monitor_verify','monitor_report','monitor_tickets']);
    if (roles.includes('lop_truong') && mode === 'flexible_points') add('monitor360','Lớp trưởng – theo dõi thi đua 360', ['Mở Thi đua linh hoạt 360 để theo dõi và đối chiếu thông tin trong phạm vi được cấp quyền. Báo GVCN nếu phát hiện trùng hoặc thiếu dữ liệu.'], ['monitor_emulation']);
    const teamRoles = roles.filter(r => /^to_truong_[1-4]$/.test(r));
    if (teamRoles.length) {
      const teams = [...new Set(teamRoles.map(r => r.slice(-1)))].join(', ');
      add('team', `Tổ trưởng – Tổ ${teams}`, ['Chỉ ghi nhận học sinh trong tổ được giao. Điểm danh theo ngày, đối chiếu CP/KP; ghi rõ nội dung cần GVCN xác minh.', 'Có thể ghi nhận thi đua bất cứ lúc nào hoặc tổng hợp cuối tuần; báo GVCN đã hoàn thành trước sinh hoạt lớp, kể cả khi không có vi phạm.'], ['students','attendance','tickets']);
      if (mode === 'flexible_points') add('team360','Tổ trưởng – ghi nhận thi đua 360', ['Vào Ghi nhận Thi đua Tổ, chọn đúng tuần, học sinh và ngày ghi nhận theo biểu mẫu. Không tự suy diễn ngày xảy ra sự việc; buổi/tiết chỉ bổ sung khi có thông tin.', 'Nhập vi phạm theo tiêu chí và số lượt; tổng hợp lượt phát biểu chưa gửi trong tuần nếu lớp có áp dụng. Không nhập lại lượt đã gửi. Việc làm tốt ghi nội dung để GVCN xét điểm.', 'Nhấn Gửi ghi nhận lên Trung tâm Kiểm duyệt. Xem các bản ghi đã gửi của tổ trong tuần để tránh trùng; nếu sai, báo GVCN xử lý theo trạng thái phiếu.'], ['flexible_entry']);
      if (mode === 'abc') add('teamABC','Tổ trưởng – đề xuất thi đua A/B/C', ['Xem tiêu chuẩn thi đua A/B/C, tổng hợp minh chứng và gửi báo cáo/đề xuất của tổ. GVCN kiểm tra và quyết định xếp loại cuối cùng.'], ['emulation_standards','tickets']);
    }
    if (roles.includes('lop_pho_lao_dong')) add('labor','Phó lao động', ['Vào Lịch trực nhật, chọn tuần, ngày và buổi; phân công đúng học sinh. Kiểm tra trước khi lưu nháp hoặc gửi GVCN duyệt; In lịch khi cần.', 'Chỉ ghi nhận khi có sự việc vệ sinh cần báo; xem Tổng hợp tuần tự động và Lịch sử. Không phát sinh điểm từ thông tin này.'], ['labor_schedule','labor_hygiene','labor_assets','labor_collective','labor_report','labor_history']);
    if (roles.includes('thu_quy')) add('fund','Thủ quỹ', ['Vào Sổ quỹ lớp, kiểm tra số liệu thu/chi. Lập phiếu thu/chi qua Báo cáo và đề xuất, ghi rõ lý do và số tiền; theo dõi trạng thái GVCN duyệt.', 'Không tự xác nhận khoản thu/chi thay GVCN hoặc công khai thông tin tài chính cá nhân.'], ['fund','tickets']);
    if (roles.includes('bi_thu')) add('secretary','Bí thư Chi đoàn', ['Vào Kế hoạch & Chi đoàn để theo dõi nhiệm vụ, ghi nhận hoạt động và gửi báo cáo/đề xuất cho GVCN.', 'Kiểm tra nội dung và thời gian trước khi gửi; không tự thay đổi điểm thi đua của học sinh.'], ['plans','tickets']);
    if (roles.includes('test_mode')) add('test','Chế độ kiểm thử', ['Chỉ dùng dữ liệu giả lập và các thao tác được xác nhận là không ghi dữ liệu. Không chốt tuần, xóa dữ liệu hoặc lưu quy chế của lớp thật.'], []);
    add('student','Nhận phản hồi cuối tuần', ['Theo dõi bảng tổng kết do GVCN công bố phù hợp, trao đổi riêng nếu cần đính chính; phát huy ưu điểm và khắc phục hạn chế.', 'Học sinh không được cấp tài khoản cán bộ lớp nhận hướng dẫn và kết quả từ GVCN; APP chưa mở quyền xem bảng điểm chi tiết cho mọi học sinh.']);
  }
  add('trouble','Khi gặp sự cố', ['Nếu mất mạng hoặc lỗi gửi, kiểm tra trạng thái đã gửi trước khi thử lại; không bấm liên tục.', 'Nếu tuần đã chốt hoặc quy chế chưa xác minh, không cố vượt khóa. Báo GVCN/Quản trị viên để đối chiếu.', 'Khi gửi ảnh lỗi, che API key, mật khẩu, mã học sinh và thông tin phụ huynh.']);
  return result;
}

function UsageGuideTab({ roles, mode, teacher, preview, availableTabs, onNavigate }: {
  roles: readonly string[]; mode: EmulationMenuMode; teacher: boolean; preview: boolean;
  availableTabs: { id: string; label: string }[]; onNavigate: (tab: string) => void;
}) {
  // These controls are local reading preferences, not role or regulation changes.
  const [guideView, setGuideView] = useState<'compare' | 'teacher' | 'officer'>('compare');
  const [readMode, setReadMode] = useState<EmulationMenuMode | 'current'>('current');
  const [readRole, setReadRole] = useState('to_truong_1');
  const readingMode = teacher && readMode !== 'current' ? readMode : mode;
  const readingOfficer = teacher && guideView === 'officer';
  const readOnly = teacher && (readingOfficer || readingMode !== mode);
  const sections = getUsageGuideSections(readingOfficer ? [readRole] : roles, readingMode, teacher && !readingOfficer);
  const guideTabs = readOnly ? [] : availableTabs;
  const titles = roles.map(r => ROLES.find(x => x.id === r)?.title).filter(Boolean);
  return <div className="space-y-4">
    <header className="rounded-2xl bg-gradient-to-r from-[#102744] to-[#006B55] text-white p-5 shadow-sm">
      <h2 className="text-xl font-extrabold flex items-center gap-2"><BookOpen className="w-6 h-6"/>Hướng dẫn sử dụng GVCN 360 AI PRO</h2>
      <p className="mt-2 text-sm text-teal-100">{teacher ? 'Giáo viên chủ nhiệm' : titles.join(' • ') || 'Cán bộ lớp'} • {mode === 'flexible_points' ? 'Thi đua linh hoạt 360' : mode === 'abc' ? 'Thi đua A/B/C' : 'Chưa xác minh phương thức'}</p>
      <p className="mt-1 text-xs text-white/90">Hướng dẫn theo vai trò và menu đang được phép sử dụng; đọc hướng dẫn không ghi dữ liệu.</p>
      {preview && <p className="mt-2 text-xs font-bold text-amber-100">Đang ở chế độ GVCN xem/thao tác thay vai trò. Một số thao tác thay Tổ trưởng có thể ghi phiếu thật; không thử trên dữ liệu chính thức.</p>}
    </header>
    {teacher && <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-4">
      <div className="flex flex-wrap gap-2" aria-label="Nhóm hướng dẫn">
        {([['compare','1. Chọn phương thức'],['teacher','2. Hướng dẫn giáo viên'],['officer','3. Sổ tay cán bộ lớp']] as const).map(([id,label]) => <button key={id} type="button" aria-pressed={guideView === id} onClick={() => setGuideView(id)} className={`rounded-lg px-3 py-2 text-sm font-bold ${guideView === id ? 'bg-[#102744] text-white' : 'bg-slate-100 text-[#006B55]'}`}>{label}</button>)}
      </div>
      {guideView === 'compare' ? <div className="space-y-3">
        <h3 className="font-extrabold text-[#006B55]">Chọn phương thức phù hợp với lớp</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <article className="rounded-xl border border-slate-200 p-4 space-y-2"><h4 className="font-bold text-[#102744]">A/B/C – xếp loại theo tiêu chuẩn</h4><p className="text-sm">Phù hợp khi cần tổng kết đơn giản theo mức A, B, C. Giáo viên thiết lập tiêu chuẩn, đối chiếu minh chứng rồi quyết định xếp loại. Tổng kết tổ theo kết quả xếp loại.</p><p className="text-sm bg-slate-50 rounded-lg p-2">Ví dụ: một lần đi trễ, ba lượt phát biểu. Xếp loại phụ thuộc tiêu chuẩn của lớp; không mặc định là B.</p><button type="button" className="text-[#006B55] font-bold text-sm underline" onClick={() => {setReadMode('abc');setGuideView('teacher');}}>Đọc hướng dẫn A/B/C →</button></article>
          <article className="rounded-xl border border-teal-200 p-4 space-y-2"><h4 className="font-bold text-[#006B55]">360 – tích lũy điểm linh hoạt</h4><p className="text-sm">Phù hợp khi cần thấy từng lỗi, đóng góp và điểm tuần. Giáo viên chọn điểm nền, tiêu chí, điểm cộng/trừ và cách xếp hạng tổ; có thể không xét phát biểu.</p><p className="text-sm bg-teal-50 rounded-lg p-2">Ví dụ giả định: 100 − 10 + 3 × 2 = 96 điểm. Nếu không xét phát biểu: 90 điểm. Điểm thực tế theo quy chế và phiếu đã duyệt.</p><button type="button" className="text-[#006B55] font-bold text-sm underline" onClick={() => {setReadMode('flexible_points');setGuideView('teacher');}}>Đọc hướng dẫn 360 →</button></article>
        </div>
        <p className="text-sm text-slate-700">Cả hai là thi đua nội bộ, không tự quy đổi thành đánh giá rèn luyện TT22. Chọn một phương thức tại Phương thức &amp; quy chế thi đua sau khi thống nhất tiêu chí với lớp; kiểm tra tuần hiệu lực trước khi lưu. Không xóa lịch sử khi đổi phương thức.</p>
        <p className="text-xs text-slate-500">Đọc hướng dẫn hoặc xem ví dụ không đổi cấu hình, không ghi điểm.</p>
        {availableTabs.some(t=>t.id==='flexible_config') && <button type="button" onClick={()=>onNavigate('flexible_config')} className="rounded-lg border border-teal-200 px-3 py-2 text-sm font-bold text-[#006B55]">Mở cấu hình phương thức (chỉ điều hướng) →</button>}
      </div> : <div className="flex flex-wrap gap-3 items-end">
        <label className="text-sm font-semibold text-slate-700">Phương thức muốn đọc<select value={readMode} onChange={e=>setReadMode(e.target.value as EmulationMenuMode | 'current')} className="block mt-1 rounded-lg border border-slate-200 p-2"><option value="current">Đang sử dụng</option><option value="abc">A/B/C</option><option value="flexible_points">360</option></select></label>
        {readingOfficer && <label className="text-sm font-semibold text-slate-700">Vai trò muốn xem<select value={readRole} onChange={e=>setReadRole(e.target.value)} className="block mt-1 rounded-lg border border-slate-200 p-2">{ROLES.filter(r=>['lop_truong','lop_pho_lao_dong','to_truong_1','to_truong_2','to_truong_3','to_truong_4','thu_quy','bi_thu'].includes(r.id)).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>}
        {readOnly && <p className="text-xs font-bold text-amber-800">Chỉ xem tài liệu hướng dẫn; không đổi vai trò, quy chế hoặc quyền truy cập.</p>}
      </div>}
    </div>}
    {(!teacher || guideView !== 'compare') && sections.map(section => <section key={section.id} className="rounded-xl bg-white border border-slate-200 p-4 shadow-xs">
      <h3 className="font-bold text-base text-[#006B55]">{section.title}</h3>
      <ol className="list-decimal pl-5 mt-2 space-y-1.5 text-sm leading-relaxed text-slate-700">{section.steps.map((step,i) => <li key={i}>{step}</li>)}</ol>
      <div className="flex flex-wrap gap-2 mt-3">{section.tabs.map(id => guideTabs.find(tab => tab.id === id)).filter((tab): tab is {id:string;label:string} => Boolean(tab)).map(tab => <button key={tab.id} type="button" className="px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-[#006B55] text-xs font-bold hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-teal-700" onClick={() => onNavigate(tab.id)}>{tab.label} →</button>)}</div>
    </section>)}
  </div>;
}

export default function App() {
  // 1. Trạng thái xác thực Firebase & Kiểm soát quyền Giáo viên
  const [user, setUser] = useState<User | null>(null);
  const [userRootReady, setUserRootReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [teacherAccessState, setTeacherAccessState] = useState<
    'checking' | 'approved' | 'unregistered' | 'pending' | 'rejected' | 'revoked'
  >('checking');
  const [teacherAccessRequest, setTeacherAccessRequest] = useState<TeacherAccessRequest | null>(null);
  const [isSubmittingAccessRequest, setIsSubmittingAccessRequest] = useState(false);
  const [classConfigLoaded, setClassConfigLoaded] = useState(false);
  const [needsFirstWorkspaceSetup, setNeedsFirstWorkspaceSetup] = useState(false);
  const [isCreatingFirstWorkspace, setIsCreatingFirstWorkspace] = useState(false);
  const [adminTeacherRequests, setAdminTeacherRequests] = useState<TeacherAccessRequest[]>([]);
  const [processingTeacherUid, setProcessingTeacherUid] = useState<string | null>(null);
  const [sessionKind, setSessionKind] = useState<'none' | 'teacher' | 'officer'>('none');
  const [officerMembership, setOfficerMembership] = useState<OfficerMembershipRecord | null>(null);
  const [officerMembershipLoading, setOfficerMembershipLoading] = useState(false);
  const [showOfficerChangePasswordModal, setShowOfficerChangePasswordModal] = useState(false);
  const [officerAccounts, setOfficerAccounts] = useState<OfficerAccountRecord[]>([]);
  const [roleAssignments, setRoleAssignments] = useState<RoleAssignmentRecord[]>([]);
  const [roleAssignmentHistory, setRoleAssignmentHistory] = useState<RoleAssignmentHistoryRecord[]>([]);
  const [showOfficerReconciliationModal, setShowOfficerReconciliationModal] = useState(false);
  const [officerLoginStatusMap, setOfficerLoginStatusMap] = useState<
    Record<string, OfficerLiveMembershipStatus>
  >({});
  const [permissionAuditLogs, setPermissionAuditLogs] = useState<PermissionAuditLogRecord[]>([]);
  const [geminiKeyStatus, setGeminiKeyStatus] = useState<TeacherGeminiKeyStatus>(INITIAL_GEMINI_KEY_STATUS);
  const [showGeminiKeyModal, setShowGeminiKeyModal] = useState(false);
  const [geminiStep2DismissedUid, setGeminiStep2DismissedUid] = useState<string | null>(null);
  const [serverVerifiedAdmin, setServerVerifiedAdmin] = useState(false);
  const [adminConfigMissing, setAdminConfigMissing] = useState(false);
  const [earlyWarningScoreThreshold, setEarlyWarningScoreThreshold] = useState<number>(5.5);
  const [earlyWarningMeritThreshold, setEarlyWarningMeritThreshold] = useState<number>(95);
  const [adminTeacherAuditLogs, setAdminTeacherAuditLogs] = useState<TeacherApprovalAuditLog[]>([]);
  const [adminTeacherKeyStatusByUid, setAdminTeacherKeyStatusByUid] = useState<
    Record<string, TeacherKeyPublicStatus>
  >({});
  const previousAuthUidRef = useRef<string | null>(null);
  const recordedOfficerLoginUidRef = useRef<string | null>(null);

  const isPrimaryAdmin = useMemo(
    () => Boolean(sessionKind === 'teacher' && user?.emailVerified && serverVerifiedAdmin),
    [sessionKind, user?.emailVerified, serverVerifiedAdmin]
  );

  // Xác minh quyền Quản trị viên (ADMIN_UIDS / admins/{uid}) và trạng thái phê duyệt trực tiếp từ máy chủ
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || !user.emailVerified) {
      setServerVerifiedAdmin(false);
      setAdminConfigMissing(false);
      return;
    }
    let cancelled = false;
    fetchAuthenticatedJson<{
      authenticated?: boolean;
      approved?: boolean;
      approvalStatus?: string;
      isAdmin?: boolean;
      isPrimaryAdmin?: boolean;
      adminConfigured?: boolean;
    }>('/api/auth/verify', {
      method: 'GET',
      timeoutMs: 12_000,
    })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok && res.data) {
          const verifiedAdmin = res.data.isAdmin === true || res.data.isPrimaryAdmin === true;
          const missingAdminEnv = res.data.adminConfigured === false;
          setServerVerifiedAdmin(verifiedAdmin);
          setAdminConfigMissing(missingAdminEnv);

          if (verifiedAdmin || res.data.approved === true) {
            try {
              const userRef = doc(db, 'users', user.uid);
              const rootSnap = await getDoc(userRef);
              if (!rootSnap.exists()) {
                await setDoc(userRef, {
                  uid: user.uid,
                  email: user.email || '',
                  displayName: user.displayName || 'Giáo viên chủ nhiệm',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              if (!cancelled) {
                setTeacherAccessState('approved');
                setUserRootReady(true);
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
            }
          } else if (missingAdminEnv) {
            // Không tự cấp quyền Admin khi thiếu ADMIN_UIDS, nhưng vẫn cho phép tài khoản chủ đã có hồ sơ users/{uid} mở dữ liệu lớp hiện hữu
            try {
              const rootSnap = await getDoc(doc(db, 'users', user.uid));
              if (!cancelled && rootSnap.exists()) {
                setTeacherAccessState('approved');
                setUserRootReady(true);
              }
            } catch {
              // Bỏ qua nếu không có quyền đọc users/{uid}
            }
          }
        } else {
          setServerVerifiedAdmin(false);
        }
      })
      .catch(() => {
        if (!cancelled) setServerVerifiedAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, sessionKind]);

  const [activeRoleId, setActiveRoleId] = useState('gvcn');
  const [moderationSubTab, setModerationSubTab] = useState<'tickets' | 'flexible' | 'cross_source' | 'information'>('tickets');



  // 3. Cấu hình lớp học & danh sách workspace đã lưu (khởi tạo trung tính, không gán cứng 12D6)
  const [classConfig, setClassConfig] = useState<ClassConfig>(EMPTY_CLASS_CONFIG);
  const [savedWorkspaces, setSavedWorkspaces] = useState<SavedWorkspace[]>([]);
  const [configForm, setConfigForm] = useState<ClassConfig>(EMPTY_CLASS_CONFIG);

  // 4. Dữ liệu thời gian thực từ Cloud Firestore
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentPiiMap, setStudentPiiMap] = useState<Record<string, StudentPiiRecord>>({});
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [plans, setPlans] = useState<ClassPlanRecord[]>([]);
  const [youthActivities, setYouthActivities] = useState<YouthActivityRecord[]>([]);
  const [classMemories, setClassMemories] = useState<ClassMemoryRecord[]>([]);
  const [subjectScores, setSubjectScores] = useState<Record<string, SubjectScoreRecord>>({});
  const [vneduImportHistory, setVneduImportHistory] = useState<VneduImportLog[]>([]);
  const [grade12Profiles, setGrade12Profiles] = useState<Record<string, Grade12Profile>>({});
  const [pedagogicalObservationsMap, setPedagogicalObservationsMap] = useState<
    Record<string, PedagogicalObservationRecord>
  >({});
  const [reportCardCommentsMap, setReportCardCommentsMap] = useState<
    Record<string, ReportCardCommentRecord>
  >({});
  const [parentMessagesMap, setParentMessagesMap] = useState<Record<string, ParentMessageRecord>>({});

  // 5. Phân hệ Thi đua A/B/C
  const [emulationStandards, setEmulationStandards] = useState<EmulationStandards>(DEFAULT_EMULATION_STANDARDS);
  const [selectedEmulationWeek, setSelectedEmulationWeek] = useState('Tuần 1');
  const [selectedEmulationMonth, setSelectedEmulationMonth] = useState('Tháng 9');
  const [selectedEmulationSemester, setSelectedEmulationSemester] = useState('Học kỳ I');
  const [emulationDraftsByWeek, setEmulationDraftsByWeek] = useState<
    Record<string, Record<string, WeeklyEmulationDraftEntry>>
  >({});
  const [laborScheduleDrafts, setLaborScheduleDrafts] = useState<Record<string, any>>({});
  const [laborHygieneDrafts, setLaborHygieneDrafts] = useState<Record<string, any>>({});

  const [teacherHonorific, setTeacherHonorific] = useState<'Cô' | 'Thầy'>(() => {
    try {
      return (localStorage.getItem('gvcn360_teacher_honorific') as 'Cô' | 'Thầy') || 'Cô';
    } catch {
      return 'Cô';
    }
  });
  const [showWeekCalibrateModal, setShowWeekCalibrateModal] = useState(false);
  const [targetCalibrateWeek, setTargetCalibrateWeek] = useState(1);

  const currentVietnamHour = useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: 'numeric',
        hour12: false,
      }).formatToParts(new Date());
      const hPart = parts.find((p) => p.type === 'hour');
      return hPart ? Number(hPart.value) : new Date().getHours();
    } catch {
      return new Date().getHours();
    }
  }, []);

  const timeGreeting = currentVietnamHour < 12 ? 'Chào buổi sáng' : currentVietnamHour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

  const toggleTeacherHonorific = () => {
    const next = teacherHonorific === 'Cô' ? 'Thầy' : 'Cô';
    setTeacherHonorific(next);
    try { localStorage.setItem('gvcn360_teacher_honorific', next); } catch {}
  };

  const shortTeacherName = useMemo(() => {
    const name = classConfig.teacherName || user?.displayName || 'Giáo viên';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 3) {
      return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
    }
    return parts[parts.length - 1] || name;
  }, [classConfig.teacherName, user?.displayName]);

  const currentSchoolWeekNum = useMemo(() => {
    if (!classConfig.schoolName.trim() || !classConfig.className.trim() || !classConfig.schoolYear.trim()) {
      return 1;
    }
    const safeSchool = normalizeSlug(classConfig.schoolName, 'school');
    const safeClass = normalizeSlug(classConfig.className, 'class');
    const safeYear = normalizeSlug(classConfig.schoolYear, 'year');
    const wsId = `${safeSchool}_${safeClass}_${safeYear}`.slice(0, 120);
    return getCurrentSchoolWeek(wsId, classConfig.schoolYear);
  }, [classConfig.schoolName, classConfig.className, classConfig.schoolYear]);

  const todayVietnamStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        weekday: 'long',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toLocaleDateString('vi-VN');
    }
  }, []);


  const handleSaveHygieneDraft = async (weekLabel: string, dayLabel: string, sessionLabel: string, draftData: any): Promise<boolean> => {
    if (!user) return false;
    const targetOwnerUid = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const draftDocId = normalizeSlug(`${weekLabel}_${dayLabel}_${sessionLabel}`, 'hygiene');

    console.log(`[HYGIENE_SAVE_START] week=${weekLabel}, day=${dayLabel}, session=${sessionLabel}`);

    try {
      const docRef = doc(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'labor_hygiene_drafts', draftDocId);
      await setDoc(docRef, {
        ownerUid: targetOwnerUid,
        weekLabel,
        dayLabel,
        sessionLabel,
        draftData,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      }, { merge: true });

      console.log(`[HYGIENE_WRITE_OK] id=${draftDocId}`);

      const serverSnap = await getDocFromServer(docRef);
      console.log(`[HYGIENE_SERVER_VERIFY] id=${draftDocId}, exists=${serverSnap.exists()}, fromCache=${serverSnap.metadata.fromCache}`);

      showToast(`Đã lưu nháp kiểm tra vệ sinh ${weekLabel} (${dayLabel} - ${sessionLabel}) thành công!`);
      return true;
    } catch (err) {
      console.error(`[HYGIENE_ERROR] id=${draftDocId}`, err);
      handleFirestoreError(err, OperationType.WRITE, `users/${targetOwnerUid}/workspaces/${targetWsId}/labor_hygiene_drafts/${draftDocId}`);
      showToast(`Lưu nháp vệ sinh thất bại. Đã giữ nguyên dữ liệu đang nhập.`, 'error');
      return false;
    }
  };

  const handleCreateHygieneTicket = async (payload: {
    type: 'kiem_tra_ve_sinh';
    typeLabel: string;
    studentName: string;
    category: string;
    weekLabel: string;
    date: string;
    description: string;
    submittedByRole: string;
    submittedByTitle: string;
    submittedByUid: string;
    status: 'pending';
    hygieneData: any;
    createdAtMs: number;
  }): Promise<boolean> => {
    if (!user) return false;
    if (payload.hygieneData?.kind === HYGIENE_INFORMATION_KIND && !isRealLaborDeputy) { showToast('Chế độ xem trước: không gửi thông tin thật.', 'error'); return false; }
    const targetOwnerUid = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    try {
      await addDoc(collection(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'tickets'), {
        ...payload,
        ownerUid: targetOwnerUid,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Đã gửi thông tin sự việc vệ sinh để GVCN nắm bắt!');
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${targetOwnerUid}/workspaces/${targetWsId}/tickets`);
      showToast('Gửi phiếu kiểm tra vệ sinh thất bại.', 'error');
      return false;
    }
  };

  const handleSaveScheduleDraft = async (weekLabel: string, draftData: any): Promise<boolean> => {
    if (!user) return false;
    const targetOwnerUid = sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const weekDocId = normalizeSlug(weekLabel, 'week');
    
    const regularCount = draftData?.regularAssignments ? Object.values(draftData.regularAssignments).reduce((acc: number, list: any) => acc + (Array.isArray(list) ? list.length : 0), 0) : 0;
    const suppCount = draftData?.supplementalDuties ? draftData.supplementalDuties.length : 0;
    const shiftsCount = Object.keys(draftData?.regularAssignments || {}).length;

    console.log(`[DRAFT_SAVE_START] weekId=${weekDocId}, shifts=${shiftsCount}, regCount=${regularCount}, suppCount=${suppCount}`);

    try {
      const docRef = doc(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'labor_schedule_drafts', weekDocId);
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          ownerUid: targetOwnerUid,
          weekLabel,
          draftData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(docRef, {
          weekLabel,
          draftData,
          updatedAt: serverTimestamp(),
        });
      }

      console.log(`[DRAFT_WRITE_OK] weekId=${weekDocId}`);

      const serverSnap = await getDocFromServer(docRef);
      const exists = serverSnap.exists();
      const fromCache = serverSnap.metadata.fromCache;
      const hasPending = serverSnap.metadata.hasPendingWrites;

      console.log(`[DRAFT_SERVER_VERIFY] weekId=${weekDocId}, exists=${exists}, fromCache=${fromCache}, hasPendingWrites=${hasPending}`);

      showToast(`Đã lưu và xác thực bản nháp ${weekLabel} trên Firestore!`);
      return true;
    } catch (err) {
      console.error(`[DRAFT_ERROR] weekId=${weekDocId}`, err);
      handleFirestoreError(err, OperationType.WRITE, `users/${targetOwnerUid}/workspaces/${targetWsId}/labor_schedule_drafts/${weekDocId}`);
      showToast(`Lưu bản nháp ${weekLabel} thất bại. Đã giữ nguyên lịch đang nhập.`, 'error');
      return false;
    }
  };

  const handleDeleteScheduleDraft = async (weekLabel: string): Promise<boolean> => {
    if (!user) return false;
    const targetOwnerUid = sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const weekDocId = normalizeSlug(weekLabel, 'week');
    try {
      const docRef = doc(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'labor_schedule_drafts', weekDocId);
      await deleteDoc(docRef);
      const serverSnap = await getDocFromServer(docRef);
      if (!serverSnap.exists()) {
        showToast(`Đã xóa bản nháp ${weekLabel} thành công!`);
        return true;
      } else {
        showToast(`Xóa bản nháp chưa hoàn tất, vui lòng thử lại.`, 'error');
        return false;
      }
    } catch (err) {
      console.error(`[DRAFT_DELETE_ERROR] weekId=${weekDocId}`, err);
      handleFirestoreError(err, OperationType.DELETE, `users/${targetOwnerUid}/workspaces/${targetWsId}/labor_schedule_drafts/${weekDocId}`);
      showToast(`Xóa bản nháp ${weekLabel} thất bại.`, 'error');
      return false;
    }
  };
  const [disciplineTeamFilter, setDisciplineTeamFilter] = useState('all');
  const [isSavingDrafts, setIsSavingDrafts] = useState(false);
  const [weeklySnapshots, setWeeklySnapshots] = useState<WeeklySnapshot[]>([]);
  const [emulationAdjustLogs, setEmulationAdjustLogs] = useState<EmulationAdjustmentLog[]>([]);
  const [isLockingWeek, setIsLockingWeek] = useState(false);
  const [adjustModalData, setAdjustModalData] = useState<{
    studentCode: string;
    studentName: string;
    team: number;
    oldRank: EmulationRank;
  } | null>(null);
  const [adjustNewRank, setAdjustNewRank] = useState<EmulationRank>('A');
  const [adjustReason, setAdjustReason] = useState('');
  const [newCriterionText, setNewCriterionText] = useState('');
  const [newCriterionGroup, setNewCriterionGroup] = useState<'gradeB' | 'gradeC' | 'severeSemesterFail'>('gradeB');
  const [teamBonusRule, setTeamBonusRule] = useState({
    enabled: false,
    ruleNote: 'GVCN chưa ban hành thang điểm quy đổi riêng cho tổ — chỉ thống kê tỷ lệ đạt A, B, C theo văn bản chuẩn.',
  });

  // 6. Hồ sơ học sinh & Modals
  const [searchStudent, setSearchStudent] = useState('');
  const [filterTeam, setFilterTeam] = useState('all');
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [studentForm, setStudentForm] = useState<{
    code: string;
    moetCode: string;
    fullName: string;
    gender: 'Nam' | 'Nữ';
    dob: string;
    team: number;
    role: string;
    secondRole?: string;
    parentName: string;
    parentPhone: string;
    note: string;
  }>({
    code: '',
    moetCode: '',
    fullName: '',
    gender: 'Nữ',
    dob: '',
    team: 1,
    role: 'member',
    secondRole: '',
    parentName: '',
    parentPhone: '',
    note: '',
  });
  const [showBulkStudentModal, setShowBulkStudentModal] = useState(false);
  const [showRosterOrderModal, setShowRosterOrderModal] = useState(false);
  const [isApplyingRosterOrder, setIsApplyingRosterOrder] = useState(false);
  const [bulkWorkbook, setBulkWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkSheetNames, setBulkSheetNames] = useState<string[]>([]);
  const [bulkSelectedSheet, setBulkSelectedSheet] = useState('');
  const [bulkHeaders, setBulkHeaders] = useState<string[]>([]);
  const [bulkDataRows, setBulkDataRows] = useState<string[][]>([]);
  const [bulkHeaderRowIndex, setBulkHeaderRowIndex] = useState(-1);
  const [bulkColumnMapping, setBulkColumnMapping] = useState<StudentColumnMapping>({
    stt: -1,
    fullName: -1,
    gender: -1,
    dob: -1,
    parentName: -1,
    parentPhone: -1,
    moetCode: -1,
    team: -1,
    role: -1,
  });
  const [bulkStudentText, setBulkStudentText] = useState('');
  const [bulkParsedRows, setBulkParsedRows] = useState<ParsedStudentRow[]>([]);
  const [bulkResolutions, setBulkResolutions] = useState<Record<number, LegacyResolutionAction>>({});
  const [isSavingBulkStudents, setIsSavingBulkStudents] = useState(false);
  const [showDeleteAllModal, setShowDeleteAllModal] = useState(false);
  const [isDeletingAllStudents, setIsDeletingAllStudents] = useState(false);
  const [autoRankAEnabled, setAutoRankAEnabled] = useState(true);

  // 6b. Phân hệ Thi đua Tích lũy Điểm Linh hoạt 360 (giữ nguyên song song bộ A/B/C)
  const [flexibleConfig, setFlexibleConfig] = useState<FlexibleEmulationConfig>(() =>
    createDefaultFlexibleEmulationConfig()
  );
  const [flexibleConfigHistory, setFlexibleConfigHistory] = useState<FlexibleEmulationConfig[]>([]);
  const [emulationMenuRead, setEmulationMenuRead] = useState<{key: string; mode: EmulationMenuMode}>({key: '', mode: 'unknown'});
  const [historyMenuScope, setHistoryMenuScope] = useState('');
  const [officerVerifiedHistory, setOfficerVerifiedHistory] = useState<{key: string; history?: FlexibleEmulationConfig[]}>({key: ''});
  // CROSS-FAST-03C.4.5: separate, server-confirmed read model for preview only.
  const [canonicalClassProof, setCanonicalClassProof] = useState('');
  const [canonicalTeacherProof, setCanonicalTeacherProof] = useState('');
  const [canonicalReads, setCanonicalReads] = useState<CanonicalPreviewReads>({key: ''});

  const [flexibleRecords, setFlexibleRecords] = useState<FlexibleEmulationRecord[]>([]);
  const [flexibleWeekSnapshots, setFlexibleWeekSnapshots] = useState<FlexibleWeekSnapshot[]>([]);
  const [flexibleTeamHistory, setFlexibleTeamHistory] = useState<FlexibleTeamHistoryRecord[]>([]);
  const [flexibleAuditLogs, setFlexibleAuditLogs] = useState<FlexibleAuditLogRecord[]>([]);
  const [flexibleSelectedStudentId, setFlexibleSelectedStudentId] = useState<string>('');

  const isRealOfficer = sessionKind === 'officer' && Boolean(officerMembership?.active);
  const isRealMonitor = isRealOfficer && Boolean(officerMembership?.roles?.includes('lop_truong'));
  const isRealLaborDeputy = isRealOfficer && Boolean(officerMembership?.roles?.includes('lop_pho_lao_dong'));

  const isLaborDeputyActive =
    isRealLaborDeputy || (!isRealOfficer && activeRoleId === 'lop_pho_lao_dong');
  const isMonitorActive =
    isRealMonitor || (!isRealOfficer && activeRoleId === 'lop_truong');

  const isLabor = isLaborDeputyActive || (sessionKind === 'officer' && Boolean(officerMembership?.roles?.includes('lop_pho_lao_dong')));
  const isTreasurer = (!isRealOfficer && activeRoleId === 'thu_quy') || (sessionKind === 'officer' && Boolean(officerMembership?.roles?.includes('thu_quy')));
  const isSecretary = (!isRealOfficer && activeRoleId === 'bi_thu') || (sessionKind === 'officer' && Boolean(officerMembership?.roles?.includes('bi_thu')));
  const isSpecialOfficerRole = isLabor || isTreasurer || isSecretary;
  const isTeamLeader = (sessionKind === 'officer' && (officerMembership?.roles || []).some(r => r.startsWith('to_truong_'))) || (!isRealOfficer && activeRoleId.startsWith('to_truong_'));
  const isAnyOfficerOrTeamLeader = isSpecialOfficerRole || isTeamLeader;

  // Định danh lớp học an toàn cho Firestore doc ID (chỉ hợp lệ khi đã có thông tin lớp thật)
  const classWorkspaceId = useMemo(() => {
    if (!classConfig.schoolName.trim() || !classConfig.className.trim() || !classConfig.schoolYear.trim()) {
      return '';
    }
    const safeSchool = normalizeSlug(classConfig.schoolName, 'school');
    const safeClass = normalizeSlug(classConfig.className, 'class');
    const safeYear = normalizeSlug(classConfig.schoolYear, 'year');
    return `${safeSchool}_${safeClass}_${safeYear}`.slice(0, 120);
  }, [classConfig.schoolName, classConfig.className, classConfig.schoolYear]);

  // Existing persisted workspace identity includes school, class and school year (see classWorkspaceId above).
  const canonicalScopeKey = JSON.stringify([user?.uid || '', classConfig.schoolName, classConfig.className, classConfig.schoolYear]);
  const canonicalReadReady = previewReadsReady(canonicalReads, canonicalScopeKey, canonicalClassProof);
  const teacherVerifiedHistory = sessionKind === 'teacher' && teacherAccessState === 'approved' &&
    userRootReady && classConfigLoaded && canonicalClassProof === canonicalScopeKey && canonicalReads.key === canonicalScopeKey
    ? canonicalReads.history : undefined;
  const activeVerifiedHistory = sessionKind === 'officer' && officerMembership?.active &&
    officerVerifiedHistory.key === JSON.stringify([user?.uid, officerMembership.teacherUid, officerMembership.workspaceId])
    ? officerVerifiedHistory.history : teacherVerifiedHistory;

  const emulationMenuScope = sessionKind === 'officer' && officerMembership?.active
    ? JSON.stringify([user?.uid, officerMembership.teacherUid, officerMembership.workspaceId])
    : JSON.stringify([user?.uid, user?.uid, classWorkspaceId]);
  const emulationMenuMode: EmulationMenuMode = emulationMenuRead.key === emulationMenuScope ? emulationMenuRead.mode : 'unknown';
  const mayOpenHistoryMenu = sessionKind === 'teacher' && teacherAccessState === 'approved' && activeRoleId === 'gvcn' && !isRealOfficer;
  const historyMenuOpen = mayOpenHistoryMenu && historyMenuScope === emulationMenuScope && emulationMenuMode !== 'unknown';
  const isFlexOnly = emulationMenuMode === 'flexible_points' && !historyMenuOpen;
  const isAbcOnly = emulationMenuMode === 'abc' && !historyMenuOpen;

  const activeAllowedTabs = useMemo(() => {
    if (isLabor) {
      return new Set<string>([
        'labor_dashboard',
        'labor_schedule',
        'labor_hygiene',
        'labor_assets',
        'labor_collective',
        'labor_report',
        'labor_history',
        'class_memories',
        'usage_guide'
      ]);
    }
    if (isTreasurer) {
      return new Set<string>(['fund', 'class_memories', 'usage_guide']);
    }
    if (isSecretary) {
      return new Set<string>(['plans', 'class_memories', 'usage_guide']);
    }

    if (isTeamLeader) {
      const allowed = new Set<string>(['class_memories', 'usage_guide']);
      if (emulationMenuMode === 'abc') {
        allowed.add('tickets');
        allowed.add('emulation_standards');
        allowed.add('team_emulation');
      } else if (emulationMenuMode === 'flexible_points') {
        allowed.add('flexible_entry');
        allowed.add('flexible_standings');
      } else {
        allowed.add('tickets');
        allowed.add('emulation_standards');
        allowed.add('team_emulation');
        allowed.add('flexible_entry');
        allowed.add('flexible_standings');
      }
      return allowed;
    }

    if (sessionKind === 'officer' && officerMembership?.active) {
      const roles = officerMembership.roles || [];
      const hasMonitor = roles.includes('lop_truong');
      const hasTeamLeader = roles.some((r) => r.startsWith('to_truong_'));
      const allowed = new Set<string>(['usage_guide', 'class_memories']);
      if (hasMonitor) {
        allowed.add('monitor_overview');
        allowed.add('monitor_attendance');
        allowed.add('monitor_teams');
        allowed.add('monitor_emulation');
        allowed.add('monitor_verify');
        allowed.add('monitor_report');
        allowed.add('monitor_tickets');
        allowed.add('monitor_account');
      }
      if (!hasMonitor) {
        allowed.add('tickets');
      }
      if (hasTeamLeader) {
        allowed.add('students');
        allowed.add('attendance');
        allowed.add('emulation_standards');
        allowed.add('tickets');
        allowed.add('flexible_entry');
      }
      return allowed;
    }

    if (!isRealOfficer && activeRoleId === 'lop_truong') {
      const allowed = new Set<string>(['usage_guide', 'class_memories']);
      allowed.add('monitor_overview');
      allowed.add('monitor_attendance');
      allowed.add('monitor_teams');
      allowed.add('monitor_emulation');
      allowed.add('monitor_report');
      allowed.add('monitor_tickets');
      allowed.add('monitor_account');
      return allowed;
    }

    return null;
  }, [sessionKind, officerMembership, isRealOfficer, activeRoleId, isLabor, isTreasurer, isSecretary, isTeamLeader, emulationMenuMode]);

  // 2. Điều hướng & thông báo
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const officerAllowedTabs = activeAllowedTabs;

  const modeAllowsTab = (tab: string) => {
    if (tab === 'tickets' && sessionKind === 'teacher' && activeRoleId === 'gvcn' && isFlexOnly) return false;
    if (tab === 'emulation_standards' && isLaborDeputyActive) return true;
    return isEmulationMenuTabVisible(tab, emulationMenuMode, historyMenuOpen);
  };

  useEffect(() => { setHistoryMenuScope(''); }, [emulationMenuScope, activeRoleId, emulationMenuMode]);

  useEffect(() => {
    const allowed = officerAllowedTabs;
    if (allowed && !allowed.has(activeTab)) {
      if (isLabor) setActiveTab('labor_dashboard');
      else if (isTreasurer) setActiveTab('fund');
      else if (isSecretary) setActiveTab('plans');
      else if (isTeamLeader) {
        if (emulationMenuMode === 'flexible_points') setActiveTab('flexible_entry');
        else setActiveTab('tickets');
      } else {
        const fallback = ['labor_dashboard', 'fund', 'plans', 'monitor_overview', 'flexible_entry', 'tickets', 'class_memories', 'usage_guide'].find(t => allowed.has(t));
        if (fallback) setActiveTab(fallback);
      }
    }
  }, [activeTab, officerAllowedTabs, isLabor, isTreasurer, isSecretary, isTeamLeader, emulationMenuMode]);

  useEffect(() => {
    if (activeTab === 'tickets' && sessionKind === 'teacher' && activeRoleId === 'gvcn' && isFlexOnly) {
      setActiveTab('flexible_entry');
      return;
    }
    if (activeTab === 'moderation') {
      if (isFlexOnly) setModerationSubTab('flexible');
      else if (isAbcOnly) setModerationSubTab('tickets');
    }
  }, [activeTab, isFlexOnly, isAbcOnly, sessionKind, activeRoleId]);

  useEffect(() => {
    if ((activeTab === 'emulation_standards' && isLaborDeputyActive) || isEmulationMenuTabVisible(activeTab, emulationMenuMode, historyMenuOpen)) return;
    if (!officerAllowedTabs) { setActiveTab('dashboard'); return; }
    const fallback = ['monitor_overview','labor_dashboard','attendance','fund','plans','tickets','students'].find(t => officerAllowedTabs.has(t));
    if (fallback) setActiveTab(fallback);
  }, [activeTab, emulationMenuMode, historyMenuOpen, officerAllowedTabs, isLaborDeputyActive]);

  // 7. Ghi nhận & Trung tâm kiểm duyệt
  const [ticketForm, setTicketForm] = useState<{
    type: TicketType;
    studentId: string;
    category: string;
    emulationGroup: string;
    criterionId: string;
    secondCriterionId: string;
    isSimultaneousB: boolean;
    remindedBefore: boolean;
    evidence: string;
    weekLabel: string;
    points: number;
    amount: number;
    date: string;
    description: string;
  }>({
    type: 'ne_nep',
    studentId: '',
    category: 'Tuyên dương',
    emulationGroup: 'gradeA',
    criterionId: 'A1',
    secondCriterionId: '',
    isSimultaneousB: false,
    remindedBefore: false,
    evidence: '',
    weekLabel: selectedEmulationWeek || 'Tuần 1',
    points: 0,
    amount: 0,
    date: new Date().toISOString().split('T')[0],
    description: '',
  });
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false);
  const [processingTicketId, setProcessingTicketId] = useState<string | null>(null);
  const [modFilterType, setModFilterType] = useState('all');
  const [modFilterStatus, setModFilterStatus] = useState('pending');
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [batchConfirmModal, setBatchConfirmModal] = useState<{
    mode: 'selected' | 'all_eligible';
    eligibleTickets: TicketRecord[];
    excludedTickets: { ticket: TicketRecord; reason: string }[];
    snapshotVersions: Record<string, { status: string; version: number }>;
  } | null>(null);
  const [isBatchApproving, setIsBatchApproving] = useState(false);
  const [batchApprovalReport, setBatchApprovalReport] = useState<{
    batchId: string;
    successCount: number;
    totalScopeCount: number;
    needReviewCount: number;
    failedItems: { ticket: TicketRecord; reason: string }[];
    excludedTickets: { ticket: TicketRecord; reason: string }[];
    timestamp: string;
  } | null>(null);

  // 8. Điểm danh, Kế hoạch, Chi đoàn
  const [attendanceDate, setAttendanceDate] = useState(localAttendanceDate);
  const [attendanceSession, setAttendanceSession] = useState<'Sáng' | 'Chiều'>('Sáng');
  const [attendanceDraftsBySlot, setAttendanceDraftsBySlot] = useState<Record<string, DirectDraft>>({});
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);

  const [planForm, setPlanForm] = useState<{
    week: string;
    title: string;
    targetDate: string;
    content: string;
    status: 'Đang thực hiện' | 'Hoàn thành';
  }>({
    week: 'Tuần 12',
    title: '',
    targetDate: new Date().toISOString().split('T')[0],
    content: '',
    status: 'Đang thực hiện',
  });
  const [youthForm, setYouthForm] = useState({
    title: '',
    date: new Date().toISOString().split('T')[0],
    participantCount: 0,
    description: '',
    status: 'Sắp diễn ra',
  });

  // 9. Nhập điểm vnEdu
  const [selectedVneduSubject, setSelectedVneduSubject] = useState('Toán');
  const [selectedVneduSemester, setSelectedVneduSemester] = useState<VneduSemester>('Học kỳ I');
  const [vneduAssessmentMode, setVneduAssessmentMode] = useState<VneduAssessmentMode>('auto');
  const [preserveExistingWhenBlank, setPreserveExistingWhenBlank] = useState(true);
  const [vneduWorkbook, setVneduWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [vneduFileName, setVneduFileName] = useState('');
  const [vneduSheetNames, setVneduSheetNames] = useState<string[]>([]);
  const [vneduSelectedSheet, setVneduSelectedSheet] = useState('');
  const [vneduRawText, setVneduRawText] = useState('');
  const [vneduMatrix, setVneduMatrix] = useState<string[][]>([]);
  const [vneduMerges, setVneduMerges] = useState<VneduMergeSpan[]>([]);
  const [vneduHeaderRowIndex, setVneduHeaderRowIndex] = useState(-1);
  const [vneduMergeParentHeader, setVneduMergeParentHeader] = useState(true);
  const [vneduColumns, setVneduColumns] = useState<VneduColumnDescriptor[]>([]);
  const [vneduRoleMap, setVneduRoleMap] = useState<Record<number, VneduColumnRole>>({});
  const [vneduConfirmedIdLinks, setVneduConfirmedIdLinks] = useState<VneduVerifiedLinkStore>({});
  const [vneduCodeSystemVerifiedSameAsMoet, setVneduCodeSystemVerifiedSameAsMoet] = useState(false);
  const [vneduAutoConfirmExactNameAndDob, setVneduAutoConfirmExactNameAndDob] = useState(true);
  const [vneduRowResolutions, setVneduRowResolutions] = useState<Record<number, VneduRowResolution>>({});
  const [vneduDeselectedRows, setVneduDeselectedRows] = useState<Record<number, boolean>>({});
  const [isImportingVnedu, setIsImportingVnedu] = useState(false);
  const [isReadingExcel, setIsReadingExcel] = useState(false);
  const [isRefreshingVneduRoster, setIsRefreshingVneduRoster] = useState(false);
  const [vneduRosterRefreshedAtMs, setVneduRosterRefreshedAtMs] = useState<number | null>(null);
  const seededTopicsRef = useRef<Record<string, boolean>>({});

  // 10. Lớp 12, AI & Tin nhắn PH
  const [editingGrade12Student, setEditingGrade12Student] = useState<StudentRecord | null>(null);
  const [grade12Form, setGrade12Form] = useState({
    examBlock: 'A00 (Toán - Lý - Hóa)',
    targetUniversity: '',
    targetMajor: '',
    mockScore1: '',
    mockScore2: '',
    readiness: 'Đạt mục tiêu',
    teacherNote: '',
  });
  const [aiAnalysisResult, setAiAnalysisResult] = useState('');
  const [isGeneratingAiAnalysis, setIsGeneratingAiAnalysis] = useState(false);
  const [aiAnalysisScope, setAiAnalysisScope] = useState('all');
  const [selectedCommStudentId, setSelectedCommStudentId] = useState('');
  const [commStudentScope, setCommStudentScope] = useState('');
  const [commPurpose, setCommPurpose] = useState('praise');
  const [commTone, setCommTone] = useState('warm');
  const [commExtraContext, setCommExtraContext] = useState('');
  const [generatedMessage, setGeneratedMessage] = useState('');
  const [generatedReportCardDraft, setGeneratedReportCardDraft] = useState('');
  const [isGeneratingComm, setIsGeneratingComm] = useState(false);

  // 11. Trung tâm hỗ trợ học tập bộ môn
  const [subjectSubTab, setSubjectSubTab] = useState<SubjectSubTab>('overview');
  const [knowledgeTopics, setKnowledgeTopics] = useState<KnowledgeTopic[]>([]);
  const [quickChecks, setQuickChecks] = useState<QuickCheckRecord[]>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLogRecord[]>([]);
  const [kmFilterTeam, setKmFilterTeam] = useState('all');
  const [kmFilterStudent, setKmFilterStudent] = useState('all');
  const [kmFilterTopic, setKmFilterTopic] = useState('all');
  const [kmFilterSemester, setKmFilterSemester] = useState('all');
  const [kmFilterDateFrom, setKmFilterDateFrom] = useState('');
  const [kmFilterDateTo, setKmFilterDateTo] = useState('');
  const [newTopicForm, setNewTopicForm] = useState({
    semester: 'Học kỳ I',
    topicName: '',
    skillName: '',
    requirement: '',
  });
  const [qcDate, setQcDate] = useState(new Date().toISOString().split('T')[0]);
  const [qcTopicId, setQcTopicId] = useState('');
  const [qcEvidenceType, setQcEvidenceType] = useState('Bài tập ngắn');
  const [qcFilterTeam, setQcFilterTeam] = useState('all');
  const [qcSearch, setQcSearch] = useState('');
  const [qcSelectedIds, setQcSelectedIds] = useState<string[]>([]);
  const [qcDraftMap, setQcDraftMap] = useState<
    Record<string, { level?: QuickCheckLevel | 'unassessed'; note?: string }>
  >({});
  const [isSavingQuickCheck, setIsSavingQuickCheck] = useState(false);
  const [errDate, setErrDate] = useState(new Date().toISOString().split('T')[0]);
  const [errTopicId, setErrTopicId] = useState('');
  const [errCategory, setErrCategory] = useState('Chưa hiểu khái niệm');
  const [errCustomCategory, setErrCustomCategory] = useState('');
  const [errNote, setErrNote] = useState('');
  const [errRemedy, setErrRemedy] = useState('');
  const [errSelectedStudentCodes, setErrSelectedStudentCodes] = useState<string[]>([]);
  const [errFilterStudent, setErrFilterStudent] = useState('all');
  const [errFilterStatus, setErrFilterStatus] = useState('all');
  const [isSavingErrorLog, setIsSavingErrorLog] = useState(false);
  const [luckyWheelAllowedRoles, setLuckyWheelAllowedRoles] = useState<string[]>(['gvcn']);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Xóa sạch toàn bộ dữ liệu nhạy cảm khỏi bộ nhớ ứng dụng khi đăng xuất hoặc đổi tài khoản
  const resetSensitiveSessionState = () => {
    setCanonicalClassProof('');
    setCanonicalTeacherProof('');
    setCanonicalReads({key: ''});
    setOfficerVerifiedHistory({key: ''});
    setClassConfig(EMPTY_CLASS_CONFIG);
    setConfigForm(EMPTY_CLASS_CONFIG);
    setClassConfigLoaded(false);
    setNeedsFirstWorkspaceSetup(false);
    setSavedWorkspaces([]);
    setStudents([]);
    setStudentPiiMap({});
    setTickets([]);
    setAuditLogs([]);
    setAttendanceRecords([]);
    setPlans([]);
    setYouthActivities([]);
    setClassMemories([]);
    setSubjectScores({});
    setVneduImportHistory([]);
    setGrade12Profiles({});
    setWeeklySnapshots([]);
    setEmulationDraftsByWeek({});
    setEmulationAdjustLogs([]);
    setKnowledgeTopics([]);
    setQuickChecks([]);
    setErrorLogs([]);
    setLuckyWheelAllowedRoles(['gvcn']);
    setVneduWorkbook(null);
    setVneduFileName('');
    setVneduSheetNames([]);
    setVneduSelectedSheet('');
    setVneduRawText('');
    setVneduMatrix([]);
    setVneduMerges([]);
    setVneduHeaderRowIndex(-1);
    setVneduColumns([]);
    setVneduRoleMap({});
    setVneduRowResolutions({});
    setVneduConfirmedIdLinks({});
    setAiAnalysisResult('');
    setGeneratedMessage('');
    setGeneratedReportCardDraft('');
    setSelectedCommStudentId('');
    setCommStudentScope('');
    setPedagogicalObservationsMap({});
    setReportCardCommentsMap({});
    setParentMessagesMap({});
    setActiveRoleId('gvcn');
    setActiveTab('dashboard');
    setServerVerifiedAdmin(false);
    setAdminConfigMissing(false);
    setAdminTeacherRequests([]);
    setAdminTeacherAuditLogs([]);
    setAdminTeacherKeyStatusByUid({});
    setOfficerMembership(null);
    setOfficerMembershipLoading(false);
    setShowOfficerChangePasswordModal(false);
    setOfficerAccounts([]);
    setRoleAssignments([]);
    setRoleAssignmentHistory([]);
    setShowOfficerReconciliationModal(false);
    setOfficerLoginStatusMap({});
    setPermissionAuditLogs([]);
    setGeminiKeyStatus(INITIAL_GEMINI_KEY_STATUS);
    setShowGeminiKeyModal(false);
    setGeminiStep2DismissedUid(null);
    setShowBulkStudentModal(false);
    setBulkWorkbook(null);
    setBulkFileName('');
    setBulkSheetNames([]);
    setBulkSelectedSheet('');
    setBulkHeaders([]);
    setBulkDataRows([]);
    setBulkStudentText('');
    setVneduDeselectedRows({});
    setEditingStudent(null);
    setToast(null);
    recordedOfficerLoginUidRef.current = null;
    seededTopicsRef.current = {};
  };

  // Đăng xuất an toàn: xóa sạch 100% dữ liệu lớp học, bộ nhớ tạm & khóa localStorage theo UID cũ
  const handleSignOut = async () => {
    const signingOutUid = user?.uid || previousAuthUidRef.current;
    resetSensitiveSessionState();
    try {
      sessionStorage.clear();
    } catch {
      // Bỏ qua nếu môi trường iframe giới hạn sessionStorage
    }
    try {
      if (signingOutUid && typeof window !== 'undefined' && window.localStorage) {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('gvcn360_') && k.includes(signingOutUid)) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      }
    } catch {
      // Bỏ qua nếu môi trường trình duyệt giới hạn localStorage
    }
    await signOutUser();
  };

  // Kiểm tra kết nối Firestore & lắng nghe đăng nhập Firebase Auth (Giáo viên Google & Cán bộ lớp)
  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        previousAuthUidRef.current = null;
        resetSensitiveSessionState();
        setSessionKind('none');
        setUser(null);
        setUserRootReady(false);
        setTeacherAccessState('checking');
        setTeacherAccessRequest(null);
        setAuthLoading(false);
        return;
      }

      // Nếu đổi sang tài khoản khác trên cùng trình duyệt -> xóa sạch state phiên cũ ngay lập tức
      if (previousAuthUidRef.current && previousAuthUidRef.current !== currentUser.uid) {
        resetSensitiveSessionState();
      }
      previousAuthUidRef.current = currentUser.uid;

      // Nhánh 1: Tài khoản Cán bộ lớp thật (Firebase Auth Email/Password nội bộ)
      if (isOfficerAuthEmail(currentUser.email)) {
        setAuthError('');
        setUser(currentUser);
        setSessionKind('officer');
        setOfficerMembershipLoading(true);
        setUserRootReady(false);
        setTeacherAccessState('checking');
        setTeacherAccessRequest(null);
        setAuthLoading(false);
        return;
      }

      // Nhánh 2: Tài khoản Giáo viên (Google Authentication đã xác minh email)
      if (!currentUser.emailVerified) {
        resetSensitiveSessionState();
        setSessionKind('none');
        setAuthError('Tài khoản Google chưa xác minh email. Vui lòng sử dụng tài khoản đã xác minh.');
        setUser(null);
        setUserRootReady(false);
        setTeacherAccessState('checking');
        setTeacherAccessRequest(null);
        setAuthLoading(false);
        return;
      }

      setAuthError('');
      setUser(currentUser);
      setSessionKind('teacher');
      setOfficerMembership(null);
      setOfficerMembershipLoading(false);

      // Xác minh quyền Quản trị viên (ADMIN_UIDS) và trạng thái duyệt giáo viên từ máy chủ + Firestore (không gán cứng email ở frontend)
      setTeacherAccessState('checking');
      setUserRootReady(false);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const reloadTeacherGeminiKeyStatus = useCallback(async (): Promise<TeacherGeminiKeyStatus | null> => {
    if (!user || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady) {
      setGeminiKeyStatus(INITIAL_GEMINI_KEY_STATUS);
      return null;
    }
    setGeminiKeyStatus((prev) => ({ ...prev, loading: true }));
    const fresh = await fetchTeacherGeminiKeyStatus();
    setGeminiKeyStatus(fresh);
    return fresh;
  }, [user, sessionKind, teacherAccessState, userRootReady]);

  // Bước 2: Kiểm tra trạng thái Gemini API key cá nhân (CHỈ dành cho Giáo viên đã duyệt, TUYỆT ĐỐI không chạy cho Cán bộ lớp)
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady) {
      setGeminiKeyStatus(INITIAL_GEMINI_KEY_STATUS);
      return;
    }

    let cancelled = false;
    setGeminiKeyStatus((prev) => ({ ...prev, loading: true }));

    (async () => {
      const fresh = await fetchTeacherGeminiKeyStatus();
      if (cancelled) return;
      setGeminiKeyStatus(fresh);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, sessionKind, teacherAccessState, userRootReady]);

  // Lắng nghe hồ sơ quyền thực tế của Cán bộ lớp từ officer_memberships/{uid}
  useEffect(() => {
    if (!user || sessionKind !== 'officer') return;

    const memRef = doc(db, 'officer_memberships', user.uid);
    const unsubMem = onSnapshot(
      memRef,
      (snap) => {
        if (!snap.exists()) {
          resetSensitiveSessionState();
          setSessionKind('none');
          setAuthError(
            'Tài khoản Cán bộ lớp này đã bị thu hồi hoặc mật khẩu vừa được GVCN cấp lại. Vui lòng đăng nhập lại bằng mật khẩu mới nhất.'
          );
          signOutUser().catch(() => {});
          return;
        }
        const data = snap.data() as OfficerMembershipRecord;
        if (!data.active || !Array.isArray(data.roles) || data.roles.length === 0) {
          resetSensitiveSessionState();
          setSessionKind('none');
          setAuthError(
            'Tài khoản Cán bộ lớp đang bị khóa hoặc phiên mật khẩu cũ đã hết hiệu lực. Vui lòng liên hệ GVCN.'
          );
          signOutUser().catch(() => {});
          return;
        }

        setOfficerMembership(data);
        setOfficerMembershipLoading(false);
        if (recordedOfficerLoginUidRef.current !== user.uid) {
          recordedOfficerLoginUidRef.current = user.uid;
          updateDoc(doc(db, 'officer_memberships', user.uid), {
            lastLoginAtMs: Date.now(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        setClassConfig({
          teacherName: data.teacherName || 'GVCN',
          subject: 'Cán bộ lớp',
          schoolName: data.schoolName || '',
          className: data.className || '',
          schoolYear: data.schoolYear || '',
          fundBalance: 0,
          updatedAt: null,
        });
        setClassConfigLoaded(true);
        setNeedsFirstWorkspaceSetup(false);

        setActiveRoleId((prev) => {
          if (data.roles.includes(prev as OfficerRoleId)) return prev;
          const primary = data.roles[0];
          const primaryRoleDef = ROLES.find((r) => r.id === primary);
          if (primaryRoleDef) {
            setDisciplineTeamFilter(primaryRoleDef.team ? String(primaryRoleDef.team) : 'all');
            const firstType = primaryRoleDef.allowedTicketTypes[0] || 'ne_nep';
            setTicketForm((tf) => ({
              ...tf,
              type: firstType,
              studentId: '',
              category:
                firstType === 'thu_chi'
                  ? 'Thu quỹ'
                  : firstType === 'chi_doan'
                    ? 'Báo cáo hoạt động Chi đoàn'
                    : firstType === 'diem_danh'
                      ? primaryRoleDef.team
                        ? 'Ghi nhận HS vắng / đi muộn'
                        : 'Điểm danh cả lớp'
                      : 'Tuyên dương',
            }));
          }
          return primary;
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `officer_memberships/${user.uid}`);
        setOfficerMembershipLoading(false);
      }
    );

    return () => unsubMem();
  }, [user, sessionKind]);

  // GVCN tải trạng thái thực tế từ officer_memberships/{uid} (chỉ đọc, không tự sửa dữ liệu)
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || officerAccounts.length === 0) {
      setOfficerLoginStatusMap({});
      return;
    }
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        officerAccounts.map(async (acc) => {
          try {
            const snap = await getDoc(doc(db, 'officer_memberships', acc.officerUid));
            if (snap.exists()) {
              const d = snap.data() as OfficerMembershipRecord;
              return [
                acc.officerUid,
                {
                  exists: true,
                  active: Boolean(d.active),
                  studentCode: d.studentCode,
                  studentId: d.studentId,
                  moetCode: d.moetCode,
                  roles: Array.isArray(d.roles) ? d.roles : [],
                  assignedTeam: typeof d.assignedTeam === 'number' ? d.assignedTeam : 0,
                  permissionStatus: d.permissionStatus,
                  securityLockReason: d.securityLockReason || '',
                  lastLoginAtMs: typeof d.lastLoginAtMs === 'number' ? d.lastLoginAtMs : undefined,
                  mustChangePassword: Boolean(d.mustChangePassword),
                } satisfies OfficerLiveMembershipStatus,
              ] as const;
            }
            return [acc.officerUid, { exists: false } satisfies OfficerLiveMembershipStatus] as const;
          } catch {
            // Bỏ qua nếu membership không thể đọc
            return [acc.officerUid, { exists: false } satisfies OfficerLiveMembershipStatus] as const;
          }
        })
      );
      if (!cancelled) {
        setOfficerLoginStatusMap(Object.fromEntries(entries));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, sessionKind, officerAccounts]);

  const officerGovernance = useMemo(
    () =>
      analyzeOfficerPositionsAndAccounts({
        students,
        officerAccounts,
        roleAssignments,
        officerLoginStatusMap,
      }),
    [students, officerAccounts, roleAssignments, officerLoginStatusMap]
  );

  // Tự động đưa Cán bộ lớp về tab hợp lệ được cấp quyền
  useEffect(() => {
    if (!officerAllowedTabs) return;
    if (!officerAllowedTabs.has(activeTab)) {
      if (officerAllowedTabs.has('monitor_overview')) setActiveTab('monitor_overview');
      else if (officerAllowedTabs.has('labor_dashboard')) setActiveTab('labor_dashboard');
      else if (officerAllowedTabs.has('attendance')) setActiveTab('attendance');
      else if (officerAllowedTabs.has('fund')) setActiveTab('fund');
      else if (officerAllowedTabs.has('plans')) setActiveTab('plans');
      else setActiveTab('tickets');
    }
  }, [officerAllowedTabs, activeTab]);

  // Đồng bộ dữ liệu ĐÚNG PHẠM VI PHÂN QUYỀN cho Cán bộ lớp (tuyệt đối không đọc PII/điểm số/hồ sơ nhạy cảm)
  useEffect(() => {
    if (!user || sessionKind !== 'officer' || !officerMembership?.active) return;

    const tUid = officerMembership.teacherUid;
    const wsId = officerMembership.workspaceId;
    const roles = officerMembership.roles || [];
    const assignedTeam = Number(officerMembership.assignedTeam || 0);
    const wsPath = `users/${tUid}/workspaces/${wsId}`;
    const unsubs: Array<() => void> = [];

    // 1. Học sinh cơ bản: Lớp trưởng và Phó lao động xem toàn lớp; Tổ trưởng chỉ truy vấn đúng tổ được gán
    const studentsRef = collection(db, 'users', tUid, 'workspaces', wsId, 'students');
    if (roles.includes('lop_truong') || roles.includes('lop_pho_lao_dong')) {
      unsubs.push(
        onSnapshot(
          studentsRef,
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StudentRecord, 'id'>),
            }));
            list.sort(compareStudentsByRosterOrder);
            setStudents(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/students`)
        )
      );
    } else if (assignedTeam >= 1 && assignedTeam <= 4) {
      unsubs.push(
        onSnapshot(
          query(studentsRef, where('team', '==', assignedTeam)),
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<StudentRecord, 'id'>),
            }));
            list.sort(compareStudentsByRosterOrder);
            setStudents(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/students`)
        )
      );
    } else {
      setStudents([]);
    }

    // 2. Sổ điểm danh chính thức (chỉ Lớp trưởng được xem)
    if (roles.includes('lop_truong')) {
      const attRef = collection(db, 'users', tUid, 'workspaces', wsId, 'attendance');
      unsubs.push(
        onSnapshot(
          attRef,
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AttendanceRecord, 'id'>),
            }));
            list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
            setAttendanceRecords(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/attendance`)
        )
      );
    } else {
      setAttendanceRecords([]);
    }

    // 3. Kế hoạch & Hoạt động Chi đoàn (chỉ Bí thư được xem)
    if (roles.includes('bi_thu')) {
      const plansRef = collection(db, 'users', tUid, 'workspaces', wsId, 'plans');
      unsubs.push(
        onSnapshot(
          plansRef,
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ClassPlanRecord, 'id'>),
            }));
            list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            setPlans(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/plans`)
        )
      );

      const youthRef = collection(db, 'users', tUid, 'workspaces', wsId, 'youth');
      unsubs.push(
        onSnapshot(
          youthRef,
          (snapshot) => {
            const list = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<YouthActivityRecord, 'id'>),
            }));
            list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
            setYouthActivities(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/youth`)
        )
      );
    } else {
      setPlans([]);
      setYouthActivities([]);
    }

    // 3b. Góc Kỉ niệm lớp (Cán bộ lớp được xem kỷ niệm tập thể)
    const officerMemoriesRef = collection(db, 'users', tUid, 'workspaces', wsId, 'class_memories');
    unsubs.push(
      onSnapshot(
        officerMemoriesRef,
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ClassMemoryRecord, 'id'>),
          }));
          list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0));
          setClassMemories(list);
        },
        () => setClassMemories([])
      )
    );

    // 4. Bộ tiêu chuẩn thi đua (Tổ trưởng và Phó lao động cần tra cứu khi lập phiếu nề nếp/lao động)
    if (roles.some((r) => r.startsWith('to_truong_')) || roles.includes('lop_pho_lao_dong')) {
      const stdRef = doc(db, 'users', tUid, 'workspaces', wsId, 'emulation_standards', 'rules');
      unsubs.push(
        onSnapshot(
          stdRef,
          (snap) => {
            if (snap.exists()) {
              setEmulationStandards({
                ...DEFAULT_EMULATION_STANDARDS,
                ...(snap.data() as Partial<EmulationStandards>),
              });
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `${wsPath}/emulation_standards/rules`)
        )
      );
    }

    // YEAR-02B: history read follows the verified officer membership path, not teacher session state.
    const officerHistoryKey = JSON.stringify([user.uid, tUid, wsId]);
    let officerHistoryActive = true;
    setOfficerVerifiedHistory({key: officerHistoryKey});
    setEmulationMenuRead({key: officerHistoryKey, mode: 'unknown'});
    unsubs.push(() => { officerHistoryActive = false; });
    // 4b. Thi đua linh hoạt 360 (Lớp trưởng hoặc Tổ trưởng)
    if (roles.includes('lop_truong') || (roles.some((r) => r.startsWith('to_truong_')) && Number(officerMembership.assignedTeam) >= 1)) {
      unsubs.push(onSnapshot(collection(db, 'users', tUid, 'workspaces', wsId, 'flexible_emulation_config'),
        {includeMetadataChanges: true},
        snapshot => {
          if (!officerHistoryActive) return;
          const modeDoc = snapshot.docs.find(d => d.id === 'current');
          setEmulationMenuRead({key: officerHistoryKey, mode: resolveEmulationMenuMode({
            verified: isVerifiedPreviewSnapshot(snapshot.metadata), ownerUid: tUid, workspaceId: wsId,
            current: modeDoc ? modeDoc.data() : null, hasHistory: snapshot.docs.some(d => d.id !== 'current'),
          })});
          setOfficerVerifiedHistory({key: officerHistoryKey, history: isVerifiedPreviewSnapshot(snapshot.metadata)
            ? snapshot.docs.filter(d => d.id !== 'current').map(d => ({...d.data() as FlexibleEmulationConfig, id: d.id})) : undefined});
        }, () => { if (officerHistoryActive) { setOfficerVerifiedHistory({key: officerHistoryKey}); setEmulationMenuRead({key: officerHistoryKey, mode: 'unknown'}); } }));
      const flexCfgRef = doc(db, 'users', tUid, 'workspaces', wsId, 'flexible_emulation_config', 'current');
      console.log('MONITOR_FLEX_CONFIG_LOAD_START');
      unsubs.push(
        onSnapshot(
          flexCfgRef,
          (snap) => {
            if (snap.exists()) {
              console.log('MONITOR_FLEX_CONFIG_LOAD_OK');
              const raw = snap.data() as Partial<FlexibleEmulationConfig>;
              setFlexibleConfig(
                createDefaultFlexibleEmulationConfig({
                  ...raw,
                  neutralCriteria:
                    raw.neutralCriteria && raw.neutralCriteria.length > 0
                      ? raw.neutralCriteria
                      : DEFAULT_NEUTRAL_CRITERIA,
                })
              );
            } else {
              console.log('MONITOR_FLEX_CONFIG_LOAD_OK (not exists)');
            }
          },
          (err) => {
            console.warn('MONITOR_FLEX_CONFIG_LOAD_ERROR', err.code || err.message);
          }
        )
      );

      const flexRecCol = collection(db, 'users', tUid, 'workspaces', wsId, 'flexible_emulation_records');
      console.log('MONITOR_FLEX_RECORDS_LOAD_START');
      unsubs.push(
        onSnapshot(
          officerMembership.roles.includes('lop_truong')
            ? query(flexRecCol)
            : query(flexRecCol, where('teamId', '==', Number(officerMembership.assignedTeam))),
          (snap) => {
            console.log('MONITOR_FLEX_RECORDS_LOAD_OK', snap.docs.length);
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<FlexibleEmulationRecord, 'id'>),
            }));
            list.sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0));
            setFlexibleRecords(list);
          },
          (err) => {
            console.warn('MONITOR_FLEX_RECORDS_LOAD_ERROR', err.code || err.message);
          }
        )
      );
    } else {
      setFlexibleRecords([]);
    }

    // 5. Phiếu đề xuất theo đúng phạm vi vai trò (hợp nhất khi kiêm nhiệm 2 vai trò)
    const ticketsRef = collection(db, 'users', tUid, 'workspaces', wsId, 'tickets');
    const ticketBuckets: Record<string, TicketRecord[]> = {};
    const syncMergedTickets = () => {
      const mergedMap = new Map<string, TicketRecord>();
      Object.values(ticketBuckets).forEach((arr) => {
        arr.forEach((t) => mergedMap.set(t.id, t));
      });
      const merged = Array.from(mergedMap.values());
      merged.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      setTickets(merged);
    };

    const subscribeTicketQuery = (bucketKey: string, q: ReturnType<typeof query>) => {
      unsubs.push(
        onSnapshot(
          q,
          (snapshot) => {
            ticketBuckets[bucketKey] = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<TicketRecord, 'id'>),
            }));
            syncMergedTickets();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/tickets`)
        )
      );
    };

    subscribeTicketQuery('own', query(ticketsRef, where('submittedByUid', '==', user.uid)));
    if (roles.includes('lop_truong')) {
      subscribeTicketQuery('diem_danh', query(ticketsRef, where('type', '==', 'diem_danh')));
    }
    if (roles.includes('thu_quy')) {
      subscribeTicketQuery('thu_chi', query(ticketsRef, where('type', '==', 'thu_chi')));
    }
    if (roles.includes('bi_thu')) {
      subscribeTicketQuery('chi_doan', query(ticketsRef, where('type', '==', 'chi_doan')));
    }

    // Bảo đảm dữ liệu nhạy cảm luôn rỗng ở phiên Cán bộ lớp
    setStudentPiiMap({});
    setSubjectScores({});
    setGrade12Profiles({});
    setAuditLogs([]);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, sessionKind, officerMembership]);

  // Lắng nghe trạng thái phê duyệt quyền Giáo viên trên Firestore cho các tài khoản không phải Admin
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || isPrimaryAdmin) return;

    const reqRef = doc(db, 'teacher_access_requests', user.uid);
    setCanonicalTeacherProof('');
    let previewAccessActive = true;
    let previewAccessRevision = 0;
    let lastAccessContent: string | undefined;
    const unsubAccess = onSnapshot(
      reqRef,
      { includeMetadataChanges: true },
      async (snap) => {
        const revision = ++previewAccessRevision;
        const verified = isVerifiedPreviewSnapshot(snap.metadata);
        setCanonicalTeacherProof(verified && snap.exists() && snap.data()?.status === 'approved' ? user.uid : '');
        // Existing legacy-account route: prove the root on the server, not in cache.
        if (verified && !snap.exists()) {
          void getDocFromServer(doc(db, 'users', user.uid)).then(root => {
            if (previewAccessActive && revision === previewAccessRevision && root.exists() && isVerifiedPreviewSnapshot(root.metadata)) setCanonicalTeacherProof(user.uid);
          }).catch(() => {});
        }
        const accessContent = JSON.stringify(snap.data()) ?? 'missing';
        if (lastAccessContent === accessContent) return;
        lastAccessContent = accessContent;
        if (!snap.exists()) {
          // Kiểm tra chỉ đọc xem tài khoản đã có hồ sơ chủ sở hữu users/{uid} từ trước hay chưa
          try {
            const existingRoot = await getDoc(doc(db, 'users', user.uid));
            if (existingRoot.exists()) {
              setTeacherAccessRequest(null);
              setTeacherAccessState('approved');
              setUserRootReady(true);
              return;
            }
          } catch {
            // Tài khoản mới chưa có hồ sơ users/{uid}
          }
          resetSensitiveSessionState();
          setTeacherAccessRequest(null);
          setTeacherAccessState('unregistered');
          setUserRootReady(false);
          return;
        }

        const data = snap.data() as TeacherAccessRequest;
        setTeacherAccessRequest(data);

        if (data.status === 'approved') {
          try {
            const userRef = doc(db, 'users', user.uid);
            const rootSnap = await getDoc(userRef);
            if (!rootSnap.exists()) {
              await setDoc(userRef, {
                uid: user.uid,
                email: user.email || '',
                displayName: data.displayName || user.displayName || 'Giáo viên chủ nhiệm',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            setTeacherAccessState('approved');
            setUserRootReady(true);
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
          }
        } else {
          resetSensitiveSessionState();
          setTeacherAccessState(data.status || 'pending');
          setUserRootReady(false);
        }
      },
      (err) => { ++previewAccessRevision; setCanonicalTeacherProof(''); handleFirestoreError(err, OperationType.GET, `teacher_access_requests/${user.uid}`); }
    );

    return () => { previewAccessActive = false; setCanonicalTeacherProof(''); unsubAccess(); };
  }, [user, sessionKind, isPrimaryAdmin]);

  // Chủ ứng dụng lắng nghe danh sách yêu cầu cấp quyền Giáo viên mới
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || !isPrimaryAdmin) {
      setAdminTeacherRequests([]);
      return;
    }

    const colRef = collection(db, 'teacher_access_requests');
    const unsubReqs = onSnapshot(
      colRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...(d.data() as TeacherAccessRequest),
          uid: d.data().uid || d.id,
        }));
        const rank: Record<TeacherAccessStatus, number> = {
          pending: 0,
          approved: 1,
          rejected: 2,
          revoked: 3,
        };
        list.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
        setAdminTeacherRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'teacher_access_requests')
    );

    return () => unsubReqs();
  }, [user, sessionKind, isPrimaryAdmin]);

  const handleSubmitTeacherAccessRequest = async (payload: {
    displayName: string;
    requestedSchool: string;
    requestedClass: string;
    requestedSubject: string;
    requestedYear: string;
    note: string;
  }) => {
    if (!user) return;
    setIsSubmittingAccessRequest(true);
    try {
      const reqRef = doc(db, 'teacher_access_requests', user.uid);
      await setDoc(reqRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: payload.displayName.slice(0, 150),
        requestedSchool: payload.requestedSchool.slice(0, 200),
        requestedClass: payload.requestedClass.slice(0, 50),
        requestedSubject: payload.requestedSubject.slice(0, 100),
        requestedYear: payload.requestedYear.slice(0, 50),
        note: payload.note.slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `teacher_access_requests/${user.uid}`);
    } finally {
      setIsSubmittingAccessRequest(false);
    }
  };

  const handleRefreshTeacherAccessStatus = async () => {
    if (!user) return;
    try {
      const verifyRes = await fetchAuthenticatedJson<{
        approved?: boolean;
        isAdmin?: boolean;
        isPrimaryAdmin?: boolean;
        adminConfigured?: boolean;
      }>('/api/auth/verify', { method: 'GET', timeoutMs: 12_000 });
      if (verifyRes.ok && verifyRes.data) {
        const verifiedAdmin = verifyRes.data.isAdmin === true || verifyRes.data.isPrimaryAdmin === true;
        setServerVerifiedAdmin(verifiedAdmin);
        setAdminConfigMissing(verifyRes.data.adminConfigured === false);
        if (verifiedAdmin || verifyRes.data.approved === true) {
          setTeacherAccessState('approved');
          setUserRootReady(true);
          return;
        }
      }

      const reqRef = doc(db, 'teacher_access_requests', user.uid);
      const snap = await getDocFromServer(reqRef).catch(() => getDoc(reqRef));
      if (!snap.exists()) {
        setTeacherAccessRequest(null);
        setTeacherAccessState('unregistered');
        setUserRootReady(false);
        return;
      }
      const data = snap.data() as TeacherAccessRequest;
      setTeacherAccessRequest(data);
      if (data.status === 'approved') {
        setTeacherAccessState('approved');
        setUserRootReady(true);
      } else {
        setTeacherAccessState(data.status || 'pending');
        setUserRootReady(false);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `teacher_access_requests/${user.uid}`);
    }
  };

  const loadAdminTeacherGovernanceData = useCallback(async () => {
    if (!user || sessionKind !== 'teacher' || !isPrimaryAdmin) return;
    const result = await fetchAuthenticatedJson<{
      ok?: boolean;
      requests?: TeacherAccessRequest[];
      auditLogs?: TeacherApprovalAuditLog[];
      keyStatusByUid?: Record<string, TeacherKeyPublicStatus>;
    }>('/api/admin/teachers', { method: 'GET', timeoutMs: 15_000 });
    if (result.ok && result.data?.ok) {
      if (Array.isArray(result.data.requests)) {
        setAdminTeacherRequests(result.data.requests);
      }
      if (Array.isArray(result.data.auditLogs)) {
        setAdminTeacherAuditLogs(result.data.auditLogs);
      }
      if (result.data.keyStatusByUid) {
        setAdminTeacherKeyStatusByUid(result.data.keyStatusByUid);
      }
    }
  }, [user, sessionKind, isPrimaryAdmin]);

  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || !isPrimaryAdmin) {
      setAdminTeacherAuditLogs([]);
      setAdminTeacherKeyStatusByUid({});
      return;
    }
    void loadAdminTeacherGovernanceData();
  }, [user?.uid, sessionKind, isPrimaryAdmin, loadAdminTeacherGovernanceData]);

  const handleUpdateTeacherRequestStatus = async (
    req: TeacherAccessRequest,
    nextStatus: TeacherAccessStatus,
    customReason?: string
  ) => {
    if (!user || !isPrimaryAdmin) return;
    setProcessingTeacherUid(req.uid);
    const reviewNote =
      (customReason || '').trim() ||
      (nextStatus === 'approved'
        ? 'Đã được quản trị viên phê duyệt quyền Giáo viên.'
        : nextStatus === 'rejected'
          ? 'Yêu cầu cấp quyền chưa được phê duyệt.'
          : 'Tài khoản đã được tạm khóa bởi quản trị viên.');

    try {
      const apiResult = await fetchAuthenticatedJson<{
        ok?: boolean;
        auditEntry?: TeacherApprovalAuditLog;
        error?: string;
      }>(`/api/admin/teachers/${encodeURIComponent(req.uid)}/status`, {
        method: 'POST',
        body: { status: nextStatus, reviewNote },
        timeoutMs: 15_000,
      });

      if (apiResult.ok && apiResult.data?.ok) {
        if (apiResult.data.auditEntry) {
          setAdminTeacherAuditLogs((prev) => [apiResult.data!.auditEntry!, ...prev].slice(0, 50));
        }
        await loadAdminTeacherGovernanceData();
        showToast(
          nextStatus === 'approved'
            ? `Đã phê duyệt tài khoản giáo viên ${req.displayName} (${req.email}).`
            : nextStatus === 'rejected'
              ? `Đã từ chối yêu cầu của ${req.email}.`
              : `Đã tạm khóa tài khoản của ${req.email}.`
        );
        return;
      }

      if (apiResult.code !== 'API_BACKEND_NOT_DEPLOYED') {
        showToast(apiResult.error || 'Không thể cập nhật trạng thái giáo viên.', 'error');
        return;
      }

      // Fallback chỉ dùng khi chạy tĩnh không có backend API
      const reqRef = doc(db, 'teacher_access_requests', req.uid);
      await updateDoc(reqRef, {
        status: nextStatus,
        approvedBy: user.email || user.uid,
        reviewNote,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextStatus === 'approved'
          ? `Đã phê duyệt tài khoản giáo viên ${req.displayName} (${req.email}).`
          : nextStatus === 'rejected'
            ? `Đã từ chối yêu cầu của ${req.email}.`
            : `Đã tạm khóa tài khoản của ${req.email}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teacher_access_requests/${req.uid}`);
    } finally {
      setProcessingTeacherUid(null);
    }
  };

  const handleCreateFirstTeacherWorkspace = async (payload: {
    teacherName: string;
    schoolName: string;
    className: string;
    subject: string;
    schoolYear: string;
  }) => {
    if (!user || teacherAccessState !== 'approved') return;
    setIsCreatingFirstWorkspace(true);
    try {
      const configDocRef = doc(db, 'users', user.uid, 'class_configs', 'active_workspace');
      await setDoc(configDocRef, {
        ownerUid: user.uid,
        teacherName: payload.teacherName.slice(0, 120),
        subject: payload.subject.slice(0, 100),
        schoolName: payload.schoolName.slice(0, 200),
        className: payload.className.slice(0, 50),
        schoolYear: payload.schoolYear.slice(0, 50),
        fundBalance: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await upsertSavedWorkspace(payload);
      setNeedsFirstWorkspaceSetup(false);
      setClassConfigLoaded(true);
      showToast(`Đã khởi tạo không gian lớp ${payload.className} (${payload.schoolName})!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/class_configs/active_workspace`);
    } finally {
      setIsCreatingFirstWorkspace(false);
    }
  };

  const moderationTicketsFiltered = useMemo(() => {
    let list = tickets.filter(t => !(t.type === 'kiem_tra_ve_sinh' && t.hygieneData?.kind === HYGIENE_INFORMATION_KIND));
    if (isFlexOnly) {
      list = list.filter(t => t.type !== 'ne_nep');
    }
    return list;
  }, [tickets, isFlexOnly]);

  const pendingTicketsCount = moderationTicketsFiltered.filter(
    (t) => t.status === 'pending' || t.status === 'needs_revision'
  ).length;

  const pendingFlexibleCount = flexibleRecords.filter(
    (r) => r.status === 'pending' || r.status === 'needs_confirmation' || r.status === 'needs_revision'
  ).length;

  const activeSubjectSlug = useMemo(
    () => normalizeSlug(classConfig.subject, 'mon_hoc'),
    [classConfig.subject]
  );

  const activeSubjectWorkspaceKey = useMemo(
    () => `${classWorkspaceId}_${activeSubjectSlug}`.slice(0, 100),
    [classWorkspaceId, activeSubjectSlug]
  );

  // Nạp quyền sử dụng Vòng quay may mắn theo đúng tài khoản và lớp học hiện tại
  useEffect(() => {
    if (!user?.uid || !classWorkspaceId) {
      setLuckyWheelAllowedRoles(['gvcn']);
      return;
    }
    try {
      const storageKey = `gvcn360_lucky_wheel_roles_${user.uid}_${classWorkspaceId}`;
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const validIds = new Set(ROLES.map((r) => r.id));
          const cleaned = parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
          setLuckyWheelAllowedRoles(cleaned.includes('gvcn') ? cleaned : ['gvcn', ...cleaned]);
          return;
        }
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }
    setLuckyWheelAllowedRoles(['gvcn']);
  }, [user?.uid, classWorkspaceId]);

  // Nạp ngưỡng cảnh báo sớm do GVCN cấu hình riêng theo tài khoản và lớp học
  useEffect(() => {
    if (!user?.uid || !classWorkspaceId) {
      setEarlyWarningScoreThreshold(5.5);
      setEarlyWarningMeritThreshold(95);
      return;
    }
    try {
      const storageKey = `gvcn360_early_warning_${user.uid}_${classWorkspaceId}`;
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { score?: number; merit?: number };
        if (typeof parsed.score === 'number' && parsed.score >= 4 && parsed.score <= 8) {
          setEarlyWarningScoreThreshold(parsed.score);
        }
        if (typeof parsed.merit === 'number' && parsed.merit >= 70 && parsed.merit <= 100) {
          setEarlyWarningMeritThreshold(parsed.merit);
        }
        return;
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }
    setEarlyWarningScoreThreshold(5.5);
    setEarlyWarningMeritThreshold(95);
  }, [user?.uid, classWorkspaceId]);

  useEffect(() => {
    if (!user?.uid || !classWorkspaceId) return;
    try {
      const storageKey = `gvcn360_early_warning_${user.uid}_${classWorkspaceId}`;
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          score: earlyWarningScoreThreshold,
          merit: earlyWarningMeritThreshold,
        })
      );
    } catch {
      // Bỏ qua nếu môi trường giới hạn localStorage
    }
  }, [user?.uid, classWorkspaceId, earlyWarningScoreThreshold, earlyWarningMeritThreshold]);

  // Xóa sạch phiên nhập điểm tạm thời và nạp bảng liên kết Mã vnEdu theo đúng tài khoản & lớp hiện tại
  useEffect(() => {
    setVneduWorkbook(null);
    setVneduFileName('');
    setVneduSheetNames([]);
    setVneduSelectedSheet('');
    setVneduRawText('');
    setVneduMatrix([]);
    setVneduMerges([]);
    setVneduHeaderRowIndex(-1);
    setVneduColumns([]);
    setVneduRoleMap({});
    setVneduRowResolutions({});
    setVneduDeselectedRows({});
    setVneduCodeSystemVerifiedSameAsMoet(false);
    setVneduAutoConfirmExactNameAndDob(true);
    if (!user?.uid || !classWorkspaceId) {
      setVneduConfirmedIdLinks({});
      return;
    }
    try {
      const storageKey = `gvcn360_vnedu_id_links_${user.uid}_${classWorkspaceId}`;
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const cleanLinks: VneduVerifiedLinkStore = {};
          Object.entries(parsed).forEach(([k, v]) => {
            const codeKey = typeof k === 'string' ? k.trim().toUpperCase() : '';
            if (!codeKey) return;
            if (typeof v === 'string' && v.trim()) {
              cleanLinks[codeKey] = v.trim();
            } else if (v && typeof v === 'object' && typeof (v as VneduVerifiedLink).studentId === 'string') {
              const obj = v as VneduVerifiedLink;
              if (obj.studentId.trim()) {
                cleanLinks[codeKey] = {
                  vneduCode: codeKey,
                  studentId: obj.studentId.trim(),
                  studentName: typeof obj.studentName === 'string' ? obj.studentName : '',
                  schoolName: typeof obj.schoolName === 'string' ? obj.schoolName : classConfig.schoolName,
                  className: typeof obj.className === 'string' ? obj.className : classConfig.className,
                  schoolYear: typeof obj.schoolYear === 'string' ? obj.schoolYear : classConfig.schoolYear,
                  verifiedAt: typeof obj.verifiedAt === 'number' ? obj.verifiedAt : Date.now(),
                };
              }
            }
          });
          setVneduConfirmedIdLinks(cleanLinks);
          return;
        }
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }
    setVneduConfirmedIdLinks({});
  }, [user?.uid, classWorkspaceId]);

  const handleToggleLuckyWheelRolePermission = (roleId: string) => {
    if (activeRoleId !== 'gvcn' || roleId === 'gvcn' || !user?.uid || !classWorkspaceId) return;
    setLuckyWheelAllowedRoles((prev) => {
      const exists = prev.includes(roleId);
      const next = exists ? prev.filter((id) => id !== roleId) : [...prev, roleId];
      try {
        const storageKey = `gvcn360_lucky_wheel_roles_${user.uid}_${classWorkspaceId}`;
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Bỏ qua lỗi ghi localStorage
      }
      const roleTitle = ROLES.find((r) => r.id === roleId)?.title || roleId;
      showToast(
        exists
          ? `Đã thu hồi quyền dùng Vòng quay may mắn của ${roleTitle}.`
          : `Đã cấp quyền dùng Vòng quay may mắn cho ${roleTitle}.`
      );
      return next;
    });
  };

  // Bước 1: Đồng bộ cấu hình lớp đang mở & danh sách lớp đã lưu của giáo viên đã được phê duyệt
  useEffect(() => {
    if (!user || sessionKind !== 'teacher' || !userRootReady || teacherAccessState !== 'approved') return;

    const userRoot = `users/${user.uid}`;
    const configDocRef = doc(db, 'users', user.uid, 'class_configs', 'active_workspace');
    setCanonicalClassProof('');
    let lastClassContent: string | undefined;
    const unsubConfig = onSnapshot(
      configDocRef,
      { includeMetadataChanges: true },
      (snap) => {
        const raw = snap.data();
        setCanonicalClassProof(snap.exists() && isVerifiedPreviewSnapshot(snap.metadata) &&
          raw?.ownerUid === user.uid && [raw.schoolName, raw.className, raw.schoolYear].every(v => typeof v === 'string' && v.trim() !== '')
          ? JSON.stringify([user.uid, raw.schoolName, raw.className, raw.schoolYear]) : '');
        const classContent = JSON.stringify(raw) ?? 'missing';
        if (lastClassContent === classContent) return;
        lastClassContent = classContent;
        if (snap.exists()) {
          const data = snap.data() as Partial<ClassConfig>;
          setClassConfig((prev) => ({ ...prev, ...data }));
          setConfigForm((prev) => ({ ...prev, ...data }));
          setNeedsFirstWorkspaceSetup(false);
          setClassConfigLoaded(true);
        } else if (isPrimaryAdmin) {
          // Chỉ chủ ứng dụng (GVCN Ngọc Ánh) mới có cấu hình khởi tạo lớp 12D6 THPT Hòa Đa
          setDoc(configDocRef, {
            ownerUid: user.uid,
            teacherName: 'Nguyễn Thị Ngọc Ánh',
            subject: 'Toán',
            schoolName: 'THPT Hòa Đa',
            className: '12D6',
            schoolYear: '2026–2027',
            fundBalance: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((e) =>
            handleFirestoreError(e, OperationType.CREATE, `${userRoot}/class_configs/active_workspace`)
          );
        } else {
          // Giáo viên mới đã được duyệt: không gán mặc định 12D6 / Ngọc Ánh, yêu cầu tự khởi tạo lớp riêng
          setClassConfig(EMPTY_CLASS_CONFIG);
          setConfigForm(EMPTY_CLASS_CONFIG);
          setNeedsFirstWorkspaceSetup(true);
          setClassConfigLoaded(false);
        }
      },
      (err) => { setCanonicalClassProof(''); handleFirestoreError(err, OperationType.GET, `${userRoot}/class_configs/active_workspace`); }
    );

    const workspacesColRef = collection(db, 'users', user.uid, 'saved_workspaces');
    const unsubWorkspaces = onSnapshot(
      workspacesColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedWorkspace, 'id'>) }));
        list.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        setSavedWorkspaces(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${userRoot}/saved_workspaces`)
    );

    return () => {
      setCanonicalClassProof('');
      unsubConfig();
      unsubWorkspaces();
    };
  }, [user, sessionKind, userRootReady, teacherAccessState, isPrimaryAdmin]);

  // Bước 2: Đồng bộ toàn bộ dữ liệu nghiệp vụ của lớp đang chọn từ Cloud Firestore
  useEffect(() => {
    if (
      !user ||
      sessionKind !== 'teacher' ||
      !userRootReady ||
      teacherAccessState !== 'approved' ||
      !classConfigLoaded ||
      needsFirstWorkspaceSetup ||
      !classWorkspaceId
    ) {
      return;
    }

    const userRoot = `users/${user.uid}`;
    const wsPath = `${userRoot}/workspaces/${classWorkspaceId}`;
    let previewListenerActive = true;
    setCanonicalReads({key: canonicalScopeKey});
    setEmulationMenuRead({key: JSON.stringify([user.uid, user.uid, classWorkspaceId]), mode: 'unknown'});
    const recordCanonicalRead = <K extends 'students'|'tickets'|'attendance'|'records'|'history',>(
      name: K, data: (typeof canonicalReads)[K], metadata?: {fromCache: boolean; hasPendingWrites: boolean}
    ) => {
      if (!previewListenerActive) return;
      const verified = isVerifiedPreviewSnapshot(metadata) ? data : undefined;
      setCanonicalReads(prev => ({...(prev.key === canonicalScopeKey ? prev : {key: canonicalScopeKey}), [name]: verified}));
    };

    // 3. Học sinh & SĐT phụ huynh bảo mật
    const studentsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students');
    const unsubStudents = onSnapshot(
      studentsColRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentRecord, 'id'>) }));
        list.sort(compareStudentsByRosterOrder);
        setStudents(list);
        recordCanonicalRead('students', snapshot.docs.map(d => ({...(d.data() as Omit<StudentRecord, 'id'>), id: d.id})), snapshot.metadata);
      },
      (err) => { recordCanonicalRead('students', undefined); handleFirestoreError(err, OperationType.LIST, `${wsPath}/students`); }
    );

    // 4. Phiếu đề xuất
    const ticketsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'tickets');
    const unsubTickets = onSnapshot(
      ticketsColRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TicketRecord, 'id'>) }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setTickets(list);
        recordCanonicalRead('tickets', snapshot.docs.map(d => ({...(d.data() as Omit<TicketRecord, 'id'>), id: d.id})), snapshot.metadata);
      },
      (err) => { recordCanonicalRead('tickets', undefined); handleFirestoreError(err, OperationType.LIST, `${wsPath}/tickets`); }
    );

    // 5. Nhật ký kiểm duyệt bất biến
    const logsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'audit_logs');
    const unsubLogs = onSnapshot(
      logsColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }));
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/audit_logs`)
    );

    // 6. Điểm danh chính thức
    const attColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'attendance');
    const unsubAttendance = onSnapshot(
      attColRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setAttendanceRecords(list);
        recordCanonicalRead('attendance', snapshot.docs.map(d => ({...(d.data() as Omit<AttendanceRecord, 'id'>), id: d.id})), snapshot.metadata);
      },
      (err) => { recordCanonicalRead('attendance', undefined); handleFirestoreError(err, OperationType.LIST, `${wsPath}/attendance`); }
    );

    // 7. Kế hoạch chủ nhiệm & Hoạt động Chi đoàn
    const plansColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'plans');
    const unsubPlans = onSnapshot(
      plansColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassPlanRecord, 'id'>) }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setPlans(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/plans`)
    );

    const youthColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'youth');
    const unsubYouth = onSnapshot(
      youthColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<YouthActivityRecord, 'id'>) }));
        list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setYouthActivities(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/youth`)
    );

    const memoriesColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'class_memories');
    const unsubClassMemories = onSnapshot(
      memoriesColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClassMemoryRecord, 'id'>) }));
        list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0));
        setClassMemories(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/class_memories`)
    );

    // 8. Bảng điểm môn & Lịch sử nhập vnEdu
    const scoresColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'scores');
    const unsubScores = onSnapshot(
      scoresColRef,
      (snapshot) => {
        const map: Record<string, SubjectScoreRecord> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<SubjectScoreRecord, 'id'>) };
        });
        setSubjectScores(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/scores`)
    );

    const importsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'vnedu_imports');
    const unsubImports = onSnapshot(
      importsColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VneduImportLog, 'id'>) }));
        list.sort((a, b) => (b.importedAtMs || 0) - (a.importedAtMs || 0));
        setVneduImportHistory(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/vnedu_imports`)
    );

    // 9. Theo dõi Lớp 12
    const grade12ColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'grade12');
    const unsubGrade12 = onSnapshot(
      grade12ColRef,
      (snapshot) => {
        const map: Record<string, Grade12Profile> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<Grade12Profile, 'id'>) };
        });
        setGrade12Profiles(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/grade12`)
    );

    // 10. Bộ tiêu chuẩn thi đua, Tuần đã chốt & Lịch sử điều chỉnh
    const standardsDocRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_standards', 'rules');
    const unsubStandards = onSnapshot(
      standardsDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<EmulationStandards> & {
            teamBonusRule?: { enabled: boolean; ruleNote: string };
          };
          setEmulationStandards({
            ...DEFAULT_EMULATION_STANDARDS,
            ...data,
          });
          if (data.teamBonusRule) setTeamBonusRule(data.teamBonusRule);
        } else {
          setDoc(standardsDocRef, {
            ownerUid: user.uid,
            ...DEFAULT_EMULATION_STANDARDS,
            teamBonusRule: {
              enabled: false,
              ruleNote: 'GVCN chưa ban hành thang điểm quy đổi riêng cho tổ — chỉ thống kê tỷ lệ đạt A, B, C theo văn bản chuẩn.',
            },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((e) =>
            handleFirestoreError(e, OperationType.CREATE, `${wsPath}/emulation_standards/rules`)
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `${wsPath}/emulation_standards/rules`)
    );

    const snapshotsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_weeks');
    const unsubSnapshots = onSnapshot(
      snapshotsColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WeeklySnapshot, 'id'>) }));
        list.sort((a, b) => (a.weekNumber || 0) - (b.weekNumber || 0));
        setWeeklySnapshots(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/emulation_weeks`)
    );

    const draftsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_drafts');
    const unsubDrafts = onSnapshot(
      draftsColRef,
      (snapshot) => {
        const map: Record<string, Record<string, WeeklyEmulationDraftEntry>> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data() as { drafts?: Record<string, WeeklyEmulationDraftEntry> };
          map[d.id] = data.drafts || {};
        });
        setEmulationDraftsByWeek(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/emulation_drafts`)
    );

    const listenerOwnerUid = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const listenerWsId = (sessionKind as string) === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const scheduleDraftsColRef = collection(db, 'users', listenerOwnerUid, 'workspaces', listenerWsId, 'labor_schedule_drafts');

    console.log(`[DRAFT_LOAD_START] ownerUid=${listenerOwnerUid}, wsId=${listenerWsId}`);

    const unsubScheduleDrafts = onSnapshot(
      scheduleDraftsColRef,
      (snapshot) => {
        const map: Record<string, any> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          if (data.weekLabel && data.draftData) {
            map[data.weekLabel] = data.draftData;
          }
        });
        console.log(`[DRAFT_LOAD_OK] count=${snapshot.docs.length}, weeks=${Object.keys(map).join(', ')}`);
        setLaborScheduleDrafts(map);
      },
      (err) => {
        console.error(`[DRAFT_ERROR] load drafts failed`, err);
        handleFirestoreError(err, OperationType.LIST, `users/${listenerOwnerUid}/workspaces/${listenerWsId}/labor_schedule_drafts`);
      }
    );

    const hygieneDraftsColRef = collection(db, 'users', listenerOwnerUid, 'workspaces', listenerWsId, 'labor_hygiene_drafts');
    console.log(`[HYGIENE_LOAD_START] ownerUid=${listenerOwnerUid}, wsId=${listenerWsId}`);
    const unsubHygieneDrafts = onSnapshot(
      hygieneDraftsColRef,
      (snapshot) => {
        const map: Record<string, any> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data();
          if (data.weekLabel && data.dayLabel && data.sessionLabel && data.draftData) {
            const compositeKey = `${data.weekLabel}_${data.dayLabel}_${data.sessionLabel}`;
            map[compositeKey] = data.draftData;
          }
        });
        console.log(`[HYGIENE_LOAD_OK] count=${snapshot.docs.length}`);
        setLaborHygieneDrafts(map);
      },
      (err) => {
        console.error(`[HYGIENE_ERROR] load hygiene drafts failed`, err);
        handleFirestoreError(err, OperationType.LIST, `users/${listenerOwnerUid}/workspaces/${listenerWsId}/labor_hygiene_drafts`);
      }
    );

    const adjColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_adjustments');
    const unsubAdjustments = onSnapshot(
      adjColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmulationAdjustmentLog, 'id'>) }));
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setEmulationAdjustLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/emulation_adjustments`)
    );

    // 11. Trung tâm hỗ trợ học tập bộ môn (lọc theo activeSubjectWorkspaceKey)
    const topicsColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_topics');
    const unsubTopics = onSnapshot(
      topicsColRef,
      (snapshot) => {
        const allTopics = snapshot.docs.map((d) => ({ ...(d.data() as KnowledgeTopic), id: d.data().id || d.id }));
        const matched = allTopics.filter((t) => t.subjectKey === activeSubjectWorkspaceKey);
        if (
          matched.length === 0 &&
          !seededTopicsRef.current[activeSubjectWorkspaceKey] &&
          isPrimaryAdmin &&
          (classConfig.subject || '').toLowerCase().includes('toán')
        ) {
          seededTopicsRef.current[activeSubjectWorkspaceKey] = true;
          const defaultMathTopics = [
            {
              id: `${activeSubjectSlug}_T12_01`.slice(0, 60),
              semester: 'Học kỳ I',
              topicName: 'Ứng dụng đạo hàm để khảo sát hàm số',
              skillName: 'Tính đơn điệu và cực trị của hàm số',
              requirement: 'Xét được chiều biến thiên, tìm cực trị hàm đa thức và phân thức',
            },
            {
              id: `${activeSubjectSlug}_T12_02`.slice(0, 60),
              semester: 'Học kỳ I',
              topicName: 'Ứng dụng đạo hàm để khảo sát hàm số',
              skillName: 'Giá trị lớn nhất, giá trị nhỏ nhất & Tiệm cận',
              requirement: 'Tìm GTLN-GTNN trên đoạn và xác định đúng điều kiện tiệm cận',
            },
            {
              id: `${activeSubjectSlug}_T12_03`.slice(0, 60),
              semester: 'Học kỳ I',
              topicName: 'Vectơ và hệ tọa độ trong không gian Oxyz',
              skillName: 'Tọa độ vectơ và biểu thức tọa độ các phép toán',
              requirement: 'Tính đúng tích vô hướng, góc giữa hai vectơ trong Oxyz',
            },
            {
              id: `${activeSubjectSlug}_T12_04`.slice(0, 60),
              semester: 'Học kỳ II',
              topicName: 'Nguyên hàm và Tích phân',
              skillName: 'Tính nguyên hàm, tích phân bằng phương pháp đổi biến & từng phần',
              requirement: 'Áp dụng đúng công thức nguyên hàm cơ bản và đổi cận chính xác',
            },
          ];
          defaultMathTopics.forEach((item) => {
            setDoc(doc(topicsColRef, item.id), {
              ownerUid: user.uid,
              subjectKey: activeSubjectWorkspaceKey,
              ...item,
              createdBy: classConfig.teacherName || 'GVCN',
              createdAtMs: Date.now(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch((e) =>
              handleFirestoreError(e, OperationType.CREATE, `${wsPath}/subject_topics/${item.id}`)
            );
          });
        } else {
          if (matched.length > 0) {
            seededTopicsRef.current[activeSubjectWorkspaceKey] = true;
          }
          matched.sort((a, b) => (a.id || '').localeCompare(b.id || ''));
          setKnowledgeTopics(matched);
          setQcTopicId((prev) => (matched.some((m) => m.id === prev) ? prev : matched[0]?.id || ''));
          setErrTopicId((prev) => (matched.some((m) => m.id === prev) ? prev : matched[0]?.id || ''));
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/subject_topics`)
    );

    const qcColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_quick_checks');
    const unsubQuickChecks = onSnapshot(
      qcColRef,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<QuickCheckRecord, 'id'>) }))
          .filter((item) => item.subjectKey === activeSubjectWorkspaceKey);
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setQuickChecks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/subject_quick_checks`)
    );

    const errColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_error_logs');
    const unsubErrorLogs = onSnapshot(
      errColRef,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ErrorLogRecord, 'id'>) }))
          .filter((item) => item.subjectKey === activeSubjectWorkspaceKey);
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setErrorLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/subject_error_logs`)
    );

    // 12. Tài khoản Cán bộ lớp thật & Nhật ký phân quyền (chỉ GVCN)
    const officerAccountsColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'officer_accounts'
    );
    const unsubOfficerAccounts = onSnapshot(
      officerAccountsColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OfficerAccountRecord, 'id'>),
        }));
        list.sort((a, b) => (a.nickname || '').localeCompare(b.nickname || ''));
        setOfficerAccounts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/officer_accounts`)
    );

    const permAuditColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'permission_audit_logs'
    );
    const unsubPermAuditLogs = onSnapshot(
      permAuditColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PermissionAuditLogRecord, 'id'>),
        }));
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setPermissionAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/permission_audit_logs`)
    );

    // 13. Bảng phân công 7 vị trí chính thức (role_assignments) & Lịch sử bất biến (role_assignment_history)
    const roleAssignmentsColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'role_assignments'
    );
    const unsubRoleAssignments = onSnapshot(
      roleAssignmentsColRef,
      (snapshot) => {
        const list = snapshot.docs
          .filter((d) => isValidOfficerRoleId(d.id))
          .map((d) => ({
            ...(d.data() as Omit<RoleAssignmentRecord, 'id'>),
            id: d.id as OfficerRoleId,
          }));
        setRoleAssignments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/role_assignments`)
    );

    const roleHistoryColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'role_assignment_history'
    );
    const unsubRoleHistory = onSnapshot(
      roleHistoryColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<RoleAssignmentHistoryRecord, 'id'>),
        }));
        list.sort((a, b) => (b.changedAtMs || 0) - (a.changedAtMs || 0));
        setRoleAssignmentHistory(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/role_assignment_history`)
    );

    // Trợ lý Nhận xét Sư phạm AI (chỉ GVCN)
    const pedObsColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'pedagogical_observations'
    );
    const unsubPedObs = onSnapshot(
      pedObsColRef,
      (snapshot) => {
        const map: Record<string, PedagogicalObservationRecord> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<PedagogicalObservationRecord, 'id'>) };
        });
        setPedagogicalObservationsMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/pedagogical_observations`)
    );

    const rcCommentsColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'report_card_comments'
    );
    const unsubRcComments = onSnapshot(
      rcCommentsColRef,
      (snapshot) => {
        const map: Record<string, ReportCardCommentRecord> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<ReportCardCommentRecord, 'id'>) };
        });
        setReportCardCommentsMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/report_card_comments`)
    );

    const parentMsgColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'parent_messages'
    );
    const unsubParentMsgs = onSnapshot(
      parentMsgColRef,
      (snapshot) => {
        const map: Record<string, ParentMessageRecord> = {};
        snapshot.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<ParentMessageRecord, 'id'>) };
        });
        setParentMessagesMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/parent_messages`)
    );

    // 14. Phân hệ Thi đua Tích lũy Điểm Linh hoạt 360 (5 collections)
    const flexCfgColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_config'
    );
    const unsubFlexConfig = onSnapshot(
      flexCfgColRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FlexibleEmulationConfig, 'id'>),
        }));
        if (!previewListenerActive) return;
        const currentDoc = list.find((item) => item.id === 'current');
        const modeDoc = snapshot.docs.find(d => d.id === 'current');
        setEmulationMenuRead({key: JSON.stringify([user.uid, user.uid, classWorkspaceId]), mode: resolveEmulationMenuMode({
          verified: isVerifiedPreviewSnapshot(snapshot.metadata), ownerUid: user.uid, workspaceId: classWorkspaceId,
          current: modeDoc ? modeDoc.data() : null, hasHistory: snapshot.docs.some(d => d.id !== 'current'),
        })});
        if (currentDoc) {
          setFlexibleConfig(
            createDefaultFlexibleEmulationConfig({
              ...currentDoc,
              neutralCriteria:
                currentDoc.neutralCriteria && currentDoc.neutralCriteria.length > 0
                  ? currentDoc.neutralCriteria
                  : DEFAULT_NEUTRAL_CRITERIA,
            })
          );
        } else {
          setFlexibleConfig(
            createDefaultFlexibleEmulationConfig({
              ownerUid: user.uid,
              workspaceId: classWorkspaceId,
            })
          );
        }
        const history = list
          .filter((item) => item.id !== 'current')
          .sort((a, b) => (b.version || 0) - (a.version || 0));
        setFlexibleConfigHistory(history);
        recordCanonicalRead('history', snapshot.docs.filter(d => d.id !== 'current').map(d => ({...(d.data() as Omit<FlexibleEmulationConfig, 'id'>), id: d.id})), snapshot.metadata);
      },
      (err) => { if (previewListenerActive) setEmulationMenuRead({key: JSON.stringify([user.uid, user.uid, classWorkspaceId]), mode: 'unknown'}); recordCanonicalRead('history', undefined); handleFirestoreError(err, OperationType.LIST, `${wsPath}/flexible_emulation_config`); }
    );

    const flexRecColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_records'
    );
    const unsubFlexRecords = onSnapshot(
      flexRecColRef,
      { includeMetadataChanges: true },
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FlexibleEmulationRecord, 'id'>),
        }));
        list.sort((a, b) => (b.submittedAtMs || 0) - (a.submittedAtMs || 0));
        setFlexibleRecords(list);
        recordCanonicalRead('records', snapshot.docs.map(d => ({...(d.data() as Omit<FlexibleEmulationRecord, 'id'>), id: d.id})), snapshot.metadata);
      },
      (err) => { recordCanonicalRead('records', undefined); handleFirestoreError(err, OperationType.LIST, `${wsPath}/flexible_emulation_records`); }
    );

    const flexWeeksColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_weeks'
    );
    const unsubFlexWeeks = onSnapshot(
      flexWeeksColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FlexibleWeekSnapshot, 'id'>),
        }));
        list.sort((a, b) => (a.weekNumber || 0) - (b.weekNumber || 0));
        setFlexibleWeekSnapshots(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/flexible_emulation_weeks`)
    );

    const flexTeamHistColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_team_history'
    );
    const unsubFlexTeamHistory = onSnapshot(
      flexTeamHistColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FlexibleTeamHistoryRecord, 'id'>),
        }));
        list.sort((a, b) => (a.effectiveWeek || 1) - (b.effectiveWeek || 1) || (a.timestampMs || 0) - (b.timestampMs || 0));
        setFlexibleTeamHistory(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/flexible_emulation_team_history`)
    );

    const flexAuditColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_audit_logs'
    );
    const unsubFlexAudit = onSnapshot(
      flexAuditColRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FlexibleAuditLogRecord, 'id'>),
        }));
        list.sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
        setFlexibleAuditLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/flexible_emulation_audit_logs`)
    );

    return () => {
      previewListenerActive = false;
      setCanonicalReads({key: ''});
      unsubStudents();
      unsubTickets();
      unsubLogs();
      unsubAttendance();
      unsubPlans();
      unsubYouth();
      unsubClassMemories();
      unsubScores();
      unsubImports();
      unsubGrade12();
      unsubStandards();
      unsubSnapshots();
      unsubDrafts();
      unsubAdjustments();
      unsubTopics();
      unsubQuickChecks();
      unsubErrorLogs();
      unsubOfficerAccounts();
      unsubPermAuditLogs();
      unsubRoleAssignments();
      unsubRoleHistory();
      unsubPedObs();
      unsubRcComments();
      unsubParentMsgs();
      unsubFlexConfig();
      unsubFlexRecords();
      unsubFlexWeeks();
      unsubFlexTeamHistory();
      unsubFlexAudit();
      unsubScheduleDrafts();
      unsubHygieneDrafts();
    };
  }, [
    user,
    sessionKind,
    userRootReady,
    teacherAccessState,
    classConfigLoaded,
    needsFirstWorkspaceSetup,
    classWorkspaceId,
    canonicalScopeKey,
    activeSubjectWorkspaceKey,
    activeSubjectSlug,
    classConfig.subject,
    classConfig.teacherName,
    isPrimaryAdmin,
  ]);

  // Chỉ tải thông tin phụ huynh (student_pii) khi đang ở vai trò GVCN đã được phê duyệt; tự động xóa khỏi bộ nhớ khi chuyển sang vai trò khác
  useEffect(() => {
    if (
      !user ||
      sessionKind !== 'teacher' ||
      !userRootReady ||
      teacherAccessState !== 'approved' ||
      !classConfigLoaded ||
      !classWorkspaceId ||
      activeRoleId !== 'gvcn'
    ) {
      setStudentPiiMap({});
      return;
    }

    const wsPath = `users/${user.uid}/workspaces/${classWorkspaceId}`;
    const piiColRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'student_pii');
    const unsubPii = onSnapshot(
      piiColRef,
      (snapshot) => {
        const map: Record<string, StudentPiiRecord> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data() as { studentCode?: string; parentName?: string; parentPhone?: string };
          const codeKey = data.studentCode || d.id;
          map[codeKey] = {
            studentCode: codeKey,
            parentName: data.parentName || '',
            parentPhone: data.parentPhone || '',
          };
        });
        setStudentPiiMap(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `${wsPath}/student_pii`)
    );

    return () => {
      unsubPii();
    };
  }, [user, sessionKind, userRootReady, teacherAccessState, classConfigLoaded, classWorkspaceId, activeRoleId]);

  const currentRole = useMemo(
    () => ROLES.find((r) => r.id === activeRoleId) || ROLES[0],
    [activeRoleId]
  );

  // Drafts are in-memory only; isolate every account, workspace, role, date and session.
  const attendanceSlotKey = attendanceDraftKey(user?.uid || '', sessionKind === 'officer' ? officerMembership?.teacherUid || '' : user?.uid || '', sessionKind === 'officer' ? officerMembership?.workspaceId || '' : classWorkspaceId, `${sessionKind}:${activeRoleId}`, attendanceDate, attendanceSession);
  const dailyAttendanceDraft = attendanceDraftsBySlot[attendanceSlotKey] || {};
  const setDailyAttendanceDraft = useCallback((action: React.SetStateAction<DirectDraft>) => {
    setAttendanceDraftsBySlot(prev => ({ ...prev, [attendanceSlotKey]: typeof action === 'function' ? action(prev[attendanceSlotKey] || {}) : action }));
  }, [attendanceSlotKey]);

  const selectedWeekNumber = useMemo(
    () => parseInt(selectedEmulationWeek.replace(/\D/g, ''), 10) || 1,
    [selectedEmulationWeek]
  );
  const selectedWeekDocId = `week_${selectedWeekNumber}`;

  const currentWeekDrafts = useMemo(
    () => emulationDraftsByWeek[selectedWeekDocId] || {},
    [emulationDraftsByWeek, selectedWeekDocId]
  );

  const currentLockedSnapshot = useMemo(
    () => weeklySnapshots.find((w) => w.weekLabel === selectedEmulationWeek) || null,
    [weeklySnapshots, selectedEmulationWeek]
  );

  // ============================================================================
  // HANDLERS TUÂN THỦ 100% FIRESTORE RULES
  // ============================================================================
  const upsertSavedWorkspace = async (payload: {
    teacherName: string;
    subject: string;
    schoolName: string;
    className: string;
    schoolYear: string;
  }) => {
    if (!user) return;
    const wsKey = normalizeSlug(
      `${payload.schoolName}_${payload.className}_${payload.schoolYear}`,
      'workspace'
    ).slice(0, 120);
    const wsRef = doc(db, 'users', user.uid, 'saved_workspaces', wsKey);
    const wsSnap = await getDoc(wsRef);
    if (wsSnap.exists()) {
      await updateDoc(wsRef, {
        ...payload,
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(wsRef, {
        ownerUid: user.uid,
        ...payload,
        updatedAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới có quyền cập nhật cấu hình lớp học.', 'error');
      return;
    }
    try {
      const configDocRef = doc(db, 'users', user.uid, 'class_configs', 'active_workspace');
      const existingCfg = await getDoc(configDocRef);
      const nextPayload = {
        teacherName: configForm.teacherName.trim(),
        subject: configForm.subject.trim(),
        schoolName: configForm.schoolName.trim(),
        className: configForm.className.trim(),
        schoolYear: configForm.schoolYear.trim(),
      };
      if (existingCfg.exists()) {
        await updateDoc(configDocRef, {
          ...nextPayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(configDocRef, {
          ownerUid: user.uid,
          ...nextPayload,
          fundBalance: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await upsertSavedWorkspace(nextPayload);
      showToast('Đã lưu cấu hình lớp học & năm học vào Cloud Firestore!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/class_configs/active_workspace`);
    }
  };

  const handleSwitchWorkspace = async (ws: SavedWorkspace) => {
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới có quyền chuyển đổi không gian lớp học.', 'error');
      return;
    }
    try {
      const configDocRef = doc(db, 'users', user.uid, 'class_configs', 'active_workspace');
      await updateDoc(configDocRef, {
        teacherName: ws.teacherName,
        subject: ws.subject,
        schoolName: ws.schoolName,
        className: ws.className,
        schoolYear: ws.schoolYear,
        updatedAt: serverTimestamp(),
      });
      showToast(`Đã chuyển sang không gian Lớp ${ws.className} (${ws.schoolYear})!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/class_configs/active_workspace`);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới được phép chỉnh sửa hồ sơ gốc của học sinh.', 'error');
      return;
    }
    if (!studentForm.code.trim() || !studentForm.fullName.trim()) {
      showToast('Vui lòng nhập đầy đủ Mã học sinh và Họ tên.', 'error');
      return;
    }

    const cleanCode = studentForm.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) {
      showToast('Mã học sinh chỉ được chứa chữ cái không dấu, số, gạch ngang hoặc gạch dưới.', 'error');
      return;
    }

    const cleanMoet = (studentForm.moetCode || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const normalizedDob = formatDobToDmy(studentForm.dob);
    const nextRoles = [studentForm.role, studentForm.secondRole || ''].filter(isValidOfficerRoleId);
    const roleFields = studentRolesToLegacyFields(nextRoles);

    try {
      const stRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students', cleanCode);
      const piiRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'student_pii', cleanCode);
      const existingSt = await getDoc(stRef);

      if (existingSt.exists()) {
        const prevData = existingSt.data() as StudentRecord;
        const oldRoles = getStudentRoles(prevData);
        const oldTeam = Number(prevData.team) || 0;
        const nextTeam = Number(studentForm.team) || 0;
        await updateDoc(stRef, {
          moetCode: cleanMoet || (/^\d{10}$/.test(cleanCode) ? cleanCode : ''),
          fullName: studentForm.fullName.trim(),
          gender: studentForm.gender,
          dob: normalizedDob,
          team: nextTeam,
          role: roleFields.role,
          secondRole: roleFields.secondRole,
          roles: roleFields.roles,
          note: studentForm.note || '',
          meritPoints: editingStudent?.meritPoints ?? 100,
          updatedAt: serverTimestamp(),
        });
        if (oldTeam !== nextTeam && oldTeam > 0 && nextTeam > 0) {
          const histId = `th_${Date.now().toString(36)}_${cleanCode}`.slice(0, 120);
          const effWeek = parseWeekNumber(selectedEmulationWeek || 1);
          await setDoc(
            doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_team_history', histId),
            {
              ownerUid: user.uid,
              workspaceId: classWorkspaceId,
              studentId: cleanCode,
              studentCode: cleanCode,
              studentName: studentForm.fullName.trim(),
              fromTeam: oldTeam,
              toTeam: nextTeam,
              effectiveWeek: effWeek,
              effectiveDate: new Date().toISOString().split('T')[0],
              changedBy: user.email || classConfig.teacherName || 'GVCN',
              timestampMs: Date.now(),
              createdAt: serverTimestamp(),
            }
          ).catch(() => {});
        }
        if (!areRoleListsEqual(oldRoles, roleFields.roles)) {
          await appendPermissionAuditLog({
            action: 'Cập nhật chức vụ học sinh',
            nickname: 'profile',
            studentCode: cleanCode,
            studentName: studentForm.fullName.trim(),
            details: `Cập nhật chức vụ trong lớp từ "${formatStudentRolesLabel(oldRoles)}" thành "${formatStudentRolesLabel(roleFields.roles)}".`,
          }).catch(() => {});
        }
      } else {
        await setDoc(stRef, {
          ownerUid: user.uid,
          code: cleanCode,
          moetCode: cleanMoet || (/^\d{10}$/.test(cleanCode) ? cleanCode : ''),
          fullName: studentForm.fullName.trim(),
          gender: studentForm.gender,
          dob: normalizedDob,
          team: Number(studentForm.team),
          role: roleFields.role,
          secondRole: roleFields.secondRole,
          roles: roleFields.roles,
          note: studentForm.note || '',
          meritPoints: 100,
          attendancePresent: 0,
          attendanceAbsent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const sanitizedParentName = isMissingPlaceholderValue(studentForm.parentName)
        ? ''
        : studentForm.parentName.trim();
      const sanitizedParentPhone = isMissingPlaceholderValue(studentForm.parentPhone)
        ? ''
        : studentForm.parentPhone.trim();

      const existingPii = await getDoc(piiRef);
      if (existingPii.exists()) {
        await updateDoc(piiRef, {
          parentName: sanitizedParentName,
          parentPhone: sanitizedParentPhone,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(piiRef, {
          ownerUid: user.uid,
          studentCode: cleanCode,
          parentName: sanitizedParentName,
          parentPhone: sanitizedParentPhone,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setShowStudentModal(false);
      setEditingStudent(null);
      showToast(editingStudent ? 'Đã cập nhật hồ sơ học sinh!' : 'Đã thêm học sinh mới vào lớp!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/students/${cleanCode}`);
    }
  };

  const handleQuickUpdateStudentRoles = async (payload: {
    student: StudentRecord;
    nextTeam: number;
    nextRoles: OfficerRoleId[];
    replaceHolders?: { student: StudentRecord; roleToRemove: OfficerRoleId }[];
  }) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      showToast('Chỉ Giáo viên chủ nhiệm mới có quyền chỉnh sửa chức vụ học sinh.', 'error');
      return;
    }

    const oldRoles = getStudentRoles(payload.student);
    const oldTeam = Number(payload.student.team) || 1;
    const roleFields = studentRolesToLegacyFields(payload.nextRoles);

    try {
      const targetRef = doc(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'students',
        payload.student.id
      );

      await updateDoc(targetRef, {
        team: Number(payload.nextTeam),
        role: roleFields.role,
        secondRole: roleFields.secondRole,
        roles: roleFields.roles,
        updatedAt: serverTimestamp(),
      });

      const oldDesc = `${formatStudentRolesLabel(oldRoles)} (Tổ ${oldTeam})`;
      const newDesc = `${formatStudentRolesLabel(roleFields.roles)} (Tổ ${payload.nextTeam})`;
      await appendPermissionAuditLog({
        action:
          roleFields.roles.length === 0
            ? 'Thu hồi chức vụ trong lớp'
            : oldRoles.length === 0
              ? 'Giao chức vụ trong lớp'
              : 'Cập nhật chức vụ trong lớp',
        nickname: 'profile',
        studentCode: payload.student.code || payload.student.id,
        studentName: payload.student.fullName,
        details: `GVCN điều chỉnh chức vụ cho ${payload.student.fullName}: ${oldDesc} → ${newDesc}.`,
      }).catch(() => {});

      // Chỉ chuyển chức vụ của học sinh cũ khi GVCN chủ động tick xác nhận thay thế
      if (payload.replaceHolders && payload.replaceHolders.length > 0) {
        const removalsByStudentId = new Map<string, { student: StudentRecord; rolesToRemove: Set<OfficerRoleId> }>();
        for (const item of payload.replaceHolders) {
          const entry = removalsByStudentId.get(item.student.id) || {
            student: item.student,
            rolesToRemove: new Set<OfficerRoleId>(),
          };
          entry.rolesToRemove.add(item.roleToRemove);
          removalsByStudentId.set(item.student.id, entry);
        }

        for (const { student: holder, rolesToRemove } of removalsByStudentId.values()) {
          const holderOldRoles = getStudentRoles(holder);
          const holderNextRoles = holderOldRoles.filter((r) => !rolesToRemove.has(r));
          const holderFields = studentRolesToLegacyFields(holderNextRoles);
          const holderRef = doc(
            db,
            'users',
            user.uid,
            'workspaces',
            classWorkspaceId,
            'students',
            holder.id
          );
          await updateDoc(holderRef, {
            role: holderFields.role,
            secondRole: holderFields.secondRole,
            roles: holderFields.roles,
            updatedAt: serverTimestamp(),
          });
          await appendPermissionAuditLog({
            action: 'Chuyển giao chức vụ trong lớp',
            nickname: 'profile',
            studentCode: holder.code || holder.id,
            studentName: holder.fullName,
            details: `Chuyển giao chức vụ sang ${payload.student.fullName}: ${holder.fullName} đổi từ "${formatStudentRolesLabel(holderOldRoles)}" thành "${formatStudentRolesLabel(holderFields.roles)}".`,
          }).catch(() => {});
        }
      }

      showToast(
        `Đã cập nhật chức vụ cho ${payload.student.fullName}: ${formatStudentRolesLabel(roleFields.roles)}.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/students/${payload.student.id}`
      );
    }
  };

  const handleDeleteStudent = async (studentId: string, studentName: string) => {
    if (!user || activeRoleId !== 'gvcn') return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students', studentId));
      await deleteDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'student_pii', studentId)).catch(() => {});
      showToast(`Đã xóa hồ sơ học sinh ${studentName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/workspaces/${classWorkspaceId}/students/${studentId}`);
    }
  };

  const handleDeleteAllStudents = async () => {
    if (!user || activeRoleId !== 'gvcn' || students.length === 0) return;
    setIsDeletingAllStudents(true);
    try {
      const snapshotList = [...students];
      for (const st of snapshotList) {
        await deleteDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students', st.id));
        await deleteDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'student_pii', st.code || st.id)
        ).catch(() => {});
      }
      setShowDeleteAllModal(false);
      showToast(`Đã xóa toàn bộ ${snapshotList.length} học sinh khỏi danh sách lớp.`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/students`
      );
    } finally {
      setIsDeletingAllStudents(false);
    }
  };

  const handleSelectRole = (nextId: string) => {
    if (sessionKind === 'officer') {
      if (!officerMembership?.roles.includes(nextId as OfficerRoleId)) {
        return;
      }
    }
    setActiveRoleId(nextId);
    const nextRole = ROLES.find((r) => r.id === nextId);
    if (!nextRole) return;
    setDisciplineTeamFilter(nextRole.team ? String(nextRole.team) : 'all');
    const nextType =
      nextRole.id === 'gvcn' && nextRole.allowedTicketTypes.includes(ticketForm.type)
        ? ticketForm.type
        : nextRole.allowedTicketTypes[0];
    const defaultCategory =
      nextType === 'thu_chi'
        ? 'Thu quỹ'
        : nextType === 'chi_doan'
          ? 'Báo cáo hoạt động Chi đoàn'
          : nextType === 'diem_danh'
            ? nextRole.team
              ? 'Ghi nhận HS vắng / đi muộn'
              : 'Điểm danh cả lớp'
            : 'Tuyên dương';
    setTicketForm((prev) => ({
      ...prev,
      type: nextType,
      studentId: '',
      category: defaultCategory,
    }));
    showToast(`Đã chuyển sang vai trò: ${nextRole.title}`);
  };

  // ============================================================================
  // QUẢN LÝ TÀI KHOẢN CÁN BỘ LỚP THẬT (CHỈ GVCN) & ĐỔI MẬT KHẨU CÁN BỘ LỚP
  // ============================================================================
  const appendPermissionAuditLog = async (payload: {
    action: string;
    nickname: string;
    studentCode: string;
    studentName: string;
    details: string;
  }) => {
    if (!user || sessionKind !== 'teacher' || !classWorkspaceId) return;
    try {
      await addDoc(
        collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'permission_audit_logs'),
        {
          ownerUid: user.uid,
          action: payload.action.slice(0, 80),
          nickname: payload.nickname.slice(0, 40),
          studentCode: payload.studentCode.slice(0, 40),
          studentName: payload.studentName.slice(0, 150),
          details: payload.details.slice(0, 600),
          actorEmail: (user.email || user.uid).slice(0, 200),
          timestampMs: Date.now(),
          createdAt: serverTimestamp(),
        }
      );
    } catch {
      // Không chặn thao tác chính nếu ghi log phụ gặp lỗi mạng tạm thời
    }
  };

  const handleCreateOfficerAccount = async (payload: {
    student: StudentRecord;
    nickname: string;
    roles: OfficerRoleId[];
    initialPassword: string;
    mustChangePassword: boolean;
    allowDirectClassAttendance?: boolean;
  }): Promise<{ nickname: string; password: string }> => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ Giáo viên chủ nhiệm mới có quyền tạo tài khoản Cán bộ lớp.');
    }

    const cleanNickname = normalizeOfficerNickname(payload.nickname);
    if (cleanNickname.length < 3) {
      throw new Error('Nickname phải có ít nhất 3 ký tự (chữ thường, số, dấu chấm hoặc gạch dưới).');
    }
    if (payload.initialPassword.length < 8) {
      throw new Error('Mật khẩu khởi tạo phải có tối thiểu 8 ký tự.');
    }

    const uniqueRoles = Array.from(new Set(payload.roles)).slice(0, 2);
    if (uniqueRoles.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 vị trí cán bộ lớp.');
    }

    if (officerAccounts.some((a) => a.studentCode === payload.student.code)) {
      throw new Error(
        `Học sinh ${payload.student.fullName} đã có tài khoản Cán bộ lớp. Hãy sửa vai trò trên tài khoản hiện có (hỗ trợ tối đa 2 vai trò trên 1 tài khoản).`
      );
    }

    const nickId = nicknameToDocId(cleanNickname);
    const dirRef = doc(db, 'officer_directory', nickId);
    const existingDir = await getDoc(dirRef);
    if (existingDir.exists()) {
      throw new Error(
        `Nickname "${cleanNickname}" đã tồn tại trên hệ thống. Vui lòng chọn một Nickname khác (duy nhất toàn hệ thống).`
      );
    }

    // Cấp tài khoản Firebase Auth thật qua backend bảo vệ (không đụng phiên Google của GVCN)
    const provisioned = await provisionOfficerAuthCredential(cleanNickname, payload.initialPassword, {
      mode: 'create',
      credentialVersion: 1,
    });
    const officerUid = provisioned.officerUid;
    const authEmail = provisioned.authEmail;
    const assignedTeam = getTeamFromOfficerRoles(uniqueRoles);
    const allowDirectAttendance =
      uniqueRoles.includes('lop_truong') && Boolean(payload.allowDirectClassAttendance);

    await setDoc(dirRef, {
      nickname: cleanNickname,
      nicknameId: nickId,
      authEmail,
      teacherUid: user.uid,
      workspaceId: classWorkspaceId,
      active: true,
      credentialVersion: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const studentMoet = getStudentMoetCode(payload.student);

    await setDoc(doc(db, 'officer_memberships', officerUid), {
      officerUid,
      teacherUid: user.uid,
      workspaceId: classWorkspaceId,
      schoolName: (classConfig.schoolName || 'Trường THPT').slice(0, 200),
      className: (classConfig.className || 'Lớp').slice(0, 50),
      schoolYear: (classConfig.schoolYear || '2026–2027').slice(0, 50),
      teacherName: (classConfig.teacherName || user.displayName || 'GVCN').slice(0, 120),
      studentCode: payload.student.code.slice(0, 40),
      studentId: payload.student.id.slice(0, 40),
      moetCode: studentMoet.slice(0, 40),
      studentName: payload.student.fullName.slice(0, 150),
      nickname: cleanNickname,
      nicknameId: nickId,
      roles: uniqueRoles,
      assignedTeam,
      allowDirectClassAttendance: allowDirectAttendance,
      active: true,
      permissionStatus: 'active',
      securityLockReason: '',
      mustChangePassword: Boolean(payload.mustChangePassword),
      credentialVersion: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', payload.student.code),
      {
        ownerUid: user.uid,
        studentCode: payload.student.code.slice(0, 40),
        studentId: payload.student.id.slice(0, 40),
        moetCode: studentMoet.slice(0, 40),
        studentName: payload.student.fullName.slice(0, 150),
        team: Number(payload.student.team) || 1,
        nickname: cleanNickname,
        nicknameId: nickId,
        officerUid,
        authEmail,
        roles: uniqueRoles,
        assignedTeam,
        allowDirectClassAttendance: allowDirectAttendance,
        active: true,
        permissionStatus: 'active',
        securityLockReason: '',
        mustChangePassword: Boolean(payload.mustChangePassword),
        credentialVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );

    // Nếu học sinh đã được chốt ở bảng role_assignments chính thức, gắn officerUid & nickname tương ứng
    for (const r of uniqueRoles) {
      const existingRa = roleAssignments.find(
        (ra) => ra.roleId === r && ra.studentId === payload.student.id
      );
      if (existingRa) {
        await updateDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', r),
          {
            officerUid,
            nickname: cleanNickname,
            status: 'active',
            updatedAt: serverTimestamp(),
          }
        ).catch(() => {});
      }
    }

    // Đồng bộ chức vụ tương ứng lên hồ sơ học sinh trong Danh sách lớp
    const syncedProfileFields = studentRolesToLegacyFields(uniqueRoles);
    const stProfileRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'students',
      payload.student.id
    );
    await updateDoc(stProfileRef, {
      role: syncedProfileFields.role,
      secondRole: syncedProfileFields.secondRole,
      roles: syncedProfileFields.roles,
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const roleTitles = uniqueRoles.map((r) => ROLES.find((x) => x.id === r)?.title || r).join(' + ');
    await appendPermissionAuditLog({
      action: 'Tạo tài khoản Cán bộ lớp',
      nickname: cleanNickname,
      studentCode: payload.student.code,
      studentName: payload.student.fullName,
      details: `Cấp tài khoản thật cho ${payload.student.fullName} với vai trò: ${roleTitles}${
        uniqueRoles.includes('lop_truong')
          ? allowDirectAttendance
            ? ' (cho phép điểm danh trực tiếp toàn lớp)'
            : ' (chế độ tổng hợp chuyên cần mặc định)'
          : ''
      }.`,
    });

    showToast(`Đã tạo tài khoản thật ${cleanNickname} cho ${payload.student.fullName}!`);
    return { nickname: cleanNickname, password: payload.initialPassword };
  };

  const handleUpdateOfficerRoles = async (
    account: OfficerAccountRecord,
    nextRoles: OfficerRoleId[]
  ) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền cập nhật vai trò Cán bộ lớp.');
    }
    const uniqueRoles = Array.from(new Set(nextRoles)).slice(0, 2);
    if (uniqueRoles.length === 0) {
      throw new Error('Tài khoản phải giữ ít nhất 1 vai trò. Nếu muốn thu hồi toàn bộ, hãy khóa hoặc xóa tài khoản.');
    }

    const nextAssignedTeam = getTeamFromOfficerRoles(uniqueRoles);
    const nextAllowDirect = uniqueRoles.includes('lop_truong')
      ? Boolean(account.allowDirectClassAttendance)
      : false;
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      roles: uniqueRoles,
      assignedTeam: nextAssignedTeam,
      allowDirectClassAttendance: nextAllowDirect,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        roles: uniqueRoles,
        assignedTeam: nextAssignedTeam,
        allowDirectClassAttendance: nextAllowDirect,
        updatedAt: serverTimestamp(),
      }
    );

    // Đồng bộ chức vụ mới lên hồ sơ học sinh trong Danh sách lớp
    const matchedStudentDoc = students.find(
      (s) => s.code === account.studentCode || s.id === account.studentCode
    );
    if (matchedStudentDoc) {
      const syncedProfileFields = studentRolesToLegacyFields(uniqueRoles);
      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students', matchedStudentDoc.id),
        {
          role: syncedProfileFields.role,
          secondRole: syncedProfileFields.secondRole,
          roles: syncedProfileFields.roles,
          updatedAt: serverTimestamp(),
        }
      ).catch(() => {});
    }

    const roleTitles = uniqueRoles.map((r) => ROLES.find((x) => x.id === r)?.title || r).join(' + ');
    await appendPermissionAuditLog({
      action: 'Cập nhật vai trò',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: `Cập nhật vai trò thành: ${roleTitles}.`,
    });
    showToast(`Đã cập nhật vai trò cho ${account.nickname}: ${roleTitles}.`);
  };

  const handleToggleMonitorDirectAttendance = async (account: OfficerAccountRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền bật/tắt điểm danh trực tiếp toàn lớp.');
    }
    if (!account.roles.includes('lop_truong')) return;
    const nextAllow = !Boolean(account.allowDirectClassAttendance);
    const membershipRef = doc(db, 'officer_memberships', account.officerUid);
    const accountRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode);

    await updateDoc(membershipRef, {
      allowDirectClassAttendance: nextAllow,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(accountRef, {
      allowDirectClassAttendance: nextAllow,
      updatedAt: serverTimestamp(),
    });

    const [memSnap, accSnap] = await Promise.all([
      getDocFromServer(membershipRef),
      getDocFromServer(accountRef),
    ]);

    if (!memSnap.exists() || !accSnap.exists() ||
        Boolean(memSnap.data()?.allowDirectClassAttendance) !== nextAllow ||
        Boolean(accSnap.data()?.allowDirectClassAttendance) !== nextAllow) {
      throw new Error('Không thể xác minh đồng bộ trạng thái quyền điểm danh trên máy chủ giữa officer_memberships và officer_accounts.');
    }

    await appendPermissionAuditLog({
      action: nextAllow ? 'Bật điểm danh trực tiếp toàn lớp' : 'Tắt điểm danh trực tiếp toàn lớp',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: nextAllow
        ? `GVCN cho phép Lớp trưởng (${account.nickname}) lập phiếu điểm danh trực tiếp toàn lớp.`
        : `GVCN đưa Lớp trưởng (${account.nickname}) về chế độ mặc định (chỉ tổng hợp chuyên cần từ 4 Tổ trưởng).`,
    });
    showToast(
      nextAllow
        ? `Đã bật quyền điểm danh trực tiếp toàn lớp cho ${account.nickname}.`
        : `Đã tắt quyền điểm danh trực tiếp toàn lớp cho ${account.nickname}.`
    );
  };

  const handleToggleOfficerLock = async (account: OfficerAccountRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) return;
    const nextActive = !account.active;
    const liveMem = officerLoginStatusMap[account.officerUid];
    const lockReason = (liveMem?.securityLockReason || account.securityLockReason || '').trim();
    if (nextActive && lockReason) {
      throw new Error(
        `Tài khoản ${account.nickname} đang bị khóa vì lý do bảo mật ("${lockReason}"). Vui lòng mở màn hình "RÀ SOÁT VÀ ĐỒNG BỘ CÁN BỘ LỚP" để GVCN xác minh trực tiếp trước khi kích hoạt lại.`
      );
    }
    const nextPermStatus = nextActive ? 'active' : 'locked';
    await updateDoc(doc(db, 'officer_directory', account.nicknameId), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      active: nextActive,
      permissionStatus: nextPermStatus,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        active: nextActive,
        permissionStatus: nextPermStatus,
        updatedAt: serverTimestamp(),
      }
    );

    await appendPermissionAuditLog({
      action: nextActive ? 'Mở khóa tài khoản' : 'Khóa tài khoản',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: nextActive
        ? `Khôi phục quyền đăng nhập cho ${account.nickname}.`
        : `Tạm khóa tài khoản ${account.nickname} (ngắt quyền truy cập ngay lập tức).`,
    });
    showToast(
      nextActive
        ? `Đã mở khóa tài khoản ${account.nickname}.`
        : `Đã khóa tài khoản ${account.nickname} ngay lập tức.`
    );
  };

  const handleResetOfficerPassword = async (
    account: OfficerAccountRecord,
    newPassword: string,
    mustChangePassword: boolean
  ): Promise<{ nickname: string; password: string }> => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền đặt lại mật khẩu Cán bộ lớp.');
    }
    if (newPassword.length < 8) {
      throw new Error('Mật khẩu mới phải có ít nhất 8 ký tự.');
    }

    const nextVersion = (account.credentialVersion || 1) + 1;
    if (nextVersion > 100) {
      throw new Error('Đã vượt quá giới hạn 100 lần xoay phiên mật khẩu. Hãy xóa và tạo lại tài khoản.');
    }
    const provisioned = await provisionOfficerAuthCredential(account.nickname, newPassword, {
      mode: 'reset',
      credentialVersion: nextVersion,
    });
    const newOfficerUid = provisioned.officerUid;
    const nextAuthEmail = provisioned.authEmail;

    const matchedStForReset = students.find(
      (s) =>
        s.id === account.studentId ||
        s.code === account.studentCode ||
        s.id === account.studentCode
    );
    const resolvedStudentId = (account.studentId || matchedStForReset?.id || '').slice(0, 40);
    const resolvedMoetCode = (
      account.moetCode ||
      (matchedStForReset ? getStudentMoetCode(matchedStForReset) : '')
    ).slice(0, 40);

    await setDoc(doc(db, 'officer_memberships', newOfficerUid), {
      officerUid: newOfficerUid,
      teacherUid: user.uid,
      workspaceId: classWorkspaceId,
      schoolName: (classConfig.schoolName || 'Trường THPT').slice(0, 200),
      className: (classConfig.className || 'Lớp').slice(0, 50),
      schoolYear: (classConfig.schoolYear || '2026–2027').slice(0, 50),
      teacherName: (classConfig.teacherName || user.displayName || 'GVCN').slice(0, 120),
      studentCode: account.studentCode,
      ...(resolvedStudentId ? { studentId: resolvedStudentId } : {}),
      ...(resolvedMoetCode ? { moetCode: resolvedMoetCode } : {}),
      studentName: account.studentName,
      nickname: account.nickname,
      nicknameId: account.nicknameId,
      roles: account.roles,
      assignedTeam: account.assignedTeam,
      allowDirectClassAttendance: Boolean(account.allowDirectClassAttendance),
      active: account.active,
      permissionStatus: account.permissionStatus || (account.active ? 'active' : 'locked'),
      securityLockReason: account.securityLockReason || '',
      mustChangePassword: Boolean(mustChangePassword),
      credentialVersion: nextVersion,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'officer_directory', account.nicknameId), {
      authEmail: nextAuthEmail,
      active: account.active,
      credentialVersion: nextVersion,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        officerUid: newOfficerUid,
        authEmail: nextAuthEmail,
        mustChangePassword: Boolean(mustChangePassword),
        credentialVersion: nextVersion,
        updatedAt: serverTimestamp(),
      }
    );

    // Cập nhật officerUid mới trên bảng role_assignments nếu tài khoản này đang giữ vị trí chính thức
    for (const ra of roleAssignments) {
      if (ra.officerUid === account.officerUid || (resolvedStudentId && ra.studentId === resolvedStudentId)) {
        await updateDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', ra.roleId),
          {
            officerUid: newOfficerUid,
            nickname: account.nickname,
            updatedAt: serverTimestamp(),
          }
        ).catch(() => {});
      }
    }

    if (account.officerUid && account.officerUid !== newOfficerUid) {
      await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
        active: false,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    await appendPermissionAuditLog({
      action: 'Đặt lại mật khẩu',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: `GVCN cấp lại mật khẩu mới (phiên v${nextVersion}, vô hiệu hóa mật khẩu cũ).`,
    });

    showToast(`Đã đặt lại mật khẩu mới cho ${account.nickname} (phiên v${nextVersion})!`);
    return { nickname: account.nickname, password: newPassword };
  };

  const handleBatchResetPasswords = async (
    accounts: OfficerAccountRecord[],
    newPassword: string,
    mustChangePassword: boolean
  ): Promise<{ succeeded: string[]; failed: { nickname: string; error: string }[] }> => {
    const succeeded: string[] = [];
    const failed: { nickname: string; error: string }[] = [];
    for (const acc of accounts) {
      try {
        await handleResetOfficerPassword(acc, newPassword, mustChangePassword);
        succeeded.push(acc.nickname);
      } catch (err) {
        failed.push({
          nickname: acc.nickname,
          error: err instanceof Error ? err.message : 'Lỗi không xác định',
        });
      }
    }
    return { succeeded, failed };
  };

  const handleDeleteOfficerAccount = async (account: OfficerAccountRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) return;
    await deleteDoc(doc(db, 'officer_directory', account.nicknameId)).catch(() => {});
    await deleteDoc(doc(db, 'officer_memberships', account.officerUid)).catch(() => {});
    await deleteDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode)
    );
    await appendPermissionAuditLog({
      action: 'Thu hồi & xóa tài khoản',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: `Thu hồi toàn bộ quyền và xóa tài khoản ${account.nickname} của ${account.studentName}.`,
    });
    showToast(`Đã thu hồi và xóa tài khoản ${account.nickname}.`);
  };

  // Tạm khóa quyền có ghi lý do (bảo mật hoặc tạm nghỉ) — không xóa tài khoản hay hồ sơ học sinh
  const handleLockOfficerWithReason = async (account: OfficerAccountRecord, reason: string) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền tạm khóa tài khoản cán bộ lớp.');
    }
    const cleanReason = reason.trim().slice(0, 300);
    await updateDoc(doc(db, 'officer_directory', account.nicknameId), {
      active: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      active: false,
      permissionStatus: 'locked',
      securityLockReason: cleanReason,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        active: false,
        permissionStatus: 'locked',
        securityLockReason: cleanReason,
        updatedAt: serverTimestamp(),
      }
    );
    for (const ra of roleAssignments) {
      if (
        ra.officerUid === account.officerUid ||
        (account.studentId && ra.studentId === account.studentId)
      ) {
        await updateDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', ra.roleId),
          {
            status: 'locked',
            updatedAt: serverTimestamp(),
          }
        ).catch(() => {});
      }
    }
    await appendPermissionAuditLog({
      action: cleanReason ? 'Khóa bảo mật tài khoản' : 'Tạm khóa quyền tài khoản',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: cleanReason
        ? `GVCN tạm khóa quyền ${account.nickname} với lý do bảo mật: ${cleanReason}.`
        : `GVCN tạm khóa quyền đăng nhập của ${account.nickname}.`,
    });
    showToast(`Đã tạm khóa quyền tài khoản ${account.nickname}.`);
  };

  // Thu hồi chức vụ (ngắt quyền ngay, lưu role_assignment_history bất biến, không xóa hồ sơ HS)
  const handleRevokeOfficerPosition = async (account: OfficerAccountRecord, reason?: string) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền thu hồi chức vụ cán bộ lớp.');
    }
    const cleanReason = (reason || 'GVCN thu hồi chức vụ cán bộ lớp').slice(0, 300);
    await updateDoc(doc(db, 'officer_directory', account.nicknameId), {
      active: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      active: false,
      permissionStatus: 'revoked',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        active: false,
        permissionStatus: 'revoked',
        updatedAt: serverTimestamp(),
      }
    );

    const nowMs = Date.now();
    for (const ra of roleAssignments) {
      if (
        ra.officerUid === account.officerUid ||
        (account.studentId && ra.studentId === account.studentId) ||
        ra.studentCode === account.studentCode
      ) {
        await updateDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', ra.roleId),
          {
            status: 'revoked',
            updatedAt: serverTimestamp(),
          }
        ).catch(() => {});
        await addDoc(
          collection(
            db,
            'users',
            user.uid,
            'workspaces',
            classWorkspaceId,
            'role_assignment_history'
          ),
          {
            ownerUid: user.uid,
            roleId: ra.roleId,
            previousStudentId: ra.studentId.slice(0, 40),
            previousStudentName: ra.studentName.slice(0, 150),
            newStudentId: '',
            newStudentName: '',
            reason: cleanReason.slice(0, 400),
            changedByEmail: (user.email || 'gvcn@local').slice(0, 200),
            changedAtMs: nowMs,
            createdAt: serverTimestamp(),
          }
        ).catch(() => {});
      }
    }

    await appendPermissionAuditLog({
      action: 'Thu hồi chức vụ',
      nickname: account.nickname,
      studentCode: account.studentCode,
      studentName: account.studentName,
      details: `${cleanReason}. Đã ngắt quyền tức thì trên officer_directory và officer_memberships.`,
    });
    showToast(`Đã thu hồi chức vụ & ngắt quyền tức thì của ${account.nickname}.`);
  };

  // Liên kết lại tài khoản hiện có (mã cũ HSxxx → hồ sơ MOET mới) CHO CÙNG 1 HỌC SINH — giữ nguyên Firebase UID
  const handleRelinkExistingOfficerAccount = async (
    account: OfficerAccountRecord,
    targetStudent: StudentRecord,
    roles: OfficerRoleId[]
  ) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ GVCN mới có quyền liên kết lại tài khoản cán bộ lớp.');
    }
    if (normalizeNameKey(account.studentName) !== normalizeNameKey(targetStudent.fullName)) {
      throw new Error(
        `Từ chối liên kết: Tài khoản ${account.nickname} thuộc về "${account.studentName}", KHÔNG được phép chuyển UID sang học sinh khác "${targetStudent.fullName}".`
      );
    }
    const validRoles = Array.from(new Set(roles.filter((r) => isValidOfficerRoleId(r)))).slice(0, 2);
    const nextRoles = validRoles.length > 0 ? validRoles : account.roles;
    const assignedTeam = getTeamFromOfficerRoles(nextRoles);
    const studentMoet = getStudentMoetCode(targetStudent);

    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        studentId: targetStudent.id.slice(0, 40),
        moetCode: studentMoet.slice(0, 40),
        studentName: targetStudent.fullName.slice(0, 150),
        team: Number(targetStudent.team) || 1,
        roles: nextRoles,
        assignedTeam,
        updatedAt: serverTimestamp(),
      }
    );
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      studentId: targetStudent.id.slice(0, 40),
      moetCode: studentMoet.slice(0, 40),
      studentName: targetStudent.fullName.slice(0, 150),
      roles: nextRoles,
      assignedTeam,
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    for (const r of nextRoles) {
      const ra = roleAssignments.find((x) => x.roleId === r && x.studentId === targetStudent.id);
      if (ra) {
        await updateDoc(
          doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', r),
          {
            officerUid: account.officerUid,
            nickname: account.nickname,
            updatedAt: serverTimestamp(),
          }
        ).catch(() => {});
      }
    }

    await appendPermissionAuditLog({
      action: 'Liên kết lại tài khoản hiện có (giữ UID)',
      nickname: account.nickname,
      studentCode: targetStudent.code,
      studentName: targetStudent.fullName,
      details: `Liên kết tài khoản ${account.nickname} (UID ${account.officerUid.slice(0, 8)}..., mã cũ ${account.studentCode}) với học sinh ${targetStudent.fullName} (Mã MOET: ${studentMoet || targetStudent.code}).`,
    });
    showToast(`Đã liên kết tài khoản ${account.nickname} với ${targetStudent.fullName} (giữ nguyên UID)!`);
  };

  // GIAI ĐOẠN 2 (chỉ chạy khi GVCN bấm xác nhận trong OfficerReconciliationModal):
  // Chốt giao dịch duy nhất 7 vị trí chính thức vào role_assignments/{roleId} + lưu role_assignment_history + đồng bộ students.roles (KHÔNG đụng rosterOrder, moetCode, team, PII, điểm)
  const handleConfirmOfficialRoleAssignments = async (payload: {
    selections: Record<OfficerRoleId, string>;
    acknowledgedTeamMismatches: Partial<Record<OfficerRoleId, boolean>>;
    revokeStaleAccountIds: string[];
  }) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error(`Chỉ GVCN mới có quyền chốt phân công chính thức ${VALID_CLASS_OFFICER_ROLES.length} vị trí cán bộ lớp.`);
    }

    const validation = validateOfficerReconciliationDraft({
      selections: payload.selections,
      acknowledgedTeamMismatches: payload.acknowledgedTeamMismatches,
      students,
      analyzedAccounts: officerGovernance.analyzedAccounts,
    });
    if (!validation.valid) {
      throw new Error(validation.blockingErrors.join(' '));
    }

    const nowMs = Date.now();
    const actorEmail = (user.email || 'gvcn@local').slice(0, 200);
    const wsRefSegments = ['users', user.uid, 'workspaces', classWorkspaceId] as const;

    // 1. Atomic Firestore transaction bảo đảm mỗi chức vụ chỉ có ĐÚNG 1 role_assignments/{roleId}
    const historyPayloads: Array<Omit<RoleAssignmentHistoryRecord, 'id' | 'createdAt'>> = [];

    await runTransaction(db, async (tx) => {
      const existingByRole = new Map<OfficerRoleId, RoleAssignmentRecord | null>();
      for (const roleId of VALID_CLASS_OFFICER_ROLES) {
        const raRef = doc(db, ...wsRefSegments, 'role_assignments', roleId);
        const snap = await tx.get(raRef);
        existingByRole.set(
          roleId,
          snap.exists()
            ? ({
                ...(snap.data() as Omit<RoleAssignmentRecord, 'id'>),
                id: roleId,
              } satisfies RoleAssignmentRecord)
            : null
        );
      }

      for (const roleId of VALID_CLASS_OFFICER_ROLES) {
        const studentId = payload.selections[roleId];
        const st = students.find((s) => s.id === studentId);
        if (!st) {
          throw new Error(`Không tìm thấy học sinh cho vị trí ${ROLE_ID_TO_LABEL[roleId]}.`);
        }
        const previewRow = validation.previewRows.find((r) => r.roleId === roleId);
        const matchedAcc = previewRow?.matchedAccount?.account || null;
        const matchedAnalyzed = previewRow?.matchedAccount || null;
        const prev = existingByRole.get(roleId) || null;
        const studentMoet = getStudentMoetCode(st);

        let nextStatus: RoleAssignmentRecord['status'] = 'assigned_no_account';
        if (matchedAcc && matchedAnalyzed) {
          if (matchedAnalyzed.securityLockReason) nextStatus = 'locked';
          else if (matchedAcc.active && matchedAnalyzed.liveMembership?.active !== false) nextStatus = 'active';
          else nextStatus = 'has_account_pending_activation';
        }

        const raRef = doc(db, ...wsRefSegments, 'role_assignments', roleId);
        tx.set(raRef, {
          ownerUid: user.uid,
          roleId,
          studentId: st.id.slice(0, 40),
          studentCode: st.code.slice(0, 40),
          moetCode: studentMoet.slice(0, 40),
          studentName: st.fullName.slice(0, 150),
          team: Number(st.team) || 1,
          officerUid: matchedAcc ? matchedAcc.officerUid.slice(0, 128) : '',
          nickname: matchedAcc ? matchedAcc.nickname.slice(0, 40) : '',
          status: nextStatus,
          teamMismatchAcknowledged: Boolean(payload.acknowledgedTeamMismatches[roleId]),
          confirmedByEmail: actorEmail,
          confirmedAtMs: nowMs,
          createdAt: prev?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const changedHolder = !prev || prev.studentId !== st.id;
        if (changedHolder) {
          historyPayloads.push({
            ownerUid: user.uid,
            roleId,
            previousStudentId: (prev?.studentId || '').slice(0, 40),
            previousStudentName: (prev?.studentName || '').slice(0, 150),
            newStudentId: st.id.slice(0, 40),
            newStudentName: st.fullName.slice(0, 150),
            reason: (
              prev
                ? `GVCN rà soát & đồng bộ xử lý phân công trùng (${prev.studentName} → ${st.fullName})`
                : `GVCN xác nhận phân công chính thức vị trí ${ROLE_ID_TO_LABEL[roleId]}`
            ).slice(0, 400),
            changedByEmail: actorEmail,
            changedAtMs: nowMs,
          });
        }
      }
    });

    // 2. Ghi bản ghi lịch sử bất biến (role_assignment_history)
    for (const h of historyPayloads) {
      await addDoc(collection(db, ...wsRefSegments, 'role_assignment_history'), {
        ...h,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }

    // 3. Đồng bộ CHỈ các trường chức vụ (role, secondRole, roles) trên students/{id} — TUYỆT ĐỐI KHÔNG đụng rosterOrder, moetCode, code, team, PII, điểm
    const studentBatch = writeBatch(db);
    let updatedStudentsCount = 0;
    for (const diff of validation.studentRoleDiffs) {
      const legacy = studentRolesToLegacyFields(diff.newRoles);
      const stRef = doc(db, ...wsRefSegments, 'students', diff.student.id);
      studentBatch.update(stRef, {
        role: legacy.role,
        secondRole: legacy.secondRole,
        roles: legacy.roles,
        updatedAt: serverTimestamp(),
      });
      updatedStudentsCount += 1;
    }
    if (updatedStudentsCount > 0) {
      await studentBatch.commit();
    }

    // 4. Cập nhật vai trò trên các tài khoản ĐÚNG HỌC SINH (KHÔNG đổi UID, KHÔNG tự mở tài khoản bị khóa)
    const syncedAccountCodes = new Set<string>();
    for (const row of validation.previewRows) {
      const matched = row.matchedAccount;
      const st = row.selectedStudent;
      if (!matched || !st || syncedAccountCodes.has(matched.account.studentCode)) continue;
      syncedAccountCodes.add(matched.account.studentCode);

      const officialRolesForStudent = validation.rolesByStudentId[st.id] || [];
      if (officialRolesForStudent.length === 0) continue;
      const assignedTeam = getTeamFromOfficerRoles(officialRolesForStudent);
      const studentMoet = getStudentMoetCode(st);
      const allowDirect = officialRolesForStudent.includes('lop_truong')
        ? Boolean(matched.account.allowDirectClassAttendance)
        : false;

      await updateDoc(
        doc(db, ...wsRefSegments, 'officer_accounts', matched.account.studentCode),
        {
          studentId: st.id.slice(0, 40),
          moetCode: studentMoet.slice(0, 40),
          studentName: st.fullName.slice(0, 150),
          team: Number(st.team) || 1,
          roles: officialRolesForStudent,
          assignedTeam,
          allowDirectClassAttendance: allowDirect,
          updatedAt: serverTimestamp(),
        }
      ).catch(() => {});

      await updateDoc(doc(db, 'officer_memberships', matched.account.officerUid), {
        studentId: st.id.slice(0, 40),
        moetCode: studentMoet.slice(0, 40),
        studentName: st.fullName.slice(0, 150),
        roles: officialRolesForStudent,
        assignedTeam,
        allowDirectClassAttendance: allowDirect,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    // 5. Chỉ thu hồi các tài khoản cũ/lệch mà GVCN ĐÃ TÍCH CHỌN rõ ràng
    let revokedStaleCount = 0;
    for (const staleCode of payload.revokeStaleAccountIds) {
      const acc = officerAccounts.find((a) => a.studentCode === staleCode);
      if (!acc) continue;
      await handleRevokeOfficerPosition(
        acc,
        `GVCN xác nhận thu hồi tài khoản cũ không còn giữ chức vụ khi rà soát ${VALID_CLASS_OFFICER_ROLES.length} vị trí`
      );
      revokedStaleCount += 1;
    }

    await appendPermissionAuditLog({
      action: `Chốt phân công chính thức ${VALID_CLASS_OFFICER_ROLES.length} vị trí cán bộ`,
      nickname: `${VALID_CLASS_OFFICER_ROLES.length}-vi-tri`,
      studentCode: classConfig.className || 'class',
      studentName: `${updatedStudentsCount} hồ sơ cập nhật chức vụ`,
      details: `GVCN xác nhận ${VALID_CLASS_OFFICER_ROLES.length} vị trí duy nhất qua giao dịch Firestore (role_assignments), giữ nguyên STT/Mã MOET/Tổ/PII/điểm số. Thu hồi ${revokedStaleCount} tài khoản cũ được chọn.`,
    });

    showToast(
      `Đã chốt chính thức ${VALID_CLASS_OFFICER_ROLES.length}/${VALID_CLASS_OFFICER_ROLES.length} vị trí cán bộ lớp (${updatedStudentsCount} hồ sơ đồng bộ chức vụ, giữ nguyên 100% STT & Mã MOET)!`
    );
  };

  // Kiểm tra 8 bước (client + backend /api/officer/verify-activation + server Firestore read) rồi kích hoạt quyền cho 1 vị trí
  const handleActivateOfficerPosition = async (payload: {
    roleId: OfficerRoleId;
    securityLockVerifiedByGvcn?: boolean;
  }): Promise<{ ok: boolean; message: string }> => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      return { ok: false, message: 'Chỉ GVCN mới có quyền kích hoạt tài khoản cán bộ lớp.' };
    }

    const pos = officerGovernance.positions.find((p) => p.roleId === payload.roleId);
    const assignment = pos?.confirmedAssignment || null;
    const student = pos?.officialStudent || null;
    const analyzedAcc = pos?.officialAccount || null;
    const account = analyzedAcc?.account || null;

    const clientCheck = evaluateEightPointActivationCheck({
      roleId: payload.roleId,
      assignment,
      student,
      account,
      liveMembership: analyzedAcc?.liveMembership || null,
      allStudents: students,
      securityLockVerifiedByGvcn: Boolean(payload.securityLockVerifiedByGvcn),
    });

    if (!clientCheck.eligible || !student || !account || !assignment) {
      return {
        ok: false,
        message: clientCheck.blockingReason || 'Chưa đạt đủ 8 điều kiện kích hoạt quyền.',
      };
    }

    // Xác minh phía backend (Zero-IAM sử dụng Bearer ID token thật của GVCN + Firestore REST)
    const backendVerification = await verifyOfficerActivationOnBackend({
      workspaceId: classWorkspaceId,
      roleId: payload.roleId,
      studentId: student.id,
      accountDocId: account.studentCode,
      officerUid: account.officerUid,
      nicknameId: account.nicknameId,
      securityLockVerifiedByGvcn: Boolean(payload.securityLockVerifiedByGvcn),
    });

    if (!backendVerification.ok || !backendVerification.eligible) {
      return {
        ok: false,
        message:
          backendVerification.blockingReason ||
          'Xác minh máy chủ không đạt điều kiện kích hoạt.',
      };
    }

    // Đọc trực tiếp từ server Firestore để xác nhận officer_memberships/{uid} tồn tại thật
    const liveMemSnap = await getDocFromServer(doc(db, 'officer_memberships', account.officerUid));
    if (!liveMemSnap.exists()) {
      return {
        ok: false,
        message: `Không tìm thấy hồ sơ officer_memberships/${account.officerUid} trên Firestore. Hãy tạo lại hoặc đặt lại mật khẩu cho ${account.nickname}.`,
      };
    }

    // Tổng hợp tất cả vai trò chính thức của học sinh này (hỗ trợ kiêm nhiệm tối đa 2 vị trí)
    const confirmedRolesForStudent = Array.from(
      new Set(
        roleAssignments
          .filter((ra) => ra.studentId === student.id && ra.status !== 'revoked')
          .map((ra) => ra.roleId)
      )
    );
    if (!confirmedRolesForStudent.includes(payload.roleId)) {
      confirmedRolesForStudent.push(payload.roleId);
    }
    const finalRoles = confirmedRolesForStudent.slice(0, 2);
    const assignedTeam = getTeamFromOfficerRoles(finalRoles);
    const studentMoet = getStudentMoetCode(student);
    const allowDirect = finalRoles.includes('lop_truong')
      ? Boolean(account.allowDirectClassAttendance)
      : false;

    await updateDoc(doc(db, 'officer_directory', account.nicknameId), {
      active: true,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'officer_memberships', account.officerUid), {
      active: true,
      permissionStatus: 'active',
      securityLockReason: '',
      studentId: student.id.slice(0, 40),
      moetCode: studentMoet.slice(0, 40),
      studentName: student.fullName.slice(0, 150),
      roles: finalRoles,
      assignedTeam,
      allowDirectClassAttendance: allowDirect,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'officer_accounts', account.studentCode),
      {
        active: true,
        permissionStatus: 'active',
        securityLockReason: '',
        studentId: student.id.slice(0, 40),
        moetCode: studentMoet.slice(0, 40),
        studentName: student.fullName.slice(0, 150),
        team: Number(student.team) || 1,
        roles: finalRoles,
        assignedTeam,
        allowDirectClassAttendance: allowDirect,
        updatedAt: serverTimestamp(),
      }
    );

    for (const r of finalRoles) {
      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'role_assignments', r),
        {
          officerUid: account.officerUid,
          nickname: account.nickname,
          status: 'active',
          updatedAt: serverTimestamp(),
        }
      ).catch(() => {});
    }

    await appendPermissionAuditLog({
      action: 'Kích hoạt quyền cán bộ lớp (đạt 8/8 kiểm tra)',
      nickname: account.nickname,
      studentCode: student.code,
      studentName: student.fullName,
      details: `Kích hoạt quyền ${finalRoles.map((r) => ROLE_ID_TO_LABEL[r]).join(' + ')} cho ${student.fullName} (Mã MOET: ${studentMoet || student.code}) sau khi xác minh client + máy chủ.${
        payload.securityLockVerifiedByGvcn ? ' (GVCN đã xác minh mở khóa bảo mật).' : ''
      }`,
    });

    showToast(`Đã kích hoạt quyền thành công cho ${ROLE_ID_TO_LABEL[payload.roleId]} (${account.nickname})!`);
    return {
      ok: true,
      message: `Đã kích hoạt quyền ${ROLE_ID_TO_LABEL[payload.roleId]} cho ${student.fullName} (${account.nickname}).`,
    };
  };

  // Kích hoạt lần lượt 7 vị trí chính thức (chỉ mở khi đủ 7/7 đã xác nhận và 0 vị trí trùng)
  const handleActivateAllSevenPositions = async (payload: {
    verifiedSecurityLockAccountIds: string[];
  }): Promise<BatchActivationPositionResult[]> => {
    if (
      officerGovernance.confirmedPositionsCount < officerGovernance.totalPositions ||
      officerGovernance.duplicatePositionsCount > 0
    ) {
      throw new Error(
        `Chỉ được kích hoạt ${officerGovernance.totalPositions} vị trí khi đã xác nhận đủ ${officerGovernance.totalPositions}/${officerGovernance.totalPositions} chức vụ chính thức và còn 0 vị trí trùng.`
      );
    }

    const verifiedSet = new Set(payload.verifiedSecurityLockAccountIds);
    const results: BatchActivationPositionResult[] = [];

    for (const pos of officerGovernance.positions) {
      const stName = pos.officialStudent?.fullName || 'Chưa xác định';
      const nick = pos.officialAccount?.account.nickname || '—';

      if (pos.permissionStatus === 'active' && pos.officialAccount?.account.active) {
        results.push({
          roleId: pos.roleId,
          roleLabel: pos.label,
          studentName: stName,
          nickname: nick,
          status: 'already_active',
          message: 'Đã đang hoạt động chuẩn xác.',
        });
        continue;
      }

      const accId = pos.officialAccount?.account.studentCode || '';
      const res = await handleActivateOfficerPosition({
        roleId: pos.roleId,
        securityLockVerifiedByGvcn: verifiedSet.has(accId),
      });
      results.push({
        roleId: pos.roleId,
        roleLabel: pos.label,
        studentName: stName,
        nickname: nick,
        status: res.ok ? 'activated' : 'blocked',
        message: res.message,
      });
    }

    return results;
  };

  const handleOfficerPasswordChanged = async () => {
    if (!user || sessionKind !== 'officer') return;
    if (officerMembership?.mustChangePassword) {
      await updateDoc(doc(db, 'officer_memberships', user.uid), {
        mustChangePassword: false,
        updatedAt: serverTimestamp(),
      });
    }
    showToast('Đã đổi mật khẩu Cán bộ lớp thành công!');
  };

  // Lớp trưởng: ghi phiếu đúng danh tính thật; Preview chỉ mô phỏng tại component.
  const writeMonitorTicket = async (
    type: 'diem_danh'|'ne_nep',
    date: string,
    weekLabel:string,
    category:string,
    description:string,
    direct = false,
    extraFields?: {
      session?: 'Sáng' | 'Chiều';
      totalStudents?: number;
      presentCount?: number;
      excusedCount?: number;
      unexcusedCount?: number;
      lateCount?: number;
      unverifiedCount?: number;
      attendanceDetails?: any[];
    }
  ) => {
    if (!user || !isRealMonitor || !officerMembership) throw new Error('Hãy đăng nhập tài khoản Lớp trưởng thật để gửi phiếu.');
    const live = await getDocFromServer(doc(db,'officer_memberships',user.uid));
    const membership = live.data() as OfficerMembershipRecord | undefined;
    if (!membership?.active || !membership.roles?.includes('lop_truong') || membership.teacherUid!==officerMembership.teacherUid || membership.workspaceId!==officerMembership.workspaceId) throw new Error('Quyền Lớp trưởng không còn hợp lệ.');
    if(direct && !membership.allowDirectClassAttendance) throw new Error('GVCN chưa bật quyền điểm danh trực tiếp.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^Tuần [1-9][0-9]*$/.test(weekLabel)||weekLabel.length>40) throw new Error('Ngày hoặc tuần học không hợp lệ.');
    if(!description.trim()||description.length>2000) throw new Error('Nội dung vượt 2.000 ký tự hoặc trống. Hãy rút gọn ghi chú; không tự cắt dữ liệu học sinh.');
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([user.uid,type,date,weekLabel,category,description]))))).map(b=>b.toString(16).padStart(2,'0')).join('');
    const ref = doc(db,'users',membership.teacherUid,'workspaces',membership.workspaceId,'tickets',`monitor_${hash}`);
    const fields = {
      ownerUid: membership.teacherUid,
      type,
      typeLabel: type === 'diem_danh' ? TICKET_TYPES.diem_danh.label : 'Báo cáo tình hình lớp (Lớp trưởng)',
      studentId: null,
      studentName: `Tập thể lớp ${classConfig.className}`.slice(0, 150),
      category,
      date,
      weekLabel,
      description,
      submittedByRole: 'lop_truong',
      submittedByTitle: `Lớp trưởng (${membership.studentName} - ${membership.nickname})`.slice(0, 100),
      submittedByUid: user.uid,
      status: 'pending',
      version: 1,
      ...(extraFields || {}),
      createdAtMs: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    console.info('MONITOR_REPORT_SUBMIT_START',type);
    try {
      try {await setDoc(ref,fields);} catch(writeError) {
        // ID ổn định: thử lại cùng nội dung không tạo phiếu mới hoặc ghi đè phiếu cũ.
        const existing=await getDocFromServer(ref).catch(()=>null);
        if(!existing?.exists()||existing.data().submittedByUid!==user.uid||existing.data().description!==description||existing.data().category!==category||existing.data().date!==date||existing.data().weekLabel!==weekLabel||existing.data().type!==type) throw writeError;
        throw new Error('Phiếu có nội dung này đã tồn tại. Xem mục Phiếu đã gửi; không gửi trùng.');
      }
      const saved=await getDocFromServer(ref);
      if(!saved.exists()||saved.metadata.fromCache||saved.metadata.hasPendingWrites||saved.data().submittedByUid!==user.uid||saved.data().description!==description)throw new Error('Chưa xác minh được phiếu trên máy chủ. Kiểm tra Phiếu đã gửi trước khi thử lại.');
      console.info('MONITOR_REPORT_SUBMIT_OK',type);
      showToast('Đã gửi phiếu đến Trung tâm kiểm duyệt GVCN!');
    }catch(err){console.error('MONITOR_REPORT_SUBMIT_ERROR',err instanceof Error?err.message:'unknown');throw err;}
  };

function getMonitorAttendanceDraftId(date: string, session: string): string {
  const s = session.toLowerCase().includes('chiều') || session.toLowerCase() === 'pm' ? 'pm' : 'am';
  return `attendance_${date}_${s}`;
}

  const handleSaveMonitorAttendanceDraft = async (date: string, session: string, draftData: any): Promise<boolean> => {
    if (!user || !isRealMonitor || !officerMembership) throw new Error('Hãy đăng nhập tài khoản Lớp trưởng thật để lưu nháp.');
    const live = await getDocFromServer(doc(db,'officer_memberships',user.uid));
    const membership = live.data() as OfficerMembershipRecord | undefined;
    if (!membership?.active || !membership.roles?.includes('lop_truong')) throw new Error('Quyền Lớp trưởng không hợp lệ.');
    const draftId = getMonitorAttendanceDraftId(date, session);
    console.info('[MONITOR_DRAFT_SAVE_START]', draftId);
    try {
      const ref = doc(db, 'users', membership.teacherUid, 'workspaces', membership.workspaceId, 'monitor_attendance_drafts', draftId);
      const existingSnap = await getDocFromServer(ref).catch(() => null);
      if (existingSnap?.exists()) {
        await updateDoc(ref, {
          draftData,
          date,
          session,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerUid: membership.teacherUid,
          date,
          session,
          draftData,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      console.info('[MONITOR_DRAFT_WRITE_OK]', draftId);
      const saved = await getDocFromServer(ref);
      if (!saved.exists() || saved.metadata.fromCache) throw new Error('Chưa xác minh được bản nháp trên máy chủ.');
      console.info('[MONITOR_DRAFT_SERVER_VERIFY]', draftId);
      showToast('Đã lưu nháp điểm danh lên máy chủ thành công!');
      return true;
    } catch (err) {
      console.error('[MONITOR_DRAFT_ERROR]', err instanceof Error ? err.message : 'unknown');
      throw err;
    }
  };

  const handleRestoreMonitorAttendanceDraft = async (date: string, session: string): Promise<any> => {
    if (!user || !isRealMonitor || !officerMembership) throw new Error('Hãy đăng nhập tài khoản Lớp trưởng thật để khôi phục nháp.');
    const draftId = getMonitorAttendanceDraftId(date, session);
    try {
      const ref = doc(db, 'users', officerMembership.teacherUid, 'workspaces', officerMembership.workspaceId, 'monitor_attendance_drafts', draftId);
      const snap = await getDocFromServer(ref);
      if (!snap.exists()) {
        return null;
      }
      console.info('[MONITOR_DRAFT_RESTORE_OK]', draftId);
      showToast('Đã khôi phục bản nháp điểm danh từ máy chủ!');
      const data = snap.data();
      const serverTime = data.updatedAt?.toDate ? data.updatedAt.toDate().toLocaleTimeString('vi-VN') : (data.createdAt?.toDate ? data.createdAt.toDate().toLocaleTimeString('vi-VN') : null);
      return { draftData: data.draftData, serverTime };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('Missing or insufficient') || msg.includes('permissions')) {
        throw new Error('Lỗi phân quyền: Không có quyền truy cập bản nháp trên máy chủ.');
      }
      if (msg.includes('network') || msg.includes('offline') || msg.includes('unavailable')) {
        throw new Error('Lỗi kết nối mạng: Không thể kết nối tới máy chủ Firestore.');
      }
      throw err;
    }
  };

  const handleDeleteMonitorAttendanceDraft = async (date: string, session: string): Promise<boolean> => {
    if (!user || !isRealMonitor || !officerMembership) throw new Error('Hãy đăng nhập tài khoản Lớp trưởng thật để xóa nháp.');
    const draftId = getMonitorAttendanceDraftId(date, session);
    try {
      const ref = doc(db, 'users', officerMembership.teacherUid, 'workspaces', officerMembership.workspaceId, 'monitor_attendance_drafts', draftId);
      await deleteDoc(ref);
      console.info('[MONITOR_DRAFT_DELETE_OK]', draftId);
      showToast('Đã xóa bản nháp điểm danh trên máy chủ!');
      return true;
    } catch (err) {
      console.error('[MONITOR_DRAFT_DELETE_ERROR]', err);
      throw err;
    }
  };

  const handleSubmitMonitorAttendanceSummary = async (payload: MonitorAttendancePayload) => {
    const counts=[payload.presentCount,payload.excusedCount,payload.unexcusedCount,payload.lateCount,payload.unverifiedCount,payload.unknownCount];
    if(counts.some(n=>!Number.isInteger(n)||n<0)||payload.totalStudents!==students.length||payload.lateCount>payload.presentCount||payload.presentCount+payload.excusedCount+payload.unexcusedCount+payload.unverifiedCount+payload.unknownCount!==payload.totalStudents||payload.unknownCount===payload.totalStudents)throw new Error('Số liệu chuyên cần không khớp sĩ số.');
    const description=[`Buổi ${payload.session} — Có mặt (gồm đi muộn): ${payload.presentCount}/${payload.totalStudents}`,`Vắng CP: ${payload.excusedCount}`,`Vắng KP: ${payload.unexcusedCount}`,`Đi muộn: ${payload.lateCount}`,`Vắng chưa xác minh: ${payload.unverifiedCount}`,`Chưa ghi nhận: ${payload.unknownCount}`,payload.details,payload.issuesForTeacher].filter(Boolean).join(' | ');
    await writeMonitorTicket('diem_danh',payload.date,payload.weekLabel,`${payload.direct?'Điểm danh nhanh':'Báo cáo tổng hợp chuyên cần'} (${payload.session})${payload.unknownCount?' – Tạm thời':''}`,description,payload.direct, {
      session: payload.session,
      totalStudents: payload.totalStudents,
      presentCount: payload.presentCount,
      excusedCount: payload.excusedCount,
      unexcusedCount: payload.unexcusedCount,
      lateCount: payload.lateCount,
      unverifiedCount: payload.unverifiedCount,
      attendanceDetails: payload.attendanceDetails || [],
    });
  };
  const handleSubmitMonitorClassReport = async (payload: {date:string;weekLabel:string;generalSituation:string;studyAndDiscipline:string;upcomingTasks:string;positiveHighlights:string;teacherSupportProposals:string}) => {
    if(!payload.generalSituation.trim())throw new Error('Nhập tình hình chung.');
    const sections=[`1. Tình hình chung: ${payload.generalSituation}`,payload.studyAndDiscipline&&`2. Học tập & nề nếp: ${payload.studyAndDiscipline}`,payload.upcomingTasks&&`3. Công việc: ${payload.upcomingTasks}`,payload.positiveHighlights&&`4. Việc tích cực: ${payload.positiveHighlights}`,payload.teacherSupportProposals&&`5. Đề xuất GVCN: ${payload.teacherSupportProposals}`].filter(Boolean);
    await writeMonitorTicket('ne_nep',payload.date,payload.weekLabel.trim(),`Báo cáo tình hình lớp (${payload.weekLabel.trim()})`,sections.join('\n'));
  };

  const handleProposeVerification = async (ticketId: string, verificationData: { status: 'cp' | 'kp' | 'pending'; note: string }) => {
    if (!user || !isRealMonitor || !officerMembership) throw new Error('Hãy đăng nhập tài khoản Lớp trưởng thật để gửi đề xuất xác minh.');
    const live = await getDocFromServer(doc(db,'officer_memberships',user.uid));
    const membership = live.data() as OfficerMembershipRecord | undefined;
    if (!membership?.active || !membership.roles?.includes('lop_truong') || membership.teacherUid!==officerMembership.teacherUid || membership.workspaceId!==officerMembership.workspaceId) throw new Error('Quyền Lớp trưởng không còn hợp lệ.');
    const ticketRef = doc(db, 'users', membership.teacherUid, 'workspaces', membership.workspaceId, 'tickets', ticketId);
    await updateDoc(ticketRef, {
      verificationProposal: {
        status: verificationData.status,
        note: verificationData.note,
        proposedByUid: user.uid,
        proposedByTitle: `Lớp trưởng (${membership.studentName})`,
        proposedAtMs: Date.now(),
      },
      updatedAt: serverTimestamp(),
    });
    showToast('Đã gửi đề xuất xác minh đến GVCN thành công.');
  };

  // Cán bộ lớp chỉnh sửa & gửi lại phiếu đang ở trạng thái GVCN yêu cầu sửa (needs_revision -> pending)
  const handleResubmitRevisedTicket = async (
    ticket: TicketRecord,
    updates: { category: string; date: string; description: string }
  ) => {
    if (!user || sessionKind !== 'officer' || !officerMembership?.active) {
      throw new Error('Phiên đăng nhập Cán bộ lớp không hợp lệ.');
    }
    if (ticket.submittedByUid !== user.uid || ticket.status !== 'needs_revision') {
      throw new Error('Chỉ được chỉnh sửa phiếu do chính bạn gửi khi GVCN yêu cầu bổ sung.');
    }
    const ticketRef = doc(
      db,
      'users',
      officerMembership.teacherUid,
      'workspaces',
      officerMembership.workspaceId,
      'tickets',
      ticket.id
    );
    await updateDoc(ticketRef, {
      category: updates.category.slice(0, 150),
      date: updates.date.slice(0, 30),
      description: updates.description.slice(0, 2000),
      status: 'pending',
      version: (Number(ticket.version) || 1) + 1,
      updatedAt: serverTimestamp(),
    });
    showToast('Đã cập nhật nội dung bổ sung và gửi lại phiếu cho GVCN duyệt!');
  };

  const bulkImportAnalysis = useMemo(
    () => reconcileStudentImportRows(bulkParsedRows, students, studentPiiMap, bulkResolutions),
    [bulkParsedRows, students, studentPiiMap, bulkResolutions]
  );

  const bulkColumnMappingWarnings = useMemo(
    () => detectColumnMappingWarnings(bulkDataRows, bulkColumnMapping, bulkHeaders),
    [bulkDataRows, bulkColumnMapping, bulkHeaders]
  );

  const applyBulkMatrix = (matrix: string[][]) => {
    const detected = detectStudentHeaderAndMapping(matrix);
    setBulkHeaderRowIndex(detected.headerRowIndex);
    setBulkHeaders(detected.headers);
    setBulkDataRows(detected.dataRows);
    setBulkColumnMapping(detected.mapping);
    setBulkResolutions({});
    const parsed = buildParsedStudentRows(detected.dataRows, detected.mapping, detected.headerRowIndex);
    setBulkParsedRows(parsed);
  };

  const handleBulkTextChange = (text: string) => {
    setBulkStudentText(text);
    setBulkWorkbook(null);
    setBulkFileName('');
    setBulkSheetNames([]);
    setBulkSelectedSheet('');
    const matrix = parseDelimitedTextToMatrix(text);
    if (matrix.length === 0) {
      setBulkHeaders([]);
      setBulkDataRows([]);
      setBulkParsedRows([]);
      setBulkResolutions({});
      return;
    }
    applyBulkMatrix(matrix);
  };

  const handleSelectBulkSheet = (sheetName: string) => {
    if (!bulkWorkbook) return;
    setBulkSelectedSheet(sheetName);
    const matrix = extractSheetMatrix(bulkWorkbook, sheetName);
    const textView = matrix.map((r) => r.join('\t')).join('\n');
    setBulkStudentText(textView);
    applyBulkMatrix(matrix);
  };

  const handleChangeBulkMapping = (field: StudentExcelColumnKey, colIndex: number) => {
    const nextMapping: StudentColumnMapping = { ...bulkColumnMapping, [field]: colIndex };
    setBulkColumnMapping(nextMapping);
    const parsed = buildParsedStudentRows(bulkDataRows, nextMapping, bulkHeaderRowIndex);
    setBulkParsedRows(parsed);
  };

  const handleReconcileBulkAgain = () => {
    if (bulkDataRows.length === 0) return;
    const parsed = buildParsedStudentRows(bulkDataRows, bulkColumnMapping, bulkHeaderRowIndex);
    setBulkParsedRows(parsed);
    showToast(`Đã đối chiếu lại ${parsed.length} dòng học sinh theo cấu hình cột hiện tại.`);
  };

  const handleToggleAllRoleProposals = (apply: boolean) => {
    setBulkParsedRows((prev) =>
      prev.map((row) => ({
        ...row,
        applyRoleProposal: row.proposedRoles.length > 0 ? apply : false,
        roleProposalOverride: row.proposedRoles.length > 0 ? apply : undefined,
      }))
    );
  };

  const handleToggleRowRoleProposal = (excelRowNumber: number, apply: boolean) => {
    setBulkParsedRows((prev) =>
      prev.map((row) =>
        row.excelRowNumber === excelRowNumber
          ? { ...row, applyRoleProposal: apply, roleProposalOverride: apply }
          : row
      )
    );
  };

  const handleUpdateRowTeam = (excelRowNumber: number, team: number) => {
    setBulkParsedRows((prev) =>
      prev.map((row) => {
        if (row.excelRowNumber !== excelRowNumber) return row;
        const normalizedTeam = team >= 1 && team <= 4 ? team : 0;
        const nextErrors = row.errors.filter((e) => !e.startsWith('Tổ không hợp lệ'));
        const reparsedRole = parseExcelStudentRoles(row.roleRaw, normalizedTeam);
        const nonTeamRoleWarnings = row.warnings.filter(
          (w) =>
            !w.includes('Chưa phân tổ') &&
            !w.includes('Chức vụ') &&
            !w.includes('Không xác định được số Tổ') &&
            !w.includes('Tổ trưởng') &&
            !w.includes('Ô chức vụ')
        );
        const teamWarnings =
          normalizedTeam === 0
            ? ['Chưa phân tổ (vẫn được nhập, có thể phân tổ sau)']
            : [];
        const nextWarnings = [...nonTeamRoleWarnings, ...teamWarnings, ...reparsedRole.warnings];
        return {
          ...row,
          team: normalizedTeam,
          hasUnassignedTeamWarning: normalizedTeam === 0,
          errors: nextErrors,
          warnings: nextWarnings,
          proposedRoles: reparsedRole.proposedRoles,
          proposedRoleId: reparsedRole.proposedRoleId,
          proposedRoleLabel: reparsedRole.proposedRoleLabel,
          hasAmbiguousRole: reparsedRole.hasAmbiguousValue,
          applyRoleProposal:
            row.roleProposalOverride !== undefined
              ? row.roleProposalOverride
              : reparsedRole.proposedRoles.length > 0 && !reparsedRole.hasAmbiguousValue,
        };
      })
    );
  };

  const handleSetRowResolution = (excelRowNumber: number, action: LegacyResolutionAction) => {
    setBulkResolutions((prev) => ({
      ...prev,
      [excelRowNumber]: action,
    }));
  };

  const handleBulkExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xls') || lower.endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const { workbook, sheetNames, selectedSheet, matrix } = readStudentWorkbook(buffer);
        setBulkWorkbook(workbook);
        setBulkFileName(file.name);
        setBulkSheetNames(sheetNames);
        setBulkSelectedSheet(selectedSheet);
        setBulkStudentText(matrix.map((r) => r.join('\t')).join('\n'));
        applyBulkMatrix(matrix);
        showToast(
          `Đã đọc sheet "${selectedSheet}" từ tệp "${file.name}". Vui lòng đối chiếu trước khi xác nhận!`
        );
      } else {
        const text = await file.text();
        setBulkWorkbook(null);
        setBulkFileName(file.name);
        setBulkSheetNames([]);
        setBulkSelectedSheet('');
        setBulkStudentText(text);
        const matrix = parseDelimitedTextToMatrix(text);
        applyBulkMatrix(matrix);
        showToast(`Đã đọc tệp "${file.name}". Vui lòng kiểm tra bản đối chiếu!`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không đọc được tệp.';
      showToast('Lỗi đọc tệp danh sách học sinh: ' + msg, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveBulkStudents = async () => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      showToast('Chỉ Giáo viên chủ nhiệm của lớp mới được phép nhập danh sách học sinh.', 'error');
      return;
    }
    if (bulkImportAnalysis.summary.blockingErrorCount > 0) {
      showToast('Vẫn còn lỗi nghiêm trọng cần xử lý trước khi xác nhận nhập.', 'error');
      return;
    }

    const itemsToProcess = bulkImportAnalysis.items.filter((i) => i.resolution.type !== 'skip');
    if (itemsToProcess.length === 0) {
      showToast('Chưa có học sinh nào được chọn để nhập.', 'error');
      return;
    }

    setIsSavingBulkStudents(true);
    let createdCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;

    try {
      for (const item of itemsToProcess) {
        const targetCode = item.matchedExisting ? item.matchedExisting.id : item.moetCode;
        if (!targetCode) continue;

        const stRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students', targetCode);
        const piiRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'student_pii', targetCode);

        // Chức vụ chuẩn sau đối chiếu: ô trống trong Excel tuyệt đối không xóa chức vụ đã có, và không tự cấp tài khoản đăng nhập
        const roleFields = studentRolesToLegacyFields(item.finalRolesToSave);
        const parsedStt = parsePositiveIntStt(item.stt);
        const normalizedTeam = Number(item.team) >= 1 && Number(item.team) <= 4 ? Number(item.team) : 0;

        // Tuyệt đối không lưu chuỗi giữ chỗ ("Không có", "Chưa có", "N/A") làm tên phụ huynh thật
        const incomingParentName = isMissingPlaceholderValue(item.parentName) ? '' : item.parentName.trim();
        const incomingParentPhone = isMissingPlaceholderValue(item.parentPhone) ? '' : item.parentPhone.trim();

        const stSnap = await getDoc(stRef);
        if (stSnap.exists()) {
          const oldData = stSnap.data() as StudentRecord;
          const oldRoles = getStudentRoles(oldData);
          if (item.status === 'matched') {
            unchangedCount++;
          } else {
            updatedCount++;
          }
          // Giữ nguyên Tổ cũ nếu file nhập lại không có cột Tổ (normalizedTeam === 0) nhưng hồ sơ cũ đã phân tổ
          const teamToSave =
            normalizedTeam >= 1 && normalizedTeam <= 4
              ? normalizedTeam
              : Number(oldData.team) >= 1 && Number(oldData.team) <= 4
                ? Number(oldData.team)
                : 0;

          await updateDoc(stRef, {
            moetCode: item.moetCode,
            fullName: item.fullName,
            gender: item.gender,
            dob: item.dob || oldData.dob || '',
            team: teamToSave,
            role: roleFields.role,
            secondRole: roleFields.secondRole,
            roles: roleFields.roles,
            note: item.matchedExisting?.note || oldData.note || '',
            ...(parsedStt !== null ? { rosterOrder: parsedStt } : {}),
            updatedAt: serverTimestamp(),
          });
          if (!areRoleListsEqual(oldRoles, roleFields.roles)) {
            await appendPermissionAuditLog({
              action: 'Đối chiếu chức vụ từ Excel',
              nickname: 'excel-import',
              studentCode: targetCode,
              studentName: item.fullName,
              details: `Cập nhật chức vụ trong lớp từ "${formatStudentRolesLabel(oldRoles)}" thành "${formatStudentRolesLabel(roleFields.roles)}" (tài khoản đăng nhập không tự động thay đổi).`,
            }).catch(() => {});
          }
        } else {
          createdCount++;
          const initialRosterOrder = parsedStt !== null ? parsedStt : item.rowIndex + 1;
          await setDoc(stRef, {
            ownerUid: user.uid,
            code: targetCode,
            moetCode: item.moetCode,
            fullName: item.fullName,
            gender: item.gender,
            dob: item.dob,
            team: normalizedTeam,
            role: roleFields.role,
            secondRole: roleFields.secondRole,
            roles: roleFields.roles,
            note: '',
            meritPoints: 100,
            attendancePresent: 0,
            attendanceAbsent: 0,
            rosterOrder: initialRosterOrder,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (roleFields.roles.length > 0) {
            await appendPermissionAuditLog({
              action: 'Nhập chức vụ học sinh từ Excel',
              nickname: 'excel-import',
              studentCode: targetCode,
              studentName: item.fullName,
              details: `Ghi nhận chức vụ trong lớp từ file Excel: ${formatStudentRolesLabel(roleFields.roles)} (chưa tự tạo tài khoản đăng nhập).`,
            }).catch(() => {});
          }
        }

        // Bảo vệ thông tin phụ huynh đã lưu trước đó: nếu file nhập lại không có tên/SĐT PH thì KHÔNG ghi đè xóa dữ liệu đã có
        const piiSnap = await getDoc(piiRef);
        if (piiSnap.exists()) {
          const existingPii = piiSnap.data() as { parentName?: string; parentPhone?: string };
          const existingCleanName = isMissingPlaceholderValue(existingPii.parentName || '')
            ? ''
            : String(existingPii.parentName || '').trim();
          const existingCleanPhone = isMissingPlaceholderValue(existingPii.parentPhone || '')
            ? ''
            : String(existingPii.parentPhone || '').trim();
          await updateDoc(piiRef, {
            parentName: incomingParentName || existingCleanName,
            parentPhone: incomingParentPhone || existingCleanPhone,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(piiRef, {
            ownerUid: user.uid,
            studentCode: targetCode,
            parentName: incomingParentName,
            parentPhone: incomingParentPhone,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      showToast(
        `Đã xác nhận nhập ${itemsToProcess.length} học sinh vào lớp ${classConfig.className} (${createdCount} mới, ${updatedCount} cập nhật, ${unchangedCount} trùng khớp).`
      );
      setShowBulkStudentModal(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/students`);
    } finally {
      setIsSavingBulkStudents(false);
    }
  };

  // Cập nhật an toàn DUY NHẤT trường rosterOrder theo STT Excel (khớp 100% theo Mã MOET, không tạo/xóa HS)
  const handleApplyRosterOrderFromExcel = async (
    analysis: RosterOrderReconciliationAnalysis,
    fileName: string
  ): Promise<boolean> => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      throw new Error('Chỉ Giáo viên chủ nhiệm của lớp mới được phép cập nhật STT học sinh.');
    }
    if (
      !analysis.canConfirmApply ||
      analysis.expectedClassSize === 0 ||
      analysis.matchedUniqueCount !== students.length ||
      analysis.rows.length !== students.length
    ) {
      throw new Error(
        'Bảng đối chiếu STT chưa đạt điều kiện khớp 100% theo Mã MOET cho toàn bộ học sinh trong lớp.'
      );
    }

    const currentStudentIdSet = new Set(students.map((s) => s.id));
    const seenTargetIds = new Set<string>();
    const validatedRows: Array<{
      studentId: string;
      moetCode: string;
      fullName: string;
      oldRosterOrder: number | null;
      newRosterOrder: number;
    }> = [];

    for (const row of analysis.rows) {
      if (
        !row.matchedStudent ||
        row.newRosterOrder === null ||
        !Number.isInteger(row.newRosterOrder) ||
        row.newRosterOrder < 1 ||
        row.newRosterOrder > students.length
      ) {
        throw new Error(`Dòng ${row.excelRowNumber} có dữ liệu STT hoặc liên kết học sinh không hợp lệ.`);
      }
      if (!currentStudentIdSet.has(row.matchedStudent.id) || seenTargetIds.has(row.matchedStudent.id)) {
        throw new Error(`Phát hiện bất đồng bộ studentId (${row.matchedStudent.id}) trước khi ghi.`);
      }
      seenTargetIds.add(row.matchedStudent.id);
      validatedRows.push({
        studentId: row.matchedStudent.id,
        moetCode: row.moetCode,
        fullName: row.matchedStudent.fullName || row.excelFullName,
        oldRosterOrder: row.currentRosterOrder,
        newRosterOrder: row.newRosterOrder,
      });
    }

    if (seenTargetIds.size !== students.length) {
      throw new Error(
        `Số lượng học sinh đối chiếu (${seenTargetIds.size}) không khớp sĩ số lớp hiện tại (${students.length}).`
      );
    }

    const changedRows = validatedRows.filter((r) => r.oldRosterOrder !== r.newRosterOrder);
    if (changedRows.length === 0) {
      showToast(
        `Thứ tự STT hiện tại của ${students.length} học sinh đã khớp 100% với file Excel — không cần ghi lại.`
      );
      return true;
    }

    setIsApplyingRosterOrder(true);
    try {
      // Ghi nguyên tử bằng writeBatch + batch.update (TUYỆT ĐỐI không dùng setDoc, không sửa bất kỳ trường nào khác)
      const CHUNK_SIZE = 400;
      for (let i = 0; i < changedRows.length; i += CHUNK_SIZE) {
        const chunk = changedRows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const stRef = doc(
            db,
            'users',
            user.uid,
            'workspaces',
            classWorkspaceId,
            'students',
            item.studentId
          );
          batch.update(stRef, {
            rosterOrder: item.newRosterOrder,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      // Xác minh trực tiếp từ Cloud Firestore server sau khi commit — không bao giờ báo thành công nếu lệch dữ liệu
      const studentsColRef = collection(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'students'
      );
      const verifySnap = await getDocsFromServer(studentsColRef);
      if (verifySnap.size !== students.length) {
        throw new Error(
          `Xác minh sau khi lưu phát hiện sĩ số trên máy chủ (${verifySnap.size}) khác sĩ số ban đầu (${students.length}).`
        );
      }

      const serverMap = new Map<string, StudentRecord>();
      verifySnap.docs.forEach((d) => {
        serverMap.set(d.id, {
          id: d.id,
          ...(d.data() as Omit<StudentRecord, 'id'>),
        });
      });

      const mismatchedIds: string[] = [];
      for (const expected of validatedRows) {
        const saved = serverMap.get(expected.studentId);
        if (!saved || Number(saved.rosterOrder) !== expected.newRosterOrder) {
          mismatchedIds.push(expected.moetCode || expected.studentId);
        }
      }
      if (mismatchedIds.length > 0) {
        throw new Error(
          `Xác minh trên Firestore sau khi ghi thất bại tại ${mismatchedIds.length} học sinh (${mismatchedIds.slice(0, 5).join(', ')}). Vui lòng thử lại.`
        );
      }

      const verifiedList = Array.from(serverMap.values()).sort(compareStudentsByRosterOrder);
      setStudents(verifiedList);

      // Ghi nhật ký thay đổi (thời gian, tài khoản GVCN, tổng quan & chi tiết STT cũ -> STT mới)
      const nowStr = new Date().toLocaleString('vi-VN');
      const actorLabel = user.email || user.uid;
      await appendPermissionAuditLog({
        action: 'Cập nhật STT theo Excel',
        nickname: 'roster-order',
        studentCode: 'ALL',
        studentName: `Lớp ${classConfig.className} (${students.length} HS)`,
        details: `GVCN ${actorLabel} cập nhật thành công STT (rosterOrder) cho ${changedRows.length}/${students.length} HS lúc ${nowStr} từ tệp "${fileName || 'Excel'}". Đã xác minh trực tiếp trên Firestore (0 tạo mới, 0 xóa, giữ nguyên toàn bộ hồ sơ).`,
      });

      // Lưu chi tiết từng học sinh thay đổi (STT cũ -> STT mới) thành từng nhóm nhỏ <= 590 ký tự
      const LOG_CHUNK = 12;
      for (let i = 0; i < changedRows.length; i += LOG_CHUNK) {
        const slice = changedRows.slice(i, i + LOG_CHUNK);
        const mappingText = slice
          .map(
            (r) =>
              `${r.moetCode}: ${r.oldRosterOrder === null ? '—' : r.oldRosterOrder}→${r.newRosterOrder}`
          )
          .join('; ');
        await appendPermissionAuditLog({
          action: 'Chi tiết cập nhật STT Excel',
          nickname: 'roster-order',
          studentCode: `${i + 1}-${i + slice.length}`,
          studentName: `Nhóm ${Math.floor(i / LOG_CHUNK) + 1} (${slice.length} HS)`,
          details: `STT cũ→mới: ${mappingText}`.slice(0, 595),
        });
      }

      showToast(
        `Đã cập nhật & xác minh thành công STT theo Excel cho ${changedRows.length}/${students.length} học sinh (giữ nguyên toàn bộ ${students.length} hồ sơ).`
      );
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật STT học sinh lên Firestore. Vui lòng kiểm tra kết nối và quyền GVCN.';
      showToast('Lỗi cập nhật STT theo Excel: ' + msg, 'error');
      throw err instanceof Error ? err : new Error(msg);
    } finally {
      setIsApplyingRosterOrder(false);
    }
  };

  // ============================================================================
  // PHÂN HỆ THI ĐUA TÍCH LŨY ĐIỂM LINH HOẠT 360 — HANDLERS
  // ============================================================================
  const appendFlexibleAuditLog = async (params: {
    action: string;
    targetType: 'record' | 'config' | 'week' | 'team_transfer';
    targetId: string;
    studentId?: string;
    weekId?: string;
    summary: string;
    reason?: string;
    before?: unknown;
    after?: unknown;
  }) => {
    if (!user || isRealOfficer) return;
    const logId = `flog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const nowMs = Date.now();
    await setDoc(
      doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_audit_logs', logId),
      {
        ownerUid: user.uid,
        workspaceId: classWorkspaceId,
        action: params.action.slice(0, 120),
        targetType: params.targetType,
        targetId: params.targetId.slice(0, 128),
        studentId: String(params.studentId || '').slice(0, 60),
        weekId: String(params.weekId || '').slice(0, 40),
        summary: params.summary.slice(0, 600),
        reason: String(params.reason || '').slice(0, 600),
        beforeJson: JSON.stringify(params.before ?? {}).slice(0, 3000),
        afterJson: JSON.stringify(params.after ?? {}).slice(0, 3000),
        actorUid: user.uid,
        actorEmail: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
        timestampMs: nowMs,
        createdAt: serverTimestamp(),
      }
    ).catch((err) =>
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/flexible_emulation_audit_logs/${logId}`
      )
    );
  };

  const isFlexibleWeekLocked = (weekNumber: number): boolean => {
    const wk = parseWeekNumber(weekNumber);
    return flexibleWeekSnapshots.some(
      (s) => parseWeekNumber(s.weekNumber || s.id) === wk && s.status === 'locked'
    );
  };

  const handleSaveFlexibleConfig = async (nextConfig: FlexibleEmulationConfig, reason: string) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId) {
      showToast('Chỉ GVCN mới được phép cập nhật quy chế thi đua.', 'error');
      return;
    }
    if (flexibleConfig.ownerUid !== user.uid || flexibleConfig.workspaceId !== classWorkspaceId ||
        !Number.isSafeInteger(flexibleConfig.version) || flexibleConfig.version < 1 || flexibleConfig.version >= 100000 ||
        nextConfig.version !== flexibleConfig.version || nextConfig.updatedAtMs !== flexibleConfig.updatedAtMs ||
        (nextConfig.emulationMethod !== 'abc' && nextConfig.emulationMethod !== 'flexible_points')) {
      showToast('Quy chế không hợp lệ hoặc bản nháp đã cũ; hãy tải lại trước khi lưu.', 'error');
      return;
    }
    const nextVersion = flexibleConfig.version + 1;
    const nowMs = Date.now();
    const cleanPayload = {
      ownerUid: user.uid,
      workspaceId: classWorkspaceId,
      emulationMethod: nextConfig.emulationMethod,
      version: nextVersion,
      effectiveFromWeek: parseWeekNumber(nextConfig.effectiveFromWeek || 1),
      effectiveDate: String(nextConfig.effectiveDate || new Date().toISOString().split('T')[0]).slice(0, 30),
      updatedBy: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
      updatedAtMs: nowMs,
      basePoints: Math.max(0, Number(nextConfig.basePoints) || 0),
      commonViolationPoints: Math.max(0, Number(nextConfig.commonViolationPoints) || 0),
      speakingPoints: Math.max(0, Number(nextConfig.speakingPoints) || 0),
      rankingMode: nextConfig.rankingMode === 'total' ? 'total' : 'average',
      allowExceedBase: Boolean(nextConfig.allowExceedBase),
      allowNegative: Boolean(nextConfig.allowNegative),
      commonViolationRequiresApproval: Boolean(nextConfig.commonViolationRequiresApproval),
      speakingRequiresApproval: Boolean(nextConfig.speakingRequiresApproval),
      excusedAbsenceRequiresApproval: nextConfig.excusedAbsenceRequiresApproval !== false,
      semester1EndWeek: Math.max(1, Math.min(34, Number(nextConfig.semester1EndWeek) || 18)),
      commonViolations: (nextConfig.commonViolations || []).slice(0, 60),
      specialViolations: (nextConfig.specialViolations || []).slice(0, 60),
      neutralCriteria: (
        nextConfig.neutralCriteria && nextConfig.neutralCriteria.length > 0
          ? nextConfig.neutralCriteria
          : DEFAULT_NEUTRAL_CRITERIA
      )
        .slice(0, 20)
        .map((n) => ({ ...n, points: 0 as const })),
      otherBonusCatalog: (nextConfig.otherBonusCatalog || []).slice(0, 40),
    };

    try {
      const currentRef = doc(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'flexible_emulation_config',
        'current'
      );
      const versionRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config', `v_${nextVersion}`);
      const auditRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_audit_logs', `flog_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
      // Read a server-confirmed history before initial creation. Do not recreate current over orphaned history.
      const liveHistory = await getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config'));
      if (!isVerifiedPreviewSnapshot(liveHistory.metadata)) throw new Error('Chưa xác minh được lịch sử quy chế trên máy chủ.');
      const liveCurrent = liveHistory.docs.find(d => d.id === 'current');
      if (!liveCurrent && liveHistory.docs.length > 0) throw new Error('Thiếu bản quy chế hiện tại nhưng còn lịch sử; cần đối chiếu trước khi lưu.');
      if (liveHistory.docs.some(d => d.id !== 'current' && Number(d.data().version) > flexibleConfig.version)) throw new Error('Lịch sử có phiên bản mới hơn bản hiện tại; cần đối chiếu trước khi lưu.');
      await runTransaction(db, async tx => {
        const [existingCurrent, existingVersion] = await Promise.all([tx.get(currentRef), tx.get(versionRef)]);
        if (existingVersion.exists()) throw new Error(`Quy chế v${nextVersion} đã tồn tại; không ghi đè lịch sử.`);
        if (existingCurrent.exists()) {
          const raw = existingCurrent.data();
          if (!liveCurrent || stableSnapshot(raw) !== stableSnapshot(liveCurrent.data()) ||
              raw.ownerUid !== user.uid || raw.workspaceId !== classWorkspaceId ||
              raw.version !== flexibleConfig.version || raw.updatedAtMs !== flexibleConfig.updatedAtMs) {
            throw new Error('Quy chế đã thay đổi; hãy tải lại trước khi lưu.');
          }
          tx.update(currentRef, {...cleanPayload, updatedAt: serverTimestamp()});
        } else {
          if (liveCurrent || flexibleConfig.id === 'current' || flexibleConfig.version !== 1) throw new Error('Quy chế hiện tại không còn khớp; không tự tạo lại.');
          tx.set(currentRef, {...cleanPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp()});
        }
        tx.set(versionRef, {...cleanPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp()});
        tx.set(auditRef, {
          ownerUid: user.uid, workspaceId: classWorkspaceId,
          action: 'Cập nhật quy chế Thi đua linh hoạt 360', targetType: 'config', targetId: `v_${nextVersion}`,
          studentId: '', weekId: buildWeekId(cleanPayload.effectiveFromWeek),
          summary: `Lưu quy chế v${nextVersion} (Điểm nền ${cleanPayload.basePoints}đ, VP thường -${cleanPayload.commonViolationPoints}đ, Phát biểu +${cleanPayload.speakingPoints}đ, áp dụng từ Tuần ${cleanPayload.effectiveFromWeek}).`.slice(0, 600),
          reason: String(reason || '').slice(0, 600),
          beforeJson: JSON.stringify({version: flexibleConfig.version, emulationMethod: flexibleConfig.emulationMethod}),
          afterJson: JSON.stringify({version: nextVersion, emulationMethod: cleanPayload.emulationMethod}),
          actorUid: user.uid, actorEmail: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
          timestampMs: nowMs, createdAt: serverTimestamp(),
        });
      });
      const savedMsg = cleanPayload.emulationMethod === 'abc'
        ? `Đã lưu phương thức Thi đua xếp loại A, B, C (phiên bản v${nextVersion})!`
        : `Đã lưu quy chế Thi đua linh hoạt 360 (phiên bản v${nextVersion})!`;
      showToast(savedMsg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không lưu được quy chế. Hãy kiểm tra lại kết nối.', 'error');
      console.warn('FLEX_CONFIG_TRANSACTION_ERROR', err);
    }
  };

  // TD-FAST-02B.1A: check existing candidates before either approval path.
  // A future server-enforced approval lock is still needed for direct-write bypasses.
  const getFlexibleDuplicateCandidates = async (record: FlexibleEmulationRecord) => {
    const refs = collection(db, 'users', user!.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_records');
    const fields: Array<['studentCode' | 'studentId', string]> = [];
    if (record.studentCode) fields.push(['studentCode', record.studentCode]);
    if (record.studentId) fields.push(['studentId', record.studentId]);
    if (!fields.length) throw new Error('Thiếu mã học sinh để kiểm tra trùng sự việc.');
    const snapshots = await Promise.all(fields.map(([field, value]) => getDocsFromServer(query(refs, where(field, '==', value)))));
    return Array.from(new Map(snapshots.flatMap(snap => snap.docs.map(d => [d.id, d.ref] as const))).values())
      .filter(ref => ref.id !== record.id);
  };

  const handleApproveFlexibleRecord = async (
    record: FlexibleEmulationRecord,
    approvedPoint: number,
    note?: string
  ) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId) {
      throw new Error('Không đủ quyền GVCN để duyệt phiếu.');
    }
    if (isFlexibleWeekLocked(record.weekNumber)) {
      showToast(`Tuần ${record.weekNumber} đã chốt điểm. Hãy mở khóa tuần (ghi rõ lý do) trước khi duyệt điều chỉnh.`, 'error');
      throw new Error(`Tuần ${record.weekNumber} đã chốt điểm.`);
    }
    const recRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_records',
      record.id
    );
    try {
      const nowMs = Date.now();
      const isExcused = record.eventType === 'excused_absence';
      if (!Number.isSafeInteger(record.weekNumber) || record.weekNumber < 1 || record.weekNumber > 35) throw new Error('Tuần của phiếu không hợp lệ.');
      const weekRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_weeks', buildWeekId(record.weekNumber));
      const scope = { ownerUid: user.uid, workspaceId: classWorkspaceId, academicYearId: classConfig.schoolYear };

      const duplicateRefs = await getFlexibleDuplicateCandidates(record);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(recRef);
        if (!snap.exists()) {
          throw new Error('Bản ghi thi đua không còn tồn tại trên máy chủ.');
        }
        const data = { ...snap.data(), id: snap.id } as FlexibleEmulationRecord;
        const weekSnap = await transaction.get(weekRef);
        const finalPoint = validateFlexibleApprovalTransaction(record, data, weekSnap.exists() ? weekSnap.data() as FlexibleWeekSnapshot : null, scope, approvedPoint);

        const peers = await Promise.all(duplicateRefs.map(ref => transaction.get(ref)));
        if (peers.some(peer => peer.exists() && isSuspectedDuplicate(data, peer.data() as FlexibleEmulationRecord))) {
          throw new Error('Nghi trùng sự việc: hãy đối chiếu và hủy/từ chối phiếu trùng trước khi duyệt.');
        }

        transaction.update(recRef, {
          status: 'approved',
          configuredPoint: isExcused ? 0 : data.configuredPoint,
          approvedPoint: finalPoint,
          severity: isExcused ? 'neutral' : data.severity,
          approvedBy: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
          approvedByUid: user.uid,
          approvedAtMs: nowMs,
          adjustmentReason: (note || data.adjustmentReason || '').slice(0, 600),
          updatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });
        const auditRef = doc(
          db,
          'users',
          user.uid,
          'workspaces',
          classWorkspaceId,
          'flexible_emulation_audit_logs',
          `flog_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`
        );

        transaction.set(auditRef, {
          ownerUid: user.uid,
          workspaceId: classWorkspaceId,
          action: (isExcused ? 'Xác nhận Vắng có phép (0đ)' : 'Phê duyệt ghi nhận thi đua').slice(0, 120),
          targetType: 'record',
          targetId: record.id.slice(0, 128),
          studentId: String(record.studentId || '').slice(0, 60),
          weekId: String(record.weekId || '').slice(0, 40),
          summary: `${record.studentName} (${record.weekLabel}): ${record.originalContent} (${isExcused ? '0đ' : `${finalPoint}đ`}).`.slice(0, 600),
          reason: String(note || '').slice(0, 600),
          beforeJson: JSON.stringify({ status: record.status, approvedPoint: record.approvedPoint }).slice(0, 3000),
          afterJson: JSON.stringify({ status: 'approved', approvedPoint: finalPoint }).slice(0, 3000),
          actorUid: user.uid,
          actorEmail: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
          timestampMs: nowMs,
          createdAt: serverTimestamp(),
        });
      });

      showToast(
        isExcused
          ? `Đã xác nhận Vắng có phép (0 điểm) cho ${record.studentName}.`
          : `Đã phê duyệt ghi nhận cho ${record.studentName}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phê duyệt bản ghi.';
      showToast(msg, 'error');
      console.warn('FLEX_APPROVE_TRANSACTION_ERROR', record.id, err);
      throw err;
    }
  };

  const handleBulkApproveCommonFlexible = async (targetRecords: FlexibleEmulationRecord[]) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn') return;
    let okCount = 0;
    let skippedLocked = 0;
    for (const rec of targetRecords) {
      if (isFlexibleWeekLocked(rec.weekNumber)) {
        skippedLocked += 1;
        continue;
      }
      let pts = 0;
      if (rec.eventType === 'excused_absence') {
        pts = 0;
      } else if (rec.eventType === 'other_bonus') {
        pts = Number(rec.approvedPoint) || 0;
        if (pts <= 0) continue;
      } else {
        pts = Math.max(0, Number(rec.configuredPoint) * Math.max(1, Number(rec.quantity) || 1));
      }
      await handleApproveFlexibleRecord(rec, pts, 'Duyệt hàng loạt Thi đua linh hoạt 360.');
      okCount += 1;
    }
    if (skippedLocked > 0) {
      showToast(`Đã duyệt ${okCount} bản ghi; bỏ qua ${skippedLocked} bản ghi thuộc tuần đã chốt.`, 'error');
    } else if (okCount > 0) {
      showToast(`Đã duyệt hàng loạt thành công ${okCount} bản ghi Thi đua linh hoạt 360.`);
    }
  };

  const handleDecideFlexibleRecord = async (
    record: FlexibleEmulationRecord,
    decision: 'needs_revision' | 'rejected',
    reason: string
  ) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn') return;
    if (isFlexibleWeekLocked(record.weekNumber)) {
      showToast(`Tuần ${record.weekNumber} đã chốt điểm. Không thể thay đổi khi chưa mở khóa tuần.`, 'error');
      return;
    }
    const nowMs = Date.now();
    const recRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_records',
      record.id
    );
    try {
      await updateDoc(recRef, {
        status: decision,
        approvedPoint: 0,
        adjustmentReason: reason.slice(0, 600),
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      await appendFlexibleAuditLog({
        action: decision === 'needs_revision' ? 'Trả lại chỉnh sửa' : 'Từ chối ghi nhận',
        targetType: 'record',
        targetId: record.id,
        studentId: record.studentId,
        weekId: record.weekId,
        summary: `${record.studentName}: ${record.originalContent}`,
        reason,
        before: { status: record.status },
        after: { status: decision },
      });
      showToast(
        decision === 'needs_revision'
          ? `Đã trả lại bản ghi của ${record.studentName} cho Tổ trưởng chỉnh sửa.`
          : `Đã từ chối bản ghi của ${record.studentName}.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/flexible_emulation_records/${record.id}`
      );
    }
  };

  const handleConvertFlexibleAbsence = async (
    record: FlexibleEmulationRecord,
    targetType: 'excused_absence' | 'unexcused_absence',
    reason: string
  ) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId) throw new Error('Không đủ quyền GVCN.');
    if (isFlexibleWeekLocked(record.weekNumber)) {
      showToast(`Tuần ${record.weekNumber} đã chốt điểm. Hãy mở khóa tuần (ghi rõ lý do) trước khi chuyển đổi trạng thái nghỉ học.`, 'error');
      return;
    }
    const scope = {ownerUid: user.uid, workspaceId: classWorkspaceId, academicYearId: classConfig.schoolYear};
    if (!Number.isSafeInteger(record.weekNumber) || record.weekNumber < 1 || record.weekNumber > 35) throw new Error('Tuần không hợp lệ.');
    const weekRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_weeks', buildWeekId(record.weekNumber));
    let patch: Partial<FlexibleEmulationRecord> = {};
    const recRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_records',
      record.id
    );
    try {
      // CP is always neutral. KP must use verified history of the event week.
      let historicalConfig: FlexibleEmulationConfig | null = null;
      if (targetType === 'unexcused_absence') {
        const live = await getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config'));
        const history = isVerifiedPreviewSnapshot(live.metadata) ? live.docs.filter(d => d.id !== 'current').map(d => ({...d.data() as FlexibleEmulationConfig, id: d.id})) : undefined;
        const resolved = resolveHistoricalFlexibleWeek(history, record.weekNumber, scope);
        if (!resolved.config?.id) throw new Error(resolved.error || 'Thiếu quy chế lịch sử.');
        historicalConfig = resolved.config;
      }
      const duplicateRefs = await getFlexibleDuplicateCandidates(record);
      await runTransaction(db, async transaction => {
        const snap = await transaction.get(recRef);
        if (!snap.exists()) throw new Error('Bản ghi không còn tồn tại.');
        const data = {...snap.data(), id: snap.id} as FlexibleEmulationRecord;
        const weekSnap = await transaction.get(weekRef);
        validateFlexibleAbsenceCorrection(record, data, weekSnap.exists() ? weekSnap.data() as FlexibleWeekSnapshot : null, scope, targetType, reason, historicalConfig);
        if (historicalConfig?.id) {
          const ruleSnap = await transaction.get(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config', historicalConfig.id));
          if (!ruleSnap.exists() || stableSnapshot({...ruleSnap.data(), id: ruleSnap.id}) !== stableSnapshot(historicalConfig)) throw new Error('Quy chế đã thay đổi.');
        }
        patch = buildAbsenceConversionPatch({record: data, targetType, reason, config: historicalConfig || flexibleConfig, actorEmail: user.email || classConfig.teacherName || 'GVCN', actorUid: user.uid});
        if (historicalConfig) patch.configVersion = historicalConfig.version;
        const peers = await Promise.all(duplicateRefs.map(ref => transaction.get(ref)));
        if ((targetType === 'unexcused_absence' || data.status !== 'approved') && peers.some(peer => peer.exists() && isSuspectedDuplicate(data, peer.data() as FlexibleEmulationRecord))) {
          throw new Error('Nghi trùng sự việc: cần đối chiếu trước khi chuyển trạng thái.');
        }
        transaction.update(recRef, { ...patch, updatedAt: serverTimestamp() });
      });
      await appendFlexibleAuditLog({
        action:
          targetType === 'excused_absence'
            ? 'Chuyển Vắng không phép → Vắng có phép (0đ)'
            : 'Chuyển Vắng có phép → Vắng không phép',
        targetType: 'record',
        targetId: record.id,
        studentId: record.studentId,
        weekId: record.weekId,
        summary: `${record.studentName} (${record.eventDate}): "${record.originalContent}"`,
        reason,
        before: {
          eventType: record.eventType,
          categoryId: record.categoryId,
          approvedPoint: record.approvedPoint,
          configVersion: record.configVersion,
        },
        after: {
          eventType: patch.eventType,
          categoryId: patch.categoryId,
          approvedPoint: patch.approvedPoint,
          configVersion: patch.configVersion ?? record.configVersion,
        },
      });
      showToast(
        targetType === 'excused_absence'
          ? `Đã chuyển sang Vắng có phép (0đ, hoàn điểm trừ) cho ${record.studentName}.`
          : `Đã chuyển sang Vắng không phép (-${patch.approvedPoint}đ) cho ${record.studentName}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không chuyển được trạng thái chuyên cần.', 'error');
      throw err;
    }
  };

  const handleReclassifyFlexibleRecord = async (
    record: FlexibleEmulationRecord,
    nextType: 'common_violation' | 'special_violation' | 'excused_absence',
    reason: string
  ) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn') return;
    if (nextType === 'excused_absence') {
      await handleConvertFlexibleAbsence(record, 'excused_absence', reason);
      return;
    }
    const wk = parseWeekNumber(record.weekNumber);
    if (isFlexibleWeekLocked(wk)) {
      showToast(`Tuần ${wk} đã chốt điểm. Không thể thay đổi khi chưa mở khóa tuần.`, 'error');
      throw new Error(`Tuần ${wk} đã chốt điểm.`);
    }

    const recRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_records',
      record.id
    );

    try {
      const nowMs = Date.now();
      const resolvedConfig = resolveConfigForWeek(
        flexibleConfig,
        flexibleConfigHistory,
        record.weekNumber || wk
      );
      let pts = Number(record.configuredPoint);
      if (!Number.isFinite(pts) || pts < 0) {
        if (nextType === 'special_violation') {
          const matchedSp = (resolvedConfig.specialViolations || []).find(
            (s: { id?: string; name?: string; points?: number }) => s.id === record.categoryId || s.name === record.categoryName
          );
          pts = matchedSp ? Number(matchedSp.points) : Number(resolvedConfig.specialViolations[0]?.points) || 0;
        } else {
          pts = Number(resolvedConfig.commonViolationPoints) || 0;
        }
      }
      const finalPoint = Math.max(0, pts * Math.max(1, Number(record.quantity) || 1));

      const duplicateRefs = await getFlexibleDuplicateCandidates(record);
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(recRef);
        if (!snap.exists()) {
          throw new Error('Bản ghi thi đua không còn tồn tại trên máy chủ.');
        }
        const data = snap.data() as FlexibleEmulationRecord;
        if (data.status === 'approved') {
          throw new Error('Bản ghi này đã được phê duyệt trước đó.');
        }
        if (isFlexibleWeekLocked(data.weekNumber || wk)) {
          throw new Error(`Tuần ${data.weekNumber || wk} đã chốt điểm.`);
        }

        const peers = await Promise.all(duplicateRefs.map(ref => transaction.get(ref)));
        if (peers.some(peer => peer.exists() && isSuspectedDuplicate(data, peer.data() as FlexibleEmulationRecord))) {
          throw new Error('Nghi trùng sự việc: hãy đối chiếu và hủy/từ chối phiếu trùng trước khi duyệt.');
        }

        transaction.update(recRef, {
          eventType: nextType,
          severity: nextType === 'special_violation' ? 'special' : 'normal',
          configuredPoint: pts,
          approvedPoint: finalPoint,
          status: 'approved',
          approvedBy: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
          approvedByUid: user.uid,
          approvedAtMs: nowMs,
          adjustmentReason: reason.slice(0, 600),
          updatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });

        const auditRef = doc(
          db,
          'users',
          user.uid,
          'workspaces',
          classWorkspaceId,
          'flexible_emulation_audit_logs',
          `flog_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`
        );

        transaction.set(auditRef, {
          ownerUid: user.uid,
          workspaceId: classWorkspaceId,
          action: 'Phân loại lại & Phê duyệt bản ghi cần xác minh',
          targetType: 'record',
          targetId: record.id.slice(0, 128),
          studentId: String(record.studentId || '').slice(0, 60),
          weekId: String(record.weekId || '').slice(0, 40),
          summary: `${record.studentName}: "${record.originalContent}" → ${nextType} (-${finalPoint}đ).`.slice(0, 600),
          reason: String(reason || '').slice(0, 600),
          beforeJson: JSON.stringify({ eventType: record.eventType, status: record.status }).slice(0, 3000),
          afterJson: JSON.stringify({ eventType: nextType, status: 'approved', approvedPoint: finalPoint }).slice(0, 3000),
          actorUid: user.uid,
          actorEmail: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
          timestampMs: nowMs,
          createdAt: serverTimestamp(),
        });
      });

      showToast(`Đã xác minh và phê duyệt bản ghi cho ${record.studentName}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phân loại lại bản ghi.';
      showToast(msg, 'error');
      console.warn('FLEX_RECLASSIFY_TRANSACTION_ERROR', record.id, err);
      throw err;
    }
  };

  const handleCancelOwnFlexibleRecord = async (record: FlexibleEmulationRecord) => {
    if (!user || (!isRealOfficer && activeRoleId !== 'gvcn')) return;
    const targetOwnerUid = isRealOfficer && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = isRealOfficer && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const recRef = doc(
      db,
      'users',
      targetOwnerUid,
      'workspaces',
      targetWsId,
      'flexible_emulation_records',
      record.id
    );
    try {
      await updateDoc(recRef, {
        status: 'cancelled',
        updatedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Đã hủy bản ghi "${record.originalContent}".`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${targetOwnerUid}/workspaces/${targetWsId}/flexible_emulation_records/${record.id}`
      );
    }
  };

  const handleLockFlexibleWeek = async (weekNumber: number, completion: FlexibleWeekCompletion) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId) return;
    if (!Number.isSafeInteger(weekNumber) || weekNumber < 1 || weekNumber > 35) { showToast('Tuần không hợp lệ.', 'error'); return; }
    const wk = weekNumber;
    const scope = {ownerUid: user.uid, workspaceId: classWorkspaceId, academicYearId: classConfig.schoolYear};
    const selected = resolveHistoricalFlexibleWeek(teacherVerifiedHistory, wk, scope);
    if (!selected.config || isFlexibleWeekLocked(wk)) {
      showToast(selected.error || 'Tuần đã chốt, không ghi đè.', 'error'); return;
    }
    try {
      const live = await getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config'));
      const verified = isVerifiedPreviewSnapshot(live.metadata) ? live.docs.filter(d => d.id !== 'current').map(d => ({...d.data() as FlexibleEmulationConfig, id: d.id})) : undefined;
      const resolved = resolveHistoricalFlexibleWeek(verified, wk, scope);
      if (!resolved.config?.id || stableSnapshot(resolved.config) !== stableSnapshot(selected.config)) {
        showToast(resolved.error || 'Quy chế vừa thay đổi; kiểm tra lại bảng xếp hạng trước khi chốt.', 'error'); return;
      }
      const liveCurrentRule = live.docs.find(d => d.id === 'current');
      if (!liveCurrentRule || liveCurrentRule.data().ownerUid !== user.uid || liveCurrentRule.data().workspaceId !== classWorkspaceId) throw new Error('Chưa xác minh được quy chế hiện tại; không chốt tuần.');
      const selectedRule = resolved.config;
      const ruleRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_config', selectedRule.id!);
      // Read the entire scoped collection to catch malformed week ids as well as pending records.
      const liveRecords = await getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_records'));
      if (!isVerifiedPreviewSnapshot(liveRecords.metadata)) throw new Error('Chưa xác minh được dữ liệu phiếu trên máy chủ.');
      const weekDocs = liveRecords.docs.filter(d => d.data().weekNumber === wk || d.data().weekId === buildWeekId(wk));
      const serverRecords = weekDocs.map(d => ({...d.data(), id: d.id} as FlexibleEmulationRecord));
      validateFlexibleWeekCloseRecords(serverRecords, wk, scope);
      const shownRecords = flexibleRecords.filter(r => r.weekNumber === wk || r.weekId === buildWeekId(wk));
      const signature = (rows: FlexibleEmulationRecord[]) => stableSnapshot([...rows].sort((a,b) => a.id.localeCompare(b.id)));
      if (signature(serverRecords) !== signature(shownRecords)) throw new Error('Phiếu tuần vừa thay đổi. Hãy tải lại bảng trước khi chốt.');
      if (!canonicalReadReady) throw new Error('Chưa xác minh được dữ liệu lớp; không chốt tuần.');
      // Re-read roster and team assignment history; the session acknowledgement must match what is being closed.
      const [liveStudents, liveTeams] = await Promise.all([
        getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'students')),
        getDocsFromServer(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'flexible_emulation_team_history')),
      ]);
      if (!isVerifiedPreviewSnapshot(liveStudents.metadata) || !isVerifiedPreviewSnapshot(liveTeams.metadata)) throw new Error('Chưa xác minh được danh sách tổ trên máy chủ.');
      const serverStudents = liveStudents.docs.map(d => ({...d.data(), id: d.id} as StudentRecord));
      const serverTeams = liveTeams.docs.map(d => ({...d.data(), id: d.id} as FlexibleTeamHistoryRecord));
      const completionKey = buildFlexibleWeekCompletionKey({scope, week: wk, config: selectedRule, students: serverStudents, records: serverRecords, teamHistory: serverTeams});
      if (!hasFlexibleWeekCompletion(completion, completionKey)) throw new Error('Cần GVCN xác nhận đủ 4 tổ với dữ liệu hiện tại trước khi chốt.');
      const snapshot = buildFlexibleWeekLockSnapshot({
        ownerUid: user.uid,
        workspaceId: classWorkspaceId,
        weekNumber: wk,
        students: serverStudents,
        records: serverRecords,
        config: resolved.config,
        teamHistory: serverTeams,
        lockedBy: user.email || classConfig.teacherName || 'GVCN',
      });
      const { id: docId, ...payloadWithoutId } = snapshot;
      const weekRef = doc(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'flexible_emulation_weeks',
        docId
      );
      await runTransaction(db, async tx => {
        const [existingSnap, ruleSnap, currentRuleSnap] = await Promise.all([tx.get(weekRef), tx.get(ruleRef), tx.get(liveCurrentRule.ref)]);
        if (!currentRuleSnap.exists() || stableSnapshot(currentRuleSnap.data()) !== stableSnapshot(liveCurrentRule.data())) throw new Error('Quy chế hiện tại vừa thay đổi trong khi chốt; hãy kiểm tra lại.');
        if (!ruleSnap.exists() || stableSnapshot({...ruleSnap.data(), id: ruleSnap.id}) !== stableSnapshot(selectedRule)) throw new Error('Quy chế đã thay đổi trên máy chủ, không chốt.');
        if (existingSnap.exists() && existingSnap.data()?.status === 'locked') throw new Error('Tuần đã chốt trên máy chủ, không ghi đè.');
        // ZIP141B: historical weeks without packets retain the existing completion path.
        const packetDocs = await Promise.all([1,2,3,4].map(t=>tx.get(doc(db,'users',user.uid,'workspaces',classWorkspaceId,'flexible_emulation_team_packets',teamPacketId(wk,t)))));
        const packetRows = packetDocs.map(d=>d.exists()?d.data() as TeamWeeklyPacket:null);
        requireWeekPackets(packetRows);
        for (const [i,p] of packetRows.entries()) {
          if (!p) continue;
          if(p.ownerUid!==scope.ownerUid || p.workspaceId!==scope.workspaceId || p.academicYearId!==scope.academicYearId || p.weekNumber!==wk || p.teamId!==i+1) throw new Error('Phiếu tổng kết không đúng phạm vi.');
          const teamRecords=packetRecords(serverRecords,scope,wk,i+1);
          requirePacketMatch(p,teamRecords,await packetDigest(teamRecords));
        }
        const checked = await Promise.all(weekDocs.map(d => tx.get(d.ref)));
        if (checked.some(d => !d.exists()) || signature(checked.map(d => ({...d.data(), id: d.id} as FlexibleEmulationRecord))) !== signature(serverRecords)) throw new Error('Phiếu tuần đã thay đổi trong khi chốt.');

        const [checkedStudents, checkedTeams] = await Promise.all([
          Promise.all(liveStudents.docs.map(d=>tx.get(d.ref))),
          Promise.all(liveTeams.docs.map(d=>tx.get(d.ref))),
        ]);
        if ([...checkedStudents, ...checkedTeams].some(d=>!d.exists())) throw new Error('Danh sách thành viên hoặc lịch sử tổ vừa thay đổi.');
        const transactionKey = buildFlexibleWeekCompletionKey({scope, week: wk, config: selectedRule,
          students: checkedStudents.map(d=>({...d.data(),id:d.id} as StudentRecord)),
          records: checked.map(d=>({...d.data(),id:d.id} as FlexibleEmulationRecord)),
          teamHistory: checkedTeams.map(d=>({...d.data(),id:d.id} as FlexibleTeamHistoryRecord))});
        if (!hasFlexibleWeekCompletion(completion, transactionKey)) throw new Error('Dữ liệu đã thay đổi, cần xác nhận lại 4 tổ.');
        if (existingSnap.exists()) tx.update(weekRef, {...payloadWithoutId, updatedAt: serverTimestamp()});
        else tx.set(weekRef, {...payloadWithoutId, createdAt: serverTimestamp(), updatedAt: serverTimestamp()});
      });
      await appendFlexibleAuditLog({
        action: 'Chốt điểm Thi đua Linh hoạt Tuần',
        targetType: 'week',
        targetId: docId,
        weekId: docId,
        summary: `Chốt bảng xếp hạng ${snapshot.weekLabel} (quy chế v${snapshot.configVersion}); GVCN xác nhận đủ 4 tổ trong phiên.`,
        after: { status: 'locked', teamCount: snapshot.teamStats.length },
      });
      showToast(`Đã chốt điểm bất biến cho Tuần ${wk}!`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/flexible_emulation_weeks/${buildWeekId(wk)}`
      );
    }
  };

  const handleReopenFlexibleWeek = async (weekNumber: number, reason: string) => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn') return;
    const wk = parseWeekNumber(weekNumber);
    const docId = buildWeekId(wk);
    const nowMs = Date.now();
    const weekRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'flexible_emulation_weeks',
      docId
    );
    try {
      await updateDoc(weekRef, {
        status: 'reopened',
        reopenReason: reason.slice(0, 600),
        reopenedBy: (user.email || classConfig.teacherName || 'GVCN').slice(0, 200),
        reopenedAtMs: nowMs,
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      await appendFlexibleAuditLog({
        action: 'Mở khóa Tuần Thi đua Linh hoạt',
        targetType: 'week',
        targetId: docId,
        weekId: docId,
        summary: `Mở khóa Tuần ${wk} để điều chỉnh dữ liệu.`,
        reason,
        before: { status: 'locked' },
        after: { status: 'reopened' },
      });
      showToast(`Đã mở khóa Tuần ${wk} (đã ghi nhật ký kiểm duyệt).`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/flexible_emulation_weeks/${docId}`
      );
    }
  };

  const handleSaveEmulationStandards = async (
    updatedStandards: EmulationStandards,
    updatedBonusRule = teamBonusRule
  ) => {
    if (!user || activeRoleId !== 'gvcn') return;
    try {
      const standardsDocRef = doc(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'emulation_standards',
        'rules'
      );
      const snap = await getDoc(standardsDocRef);
      if (snap.exists()) {
        await updateDoc(standardsDocRef, {
          gradeA: updatedStandards.gradeA,
          gradeB: updatedStandards.gradeB,
          gradeC: updatedStandards.gradeC,
          severeSemesterFail: updatedStandards.severeSemesterFail,
          semesterRules: updatedStandards.semesterRules,
          teamBonusRule: updatedBonusRule,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(standardsDocRef, {
          ownerUid: user.uid,
          ...updatedStandards,
          teamBonusRule: updatedBonusRule,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast('Đã cập nhật Bộ Tiêu chuẩn Thi đua lên Cloud Firestore!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/emulation_standards/rules`);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!currentRole.allowedTicketTypes.includes(ticketForm.type)) {
      showToast(`Vai trò ${currentRole.title} không có quyền lập loại phiếu này.`, 'error');
      return;
    }

    const isWholeClassAttendance =
      ticketForm.type === 'diem_danh' && !currentRole.team && ticketForm.category !== 'Ghi nhận HS vắng / đi muộn';

    let targetStudent: StudentRecord | null = null;
    if (ticketForm.type !== 'thu_chi' && ticketForm.type !== 'chi_doan' && !isWholeClassAttendance) {
      targetStudent = students.find((s) => s.id === ticketForm.studentId) || null;
      if (!targetStudent) {
        showToast('Vui lòng chọn học sinh liên quan.', 'error');
        return;
      }
      if (currentRole.team && Number(targetStudent.team) !== currentRole.team) {
        showToast(`Tổ trưởng Tổ ${currentRole.team} chỉ được ghi nhận học sinh thuộc Tổ ${currentRole.team}.`, 'error');
        return;
      }
    }

    if (ticketForm.type === 'thu_chi') {
      const cat = ticketForm.category;
      if (cat !== 'Đề xuất quyết toán' && (!ticketForm.amount || Number(ticketForm.amount) <= 0)) {
        showToast('Vui lòng nhập số tiền thu/chi hợp lệ lớn hơn 0.', 'error');
        return;
      }
      if (!ticketForm.description.trim()) {
        showToast('Vui lòng nhập mô tả chứng từ / nội dung thu chi.', 'error');
        return;
      }
    }

    if ((ticketForm.type === 'chi_doan' || isWholeClassAttendance) && !ticketForm.description.trim()) {
      showToast('Vui lòng nhập mô tả chi tiết báo cáo trước khi gửi.', 'error');
      return;
    }

    let categoryLabel = ticketForm.category;
    let criterionText = '';
    let suggestedGrade = '';

    if (ticketForm.type === 'ne_nep') {
      if (!ticketForm.evidence.trim()) {
        showToast('Bắt buộc nhập minh chứng / thời điểm tiết học cụ thể.', 'error');
        return;
      }
      if (ticketForm.emulationGroup === 'gradeA') {
        const c = emulationStandards.gradeA.find((x) => x.id === ticketForm.criterionId);
        criterionText = c ? c.title : '';
        categoryLabel = 'Minh chứng Xếp loại A';
        suggestedGrade = 'A';
      } else if (ticketForm.emulationGroup === 'gradeB') {
        const c1 = emulationStandards.gradeB.find((x) => x.id === ticketForm.criterionId);
        if (c1?.conditional && !ticketForm.remindedBefore) {
          showToast('Tiêu chí này yêu cầu xác nhận đã nhắc nhở 1 lần trước đó.', 'error');
          return;
        }
        if (ticketForm.isSimultaneousB) {
          const c2 = emulationStandards.gradeB.find((x) => x.id === ticketForm.secondCriterionId);
          if (!c2 || c2.id === c1?.id) {
            showToast('Vui lòng chọn tiêu chí nhóm B thứ hai khác với tiêu chí thứ nhất.', 'error');
            return;
          }
          criterionText = `Đồng thời 2 tiêu chí B: (1) ${c1?.text} + (2) ${c2.text}`;
          categoryLabel = 'Gợi ý Xếp loại C (Đồng thời 2 tiêu chí B)';
          suggestedGrade = 'C';
        } else {
          criterionText = c1 ? c1.text : '';
          categoryLabel = 'Vi phạm Tiêu chí B';
          suggestedGrade = 'B';
        }
      } else if (ticketForm.emulationGroup === 'gradeC') {
        const c = emulationStandards.gradeC.find((x) => x.id === ticketForm.criterionId);
        criterionText = c ? c.text : '';
        categoryLabel = 'Vi phạm Tiêu chí C';
        suggestedGrade = 'C';
      } else if (ticketForm.emulationGroup === 'severe') {
        const c = emulationStandards.severeSemesterFail.find((x) => x.id === ticketForm.criterionId);
        criterionText = c ? c.text : '';
        categoryLabel = 'Lỗi nặng Học kỳ (Xem xét Chưa đạt HK)';
        suggestedGrade = 'C';
      }
    }

    const targetOwnerUid =
      sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId =
      sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    const submitterTitle =
      sessionKind === 'officer' && officerMembership
        ? `${currentRole.title} (${officerMembership.studentName} - ${officerMembership.nickname})`.slice(0, 100)
        : currentRole.title;

    setIsSubmittingTicket(true);
    try {
      await addDoc(collection(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'tickets'), {
        ownerUid: targetOwnerUid,
        type: ticketForm.type,
        typeLabel: TICKET_TYPES[ticketForm.type]?.label || 'Phiếu đề xuất',
        studentId: targetStudent ? targetStudent.id : null,
        studentName: targetStudent
          ? `${targetStudent.fullName} (${targetStudent.code} - Tổ ${targetStudent.team})`
          : ticketForm.type === 'thu_chi'
            ? `Quỹ lớp ${classConfig.className}`
            : ticketForm.type === 'diem_danh'
              ? `Toàn lớp ${classConfig.className}`
              : `Chi đoàn ${classConfig.className}`,
        category: categoryLabel,
        emulationGroup: ticketForm.emulationGroup,
        criterionId: ticketForm.criterionId,
        criterionText,
        suggestedGrade,
        evidence: ticketForm.evidence.trim(),
        weekLabel: ticketForm.weekLabel,
        amount: ticketForm.type === 'thu_chi' ? Number(ticketForm.amount || 0) : 0,
        date: ticketForm.date,
        description: ticketForm.description.trim() || criterionText || categoryLabel,
        submittedByRole: currentRole.id,
        submittedByTitle: submitterTitle,
        submittedByUid: user.uid,
        status: 'pending',
        version: 1,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTicketForm((prev) => ({ ...prev, description: '', evidence: '', amount: 0 }));
      showToast('Đã gửi phiếu đề xuất vào Trung tâm kiểm duyệt của GVCN!');
      if (sessionKind === 'teacher') {
        setActiveTab('moderation');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${targetOwnerUid}/workspaces/${targetWsId}/tickets`);
    } finally {
      setIsSubmittingTicket(false);
    }
  };

  const handleCreateLaborScheduleTicket = async (payload: {
    type: 'lich_truc_nhat';
    typeLabel: string;
    studentName: string;
    category: string;
    weekLabel: string;
    date: string;
    description: string;
    submittedByRole: string;
    submittedByTitle: string;
    submittedByUid: string;
    status: 'pending';
    createdAtMs: number;
  }): Promise<boolean> => {
    if (!user) return false;
    const targetOwnerUid = sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
    const targetWsId = sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
    try {
      await addDoc(collection(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'tickets'), {
        ...payload,
        ownerUid: targetOwnerUid,
        version: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${targetOwnerUid}/workspaces/${targetWsId}/tickets`);
      return false;
    }
  };

  const handleModerateTicket = async (
    ticket: TicketRecord,
    decision: 'approved' | 'needs_revision' | 'rejected'
  ) => {
    if (!user || activeRoleId !== 'gvcn' || !currentRole.canApprove) {
      showToast('Chỉ Giáo viên chủ nhiệm mới có quyền kiểm duyệt phiếu.', 'error');
      return;
    }

    setProcessingTicketId(ticket.id);
    try {
      const ticketRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'tickets', ticket.id);
      const approvalId = `APR_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      let appliedFundDelta = 0;

      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(ticketRef);
        if (!snap.exists()) {
          throw new Error('Phiếu không còn tồn tại trên hệ thống.');
        }
        const freshData = {
          ...snap.data(),
          id: snap.id,
        } as TicketRecord;
        if (freshData.status === 'approved' || freshData.status === 'rejected') {
          throw new Error('Phiếu này đã được xử lý trước đó (chống duyệt trùng lặp).');
        }
        if (ticket.version && freshData.version && freshData.version !== ticket.version) {
          throw new Error('Phiên bản phiếu đã thay đổi bởi thao tác khác. Vui lòng tải lại.');
        }

        let attRef: any = null;
        let attDocData: any = null;

        if (decision === 'approved' && freshData.type === 'diem_danh') {
          const syncResult = prepareAttendanceRecordFromTicket(
            freshData,
            students,
            {
              ownerUid: user.uid,
              workspaceId: classWorkspaceId,
              classId: classWorkspaceId,
              academicYearId: classConfig.schoolYear,
            }
          );

          if (!syncResult.success || !syncResult.attendanceRecord) {
            throw new Error(syncResult.error || 'Lỗi chuẩn hóa dữ liệu điểm danh.');
          }

          const rec = syncResult.attendanceRecord;
          const sessionCode = rec.session === 'Sáng' ? 'sang' : 'chieu';
          const attDocId = `${rec.date}_${sessionCode}`;
          attRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'attendance', attDocId);

          const existingAttSnap = await transaction.get(attRef);
          if (existingAttSnap.exists()) {
            const syncError = validateExistingAttendanceForSync(rec, existingAttSnap.data(), user.uid);
            if (syncError) throw new Error(syncError);
            // Cùng nguồn và nội dung khớp: bảo lưu nguyên văn sổ hiện có.
          } else {
            attDocData = cleanAttendanceRecordForFirestore(
              rec, user.uid,
              `GVCN ${classConfig.teacherName} (Duyệt phiếu Lớp trưởng)`,
              serverTimestamp()
            );
          }
        }

        const nextVersion = (Number(freshData.version) || 1) + 1;
        transaction.update(ticketRef, {
          status: decision,
          version: nextVersion,
          approvalId: decision === 'approved' ? approvalId : null,
          reviewedByTeacher: classConfig.teacherName,
          reviewedByUid: user.uid,
          reviewedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });

        if (attRef && attDocData) {
          transaction.set(attRef, {
            ...attDocData,
            updatedAt: serverTimestamp(),
          });
        }

        if (decision === 'approved' && freshData.type === 'thu_chi') {
          if (freshData.category === 'Đề xuất quyết toán') {
            appliedFundDelta = 0;
          } else {
            appliedFundDelta =
              freshData.category === 'Chi quỹ'
                ? -Number(freshData.amount || 0)
                : Number(freshData.amount || 0);
          }
        }
      });

      if (decision === 'approved' && ticket.type === 'chi_doan') {
        await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'youth'), {
          ownerUid: user.uid,
          title: ticket.category || 'Hoạt động Chi đoàn',
          date: ticket.date || new Date().toISOString().split('T')[0],
          participantCount: 0,
          description: ticket.description || '',
          status: 'Sắp diễn ra',
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/youth`)
        );
      }

      const actionLabel =
        decision === 'approved' ? 'PHÊ DUYỆT' : decision === 'needs_revision' ? 'YÊU CẦU SỬA' : 'TỪ CHỐI';
      await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'audit_logs'), {
        ownerUid: user.uid,
        action: actionLabel,
        approvalId: decision === 'approved' ? approvalId : null,
        ticketId: ticket.id,
        ticketType: ticket.typeLabel,
        summary: `${ticket.studentName}: ${ticket.description}`,
        submittedBy: ticket.submittedByTitle,
        approvedBy: `GVCN ${classConfig.teacherName} (${user.uid})`,
        timestampMs: Date.now(),
        createdAt: serverTimestamp(),
      });

      setSelectedTicketIds((prev) => prev.filter((id) => id !== ticket.id));
      showToast(`Đã cập nhật trạng thái phiếu: ${actionLabel}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi kiểm duyệt phiếu.';
      showToast(msg, 'error');
    } finally {
      setProcessingTicketId(null);
    }
  };

  const evaluateTicketBatchEligibility = (ticket: TicketRecord) => {
    if (ticket.status === 'approved') return { eligible: false, reason: 'Phiếu đã được phê duyệt trước đó' };
    if (ticket.status === 'rejected') return { eligible: false, reason: 'Phiếu đã bị từ chối' };
    if (ticket.status === 'needs_revision')
      return { eligible: false, reason: 'Phiếu đang yêu cầu chỉnh sửa / có tranh chấp' };
    if (ticket.status !== 'pending') return { eligible: false, reason: 'Trạng thái phiếu không ở dạng Chờ duyệt' };
    if (!ticket.description || !String(ticket.description).trim())
      return { eligible: false, reason: 'Thiếu nội dung mô tả sự việc' };

    if (ticket.type === 'diem_danh') {
      const desc = String(ticket.description || '');
      const cat = String(ticket.category || '');
      if (cat.includes('– Tạm thời') || desc.includes('– Tạm thời')) {
        return { eligible: false, reason: 'Phiếu điểm danh tạm thời (cần GVCN kiểm tra riêng)' };
      }
      const unverifiedMatch = desc.match(/Vắng chưa xác minh:\s*(\d+)/i);
      const unverifiedVal = unverifiedMatch ? Number(unverifiedMatch[1]) : 0;
      if (unverifiedVal > 0) {
        return { eligible: false, reason: 'Phiếu điểm danh có học sinh vắng chưa xác minh lớn hơn 0 (cần GVCN kiểm tra riêng)' };
      }

      const unknownMatch = desc.match(/Chưa ghi nhận:\s*(\d+)/i);
      const unknownVal = unknownMatch ? Number(unknownMatch[1]) : 0;
      if (unknownVal > 0) {
        return { eligible: false, reason: 'Phiếu điểm danh có học sinh chưa ghi nhận lớn hơn 0 (cần GVCN kiểm tra riêng)' };
      }

      if (/Vắng chưa xác minh:\s*[1-9]\d*/i.test(desc) || /Chưa ghi nhận:\s*[1-9]\d*/i.test(desc)) {
        return { eligible: false, reason: 'Phiếu điểm danh có vắng chưa xác minh hoặc chưa ghi nhận lớn hơn 0' };
      }
    }

    if (ticket.type === 'ne_nep') {
      const isClassReport = ticket.submittedByRole === 'lop_truong' || String(ticket.category || '').toLowerCase().includes('báo cáo tình hình lớp');
      if (!isClassReport) {
        if (ticket.emulationGroup === 'severe' || ticket.suggestedGrade === 'C' || ticket.emulationGroup === 'gradeC') {
          return { eligible: false, reason: 'Phiếu vi phạm mức C / lỗi nặng học kỳ (cần GVCN xem xét riêng)' };
        }
        if (!ticket.evidence || !String(ticket.evidence).trim()) {
          return { eligible: false, reason: 'Thiếu minh chứng / thời điểm xác minh' };
        }
        if (!ticket.studentId) {
          return { eligible: false, reason: 'Thiếu thông tin định danh học sinh' };
        }
      }
    }
    if (ticket.type === 'thu_chi') {
      if (ticket.category !== 'Đề xuất quyết toán' && (!ticket.amount || Number(ticket.amount) <= 0)) {
        return { eligible: false, reason: 'Phiếu thu/chi thiếu số tiền hợp lệ' };
      }
      if (ticket.category === 'Đề xuất quyết toán' && Number(ticket.amount || 0) < 0) {
        return { eligible: false, reason: 'Số tiền quyết toán không hợp lệ' };
      }
      if (String(ticket.description).trim().length < 8) {
        return { eligible: false, reason: 'Phiếu thu/chi thiếu thông tin chứng từ / lý do chi tiết' };
      }
    }
    return { eligible: true, reason: 'Đủ điều kiện duyệt hàng loạt' };
  };

  const filteredModerationTickets = useMemo(() => {
    return tickets.filter((t) => {
      if (t.type === 'kiem_tra_ve_sinh' && t.hygieneData?.kind === HYGIENE_INFORMATION_KIND) return false;
      const matchType = modFilterType === 'all' || t.type === modFilterType;
      const matchStatus = modFilterStatus === 'all' || t.status === modFilterStatus;
      return matchType && matchStatus;
    });
  }, [tickets, modFilterType, modFilterStatus]);

  const eligibleFilteredTickets = useMemo(
    () => filteredModerationTickets.filter((t) => evaluateTicketBatchEligibility(t).eligible),
    [filteredModerationTickets]
  );

  const handleOpenBatchConfirmModal = (mode: 'selected' | 'all_eligible') => {
    if (activeRoleId !== 'gvcn' || !currentRole.canApprove) {
      showToast('Chỉ GVCN có quyền phê duyệt mới được phép duyệt hàng loạt.', 'error');
      return;
    }

    const scopeTickets =
      mode === 'selected'
        ? filteredModerationTickets.filter((t) => selectedTicketIds.includes(t.id))
        : filteredModerationTickets;

    const eligibleTickets: TicketRecord[] = [];
    const excludedTickets: { ticket: TicketRecord; reason: string }[] = [];
    const snapshotVersions: Record<string, { status: string; version: number }> = {};

    scopeTickets.forEach((tk) => {
      const check = evaluateTicketBatchEligibility(tk);
      if (check.eligible) {
        eligibleTickets.push(tk);
        snapshotVersions[tk.id] = {
          status: tk.status,
          version: Number(tk.version) || 1,
        };
      } else {
        excludedTickets.push({ ticket: tk, reason: check.reason });
      }
    });

    if (eligibleTickets.length === 0) {
      showToast('Không có phiếu nào đủ điều kiện duyệt hàng loạt trong phạm vi đã chọn.', 'error');
      return;
    }

    setBatchConfirmModal({
      mode,
      eligibleTickets,
      excludedTickets,
      snapshotVersions,
    });
  };

  const handleExecuteBatchApproval = async () => {
    if (!user || activeRoleId !== 'gvcn' || !currentRole.canApprove || !batchConfirmModal) {
      showToast('Không đủ thẩm quyền phê duyệt hàng loạt.', 'error');
      return;
    }
    if (isBatchApproving) return;

    setIsBatchApproving(true);
    const { eligibleTickets, excludedTickets, snapshotVersions } = batchConfirmModal;
    const batchId = `BATCH_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    let successCount = 0;
    let totalFundDelta = 0;
    const failedItems: { ticket: TicketRecord; reason: string }[] = [];

    try {
      for (const tk of eligibleTickets) {
        const ticketRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'tickets', tk.id);
        const expectedSnap = snapshotVersions[tk.id];
        const approvalId = `${batchId}_${tk.id.slice(0, 6)}`;

        try {
          let itemFundDelta = 0;
          await runTransaction(db, async (transaction) => {
            const freshSnap = await transaction.get(ticketRef);
            if (!freshSnap.exists()) throw new Error('Phiếu đã bị xóa.');
            const freshData = {
              ...freshSnap.data(),
              id: freshSnap.id,
            } as TicketRecord;
            const currentVer = Number(freshData.version) || 1;

            if (freshData.status !== 'pending' || currentVer !== expectedSnap.version) {
              throw new Error(
                `Phiếu đã đổi trạng thái (${freshData.status}) hoặc phiên bản cũ (v${expectedSnap.version} -> v${currentVer}).`
              );
            }

            let attRef: any = null;
            let attDocData: any = null;

            if (freshData.type === 'diem_danh') {
              const syncResult = prepareAttendanceRecordFromTicket(
                freshData,
                students,
                {
                  ownerUid: user.uid,
                  workspaceId: classWorkspaceId,
                  classId: classWorkspaceId,
                  academicYearId: classConfig.schoolYear,
                }
              );
              if (!syncResult.success || !syncResult.attendanceRecord) {
                throw new Error(syncResult.error || 'Lỗi chuẩn hóa dữ liệu điểm danh.');
              }

              const rec = syncResult.attendanceRecord;
              const sessionCode = rec.session === 'Sáng' ? 'sang' : 'chieu';
              const attDocId = `${rec.date}_${sessionCode}`;
              attRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'attendance', attDocId);

              const existingAttSnap = await transaction.get(attRef);
              if (existingAttSnap.exists()) {
                const syncError = validateExistingAttendanceForSync(rec, existingAttSnap.data(), user.uid);
                if (syncError) throw new Error(syncError);
                // Cùng nguồn và nội dung khớp: bảo lưu nguyên văn sổ hiện có.
              } else {
                attDocData = cleanAttendanceRecordForFirestore(
                  rec, user.uid,
                  `GVCN ${classConfig.teacherName} (Duyệt hàng loạt)`,
                  serverTimestamp()
                );
              }
            }

            transaction.update(ticketRef, {
              status: 'approved',
              version: currentVer + 1,
              approvalId,
              batchApprovalId: batchId,
              reviewedByTeacher: classConfig.teacherName,
              reviewedByUid: user.uid,
              reviewedAtMs: Date.now(),
              updatedAt: serverTimestamp(),
            });

            if (attRef && attDocData) {
              transaction.set(attRef, {
                ...attDocData,
                updatedAt: serverTimestamp(),
              });
            }

            if (freshData.type === 'thu_chi') {
              if (freshData.category === 'Đề xuất quyết toán') {
                itemFundDelta = 0;
              } else {
                itemFundDelta =
                  freshData.category === 'Chi quỹ'
                    ? -Number(freshData.amount || 0)
                    : Number(freshData.amount || 0);
              }
            }
          });

          successCount++;
          totalFundDelta += itemFundDelta;

          await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'audit_logs'), {
            ownerUid: user.uid,
            action: 'PHÊ DUYỆT HÀNG LOẠT',
            approvalId,
            batchApprovalId: batchId,
            ticketId: tk.id,
            ticketType: tk.typeLabel,
            summary: `${tk.studentName}: ${tk.description}`,
            submittedBy: tk.submittedByTitle,
            approvedBy: `GVCN ${classConfig.teacherName} (${user.uid})`,
            timestampMs: Date.now(),
            createdAt: serverTimestamp(),
          });
        } catch (itemErr) {
          failedItems.push({
            ticket: tk,
            reason: itemErr instanceof Error ? itemErr.message : 'Lỗi xung đột dữ liệu',
          });
        }
      }

      if (totalFundDelta !== 0) {
        const configRef = doc(db, 'users', user.uid, 'class_configs', 'active_workspace');
        await runTransaction(db, async (transaction) => {
          const cfgSnap = await transaction.get(configRef);
          const curBal = cfgSnap.exists() ? Number(cfgSnap.data().fundBalance || 0) : 0;
          transaction.update(configRef, {
            fundBalance: curBal + totalFundDelta,
            updatedAt: serverTimestamp(),
          });
        });
      }

      const needReviewCount = excludedTickets.length + failedItems.length;
      const totalScopeCount = eligibleTickets.length + excludedTickets.length;

      setBatchApprovalReport({
        batchId,
        successCount,
        totalScopeCount,
        needReviewCount,
        failedItems,
        excludedTickets,
        timestamp: new Date().toLocaleTimeString('vi-VN'),
      });

      setSelectedTicketIds([]);
      setBatchConfirmModal(null);
      showToast(`Đã duyệt ${successCount}/${totalScopeCount} phiếu. ${needReviewCount} phiếu cần xem lại.`);
    } finally {
      setIsBatchApproving(false);
    }
  };

  const sanitizeDraftEntry = (entry: WeeklyEmulationDraftEntry): WeeklyEmulationDraftEntry => {
    const clean: WeeklyEmulationDraftEntry = {};
    if (entry.rank === 'A' || entry.rank === 'B' || entry.rank === 'C') clean.rank = entry.rank;
    if (typeof entry.note === 'string') clean.note = entry.note.slice(0, 500);
    if (typeof entry.spoken === 'boolean') clean.spoken = entry.spoken;
    if (typeof entry.updatedByRole === 'string') clean.updatedByRole = entry.updatedByRole;
    if (typeof entry.updatedByTitle === 'string') clean.updatedByTitle = entry.updatedByTitle;
    if (typeof entry.updatedAtMs === 'number') clean.updatedAtMs = entry.updatedAtMs;
    return clean;
  };

  const persistWeekDraftUpdates = async (updates: Record<string, WeeklyEmulationDraftEntry>) => {
    if (!user) return;
    const draftRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'emulation_drafts',
      selectedWeekDocId
    );
    try {
      await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(draftRef);
        const existingDrafts: Record<string, WeeklyEmulationDraftEntry> = snap.exists()
          ? ((snap.data().drafts as Record<string, WeeklyEmulationDraftEntry>) || {})
          : {};
        const mergedDrafts: Record<string, WeeklyEmulationDraftEntry> = { ...existingDrafts };
        Object.entries(updates).forEach(([code, entry]) => {
          mergedDrafts[code] = sanitizeDraftEntry({
            ...(existingDrafts[code] || {}),
            ...entry,
          });
        });

        if (snap.exists()) {
          transaction.update(draftRef, {
            weekLabel: selectedEmulationWeek,
            drafts: mergedDrafts,
            updatedAt: serverTimestamp(),
          });
        } else {
          transaction.set(draftRef, {
            ownerUid: user.uid,
            weekNumber: selectedWeekNumber,
            weekLabel: selectedEmulationWeek,
            drafts: mergedDrafts,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/emulation_drafts/${selectedWeekDocId}`
      );
    }
  };

  const handleUpdateStudentDraft = (
    student: StudentRecord,
    patch: Partial<WeeklyEmulationDraftEntry>,
    immediatePersist = false
  ) => {
    const canEdit =
      !currentLockedSnapshot &&
      (activeRoleId === 'gvcn' || (currentRole.team && Number(student.team) === Number(currentRole.team)));
    if (!canEdit) return;

    const existingEntry = currentWeekDrafts[student.code] || {};
    const nextEntry = sanitizeDraftEntry({
      ...existingEntry,
      ...patch,
      updatedByRole: currentRole.id,
      updatedByTitle: currentRole.title,
      updatedAtMs: Date.now(),
    });

    setEmulationDraftsByWeek((prev) => ({
      ...prev,
      [selectedWeekDocId]: {
        ...(prev[selectedWeekDocId] || {}),
        [student.code]: nextEntry,
      },
    }));

    if (immediatePersist) {
      void persistWeekDraftUpdates({ [student.code]: nextEntry });
    }
  };

  const handleMarkScopeSpeaking = async (targetStudents: StudentRecord[]) => {
    if (targetStudents.length === 0 || currentLockedSnapshot) return;
    const updates: Record<string, WeeklyEmulationDraftEntry> = {};
    targetStudents.forEach((st) => {
      updates[st.code] = sanitizeDraftEntry({
        ...(currentWeekDrafts[st.code] || {}),
        spoken: true,
        updatedByRole: currentRole.id,
        updatedByTitle: currentRole.title,
        updatedAtMs: Date.now(),
      });
    });

    setEmulationDraftsByWeek((prev) => ({
      ...prev,
      [selectedWeekDocId]: {
        ...(prev[selectedWeekDocId] || {}),
        ...updates,
      },
    }));

    setIsSavingDrafts(true);
    try {
      await persistWeekDraftUpdates(updates);
      showToast(
        currentRole.team
          ? `Đã đánh dấu toàn bộ Tổ ${currentRole.team} có phát biểu trong ${selectedEmulationWeek}!`
          : `Đã đánh dấu cả lớp có phát biểu trong ${selectedEmulationWeek}!`
      );
    } finally {
      setIsSavingDrafts(false);
    }
  };

  const handleSaveWeekDrafts = async () => {
    if (!user || currentLockedSnapshot) return;
    const isGvcn = activeRoleId === 'gvcn';
    const allowedTeam = !isGvcn && currentRole.team ? Number(currentRole.team) : null;
    if (!isGvcn && allowedTeam === null) return;

    const updates: Record<string, WeeklyEmulationDraftEntry> = {};
    students.forEach((st) => {
      if (isGvcn || Number(st.team) === allowedTeam) {
        const existing = currentWeekDrafts[st.code];
        if (existing) {
          updates[st.code] = sanitizeDraftEntry({
            ...existing,
            updatedByRole: existing.updatedByRole || currentRole.id,
            updatedByTitle: existing.updatedByTitle || currentRole.title,
            updatedAtMs: existing.updatedAtMs || Date.now(),
          });
        }
      }
    });

    if (Object.keys(updates).length === 0) {
      showToast('Chưa có thay đổi mới nào cần lưu.');
      return;
    }

    setIsSavingDrafts(true);
    try {
      await persistWeekDraftUpdates(updates);
      showToast(
        allowedTeam !== null
          ? `Đã lưu xếp loại Tổ ${allowedTeam} (${selectedEmulationWeek}) để GVCN kiểm tra & chốt sổ!`
          : `Đã lưu bản nháp xếp loại ${selectedEmulationWeek} lên Cloud Firestore!`
      );
    } finally {
      setIsSavingDrafts(false);
    }
  };

  const getStudentWeekEvidenceSummary = (studentId: string, weekLabel: string, studentCode?: string) => {
    const weekTickets = tickets.filter(
      (t) =>
        t.type === 'ne_nep' &&
        t.studentId === studentId &&
        (t.weekLabel || 'Tuần 1') === weekLabel &&
        t.status !== 'rejected'
    );
    const approvedInWeek = weekTickets.filter((t) => t.status === 'approved');

    if (weekTickets.length === 0) {
      const code = studentCode || students.find((s) => s.id === studentId)?.code || '';
      const wkNum = parseInt(weekLabel.replace(/\D/g, ''), 10) || 1;
      const wkDocId = `week_${wkNum}`;
      const draftSpoken = code ? emulationDraftsByWeek[wkDocId]?.[code]?.spoken : undefined;
      const hasSpoken = draftSpoken !== undefined ? draftSpoken : true;
      if (autoRankAEnabled && hasSpoken) {
        return {
          approvedInWeek: [] as TicketRecord[],
          suggestedRank: 'A' as EmulationRank,
          suggestionReason: 'Tự động xếp A (Không vi phạm, có phát biểu, tổ trưởng không lập phiếu)',
          isAutoA: true,
        };
      }
      return {
        approvedInWeek: [] as TicketRecord[],
        suggestedRank: null as EmulationRank | null,
        suggestionReason: 'Chưa có minh chứng phát biểu trong tuần (Không mặc định loại A)',
        isAutoA: false,
      };
    }

    if (approvedInWeek.length === 0) {
      return {
        approvedInWeek: [] as TicketRecord[],
        suggestedRank: null as EmulationRank | null,
        suggestionReason: 'Có phiếu tổ trưởng lập đang chờ GVCN duyệt',
        isAutoA: false,
      };
    }

    const hasC = approvedInWeek.some(
      (t) => t.suggestedGrade === 'C' || t.emulationGroup === 'gradeC' || t.emulationGroup === 'severe'
    );
    const hasB = approvedInWeek.some((t) => t.suggestedGrade === 'B' || t.emulationGroup === 'gradeB');
    const hasA = approvedInWeek.some((t) => t.suggestedGrade === 'A' || t.emulationGroup === 'gradeA');

    if (hasC)
      return {
        approvedInWeek,
        suggestedRank: 'C' as EmulationRank,
        suggestionReason: 'Có vi phạm mức C đã được GVCN duyệt',
        isAutoA: false,
      };
    if (hasB && !hasA)
      return {
        approvedInWeek,
        suggestedRank: 'B' as EmulationRank,
        suggestionReason: 'Có vi phạm mức B đã được GVCN duyệt',
        isAutoA: false,
      };
    if (hasA)
      return {
        approvedInWeek,
        suggestedRank: 'A' as EmulationRank,
        suggestionReason: 'Có minh chứng đạt chuẩn mức A được GVCN duyệt',
        isAutoA: false,
      };
    return {
      approvedInWeek,
      suggestedRank: null as EmulationRank | null,
      suggestionReason: 'Chờ GVCN quyết định',
      isAutoA: false,
    };
  };

  const handleLockWeeklyEmulation = async () => {
    if (!user || activeRoleId !== 'gvcn') return;
    if (students.length === 0) {
      showToast('Chưa có danh sách học sinh để chốt tuần.', 'error');
      return;
    }

    const records: WeeklySnapshot['records'] = {};
    const unfinalized: string[] = [];

    students.forEach((st) => {
      const autoInfo = getStudentWeekEvidenceSummary(st.id, selectedEmulationWeek, st.code);
      const draft = currentWeekDrafts[st.code];
      const rank = draft?.rank ?? autoInfo.suggestedRank;
      if (!rank) {
        unfinalized.push(st.fullName);
      } else {
        records[st.code] = {
          studentCode: st.code,
          studentName: st.fullName,
          team: Number(st.team),
          rank,
          note: draft?.note || autoInfo.suggestionReason,
        };
      }
    });

    if (unfinalized.length > 0) {
      showToast(
        `Còn ${unfinalized.length} học sinh chưa được chọn xếp loại A/B/C (${unfinalized.slice(0, 3).join(', ')}...). Vui lòng xác nhận đủ trước khi chốt tuần!`,
        'error'
      );
      return;
    }

    setIsLockingWeek(true);
    try {
      const teamStats = [1, 2, 3, 4].map((teamNum) => {
        const members = students.filter((s) => Number(s.team) === teamNum);
        let countA = 0,
          countB = 0,
          countC = 0;
        members.forEach((m) => {
          const r = records[m.code]?.rank;
          if (r === 'A') countA++;
          else if (r === 'B') countB++;
          else if (r === 'C') countC++;
        });
        const rateA = members.length > 0 ? Math.round((countA / members.length) * 1000) / 10 : 0;
        return {
          team: teamNum,
          lockedSize: members.length,
          countA,
          countB,
          countC,
          unfinalizedCount: 0,
          rateA,
        };
      });

      const weekNumber = parseInt(selectedEmulationWeek.replace(/\D/g, ''), 10) || 1;
      const weekDocId = `week_${weekNumber}`;

      await setDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_weeks', weekDocId), {
        ownerUid: user.uid,
        weekNumber,
        weekLabel: selectedEmulationWeek,
        monthLabel: selectedEmulationMonth,
        semesterLabel: selectedEmulationSemester,
        totalLockedStudents: students.length,
        records,
        teamStats,
        lockedBy: `GVCN ${classConfig.teacherName}`,
        lockedAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      showToast(`Đã chốt sổ thi đua ${selectedEmulationWeek} thành công!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/emulation_weeks`);
    } finally {
      setIsLockingWeek(false);
    }
  };

  const handleAdjustLockedStudentRank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn' || !currentLockedSnapshot || !adjustModalData) return;
    if (!adjustReason.trim()) {
      showToast('Bắt buộc nhập lý do điều chỉnh.', 'error');
      return;
    }

    try {
      const updatedRecords = {
        ...currentLockedSnapshot.records,
        [adjustModalData.studentCode]: {
          ...currentLockedSnapshot.records[adjustModalData.studentCode],
          rank: adjustNewRank,
          note: `Điều chỉnh: ${adjustReason.trim()}`,
        },
      };

      const updatedTeamStats = [1, 2, 3, 4].map((teamNum) => {
        const oldTeam = currentLockedSnapshot.teamStats?.find((t) => t.team === teamNum) || { lockedSize: 0 };
        const teamRecs = Object.values(updatedRecords).filter((r) => Number(r.team) === teamNum);
        const countA = teamRecs.filter((r) => r.rank === 'A').length;
        const countB = teamRecs.filter((r) => r.rank === 'B').length;
        const countC = teamRecs.filter((r) => r.rank === 'C').length;
        const size = oldTeam.lockedSize || teamRecs.length;
        const rateA = size > 0 ? Math.round((countA / size) * 1000) / 10 : 0;
        return {
          team: teamNum,
          lockedSize: size,
          countA,
          countB,
          countC,
          unfinalizedCount: 0,
          rateA,
        };
      });

      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_weeks', currentLockedSnapshot.id),
        {
          records: updatedRecords,
          teamStats: updatedTeamStats,
          updatedAt: serverTimestamp(),
        }
      );

      await addDoc(
        collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'emulation_adjustments'),
        {
          ownerUid: user.uid,
          weekLabel: selectedEmulationWeek,
          studentCode: adjustModalData.studentCode,
          studentName: adjustModalData.studentName,
          team: adjustModalData.team,
          oldRank: adjustModalData.oldRank,
          newRank: adjustNewRank,
          reason: adjustReason.trim(),
          adjustedBy: `GVCN ${classConfig.teacherName}`,
          timestampMs: Date.now(),
          createdAt: serverTimestamp(),
        }
      );

      setAdjustModalData(null);
      showToast('Đã điều chỉnh xếp loại và ghi vào Lịch sử điều chỉnh!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/workspaces/${classWorkspaceId}/emulation_weeks/${currentLockedSnapshot.id}`);
    }
  };

  const handleSaveAttendance = async () => {
    if (!user) return;
    if (!currentRole.allowedTicketTypes.includes('diem_danh')) {
      showToast(`Vai trò ${currentRole.title} không có quyền lập phiếu điểm danh.`, 'error');
      return;
    }
    const targetStudents = students.filter((s) => !currentRole.team || Number(s.team) === currentRole.team);
    if (targetStudents.length === 0) {
      showToast('Không có học sinh thuộc phạm vi điểm danh.', 'error');
      return;
    }

    if (sessionKind === 'teacher' && activeRoleId === 'gvcn') {
      // Historical roster dates remain blocked until ROSTER-FAST supplies effective-date membership.
      if (attendanceDate !== localAttendanceDate()) {
        showToast('Chưa xác định danh sách học sinh theo ngày lịch sử hoặc tương lai. Chờ chức năng biến động sĩ số.', 'error');
        return;
      }
      if (!classWorkspaceId || !classConfigLoaded) {
        showToast('Chưa xác định lớp học chính thức.', 'error');
        return;
      }
      const prep = prepareDirectAttendanceRecord({ date: attendanceDate, session: attendanceSession, students: targetStudents, draft: dailyAttendanceDraft, ownerUid: user.uid, teacherName: classConfig.teacherName });
      if (!prep.success || !prep.attendanceRecord) { showToast(prep.error || 'Dữ liệu điểm danh không hợp lệ.', 'error'); return; }
      const payload = prep.attendanceRecord;
      setIsSavingAttendance(true);
      try {
        const attRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'attendance', `${attendanceDate}_${attendanceSession === 'Sáng' ? 'sang' : 'chieu'}`);
        const outcome = await runTransaction(db, async tx => {
          const snap = await tx.get(attRef);
          if (snap.exists()) {
            const result = validateExistingAttendanceInTransaction(snap.data(), payload);
            if (!result.valid) throw new Error(result.error || 'Xung đột sổ điểm danh.');
            return 'unchanged';
          }
          tx.set(attRef, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
          return 'created';
        });
        showToast(outcome === 'unchanged' ? 'Sổ điểm danh đã có chi tiết khớp; giữ nguyên bản ghi.' : `Đã lưu sổ điểm danh ngày ${attendanceDate} (${attendanceSession})!`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Lỗi khi lưu điểm danh.', 'error');
      } finally { setIsSavingAttendance(false); }
      return;
    }

    setIsSavingAttendance(true);
    try {
      let presentCount = 0;
      let excusedCount = 0;
      let unexcusedCount = 0;
      let lateCount = 0;
      const absentDetails: string[] = [];

      targetStudents.forEach((st) => {
        const entry = dailyAttendanceDraft[st.id] || { status: 'present', note: '' };
        if (entry.status === 'present') presentCount++;
        else if (entry.status === 'excused') {
          excusedCount++;
          absentDetails.push(`${st.fullName} (Vắng CP${entry.note ? `: ${entry.note}` : ''})`);
        } else if (entry.status === 'unexcused') {
          unexcusedCount++;
          absentDetails.push(`${st.fullName} (Vắng KP${entry.note ? `: ${entry.note}` : ''})`);
        } else if (entry.status === 'late') {
          lateCount++;
          absentDetails.push(`${st.fullName} (Đi muộn${entry.note ? `: ${entry.note}` : ''})`);
        }
      });

      const absentSummary = absentDetails.length > 0 ? absentDetails.join('; ') : 'Đủ sĩ số, không có vắng/muộn';

        const targetOwnerUid =
          sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
        const targetWsId =
          sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
        const submitterTitle =
          sessionKind === 'officer' && officerMembership
            ? `${currentRole.title} (${officerMembership.studentName} - ${officerMembership.nickname})`.slice(0, 100)
            : currentRole.title;
        await addDoc(collection(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'tickets'), {
          ownerUid: targetOwnerUid,
          type: 'diem_danh',
          typeLabel: TICKET_TYPES.diem_danh.label,
          studentId: null,
          studentName: currentRole.team ? `Tổ ${currentRole.team}` : `Toàn lớp ${classConfig.className}`,
          category: `Điểm danh ${attendanceSession}`,
          date: attendanceDate,
          description: `Có mặt ${presentCount}/${targetStudents.length}. ${absentSummary}`,
          submittedByRole: currentRole.id,
          submittedByTitle: submitterTitle,
          submittedByUid: user.uid,
          status: 'pending',
          version: 1,
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Đã gửi phiếu điểm danh vào Trung tâm kiểm duyệt của GVCN!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/attendance`);
    } finally {
      setIsSavingAttendance(false);
    }
  };

  const handleAddPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn' || !planForm.title.trim()) return;
    try {
      await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'plans'), {
        ownerUid: user.uid,
        week: planForm.week,
        title: planForm.title.trim(),
        targetDate: planForm.targetDate,
        content: planForm.content.trim(),
        status: planForm.status,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPlanForm({ ...planForm, title: '', content: '' });
      showToast('Đã thêm kế hoạch chủ nhiệm mới!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/plans`);
    }
  };

  const handleTogglePlanStatus = async (plan: ClassPlanRecord) => {
    if (!user || activeRoleId !== 'gvcn') return;
    try {
      const nextStatus = plan.status === 'Hoàn thành' ? 'Đang thực hiện' : 'Hoàn thành';
      await updateDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'plans', plan.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/workspaces/${classWorkspaceId}/plans/${plan.id}`);
    }
  };

  const handleAddYouthActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !youthForm.title.trim()) return;
    if (activeRoleId !== 'gvcn' && activeRoleId !== 'bi_thu') {
      showToast(`Vai trò ${currentRole.title} không có quyền báo cáo/thêm hoạt động Chi đoàn.`, 'error');
      return;
    }
    try {
      if (sessionKind === 'teacher' && activeRoleId === 'gvcn') {
        await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'youth'), {
          ownerUid: user.uid,
          title: youthForm.title.trim(),
          date: youthForm.date,
          participantCount: Number(youthForm.participantCount || 0),
          description: youthForm.description.trim(),
          status: youthForm.status || 'Sắp diễn ra',
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Đã ghi nhận hoạt động Chi đoàn lên Firestore!');
      } else {
        const targetOwnerUid =
          sessionKind === 'officer' && officerMembership ? officerMembership.teacherUid : user.uid;
        const targetWsId =
          sessionKind === 'officer' && officerMembership ? officerMembership.workspaceId : classWorkspaceId;
        const submitterTitle =
          sessionKind === 'officer' && officerMembership
            ? `${currentRole.title} (${officerMembership.studentName} - ${officerMembership.nickname})`.slice(0, 100)
            : currentRole.title;
        await addDoc(collection(db, 'users', targetOwnerUid, 'workspaces', targetWsId, 'tickets'), {
          ownerUid: targetOwnerUid,
          type: 'chi_doan',
          typeLabel: TICKET_TYPES.chi_doan.label,
          studentId: null,
          studentName: `Chi đoàn ${classConfig.className}`,
          category: 'Đề xuất phong trào',
          date: youthForm.date,
          description: `${youthForm.title.trim()} (${youthForm.participantCount || 0} ĐVTN) — ${youthForm.description}`,
          submittedByRole: currentRole.id,
          submittedByTitle: submitterTitle,
          submittedByUid: user.uid,
          status: 'pending',
          version: 1,
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Đã gửi đề xuất hoạt động Chi đoàn chờ GVCN duyệt!');
      }
      setYouthForm({
        title: '',
        date: new Date().toISOString().split('T')[0],
        participantCount: 0,
        description: '',
        status: 'Sắp diễn ra',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/youth`);
    }
  };

  const handleToggleYouthStatus = async (activity: YouthActivityRecord) => {
    if (!user) return;
    if (sessionKind !== 'teacher' || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới có quyền cập nhật trực tiếp trạng thái hoạt động Chi đoàn. Bí thư hãy gửi phiếu đề xuất để GVCN duyệt.', 'error');
      return;
    }
    const nextStatus =
      activity.status === 'Sắp diễn ra'
        ? 'Đang thực hiện'
        : activity.status === 'Đang thực hiện'
          ? 'Hoàn thành'
          : 'Đang thực hiện';
    try {
      await updateDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'youth', activity.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(`Đã chuyển trạng thái "${activity.title}" sang ${nextStatus}.`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/youth/${activity.id}`
      );
    }
  };

  const handleSaveClassMemory = async (
    payload: Omit<ClassMemoryRecord, 'id' | 'ownerUid' | 'createdByName' | 'createdByRole' | 'createdAtMs'>,
    editingId?: string
  ): Promise<boolean> => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) {
      showToast('Chỉ GVCN mới có quyền lưu hoặc chỉnh sửa Góc Kỉ niệm lớp.', 'error');
      return false;
    }
    try {
      const colRef = collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'class_memories');
      if (editingId) {
        await updateDoc(doc(colRef, editingId), {
          title: payload.title.slice(0, 200),
          date: payload.date.slice(0, 30),
          category: payload.category,
          story: payload.story.slice(0, 3000),
          highlightTag: (payload.highlightTag || '').slice(0, 100),
          albumUrl: (payload.albumUrl || '').slice(0, 500),
          thumbnailDataUrl: (payload.thumbnailDataUrl || '').slice(0, 185000),
          pinned: Boolean(payload.pinned),
          updatedAt: serverTimestamp(),
        });
        showToast('Đã cập nhật kỷ niệm lớp!');
      } else {
        await addDoc(colRef, {
          ownerUid: user.uid,
          title: payload.title.slice(0, 200),
          date: payload.date.slice(0, 30),
          category: payload.category,
          story: payload.story.slice(0, 3000),
          highlightTag: (payload.highlightTag || '').slice(0, 100),
          albumUrl: (payload.albumUrl || '').slice(0, 500),
          thumbnailDataUrl: (payload.thumbnailDataUrl || '').slice(0, 185000),
          pinned: Boolean(payload.pinned),
          createdByName: (classConfig.teacherName || user.displayName || 'GVCN').slice(0, 150),
          createdByRole: 'gvcn',
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast('Đã lưu kỷ niệm mới vào Góc Kỉ niệm lớp!');
      }
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/class_memories`);
      showToast('Không lưu được kỷ niệm (hãy kiểm tra đã deploy firestore.rules mới nhất chưa).', 'error');
      return false;
    }
  };

  const handleToggleClassMemoryPin = async (memory: ClassMemoryRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) return;
    try {
      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'class_memories', memory.id),
        { pinned: !memory.pinned, updatedAt: serverTimestamp() }
      );
      showToast(memory.pinned ? 'Đã bỏ ghim kỷ niệm.' : 'Đã ghim kỷ niệm lên đầu trang!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/workspaces/${classWorkspaceId}/class_memories/${memory.id}`);
    }
  };

  const handleDeleteClassMemory = async (memory: ClassMemoryRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn' || !classWorkspaceId) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'class_memories', memory.id));
      showToast(`Đã xóa kỷ niệm "${memory.title}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/workspaces/${classWorkspaceId}/class_memories/${memory.id}`);
    }
  };

  const persistVneduIdLinks = (nextLinks: VneduVerifiedLinkStore) => {
    setVneduConfirmedIdLinks(nextLinks);
    if (!user?.uid) return;
    try {
      const storageKey = `gvcn360_vnedu_id_links_${user.uid}_${classWorkspaceId}`;
      window.localStorage.setItem(storageKey, JSON.stringify(nextLinks));
    } catch {
      // Bỏ qua lỗi ghi localStorage
    }
  };

  const handleRemoveVneduIdLink = (vneduCodeUpper: string) => {
    const next = { ...vneduConfirmedIdLinks };
    delete next[vneduCodeUpper];
    persistVneduIdLinks(next);
    showToast(`Đã gỡ liên kết mã vnEdu ${vneduCodeUpper}.`);
  };

  const handleClearAllVneduIdLinks = () => {
    persistVneduIdLinks({});
    showToast('Đã xóa toàn bộ bảng liên kết mã vnEdu của lớp hiện tại.');
  };

  const parseVneduMatrix = (matrix: string[][], merges: VneduMergeSpan[] = []) => {
    if (matrix.length === 0) {
      setVneduMatrix([]);
      setVneduMerges([]);
      setVneduHeaderRowIndex(-1);
      setVneduColumns([]);
      setVneduRoleMap({});
      setVneduRowResolutions({});
      return;
    }

    if (matrix.length < 2) {
      setVneduMatrix(matrix);
      setVneduMerges(merges);
      setVneduHeaderRowIndex(-1);
      setVneduColumns([]);
      setVneduRoleMap({});
      setVneduRowResolutions({});
      showToast('Dữ liệu bảng điểm chưa đủ dòng tiêu đề và dữ liệu học sinh.', 'error');
      return;
    }

    const detected = autoDetectVneduHeaderAndMapping(matrix, undefined, true, merges);
    setVneduMatrix(matrix);
    setVneduMerges(merges);
    setVneduHeaderRowIndex(detected.headerRowIndex);
    setVneduMergeParentHeader(true);
    setVneduColumns(detected.columns);
    setVneduRoleMap(detected.roleMap);
    setVneduRowResolutions({});
  };

  const handlePasteVneduRawText = (text: string) => {
    setVneduWorkbook(null);
    setVneduFileName('');
    setVneduSheetNames([]);
    setVneduSelectedSheet('');
    setVneduRawText(text);
    if (!text.trim()) {
      parseVneduMatrix([], []);
      return;
    }
    parseVneduMatrix(parseVneduDelimitedText(text), []);
  };

  const handleSelectVneduSheet = (sheetName: string) => {
    if (!vneduWorkbook || !sheetName) return;
    setVneduSelectedSheet(sheetName);
    const { matrix, merges } = extractVneduSheetMatrix(vneduWorkbook, sheetName);
    setVneduRawText(matrix.map((r) => r.join('\t')).join('\n'));
    parseVneduMatrix(matrix, merges);
  };

  const handleChangeVneduHeaderRow = (rowIdx: number, mergeParent: boolean) => {
    if (vneduMatrix.length === 0) return;
    const { descriptors, roleMap } = buildVneduColumnDescriptors(
      vneduMatrix,
      rowIdx,
      mergeParent,
      vneduMerges
    );
    setVneduHeaderRowIndex(rowIdx);
    setVneduMergeParentHeader(mergeParent);
    setVneduColumns(descriptors);
    setVneduRoleMap(roleMap);
    setVneduRowResolutions({});
    setVneduDeselectedRows({});
  };

  const handleChangeVneduColumnRole = (colIndex: number, role: VneduColumnRole) => {
    setVneduRoleMap((prev) => ({
      ...prev,
      [colIndex]: role,
    }));
  };

  const handleSetVneduRowResolution = (
    excelRowNumber: number,
    resolution: VneduRowResolution
  ) => {
    setVneduRowResolutions((prev) => ({
      ...prev,
      [excelRowNumber]: resolution,
    }));
    // Khi GVCN xác nhận 1 dòng thủ công, tự động tích chọn dòng đó vào danh sách lưu
    if (resolution.type === 'confirm') {
      setVneduDeselectedRows((prev) => {
        if (!prev[excelRowNumber]) return prev;
        const next = { ...prev };
        delete next[excelRowNumber];
        return next;
      });
    }
  };

  const handleToggleVneduRowSelection = (excelRowNumber: number) => {
    setVneduDeselectedRows((prev) => {
      const next = { ...prev };
      if (next[excelRowNumber]) {
        delete next[excelRowNumber];
      } else {
        next[excelRowNumber] = true;
      }
      return next;
    });
  };

  const handleSelectAllEligibleVneduRows = () => {
    setVneduDeselectedRows({});
  };

  const handleClearVneduRowSelections = () => {
    const next: Record<number, boolean> = {};
    vneduAnalysis.items.forEach((item) => {
      if (item.canSave) {
        next[item.excelRowNumber] = true;
      }
    });
    setVneduDeselectedRows(next);
  };

  const handleConfirmDobMismatchGroup = (
    entries: { excelRowNumber: number; studentId: string; saveLink: boolean }[]
  ) => {
    if (entries.length === 0) return;
    setVneduRowResolutions((prev) => {
      const next = { ...prev };
      entries.forEach((e) => {
        next[e.excelRowNumber] = {
          type: 'confirm',
          studentId: e.studentId,
          saveLink: e.saveLink,
          source: 'dob_mismatch_batch',
        };
      });
      return next;
    });
    setVneduDeselectedRows((prev) => {
      const next = { ...prev };
      entries.forEach((e) => {
        delete next[e.excelRowNumber];
      });
      return next;
    });
    showToast(
      `Đã xác nhận theo nhóm ${entries.length} học sinh (tên duy nhất, khác ngày sinh) và tự động tích chọn vào danh sách lưu điểm!`
    );
  };

  const handleCancelVneduImport = () => {
    setVneduWorkbook(null);
    setVneduFileName('');
    setVneduSheetNames([]);
    setVneduSelectedSheet('');
    setVneduRawText('');
    setVneduMatrix([]);
    setVneduMerges([]);
    setVneduHeaderRowIndex(-1);
    setVneduColumns([]);
    setVneduRoleMap({});
    setVneduRowResolutions({});
    setVneduDeselectedRows({});
    setVneduCodeSystemVerifiedSameAsMoet(false);
    setVneduAutoConfirmExactNameAndDob(true);
    showToast('Đã hủy bản nhập điểm tạm thời. Dữ liệu điểm đã lưu trên hệ thống vẫn được giữ nguyên.');
  };

  const parsedVneduRows = useMemo(() => {
    if (vneduMatrix.length === 0 || vneduHeaderRowIndex < 0) return [];
    const dataRows = sliceStudentTableRows(vneduMatrix, vneduHeaderRowIndex);
    return buildParsedVneduRows(
      dataRows,
      vneduRoleMap,
      vneduColumns,
      vneduHeaderRowIndex,
      vneduAssessmentMode
    );
  }, [vneduMatrix, vneduHeaderRowIndex, vneduRoleMap, vneduColumns, vneduAssessmentMode]);

  const activeVneduSubjectSlug = useMemo(
    () => normalizeSlug(selectedVneduSubject || classConfig.subject || 'Toán', 'toan').slice(0, 60),
    [selectedVneduSubject, classConfig.subject]
  );

  const vneduAnalysis = useMemo(() => {
    return reconcileVneduRows(
      parsedVneduRows,
      students,
      subjectScores,
      activeVneduSubjectSlug,
      selectedVneduSemester,
      vneduColumns,
      vneduRoleMap,
      {
        confirmedIdLinks: vneduConfirmedIdLinks,
        codeSystemVerifiedSameAsMoet: vneduCodeSystemVerifiedSameAsMoet,
        autoConfirmExactNameAndDob: vneduAutoConfirmExactNameAndDob,
        preserveExistingWhenBlank,
        resolutions: vneduRowResolutions,
      }
    );
  }, [
    parsedVneduRows,
    students,
    subjectScores,
    activeVneduSubjectSlug,
    selectedVneduSemester,
    vneduColumns,
    vneduRoleMap,
    vneduConfirmedIdLinks,
    vneduCodeSystemVerifiedSameAsMoet,
    vneduAutoConfirmExactNameAndDob,
    preserveExistingWhenBlank,
    vneduRowResolutions,
  ]);

  const handleAutoReconcileAll = () => {
    if (students.length === 0) {
      showToast(
        'Chưa tải được danh sách học sinh thực tế của lớp. Vui lòng kiểm tra mục Hồ sơ học sinh trước.',
        'error'
      );
      return;
    }
    if (parsedVneduRows.length === 0) {
      showToast('Chưa có dữ liệu dòng điểm để tự động đối chiếu.', 'error');
      return;
    }

    const batch = buildAutoReconcileBatch(parsedVneduRows, students, vneduConfirmedIdLinks);
    if (batch.verifySameMoet) {
      setVneduCodeSystemVerifiedSameAsMoet(true);
    }
    setVneduAutoConfirmExactNameAndDob(true);
    if (Object.keys(batch.resolutions).length > 0) {
      setVneduRowResolutions((prev) => ({
        ...prev,
        ...batch.resolutions,
      }));
    }
    // Tự động tích chọn toàn bộ các dòng đủ điều kiện sau đối chiếu
    setVneduDeselectedRows({});

    const details: string[] = [];
    if (batch.dobMismatchCount > 0) {
      details.push(`${batch.dobMismatchCount} HS tên khớp nhưng khác ngày sinh`);
    }
    if (batch.duplicateNameCount > 0) {
      details.push(`${batch.duplicateNameCount} HS trùng họ tên`);
    }

    if (batch.remainingManualCount > 0) {
      showToast(
        `Đã tự động đối chiếu & tích chọn ${batch.autoMatchedCount}/${parsedVneduRows.length} HS. Còn ${batch.remainingManualCount} HS (${details.join(', ') || 'cần xác minh'}) chờ GVCN kiểm tra.`
      );
    } else {
      showToast(
        `Đã đối chiếu & tích chọn hoàn tất ${batch.autoMatchedCount}/${parsedVneduRows.length} học sinh! Nhấn "XÁC NHẬN LƯU ĐIỂM CÁC HỌC SINH ĐÃ CHỌN" để lưu.`
      );
    }
  };

  const fetchLatestRosterAndScoresFromFirestore = async (): Promise<{
    freshStudents: StudentRecord[];
    freshScoresMap: Record<string, SubjectScoreRecord>;
  } | null> => {
    if (!user || !classWorkspaceId) return null;
    const studentsColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'students'
    );
    const scoresColRef = collection(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'scores'
    );

    let studentSnap;
    let scoreSnap;
    try {
      [studentSnap, scoreSnap] = await Promise.all([
        getDocsFromServer(studentsColRef),
        getDocsFromServer(scoresColRef),
      ]);
    } catch {
      // Fallback to default Firestore read only when offline / server unreachable
      [studentSnap, scoreSnap] = await Promise.all([
        getDocs(studentsColRef),
        getDocs(scoresColRef),
      ]);
    }

    const freshStudents = studentSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StudentRecord, 'id'>),
    }));
    freshStudents.sort(compareStudentsByRosterOrder);

    const freshScoresMap: Record<string, SubjectScoreRecord> = {};
    scoreSnap.docs.forEach((d) => {
      freshScoresMap[d.id] = {
        id: d.id,
        ...(d.data() as Omit<SubjectScoreRecord, 'id'>),
      };
    });

    setStudents(freshStudents);
    setSubjectScores(freshScoresMap);
    setVneduRosterRefreshedAtMs(Date.now());
    return { freshStudents, freshScoresMap };
  };

  const handleRefreshVneduRosterAndReconcile = async () => {
    if (!user || !classWorkspaceId) {
      showToast('Vui lòng đăng nhập để tải lại hồ sơ học sinh mới nhất từ Firestore.', 'error');
      return;
    }
    setIsRefreshingVneduRoster(true);
    try {
      const refreshed = await fetchLatestRosterAndScoresFromFirestore();
      if (!refreshed) return;
      const { freshStudents, freshScoresMap } = refreshed;

      // Xóa kết quả đối chiếu cũ đã hết hiệu lực, giữ nguyên bảng điểm đang xem trước
      setVneduRowResolutions({});
      setVneduDeselectedRows({});
      setVneduAutoConfirmExactNameAndDob(true);

      if (parsedVneduRows.length > 0) {
        const freshAnalysis = reconcileVneduRows(
          parsedVneduRows,
          freshStudents,
          freshScoresMap,
          activeVneduSubjectSlug,
          selectedVneduSemester,
          vneduColumns,
          vneduRoleMap,
          {
            confirmedIdLinks: vneduConfirmedIdLinks,
            codeSystemVerifiedSameAsMoet: vneduCodeSystemVerifiedSameAsMoet,
            autoConfirmExactNameAndDob: true,
            preserveExistingWhenBlank,
            resolutions: {},
          }
        );
        const s = freshAnalysis.summary;
        const remainParts: string[] = [];
        if (s.dobMismatchCount > 0) remainParts.push(`${s.dobMismatchCount} HS lệch ngày sinh`);
        if (s.needsVerificationCount > 0) remainParts.push(`${s.needsVerificationCount} HS cần kiểm tra`);
        if (s.notFoundCount > 0) remainParts.push(`${s.notFoundCount} HS chưa tìm thấy`);

        showToast(
          `Đã làm mới hồ sơ Lớp ${classConfig.className} (${freshStudents.length} HS từ Firestore) và đối chiếu lại: ${s.readyToSaveCount}/${s.totalRows} HS khớp chắc chắn đã tự động tích chọn${
            remainParts.length > 0 ? ` (${remainParts.join(', ')})` : ''
          }.`
        );
      } else {
        showToast(
          `Đã tải lại hồ sơ mới nhất từ Firestore cho Lớp ${classConfig.className} (${freshStudents.length} học sinh).`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể làm mới hồ sơ.';
      showToast('Lỗi tải lại hồ sơ từ Firestore: ' + msg, 'error');
    } finally {
      setIsRefreshingVneduRoster(false);
    }
  };

  const handleVneduFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsReadingExcel(true);
    try {
      // Đảm bảo đọc hồ sơ học sinh mới nhất từ Firestore trước khi đối chiếu file mới
      if (user && classWorkspaceId) {
        try {
          await fetchLatestRosterAndScoresFromFirestore();
        } catch {
          // Tiếp tục với danh sách realtime hiện có nếu mất kết nối tạm thời
        }
      }

      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xls') || lower.endsWith('.xlsx')) {
        const buffer = await file.arrayBuffer();
        const { workbook, sheetNames, selectedSheet, matrix, merges } = readVneduWorkbook(buffer);
        setVneduFileName(file.name);
        setVneduWorkbook(workbook);
        setVneduSheetNames(sheetNames);
        setVneduSelectedSheet(selectedSheet);
        setVneduRawText(matrix.map((r) => r.join('\t')).join('\n'));
        setVneduCodeSystemVerifiedSameAsMoet(false);
        setVneduAutoConfirmExactNameAndDob(true);
        setVneduDeselectedRows({});
        parseVneduMatrix(matrix, merges);
      } else {
        const text = await file.text();
        setVneduFileName(file.name);
        setVneduWorkbook(null);
        setVneduSheetNames([]);
        setVneduSelectedSheet('');
        setVneduRawText(text);
        setVneduCodeSystemVerifiedSameAsMoet(false);
        setVneduAutoConfirmExactNameAndDob(true);
        setVneduDeselectedRows({});
        parseVneduMatrix(parseVneduDelimitedText(text), []);
      }
      showToast(
        `Đã đọc tệp "${file.name}" và đối chiếu với hồ sơ mới nhất. Các học sinh khớp chắc chắn đã được tự động tích chọn!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đọc tệp.';
      showToast('Lỗi đọc tệp Excel vnEdu: ' + msg, 'error');
    } finally {
      setIsReadingExcel(false);
      e.target.value = '';
    }
  };

  // GRADE-SUMMARY-01: only explicit final-result updates, atomic per student.
  const gradeSummaryScope = JSON.stringify([user?.uid,classWorkspaceId,classConfig.schoolYear,sessionKind,activeRoleId,teacherAccessState,isRealOfficer,userRootReady,classConfigLoaded,needsFirstWorkspaceSetup]);
  const gradeSummaryScopeRef = useRef(gradeSummaryScope);
  gradeSummaryScopeRef.current = gradeSummaryScope;
  // GRADE-SUMMARY-02: explicit local link save; reuse the existing scoped link table.
  const handleRememberFinalLinks = (items: FinalLinkCandidate[]): string => {
    if (!user || auth.currentUser?.uid !== user.uid || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId || gradeSummaryScopeRef.current !== gradeSummaryScope || isImportingVnedu) throw new Error('Phiên hoặc quyền GVCN không hợp lệ.');
    const key = `gvcn360_vnedu_id_links_${user.uid}_${classWorkspaceId}`;
    // Read the same storage key again; never overwrite another tab's changed links.
    const stored = JSON.parse(window.localStorage.getItem(key) || '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('Bảng liên kết không hợp lệ; kiểm tra lại trong phần nhập chi tiết.');
    const next: VneduVerifiedLinkStore = {...stored};
    const codes = new Set<string>(), targets = new Set<string>();
    for (const item of items) {
      const code = item.vneduCode.trim().toUpperCase();
      const matches = students.filter(st => st.id === item.studentId && normalizeNameForCompare(st.fullName) === normalizeNameForCompare(item.studentName));
      if (!/^[A-Z0-9_-]{1,64}$/.test(code) || matches.length !== 1 || codes.has(code) || targets.has(item.studentId) || Object.keys(next).some(k=>k.trim().toUpperCase()===code)) throw new Error('Mã hoặc hồ sơ đã thay đổi/trùng. Làm mới và đối chiếu lại.');
      if (students.some(st => st.id !== item.studentId && [st.code,st.moetCode].some(v=>v?.trim().toUpperCase()===code))) throw new Error('Mã xung đột với hồ sơ khác.');
      codes.add(code);targets.add(item.studentId);
      next[code] = {vneduCode:code,studentId:item.studentId,studentName:matches[0].fullName,schoolName:classConfig.schoolName,className:classConfig.className,schoolYear:classConfig.schoolYear,verifiedAt:Date.now()};
    }
    window.localStorage.setItem(key,JSON.stringify(next));
    setVneduConfirmedIdLinks(next);
    return `Đã ghi nhớ ${items.length} mã vnEdu trên trình duyệt này. Chưa cập nhật điểm.`;
  };
  const handleSaveFinalResults = async (entries:FinalResultEntry[], semester:VneduSemester):Promise<string> => {
    if (!user || isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved' || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId || !['Học kỳ I','Học kỳ II','Cả năm'].includes(semester)) throw new Error('Không đủ quyền hoặc chưa xác định lớp/kỳ.');
    if (isImportingVnedu || !entries.length) throw new Error('Đang có thao tác nhập hoặc chưa có kết quả hợp lệ.');
    const uid=user.uid, ws=classWorkspaceId, scope=gradeSummaryScope;
    const groups=new Map<string,FinalResultEntry[]>(); const seen=new Set<string>();
    for (const e of entries) {
      const expectedId=getVneduScoreDocId(e.code,normalizeSlug(e.subject,'toan').slice(0,60),semester);
      if (e.docId!==expectedId || seen.has(e.docId) || !/^[a-zA-Z0-9_-]{1,120}$/.test(e.docId) || !/^[a-zA-Z0-9_-]{1,128}$/.test(e.studentId)) throw new Error('Định danh trùng hoặc không hợp lệ.');
      seen.add(e.docId); groups.set(e.studentId,[...(groups.get(e.studentId)||[]),e]);
    }
    const guard=()=>{if(gradeSummaryScopeRef.current!==scope||auth.currentUser?.uid!==uid)throw new Error('Phiên hoặc lớp đã thay đổi.');};
    let saved=0, savedStudents=0, failure='';
    setIsImportingVnedu(true);
    try {
      for(const [studentId, group] of groups) {
        guard();
        await runTransaction(db,async tx=>{
          guard();
          const studentRef=doc(db,'users',uid,'workspaces',ws,'students',studentId);
          const studentSnap=await tx.get(studentRef);
          const st=studentSnap.data() as StudentRecord|undefined;
          if(!studentSnap.exists()||!st||group.some(e=>e.code!==st.code||normalizeNameForCompare(e.fullName)!==normalizeNameForCompare(st.fullName)))throw new Error('Hồ sơ học sinh vừa thay đổi; tải lại để đối chiếu.');
          const refs=group.map(e=>doc(db,'users',uid,'workspaces',ws,'scores',e.docId));
          const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
          const patches=group.map((e,i)=>{
            const existing=snaps[i].exists()?snaps[i].data():undefined;
            const label=getVneduSubjectLabel(e.subject,semester);
            if(existing&&(existing.ownerUid!==uid||existing.code!==st.code||existing.subject!==label))throw new Error('Bản ghi không đúng lớp/học sinh/môn/kỳ.');
            const old=existing as SubjectScoreRecord|undefined;
            if(finalScoreFingerprint(old)!==e.expected)throw new Error('Kết quả đã thay đổi trên máy chủ. Xem lại bảng trước khi lưu.');
            return {label,patch:finalResultPatch(e.value,old)};
          });
          guard();
          patches.forEach(({label,patch},i)=>{
            const common={...patch,updatedBy:classConfig.teacherName,updatedAt:serverTimestamp()};
            if(snaps[i].exists())tx.update(refs[i],common);
            else tx.set(refs[i],{...common,ownerUid:uid,code:st.code,fullName:st.fullName,team:Number(st.team),subject:label,tx1:null,tx2:null,gk:null,ck:null,createdAt:serverTimestamp()});
          });
          // Keep a record of each successful student in the same transaction, even if a later student fails.
          tx.set(doc(collection(db,'users',uid,'workspaces',ws,'vnedu_imports')),{ownerUid:uid,subject:`Tổng kết ${semester} (${group.length} môn)`,studentCount:1,importedBy:`GVCN ${classConfig.teacherName}`,importedAtMs:Date.now(),createdAt:serverTimestamp()});
        });
        saved+=group.length;savedStudents++;
      }
    } catch(e) {failure=e instanceof Error?e.message:'Không thể lưu.';}
    finally {setIsImportingVnedu(false);}
    if(failure)throw new Error(`Đã xác nhận lưu ${saved}/${entries.length} ô (${savedStudents} học sinh). Đã dừng khi gặp lỗi: ${failure} Hãy làm mới dữ liệu và đối chiếu phần còn lại trước khi thử tiếp.`);
    return `Đã lưu ${saved} kết quả của ${savedStudents} học sinh cho ${semester}. Không thay đổi các đầu điểm chi tiết.`;
  };

  const handleConfirmVneduImport = async () => {
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới có quyền xác nhận nhập bảng điểm chính thức.', 'error');
      return;
    }

    if (vneduAnalysis.mappingConflicts.length > 0 || vneduAnalysis.unclassifiedColumns.length > 0) {
      showToast(
        'Vui lòng xử lý xong các cột bị trùng ánh xạ hoặc cột chưa chọn loại điểm trước khi lưu.',
        'error'
      );
      return;
    }

    const readyRows = vneduAnalysis.items.filter(
      (item) =>
        item.canSave &&
        !vneduDeselectedRows[item.excelRowNumber] &&
        item.matchedStudent &&
        item.mergedPayload
    );
    if (readyRows.length === 0) {
      showToast('Chưa có học sinh nào được tích chọn hợp lệ để lưu điểm.', 'error');
      return;
    }

    const importSubject = selectedVneduSubject || classConfig.subject || 'Toán';
    const importSubjectSlug = normalizeSlug(importSubject, 'toan').slice(0, 60);
    const subjectLabelWithSemester = getVneduSubjectLabel(importSubject, selectedVneduSemester);

    setIsImportingVnedu(true);
    try {
      const nextLinks: VneduVerifiedLinkStore = { ...vneduConfirmedIdLinks };
      let linksUpdated = false;
      const savedExcelRows = new Set<number>();
      const nowMs = Date.now();

      for (const item of readyRows) {
        const target = item.matchedStudent!;
        const payload = item.mergedPayload!;
        const scoreDocId = getVneduScoreDocId(target.code, importSubjectSlug, selectedVneduSemester);
        const scoreRef = doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'scores', scoreDocId);
        const existingScore = await getDoc(scoreRef);

        if (existingScore.exists()) {
          await updateDoc(scoreRef, {
            fullName: target.fullName,
            team: Number(target.team),
            tx1: payload.tx1,
            tx2: payload.tx2,
            gk: payload.gk,
            ck: payload.ck,
            avg: payload.avg,
            note: payload.compiledNote,
            updatedBy: classConfig.teacherName,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(scoreRef, {
            ownerUid: user.uid,
            code: target.code,
            fullName: target.fullName,
            team: Number(target.team),
            subject: subjectLabelWithSemester,
            tx1: payload.tx1,
            tx2: payload.tx2,
            gk: payload.gk,
            ck: payload.ck,
            avg: payload.avg,
            note: payload.compiledNote,
            updatedBy: classConfig.teacherName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Ghi nhớ liên kết Mã vnEdu <-> studentId theo lớp/trường/năm học cho các lần nhập sau
        const shouldSaveLink =
          Boolean(item.vneduCode) &&
          (item.resolution.type === 'confirm'
            ? item.resolution.saveLink
            : item.status === 'matched_auto' || item.status === 'matched_by_code');

        if (shouldSaveLink) {
          const codeKey = item.vneduCode.toUpperCase();
          nextLinks[codeKey] = {
            vneduCode: codeKey,
            studentId: target.id,
            studentName: target.fullName,
            schoolName: classConfig.schoolName,
            className: classConfig.className,
            schoolYear: classConfig.schoolYear,
            verifiedAt: nowMs,
          };
          linksUpdated = true;
          savedExcelRows.add(item.excelRowNumber);
        }
      }

      if (linksUpdated) {
        persistVneduIdLinks(nextLinks);
        setVneduRowResolutions((prev) => {
          const next = { ...prev };
          savedExcelRows.forEach((rowNum) => {
            delete next[rowNum];
          });
          return next;
        });
      }

      const importedColsSummary = [
        ...vneduAnalysis.txOrders.map((o) => `TX${o}`),
        ...(vneduAnalysis.hasGkMapped ? ['GK'] : []),
        ...(vneduAnalysis.hasCkMapped ? ['CK'] : []),
        ...(vneduAnalysis.hasAvgHkMapped ? ['ĐTB HK'] : []),
        ...(vneduAnalysis.hasAvgCnMapped ? ['ĐTB CN'] : []),
      ]
        .slice(0, 6)
        .join(', ');
      const logSubjectLabel = importedColsSummary
        ? `${subjectLabelWithSemester} [${importedColsSummary}]`.slice(0, 100)
        : subjectLabelWithSemester.slice(0, 100);

      await addDoc(collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'vnedu_imports'), {
        ownerUid: user.uid,
        subject: logSubjectLabel,
        studentCount: readyRows.length,
        importedBy: `GVCN ${classConfig.teacherName}`,
        importedAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });

      const skipped = vneduAnalysis.summary.totalRows - readyRows.length;
      showToast(
        skipped > 0
          ? `Đã lưu bảng điểm ${subjectLabelWithSemester} cho ${readyRows.length} HS đã khớp (${skipped} dòng chưa khớp/lỗi đã được bỏ qua)!`
          : `Đã lưu chính thức bảng điểm ${subjectLabelWithSemester} cho ${readyRows.length}/${vneduAnalysis.summary.totalRows} học sinh!`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/scores`);
    } finally {
      setIsImportingVnedu(false);
    }
  };

  const handleSaveGrade12Profile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn' || !editingGrade12Student) return;
    try {
      const g12Ref = doc(
        db,
        'users',
        user.uid,
        'workspaces',
        classWorkspaceId,
        'grade12',
        editingGrade12Student.code
      );
      const existing = await getDoc(g12Ref);
      if (existing.exists()) {
        await updateDoc(g12Ref, {
          studentName: editingGrade12Student.fullName,
          examBlock: grade12Form.examBlock,
          targetUniversity: grade12Form.targetUniversity,
          targetMajor: grade12Form.targetMajor,
          mockScore1: grade12Form.mockScore1,
          mockScore2: grade12Form.mockScore2,
          readiness: grade12Form.readiness,
          teacherNote: grade12Form.teacherNote,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(g12Ref, {
          ownerUid: user.uid,
          studentCode: editingGrade12Student.code,
          studentName: editingGrade12Student.fullName,
          examBlock: grade12Form.examBlock,
          targetUniversity: grade12Form.targetUniversity,
          targetMajor: grade12Form.targetMajor,
          mockScore1: grade12Form.mockScore1,
          mockScore2: grade12Form.mockScore2,
          readiness: grade12Form.readiness,
          teacherNote: grade12Form.teacherNote,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setEditingGrade12Student(null);
      showToast(`Đã cập nhật hồ sơ định hướng lớp 12 cho em ${editingGrade12Student.fullName}!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/grade12/${editingGrade12Student.code}`);
    }
  };

  const handleRunGeminiAnalysis = async () => {
    if (students.length === 0) {
      showToast('Cần có dữ liệu học sinh đã xác nhận trước khi phân tích.', 'error');
      return;
    }
    setIsGeneratingAiAnalysis(true);
    try {
      const summaryLines = students
        .map((st, idx) => {
          const sc =
            subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Học kỳ II')] ||
            subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Học kỳ I')] ||
            subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Cả năm')] ||
            subjectScores[`${st.code}_${activeSubjectSlug}`];
          const g12 = grade12Profiles[st.code];
          const lockedWeeks = weeklySnapshots.map((w) => w.records?.[st.code]?.rank).filter(Boolean);
          const teamLabel = Number(st.team) >= 1 && Number(st.team) <= 4 ? `Tổ ${st.team}` : 'Chưa phân tổ';
          return `- HS #${String(st.rosterOrder || idx + 1).padStart(2, '0')} (${teamLabel}): ĐTB ${classConfig.subject}=${sc?.avg ?? 'Chưa có'}, Thi đua tuần đã chốt=[${lockedWeeks.join(',') || 'Chưa chốt'}], Khối thi=${g12?.examBlock || 'Chưa cập nhật'}`;
        })
        .join('\n');

      const prompt = `Bạn là trợ lý sư phạm cho GVCN lớp ${classConfig.className}, trường ${classConfig.schoolName}.
Phạm vi yêu cầu: ${aiAnalysisScope}.
Dưới đây là DỮ LIỆU TỔNG HỢP ĐÃ ẨN DANH (tuyệt đối không tự bịa thêm số liệu, không tự kết luận mức rèn luyện cuối kỳ thay giáo viên):
- Sĩ số: ${stats.totalStudents} học sinh.
- ĐTB môn ${classConfig.subject}: ${stats.avgSubjectScore ?? 'Chưa có'}.
- Số tuần thi đua đã chốt: ${weeklySnapshots.length} tuần.
Chi tiết từng mã học sinh ẩn danh:
${summaryLines}

Hãy viết báo cáo phân tích ngắn gọn, nhân văn bằng tiếng Việt gồm 3 mục:
1. Điểm sáng và sự tiến bộ nổi bật của tập thể lớp.
2. Nhóm học sinh cần quan tâm hỗ trợ học tập bộ môn hoặc ôn thi tốt nghiệp THPT (chỉ nêu theo mã HS #xx đúng theo số liệu trên).
3. Gợi ý 3 hoạt động sinh hoạt chủ nhiệm / phụ đạo thiết thực cho tuần tới.`;

      const preferredModel = getStoredPreferredGeminiModel(user?.uid);
      const result = await fetchAuthenticatedJson<{ text?: string; error?: string; code?: string }>(
        '/api/gemini/analyze',
        {
          method: 'POST',
          body: preferredModel
            ? { prompt, classId: classWorkspaceId, model: preferredModel }
            : { prompt, classId: classWorkspaceId },
          timeoutMs: 54_000,
        }
      );
      if (!result.ok || !result.data) {
        if (
          result.code === 'GEMINI_KEY_NOT_CONNECTED' ||
          result.code === 'GEMINI_KEY_RECONNECT_REQUIRED' ||
          result.code === 'API_KEY_INVALID' ||
          result.code === 'UNAUTHENTICATED' ||
          result.code === 'ACCESS_TOKEN_TYPE_UNSUPPORTED' ||
          result.code === 'MODEL_NOT_FOUND'
        ) {
          setShowGeminiKeyModal(true);
        }
        throw new Error(result.error || 'Không nhận được phản hồi từ máy chủ AI.');
      }
      setAiAnalysisResult(result.data.text || '');
      showToast('Gemini AI đã hoàn tất phân tích dữ liệu thật!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phân tích AI.';
      showToast(msg, 'error');
    } finally {
      setIsGeneratingAiAnalysis(false);
    }
  };

  const handleGenerateParentComm = async () => {
    const st = students.find((s) => s.id === selectedCommStudentId);
    if (!st) return;
    setIsGeneratingComm(true);
    try {
      const sc = subjectScores[`${st.code}_${activeSubjectSlug}`];
      const lockedWeeks = weeklySnapshots.map((w) => `${w.weekLabel}:${w.records?.[st.code]?.rank || '?'}`);
      const purposeMap: Record<string, string> = {
        praise: 'Khen ngợi sự tiến bộ và ý thức tích cực',
        grade12_consult: 'Trao đổi phối hợp ôn thi tốt nghiệp THPT lớp 12',
        study_support: 'Phối hợp động viên, hỗ trợ phương pháp học tập',
        attendance_remind: 'Nhắc nhở tế nhị về chuyên cần và nề nếp',
      };
      const toneMap: Record<string, string> = {
        warm: 'Gần gũi, chân thành, khích lệ phụ huynh',
        formal: 'Trang trọng, chuẩn mực hành chính nhà trường',
      };

      const prompt = `GVCN: ${classConfig.teacherName}, Lớp ${classConfig.className}, Trường ${classConfig.schoolName}.
Học sinh: ${st.fullName} (Mã ${st.code}, Tổ ${st.team}).
Mục đích: ${purposeMap[commPurpose] || commPurpose}.
Giọng văn: ${toneMap[commTone] || commTone}.
Điểm môn ${classConfig.subject}: ${sc?.avg ?? 'Chưa nhập'}.
Thi đua tuần: ${lockedWeeks.join(', ') || 'Chưa chốt tuần'}.
Ghi chú thêm của GVCN: ${commExtraContext || 'Không có'}.`;

      const preferredModel = getStoredPreferredGeminiModel(user?.uid);
      const result = await fetchAuthenticatedJson<{
        message?: string;
        reportCardDraft?: string;
        error?: string;
        code?: string;
      }>('/api/gemini/parent-comm', {
        method: 'POST',
        body: preferredModel ? { prompt, model: preferredModel } : { prompt },
        timeoutMs: 54_000,
      });
      if (!result.ok || !result.data) {
        if (
          result.code === 'GEMINI_KEY_NOT_CONNECTED' ||
          result.code === 'GEMINI_KEY_RECONNECT_REQUIRED' ||
          result.code === 'API_KEY_INVALID' ||
          result.code === 'UNAUTHENTICATED' ||
          result.code === 'ACCESS_TOKEN_TYPE_UNSUPPORTED' ||
          result.code === 'MODEL_NOT_FOUND'
        ) {
          setShowGeminiKeyModal(true);
        }
        throw new Error(result.error || 'Không gọi được trợ lý AI soạn tin nhắn.');
      }
      setGeneratedMessage(result.data.message || '');
      setGeneratedReportCardDraft(result.data.reportCardDraft || '');
      showToast('Gemini AI đã soạn xong tin nhắn phụ huynh & nhận xét học bạ!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi soạn thảo AI.';
      showToast(msg, 'error');
    } finally {
      setIsGeneratingComm(false);
    }
  };

  // Trợ lý Nhận xét Sư phạm AI — Lưu minh chứng GVCN, Nhận xét học bạ và Bản nháp tin nhắn PH (chỉ GVCN)
  const handleSavePedagogicalObservation = async (record: PedagogicalObservationRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới được xác nhận minh chứng sư phạm.', 'error');
      return;
    }
    const docRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'pedagogical_observations',
      record.id
    );
    try {
      const existingSnap = await getDoc(docRef);
      const mutablePayload: Record<string, unknown> = {
        moetCode: (record.moetCode || '').slice(0, 60),
        officialConduct: record.officialConduct || '',
        officialAcademic: record.officialAcademic || '',
        verifiedStrengths: (record.verifiedStrengths || '').slice(0, 1200),
        verifiedImprovements: (record.verifiedImprovements || '').slice(0, 1200),
        verifiedAchievements: (record.verifiedAchievements || '').slice(0, 1000),
        verifiedIncidentNote: (record.verifiedIncidentNote || '').slice(0, 1200),
        incidentStatus: record.incidentStatus || 'none',
        sourceLabel: (record.sourceLabel || 'GVCN xác nhận trực tiếp').slice(0, 200),
        confirmedByEmail: (record.confirmedByEmail || user.email || 'gvcn').slice(0, 200),
        confirmedAtMs: record.confirmedAtMs || Date.now(),
        updatedAt: serverTimestamp(),
      };
      if (existingSnap.exists()) {
        await updateDoc(docRef, mutablePayload);
      } else {
        await setDoc(docRef, {
          ownerUid: user.uid,
          studentId: record.studentId.slice(0, 60),
          studentCode: record.studentCode.slice(0, 40),
          semester: record.semester,
          ...mutablePayload,
          createdAt: serverTimestamp(),
        });
      }
      showToast('Đã lưu & xác nhận minh chứng sư phạm của GVCN.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/pedagogical_observations/${record.id}`
      );
      showToast('Không thể lưu minh chứng sư phạm. Vui lòng thử lại.', 'error');
    }
  };

  const handleSaveReportCardComment = async (record: ReportCardCommentRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới được lưu hoặc duyệt nhận xét học bạ.', 'error');
      return;
    }
    const docRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'report_card_comments',
      record.id
    );
    try {
      const existingSnap = await getDoc(docRef);
      const mutablePayload: Record<string, unknown> = {
        moetCode: (record.moetCode || '').slice(0, 60),
        studentName: record.studentName.slice(0, 150),
        ...(typeof record.rosterOrder === 'number' ? { rosterOrder: record.rosterOrder } : {}),
        schoolYear: (record.schoolYear || classConfig.schoolYear).slice(0, 40),
        lengthMode: record.lengthMode,
        schoolTemplate: (record.schoolTemplate || '').slice(0, 400),
        maxChars: typeof record.maxChars === 'number' ? Math.max(0, Math.min(2000, record.maxChars)) : 0,
        currentDraft: record.currentDraft.slice(0, 2000),
        teacherEdited: Boolean(record.teacherEdited),
        status: record.status,
        ...(record.approvedByEmail ? { approvedByEmail: record.approvedByEmail.slice(0, 200) } : {}),
        ...(typeof record.approvedAtMs === 'number' ? { approvedAtMs: record.approvedAtMs } : {}),
        versions: (record.versions || []).slice(0, 15),
        updatedAt: serverTimestamp(),
      };
      if (existingSnap.exists()) {
        await updateDoc(docRef, mutablePayload);
      } else {
        await setDoc(docRef, {
          ownerUid: user.uid,
          studentId: record.studentId.slice(0, 60),
          studentCode: record.studentCode.slice(0, 40),
          semester: record.semester,
          ...mutablePayload,
          createdAt: serverTimestamp(),
        });
      }
      showToast(
        record.status === 'approved_locked'
          ? `Đã duyệt & khóa nhận xét học bạ chính thức cho ${record.studentName}!`
          : `Đã lưu bản nháp nhận xét học bạ cho ${record.studentName}.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/report_card_comments/${record.id}`
      );
      showToast('Không thể lưu nhận xét học bạ. Vui lòng thử lại.', 'error');
    }
  };

  const handleSaveParentMessage = async (record: ParentMessageRecord) => {
    if (!user || sessionKind !== 'teacher' || activeRoleId !== 'gvcn') {
      showToast('Chỉ GVCN mới được lưu bản nháp tin nhắn phụ huynh.', 'error');
      return;
    }
    const docRef = doc(
      db,
      'users',
      user.uid,
      'workspaces',
      classWorkspaceId,
      'parent_messages',
      record.id
    );
    try {
      const existingSnap = await getDoc(docRef);
      const mutablePayload: Record<string, unknown> = {
        moetCode: (record.moetCode || '').slice(0, 60),
        studentName: record.studentName.slice(0, 150),
        recipientName: (record.recipientName || '').slice(0, 150),
        purpose: record.purpose,
        salutation: (record.salutation || 'Kính gửi quý phụ huynh,').slice(0, 180),
        tone: record.tone,
        incidentStatus: record.incidentStatus || 'none',
        currentDraft: record.currentDraft.slice(0, 3000),
        teacherEdited: Boolean(record.teacherEdited),
        status: record.status,
        ...(record.approvedByEmail ? { approvedByEmail: record.approvedByEmail.slice(0, 200) } : {}),
        ...(typeof record.approvedAtMs === 'number' ? { approvedAtMs: record.approvedAtMs } : {}),
        versions: (record.versions || []).slice(0, 15),
        updatedAt: serverTimestamp(),
      };
      if (existingSnap.exists()) {
        await updateDoc(docRef, mutablePayload);
      } else {
        await setDoc(docRef, {
          ownerUid: user.uid,
          studentId: record.studentId.slice(0, 60),
          studentCode: record.studentCode.slice(0, 40),
          semester: record.semester,
          ...mutablePayload,
          createdAt: serverTimestamp(),
        });
      }
      showToast(
        record.status === 'approved_ready'
          ? `Đã đánh dấu bản tin nhắn sẵn sàng sao chép cho phụ huynh em ${record.studentName}.`
          : `Đã lưu bản nháp tin nhắn phụ huynh cho em ${record.studentName}.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/parent_messages/${record.id}`
      );
      showToast('Không thể lưu bản nháp tin nhắn phụ huynh. Vui lòng thử lại.', 'error');
    }
  };

  // Trung tâm hỗ trợ học tập bộ môn handlers
  const handleAddKnowledgeTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn') return;
    if (!newTopicForm.topicName.trim() || !newTopicForm.skillName.trim()) {
      showToast('Vui lòng nhập Tên chủ đề và Dạng bài / Kỹ năng cần đạt.', 'error');
      return;
    }
    try {
      const topicId = `${activeSubjectSlug.slice(0, 16)}_TOP_${Date.now()}`.slice(0, 60);
      await setDoc(doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_topics', topicId), {
        ownerUid: user.uid,
        subjectKey: activeSubjectWorkspaceKey,
        id: topicId,
        semester: newTopicForm.semester,
        topicName: newTopicForm.topicName.trim(),
        skillName: newTopicForm.skillName.trim(),
        requirement: newTopicForm.requirement.trim(),
        createdBy: classConfig.teacherName,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewTopicForm((prev) => ({ ...prev, skillName: '', requirement: '' }));
      showToast(`Đã thêm nội dung kiến thức vào môn ${classConfig.subject}!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/subject_topics`);
    }
  };

  const handleUpdateKnowledgeTopic = async (
    topicId: string,
    updated: { semester: string; topicName: string; skillName: string; requirement: string }
  ): Promise<boolean> => {
    if (!user || activeRoleId !== 'gvcn') return false;
    if (!updated.topicName.trim() || !updated.skillName.trim()) {
      showToast('Vui lòng nhập đầy đủ Tên chủ đề và Kỹ năng cần đạt.', 'error');
      return false;
    }
    try {
      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_topics', topicId),
        {
          semester: updated.semester,
          topicName: updated.topicName.trim(),
          skillName: updated.skillName.trim(),
          requirement: updated.requirement.trim(),
          updatedAt: serverTimestamp(),
        }
      );
      showToast('Đã cập nhật chủ đề kiến thức!');
      return true;
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/subject_topics/${topicId}`
      );
      return false;
    }
  };

  const handleDeleteKnowledgeTopic = async (topicId: string, skillName: string) => {
    if (!user || activeRoleId !== 'gvcn') return;
    try {
      await deleteDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_topics', topicId)
      );
      showToast(`Đã xóa chủ đề / kỹ năng "${skillName}".`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/workspaces/${classWorkspaceId}/subject_topics/${topicId}`
      );
    }
  };

  const handleApplyBatchQuickCheckLevel = (level: QuickCheckLevel) => {
    if (qcSelectedIds.length === 0) {
      showToast('Hãy chọn ít nhất 1 học sinh để cập nhật hàng loạt.', 'error');
      return;
    }
    setQcDraftMap((prev) => {
      const next = { ...prev };
      qcSelectedIds.forEach((code) => {
        next[code] = { ...(next[code] || {}), level };
      });
      return next;
    });
    showToast(`Đã gán mức đánh giá cho ${qcSelectedIds.length} học sinh được chọn.`);
  };

  const handleSaveQuickChecks = async () => {
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ giáo viên bộ môn / GVCN mới có quyền xác nhận đánh giá hiểu bài.', 'error');
      return;
    }
    const topicObj = knowledgeTopics.find((t) => t.id === qcTopicId);
    if (!topicObj) {
      showToast('Vui lòng chọn Chủ đề & Nội dung kiến thức trước khi lưu.', 'error');
      return;
    }

    const entriesToSave = students.filter((st) => {
      const d = qcDraftMap[st.code];
      return d && d.level && d.level !== 'unassessed';
    });

    if (entriesToSave.length === 0) {
      showToast('Chưa có học sinh nào được đánh giá.', 'error');
      return;
    }

    setIsSavingQuickCheck(true);
    try {
      for (const st of entriesToSave) {
        const draft = qcDraftMap[st.code];
        const recordId = `${activeSubjectSlug.slice(0, 14)}_${qcDate}_${topicObj.id.slice(0, 28)}_${st.code}`.slice(0, 120);
        const qcRef = doc(
          db,
          'users',
          user.uid,
          'workspaces',
          classWorkspaceId,
          'subject_quick_checks',
          recordId
        );
        const existingQc = await getDoc(qcRef);
        if (existingQc.exists()) {
          await updateDoc(qcRef, {
            evidenceType: qcEvidenceType,
            level: draft.level,
            note: (draft.note || '').trim(),
            confirmedBy: classConfig.teacherName,
            timestampMs: Date.now(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(qcRef, {
            ownerUid: user.uid,
            subjectKey: activeSubjectWorkspaceKey,
            date: qcDate,
            topicId: topicObj.id,
            topicName: topicObj.topicName,
            skillName: topicObj.skillName,
            semester: topicObj.semester,
            studentCode: st.code,
            studentName: st.fullName,
            team: Number(st.team),
            evidenceType: qcEvidenceType,
            level: draft.level,
            note: (draft.note || '').trim(),
            confirmedBy: classConfig.teacherName,
            timestampMs: Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      showToast(`Đã xác nhận đánh giá hiểu bài cho ${entriesToSave.length} học sinh!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/workspaces/${classWorkspaceId}/subject_quick_checks`);
    } finally {
      setIsSavingQuickCheck(false);
    }
  };

  const handleSaveErrorLogs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || activeRoleId !== 'gvcn') {
      showToast('Chỉ giáo viên giảng dạy mới có quyền ghi nhận sổ tay lỗi sai.', 'error');
      return;
    }
    if (errSelectedStudentCodes.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 học sinh mắc lỗi cần ghi nhận.', 'error');
      return;
    }
    const topicObj = knowledgeTopics.find((t) => t.id === errTopicId);
    if (!topicObj) {
      showToast('Vui lòng chọn nội dung kiến thức liên quan.', 'error');
      return;
    }
    const finalCategory =
      errCategory === 'Lỗi khác do giáo viên nhập'
        ? errCustomCategory.trim() || 'Lỗi khác'
        : errCategory;

    setIsSavingErrorLog(true);
    try {
      for (const code of errSelectedStudentCodes) {
        const st = students.find((s) => s.code === code);
        if (!st) continue;
        await addDoc(
          collection(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_error_logs'),
          {
            ownerUid: user.uid,
            subjectKey: activeSubjectWorkspaceKey,
            date: errDate,
            topicId: topicObj.id,
            topicName: topicObj.topicName,
            skillName: topicObj.skillName,
            semester: topicObj.semester,
            studentCode: st.code,
            studentName: st.fullName,
            team: Number(st.team),
            errorCategory: finalCategory,
            note: errNote.trim(),
            remedy: errRemedy.trim(),
            status: 'unfixed',
            recordedBy: classConfig.teacherName,
            timestampMs: Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        );
      }
      setErrNote('');
      setErrRemedy('');
      setErrSelectedStudentCodes([]);
      showToast(`Đã ghi nhận lỗi "${finalCategory}" cho ${errSelectedStudentCodes.length} học sinh!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/workspaces/${classWorkspaceId}/subject_error_logs`);
    } finally {
      setIsSavingErrorLog(false);
    }
  };

  const handleToggleErrorFixedStatus = async (errItem: ErrorLogRecord) => {
    if (!user || activeRoleId !== 'gvcn') return;
    try {
      const nextStatus = errItem.status === 'fixed' ? 'unfixed' : 'fixed';
      await updateDoc(
        doc(db, 'users', user.uid, 'workspaces', classWorkspaceId, 'subject_error_logs', errItem.id),
        {
          status: nextStatus,
          fixedAt: nextStatus === 'fixed' ? new Date().toISOString().split('T')[0] : null,
          updatedAt: serverTimestamp(),
        }
      );
      showToast(
        nextStatus === 'fixed'
          ? 'Đã đánh dấu học sinh khắc phục xong lỗi!'
          : 'Đã chuyển lại trạng thái Chưa sửa.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/workspaces/${classWorkspaceId}/subject_error_logs/${errItem.id}`);
    }
  };

  const exportCsvFile = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const escapeCell = (val: string | number) => {
      const str = val === null || val === undefined ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvContent =
      '\uFEFF' + [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Đã xuất tệp ${filename}!`);
  };

  // Thống kê tổng hợp đồng bộ 100% với sĩ số lớp hiện tại, phân tổ, đa học kỳ vnEdu & ngưỡng cảnh báo sớm
  const stats = useMemo(() => {
    const totalStudents = students.length;
    const pendingTickets = tickets.filter((t) => t.status === 'pending' && !(t.type==='kiem_tra_ve_sinh'&&t.hygieneData?.kind===HYGIENE_INFORMATION_KIND));
    const approvedTickets = tickets.filter((t) => t.status === 'approved');
    const approvedFundTickets = approvedTickets.filter((t) => t.type === 'thu_chi');
    const totalIncome = approvedFundTickets
      .filter((t) => t.category === 'Thu quỹ')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const totalExpense = approvedFundTickets
      .filter((t) => t.category === 'Chi quỹ')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    // Ánh xạ tối đa 1 bản ghi điểm bộ môn mới nhất cho mỗi học sinh hiện có (hỗ trợ cả HK2, HK1, Cả năm & mã cũ)
    const resolveStudentSubjectScore = (st: StudentRecord): SubjectScoreRecord | undefined => {
      const candidates = [
        subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Học kỳ II')],
        subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Học kỳ I')],
        subjectScores[getVneduScoreDocId(st.code, activeSubjectSlug, 'Cả năm')],
        subjectScores[`${st.code}_${activeSubjectSlug}`],
      ].filter((rec): rec is SubjectScoreRecord => Boolean(rec));
      if (candidates.length === 0) return undefined;
      return candidates.find((rec) => typeof rec.avg === 'number') || candidates[0];
    };

    const validScores: number[] = [];
    let gioi = 0;
    let kha = 0;
    let trungBinh = 0;
    let canHoTro = 0;
    let unscored = 0;
    let zeroScore = 0;
    let invalidScore = 0;
    let decliningCount = 0;
    let improvingCount = 0;

    const studentScoreMap = new Map<string, SubjectScoreRecord | undefined>();
    const studentTrendMap = new Map<string, 'declining' | 'improving' | 'stable'>();

    for (const st of students) {
      const sc = resolveStudentSubjectScore(st);
      studentScoreMap.set(st.id, sc);

      if (!sc || sc.avg === null || sc.avg === undefined) {
        unscored++;
        studentTrendMap.set(st.id, 'stable');
        continue;
      }

      const avgVal = Number(sc.avg);
      if (Number.isNaN(avgVal) || avgVal < 0 || avgVal > 10) {
        invalidScore++;
        studentTrendMap.set(st.id, 'stable');
        continue;
      }

      validScores.push(avgVal);
      if (avgVal === 0) zeroScore++;
      if (avgVal >= 8.0) gioi++;
      else if (avgVal >= 6.5) kha++;
      else if (avgVal >= 5.0) trungBinh++;
      else canHoTro++;

      // Đánh giá xu hướng tiến bộ / giảm điểm từ CK vs GK hoặc GK vs TB TX
      const txList = [sc.tx1, sc.tx2].filter(
        (v): v is number => typeof v === 'number' && !Number.isNaN(v) && v >= 0 && v <= 10
      );
      const txMean = txList.length > 0 ? txList.reduce((a, b) => a + b, 0) / txList.length : null;
      let delta: number | null = null;
      if (typeof sc.ck === 'number' && typeof sc.gk === 'number') {
        delta = sc.ck - sc.gk;
      } else if (typeof sc.gk === 'number' && txMean !== null) {
        delta = sc.gk - txMean;
      }
      if (delta !== null && delta <= -1.0) {
        decliningCount++;
        studentTrendMap.set(st.id, 'declining');
      } else if (delta !== null && delta >= 1.0) {
        improvingCount++;
        studentTrendMap.set(st.id, 'improving');
      } else {
        studentTrendMap.set(st.id, 'stable');
      }
    }

    const avgSubjectScore =
      validScores.length > 0
        ? (validScores.reduce((sum, v) => sum + v, 0) / validScores.length).toFixed(2)
        : null;

    const assignedTeamCount = students.filter(
      (s) => Number(s.team) >= 1 && Number(s.team) <= 4
    ).length;
    const unassignedTeamCount = totalStudents - assignedTeamCount;

    const latestLocked = weeklySnapshots.length > 0 ? weeklySnapshots[weeklySnapshots.length - 1] : null;
    const latestLockedWeekLabel = latestLocked ? latestLocked.weekLabel : null;
    const latestLockedTotal = latestLocked
      ? (latestLocked.teamStats || []).reduce((sum, t) => sum + Number(t.lockedSize || 0), 0)
      : null;

    const teamStandings = [1, 2, 3, 4]
      .map((teamNum) => {
        const members = students.filter((s) => Number(s.team) === teamNum);
        const lockedTeamInfo = latestLocked?.teamStats?.find((t) => t.team === teamNum);
        return {
          team: teamNum,
          memberCount: members.length,
          currentMemberCount: members.length,
          lockedMemberCount: lockedTeamInfo ? Number(lockedTeamInfo.lockedSize) : null,
          countA: lockedTeamInfo ? lockedTeamInfo.countA : 0,
          countB: lockedTeamInfo ? lockedTeamInfo.countB : 0,
          countC: lockedTeamInfo ? lockedTeamInfo.countC : 0,
          rateA: lockedTeamInfo ? lockedTeamInfo.rateA : 0,
        };
      })
      .sort((a, b) => b.rateA - a.rateA || a.team - b.team);

    const scoreDistribution = {
      gioi,
      kha,
      trungBinh,
      canHoTro,
      unscored,
      zeroScore,
      invalidScore,
      decliningCount,
      improvingCount,
    };

    const earlyWarnings = students
      .map((st) => {
        const sc = studentScoreMap.get(st.id);
        const trend = studentTrendMap.get(st.id);
        const reasons: string[] = [];
        const meritVal = Number(st.meritPoints ?? 100);
        if (meritVal < earlyWarningMeritThreshold) {
          reasons.push(`Rèn luyện ${meritVal}đ (< ${earlyWarningMeritThreshold})`);
        }
        if (sc && typeof sc.avg === 'number' && !Number.isNaN(sc.avg)) {
          if (sc.avg < 0 || sc.avg > 10) {
            reasons.push(`Điểm bất thường (${sc.avg})`);
          } else if (sc.avg < earlyWarningScoreThreshold) {
            reasons.push(
              `ĐTB ${classConfig.subject}: ${sc.avg.toFixed(1)} (< ${earlyWarningScoreThreshold.toFixed(1)})`
            );
          }
        }
        if (trend === 'declining') {
          reasons.push('Xu hướng giảm điểm');
        }
        return { ...st, reasons };
      })
      .filter((w) => w.reasons.length > 0);

    return {
      totalStudents,
      assignedTeamCount,
      unassignedTeamCount,
      latestLockedWeekLabel,
      latestLockedTotal,
      pendingCount: pendingTickets.length,
      approvedCount: approvedTickets.length,
      fundBalance: Number(classConfig.fundBalance || 0),
      totalIncome,
      totalExpense,
      approvedFundTickets,
      avgSubjectScore,
      scoredStudentsCount: validScores.length,
      teamStandings,
      scoreDistribution,
      earlyWarnings,
    };
  }, [
    students,
    tickets,
    classConfig.fundBalance,
    classConfig.subject,
    subjectScores,
    activeSubjectSlug,
    weeklySnapshots,
    earlyWarningScoreThreshold,
    earlyWarningMeritThreshold,
  ]);

  const filteredStudents = useMemo(() => {
    const q = searchStudent.toLowerCase().trim();
    return students.filter((s) => {
      const matchSearch =
        !q ||
        (s.fullName || '').toLowerCase().includes(q) ||
        (s.code || '').toLowerCase().includes(q) ||
        (s.moetCode || '').toLowerCase().includes(q);
      const matchTeam =
        filterTeam === 'all'
          ? true
          : filterTeam === '0'
            ? !(Number(s.team) >= 1 && Number(s.team) <= 4)
            : String(s.team) === String(filterTeam);
      return matchSearch && matchTeam;
    });
  }, [students, searchStudent, filterTeam]);

  // Màn hình chờ kết nối Firebase Auth
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="text-lg font-bold text-slate-800">Đang kết nối Firebase Authentication & Firestore...</h2>
        <p className="text-sm text-slate-500 mt-1">GVCN 360 AI PRO – Trợ lý chủ nhiệm thông minh</p>
      </div>
    );
  }

  // Trang chào công khai & cổng đăng nhập 2 lựa chọn khi chưa đăng nhập
  if (!user) {
    return <AuthGate authError={authError} />;
  }

  // Nhánh Cán bộ lớp thật: xác minh officer_memberships/{uid} và bắt buộc đổi mật khẩu lần đầu nếu được yêu cầu
  if (sessionKind === 'officer') {
    if (officerMembershipLoading || !officerMembership) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
          <div className="w-12 h-12 border-4 border-[#0C9BA6] border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-lg font-bold text-[#102744]">Đang xác minh quyền Cán bộ lớp...</h2>
          <p className="text-sm text-slate-500 mt-1">Kiểm tra phân quyền lớp học thực tế trên Cloud Firestore</p>
        </div>
      );
    }

    if (officerMembership.mustChangePassword) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-slate-100">
          <OfficerChangePasswordModal
            open
            forced
            nickname={officerMembership.nickname}
            studentName={officerMembership.studentName}
            onSuccess={handleOfficerPasswordChanged}
          />
        </div>
      );
    }
  } else {
    // Kiểm tra quyền giáo viên thực tế từ Firestore
    if (teacherAccessState === 'checking') {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
          <div className="w-12 h-12 border-4 border-[#0C9BA6] border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-lg font-bold text-[#102744]">Đang xác minh quyền truy cập Giáo viên...</h2>
          <p className="text-sm text-slate-500 mt-1">Kiểm tra hồ sơ phê duyệt theo tài khoản Google của bạn</p>
        </div>
      );
    }

    // Chặn hoàn toàn Gmail chưa được phê duyệt (hiển thị màn hình Chờ cấp quyền)
    if (teacherAccessState !== 'approved') {
      return (
        <PendingTeacherGate
          userEmail={user.email || ''}
          userDisplayName={user.displayName || ''}
          accessState={teacherAccessState}
          existingRequest={teacherAccessRequest}
          onSubmitRequest={handleSubmitTeacherAccessRequest}
          onRefreshStatus={handleRefreshTeacherAccessStatus}
          isSubmitting={isSubmittingAccessRequest}
        />
      );
    }

    // Giáo viên mới đã được duyệt nhưng chưa khởi tạo lớp đầu tiên
    if (needsFirstWorkspaceSetup) {
      return (
        <NewTeacherSetupGate
          userEmail={user.email || ''}
          defaultTeacherName={teacherAccessRequest?.displayName || user.displayName || ''}
          defaultSchool={teacherAccessRequest?.requestedSchool || ''}
          defaultClass={teacherAccessRequest?.requestedClass || ''}
          defaultSubject={teacherAccessRequest?.requestedSubject || ''}
          defaultYear={teacherAccessRequest?.requestedYear || '2026–2027'}
          onCreateFirstWorkspace={handleCreateFirstTeacherWorkspace}
          isSaving={isCreatingFirstWorkspace}
        />
      );
    }

    // Chờ tải cấu hình lớp học chính thức của giáo viên trước khi mở Dashboard
    if (!classConfigLoaded || !classWorkspaceId) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
          <div className="w-12 h-12 border-4 border-[#0C9BA6] border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-lg font-bold text-[#102744]">Đang tải không gian lớp học của bạn...</h2>
          <p className="text-sm text-slate-500 mt-1">GVCN 360 AI PRO – Trợ lý chủ nhiệm thông minh</p>
        </div>
      );
    }

    // Bước 2: Sau khi đăng nhập Google thành công, nếu giáo viên chưa kết nối Gemini API key cá nhân
    if (geminiKeyStatus.loading && !geminiKeyStatus.loaded) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
          <div className="w-12 h-12 border-4 border-[#0C9BA6] border-t-transparent rounded-full animate-spin mb-4" />
          <h2 className="text-lg font-bold text-[#102744]">Đang kiểm tra kết nối Gemini AI cá nhân...</h2>
          <p className="text-sm text-slate-500 mt-1">Bảo mật riêng theo tài khoản giáo viên</p>
        </div>
      );
    }

    if (geminiKeyStatus.loaded && !geminiKeyStatus.connected && geminiStep2DismissedUid !== user.uid) {
      return (
        <GeminiKeySetupPanel
          mode="step2_screen"
          teacherEmail={user.email || ''}
          teacherName={user.displayName || user.email || classConfig.teacherName || 'Giáo viên'}
          classLabel={classConfig.className ? `Lớp ${classConfig.className}` : undefined}
          keyStatus={geminiKeyStatus}
          onStatusUpdated={(next) => {
            setGeminiKeyStatus(next);
            if (next.connected) {
              setGeminiStep2DismissedUid(user.uid);
            }
          }}
          onReloadStatus={reloadTeacherGeminiKeyStatus}
          onContinueWithoutAi={() => setGeminiStep2DismissedUid(user.uid)}
          onSignOut={() => void handleSignOut()}
          onToast={showToast}
        />
      );
    }
  }

  const navItems: {
    id: string;
    label: string;
    icon: typeof LayoutDashboard;
    group: string;
    count?: number;
    badge?: number;
  }[] = [
    // Không gian làm việc riêng cho Lớp trưởng (đủ 9 menu nghiệp vụ)
    { id: 'monitor_overview', label: '1. Tổng quan Lớp trưởng', icon: LayoutDashboard, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_attendance', label: '2. Điểm danh hằng ngày', icon: ClipboardCheck, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_teams', label: '3. Báo cáo 4 Tổ trưởng', icon: Users, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_emulation', label: '4. Thi đua linh hoạt 360', icon: Trophy, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_verify', label: '5. Xác minh thông tin', icon: ListChecks, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_report', label: '6. Báo cáo tình hình lớp', icon: FileText, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_tickets', label: '7. Phiếu đã gửi', icon: Send, group: 'Không gian Lớp trưởng' },
    { id: 'monitor_account', label: '9. Tài khoản', icon: UserCircle, group: 'Không gian Lớp trưởng' },
    // Không gian làm việc riêng cho Phó lao động (6 mục dashboard + báo cáo)
    { id: 'labor_dashboard', label: 'Tổng quan Phó lao động', icon: LayoutDashboard, group: 'Không gian Phó lao động' },
    { id: 'labor_schedule', label: 'Lịch trực nhật', icon: Calendar, group: 'Không gian Phó lao động' },
    { id: 'labor_hygiene', label: 'Sự việc vệ sinh', icon: ClipboardCheck, group: 'Không gian Phó lao động' },
    { id: 'labor_assets', label: 'Quản lý tài sản', icon: Award, group: 'Không gian Phó lao động' },
    { id: 'labor_collective', label: 'Lao động tập thể', icon: Users, group: 'Không gian Phó lao động' },
    { id: 'labor_report', label: 'Tổng hợp tuần', icon: FileText, group: 'Không gian Phó lao động' },
    { id: 'labor_history', label: 'Lịch sử báo cáo', icon: History, group: 'Không gian Phó lao động' },
    { id: 'dashboard', label: 'Dashboard điều hành', icon: LayoutDashboard, group: 'Quán xuyến lớp học' },
    { id: 'students', label: 'Hồ sơ học sinh', icon: Users, count: stats.totalStudents, group: 'Quán xuyến lớp học' },
    { id: 'attendance', label: 'Điểm danh hằng ngày', icon: ClipboardCheck, group: 'Quán xuyến lớp học' },
    { id: 'emulation_standards', label: 'Tiêu chuẩn thi đua A/B/C', icon: ListChecks, group: 'Thi đua & Kiểm duyệt' },
    { id: 'tickets', label: 'Báo cáo và đề xuất', icon: FilePlus2, group: 'Thi đua & Kiểm duyệt' },
    {
      id: 'moderation',
      label: 'Trung tâm kiểm duyệt',
      icon: CheckCircle2,
      badge: isFlexOnly
        ? pendingFlexibleCount
        : isAbcOnly
        ? pendingTicketsCount
        : pendingTicketsCount + pendingFlexibleCount,
      group: 'Thi đua & Kiểm duyệt',
    },
    { id: 'discipline', label: 'Thi đua cá nhân A/B/C', icon: Award, group: 'Thi đua & Kiểm duyệt' },
    { id: 'team_emulation', label: 'Thi đua 4 tổ A/B/C', icon: Trophy, group: 'Thi đua & Kiểm duyệt' },
    { id: 'semester_emulation', label: 'Tổng hợp học kỳ A/B/C', icon: Scale, group: 'Thi đua & Kiểm duyệt' },
    { id: 'emulation_history', label: 'Lịch sử điều chỉnh A/B/C', icon: History, group: 'Thi đua & Kiểm duyệt' },
    { id: 'flexible_entry', label: 'Ghi nhận Thi đua Tổ', icon: ClipboardCheck, group: 'Thi đua & Kiểm duyệt' },
    { id: 'flexible_standings', label: 'Bảng xếp hạng 4 Tổ (360)', icon: Trophy, group: 'Thi đua & Kiểm duyệt' },
    { id: 'flexible_student_profile', label: 'Hồ sơ Rèn luyện 360', icon: UserCircle, group: 'Thi đua & Kiểm duyệt' },
    { id: 'fund', label: 'Sổ quỹ lớp', icon: DollarSign, group: 'Hoạt động & Kỉ niệm lớp' },
    { id: 'plans', label: 'Kế hoạch & Chi đoàn', icon: Calendar, group: 'Hoạt động & Kỉ niệm lớp' },
    { id: 'class_memories', label: 'Góc Kỉ niệm lớp', icon: Camera, count: classMemories.length, group: 'Hoạt động & Kỉ niệm lớp' },
    { id: 'my_subject', label: `Môn tôi dạy (${classConfig.subject})`, icon: BookOpen, group: 'Công cụ giáo viên' },
    { id: 'lucky_wheel', label: 'Vòng quay may mắn – Gọi tên học sinh', icon: Aperture, group: 'Công cụ giáo viên' },
    { id: 'vnedu_import', label: 'Tổng hợp điểm học tập', icon: FileSpreadsheet, group: 'Công cụ giáo viên' },
    { id: 'grade12', label: 'Theo dõi học tập lớp 12', icon: GraduationCap, group: 'Công cụ giáo viên' },
    { id: 'ai_analysis', label: 'Phân tích học tập AI', icon: Bot, group: 'Công cụ giáo viên' },
    { id: 'parent_comm', label: 'Trợ lý Nhận xét Sư phạm AI', icon: MessageSquareHeart, group: 'Công cụ giáo viên' },
    { id: 'reports', label: 'Báo cáo & Xuất dữ liệu', icon: FileBarChart2, group: 'Công cụ giáo viên' },
    { id: 'flexible_config', label: 'Phương thức & quy chế thi đua', icon: Settings, group: 'Hệ thống' },
    { id: 'roles', label: 'Phân quyền 9 vị trí', icon: ShieldCheck, group: 'Hệ thống' },
    { id: 'gemini_key', label: 'Kết nối Gemini AI cá nhân', icon: KeyRound, group: 'Hệ thống' },
    { id: 'config', label: 'Cấu hình Lớp & Năm học', icon: Settings, group: 'Hệ thống' },
    { id: 'usage_guide', label: 'Hướng dẫn sử dụng', icon: BookOpen, group: 'Trợ giúp' },
  ];

  const roleNavItems = officerAllowedTabs
    ? navItems.filter((item) => {
        if (item.id.startsWith('monitor_') && !isMonitorActive) return false;
        if (item.id.startsWith('labor_') && !isLaborDeputyActive) return false;
        return officerAllowedTabs.has(item.id);
      })
    : navItems.filter((item) => {
        if (item.id.startsWith('monitor_') || item.id.startsWith('labor_')) return false;
        if (item.id === 'parent_comm' && !(sessionKind === 'teacher' && teacherAccessState === 'approved' && activeRoleId === 'gvcn')) return false;
        if (item.id === 'tickets' && sessionKind === 'teacher' && activeRoleId === 'gvcn' && isFlexOnly) return false;
        return true;
      });

  const visibleNavItems = roleNavItems.filter(item => modeAllowsTab(item.id));
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col md:flex-row font-sans">
      {/* Toast thông báo nổi */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm font-medium transition-all ${
            toast.type === 'error'
              ? 'bg-rose-950 text-white border-rose-700'
              : 'bg-slate-900 text-white border-teal-500'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-teal-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-72 bg-gradient-to-b from-[#0f172a] via-[#102744] to-[#0C9BA6] text-slate-100 flex-col shrink-0 border-r border-white/10 shadow-xl">
        <div className="p-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-400 to-emerald-600 flex items-center justify-center shadow-lg ring-1 ring-white/20">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-base tracking-tight text-white">GVCN 360 AI PRO</h1>
              <p className="text-xs text-teal-300 font-medium">
                {isMonitorActive
                  ? 'Không gian Lớp trưởng'
                  : isLaborDeputyActive
                  ? 'Không gian Phó lao động'
                  : 'Phiên bản Hoàn thiện • 4.2'}
              </p>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-xl bg-white/10 border border-white/15 backdrop-blur-xs text-xs space-y-1">
            <div className="flex items-center justify-between text-slate-200/80">
              <span>{classConfig.schoolName}</span>
              <span className="text-teal-300 font-semibold">{classConfig.schoolYear}</span>
            </div>
            <div className="font-bold text-sm text-white flex items-center justify-between">
              <span>Lớp {classConfig.className}</span>
              <span className="text-xs font-normal px-2 py-0.5 rounded bg-white/15 text-white border border-white/15">
                {isMonitorActive
                  ? 'Lớp trưởng'
                  : isLaborDeputyActive
                  ? 'Phó lao động'
                  : `Môn ${classConfig.subject}`}
              </span>
            </div>
            <div className="text-slate-200 pt-0.5">
              GVCN: <strong className="text-white">{classConfig.teacherName}</strong>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item, idx) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showGroupHeader = idx === 0 || visibleNavItems[idx - 1].group !== item.group;
            return (
              <React.Fragment key={item.id}>
                {showGroupHeader && (
                  <div className="px-3.5 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-teal-200/95">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  title={item.label}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all text-left ${
                    active
                      ? 'bg-white/20 text-white font-semibold border border-white/30 shadow-md backdrop-blur-xs'
                      : 'text-slate-100/90 hover:bg-white/10 hover:text-white border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className={item.id === 'lucky_wheel' ? 'leading-snug' : 'truncate'}>
                      {item.label}
                    </span>
                  </div>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-slate-950 shrink-0 shadow-xs">
                      {item.badge}
                    </span>
                  )}
                  {item.count !== undefined && (
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                        active
                          ? 'bg-[#0f172a]/45 text-white font-semibold'
                          : 'bg-[#0f172a]/35 text-slate-100'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/15 text-xs space-y-2 bg-[#0f172a]/20">
          {isRealOfficer && officerMembership ? (
            <div className="space-y-0.5">
              <div className="text-white font-bold truncate">{officerMembership.studentName}</div>
              <div className="text-teal-200/90 truncate">Nickname: {officerMembership.nickname}</div>
            </div>
          ) : (
            <div className="text-white/90 truncate font-medium" title={user.email || user.uid}>
              {user.displayName || user.email}
            </div>
          )}
          {isRealOfficer && (
            <button
              type="button"
              onClick={() => setShowOfficerChangePasswordModal(true)}
              className="w-full py-2 px-3 rounded-xl bg-teal-500/25 hover:bg-teal-500/35 border border-teal-300/30 text-white font-semibold flex items-center justify-center gap-2 transition-all"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Đổi mật khẩu</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full py-2 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold flex items-center justify-center gap-2 transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Header Mobile */}
      <header className="md:hidden bg-gradient-to-r from-[#0f172a] via-[#102744] to-[#0C9BA6] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-teal-400 to-emerald-600 flex items-center justify-center ring-1 ring-white/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-sm">GVCN 360 AI PRO</div>
            <div className="text-[11px] text-teal-200">
              Lớp {classConfig.className} • {classConfig.schoolName}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-gradient-to-b from-[#0f172a] via-[#102744] to-[#0C9BA6] h-full p-4 space-y-1.5 text-white overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pb-3 mb-3 border-b border-white/15 font-bold text-teal-200">
              Menu Điều Hành Lớp {classConfig.className}
            </div>
            {visibleNavItems.map((item, idx) => {
              const Icon = item.icon;
              const showGroupHeader = idx === 0 || visibleNavItems[idx - 1].group !== item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-teal-200/95">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm text-left transition-all ${
                      activeTab === item.id
                        ? 'bg-white/20 text-white font-semibold border border-white/30 shadow-md'
                        : 'text-slate-100/90 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className={item.id === 'lucky_wheel' ? 'leading-snug' : 'truncate'}>
                        {item.label}
                      </span>
                    </div>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-400 text-slate-950 shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}
            {isRealOfficer && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowOfficerChangePasswordModal(true);
                }}
                className="w-full mt-3 py-2 px-3 rounded-xl bg-teal-500/25 hover:bg-teal-500/35 border border-teal-300/30 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Đổi mật khẩu</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full mt-2 py-2 px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      )}

      {/* Khu vực nội dung chính */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Banner lời chào cá nhân hóa & tuần hiện hành theo lịch thực tế */}
        <div className="bg-gradient-to-r from-[#102744] via-[#143d63] to-[#0C9BA6] text-white px-4 md:px-8 py-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs text-teal-200/90 font-medium flex items-center gap-2">
              <span>{todayVietnamStr}</span>
              <span>•</span>
              <span className="font-bold text-white">Tuần học hiện hành: Tuần {currentSchoolWeekNum}</span>
            </div>
            <div className="text-sm sm:text-base font-extrabold flex items-center gap-2 flex-wrap">
              <span>{timeGreeting},</span>
              <button
                type="button"
                onClick={toggleTeacherHonorific}
                className="px-2 py-0.5 rounded bg-white/25 hover:bg-white/35 text-white text-xs font-bold transition-all shadow-xs"
                title="Bấm để đổi xưng hô Cô / Thầy"
              >
                {teacherHonorific}
              </button>
              <span className="text-teal-100">{shortTeacherName}!</span>
              <span className="text-xs font-normal text-teal-200/85">({classConfig.schoolName} • Lớp {classConfig.className})</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedEmulationWeek(`Tuần ${currentSchoolWeekNum}`)}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <Calendar className="w-3.5 h-3.5 text-teal-300" />
              <span>Đến Tuần {currentSchoolWeekNum} (Hiện hành)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowWeekCalibrateModal(true)}
              className="px-3 py-1.5 rounded-xl bg-white text-[#102744] hover:bg-teal-50 text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-all"
            >
              <Settings className="w-3.5 h-3.5 text-[#0C9BA6]" />
              <span>Đặt làm tuần hiện hành</span>
            </button>
          </div>
        </div>

        {showWeekCalibrateModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="font-extrabold text-base text-[#102744] flex items-center gap-2">
                  <Settings className="w-5 h-5 text-[#0C9BA6]" />
                  <span>Hiệu chỉnh mốc Tuần học hiện hành</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowWeekCalibrateModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Nếu lịch thực tế của trường chênh lệch với tuần tính toán tự động, bạn có thể chọn tuần tương ứng với ngày hôm nay để hệ thống tự căn chỉnh mốc Tuần 1.
              </p>
              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Hôm nay tương ứng với Tuần số:</span>
                <select
                  value={targetCalibrateWeek}
                  onChange={(e) => setTargetCalibrateWeek(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {Array.from({ length: 35 }, (_, i) => i + 1).map((w) => (
                    <option key={w} value={w}>
                      Tuần {w}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowWeekCalibrateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (classWorkspaceId) {
                      calibrateCurrentSchoolWeek(classWorkspaceId, targetCalibrateWeek, classConfig.schoolYear);
                      setSelectedEmulationWeek(`Tuần ${targetCalibrateWeek}`);
                      showToast(`Đã hiệu chỉnh ngày hôm hôm nay thành Tuần ${targetCalibrateWeek} thành công!`);
                    }
                    setShowWeekCalibrateModal(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold shadow-sm"
                >
                  Xác nhận hiệu chỉnh
                </button>
              </div>
            </div>
          </div>
        )}


        {/* Thanh trạng thái vai trò phiên làm việc */}
        <div className="bg-white border-b border-slate-200 px-4 md:px-8 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 md:static z-20">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isRealOfficer ? 'Phiên Cán bộ lớp đã xác thực:' : 'Vai trò phiên làm việc:'}
            </span>
            <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${currentRole.badgeColor}`}>
              {currentRole.title}
            </span>
            {isRealOfficer && officerMembership && (
              <span className="text-xs text-slate-600 font-medium">
                {officerMembership.studentName} • <code className="text-[#0C9BA6] font-bold">{officerMembership.nickname}</code>
              </span>
            )}
          </div>

          {isRealOfficer && officerMembership ? (
            <div className="flex items-center gap-2 flex-wrap">
              {officerMembership.roles.length > 1 && (
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  {officerMembership.roles.map((roleId) => {
                    const roleDef = ROLES.find((r) => r.id === roleId);
                    const isSelected = activeRoleId === roleId;
                    return (
                      <button
                        key={roleId}
                        type="button"
                        onClick={() => handleSelectRole(roleId)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                          isSelected
                            ? 'bg-[#102744] text-white shadow-xs'
                            : 'text-slate-600 hover:text-[#102744]'
                        }`}
                      >
                        {roleDef?.title || roleId}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowOfficerChangePasswordModal(true)}
                className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Đổi mật khẩu</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => setShowGeminiKeyModal(true)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                  geminiKeyStatus.loadError
                    ? 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-800'
                    : geminiKeyStatus.connected && geminiKeyStatus.liveVerifiedInSession
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                      : geminiKeyStatus.connected
                        ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                        : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                }`}
                title="Quản lý Gemini API key cá nhân của giáo viên"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {geminiKeyStatus.loadError
                    ? 'Gemini AI cá nhân: Không thể tải trạng thái'
                    : geminiKeyStatus.connected && geminiKeyStatus.liveVerifiedInSession
                      ? `Gemini AI cá nhân: Đã kiểm tra kết nối (${geminiKeyStatus.maskedHint})`
                      : geminiKeyStatus.connected
                        ? `Gemini AI: Đã lưu key (${geminiKeyStatus.maskedHint}) – Chưa kiểm tra`
                        : 'Gemini AI cá nhân: Chưa kết nối'}
                </span>
              </button>
              <label htmlFor="role-select" className="text-xs text-slate-500 hidden sm:inline">
                Chế độ làm việc GVCN:
              </label>
              <select
                id="role-select"
                value={activeRoleId}
                onChange={(e) => handleSelectRole(e.target.value)}
                className="text-xs sm:text-sm font-medium bg-slate-100 border border-slate-300 rounded-xl px-3 py-1.5 text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-teal-600"
              >
                <optgroup label="Quản trị & Kiểm thử chính">
                  <option value="gvcn">Quản trị chính thức GVCN ({classConfig.teacherName})</option>
                  <option value="test_mode">Kiểm thử 360 (Môi trường độc lập)</option>
                </optgroup>
                <optgroup label="Thao tác thay Cán bộ lớp (Tổ trưởng 1-4)">
                  <option value="to_truong_1">GVCN thao tác thay: Tổ trưởng Tổ 1</option>
                  <option value="to_truong_2">GVCN thao tác thay: Tổ trưởng Tổ 2</option>
                  <option value="to_truong_3">GVCN thao tác thay: Tổ trưởng Tổ 3</option>
                  <option value="to_truong_4">GVCN thao tác thay: Tổ trưởng Tổ 4</option>
                </optgroup>
                <optgroup label="Xem trước các vị trí khác">
                  {ROLES.filter(r => !['gvcn', 'to_truong_1', 'to_truong_2', 'to_truong_3', 'to_truong_4', 'test_mode'].includes(r.id)).map((role) => (
                    <option key={role.id} value={role.id}>{role.title}</option>
                  ))}
                </optgroup>
              </select>
              {activeRoleId !== 'gvcn' && (
                <button
                  type="button"
                  onClick={() => handleSelectRole('gvcn')}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1"
                >
                  <span>Quay về GVCN</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Nội dung phân hệ — bọc ErrorBoundary nội tuyến để lỗi 1 phân hệ không gây trắng trang */}
        <div className="p-4 md:p-8 max-w-7xl w-full mx-auto space-y-6">
          {!isAnyOfficerOrTeamLeader && (mayOpenHistoryMenu || emulationMenuMode !== 'unknown') && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              <span className="font-semibold text-[#006B55]">Phương thức giao diện: {emulationMenuMode === 'flexible_points' ? 'Thi đua linh hoạt 360' : emulationMenuMode === 'abc' ? 'A/B/C' : 'Chưa xác minh quy chế'}</span>
              {mayOpenHistoryMenu && <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setActiveTab('flexible_config')} className="rounded-lg border border-slate-200 px-2 py-1 font-bold text-[#102744]">Cấu hình phương thức</button>
                {emulationMenuMode !== 'unknown' && <button type="button" onClick={() => setHistoryMenuScope(historyMenuOpen ? '' : emulationMenuScope)} className="rounded-lg border border-slate-200 px-2 py-1 font-bold text-[#006B55]">{historyMenuOpen ? 'Về menu theo phương thức' : 'Hiện cả hai phương thức để đối chiếu'}</button>}
              </div>}
              {historyMenuOpen && <p className="w-full text-amber-800">Đang mở các phân hệ lịch sử với quyền GVCN hiện có; đây không phải chế độ chỉ đọc và không đổi quy chế. Không chốt lại tuần cũ nếu chưa đối chiếu.</p>}
            </div>
          )}
          <ErrorBoundary variant="inline" resetKey={activeTab} sectionName={`Phân hệ "${activeTab}"`}>
          {modeAllowsTab(activeTab) ? <>
          {activeTab === 'usage_guide' && visibleNavItems.some(item => item.id === 'usage_guide') && (
            <UsageGuideTab
              roles={sessionKind === 'officer' ? (officerMembership?.active ? officerMembership.roles : []) : [activeRoleId]}
              mode={emulationMenuMode}
              teacher={mayOpenHistoryMenu}
              preview={sessionKind === 'teacher' && activeRoleId !== 'gvcn'}
              availableTabs={visibleNavItems.filter(item => item.id !== 'usage_guide')}
              onNavigate={tab => { if (visibleNavItems.some(item => item.id === tab && item.id !== 'usage_guide')) setActiveTab(tab); }}
            />
          )}
          {/* Không gian làm việc chuyên biệt dành riêng cho Lớp trưởng */}
          {(() => {
            const monitorPreview = !isRealMonitor;
            const assigned = roleAssignments.find(r=>r.roleId==='lop_truong' && r.status!=='revoked');
            const monitorAccount = officerAccounts.find(r=>r.active && r.roles?.includes('lop_truong') && (!assigned || r.studentId===assigned.studentId || r.studentCode===assigned.studentCode));
            const activeMonitorMembership = isRealMonitor && officerMembership ? officerMembership : ({ roles:['lop_truong'], studentName: assigned?.studentName || monitorAccount?.studentName || 'Chưa xác định Lớp trưởng', nickname: monitorAccount?.nickname || '', studentCode: assigned?.studentCode || monitorAccount?.studentCode || '', allowDirectClassAttendance: Boolean(monitorAccount?.allowDirectClassAttendance) } as OfficerMembershipRecord);
            const monitorOwnUid = monitorPreview ? (monitorAccount?.officerUid || '') : (user?.uid || '');
            
            return (
              <>
                {isMonitorActive && monitorPreview && <div className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs">GVCN xem trước Lớp trưởng – không gửi hoặc sửa phiếu thật.</div>}
                {isMonitorActive && activeTab === 'monitor_overview' && (
                  <MonitorOverviewTab
                    classConfig={classConfig}
                    membership={activeMonitorMembership}
                    currentUserUid={monitorOwnUid}
                    students={students}
                    tickets={tickets}
                    attendanceRecords={attendanceRecords}
                    showFlexibleShortcut={modeAllowsTab('monitor_emulation')}
                    onNavigate={setActiveTab}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_attendance' && (
                  <MonitorAttendanceTab
                    classConfig={classConfig}
                    allowDirectClassAttendance={Boolean(activeMonitorMembership.allowDirectClassAttendance)}
                    previewMode={monitorPreview}
                    students={students}
                    tickets={tickets}
                    attendanceRecords={attendanceRecords}
                    onSubmitAttendanceSummary={handleSubmitMonitorAttendanceSummary}
                    onSaveDraft={monitorPreview ? async () => { showToast('Xem trước: mô phỏng lưu nháp.'); return true; } : handleSaveMonitorAttendanceDraft}
                    onRestoreDraft={monitorPreview ? async () => { showToast('Xem trước: không có dữ liệu máy chủ.'); return null; } : handleRestoreMonitorAttendanceDraft}
                    onDeleteDraft={monitorPreview ? async () => { showToast('Xem trước: không xóa máy chủ.'); return true; } : handleDeleteMonitorAttendanceDraft}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_teams' && (
                  <MonitorTeamReportsTab
                    tickets={tickets}
                    classConfig={classConfig}
                    students={students}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_verify' && (
                  <MonitorVerifyTab
                    tickets={tickets}
                    students={students}
                    classConfig={classConfig}
                    onProposeVerification={monitorPreview ? async () => { showToast('Xem trước: mô phỏng gửi đề xuất.'); } : handleProposeVerification}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_emulation' && (
                  <><TeamWeeklyPacketPanel ownerUid={isRealOfficer && officerMembership ? officerMembership.teacherUid : user.uid} workspaceId={isRealOfficer && officerMembership ? officerMembership.workspaceId : classWorkspaceId} academicYearId={classConfig.schoolYear} role="monitor" records={flexibleRecords} weekNumber={parseWeekNumber(selectedEmulationWeek || 1)} preview={!isRealOfficer && activeRoleId === 'test_mode'} actingByTeacher={!isRealOfficer && activeRoleId !== 'gvcn' && activeRoleId !== 'test_mode'} onToast={showToast}/>
                  <MonitorFlexibleEmulationTab
                    flexibleRecords={flexibleRecords}
                    flexibleConfig={flexibleConfig}
                    students={students}
                    classConfig={classConfig}
                  /></>
                )}

                {isMonitorActive && activeTab === 'monitor_report' && (
                  <MonitorClassReportTab
                    classConfig={classConfig}
                    previewMode={monitorPreview}
                    onSubmitClassReport={handleSubmitMonitorClassReport}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_tickets' && (
                  <MonitorSentTicketsTab
                    currentUserUid={monitorOwnUid}
                    tickets={tickets}
                    onResubmitRevisedTicket={monitorPreview ? async()=>{throw new Error('Chế độ xem trước không sửa phiếu thật.');} : handleResubmitRevisedTicket}
                  />
                )}

                {isMonitorActive && activeTab === 'monitor_account' && (
                  <MonitorAccountTab
                    classConfig={classConfig}
                    membership={activeMonitorMembership}
                    onOpenChangePassword={() => monitorPreview ? showToast('Xem trước không đổi mật khẩu tài khoản học sinh.','error') : setShowOfficerChangePasswordModal(true)}
                    onSignOut={() => void handleSignOut()}
                  />
                )}
              </>
            );
          })()}

          {/* Không gian làm việc chuyên biệt dành riêng cho Phó lao động */}
          {isLaborDeputyActive && activeTab === 'labor_dashboard' && (
            <LaborDashboardTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_schedule' && (
            <LaborScheduleTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              scheduleDrafts={laborScheduleDrafts}
              onSaveScheduleDraft={handleSaveScheduleDraft}
              onDeleteScheduleDraft={handleDeleteScheduleDraft}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
              onSubmitTicket={handleCreateLaborScheduleTicket}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_hygiene' && (
            <LaborHygieneTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              scheduleDrafts={laborScheduleDrafts}
              hygieneDrafts={laborHygieneDrafts}
              onSaveHygieneDraft={handleSaveHygieneDraft}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
              onSubmitTicket={handleCreateHygieneTicket}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_assets' && (
            <LaborAssetsTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_collective' && (
            <LaborCollectiveTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_report' && (
            <LaborReportTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
            />
          )}

          {isLaborDeputyActive && activeTab === 'labor_history' && (
            <LaborHistoryTab
              classConfig={classConfig}
              membership={(sessionKind === 'officer' && officerMembership?.active) ? officerMembership : ({ active: true, role: 'lop_pho_lao_dong', roles: ['lop_pho_lao_dong'], studentName: 'Phó lao động', teacherUid: user?.uid || '', workspaceId: classConfig.className || 'default', assignedTeam: 0 } as any)}
              currentUserUid={user?.uid || ''}
              students={students}
              tickets={tickets}
              emulationStandards={emulationStandards}
              onNavigate={setActiveTab}
              addToast={(msg, type) => setToast({ message: msg, type: type || 'success' })}
            />
          )}

          {!isRealOfficer && activeTab === 'dashboard' && (
            <DashboardTab
              classConfig={classConfig}
              activeRoleId={activeRoleId}
              students={students}
              stats={stats}
              earlyWarningScoreThreshold={earlyWarningScoreThreshold}
              setEarlyWarningScoreThreshold={setEarlyWarningScoreThreshold}
              earlyWarningMeritThreshold={earlyWarningMeritThreshold}
              setEarlyWarningMeritThreshold={setEarlyWarningMeritThreshold}
              weeklySnapshotsCount={weeklySnapshots.length}
              emulationMenuMode={emulationMenuMode}
              flexibleLatestWeek={flexibleWeekSnapshots.filter(w => w.ownerUid === user?.uid && w.workspaceId === classWorkspaceId && w.status === 'locked' && Number.isInteger(w.weekNumber) && w.weekNumber >= 1 && w.weekNumber <= 35).sort((a,b)=>b.weekNumber-a.weekNumber)[0]}
              auditLogs={auditLogs}
              onNavigate={setActiveTab}
              onNavigateUnassignedStudents={() => {
                setFilterTeam('0');
                setActiveTab('students');
              }}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('students')) && activeTab === 'students' && (
            <StudentsTab
              ownerUid={user?.uid || ''}
              classWorkspaceId={classWorkspaceId}
              academicYearId={classConfig.schoolYear || ''}
              isTeacherApproved={sessionKind === 'teacher' && teacherAccessState === 'approved'}
              activeRoleId={activeRoleId}
              isRealOfficer={isRealOfficer}
              classConfig={classConfig}
              students={students}
              filteredStudents={filteredStudents}
              studentPiiMap={studentPiiMap}
              officerAccounts={officerAccounts}
              officerLoginStatusMap={officerLoginStatusMap}
              permissionAuditLogs={permissionAuditLogs}
              searchStudent={searchStudent}
              setSearchStudent={setSearchStudent}
              filterTeam={filterTeam}
              setFilterTeam={setFilterTeam}
              hideParentPhone={isSpecialOfficerRole}
              onOpenRosterOrderModal={
                !isRealOfficer && activeRoleId === 'gvcn'
                  ? () => setShowRosterOrderModal(true)
                  : undefined
              }
              onOpenBulkModal={() => {
                setBulkWorkbook(null);
                setBulkFileName('');
                setBulkSheetNames([]);
                setBulkSelectedSheet('');
                setBulkHeaders([]);
                setBulkDataRows([]);
                setBulkHeaderRowIndex(-1);
                setBulkColumnMapping({
                  stt: -1,
                  fullName: -1,
                  gender: -1,
                  dob: -1,
                  parentName: -1,
                  parentPhone: -1,
                  moetCode: -1,
                  team: -1,
                  role: -1,
                });
                setBulkStudentText('');
                setBulkParsedRows([]);
                setBulkResolutions({});
                setShowBulkStudentModal(true);
              }}
              onOpenAddModal={() => {
                setEditingStudent(null);
                setStudentForm({
                  code: `HS${String(students.length + 1).padStart(3, '0')}`,
                  moetCode: '',
                  fullName: '',
                  gender: 'Nữ',
                  dob: '',
                  team: 1,
                  role: 'member',
                  secondRole: '',
                  parentName: '',
                  parentPhone: '',
                  note: '',
                });
                setShowStudentModal(true);
              }}
              onOpenEditModal={(st) => {
                const pii = studentPiiMap[st.code] || studentPiiMap[st.id];
                const stRoles = getStudentRoles(st);
                setEditingStudent(st);
                setStudentForm({
                  code: st.code,
                  moetCode: getStudentMoetCode(st),
                  fullName: st.fullName,
                  gender: st.gender,
                  dob: formatDobToDmy(st.dob || ''),
                  team: Number(st.team) || 1,
                  role: stRoles[0] || 'member',
                  secondRole: stRoles[1] || '',
                  parentName: pii?.parentName || '',
                  parentPhone: pii?.parentPhone || '',
                  note: st.note || '',
                });
                setShowStudentModal(true);
              }}
              onDeleteStudent={handleDeleteStudent}
              onOpenDeleteAllModal={() => setShowDeleteAllModal(true)}
              onQuickUpdateStudentRoles={handleQuickUpdateStudentRoles}
              onNavigateToRoles={() => setActiveTab('roles')}
              onOpenStudentComment={sessionKind === 'teacher' && teacherAccessState === 'approved' && !isRealOfficer && activeRoleId === 'gvcn' && userRootReady && classConfigLoaded && !needsFirstWorkspaceSetup && Boolean(classWorkspaceId) ? (studentId) => {
                if (!studentId || students.filter((st) => st.id === studentId).length !== 1) {
                  showToast('Cần đối chiếu định danh học sinh trước khi nhận xét.', 'error');
                  return;
                }
                setSelectedCommStudentId(studentId);
                setCommStudentScope(JSON.stringify([user.uid, classWorkspaceId, classConfig.schoolYear]));
                setActiveTab('parent_comm');
              } : undefined}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('attendance')) && activeTab === 'attendance' && (
            <AttendanceTab
              activeRoleId={activeRoleId}
              currentRole={currentRole}
              students={students}
              attendanceDate={attendanceDate}
              setAttendanceDate={setAttendanceDate}
              attendanceSession={attendanceSession}
              setAttendanceSession={setAttendanceSession}
              dailyAttendanceDraft={dailyAttendanceDraft}
              setDailyAttendanceDraft={setDailyAttendanceDraft}
              isSavingAttendance={isSavingAttendance}
              onSaveAttendance={handleSaveAttendance}
              attendanceRecords={attendanceRecords}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('emulation_standards')) && activeTab === 'emulation_standards' && (
            <EmulationStandardsTab
              activeRoleId={activeRoleId}
              emulationStandards={emulationStandards}
              setEmulationStandards={setEmulationStandards}
              teamBonusRule={teamBonusRule}
              setTeamBonusRule={setTeamBonusRule}
              newCriterionText={newCriterionText}
              setNewCriterionText={setNewCriterionText}
              newCriterionGroup={newCriterionGroup}
              setNewCriterionGroup={setNewCriterionGroup}
              onSaveStandards={handleSaveEmulationStandards}
            />
          )}

          {activeTab === 'tickets' && (
            <TicketsTab
              currentRole={currentRole}
              students={students}
              emulationStandards={emulationStandards}
              ticketForm={ticketForm}
              setTicketForm={setTicketForm}
              isSubmittingTicket={isSubmittingTicket}
              onSubmitTicket={handleCreateTicket}
              onOpenAttendanceTab={() => setActiveTab('attendance')}
              tickets={tickets}
              isFlexibleOnly={emulationMenuMode === 'flexible_points' && !historyMenuOpen}
              onNavigateToFlexible={() => setActiveTab('flexible_entry')}
            />
          )}

          {!isRealOfficer && activeTab === 'moderation' && (() => {
            return (
              <div className="space-y-6">
                {/* Header Trung tâm kiểm duyệt thu gọn */}
                <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#102744] flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-[#0C9BA6]" />
                      <span>Trung tâm kiểm duyệt</span>
                    </h2>
                  </div>

                  {/* Sub-tabs ngay đầu trang */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setModerationSubTab('tickets')}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                        moderationSubTab === 'tickets'
                          ? 'bg-[#102744] text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      <span>1. Phiếu đề xuất</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${moderationSubTab === 'tickets' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'}`}>
                        {pendingTicketsCount}
                      </span>
                    </button>
                    {!isAbcOnly && (
                      <button
                        type="button"
                        onClick={() => setModerationSubTab('flexible')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          moderationSubTab === 'flexible'
                            ? 'bg-[#0C9BA6] text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <span>2. Thi đua 360</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${moderationSubTab === 'flexible' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'}`}>
                          {pendingFlexibleCount}
                        </span>
                      </button>
                    )}
                    {activeRoleId === 'gvcn' && (
                      <button
                        type="button"
                        onClick={() => setModerationSubTab('information')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                          moderationSubTab === 'information' ? 'bg-teal-700 text-white shadow-xs' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        3. Thông tin cần nắm bắt
                      </button>
                    )}
                    {activeRoleId === 'gvcn' && (
                      <button
                        type="button"
                        onClick={() => setModerationSubTab('cross_source')}
                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          moderationSubTab === 'cross_source'
                            ? 'bg-teal-700 text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <span>4. Đối chiếu liên nguồn</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Nội dung Sub-tab tương ứng */}
                {moderationSubTab === 'information' ? (
                  <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="font-bold text-[#102744]">Thông tin quản lý lớp</h3>
                    <p className="text-sm text-slate-600">Đọc để nắm bắt, phản hồi cho tổ trưởng khi cần. Không tính điểm trực tiếp. Dữ liệu điểm danh và Chi đoàn vẫn giữ quy trình nghiệp vụ riêng nếu cần xác nhận sổ hoặc kế hoạch.</p>
                    {tickets.filter(isManagementInformation).length===0?<p className="text-sm">Chưa có thông tin.</p>:tickets.filter(isManagementInformation).sort((a,b)=>(b.createdAtMs||0)-(a.createdAtMs||0)).map(t=><article key={t.id} className="border rounded-xl p-3 space-y-1">
                      <div className="flex flex-wrap justify-between gap-2"><strong>{t.typeLabel}</strong><span className="text-xs">{t.weekLabel} · {t.date}</span></div>
                      <p className="text-sm whitespace-pre-wrap">{t.description}</p>
                      {t.type==='kiem_tra_ve_sinh'&&t.hygieneData?.kind===HYGIENE_INFORMATION_KIND&&t.status==='pending'&&activeRoleId==='gvcn'&&sessionKind==='teacher'&&teacherAccessState==='approved'&&<button disabled={processingTicketId===t.id} type="button" onClick={()=>handleModerateTicket(t,'approved')} className="px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 text-xs font-bold">Đã ghi nhận (tùy chọn)</button>}
                      {t.type==='kiem_tra_ve_sinh'&&t.hygieneData?.kind===HYGIENE_INFORMATION_KIND&&t.status==='approved'&&<span className="text-xs text-teal-700">GVCN đã ghi nhận</span>}
                    </article>)}
                  </section>
                ) : moderationSubTab === 'tickets' ? (
                  <ModerationTab
                    activeRoleId={activeRoleId}
                    currentRole={currentRole}
                    classConfig={classConfig}
                    tickets={moderationTicketsFiltered}
                    filteredModerationTickets={filteredModerationTickets}
                    eligibleFilteredTickets={eligibleFilteredTickets}
                    pendingCount={stats.pendingCount}
                    modFilterStatus={modFilterStatus}
                    setModFilterStatus={setModFilterStatus}
                    modFilterType={modFilterType}
                    setModFilterType={setModFilterType}
                    selectedTicketIds={selectedTicketIds}
                    setSelectedTicketIds={setSelectedTicketIds}
                    batchApprovalReport={batchApprovalReport}
                    setBatchApprovalReport={setBatchApprovalReport}
                    processingTicketId={processingTicketId}
                    auditLogs={auditLogs}
                    evaluateTicketBatchEligibility={evaluateTicketBatchEligibility}
                    onOpenBatchConfirmModal={handleOpenBatchConfirmModal}
                    onModerateTicket={handleModerateTicket}
                  />
                ) : moderationSubTab === 'flexible' ? (
                  <><TeamWeeklyPacketPanel ownerUid={user.uid} workspaceId={classWorkspaceId} academicYearId={classConfig.schoolYear} role="teacher" isWeekLocked={isFlexibleWeekLocked} records={flexibleRecords} weekNumber={parseWeekNumber(selectedEmulationWeek || 1)} preview={isRealOfficer || activeRoleId !== 'gvcn' || sessionKind !== 'teacher' || teacherAccessState !== 'approved'} onToast={showToast}/>
                  <FlexibleModerationPanel
                    records={flexibleRecords}
                    config={flexibleConfig}
                    auditLogs={flexibleAuditLogs}
                    classConfig={classConfig}
                    isTeacher={!isRealOfficer && activeRoleId === 'gvcn'}
                    onApproveRecord={handleApproveFlexibleRecord}
                    onBulkApproveCommon={handleBulkApproveCommonFlexible}
                    onUpdateRecordDecision={handleDecideFlexibleRecord}
                    onConvertAbsence={handleConvertFlexibleAbsence}
                    onReclassifyRecord={handleReclassifyFlexibleRecord}
                    onToast={showToast}
                    isWeekLocked={isFlexibleWeekLocked}
                  /></>
                ) : (
                  <CrossSourceReviewPanel
                    flexibleRecords={flexibleRecords}
                    tickets={tickets}
                    attendanceRecords={attendanceRecords}
                    students={students}
                    context={{
                      ownerUid: user?.uid || '',
                      workspaceId: classWorkspaceId || '',
                      classId: classWorkspaceId || '',
                      academicYearId: classConfig.schoolYear || '',
                    }}
                    activeRoleId={activeRoleId}
                    isRealOfficer={isRealOfficer}
                    isTeacherApproved={teacherAccessState === 'approved'}
                    canonicalScope={{
                      ownerUid: user?.uid || '', workspaceId: classWorkspaceId,
                      classId: classWorkspaceId, academicYearId: classConfig.schoolYear,
                      sessionKind, teacherAccessState, userRootReady,
                      classConfigLoaded: classConfigLoaded && canonicalReadReady,
                      needsFirstWorkspaceSetup, activeRoleId, isRealOfficer,
                      isTeacherApproved: teacherAccessState === 'approved' && (isPrimaryAdmin || canonicalTeacherProof === user?.uid),
                    }}
                    canonicalReads={canonicalReadReady ? canonicalReads : undefined}
                  />
                )}
              </div>
            );
          })()}

          {!isRealOfficer && activeTab === 'flexible_config' && (
            <FlexibleConfigTab
              config={flexibleConfig}
              configHistory={flexibleConfigHistory}
              records={flexibleRecords}
              weekSnapshots={flexibleWeekSnapshots}
              classConfig={classConfig}
              isTeacher={mayOpenHistoryMenu && emulationMenuMode !== 'unknown'}
              onSaveConfig={handleSaveFlexibleConfig}
              onConvertLegacyExcusedRecord={(rec, reason) =>
                handleConvertFlexibleAbsence(rec, 'excused_absence', reason)
              }
              onToast={showToast}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('flexible_entry')) &&
            activeTab === 'flexible_entry' && (
              <FlexibleTeamEntryTab
                students={students}
                config={flexibleConfig}
                verifiedHistory={activeVerifiedHistory}
                records={flexibleRecords}
                attendanceRecords={attendanceRecords}
                classConfig={classConfig}
                ownerUid={isRealOfficer && officerMembership ? officerMembership.teacherUid : user.uid}
                workspaceId={isRealOfficer && officerMembership ? officerMembership.workspaceId : classWorkspaceId}
                isTeacher={!isRealOfficer && activeRoleId === 'gvcn'}
                isTeacherActing={!isRealOfficer && activeRoleId !== 'gvcn' && activeRoleId !== 'test_mode'}
                previewMode={!isRealOfficer && activeRoleId === 'test_mode'}
                assignedTeam={
                  isRealOfficer && officerMembership
                    ? Number(officerMembership.assignedTeam) || 0
                    : currentRole.team
                      ? Number(currentRole.team)
                      : (!isRealOfficer && activeRoleId.startsWith('to_truong_') 
                          ? Number(activeRoleId.replace('to_truong_', '')) || 0 
                          : (!isRealOfficer && activeRoleId === 'test_mode' ? 1 : 0))
                }
                currentWeekNumber={parseWeekNumber(selectedEmulationWeek || 1)}
                onCancelOwnRecord={handleCancelOwnFlexibleRecord}
                isWeekLocked={isFlexibleWeekLocked}
                onToast={showToast}
              />
            )}

          {!isRealOfficer && activeTab === 'flexible_standings' && (
            <FlexibleTeamStandingsTab
              students={students}
              records={flexibleRecords}
              verifiedHistory={teacherVerifiedHistory}
              ownerUid={user.uid}
              workspaceId={classWorkspaceId}
              teamHistory={flexibleTeamHistory}
              weekSnapshots={flexibleWeekSnapshots}
              classConfig={classConfig}
              isTeacher={!isRealOfficer && activeRoleId === 'gvcn'}
              verifiedCloseSources={canonicalReadReady && sessionKind === 'teacher' && teacherAccessState === 'approved' && userRootReady && classConfigLoaded && !needsFirstWorkspaceSetup}
              onLockWeek={handleLockFlexibleWeek}
              onReopenWeek={handleReopenFlexibleWeek}
              onSelectStudentProfile={(st) => {
                setFlexibleSelectedStudentId(st.id);
                setActiveTab('flexible_student_profile');
              }}
            />
          )}

          {!isRealOfficer && activeTab === 'flexible_student_profile' && (
            <StudentFlexibleConductTab
              students={students}
              initialStudentId={flexibleSelectedStudentId || students[0]?.id}
              records={flexibleRecords}
              config={flexibleConfig}
              weekSnapshots={flexibleWeekSnapshots}
              classConfig={classConfig}
              ownerUid={user.uid}
              workspaceId={classWorkspaceId}
              geminiConnected={geminiKeyStatus.connected}
              onOpenGeminiSetup={() => setShowGeminiKeyModal(true)}
              onToast={showToast}
            />
          )}

          {!isRealOfficer && activeTab === 'discipline' && (
            <DisciplineTab
              activeRoleId={activeRoleId}
              currentRole={currentRole}
              students={students}
              selectedEmulationWeek={selectedEmulationWeek}
              setSelectedEmulationWeek={setSelectedEmulationWeek}
              selectedEmulationMonth={selectedEmulationMonth}
              setSelectedEmulationMonth={setSelectedEmulationMonth}
              selectedEmulationSemester={selectedEmulationSemester}
              setSelectedEmulationSemester={setSelectedEmulationSemester}
              disciplineTeamFilter={disciplineTeamFilter}
              setDisciplineTeamFilter={setDisciplineTeamFilter}
              autoRankAEnabled={autoRankAEnabled}
              setAutoRankAEnabled={setAutoRankAEnabled}
              currentLockedSnapshot={currentLockedSnapshot}
              currentWeekDrafts={currentWeekDrafts}
              onUpdateStudentDraft={handleUpdateStudentDraft}
              onMarkScopeSpeaking={handleMarkScopeSpeaking}
              onSaveWeekDrafts={handleSaveWeekDrafts}
              isSavingDrafts={isSavingDrafts}
              getStudentWeekEvidenceSummary={getStudentWeekEvidenceSummary}
              isLockingWeek={isLockingWeek}
              onLockWeek={handleLockWeeklyEmulation}
              onOpenAdjustModal={(data) => {
                setAdjustModalData(data);
                setAdjustNewRank(data.oldRank);
                setAdjustReason('');
              }}
            />
          )}

          {!isRealOfficer && activeTab === 'team_emulation' && (
            <TeamEmulationTab
              selectedEmulationWeek={selectedEmulationWeek}
              setSelectedEmulationWeek={setSelectedEmulationWeek}
              currentLockedSnapshot={currentLockedSnapshot}
              weeklySnapshots={weeklySnapshots}
              teamBonusRule={teamBonusRule}
            />
          )}

          {!isRealOfficer && activeTab === 'semester_emulation' && (
            <SemesterEmulationTab
              students={students}
              tickets={tickets}
              weeklySnapshots={weeklySnapshots}
              emulationStandards={emulationStandards}
              selectedEmulationSemester={selectedEmulationSemester}
              setSelectedEmulationSemester={setSelectedEmulationSemester}
            />
          )}

          {!isRealOfficer && activeTab === 'emulation_history' && <EmulationHistoryTab logs={emulationAdjustLogs} />}

          {(!officerAllowedTabs || officerAllowedTabs.has('fund')) && activeTab === 'fund' && (
            <FundTab
              classConfig={classConfig}
              fundBalance={stats.fundBalance}
              totalIncome={stats.totalIncome}
              totalExpense={stats.totalExpense}
              approvedFundTickets={stats.approvedFundTickets}
              onNavigateToTicket={() => {
                if (!currentRole.allowedTicketTypes.includes('thu_chi')) {
                  showToast(`Vai trò ${currentRole.title} không có quyền lập phiếu Thu / Chi Quỹ lớp.`, 'error');
                  return;
                }
                setTicketForm((prev) => ({ ...prev, type: 'thu_chi', category: 'Thu quỹ' }));
                setActiveTab('tickets');
              }}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('plans')) && activeTab === 'plans' && (
            <PlansAndYouthTab
              activeRoleId={activeRoleId}
              classConfig={classConfig}
              plans={plans}
              planForm={planForm}
              setPlanForm={setPlanForm}
              onAddPlan={handleAddPlan}
              onTogglePlanStatus={handleTogglePlanStatus}
              youthActivities={youthActivities}
              youthForm={youthForm}
              setYouthForm={setYouthForm}
              onAddYouthActivity={handleAddYouthActivity}
              onToggleYouthStatus={handleToggleYouthStatus}
            />
          )}

          {(!officerAllowedTabs || officerAllowedTabs.has('class_memories')) && activeTab === 'class_memories' && (
            <ClassMemoriesTab
              classConfig={classConfig}
              memories={classMemories}
              canEdit={!isRealOfficer && sessionKind === 'teacher' && activeRoleId === 'gvcn'}
              onSaveMemory={handleSaveClassMemory}
              onTogglePin={handleToggleClassMemoryPin}
              onDeleteMemory={handleDeleteClassMemory}
              onToast={showToast}
            />
          )}

          {!isRealOfficer && activeTab === 'my_subject' && (
            <MySubjectTab
              activeRoleId={activeRoleId}
              classConfig={classConfig}
              students={students}
              subjectScores={subjectScores}
              subjectKey={activeSubjectSlug}
              subjectSubTab={subjectSubTab}
              setSubjectSubTab={setSubjectSubTab}
              knowledgeTopics={knowledgeTopics}
              quickChecks={quickChecks}
              errorLogs={errorLogs}
              kmFilterTeam={kmFilterTeam}
              setKmFilterTeam={setKmFilterTeam}
              kmFilterStudent={kmFilterStudent}
              setKmFilterStudent={setKmFilterStudent}
              kmFilterTopic={kmFilterTopic}
              setKmFilterTopic={setKmFilterTopic}
              kmFilterSemester={kmFilterSemester}
              setKmFilterSemester={setKmFilterSemester}
              kmFilterDateFrom={kmFilterDateFrom}
              setKmFilterDateFrom={setKmFilterDateFrom}
              kmFilterDateTo={kmFilterDateTo}
              setKmFilterDateTo={setKmFilterDateTo}
              newTopicForm={newTopicForm}
              setNewTopicForm={setNewTopicForm}
              onAddKnowledgeTopic={handleAddKnowledgeTopic}
              onUpdateKnowledgeTopic={handleUpdateKnowledgeTopic}
              onDeleteKnowledgeTopic={handleDeleteKnowledgeTopic}
              qcDate={qcDate}
              setQcDate={setQcDate}
              qcTopicId={qcTopicId}
              setQcTopicId={setQcTopicId}
              qcEvidenceType={qcEvidenceType}
              setQcEvidenceType={setQcEvidenceType}
              qcFilterTeam={qcFilterTeam}
              setQcFilterTeam={setQcFilterTeam}
              qcSearch={qcSearch}
              setQcSearch={setQcSearch}
              qcSelectedIds={qcSelectedIds}
              setQcSelectedIds={setQcSelectedIds}
              qcDraftMap={qcDraftMap}
              setQcDraftMap={setQcDraftMap}
              isSavingQuickCheck={isSavingQuickCheck}
              onApplyBatchQuickCheckLevel={handleApplyBatchQuickCheckLevel}
              onSaveQuickChecks={handleSaveQuickChecks}
              errDate={errDate}
              setErrDate={setErrDate}
              errTopicId={errTopicId}
              setErrTopicId={setErrTopicId}
              errCategory={errCategory}
              setErrCategory={setErrCategory}
              errCustomCategory={errCustomCategory}
              setErrCustomCategory={setErrCustomCategory}
              errNote={errNote}
              setErrNote={setErrNote}
              errRemedy={errRemedy}
              setErrRemedy={setErrRemedy}
              errSelectedStudentCodes={errSelectedStudentCodes}
              setErrSelectedStudentCodes={setErrSelectedStudentCodes}
              errFilterStudent={errFilterStudent}
              setErrFilterStudent={setErrFilterStudent}
              errFilterStatus={errFilterStatus}
              setErrFilterStatus={setErrFilterStatus}
              isSavingErrorLog={isSavingErrorLog}
              onSaveErrorLogs={handleSaveErrorLogs}
              onToggleErrorFixedStatus={handleToggleErrorFixedStatus}
              onNavigateToParentComm={(studentId) => {
                if (sessionKind !== 'teacher' || teacherAccessState !== 'approved' || activeRoleId !== 'gvcn' || isRealOfficer || !userRootReady || !classConfigLoaded || needsFirstWorkspaceSetup || !classWorkspaceId) return;
                if (!studentId || students.filter((st) => st.id === studentId).length !== 1) return;
                setSelectedCommStudentId(studentId);
                setCommStudentScope(JSON.stringify([user.uid, classWorkspaceId, classConfig.schoolYear]));
                setActiveTab('parent_comm');
              }}
              onShowToast={showToast}
              geminiKeyConnected={geminiKeyStatus.connected}
              onOpenGeminiKeySetup={() => setShowGeminiKeyModal(true)}
            />
          )}

          {!isRealOfficer && activeTab === 'lucky_wheel' && (
            <LuckyWheelTab
              key={`${user.uid}_${classWorkspaceId}`}
              userId={user.uid}
              classWorkspaceId={classWorkspaceId}
              classConfig={{
                schoolName: classConfig.schoolName,
                className: classConfig.className,
                schoolYear: classConfig.schoolYear,
                teacherName: classConfig.teacherName,
                subject: classConfig.subject,
              }}
              students={students}
              activeRoleId={activeRoleId}
              currentRole={currentRole}
              allowedRoleIds={luckyWheelAllowedRoles}
              onToggleRolePermission={handleToggleLuckyWheelRolePermission}
              onShowToast={showToast}
            />
          )}

          {!isRealOfficer && sessionKind === 'teacher' && teacherAccessState === 'approved' && activeRoleId === 'gvcn' && userRootReady && classConfigLoaded && !needsFirstWorkspaceSetup && Boolean(classWorkspaceId) && activeTab === 'vnedu_import' && (
            <VneduImportTab
              key={JSON.stringify([user.uid,classWorkspaceId,classConfig.schoolYear,activeRoleId])}
              onSaveFinalResults={handleSaveFinalResults}
              onRememberFinalLinks={handleRememberFinalLinks}
              activeRoleId={activeRoleId}
              classConfig={classConfig}
              students={students}
              subjectScores={subjectScores}
              selectedVneduSubject={selectedVneduSubject}
              setSelectedVneduSubject={setSelectedVneduSubject}
              selectedVneduSemester={selectedVneduSemester}
              setSelectedVneduSemester={setSelectedVneduSemester}
              vneduAssessmentMode={vneduAssessmentMode}
              setVneduAssessmentMode={setVneduAssessmentMode}
              preserveExistingWhenBlank={preserveExistingWhenBlank}
              setPreserveExistingWhenBlank={setPreserveExistingWhenBlank}
              vneduFileName={vneduFileName}
              vneduSheetNames={vneduSheetNames}
              vneduSelectedSheet={vneduSelectedSheet}
              onSelectVneduSheet={handleSelectVneduSheet}
              vneduRawText={vneduRawText}
              onPasteRawText={handlePasteVneduRawText}
              vneduMatrix={vneduMatrix}
              vneduHeaderRowIndex={vneduHeaderRowIndex}
              vneduMergeParentHeader={vneduMergeParentHeader}
              onChangeHeaderRow={handleChangeVneduHeaderRow}
              vneduColumns={vneduColumns}
              vneduRoleMap={vneduRoleMap}
              onChangeColumnRole={handleChangeVneduColumnRole}
              vneduAnalysis={vneduAnalysis}
              vneduConfirmedIdLinks={vneduConfirmedIdLinks}
              onRemoveIdLink={handleRemoveVneduIdLink}
              onClearAllIdLinks={handleClearAllVneduIdLinks}
              vneduCodeSystemVerifiedSameAsMoet={vneduCodeSystemVerifiedSameAsMoet}
              setVneduCodeSystemVerifiedSameAsMoet={setVneduCodeSystemVerifiedSameAsMoet}
              vneduAutoConfirmExactNameAndDob={vneduAutoConfirmExactNameAndDob}
              setVneduAutoConfirmExactNameAndDob={setVneduAutoConfirmExactNameAndDob}
              vneduRowResolutions={vneduRowResolutions}
              onSetRowResolution={handleSetVneduRowResolution}
              vneduDeselectedRows={vneduDeselectedRows}
              onToggleRowSelection={handleToggleVneduRowSelection}
              onSelectAllEligible={handleSelectAllEligibleVneduRows}
              onClearSelections={handleClearVneduRowSelections}
              onConfirmDobMismatchGroup={handleConfirmDobMismatchGroup}
              onAutoReconcileAll={handleAutoReconcileAll}
              isRefreshingRoster={isRefreshingVneduRoster}
              rosterRefreshedAtMs={vneduRosterRefreshedAtMs}
              onRefreshRosterAndReconcile={handleRefreshVneduRosterAndReconcile}
              onCancelImport={handleCancelVneduImport}
              vneduImportHistory={vneduImportHistory}
              isReadingExcel={isReadingExcel}
              isImportingVnedu={isImportingVnedu}
              onFileUpload={handleVneduFileUpload}
              onConfirmImport={handleConfirmVneduImport}
            />
          )}

          {!isRealOfficer && activeTab === 'grade12' && (
            <Grade12Tab
              activeRoleId={activeRoleId}
              classConfig={classConfig}
              students={students}
              grade12Profiles={grade12Profiles}
              subjectScores={subjectScores}
              subjectKey={activeSubjectSlug}
              onEditStudent={(st) => {
                const prof = grade12Profiles[st.code];
                setEditingGrade12Student(st);
                setGrade12Form({
                  examBlock: prof?.examBlock || 'A00 (Toán - Lý - Hóa)',
                  targetUniversity: prof?.targetUniversity || '',
                  targetMajor: prof?.targetMajor || '',
                  mockScore1: prof?.mockScore1 || '',
                  mockScore2: prof?.mockScore2 || '',
                  readiness: prof?.readiness || 'Đạt mục tiêu',
                  teacherNote: prof?.teacherNote || '',
                });
              }}
            />
          )}

          {!isRealOfficer && activeTab === 'ai_analysis' && (
            <AiAnalysisTab
              classConfig={classConfig}
              aiAnalysisScope={aiAnalysisScope}
              setAiAnalysisScope={setAiAnalysisScope}
              aiAnalysisResult={aiAnalysisResult}
              isGeneratingAiAnalysis={isGeneratingAiAnalysis}
              onRunAnalysis={handleRunGeminiAnalysis}
              geminiKeyConnected={geminiKeyStatus.connected}
              onOpenGeminiKeySetup={() => setShowGeminiKeyModal(true)}
            />
          )}

          {!isRealOfficer && sessionKind === 'teacher' && teacherAccessState === 'approved' && activeRoleId === 'gvcn' && userRootReady && classConfigLoaded && !needsFirstWorkspaceSetup && Boolean(classWorkspaceId) && activeTab === 'parent_comm' && (
            <PedagogicalAssistantTab
              key={JSON.stringify([user.uid, classWorkspaceId, classConfig.schoolYear])}
              classWorkspaceId={classWorkspaceId}
              initialStudentId={commStudentScope === JSON.stringify([user.uid, classWorkspaceId, classConfig.schoolYear]) ? selectedCommStudentId : ''}
              onBackToRoster={() => setActiveTab('students')}
              classConfig={classConfig}
              students={students}
              studentPii={studentPiiMap}
              subjectScores={subjectScores}
              activeSubjectSlug={activeSubjectSlug}
              activeSubjectName={classConfig.subject || 'Ngữ văn'}
              weeklySnapshots={weeklySnapshots}
              emulationMode={emulationMenuMode}
              flexibleWeekSnapshots={flexibleWeekSnapshots}
              evidenceOwnerUid={user.uid}
              semester1EndWeek={flexibleConfig.ownerUid === user.uid && flexibleConfig.workspaceId === classWorkspaceId ? flexibleConfig.semester1EndWeek : undefined}
              tickets={tickets}
              grade12Profiles={grade12Profiles}
              observationsById={pedagogicalObservationsMap}
              reportCardCommentsById={reportCardCommentsMap}
              parentMessagesById={parentMessagesMap}
              teacherEmail={user?.email || ''}
              getAuthHeader={getAuthBearerHeaders}
              onSaveObservation={handleSavePedagogicalObservation}
              onSaveReportCardComment={handleSaveReportCardComment}
              onSaveParentMessage={handleSaveParentMessage}
              onToast={(msg) => showToast(msg)}
              geminiKeyConnected={geminiKeyStatus.connected}
              onOpenGeminiKeySetup={() => setShowGeminiKeyModal(true)}
            />
          )}

          {!isRealOfficer && activeTab === 'reports' && (
            <ReportsTab
              classConfig={classConfig}
              students={students}
              tickets={tickets}
              weeklySnapshots={weeklySnapshots}
              subjectScores={subjectScores}
              onExportCsv={exportCsvFile}
            />
          )}

          {!isRealOfficer && activeTab === 'roles' && (
            <RolesTab
              activeRoleId={activeRoleId}
              onSelectRole={handleSelectRole}
              isPrimaryAdmin={isPrimaryAdmin}
              adminConfigMissing={adminConfigMissing}
              currentUserUid={user.uid}
              teacherRequests={adminTeacherRequests}
              teacherApprovalAuditLogs={adminTeacherAuditLogs}
              teacherKeyStatusByUid={adminTeacherKeyStatusByUid}
              onRefreshAdminTeachers={loadAdminTeacherGovernanceData}
              onUpdateTeacherRequestStatus={handleUpdateTeacherRequestStatus}
              processingTeacherUid={processingTeacherUid}
              classConfig={classConfig}
              students={students}
              officerAccounts={officerAccounts}
              roleAssignments={roleAssignments}
              roleAssignmentHistory={roleAssignmentHistory}
              governance={officerGovernance}
              officerLoginStatusMap={officerLoginStatusMap}
              permissionAuditLogs={permissionAuditLogs}
              onOpenReconciliationModal={() => setShowOfficerReconciliationModal(true)}
              onCreateOfficerAccount={handleCreateOfficerAccount}
              onUpdateOfficerRoles={handleUpdateOfficerRoles}
              onToggleMonitorDirectAttendance={handleToggleMonitorDirectAttendance}
              onToggleOfficerLock={handleToggleOfficerLock}
              onLockOfficerWithReason={handleLockOfficerWithReason}
              onRelinkExistingOfficerAccount={handleRelinkExistingOfficerAccount}
              onActivateOfficerPosition={handleActivateOfficerPosition}
              onRevokeOfficerPosition={handleRevokeOfficerPosition}
              onResetOfficerPassword={handleResetOfficerPassword}
              onBatchResetPasswords={handleBatchResetPasswords}
              onDeleteOfficerAccount={handleDeleteOfficerAccount}
            />
          )}

          {!isRealOfficer && activeTab === 'gemini_key' && (
            <GeminiKeySetupPanel
              mode="tab"
              teacherEmail={user.email || ''}
              teacherName={user.displayName || user.email || classConfig.teacherName || 'Giáo viên'}
              classLabel={classConfig.className ? `Lớp ${classConfig.className}` : undefined}
              keyStatus={geminiKeyStatus}
              onStatusUpdated={setGeminiKeyStatus}
              onReloadStatus={reloadTeacherGeminiKeyStatus}
              onToast={showToast}
            />
          )}

          {!isRealOfficer && activeTab === 'config' && (
            <ConfigTab
              activeRoleId={activeRoleId}
              currentRoleTitle={currentRole.title}
              classConfig={classConfig}
              configForm={configForm}
              setConfigForm={setConfigForm}
              savedWorkspaces={savedWorkspaces}
              classWorkspaceId={classWorkspaceId}
              onSaveConfig={handleSaveConfig}
              onSwitchWorkspace={handleSwitchWorkspace}
            />
          )}
          </> : <p className="rounded-xl border bg-white p-4 text-sm text-slate-600">Phân hệ không thuộc phương thức hiện đang hiển thị. Hãy chọn một mục trong menu.</p>}
          </ErrorBoundary>
        </div>
      </main>

      {/* Các hộp thoại Modal */}
      <StudentModal
        open={showStudentModal}
        onClose={() => setShowStudentModal(false)}
        editingStudent={editingStudent}
        studentForm={studentForm}
        setStudentForm={setStudentForm}
        onSubmit={handleSaveStudent}
      />

      <Grade12Modal
        student={editingGrade12Student}
        onClose={() => setEditingGrade12Student(null)}
        grade12Form={grade12Form}
        setGrade12Form={setGrade12Form}
        onSubmit={handleSaveGrade12Profile}
      />

      <BatchConfirmModal
        modalData={batchConfirmModal}
        classConfig={classConfig}
        modFilterType={modFilterType}
        modFilterStatus={modFilterStatus}
        isBatchApproving={isBatchApproving}
        onClose={() => setBatchConfirmModal(null)}
        onExecute={handleExecuteBatchApproval}
      />

      <BulkStudentModal
        open={showBulkStudentModal}
        onClose={() => setShowBulkStudentModal(false)}
        classConfig={classConfig}
        bulkFileName={bulkFileName}
        bulkSheetNames={bulkSheetNames}
        bulkSelectedSheet={bulkSelectedSheet}
        onSelectSheet={handleSelectBulkSheet}
        bulkHeaders={bulkHeaders}
        bulkColumnMapping={bulkColumnMapping}
        columnMappingWarnings={bulkColumnMappingWarnings}
        onChangeMapping={handleChangeBulkMapping}
        onReconcileAgain={handleReconcileBulkAgain}
        bulkStudentText={bulkStudentText}
        onBulkTextChange={handleBulkTextChange}
        onBulkExcelUpload={handleBulkExcelUpload}
        analysis={bulkImportAnalysis}
        onToggleAllRoleProposals={handleToggleAllRoleProposals}
        onToggleRowRoleProposal={handleToggleRowRoleProposal}
        onUpdateRowTeam={handleUpdateRowTeam}
        onSetRowResolution={handleSetRowResolution}
        isSavingBulkStudents={isSavingBulkStudents}
        onSaveBulkStudents={handleSaveBulkStudents}
      />

      {!isRealOfficer && activeRoleId === 'gvcn' && (
        <RosterOrderUpdateModal
          open={showRosterOrderModal}
          onClose={() => setShowRosterOrderModal(false)}
          classConfig={classConfig}
          students={students}
          isApplying={isApplyingRosterOrder}
          onApplyRosterOrder={handleApplyRosterOrderFromExcel}
        />
      )}

      {!isRealOfficer && activeRoleId === 'gvcn' && (
        <OfficerReconciliationModal
          open={showOfficerReconciliationModal}
          onClose={() => setShowOfficerReconciliationModal(false)}
          classConfig={classConfig}
          workspaceId={classWorkspaceId}
          teacherEmail={user?.email || ''}
          students={students}
          officerAccounts={officerAccounts}
          roleAssignments={roleAssignments}
          officerLoginStatusMap={officerLoginStatusMap}
          governance={officerGovernance}
          onConfirmOfficialAssignments={handleConfirmOfficialRoleAssignments}
          onRelinkExistingOfficerAccount={handleRelinkExistingOfficerAccount}
          onActivateOfficerPosition={handleActivateOfficerPosition}
          onActivateAllSevenPositions={handleActivateAllSevenPositions}
          onRevokeOfficerAccount={handleRevokeOfficerPosition}
        />
      )}

      <AdjustRankModal
        adjustModalData={adjustModalData}
        selectedEmulationWeek={selectedEmulationWeek}
        adjustNewRank={adjustNewRank}
        setAdjustNewRank={setAdjustNewRank}
        adjustReason={adjustReason}
        setAdjustReason={setAdjustReason}
        onClose={() => setAdjustModalData(null)}
        onSubmit={handleAdjustLockedStudentRank}
      />

      <ConfirmDeleteAllStudentsModal
        open={showDeleteAllModal}
        totalStudents={students.length}
        classNameLabel={classConfig.className}
        isDeleting={isDeletingAllStudents}
        onClose={() => setShowDeleteAllModal(false)}
        onConfirm={handleDeleteAllStudents}
      />

      {!isRealOfficer && showGeminiKeyModal && (
        <GeminiKeySetupPanel
          mode="modal"
          teacherEmail={user.email || ''}
          teacherName={user.displayName || user.email || classConfig.teacherName || 'Giáo viên'}
          classLabel={classConfig.className ? `Lớp ${classConfig.className}` : undefined}
          keyStatus={geminiKeyStatus}
          onStatusUpdated={setGeminiKeyStatus}
          onReloadStatus={reloadTeacherGeminiKeyStatus}
          onClose={() => setShowGeminiKeyModal(false)}
          onToast={showToast}
        />
      )}

      {isRealOfficer && officerMembership && (
        <OfficerChangePasswordModal
          open={showOfficerChangePasswordModal}
          forced={false}
          nickname={officerMembership.nickname}
          studentName={officerMembership.studentName}
          onSuccess={handleOfficerPasswordChanged}
          onClose={() => setShowOfficerChangePasswordModal(false)}
        />
      )}
    </div>
  );
}

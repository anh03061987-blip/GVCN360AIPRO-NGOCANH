import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  GitCompare,
  CheckCircle,
  AlertTriangle,
  FileText,
  Filter,
  Layers,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
} from 'lucide-react';
import { aggregateAndAnalyzeCrossSourceData, selectCrossSourceReview, crossSourceLabel } from '../utils/crossSourceAggregator';
import { CanonicalReviewPanel } from './CanonicalReviewPanel';
import type { SessionContextScope } from '../utils/canonicalPreviewSession';
import type { CanonicalPreviewReads } from '../utils/canonicalPreviewInputs';
import type { FlexibleEmulationRecord, TicketRecord, AttendanceRecord, StudentRecord } from '../types/gvcn';
import type { CrossSourceContext } from '../utils/crossSourceNormalizer';
import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';

interface CrossSourceReviewPanelProps {
  flexibleRecords: FlexibleEmulationRecord[];
  tickets: TicketRecord[];
  attendanceRecords: AttendanceRecord[];
  students: StudentRecord[];
  context: CrossSourceContext;
  activeRoleId: string;
  isRealOfficer?: boolean;
  isTeacherApproved?: boolean;
  canonicalScope: SessionContextScope;
  canonicalReads?: CanonicalPreviewReads;
}

export function CrossSourceReviewPanel({
  flexibleRecords,
  tickets,
  attendanceRecords,
  students,
  context,
  activeRoleId,
  isRealOfficer,
  isTeacherApproved,
  canonicalScope,
  canonicalReads,
}: CrossSourceReviewPanelProps) {
  const [subViewMode, setSubViewMode] = useState<'review' | 'canonical'>('review');
  const [filterWeek, setFilterWeek] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterTeam, setFilterTeam] = useState<string>('all');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [itemsPerPage, setItemsPerPage] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Validate scope and permissions
  const hasValidScope =
    context &&
    typeof context.ownerUid === 'string' &&
    context.ownerUid.trim() !== '' &&
    typeof context.workspaceId === 'string' &&
    context.workspaceId.trim() !== '' &&
    typeof context.classId === 'string' &&
    context.classId.trim() !== '' &&
    typeof context.academicYearId === 'string' &&
    context.academicYearId.trim() !== '';

  const isOfficialTeacher = activeRoleId === 'gvcn' && !isRealOfficer;

  const report = useMemo(() => {
    if (!hasValidScope || !isOfficialTeacher) {
      return {
        analysis: {
          totalEvents: 0,
          comparisons: [],
          duplicateGroups: [],
          potentialConflictGroups: [],
          independentEvents: [],
          insufficientDataEvents: [],
        },
        allEvents: [],
        linkedEvidence: [],
        stats: {
          totalAnalyzed: 0,
          duplicateSubmissionsCount: 0,
          exactMatchesCount: 0,
          potentialMissingTimeCount: 0,
          conflictMatchesCount: 0,
          insufficientDataCount: 0,
          independentCount: 0,
        },
      };
    }
    return aggregateAndAnalyzeCrossSourceData({
      flexibleRecords,
      tickets,
      attendanceRecords,
      students,
      context,
    });
  }, [flexibleRecords, tickets, attendanceRecords, students, context, hasValidScope, isOfficialTeacher]);

  // Dynamic weeks list extracted from events and standard 1..35
  const availableWeeks = useMemo(() => {
    const weekSet = new Set<string>();
    for (const ev of report.allEvents) {
      if (ev.weekLabel) weekSet.add(ev.weekLabel);
      if (ev.weekNumber != null && ev.weekNumber > 0) weekSet.add(`Tuần ${ev.weekNumber}`);
    }
    for (let i = 1; i <= 35; i++) {
      weekSet.add(`Tuần ${i}`);
    }
    return Array.from(weekSet).sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, '')) || 0;
      const numB = parseInt(b.replace(/\D/g, '')) || 0;
      return numA - numB;
    });
  }, [report.allEvents]);

  const view = useMemo(() => selectCrossSourceReview(report, {
    week: filterWeek, date: filterDate, team: filterTeam, source: filterSource, status: filterStatus,
  }), [report, filterWeek, filterDate, filterTeam, filterSource, filterStatus]);
  const filteredEvents = view.filteredEvents;
  const filteredPotentialConflictGroups = view.pairs;
  const filteredDuplicateGroups = view.duplicateGroups;
  const totalPages = Math.ceil(filteredEvents.length / itemsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedEvents = filteredEvents.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  if (!isOfficialTeacher || !hasValidScope) {
    return (
      <div className="bg-amber-50 border border-amber-200 p-8 rounded-2xl text-center text-amber-900 space-y-3">
        <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
        <h3 className="font-bold text-base">Yêu cầu quyền Quản trị Chính thức & Phạm vi Hợp lệ</h3>
        <p className="text-sm text-amber-800 max-w-md mx-auto">
          Tính năng Đối chiếu Liên nguồn Thông minh chỉ hiển thị với Giáo viên chủ nhiệm đang đăng nhập ở chế độ quản trị chính thức với đầy đủ phạm vi lớp, năm học và mã định danh.
        </p>
      </div>
    );
  }

  // Localizers
  const translateSession = (s: string) => {
    if (s === 'morning') return 'Sáng';
    if (s === 'afternoon') return 'Chiều';
    return 'Chưa xác định';
  };

  const translateStatus = (st: string) => {
    switch (st) {
      case 'approved': return 'Đã duyệt';
      case 'pending': return 'Chờ duyệt';
      case 'rejected': return 'Từ chối';
      case 'cancelled': return 'Đã hủy';
      case 'recorded': return 'Đã ghi nhận';
      case 'needs_reconciliation': return 'Cần đối chiếu';
      case 'exact_match': return 'Trùng khớp';
      case 'potential_match_missing_time': return 'Nghi trùng (Thiếu thời gian)';
      case 'conflict_match': return 'Mâu thuẫn (CP/KP)';
      case 'duplicate_submission': return 'Gửi lặp';
      case 'independent': return 'Độc lập';
      case 'insufficient_data': return 'Thiếu dữ liệu';
      case 'linked_evidence': return 'Có liên kết phiếu gốc';
      default: return st;
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-view switcher tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setSubViewMode('review')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            subViewMode === 'review'
              ? 'bg-[#102744] text-white shadow-xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <GitCompare className="w-4 h-4" />
          <span>1. Đối chiếu liên nguồn (Chế độ chỉ đọc)</span>
        </button>
        <button
          onClick={() => setSubViewMode('canonical')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            subViewMode === 'canonical'
              ? 'bg-[#0C9BA6] text-white shadow-xs'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <CheckSquare className="w-4 h-4" />
          <span>2. Xác nhận sự việc thống nhất (Canonical Review)</span>
        </button>
      </div>

      {subViewMode === 'canonical' ? (
        <CanonicalReviewPanel
          scope={canonicalScope}
          reads={canonicalReads}
        />
      ) : (
        <>
          {/* Banner Chế độ Chỉ đọc */}
          <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-3">
              <GitCompare className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <h3 className="font-bold text-sm text-[#102744]">Trung tâm Đối chiếu Liên nguồn (Chế độ Chỉ đọc – Không thay đổi điểm)</h3>
                <p className="text-xs text-slate-600">
                  Nguyên tắc: <strong>Một học sinh – Một sự việc – Một lần tính điểm</strong>. Tự động đối chiếu chéo giữa Tổ trưởng, Lớp trưởng, Phó lao động và Sổ điểm danh. Không tự động gộp phiếu, không ghi cơ sở dữ liệu và không thay đổi điểm số chính thức.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-teal-100 text-teal-950 text-xs font-bold shrink-0">
              Chế độ chỉ đọc – Không thay đổi điểm
            </span>
          </div>

          {/* Thống kê tổng quan */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-slate-500">Bản ghi theo bộ lọc</div>
              <div className="text-2xl font-extrabold text-[#102744]">{view.stats.totalAnalyzed}</div>
              <div className="text-[11px] text-slate-400">Theo bộ lọc, gồm bản sao minh chứng</div>
            </div>
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-amber-900">Gửi lặp (Nhóm)</div>
              <div className="text-2xl font-extrabold text-amber-950">{view.stats.duplicateSubmissionsCount}</div>
              <div className="text-[11px] text-amber-700">Cùng bản ghi nguồn</div>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-emerald-900">Trùng khớp (Cặp)</div>
              <div className="text-2xl font-extrabold text-emerald-950">{view.stats.exactMatchesCount}</div>
              <div className="text-[11px] text-emerald-700">Đề xuất liên kết</div>
            </div>
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-blue-900">Nghi trùng thiếu TG (Cặp)</div>
              <div className="text-2xl font-extrabold text-blue-950">{view.stats.potentialMissingTimeCount}</div>
              <div className="text-[11px] text-blue-700">Cần GVCN đối chiếu</div>
            </div>
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-rose-900">Mâu thuẫn CP/KP (Cặp)</div>
              <div className="text-2xl font-extrabold text-rose-950">{view.stats.conflictMatchesCount}</div>
              <div className="text-[11px] text-rose-700">Cần xác minh vắng</div>
            </div>
            <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 shadow-xs space-y-1">
              <div className="text-xs font-bold text-purple-900">Chưa đủ điều kiện</div>
              <div className="text-2xl font-extrabold text-purple-950">{view.stats.insufficientDataCount}</div>
              <div className="text-[11px] text-purple-700">Thiếu ngày / định danh</div>
            </div>
          </div>

          {/* Thanh bộ lọc nhất quán với reset pagination */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#0C9BA6]" />
                <span>Bộ lọc liên nguồn:</span>
              </span>
              <select
                value={filterWeek}
                onChange={(e) => {
                  setFilterWeek(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
              >
                <option value="all">Tất cả 35 tuần</option>
                {availableWeeks.map((wk) => (
                  <option key={wk} value={wk}>
                    {wk}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={filterDate}
                onChange={(e) => {
                  setFilterDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
              />

              <select
                value={filterTeam}
                onChange={(e) => {
                  setFilterTeam(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
              >
                <option value="all">Tất cả các tổ</option>
                <option value="1">Tổ 1</option>
                <option value="2">Tổ 2</option>
                <option value="3">Tổ 3</option>
                <option value="4">Tổ 4</option>
              </select>

              <select
                value={filterSource}
                onChange={(e) => {
                  setFilterSource(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
              >
                <option value="all">Tất cả nguồn báo cáo</option>
                <option value="team_leader">Tổ trưởng</option>
                <option value="lop_truong">Lớp trưởng</option>
                <option value="lop_pho_lao_dong">Phó lao động</option>
                <option value="gvcn">GVCN (người thực hiện)</option>
                <option value="unknown">Nguồn chưa xác định</option>
                <option value="attendance">Sổ điểm danh chính thức</option>
              </select>

              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
              >
                <option value="all">Tất cả trạng thái đối chiếu</option>
                <option value="duplicate_submission">Phiếu gửi lặp</option>
                <option value="exact_match">Trùng khớp – đề xuất xác minh</option>
                <option value="potential_match_missing_time">Nghi trùng (Thiếu thời gian)</option>
                <option value="conflict_match">Mâu thuẫn (CP/KP)</option>
                <option value="independent">Sự việc độc lập</option>
                <option value="insufficient_data">Thiếu dữ liệu</option>
                <option value="needs_reconciliation">Cần đối chiếu</option>
                <option value="linked_evidence">Có liên kết phiếu gốc</option>
              </select>
            </div>

            <div className="text-slate-500">
              Hiển thị: <strong>{filteredEvents.length}</strong> bản ghi (kèm nguồn đối chứng)
            </div>
          </div>

          {/* Khu vực kết quả đối chiếu chéo với lý do thực tế từ matcher */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Cặp đối chiếu liên nguồn Chuyên Cần */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Cặp đối chiếu liên nguồn ({filteredPotentialConflictGroups.length} cặp)</span>
                </h3>
                <span className="text-xs text-slate-500 font-semibold">Cần GVCN xác minh</span>
              </div>

              {filteredPotentialConflictGroups.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  <CheckCircle className="w-8 h-8 text-emerald-300 mx-auto mb-2" />
                  <span>Không có nhóm nghi trùng hoặc mâu thuẫn nào trong bộ lọc hiện tại.</span>
                </div>
              ) : (
                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                  {filteredPotentialConflictGroups.map(({group, comparison: comp}, idx) => {
                    const matchReason = comp ? comp.reason : 'Nghi trùng / mâu thuẫn cần đối chứng';
                    const statusLabel = comp ? translateStatus(comp.status) : 'Cần xem xét';

                    return (
                      <div key={idx} className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2 text-xs">
                        <div className="flex items-center justify-between font-bold text-slate-800">
                          <span>Cặp đối chiếu #{idx + 1} ({group.length} sự việc đối chứng)</span>
                          <span className="text-[11px] px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                            {statusLabel}
                          </span>
                        </div>
                        <div className="space-y-1.5 divide-y divide-amber-100">
                          {group.map((ev, eIdx) => (
                            <div key={eIdx} className="pt-1.5 first:pt-0 space-y-1">
                              <div className="flex justify-between items-center">
                                <strong className="text-slate-900">
                                  {ev.studentName || 'Không rõ'} (HS: {ev.studentCode || 'N/A'}, Tổ {ev.teamId || '?'})
                                </strong>
                                <span className="text-slate-500 font-mono text-[11px]">
                                  {ev.eventDate || 'Thiếu ngày'} • Buổi: {translateSession(ev.session)} {ev.period ? `• Tiết ${ev.period}` : ''}
                                </span>
                              </div>
                              <div className="text-slate-700 bg-white p-2 rounded-lg border border-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <span className="font-bold text-[#0C9BA6]">[{crossSourceLabel(ev)}]</span> Nội dung: &quot;{ev.originalContent}&quot; (Trạng thái: <span className="font-semibold">{translateStatus(ev.sourceStatus)}</span>)
                                </div>
                                <span className="text-rose-700 font-bold text-[11px]">Loại: {ev.eventCategoryKey}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="text-[11px] text-amber-900 bg-white p-2 rounded border border-amber-200 flex items-center gap-1.5">
                          <HelpCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span><strong>Lý do từ matcher:</strong> {matchReason}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Phiếu gửi lặp Hoàn Toàn */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600" />
                  <span>Phiếu gửi lặp ({filteredDuplicateGroups.length} nhóm)</span>
                </h3>
                <span className="text-xs text-slate-500 font-semibold">Tự động đề xuất bỏ qua lặp</span>
              </div>

              {filteredDuplicateGroups.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  <CheckCircle className="w-8 h-8 text-emerald-300 mx-auto mb-2" />
                  <span>Không phát hiện phiếu gửi lặp trong phạm vi lọc.</span>
                </div>
              ) : (
                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                  {filteredDuplicateGroups.map((group, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>Nhóm trùng lặp #{idx + 1} ({group.length} bản ghi)</span>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-semibold">
                          Gửi lặp chính xác
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {group.map((ev, eIdx) => (
                          <div key={eIdx} className="p-2 rounded-lg bg-white border border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <strong className="text-slate-900">{ev.studentName || 'Không rõ'}</strong> ({ev.eventDate || 'N/A'}) — Nguồn: <span className="font-bold text-teal-800">{crossSourceLabel(ev)}</span>
                              <div className="text-slate-600">&quot;{ev.originalContent}&quot;</div>
                            </div>
                            <span className="text-emerald-700 font-bold text-[11px]">Trạng thái: {translateStatus(ev.sourceStatus)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="text-[11px] text-emerald-900 bg-white p-2 rounded border border-emerald-200 flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span><strong>Đề xuất xử lý:</strong> Một học sinh – Một sự việc – Một lần tính điểm. Đề nghị bỏ qua bản ghi trùng lặp.</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-teal-200 bg-teal-50 text-xs text-teal-900">
            <strong>Bản sao minh chứng đã đối chiếu: {report.linkedEvidence.filter(l => filteredEvents.includes(l.copy)).length}.</strong>{' '}
            Chỉ xác nhận liên kết khi có mã phiếu gốc và thông tin tương ứng. Bản ghi sổ thiếu mã phiếu gốc hoặc có nội dung mâu thuẫn vẫn cần GVCN xác minh. Không tự gộp hoặc tính điểm.
          </div>

          {/* Bảng danh sách chi tiết sự việc với phân trang hoàn chỉnh */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#0C9BA6]" />
                <span>Danh sách bản ghi đã chuẩn hóa ({filteredEvents.length} bản ghi)</span>
              </h3>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Hiển thị mỗi trang:</span>
                <select
                  value={itemsPerPage}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 font-medium"
                >
                  <option value={25}>25 bản ghi</option>
                  <option value={50}>50 bản ghi</option>
                  <option value={100}>100 bản ghi</option>
                </select>
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">Không có sự việc nào phù hợp với bộ lọc hiện tại.</p>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs divide-y divide-slate-200">
                    <thead className="bg-slate-50 text-slate-600 font-bold">
                      <tr>
                        <th className="p-3">Học sinh</th>
                        <th className="p-3">Tổ</th>
                        <th className="p-3">Ngày xảy ra</th>
                        <th className="p-3">Buổi / Tiết</th>
                        <th className="p-3">Lĩnh vực & Loại</th>
                        <th className="p-3">Nội dung gốc</th>
                        <th className="p-3">Nguồn báo cáo</th>
                        <th className="p-3">Trạng thái đối chiếu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {paginatedEvents.map((ev, rowIndex) => {
                        const statuses = view.statuses.get(ev) || new Set<string>();
                        const link = report.linkedEvidence.find(l => l.copy === ev);
                        const statusArr = Array.from(statuses);

                        return (
                          <tr key={`${ev.sourceEventId}-${rowIndex}`} className="hover:bg-slate-50/80">
                            <td className="p-3 font-bold text-slate-900">
                              {ev.studentName || 'Không rõ'} <br />
                              <span className="text-[11px] font-normal text-slate-500 font-mono">{ev.studentCode || 'N/A'}</span>
                            </td>
                            <td className="p-3">Tổ {ev.teamId || 'Chưa rõ'}</td>
                            <td className="p-3 font-mono">{ev.eventDate || 'Thiếu ngày'}</td>
                            <td className="p-3">
                              {translateSession(ev.session)} {ev.period ? `(Tiết ${ev.period})` : ''}
                            </td>
                            <td className="p-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[11px]">
                                {ev.eventDomain} : {ev.eventCategoryKey}
                              </span>
                            </td>
                            <td className="p-3 max-w-xs truncate" title={ev.originalContent}>
                              &quot;{ev.originalContent}&quot;
                            </td>
                            <td className="p-3">
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold text-[11px]">
                                {crossSourceLabel(ev)}
                              </span>
                            </td>
                            <td className="p-3">
                              {ev.needsReconciliation ? (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[11px]" title={ev.reconciliationNote}>
                                  Cần đối chiếu ({ev.reconciliationNote || 'Lý do khác'})
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                  {link ? `Bản sao minh chứng của phiếu ${link.original.sourceRecordId}` : (statusArr.length ? statusArr.map(translateStatus).join(" · ") : translateStatus(ev.verificationStatus))}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination controls */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 text-xs">
                  <div className="text-slate-500">
                    Trang <strong>{safePage}</strong> / {totalPages} (Tổng số <strong>{filteredEvents.length}</strong> bản ghi)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(safePage - 1, 1))}
                      disabled={safePage === 1}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Trang trước</span>
                    </button>
                    <button
                      onClick={() => setCurrentPage((p) => Math.min(safePage + 1, totalPages))}
                      disabled={safePage === totalPages}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-medium disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      <span>Trang sau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

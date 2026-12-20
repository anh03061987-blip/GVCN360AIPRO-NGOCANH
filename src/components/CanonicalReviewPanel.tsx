/**
 * CROSS-FAST-03C.4.5: CanonicalReviewPanel.tsx
 * Interactive preview and confirmation interface for canonical cross-source event aggregation.
 * Features: source selection, session memory preview, stable canonicalEventId display,
 * score configuration integration, strictly locked official apply button,
 * and robust session inspection & linked evidence protection.
 */
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  GitCompare,
  CheckCircle,
  AlertTriangle,
  Lock,
  RefreshCw,
  HelpCircle,
  UserCheck,
} from 'lucide-react';
import { aggregateAndAnalyzeCrossSourceData } from '../utils/crossSourceAggregator';
import { evaluateGroupingProposal, buildCanonicalAggregation, type DecisionInput } from '../utils/crossSourceCanonical';
import { revalidateConfirmedSessionGroups, processConfirmedSessionGroups, selectCurrentSources, validateSessionPermissionsAndScope, stableSnapshot, createSourceSnapshot, type SessionContextScope, type ConfirmedSessionGroup } from '../utils/canonicalPreviewSession';
import { resolveVerifiedPreviewWeek, validatePreviewCriterion, type CanonicalPreviewReads } from '../utils/canonicalPreviewInputs';
import type { NormalizedCrossSourceEvent } from '../types/crossSourceEvent';

interface CanonicalReviewPanelProps {
  scope: SessionContextScope;
  reads?: CanonicalPreviewReads;
}
export function CanonicalReviewPanel({scope, reads}: CanonicalReviewPanelProps) {
  const [selection, setSelection] = useState<{id: string; snapshot: string}[]>([]);
  const [groups, setGroups] = useState<ConfirmedSessionGroup[]>([]);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(0);
  const [sessionNotice, setSessionNotice] = useState('Dữ liệu xác nhận chỉ lưu trong bộ nhớ phiên; sẽ mất khi làm mới trang hoặc rời giao diện.');
  const permission = validateSessionPermissionsAndScope(scope);
  const isOfficialTeacher = permission.valid && !!reads;
  const hasValidScope = isOfficialTeacher;
  const scopeSnapshot = stableSnapshot(scope);
  const context = scope;
  useEffect(() => { setSelection([]); setGroups([]); setSelectedWeekNum(0); }, [scopeSnapshot]);
  const report = useMemo(() => {
    if (!isOfficialTeacher || !reads) return {allEvents: [], linkedEvidence: []};
    return aggregateAndAnalyzeCrossSourceData({flexibleRecords: reads.records || [], tickets: reads.tickets || [], attendanceRecords: reads.attendance || [], students: reads.students || [], context: scope});
  }, [reads, scopeSnapshot, isOfficialTeacher]);
  const weekConfigs = useMemo(() => new Map(Array.from({length:35}, (_, i) => [i+1, resolveVerifiedPreviewWeek(reads?.history, i+1, scope)] as const)), [reads?.history, scopeSnapshot]);
  const resolveWeek = useCallback((week: number) => weekConfigs.get(week) || {value:null, errors:['Vui lòng chọn tuần.']}, [weekConfigs]);
  const configResolver = useCallback((week: number) => resolveWeek(week).value, [resolveWeek]);
  const resolvedWeek = resolveWeek(selectedWeekNum);
  const visibleEvents = useMemo(() => report.allEvents.filter(e => e.weekNumber === selectedWeekNum && selectedWeekNum > 0), [report, selectedWeekNum]);
  const configAdapterResult = resolvedWeek.value ? {valid: true as const, config: resolvedWeek.value.config, errors: [] as string[]} : {valid: false as const, config: null, errors: resolvedWeek.errors};
  const copies = useMemo(() => report.linkedEvidence.map(l => l.copy), [report]);
  const sourceGuard = useCallback((e: NormalizedCrossSourceEvent, week: number) => validatePreviewCriterion(e, reads?.records || [], resolveWeek(week)), [reads?.records, resolveWeek]);
  const revalidated = useMemo(() => revalidateConfirmedSessionGroups(groups, report.allEvents, scope, configResolver, copies, report.linkedEvidence, sourceGuard), [groups, report, scopeSnapshot, configResolver, copies, sourceGuard]);
  const confirmedIncidents = revalidated.confirmedGroups.map(g => g.canonicalRecord);
  useEffect(() => {
    if (revalidated.confirmedGroups.length !== groups.length) {
      setGroups(revalidated.confirmedGroups);
      setSessionNotice(revalidated.notice || 'Đã hủy xác nhận không còn hợp lệ.');
    }
  }, [revalidated, groups]);
  const selectedSourceIds = selection.map(s => s.id);
  const currentSelection = selectCurrentSources(selectedSourceIds, report.allEvents, scope, selectedWeekNum, copies);
  const selectedSources = currentSelection && currentSelection.every((e,i) => createSourceSnapshot(e) === selection[i].snapshot) ? currentSelection : [];
  const selectionValid = selectedSources.length === selection.length && selection.length > 0;
  useEffect(() => {
    if (selection.length && !selectionValid) { setSelection([]); setSessionNotice('Nguồn đã thay đổi hoặc không còn hợp lệ. Vui lòng chọn lại.'); }
  }, [selection.length, selectionValid]);
  const isLinkedEvidenceCopy = (e: NormalizedCrossSourceEvent) => copies.some(l => l.sourceEventId === e.sourceEventId);
  const sourceSelectable = (e: NormalizedCrossSourceEvent) => isOfficialTeacher && !!configAdapterResult.valid &&
    !!selectCurrentSources([e.sourceEventId], report.allEvents, scope, selectedWeekNum, copies) && !sourceGuard(e, selectedWeekNum);
  const handleToggleSelectSource = (id: string) => {
    if (selection.some(s => s.id === id)) { setSelection(prev => prev.filter(s => s.id !== id)); return; }
    const e = report.allEvents.find(e => e.sourceEventId === id);
    if (!e || !sourceSelectable(e) || confirmedIncidents.some(c => c.sourceEventIds.includes(id))) { setSessionNotice('Nguồn không đủ điều kiện chọn trong tuần hiện tại.'); return; }
    setSelection(prev => [...prev, {id, snapshot: createSourceSnapshot(e)}]);
  };
  // Synthetic fixed preview marker only; no real decision ID/time is allocated until click.
  const previewProposal = configAdapterResult.valid && selectionValid && isOfficialTeacher && !selectedSources.some(e => sourceGuard(e, selectedWeekNum))
    ? evaluateGroupingProposal(selectedSources, configAdapterResult.config, true, scope.ownerUid, {incidentId:'preview-only', confirmedBy:scope.ownerUid, confirmedAt:'1970-01-01T00:00:00.000Z'}) : null;
  const handleConfirmIncidentGroup = () => {
    if (!isOfficialTeacher || !configAdapterResult.valid || !selectionValid || !previewProposal?.validToMerge) return;
    if (typeof globalThis.crypto?.randomUUID !== 'function') { setSessionNotice('Trình duyệt không hỗ trợ tạo ID an toàn.'); return; }
    const decision: DecisionInput = {incidentId: `inc_${globalThis.crypto.randomUUID()}`, confirmedBy: scope.ownerUid, confirmedAt: new Date().toISOString()};
    const proposal = evaluateGroupingProposal(selectedSources, configAdapterResult.config, true, scope.ownerUid, decision);
    const result = processConfirmedSessionGroups(groups, report.allEvents, proposal, decision, scope, configResolver, selectedWeekNum, copies, report.linkedEvidence, sourceGuard);
    setGroups(result.confirmedGroups);
    setSessionNotice(result.notice);
    if (result.confirmedGroups.some(g => g.incidentId === decision.incidentId)) setSelection([]);
  };
  const handleCancelIncident = (id: string) => {
    setGroups(revalidated.confirmedGroups.filter(g => g.canonicalEventId !== id));
    setSessionNotice('Đã hủy xác nhận xem trước trong phiên.');
  };

  if (!isOfficialTeacher || !hasValidScope) {
    return (
      <div className="bg-amber-50 border border-amber-200 p-8 rounded-2xl text-center text-amber-900 space-y-3">
        <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
        <h3 className="font-bold text-base">Yêu cầu quyền Quản trị Chính thức & Phê duyệt</h3>
        <p className="text-sm text-amber-800 max-w-md mx-auto">
          Cần tài khoản GVCN đã phê duyệt và dữ liệu lớp, nguồn ghi nhận, lịch sử cấu hình đã được máy chủ xác minh. Khi đang tải, ngoại tuyến, có ghi chờ hoặc thiếu quyền, xác nhận xem trước bị khóa.
        </p>
      </div>
    );
  }

  const translateSession = (s: string) => (s === 'morning' ? 'Sáng' : s === 'afternoon' ? 'Chiều' : 'Chưa rõ');

  return (
    <div className="space-y-6">
      {/* Banner chế độ xem trước */}
      <div className="p-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-3">
          <GitCompare className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="font-bold text-sm text-[#102744]">Giao diện Xác nhận Sự việc Thống nhất & Xem trước Điểm (Chỉ lưu trong phiên)</h3>
            <p className="text-xs text-slate-600">
              Chọn các nguồn ghi nhận cùng một sự việc của học sinh (nghiêm cấm chọn bản sao minh chứng), kiểm tra cấu hình tuần ({selectedWeekNum}), và nhấn xác nhận xem trước. Nút áp dụng điểm chính thức luôn bị khóa an toàn.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3 py-1 rounded-xl bg-teal-100 text-teal-950 text-xs font-bold">
            {configAdapterResult.valid ? `Phiên bản cấu hình: v${configAdapterResult.config.configVersion}` : 'Chưa có cấu hình hợp lệ'}
          </span>
        </div>
      </div>

      {sessionNotice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center justify-between">
          <span>{sessionNotice}</span>
          <button onClick={() => setSessionNotice('')} className="text-blue-700 font-bold hover:underline">Đóng</button>
        </div>
      )}

      {/* Week Selector & Config status */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-bold text-slate-700">Chọn tuần áp dụng cấu hình:</span>
          <select
            value={selectedWeekNum}
            onChange={(e) => { setSelection([]); setSelectedWeekNum(Number(e.target.value)); }}
            className="px-3 py-1.5 rounded-xl border border-slate-300 font-medium bg-slate-50"
          >
            <option value={0}>Chọn tuần</option>
            {Array.from({ length: 35 }, (_, i) => i + 1).map(w => (
              <option key={w} value={w}>Tuần {w}</option>
            ))}
          </select>
        </div>
        <div className="text-slate-500 flex items-center gap-2">
          <span>Trạng thái cấu hình:</span>
          {configAdapterResult.valid ? (
            <span className="text-emerald-700 font-bold flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> Hợp lệ (v{configAdapterResult.config.configVersion}) — chỉ xem trước
            </span>
          ) : (
            <span className="text-rose-600 font-bold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {configAdapterResult.errors.join('; ')}
            </span>
          )}
        </div>
      </div>

      <p className="text-xs text-slate-600">
        Quy chế xem trước: ưu tiên tuần hiệu lực gần nhất, rồi phiên bản cao nhất trong tuần đó.
        Điểm dự kiến không thay thế quy chế hoặc điểm đã duyệt của phiếu cũ; không ghi điểm chính thức.
      </p>

      {/* Selection & Proposal Preview Area */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* All Sources List for Selection */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#0C9BA6]" />
              <span>Nguồn tuần đã chọn ({visibleEvents.length} nguồn)</span>
            </h3>
            <span className="text-xs text-slate-500 font-semibold">Chọn các nguồn cùng sự việc</span>
          </div>

          {visibleEvents.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">Chọn tuần để xem nguồn; nếu đã chọn, tuần này chưa có nguồn phù hợp.</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
              {visibleEvents.map((ev, idx) => {
                const isSelected = selectedSourceIds.includes(ev.sourceEventId);
                const isAlreadyConfirmed = confirmedIncidents.some(c => c.sourceEventIds.includes(ev.sourceEventId));
                const isLinked = isLinkedEvidenceCopy(ev);
                const selectable = sourceSelectable(ev);

                return (
                  <div
                    key={idx}
                    onClick={() => !isAlreadyConfirmed && selectable && handleToggleSelectSource(ev.sourceEventId)}
                    className={`p-3 rounded-xl border text-xs transition-all ${
                      isLinked
                        ? 'bg-rose-50/50 border-rose-200 opacity-70 cursor-not-allowed'
                        : isAlreadyConfirmed || !selectable
                        ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                        : isSelected
                        ? 'bg-teal-50 border-teal-300 shadow-xs cursor-pointer'
                        : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected || isAlreadyConfirmed}
                          disabled={isAlreadyConfirmed || !selectable}
                          onClick={e => e.stopPropagation()}
                          onChange={() => handleToggleSelectSource(ev.sourceEventId)}
                          className="rounded text-[#0C9BA6]"
                        />
                        <span>{ev.studentName || 'Không rõ'} ({ev.studentCode || 'N/A'}, Tổ {ev.teamId || '?'})</span>
                      </div>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${isLinked ? 'bg-rose-100 text-rose-800' : 'bg-teal-50 text-teal-800'}`}>
                        {ev.eventDomain} : {ev.eventCategoryKey} {isLinked ? '• (Bản sao minh chứng - Bị khóa)' : ''}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-600 flex items-center justify-between">
                      <span>&quot;{ev.originalContent}&quot;</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Tuần {ev.weekNumber ?? '?'} • {ev.eventDate} • {translateSession(ev.session)} {ev.period ? `(Tiết ${ev.period})` : ''} {ev.dutyShiftId ? `• Ca ${ev.dutyShiftId}` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">Nguồn: {ev.sourceCollection} • Trạng thái: {ev.sourceStatus} / {ev.verificationStatus}</div>
                    {!selectable && !isLinked && <div className="text-[11px] text-amber-700">{sourceGuard(ev, selectedWeekNum) || 'Khác tuần, thiếu cấu hình hoặc nguồn chưa hợp lệ.'}</div>}
                    {isLinked && <div className="text-[10px] text-rose-700 font-bold mt-1">Không được phép chọn bản sao minh chứng làm sự việc độc lập mới.</div>}
                    {isAlreadyConfirmed && <div className="text-[10px] text-slate-500 font-semibold mt-1">Đã gộp vào sự việc thống nhất trong phiên.</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Proposal Preview & Confirmation Actions */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#0C9BA6]" />
              <span>Xem trước Đề xuất Gộp & Điểm Dự Kiến</span>
            </h3>
            <span className="text-xs text-slate-500 font-semibold">Đã chọn: {selectedSources.length} nguồn</span>
          </div>

          {selectedSources.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              <HelpCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <span>Vui lòng chọn từ 1 nguồn trở lên ở bảng bên trái để xem trước đề xuất.</span>
            </div>
          ) : previewProposal ? (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div><strong>Trạng thái hợp lệ:</strong> {previewProposal.validToMerge && configAdapterResult.valid ? <span className="text-emerald-700 font-bold">Đủ điều kiện xem trước</span> : <span className="text-rose-600 font-bold">Không đủ điều kiện</span>}</div>
                <div><strong>Lý do / Ghi chú:</strong> {previewProposal.reason}</div>
                {previewProposal.conflictNotes.length > 0 && (
                  <div className="text-rose-700 space-y-1">
                    <strong>Mâu thuẫn cần giải quyết:</strong>
                    <ul className="list-disc pl-4">
                      {previewProposal.conflictNotes.map((note, nIdx) => <li key={nIdx}>{note}</li>)}
                    </ul>
                  </div>
                )}
              </div>

              {previewProposal.validToMerge && configAdapterResult.valid && (
                <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 space-y-1 text-teal-950">
                  <div>
                    <strong>Điểm dự kiến từ cấu hình:</strong>{' '}
                    <span className="font-extrabold text-sm text-teal-900">
                      {buildCanonicalAggregation(report.allEvents, [previewProposal], configAdapterResult.config, context?.ownerUid || '').canonicalEvents[0]?.projectedPoints ?? 'Chưa xác định'}
                    </span>
                  </div>
                  <div className="text-[11px] text-teal-800">Lý do chưa áp dụng điểm chính thức: Cơ chế ghi điểm thật đang khóa an toàn theo yêu cầu hệ thống.</div>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={handleConfirmIncidentGroup}
                  disabled={!previewProposal.validToMerge || !configAdapterResult.valid || selectedSources.some(s => isLinkedEvidenceCopy(s))}
                  className="px-4 py-2 rounded-xl bg-[#0C9BA6] text-white font-bold hover:bg-[#0a828c] disabled:opacity-40 disabled:cursor-not-allowed shadow-xs flex items-center gap-2"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Xác nhận cùng một sự việc (GVCN Chủ động)</span>
                </button>
                <button
                  onClick={() => setSelection([])}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-slate-700 font-medium hover:bg-slate-50"
                >
                  Hủy chọn
                </button>
              </div>
            </div>
          ) : <p className="text-xs text-amber-700">Nguồn hoặc cấu hình chưa đủ điều kiện; cần đối chiếu trước khi xác nhận.</p>}
        </div>
      </div>

      {/* Confirmed Incidents Session Memory List */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-sm text-[#102744] flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            <span>Sự việc thống nhất đã xác nhận trong phiên ({confirmedIncidents.length})</span>
          </h3>
          <span className="text-xs text-rose-600 font-semibold">Lưu ý: Dữ liệu xem trước sẽ mất khi tải lại trang hoặc rời giao diện</span>
        </div>

        {confirmedIncidents.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">Chưa có sự việc thống nhất nào được xác nhận trong phiên này.</p>
        ) : (
          <div className="space-y-3">
            {confirmedIncidents.map((incident, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <span>Học sinh: {incident.studentName} ({incident.studentCode})</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[11px]">{incident.canonicalEventId}</span>
                  </div>
                  <div className="text-slate-600">
                    Tuần {incident.weekNumber} • Ngày: <strong>{incident.eventDate}</strong> • Gồm <strong>{incident.sourceEventIds.length}</strong> nguồn • Điểm dự kiến:{' '}
                    <strong className="text-teal-800">{incident.projectedPoints ?? 'Chưa xác định'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Lý do chưa cho phép áp dụng chính thức: Chế độ ghi điểm thật bị khóa an toàn; đây là sự việc xem trước.
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* STRICTLY LOCKED APPLY BUTTON */}
                  <button
                    disabled={true}
                    className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-500 font-bold cursor-not-allowed flex items-center gap-1.5"
                    title="Chức năng áp dụng điểm chính thức đang khóa an toàn"
                  >
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Áp dụng điểm chính thức (Khóa)</span>
                  </button>
                  <button
                    onClick={() => handleCancelIncident(incident.canonicalEventId)}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 font-medium hover:bg-rose-50"
                  >
                    Hủy xác nhận
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

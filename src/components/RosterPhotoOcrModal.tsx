import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { OfficerRoleId, StudentRecord } from '../types/gvcn';
import { fetchAuthenticatedJson } from '../firebase';

export interface OcrRosterUpdateItem {
  student: StudentRecord;
  nextTeam: number;
  nextRoles: OfficerRoleId[];
}

interface RosterPhotoOcrModalProps {
  open: boolean;
  onClose: () => void;
  students: StudentRecord[];
  ownerUid: string;
  classWorkspaceId: string;
  geminiConnected: boolean;
  onOpenGeminiSetup?: () => void;
  onConfirmUpdates: (updates: OcrRosterUpdateItem[]) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

interface RawOcrEntry {
  studentCode?: string;
  fullName?: string;
  team?: number | string;
  role?: string;
}

interface PreviewRow {
  rowId: string;
  studentCode: string;
  fullName: string;
  team: number;
  roleId: '' | OfficerRoleId;
  rawRole: string;
  matchedStudentId: string | null;
  matchMethod: 'code' | 'name' | 'none';
  selected: boolean;
}

interface SelectedImageItem {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  dataBase64: string;
  previewUrl: string;
}

const ROLE_OPTIONS: { id: '' | OfficerRoleId; label: string }[] = [
  { id: '', label: 'Giữ nguyên / Thành viên' },
  { id: 'lop_truong', label: 'Lớp trưởng' },
  { id: 'lop_pho_lao_dong', label: 'Phó lao động' },
  { id: 'thu_quy', label: 'Thủ quỹ' },
  { id: 'bi_thu', label: 'Bí thư Chi đoàn' },
  { id: 'to_truong_1', label: 'Tổ trưởng Tổ 1' },
  { id: 'to_truong_2', label: 'Tổ trưởng Tổ 2' },
  { id: 'to_truong_3', label: 'Tổ trưởng Tổ 3' },
  { id: 'to_truong_4', label: 'Tổ trưởng Tổ 4' },
];

function normalizeText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeCode(raw: string): string {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function mapRoleTextToId(rawRole: string, team: number): '' | OfficerRoleId {
  const n = normalizeText(rawRole);
  if (!n) return '';
  if (n.includes('lop truong') || n === 'lt') return 'lop_truong';
  if (n.includes('lao dong') || n.includes('lop pho') || n.includes('pho lao dong') || n === 'pld') {
    return 'lop_pho_lao_dong';
  }
  if (n.includes('thu quy') || n === 'tq') return 'thu_quy';
  if (n.includes('bi thu') || n === 'bt') return 'bi_thu';
  if (n.includes('to truong') || n === 'tt') {
    const numMatch = n.match(/[1-4]/);
    const t = numMatch ? Number(numMatch[0]) : team >= 1 && team <= 4 ? team : 1;
    return `to_truong_${t}` as OfficerRoleId;
  }
  return '';
}

function parseTeamNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Math.max(1, Math.min(4, Math.trunc(val)));
  }
  const m = String(val || '').match(/[1-4]/);
  return m ? Number(m[0]) : 1;
}

function compressImageToBase64(file: File): Promise<{
  mimeType: 'image/jpeg';
  dataBase64: string;
  previewUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Không đọc được ảnh "${file.name}".`));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error(`Ảnh "${file.name}" không hợp lệ.`));
      img.onload = () => {
        const maxDim = 1600;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không khởi tạo được bộ xử lý ảnh trên trình duyệt.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.84);
        const base64 = compressedUrl.split(',')[1] || '';
        resolve({
          mimeType: 'image/jpeg',
          dataBase64: base64,
          previewUrl: compressedUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function extractJsonArray(rawText: string): RawOcrEntry[] {
  const cleaned = String(rawText || '')
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  if (!cleaned) return [];
  try {
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed as RawOcrEntry[];
    if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { students?: unknown }).students)) {
      return (parsed as { students: RawOcrEntry[] }).students;
    }
  } catch {
    const start = cleaned.indexOf('[');
    const end = cleaned.lastIndexOf(']');
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(cleaned.slice(start, end + 1));
      if (Array.isArray(parsed)) return parsed as RawOcrEntry[];
    }
  }
  throw new Error('Phản hồi AI chưa đúng định dạng danh sách JSON.');
}

export function RosterPhotoOcrModal({
  open,
  onClose,
  students,
  ownerUid,
  classWorkspaceId,
  geminiConnected,
  onOpenGeminiSetup,
  onConfirmUpdates,
  onToast,
}: RosterPhotoOcrModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<SelectedImageItem[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const resetAll = () => {
    setImages([]);
    setPreviewRows([]);
    setErrorMsg('');
  };

  const handleSelectFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, 6 - images.length);
    if (remaining === 0) {
      setErrorMsg('Tối đa 6 ảnh mỗi lần quét.');
      return;
    }
    const batch = files.slice(0, remaining);
    setErrorMsg('');
    try {
      const processed: SelectedImageItem[] = [];
      for (const file of batch) {
        const compressed = await compressImageToBase64(file);
        processed.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: compressed.mimeType,
          dataBase64: compressed.dataBase64,
          previewUrl: compressed.previewUrl,
        });
      }
      setImages((prev) => [...prev, ...processed]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không xử lý được ảnh đã chọn.');
    }
  };

  const matchStudent = (codeRaw: string, nameRaw: string): { student: StudentRecord | null; method: 'code' | 'name' | 'none' } => {
    const codeNorm = normalizeCode(codeRaw);
    if (codeNorm) {
      const byCode = students.find(
        (s) =>
          normalizeCode(s.code) === codeNorm ||
          (s.moetCode && normalizeCode(s.moetCode) === codeNorm)
      );
      if (byCode) return { student: byCode, method: 'code' };
    }
    const nameNorm = normalizeText(nameRaw);
    if (nameNorm) {
      const byName = students.find((s) => normalizeText(s.fullName) === nameNorm);
      if (byName) return { student: byName, method: 'name' };
    }
    return { student: null, method: 'none' };
  };

  const handleAnalyzeImages = async () => {
    if (images.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 ảnh danh sách hoặc ảnh phân tổ vnEdu.');
      return;
    }
    if (!geminiConnected) {
      setErrorMsg('Bạn chưa kết nối Gemini API key cá nhân.');
      return;
    }
    setIsAnalyzing(true);
    setErrorMsg('');

    const prompt = [
      'Hãy đọc toàn bộ ảnh chụp danh sách học sinh (có thể là ảnh chụp màn hình phân tổ trên vnEdu gồm 1 hoặc 2 tổ/ảnh, hoặc ảnh chụp danh sách giấy có cột Họ tên, Tổ, Chức vụ).',
      'Trích xuất thành mảng JSON thuần túy theo đúng schema sau (không giải thích thêm):',
      '[{"studentCode":"string (rỗng nếu không có)","fullName":"string","team":1,"role":"string (rỗng nếu không có)"}]',
      'Quy tắc:',
      '- Xác định đúng tiêu đề Tổ 1, Tổ 2, Tổ 3, Tổ 4 cho từng học sinh.',
      '- Nếu có cột Mã học sinh / Mã định danh trên vnEdu thì điền chính xác vào studentCode.',
      '- Nếu có cột Chức vụ (Lớp trưởng, Phó lao động, Thủ quỹ, Bí thư, Tổ trưởng...) thì ghi vào role; nếu không có thì để chuỗi rỗng.',
      '- Tuyệt đối không bỏ sót học sinh và không tự bịa thêm tên học sinh không có trong ảnh.',
    ].join('\n');

    try {
      const res = await fetchAuthenticatedJson<{ text?: string; error?: string }>('/api/gemini/analyze', {
        method: 'POST',
        body: {
          ownerUid,
          classId: classWorkspaceId,
          prompt,
          responseFormat: 'json',
          images: images.map((img) => ({ mimeType: img.mimeType, data: img.dataBase64 })),
        },
      });
      if (!res.ok || !res.data || res.data.error) {
        setErrorMsg(res.data?.error || res.error || 'Không phân tích được ảnh bằng Gemini AI.');
        return;
      }

      const entries = extractJsonArray(res.data.text || '');
      if (entries.length === 0) {
        setErrorMsg('Không tìm thấy danh sách học sinh rõ nét trong ảnh đã chọn.');
        return;
      }

      const rows: PreviewRow[] = entries.map((entry, idx) => {
        const studentCode = String(entry.studentCode || '').trim();
        const fullName = String(entry.fullName || '').trim();
        const team = parseTeamNumber(entry.team);
        const rawRole = String(entry.role || '').trim();
        const roleId = mapRoleTextToId(rawRole, team);
        const match = matchStudent(studentCode, fullName);
        return {
          rowId: `ocr_${idx}_${Date.now()}`,
          studentCode,
          fullName,
          team,
          roleId,
          rawRole,
          matchedStudentId: match.student?.id ?? null,
          matchMethod: match.method,
          selected: Boolean(match.student),
        };
      });

      setPreviewRows(rows);
      onToast(`Đã quét được ${rows.length} dòng. Vui lòng kiểm tra trước khi xác nhận cập nhật.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi khi quét ảnh danh sách bằng AI.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirm = async () => {
    const updates: OcrRosterUpdateItem[] = [];
    for (const row of previewRows) {
      if (!row.selected || !row.matchedStudentId) continue;
      const st = students.find((s) => s.id === row.matchedStudentId);
      if (!st) continue;
      const nextRoles: OfficerRoleId[] = row.roleId ? [row.roleId] : [];
      updates.push({
        student: st,
        nextTeam: row.team,
        nextRoles,
      });
    }
    if (updates.length === 0) {
      setErrorMsg('Chưa có dòng nào được ghép khớp & chọn để cập nhật.');
      return;
    }
    setIsApplying(true);
    setErrorMsg('');
    try {
      await onConfirmUpdates(updates);
      resetAll();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật Tổ & Chức vụ lúc này.');
    } finally {
      setIsApplying(false);
    }
  };

  const selectedCount = previewRows.filter((r) => r.selected && r.matchedStudentId).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quét ảnh danh sách học sinh bằng AI"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isAnalyzing && !isApplying) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0C9BA6] text-white flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-[#102744]">Quét ảnh phân tổ &amp; chức vụ bằng AI</h3>
              <p className="text-xs text-slate-600">
                Đọc ảnh chụp màn hình vnEdu (1–2 tổ/ảnh) hoặc danh sách giấy • Chỉ cập nhật <strong>Tổ</strong> và <strong>Chức vụ</strong> sau khi GVCN kiểm tra.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isAnalyzing || isApplying}
            className="p-2 rounded-xl hover:bg-slate-200 text-slate-600"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {!geminiConnected && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span>Tính năng này sử dụng <strong>Gemini API key cá nhân</strong> của giáo viên trên máy chủ bảo mật.</span>
              </div>
              {onOpenGeminiSetup && (
                <button
                  type="button"
                  onClick={onOpenGeminiSetup}
                  className="px-3 py-1.5 rounded-lg bg-[#102744] text-white font-bold"
                >
                  Kết nối API key
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Upload zone */}
          <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-600">
                Chọn tối đa <strong>6 ảnh</strong> (JPG, PNG, WebP). Hệ thống tự nén ảnh gọn trước khi gửi đọc OCR.
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectFiles}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isAnalyzing || isApplying || images.length >= 6}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-[#102744] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Chọn ảnh ({images.length}/6)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleAnalyzeImages()}
                  disabled={isAnalyzing || isApplying || images.length === 0 || !geminiConnected}
                  className="px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                  <span>{isAnalyzing ? 'Đang đọc ảnh...' : 'Phân tích bằng AI'}</span>
                </button>
              </div>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {images.map((img) => (
                  <div key={img.id} className="relative rounded-lg overflow-hidden border border-slate-200 bg-white group">
                    <img src={img.previewUrl} alt={img.name} className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                      disabled={isAnalyzing || isApplying}
                      className="absolute top-1 right-1 p-1 rounded-md bg-slate-900/70 text-white hover:bg-rose-600"
                      title="Xóa ảnh"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                    <div className="px-1.5 py-1 text-[10px] text-slate-600 truncate">{img.name}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editable Preview table */}
          {previewRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#102744]">
                  Bảng xem trước ({previewRows.length} dòng • {selectedCount} dòng sẽ cập nhật)
                </span>
                <span className="text-slate-500">
                  Ưu tiên ghép theo <strong>Mã học sinh</strong>, nếu không có mã sẽ ghép theo <strong>Họ tên</strong>.
                </span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#102744] text-white text-left">
                      <th className="py-2.5 px-2.5 text-center">Áp dụng</th>
                      <th className="py-2.5 px-2.5">Dữ liệu đọc từ ảnh</th>
                      <th className="py-2.5 px-2.5">Ghép học sinh trong lớp</th>
                      <th className="py-2.5 px-2.5 text-center">Tổ mới</th>
                      <th className="py-2.5 px-2.5">Chức vụ mới</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.map((row) => {
                      const matched = students.find((s) => s.id === row.matchedStudentId) || null;
                      return (
                        <tr key={row.rowId} className={row.selected ? 'bg-white' : 'bg-slate-50/70 opacity-75'}>
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              disabled={!row.matchedStudentId}
                              onChange={(e) =>
                                setPreviewRows((prev) =>
                                  prev.map((x) => (x.rowId === row.rowId ? { ...x, selected: e.target.checked } : x))
                                )
                              }
                              className="w-4 h-4 accent-teal-600"
                            />
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="font-bold text-slate-900">{row.fullName || '—'}</div>
                            <div className="text-[11px] text-slate-500">
                              {row.studentCode ? `Mã: ${row.studentCode}` : 'Không có mã'}
                              {row.rawRole ? ` • Chức vụ ảnh: ${row.rawRole}` : ''}
                            </div>
                          </td>
                          <td className="py-2 px-2.5">
                            <select
                              value={row.matchedStudentId || ''}
                              onChange={(e) => {
                                const nextId = e.target.value || null;
                                setPreviewRows((prev) =>
                                  prev.map((x) =>
                                    x.rowId === row.rowId
                                      ? { ...x, matchedStudentId: nextId, selected: Boolean(nextId) }
                                      : x
                                  )
                                );
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              <option value="">-- Chưa ghép học sinh --</option>
                              {students.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.fullName} ({st.code}) — Tổ {st.team}
                                </option>
                              ))}
                            </select>
                            <div className="mt-0.5 text-[10px] font-semibold">
                              {row.matchMethod === 'code' && matched ? (
                                <span className="text-emerald-700">Khớp mã học sinh</span>
                              ) : row.matchMethod === 'name' && matched ? (
                                <span className="text-sky-700">Khớp họ tên</span>
                              ) : matched ? (
                                <span className="text-indigo-700">Đã ghép thủ công</span>
                              ) : (
                                <span className="text-rose-600">Chưa khớp — cần chọn thủ công</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <select
                              value={row.team}
                              onChange={(e) =>
                                setPreviewRows((prev) =>
                                  prev.map((x) => (x.rowId === row.rowId ? { ...x, team: Number(e.target.value) } : x))
                                )
                              }
                              className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                            >
                              {[1, 2, 3, 4].map((t) => (
                                <option key={t} value={t}>
                                  Tổ {t}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-2.5">
                            <select
                              value={row.roleId}
                              onChange={(e) =>
                                setPreviewRows((prev) =>
                                  prev.map((x) =>
                                    x.rowId === row.rowId ? { ...x, roleId: e.target.value as '' | OfficerRoleId } : x
                                  )
                                )
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option key={opt.id || 'none'} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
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

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={resetAll}
            disabled={isAnalyzing || isApplying}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Làm mới
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing || isApplying}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => void handleConfirm()}
              disabled={isAnalyzing || isApplying || selectedCount === 0}
              className="px-4 py-2 rounded-xl bg-[#006B55] hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isApplying ? 'Đang cập nhật...' : `Xác nhận cập nhật (${selectedCount} HS)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

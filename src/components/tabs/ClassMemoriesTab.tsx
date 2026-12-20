import React, { useMemo, useState } from 'react';
import {
  Camera,
  Calendar,
  ExternalLink,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Pin,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Edit3,
  X,
  Check,
  Upload,
} from 'lucide-react';
import type { ClassConfig, ClassMemoryCategory, ClassMemoryRecord } from '../../types/gvcn';

const MEMORY_CATEGORIES: ClassMemoryCategory[] = [
  'Sự kiện lớp',
  'Hoạt động Đoàn - Hội',
  'Học tập & Thi đua',
  'Dã ngoại & Ngoại khóa',
  'Khoảnh khắc đáng nhớ',
];

const CATEGORY_BADGE_STYLES: Record<ClassMemoryCategory, string> = {
  'Sự kiện lớp': 'bg-teal-50 text-teal-800 border-teal-200',
  'Hoạt động Đoàn - Hội': 'bg-sky-50 text-sky-800 border-sky-200',
  'Học tập & Thi đua': 'bg-amber-50 text-amber-800 border-amber-200',
  'Dã ngoại & Ngoại khóa': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Khoảnh khắc đáng nhớ': 'bg-rose-50 text-rose-800 border-rose-200',
};

function formatDateVi(dateStr: string): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return dateStr;
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function compressImageToDataUrl(file: File, maxWidth = 800, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp tải lên không phải hình ảnh hợp lệ.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ nén ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 175000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        }
        if (dataUrl.length > 178000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.round(w * 0.7);
          smallCanvas.height = Math.round(h * 0.7);
          const sctx = smallCanvas.getContext('2d');
          if (sctx) {
            sctx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
            dataUrl = smallCanvas.toDataURL('image/jpeg', 0.5);
          }
        }
        if (dataUrl.length > 179000) {
          reject(new Error('Ảnh vẫn quá nặng sau khi nén. Vui lòng chọn ảnh nhỏ hơn hoặc dán link Google Drive/Photos.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export interface ClassMemoriesTabProps {
  classConfig: ClassConfig;
  memories: ClassMemoryRecord[];
  canEdit: boolean;
  onSaveMemory: (
    payload: Omit<ClassMemoryRecord, 'id' | 'ownerUid' | 'createdByName' | 'createdByRole' | 'createdAtMs'>,
    editingId?: string
  ) => Promise<boolean>;
  onTogglePin: (memory: ClassMemoryRecord) => Promise<void>;
  onDeleteMemory: (memory: ClassMemoryRecord) => Promise<void>;
  onToast: (message: string, type?: 'success' | 'error') => void;
}

export function ClassMemoriesTab({
  classConfig,
  memories,
  canEdit,
  onSaveMemory,
  onTogglePin,
  onDeleteMemory,
  onToast,
}: ClassMemoriesTabProps) {
  const [viewMode, setViewMode] = useState<'gallery' | 'timeline'>('gallery');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [previewMemory, setPreviewMemory] = useState<ClassMemoryRecord | null>(null);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState<ClassMemoryCategory>('Sự kiện lớp');
  const [story, setStory] = useState('');
  const [highlightTag, setHighlightTag] = useState('');
  const [albumUrl, setAlbumUrl] = useState('');
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [pinned, setPinned] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDate(new Date().toISOString().split('T')[0]);
    setCategory('Sự kiện lớp');
    setStory('');
    setHighlightTag('');
    setAlbumUrl('');
    setThumbnailDataUrl('');
    setPinned(false);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (m: ClassMemoryRecord) => {
    setEditingId(m.id);
    setTitle(m.title);
    setDate(m.date || new Date().toISOString().split('T')[0]);
    setCategory(m.category || 'Sự kiện lớp');
    setStory(m.story || '');
    setHighlightTag(m.highlightTag || '');
    setAlbumUrl(m.albumUrl || '');
    setThumbnailDataUrl(m.thumbnailDataUrl || '');
    setPinned(Boolean(m.pinned));
    setShowForm(true);
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    try {
      const compressed = await compressImageToDataUrl(file);
      setThumbnailDataUrl(compressed);
      onToast('Đã nén ảnh bìa gọn nhẹ để lưu nhanh trên hệ thống.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Không xử lý được ảnh.', 'error');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    if (!title.trim()) {
      onToast('Vui lòng nhập tiêu đề kỷ niệm.', 'error');
      return;
    }
    if (!story.trim()) {
      onToast('Vui lòng viết vài dòng chia sẻ / mô tả kỷ niệm.', 'error');
      return;
    }
    const cleanUrl = albumUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      onToast('Đường dẫn Album ảnh/Video cần bắt đầu bằng https:// hoặc http://', 'error');
      return;
    }

    setSaving(true);
    try {
      const ok = await onSaveMemory(
        {
          title: title.trim(),
          date: date.trim() || new Date().toISOString().split('T')[0],
          category,
          story: story.trim(),
          highlightTag: highlightTag.trim(),
          albumUrl: cleanUrl,
          thumbnailDataUrl,
          pinned,
        },
        editingId || undefined
      );
      if (ok) {
        setShowForm(false);
        resetForm();
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...memories]
      .filter((m) => {
        if (filterCategory !== 'all' && m.category !== filterCategory) return false;
        if (!q) return true;
        return (
          (m.title || '').toLowerCase().includes(q) ||
          (m.story || '').toLowerCase().includes(q) ||
          (m.highlightTag || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return (b.date || '').localeCompare(a.date || '') || (b.createdAtMs || 0) - (a.createdAtMs || 0);
      });
  }, [memories, filterCategory, searchQuery]);

  const handlePrintYearbook = () => {
    if (filteredMemories.length === 0) {
      onToast('Chưa có kỷ niệm nào để xuất sổ kỷ yếu.', 'error');
      return;
    }
    const win = window.open('', '_blank', 'width=960,height=780');
    if (!win) {
      onToast('Trình duyệt đang chặn cửa sổ in. Vui lòng cho phép pop-up rồi thử lại.', 'error');
      return;
    }
    const cardsHtml = filteredMemories
      .map(
        (m) => `
      <article style="border:1px solid #cbd5e1;border-radius:16px;padding:18px;margin-bottom:18px;page-break-inside:avoid;background:#ffffff;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;">
          <span style="font-size:12px;font-weight:700;color:#0C9BA6;text-transform:uppercase;">${escapeHtml(m.category)}</span>
          <span style="font-size:12px;color:#475569;">Ngày ${escapeHtml(formatDateVi(m.date))}</span>
        </div>
        <h2 style="margin:0 0 10px 0;font-size:18px;color:#102744;">${escapeHtml(m.title)}</h2>
        ${
          m.thumbnailDataUrl
            ? `<img src="${m.thumbnailDataUrl}" alt="${escapeHtml(m.title)}" style="width:100%;max-height:300px;object-fit:cover;border-radius:12px;margin-bottom:12px;" />`
            : ''
        }
        <p style="margin:0;font-size:14px;line-height:1.65;color:#334155;white-space:pre-line;">${escapeHtml(m.story)}</p>
        ${
          m.albumUrl
            ? `<p style="margin:10px 0 0 0;font-size:12px;color:#0369a1;">Album ảnh / Video: ${escapeHtml(m.albumUrl)}</p>`
            : ''
        }
      </article>`
      )
      .join('');

    win.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Sổ Kỷ Yếu Lớp ${escapeHtml(classConfig.className)} - ${escapeHtml(classConfig.schoolYear)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; max-width: 820px; margin: 24px auto; padding: 0 18px; color: #0f172a; background: #f8fafc; }
    @media print { body { background: #ffffff; margin: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="text-align:right;margin-bottom:16px;">
    <button onclick="window.print()" style="background:#102744;color:#fff;border:none;padding:10px 18px;border-radius:10px;font-weight:700;cursor:pointer;">In / Lưu PDF Kỷ Yếu</button>
  </div>
  <header style="text-align:center;padding:24px 16px;border-radius:18px;background:#102744;color:#ffffff;margin-bottom:24px;">
    <div style="font-size:13px;letter-spacing:1px;opacity:0.85;">${escapeHtml(classConfig.schoolName)} • NĂM HỌC ${escapeHtml(classConfig.schoolYear)}</div>
    <h1 style="margin:8px 0 6px 0;font-size:26px;">GÓC KỈ NIỆM &amp; SỔ KỶ YẾU LỚP ${escapeHtml(classConfig.className)}</h1>
    <div style="font-size:13px;opacity:0.9;">GVCN: ${escapeHtml(classConfig.teacherName)} • Tổng số dấu ấn: ${filteredMemories.length}</div>
  </header>
  ${cardsHtml}
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#102744] via-[#143d63] to-[#0C9BA6] text-white p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold text-teal-100">
            <Heart className="w-3.5 h-3.5 text-rose-300" />
            <span>Kho lưu trữ ký ức tập thể • {classConfig.className} ({classConfig.schoolYear})</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Camera className="w-6 h-6 text-teal-200" />
            <span>Góc Kỉ niệm lớp {classConfig.className}</span>
          </h2>
          <p className="text-xs sm:text-sm text-teal-100/90 max-w-2xl">
            Lưu giữ những dấu mốc đáng nhớ, câu chuyện lớp học, ảnh bìa nén gọn nhẹ và liên kết Album Google Drive / Photos của cả năm học.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrintYearbook}
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>In / Lưu PDF Kỷ yếu</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={openCreateForm}
              className="px-4 py-2.5 rounded-xl bg-white text-[#102744] hover:bg-teal-50 text-xs font-extrabold flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm kỷ niệm mới</span>
            </button>
          )}
        </div>
      </div>

      {/* Bộ lọc & Chuyển chế độ xem */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tiêu đề, câu chuyện, thẻ gắn..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs focus:border-[#0C9BA6] focus:outline-none"
            />
          </div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="all">Tất cả chủ đề ({memories.length})</option>
            {MEMORY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat} ({memories.filter((m) => m.category === cat).length})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setViewMode('gallery')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              viewMode === 'gallery' ? 'bg-white text-[#102744] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Thư viện thẻ</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              viewMode === 'timeline' ? 'bg-white text-[#102744] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Dòng thời gian</span>
          </button>
        </div>
      </div>

      {/* Form thêm / sửa kỷ niệm (chỉ GVCN) */}
      {showForm && canEdit && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white border-2 border-[#0C9BA6]/40 p-5 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="font-extrabold text-base text-[#102744] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0C9BA6]" />
              <span>{editingId ? 'Chỉnh sửa kỷ niệm lớp' : 'Lưu giữ kỷ niệm mới của lớp'}</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="md:col-span-2 space-y-1 text-xs font-semibold text-slate-700">
              <span>Tiêu đề kỷ niệm *</span>
              <input
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Đêm hội trại 26/3 đáng nhớ của tập thể lớp..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Ngày diễn ra *</span>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Chủ đề</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ClassMemoryCategory)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                {MEMORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Thẻ gắn nổi bật (tùy chọn)</span>
              <input
                type="text"
                maxLength={100}
                value={highlightTag}
                onChange={(e) => setHighlightTag(e.target.value)}
                placeholder="VD: Giải Nhất toàn trường, 20/11..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-700">
              <span>Link Album Google Drive / Photos / Video (tùy chọn)</span>
              <input
                type="url"
                maxLength={500}
                value={albumUrl}
                onChange={(e) => setAlbumUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-slate-700">
            <span>Câu chuyện / Lời nhắn lưu giữ *</span>
            <textarea
              rows={4}
              required
              maxLength={3000}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              placeholder="Ghi lại cảm xúc, những khoảnh khắc vui, thành tích hoặc lời nhắn của cô trò..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </label>

          {/* Tải ảnh bìa (tự động nén nhẹ trên trình duyệt) */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#102744] flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#0C9BA6]" />
                <span>Ảnh bìa minh họa (tùy chọn — tự động nén gọn nhẹ để tiết kiệm dung lượng)</span>
              </div>
              <label className="px-3 py-1.5 rounded-lg bg-[#102744] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>{compressing ? 'Đang nén ảnh...' : 'Chọn ảnh từ máy'}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={compressing}
                  onChange={handleImagePick}
                  className="hidden"
                />
              </label>
            </div>
            {thumbnailDataUrl && (
              <div className="relative inline-block">
                <img
                  src={thumbnailDataUrl}
                  alt="Ảnh bìa xem trước"
                  className="h-36 rounded-xl object-cover border border-slate-300"
                />
                <button
                  type="button"
                  onClick={() => setThumbnailDataUrl('')}
                  className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow"
                  title="Gỡ ảnh bìa"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
                className="w-4 h-4 accent-[#0C9BA6]"
              />
              <span>Ghim kỷ niệm này lên đầu trang</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving || compressing}
                className="px-5 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Đang lưu...' : editingId ? 'Cập nhật kỷ niệm' : 'Lưu vào Góc Kỉ niệm'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Danh sách kỷ niệm */}
      {filteredMemories.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#0C9BA6] mx-auto flex items-center justify-center">
            <Camera className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#102744]">Chưa có kỷ niệm nào được lưu</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {canEdit
              ? 'Hãy bấm "Thêm kỷ niệm mới" để lưu lại khoảnh khắc đầu tiên của tập thể lớp trong năm học này.'
              : 'GVCN chưa đăng tải kỷ niệm nào trong mục này.'}
          </p>
        </div>
      ) : viewMode === 'gallery' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredMemories.map((m) => (
            <article
              key={m.id}
              className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
            >
              {m.thumbnailDataUrl ? (
                <div className="relative h-48 bg-slate-100 cursor-pointer" onClick={() => setPreviewMemory(m)}>
                  <img src={m.thumbnailDataUrl} alt={m.title} className="w-full h-full object-cover" />
                  {m.pinned && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1 shadow">
                      <Pin className="w-3 h-3" />
                      <span>Nổi bật</span>
                    </span>
                  )}
                </div>
              ) : (
                <div className="px-4 pt-4 flex items-center justify-between">
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                      CATEGORY_BADGE_STYLES[m.category] || 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {m.category}
                  </span>
                  {m.pinned && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold flex items-center gap-1">
                      <Pin className="w-3 h-3" />
                      <span>Ghim</span>
                    </span>
                  )}
                </div>
              )}

              <div className="p-4 flex-1 flex flex-col space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Calendar className="w-3.5 h-3.5 text-[#0C9BA6]" />
                    {formatDateVi(m.date)}
                  </span>
                  {m.thumbnailDataUrl && (
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        CATEGORY_BADGE_STYLES[m.category] || 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {m.category}
                    </span>
                  )}
                </div>

                <h3
                  onClick={() => setPreviewMemory(m)}
                  className="font-extrabold text-base text-[#102744] hover:text-[#0C9BA6] cursor-pointer line-clamp-2"
                >
                  {m.title}
                </h3>

                {m.highlightTag && (
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-[11px] font-bold">
                      #{m.highlightTag}
                    </span>
                  </div>
                )}

                <p className="text-xs text-slate-600 leading-relaxed line-clamp-4 whitespace-pre-line flex-1">
                  {m.story}
                </p>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewMemory(m)}
                      className="text-xs font-bold text-[#0C9BA6] hover:underline"
                    >
                      Đọc trọn vẹn
                    </button>
                    {m.albumUrl && (
                      <a
                        href={m.albumUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Album</span>
                      </a>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onTogglePin(m)}
                        className={`p-1.5 rounded-lg border text-xs ${
                          m.pinned
                            ? 'bg-amber-50 border-amber-300 text-amber-700'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-100'
                        }`}
                        title={m.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(m)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        title="Chỉnh sửa"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa kỷ niệm "${m.title}" khỏi Góc Kỉ niệm lớp?`)) {
                            void onDeleteMemory(m);
                          }
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                        title="Xóa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMemories.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row gap-4"
            >
              <div className="md:w-36 shrink-0 space-y-1.5">
                <div className="text-sm font-extrabold text-[#0C9BA6]">{formatDateVi(m.date)}</div>
                <span
                  className={`inline-block px-2 py-0.5 rounded border text-[11px] font-bold ${
                    CATEGORY_BADGE_STYLES[m.category] || 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {m.category}
                </span>
                {m.pinned && (
                  <div className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                    <Pin className="w-3 h-3" />
                    <span>Đã ghim</span>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2">
                <h3 className="font-extrabold text-base text-[#102744]">{m.title}</h3>
                {m.highlightTag && (
                  <span className="inline-block px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-[11px] font-bold">
                    #{m.highlightTag}
                  </span>
                )}
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">{m.story}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {m.albumUrl && (
                    <a
                      href={m.albumUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold hover:bg-sky-100"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Mở Album ảnh / Video</span>
                    </a>
                  )}
                  {canEdit && (
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => openEditForm(m)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Xóa kỷ niệm "${m.title}"?`)) {
                            void onDeleteMemory(m);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        Xóa
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {m.thumbnailDataUrl && (
                <img
                  src={m.thumbnailDataUrl}
                  alt={m.title}
                  onClick={() => setPreviewMemory(m)}
                  className="w-full md:w-48 h-36 rounded-xl object-cover border border-slate-200 cursor-pointer shrink-0"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal đọc trọn vẹn kỷ niệm */}
      {previewMemory && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewMemory(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {previewMemory.thumbnailDataUrl && (
              <img
                src={previewMemory.thumbnailDataUrl}
                alt={previewMemory.title}
                className="w-full max-h-[75vh] object-contain bg-slate-100"
              />
            )}
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
                    CATEGORY_BADGE_STYLES[previewMemory.category] || 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {previewMemory.category}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewMemory(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <h3 className="text-xl font-extrabold text-[#102744]">{previewMemory.title}</h3>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                <span>Ngày {formatDateVi(previewMemory.date)}</span>
                <span>• Lưu bởi: {previewMemory.createdByName}</span>
                {previewMemory.highlightTag && (
                  <span className="text-teal-700 font-bold">#{previewMemory.highlightTag}</span>
                )}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line pt-2 border-t border-slate-100">
                {previewMemory.story}
              </p>
              {previewMemory.albumUrl && (
                <div className="pt-3">
                  <a
                    href={previewMemory.albumUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0C9BA6] hover:bg-teal-700 text-white text-xs font-bold"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Mở Album ảnh / Video đầy đủ</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

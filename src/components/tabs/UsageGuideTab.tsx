import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Search,
  Video,
  HelpCircle,
  ShieldCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Edit3,
  Save,
  UserCheck,
  Users,
  Award,
  DollarSign,
  Calendar,
  Sparkles,
  FileText,
  Printer,
  Heart,
  MessageSquare
} from 'lucide-react';
import type { EmulationMenuMode } from '../../utils/flexibleEmulation';

const SHOW_VIDEO_GUIDE = false;

interface UsageGuideTabProps {
  roles: readonly string[];
  mode: EmulationMenuMode;
  teacher: boolean;
  preview: boolean;
  availableTabs: { id: string; label: string }[];
  onNavigate: (tab: string) => void;
  workspaceId?: string;
  teacherName?: string;
}

interface FaqItem {
  q: string;
  a: string;
  category: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    q: 'Cán bộ lớp hoặc tổ trưởng gửi nhầm phiếu vi phạm lên Trung tâm kiểm duyệt thì xử lý thế nào?',
    a: 'GVCN vào Trung tâm kiểm duyệt, chọn tab Phiếu đề xuất hoặc Thi đua 360, bấm Từ chối hoặc Yêu cầu sửa đổi kèm lý do. Học sinh/cán bộ lớp sẽ nhận thông báo để gửi lại bản đúng.',
    category: 'Kiểm duyệt'
  },
  {
    q: 'Khi đổi phương thức giữa A/B/C và Thi đua 360, dữ liệu cũ có bị xóa mất không?',
    a: 'Hoàn toàn không. Hệ thống lưu song song toàn bộ dữ liệu lịch sử của cả 2 phương thức. Khi đổi qua lại, dữ liệu cũ được bảo lưu vẹn toàn.',
    category: 'Thi đua'
  },
  {
    q: 'Tôi bị lỗi "HTTP 503 Overloaded" hoặc "Timeout" khi dùng trợ lý AI Gemini?',
    a: 'Hiện tượng này xảy ra khi Google AI Studio quá tải tạm thời. Bạn chỉ cần chờ 10-15 giây rồi bấm lại nút Gửi/Tạo, hoặc kiểm tra lại API key hợp lệ trong mục Cài đặt Gemini AI.',
    category: 'AI Gemini'
  },
  {
    q: 'Tại sao giao diện in PDF lịch trực nhật bị tràn trang hoặc lệch lề?',
    a: 'Khi bấm In / Lưu PDF, trong bảng cài đặt máy in của trình duyệt, bạn hãy chọn Khổ giấy: A4 Ngang (Landscape) và Tắt mục "Đầu trang và chân trang" (Headers & footers).',
    category: 'In ấn'
  },
  {
    q: 'Học sinh có xem được số điện thoại của phụ huynh hoặc điểm thi đua của tổ khác không?',
    a: 'Không. Hệ thống phân quyền nghiêm ngặt theo thời gian thực. SĐT phụ huynh được mã hóa bảo mật và học sinh chỉ thấy dữ liệu của cá nhân hoặc tổ mình.',
    category: 'Bảo mật'
  },
  {
    q: 'Quên mật khẩu đăng nhập tài khoản Cán bộ lớp thì lấy lại bằng cách nào?',
    a: 'GVCN có quyền quản lý tài khoản cán bộ lớp, vào mục Quản lý Cán bộ lớp trong Hồ sơ học sinh để cấp lại mật khẩu mới ngay lập tức cho học sinh.',
    category: 'Tài khoản'
  },
  {
    q: 'Làm thế nào để cài ứng dụng lên màn hình chính điện thoại (PWA)?',
    a: 'Trên iPhone (Safari): Bấm nút Chia sẻ (Share) → Chọn "Thêm vào Màn hình chính". Trên Android (Chrome): Bấm nút 3 chấm → Chọn "Cài đặt ứng dụng" hoặc "Thêm vào màn hình chính".',
    category: 'Ứng dụng'
  },
  {
    q: 'Tôi muốn thêm môn học mới ngoài Ngữ văn / Toán để gọi tên học sinh bằng Vòng quay may mắn thì làm sao?',
    a: 'Vào phân hệ Vòng quay may mắn, chọn tab Môn tôi dạy hoặc bấm "+ Thêm lớp bộ môn", dán danh sách học sinh lớp đó vào là có thể quay số bình thường.',
    category: 'Dạy học'
  }
];

const DEFAULT_VIDEOS = [
  {
    id: 'vid1',
    title: 'Dành cho GVCN: Tổng quan & Duyệt phiếu hằng tuần',
    desc: 'Hướng dẫn thiết lập không gian lớp, duyệt phiếu tại Trung tâm kiểm duyệt và chốt sổ tuần.',
    defaultUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  },
  {
    id: 'vid2',
    title: 'Dành cho GVCN: Kết nối Gemini AI & Vòng quay may mắn',
    desc: 'Cách lấy API key miễn phí, khai thác trợ lý sư phạm AI và quay gọi tên học sinh trong giờ dạy.',
    defaultUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  },
  {
    id: 'vid3',
    title: 'Dành cho 4 Tổ trưởng: Ghi nhận & Nộp phiếu thi đua',
    desc: 'Thao tác nhập lỗi nhanh, tổng hợp lượt phát biểu và gửi phiếu tổng hợp tuần chuẩn xác.',
    defaultUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  },
  {
    id: 'vid4',
    title: 'Dành cho Phó lao động: Xếp lịch trực nhật & In PDF',
    desc: 'Phân công trực nhật chi tiết theo ngày/buổi, kiểm tra vệ sinh và xuất file A4 ngang chuyên nghiệp.',
    defaultUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  },
  {
    id: 'vid5',
    title: 'Dành cho Thủ quỹ & Bí thư: Thu chi quỹ lớp & Kỉ niệm lớp',
    desc: 'Lập phiếu thu/chi minh bạch, gửi kế hoạch Chi đoàn và đóng góp ảnh vào Góc Kỉ niệm lớp.',
    defaultUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  }
];

function convertToEmbedUrl(url: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.includes('embed/')) return trimmed;
  if (trimmed.includes('youtube.com/watch?v=')) {
    const v = trimmed.split('watch?v=')[1]?.split('&')[0];
    if (v) return `https://www.youtube.com/embed/${v}`;
  }
  if (trimmed.includes('youtu.be/')) {
    const v = trimmed.split('youtu.be/')[1]?.split('?')[0];
    if (v) return `https://www.youtube.com/embed/${v}`;
  }
  if (trimmed.includes('drive.google.com') && trimmed.includes('/view')) {
    return trimmed.replace('/view', '/preview');
  }
  return trimmed;
}

export default function UsageGuideTab({
  roles,
  mode,
  teacher,
  preview,
  availableTabs,
  onNavigate,
  workspaceId = 'default_ws',
  teacherName = 'GVCN'
}: UsageGuideTabProps) {
  const [activeMainTab, setActiveMainTab] = useState<'teacher' | 'officer' | 'videos'>('teacher');
  const [selectedOfficerRole, setSelectedOfficerRole] = useState<string>(() => {
    if (roles.includes('lop_truong')) return 'lop_truong';
    if (roles.some(r => r.startsWith('to_truong_'))) return 'to_truong';
    if (roles.includes('lop_pho_lao_dong')) return 'pho_lao_dong';
    if (roles.includes('thu_quy')) return 'thu_quy';
    if (roles.includes('bi_thu')) return 'bi_thu';
    return 'lop_truong';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    t1: true,
    t2: true,
    t3: true,
    t4: true,
    t5: true,
    o1: true,
    o2: true,
    o3: true,
    o4: true,
    o5: true,
    o6: true,
    o7: true
  });

  const videoStorageKey = `gvcn360_guide_videos_${workspaceId}`;
  const [customVideoLinks, setCustomVideoLinks] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(videoStorageKey);
      if (raw) return JSON.parse(raw);
    } catch {}
    return {};
  });
  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [videoUrlInput, setVideoUrlInput] = useState('');

  const handleSaveVideoUrl = (vidId: string) => {
    const updated = { ...customVideoLinks, [vidId]: videoUrlInput.trim() };
    setCustomVideoLinks(updated);
    try {
      localStorage.setItem(videoStorageKey, JSON.stringify(updated));
    } catch {}
    setEditingVideoId(null);
    setVideoUrlInput('');
  };

  const toggleSection = (key: string) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev.key }));
  };

  const filteredFaq = useMemo(() => {
    if (!searchQuery.trim()) return FAQ_ITEMS;
    const q = searchQuery.toLowerCase();
    return FAQ_ITEMS.filter(
      item => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fadeIn">
      {/* Header Banner */}
      <header className="rounded-2xl bg-gradient-to-r from-[#102744] via-[#0b3c5d] to-[#006B55] text-white p-6 shadow-md relative overflow-hidden">
        <div className="absolute right-0 bottom-0 opacity-10 translate-x-8 translate-y-8">
          <BookOpen className="w-64 h-64" />
        </div>
        <div className="relative z-10 space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-teal-500/30 text-teal-200 border border-teal-400/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide">
              Hệ thống quản lý lớp học thông minh v3.6
            </span>
            <span className="bg-white/10 text-white px-3 py-1 rounded-full text-xs font-semibold">
              {mode === 'flexible_points' ? 'Thi đua linh hoạt 360' : 'Thi đua A/B/C'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">Hướng dẫn sử dụng GVCN 360 AI PRO</h1>
          <p className="text-slate-200 text-sm md:text-base max-w-3xl leading-relaxed">
            Cẩm nang cầm tay chỉ việc chi tiết dành riêng cho Giáo viên chủ nhiệm, Ban cán sự lớp và các Tổ trưởng. Thao tác chuẩn xác, bảo mật dữ liệu tuyệt đối.
          </p>
          {preview && (
            <div className="mt-3 inline-flex items-center gap-2 bg-amber-500/20 border border-amber-400 text-amber-100 px-3 py-1.5 rounded-xl text-xs font-bold">
              <span>⚠️ Đang ở chế độ GVCN xem thử vai trò cán bộ lớp. Đọc hướng dẫn không làm thay đổi dữ liệu thật.</span>
            </div>
          )}
        </div>
      </header>

      {/* Search & Quick Navigation Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <button
            type="button"
            onClick={() => setActiveMainTab('teacher')}
            className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 ${
              activeMainTab === 'teacher'
                ? 'bg-[#102744] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-4 h-4 text-teal-400" />
            Hướng dẫn Giáo viên (GVCN)
          </button>
          <button
            type="button"
            onClick={() => setActiveMainTab('officer')}
            className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 ${
              activeMainTab === 'officer'
                ? 'bg-[#102744] text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Users className="w-4 h-4 text-teal-400" />
            Sổ tay Cán bộ lớp &amp; Học sinh
          </button>
          {SHOW_VIDEO_GUIDE && (
            <button
              type="button"
              onClick={() => setActiveMainTab('videos')}
              className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-all flex items-center gap-2 ${
                activeMainTab === 'videos'
                  ? 'bg-[#102744] text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Video className="w-4 h-4 text-teal-400" />
              Video &amp; Hỏi đáp nhanh (FAQ)
            </button>
          )}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            type="text"
            placeholder="Tìm kiếm tính năng, quy trình..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      </div>

      {/* AREA 1: TEACHER GUIDE */}
      {activeMainTab === 'teacher' && (
        <div className="space-y-6">
          <div className="bg-teal-50 border border-teal-200 rounded-2xl p-5 flex items-start gap-4">
            <div className="p-3 bg-teal-600 text-white rounded-xl">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-teal-900 text-base">Tổng quan vận hành dành cho Giáo viên chủ nhiệm</h3>
              <p className="text-teal-800 text-sm mt-1 leading-relaxed">
                Với tư cách là Quản trị viên không gian lớp, GVCN toàn quyền cấu hình năm học, kiểm duyệt phiếu thi đua, kết nối AI, phân quyền tài khoản cán bộ lớp và xuất báo cáo học kỳ.
              </p>
            </div>
          </div>

          {/* Section 1: Thiết lập đầu năm & Tải danh sách học sinh */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t1')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">1</div>
                <span>Bước 1 (GVCN) — Chuẩn bị &amp; Tải danh sách học sinh + Phân tổ cực nhanh (Hỗ trợ 2 cách)</span>
              </div>
              {expandedSections.t1 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t1 && (
              <div className="p-6 space-y-5 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <div className="space-y-4">
                  {/* Cách 1 */}
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                    <h4 className="font-extrabold text-[#102744] flex items-center gap-2 text-base">
                      <CheckCircle2 className="w-5 h-5 text-teal-600" /> Cách 1 (Truyền thống): Tải file Excel từ vnEdu &amp; Bổ sung cột
                    </h4>
                    <ul className="list-disc pl-5 space-y-2">
                      <li>
                        <strong>Nguồn file Excel:</strong> Giáo viên sử dụng file Excel danh sách lớp có sẵn hoặc tải trực tiếp từ hệ thống <strong>vnEdu</strong> theo đúng đường dẫn: <br />
                        <code className="bg-teal-50 text-teal-900 px-2 py-1 rounded font-semibold border border-teal-200 inline-block mt-1">Start → Quản lí học sinh → Hồ sơ học sinh → chọn học sinh đúng lớp mình chủ nhiệm → Xuất Excel</code>
                      </li>
                      <li>
                        <strong>Bổ sung 2 cột trước khi tải lên:</strong>
                        <div className="grid md:grid-cols-2 gap-3 mt-2">
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <strong className="text-[#102744]">Cột `Tổ`:</strong> Điền số tổ tương ứng của từng thành viên (<code className="bg-slate-100 px-1 rounded">1, 2, 3, 4</code> hoặc <code className="bg-slate-100 px-1 rounded">Tổ 1..Tổ 4</code>).
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <strong className="text-[#102744]">Cột `Chức vụ`:</strong> Điền chức vụ cho Ban cán sự lớp (<code className="bg-slate-100 px-1 rounded">Lớp trưởng</code>, <code className="bg-slate-100 px-1 rounded">Phó lao động</code>, <code className="bg-slate-100 px-1 rounded">Thủ quỹ</code>, <code className="bg-slate-100 px-1 rounded">Bí thư</code>, <code className="bg-slate-100 px-1 rounded">Tổ trưởng</code>; học sinh thường để trống).
                          </div>
                        </div>
                      </li>
                    </ul>
                  </div>

                  {/* Cách 2: Khuyên dùng AI */}
                  <div className="bg-gradient-to-r from-teal-50 via-emerald-50 to-sky-50 p-5 rounded-2xl border-2 border-teal-400 shadow-sm space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-600 text-white text-xs font-bold uppercase tracking-wide">
                      <Sparkles className="w-3.5 h-3.5" /> Cách 2 (Cực nhanh — Khuyên dùng): Quét ảnh danh sách bằng AI
                    </div>
                    <ol className="list-decimal pl-5 space-y-2 text-slate-800">
                      <li>
                        <strong>Chuẩn bị ảnh:</strong> Ảnh chụp danh sách giấy đã có phân tổ &amp; cán sự lớp, HOẶC truy cập vnEdu chọn <code className="bg-white px-1.5 py-0.5 rounded border">Sổ chủ nhiệm → Quản lí lớp → Quản lí danh sách tổ</code>.
                      </li>
                      <li>
                        <strong>Mẹo thu nhỏ màn hình:</strong> Nếu danh sách 1 tổ dài không hiện đủ trên màn hình, hãy giữ phím <code className="bg-white px-1.5 py-0.5 rounded border font-bold">Ctrl</code> + lăn con lăn chuột để thu nhỏ trang web vừa khung hình.
                      </li>
                      <li>
                        <strong>Chụp màn hình 4 tổ:</strong> Bấm tổ hợp phím <code className="bg-white px-1.5 py-0.5 rounded border font-bold">Windows + Shift + S</code> (hoặc phím <code className="bg-white px-1.5 py-0.5 rounded border font-bold">Print Screen</code>) chụp lần lượt <strong>4 ảnh cho 4 tổ</strong>. <em>Lưu ý: ảnh chụp màn hình trên Windows thường tự lưu trong thư mục `Pictures` (hoặc `Pictures → Screenshots`).</em>
                      </li>
                      <li>
                        <strong>Thao tác trên app:</strong> Mở tab <strong>Hồ sơ học sinh</strong> trên app → bấm nút <strong>Quét ảnh danh sách (AI)</strong> → chọn đúng 4 ảnh 4 tổ → bấm <strong>Phân tích bằng AI</strong>.
                      </li>
                      <li>
                        <strong>Kiểm tra &amp; Lưu:</strong> Hệ thống hiện bảng xem trước danh sách đã tự phân theo từng tổ → GV chọn nhanh <strong>Chức vụ</strong> cho cán sự lớp (nếu cần) → bấm <strong>Xác nhận cập nhật</strong> (hệ thống giữ nguyên 100% Ngày sinh, Mã MOET, SĐT phụ huynh).
                      </li>
                    </ol>
                  </div>

                  {/* Xử lý nghỉ học giữa năm */}
                  <div className="bg-amber-50/70 p-4 rounded-2xl border border-amber-200 space-y-2">
                    <h5 className="font-extrabold text-amber-900">Xử lý học sinh nghỉ học / chuyển trường giữa năm</h5>
                    <p className="text-xs text-amber-900 leading-relaxed">
                      Tuyệt đối không bấm nút Xóa (thùng rác đỏ) để tránh làm mất điểm số và lịch sử các tuần trước. Thay vào đó, bấm cây bút <strong>Sửa</strong> ở dòng học sinh đó → chọn trạng thái <strong>Đã nghỉ / Chuyển đi</strong> kèm <strong>Ngày hiệu lực nghỉ</strong>. Hệ thống sẽ tự động giữ nguyên hồ sơ lịch sử, ẩn học sinh khỏi các bảng ghi nhận tuần từ ngày nghỉ trở đi và cập nhật sĩ số "đang học" chính xác.
                    </p>
                  </div>
                </div>

                {availableTabs.some(t => t.id === 'students') && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('students')}
                      className="bg-[#102744] text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-[#0b3c5d] inline-flex items-center gap-1.5 shadow-xs"
                    >
                      Mở Hồ sơ học sinh ngay →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Phân quyền 9 vị trí & Kiêm nhiệm */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t2')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">2</div>
                <span>Bước 2 (GVCN) — Phân quyền 9 vị trí &amp; Kiêm nhiệm 2 chức vụ trên 1 tài khoản</span>
              </div>
              {expandedSections.t2 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t2 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>Hệ thống hỗ trợ 9 vị trí cán sự lớp chuyên biệt:</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 font-semibold text-xs">
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">1. Lớp trưởng (lop_truong)</span>
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">2. Phó lao động (pho_lao_dong)</span>
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">3. Thủ quỹ (thu_quy)</span>
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">4. Bí thư Chi đoàn (bi_thu)</span>
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">5–8. Tổ trưởng Tổ 1–4 (to_truong_1..4)</span>
                  <span className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">9. Giáo viên chủ nhiệm (gvcn)</span>
                </div>
                <div className="bg-teal-50 p-4 rounded-xl border border-teal-200 space-y-2">
                  <strong className="text-teal-900">Tính năng kiêm nhiệm 2 chức vụ:</strong>
                  <p className="text-xs text-teal-800">
                    Một học sinh có thể đảm nhiệm đồng thời 2 vai trò trên cùng 1 tài khoản duy nhất (ví dụ: Vừa là <strong>Lớp trưởng</strong> vừa kiêm nhiệm <strong>Tổ trưởng Tổ 3</strong>). Khi đăng nhập, em đó sẽ thấy đầy đủ các menu của cả 2 phân quyền mà không cần tạo nhiều tài khoản.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Quy chế thi đua 360 & Xếp loại Rèn luyện */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t3')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">3</div>
                <span>Bước 3 (GVCN) — Vận hành Quy chế thi đua 360, Duyệt 1 chạm &amp; Thông tư 22</span>
              </div>
              {expandedSections.t3 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t3 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <ol className="list-decimal pl-5 space-y-2">
                  <li><strong>Cài đặt Quy chế:</strong> Vào tab <strong>Quy chế thi đua</strong> để tùy chỉnh điểm nền (mặc định 100đ), mức trừ điểm các lỗi vi phạm và điểm cộng phát biểu.</li>
                  <li><strong>Trung tâm kiểm duyệt 1 chạm:</strong> GVCN mở tab Kiểm duyệt, xem danh sách chờ duyệt từ 4 tổ. Hệ thống hỗ trợ xử lý 1 chạm cho các trường hợp đặc biệt (<code className="bg-slate-100 px-1 rounded font-bold">Vắng CP 0đ</code>, <code className="bg-slate-100 px-1 rounded font-bold">Vắng KP</code>, <code className="bg-slate-100 px-1 rounded font-bold">Vi phạm đặc biệt</code>).</li>
                  <li><strong>Xếp loại Rèn luyện (Hạnh kiểm) Thông tư 22:</strong> Tại tab <strong>Hồ sơ Rèn luyện 360</strong>, hệ thống tự động tổng hợp điểm rèn luyện HK I, HK II và Cả năm theo các mức (Tốt, Khá, Đạt, Chưa đạt) kèm chức năng xuất Excel đối chiếu vnEdu.</li>
                </ol>
              </div>
            )}
          </div>

          {/* Section 4: Môn tôi dạy, Vòng quay & AI */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t4')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">4</div>
                <span>Bước 4 (GVCN) — Môn tôi dạy, Vòng quay may mắn &amp; Kết nối Gemini AI</span>
              </div>
              {expandedSections.t4 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t4 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p><strong>Vòng quay may mắn:</strong> Công cụ gọi tên học sinh ngẫu nhiên cực kỳ sinh động trong giờ dạy môn học. GVCN có thể bấm <code className="bg-slate-100 px-1 rounded">+ Thêm lớp bộ môn</code> để dán danh sách lớp bộ môn khác (Tin học, Lịch sử,...) vào quay số độc lập.</p>
                <p><strong>Cài đặt Gemini AI cá nhân:</strong> Lấy khóa API miễn phí từ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-teal-600 underline font-semibold">Google AI Studio</a> và dán vào bảng cài đặt AI để kích hoạt Trợ lý nhận xét học bạ tự động.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AREA 2: CLASS OFFICER & STUDENT MANUAL */}
      {activeMainTab === 'officer' && (
        <div className="space-y-6">
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 flex items-start gap-4">
            <div className="p-3 bg-indigo-600 text-white rounded-xl">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-extrabold text-indigo-900 text-base">Sổ tay nghiệp vụ Ban Cán sự lớp &amp; Học sinh</h3>
              <p className="text-indigo-800 text-sm mt-1 leading-relaxed">
                Hướng dẫn chi tiết từng bước cho Lớp trưởng, 4 Tổ trưởng, Phó lao động, Thủ quỹ, Bí thư Chi đoàn và Góc Kỉ niệm lớp.
              </p>
            </div>
          </div>

          {/* Role switcher pills */}
          <div className="flex flex-wrap gap-2 bg-white p-3 rounded-2xl border border-slate-200 shadow-xs">
            {[
              { id: 'to_truong', label: '4 Tổ trưởng' },
              { id: 'lop_truong', label: 'Lớp trưởng' },
              { id: 'pho_lao_dong', label: 'Phó lao động' },
              { id: 'thu_quy', label: 'Thủ quỹ lớp' },
              { id: 'bi_thu', label: 'Bí thư Chi đoàn' },
            ].map(r => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedOfficerRole(r.id)}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  selectedOfficerRole === r.id
                    ? 'bg-[#102744] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Role manuals */}
          {selectedOfficerRole === 'to_truong' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700 leading-relaxed shadow-xs">
              <h4 className="font-extrabold text-[#102744] text-lg flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" /> Sổ tay 4 Tổ trưởng — Ghi nhận Thi đua 360 &amp; Nộp phiếu tuần
              </h4>
              <ol className="list-decimal pl-5 space-y-2.5">
                <li><strong>Đăng nhập tài khoản tổ:</strong> Nhập nickname được GVCN cấp (ví dụ <code className="bg-slate-100 px-1 rounded font-mono font-bold">12d6.tt1</code>) và mật khẩu khởi tạo để vào không gian riêng của Tổ.</li>
                <li><strong>Chọn tuần &amp; Ngày ghi nhận:</strong> Hệ thống tự động mở đúng Tuần và Ngày hôm nay. Bạn có thể chọn lại ngày trong tuần (từ Thứ Hai đến Thứ Bảy).</li>
                <li><strong>Nhập lỗi 1 chạm:</strong> Chọn tên thành viên trong tổ, tích chọn lỗi vi phạm (hoặc nhập nhanh bằng cách gõ mã lỗi), nhập số lượt phát biểu. <em>Lưu ý: Vắng có phép được tính 0đ theo đúng quy chế.</em></li>
                <li><strong>Kiểm tra &amp; Gửi:</strong> Xem lại bảng tổng hợp trong tuần của tổ, sau đó bấm <strong>Gửi ghi nhận lên Trung tâm Kiểm duyệt</strong> để GVCN duyệt.</li>
              </ol>
            </div>
          )}

          {selectedOfficerRole === 'lop_truong' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700 leading-relaxed shadow-xs">
              <h4 className="font-extrabold text-[#102744] text-lg flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" /> Sổ tay Lớp trưởng — Quán xuyến nề nếp &amp; Điểm danh lớp
              </h4>
              <ol className="list-decimal pl-5 space-y-2.5">
                <li>Theo dõi tổng quan sĩ số toàn lớp, kiểm tra nhanh danh sách vắng mặt đầu giờ sáng và chiều.</li>
                <li>Hỗ trợ đôn đốc 4 tổ trưởng hoàn thành ghi nhận thi đua hằng ngày trước thời hạn GVCN yêu cầu.</li>
                <li>Phối hợp cùng GVCN rà soát các phiếu đề xuất chờ duyệt trong Trung tâm kiểm duyệt.</li>
              </ol>
            </div>
          )}

          {selectedOfficerRole === 'pho_lao_dong' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700 leading-relaxed shadow-xs">
              <h4 className="font-extrabold text-[#102744] text-lg flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" /> Sổ tay Phó lao động — Xếp lịch trực nhật &amp; In PDF A4 Ngang
              </h4>
              <ol className="list-decimal pl-5 space-y-2.5">
                <li>Truy cập phân hệ <strong>Không gian Phó lao động</strong> → chọn tab <strong>Lịch trực nhật</strong>.</li>
                <li>Phân công nhóm học sinh trực nhật theo ngày trong tuần và buổi (Sáng / Chiều).</li>
                <li>Kiểm tra vệ sinh lớp học, ghi nhận đánh giá và bấm nút <strong>In / Xuất PDF</strong> (chọn khổ giấy <strong>A4 Ngang</strong> và tắt headers/footers trên trình duyệt để có bản in lịch trực nhật đẹp mắt kèm sẵn ô ký tên).</li>
              </ol>
            </div>
          )}

          {selectedOfficerRole === 'thu_quy' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700 leading-relaxed shadow-xs">
              <h4 className="font-extrabold text-[#102744] text-lg flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" /> Sổ tay Thủ quỹ lớp — Quản lý Sổ quỹ minh bạch
              </h4>
              <ol className="list-decimal pl-5 space-y-2.5">
                <li>Vào tab <strong>Sổ quỹ lớp</strong>, lập phiếu thu quỹ hoặc phiếu chi quỹ khi có phát sinh chi tiêu.</li>
                <li>Đính kèm hình ảnh hóa đơn minh chứng (nếu có) và gửi phiếu lên GVCN phê duyệt để số dư tự động cập nhật thời gian thực.</li>
              </ol>
            </div>
          )}

          {selectedOfficerRole === 'bi_thu' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-sm text-slate-700 leading-relaxed shadow-xs">
              <h4 className="font-extrabold text-[#102744] text-lg flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-teal-600" /> Sổ tay Bí thư Chi đoàn &amp; Góc Kỉ niệm lớp
              </h4>
              <ol className="list-decimal pl-5 space-y-2.5">
                <li>Lập kế hoạch hoạt động Chi đoàn, đăng ký các phong trào thi đua và gửi duyệt.</li>
                <li>Truy cập <strong>Góc Kỉ niệm lớp</strong> để đóng góp hình ảnh sinh hoạt tập thể, lưu giữ kỷ niệm tuổi học trò.</li>
              </ol>
            </div>
          )}
        </div>
      )}

      {/* FAQ SECTION */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-teal-600" /> Hỏi đáp nhanh (FAQ) &amp; Xử lý sự cố thường gặp
          </h3>
          <span className="text-xs font-bold bg-slate-100 px-2.5 py-1 rounded-lg text-slate-600">{filteredFaq.length} câu hỏi</span>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {filteredFaq.map((item, idx) => (
            <div key={idx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-100 text-teal-900">{item.category}</span>
              </div>
              <h4 className="font-bold text-slate-900 text-sm">{item.q}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

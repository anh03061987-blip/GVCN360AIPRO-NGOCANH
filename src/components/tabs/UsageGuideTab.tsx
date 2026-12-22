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
  // YouTube watch link
  if (trimmed.includes('youtube.com/watch?v=')) {
    const v = trimmed.split('watch?v=')[1]?.split('&')[0];
    if (v) return `https://www.youtube.com/embed/${v}`;
  }
  if (trimmed.includes('youtu.be/')) {
    const v = trimmed.split('youtu.be/')[1]?.split('?')[0];
    if (v) return `https://www.youtube.com/embed/${v}`;
  }
  // Google Drive preview link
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
  // Determine initial main tab: if teacher (and not previewing officer role), default to 'teacher' or 'videos'. Otherwise default to officer role tab if officer.
  const isOfficerLogin = !teacher || roles.some(r => r !== 'gvcn' && r !== 'test_mode');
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
    o1: true
  });

  // Video links customization state persisted in localStorage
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
            Sổ tay Cán bộ lớp & Học sinh
          </button>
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
            Video & Hỏi đáp nhanh (FAQ)
          </button>
        </div>

        {/* Global Search Input */}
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

          {/* Section 1: Thiết lập đầu năm */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t1')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">1</div>
                <span>Thiết lập đầu năm & Nhập danh sách học sinh (Excel / Thủ công)</span>
              </div>
              {expandedSections.t1 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t1 && (
              <div className="p-6 space-y-5 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <div className="space-y-4">
                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                    <h4 className="font-extrabold text-[#102744] flex items-center gap-2 text-base">
                      <CheckCircle2 className="w-5 h-5 text-teal-600" /> Bước 1 — Chuẩn bị và tải danh sách học sinh từ Excel (vnEdu)
                    </h4>
                    <ul className="list-disc pl-5 space-y-2">
                      <li>
                        <strong>Nguồn file Excel:</strong> Giáo viên sử dụng file Excel danh sách lớp có sẵn hoặc tải trực tiếp từ hệ thống <strong>vnEdu</strong> theo đường dẫn chuẩn: <br />
                        <code className="bg-teal-50 text-teal-900 px-2 py-1 rounded font-semibold border border-teal-200 inline-block mt-1">Start → Quản lí học sinh → Hồ sơ học sinh → chọn học sinh đúng lớp mình chủ nhiệm → Xuất Excel</code>
                      </li>
                      <li>
                        <strong>Bổ sung 2 cột quan trọng trước khi tải lên:</strong>
                        <div className="grid md:grid-cols-2 gap-3 mt-2">
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <strong className="text-[#102744]">Cột `Tổ`:</strong> Điền số tổ tương ứng của từng học sinh (ví dụ: <code className="bg-slate-100 px-1 rounded">1, 2, 3, 4</code> hoặc <code className="bg-slate-100 px-1 rounded">Tổ 1</code>).
                          </div>
                          <div className="bg-white p-3 rounded-xl border border-slate-200">
                            <strong className="text-[#102744]">Cột `Chức vụ`:</strong> Điền chức vụ cho Ban cán sự lớp (<code className="bg-slate-100 px-1 rounded">Lớp trưởng</code>, <code className="bg-slate-100 px-1 rounded">Phó lao động</code>, <code className="bg-slate-100 px-1 rounded">Thủ quỹ</code>, <code className="bg-slate-100 px-1 rounded">Bí thư</code>, <code className="bg-slate-100 px-1 rounded">Tổ trưởng</code>; học sinh thường để trống).
                          </div>
                        </div>
                      </li>
                      <li><strong>Lợi ích:</strong> Chỉ cần tải lên 1 lần, hệ thống tự động nhận diện, phân tổ và gán chức vụ đồng loạt mà GV không phải thao tác thủ công từng dòng.</li>
                    </ul>
                  </div>

                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-3">
                    <h4 className="font-extrabold text-[#102744] flex items-center gap-2 text-base">
                      <CheckCircle2 className="w-5 h-5 text-teal-600" /> Bước 2 — Phân quyền 9 vị trí & Cấp tài khoản Cán bộ lớp
                    </h4>
                    <p>Sau khi danh sách học sinh đã được nhập thành công:</p>
                    <ol className="list-decimal pl-5 space-y-2">
                      <li>Vào mục <strong>Phân quyền 9 vị trí</strong> → chọn <strong>Quản lí tài khoản cán bộ lớp</strong>.</li>
                      <li>
                        <strong>Cách đặt tài khoản (nickname) ngắn gọn, dễ nhớ theo cú pháp lớp + chức vụ:</strong>
                        <div className="flex flex-wrap gap-2 mt-1">
                          <span className="bg-white px-2 py-1 rounded border text-xs font-mono font-bold text-[#102744]">12d6.lt (Lớp trưởng)</span>
                          <span className="bg-white px-2 py-1 rounded border text-xs font-mono font-bold text-[#102744]">12d6.tt1 (Tổ trưởng 1)</span>
                          <span className="bg-white px-2 py-1 rounded border text-xs font-mono font-bold text-[#102744]">12d6.tq (Thủ quỹ)</span>
                          <span className="bg-white px-2 py-1 rounded border text-xs font-mono font-bold text-[#102744]">12d6.bt (Bí thư)</span>
                          <span className="bg-white px-2 py-1 rounded border text-xs font-mono font-bold text-[#102744]">12d6.pld (Phó lao động)</span>
                        </div>
                      </li>
                      <li>Cấp mật khẩu khởi tạo chung (ví dụ: <code className="bg-white px-1.5 py-0.5 rounded border font-bold text-teal-700">ngocanh123@</code>), sau đó bàn giao thông tin đăng nhập cho các bạn cán bộ lớp để vào thao tác ngay.</li>
                    </ol>
                  </div>
                </div>

                {availableTabs.some(t => t.id === 'students') && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('students')}
                      className="bg-[#102744] text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-[#0b3c5d] inline-flex items-center gap-1.5 shadow-xs"
                    >
                      Mở Hồ sơ học sinh & Quản lý tài khoản ngay →
                    </button>
                  </div>
                )}
                <div className="border-l-4 border-teal-600 pl-4 py-1 text-slate-600 italic text-xs">
                  💡 <strong>Bảo mật & Biến động sĩ số:</strong> Số điện thoại phụ huynh được tự động tách riêng vào vùng PII mã hóa. Bạn có thể thêm học sinh mới hoặc chuyển lớp theo ngày hiệu lực bất cứ lúc nào.
                </div>
              </div>
            )}
          </div>

          {/* Section 2: Kết nối Gemini AI */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t2')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">2</div>
                <span>Kết nối Trợ lý AI Gemini cá nhân (Miễn phí & Bảo mật)</span>
              </div>
              {expandedSections.t2 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t2 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>GVCN 360 AI PRO tích hợp mô hình Gemini Flash mới nhất giúp tự động tổng hợp nhận xét học bạ, soạn tin nhắn trao đổi phụ huynh và gợi ý giải pháp giáo dục học sinh.</p>
                <div className="grid md:grid-cols-4 gap-3">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="font-extrabold text-teal-700 block mb-1">Bước 1</span>
                    Truy cập <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="text-teal-600 underline font-semibold">aistudio.google.com/apikey</a> bằng tài khoản Google.
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="font-extrabold text-teal-700 block mb-1">Bước 2</span>
                    Bấm <strong>Create API Key</strong> trong Google Cloud Project bất kỳ (hoặc tạo mới tự động).
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="font-extrabold text-teal-700 block mb-1">Bước 3</span>
                    Copy chuỗi khóa API (bắt đầu bằng <code className="bg-white px-1 py-0.5 rounded border">AIza...</code>).
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="font-extrabold text-teal-700 block mb-1">Bước 4</span>
                    Mở biểu tượng <strong>Cài đặt AI</strong> trên thanh công cụ của app và dán key vào để xác thực.
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Quản lý Tuần học & Chế độ Thi đua */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t3')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">3</div>
                <span>Quản lý Tuần học & Chuyển đổi phương thức Thi đua (A/B/C vs 360)</span>
              </div>
              {expandedSections.t3 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t3 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>Hệ thống tự động nhận diện tuần học hiện hành dựa trên mốc thời gian khai giảng của lớp. Bạn có thể bấm nút <strong>"Đặt làm tuần hiện hành"</strong> tại bất kỳ thời điểm nào.</p>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                    <h4 className="font-bold text-[#102744]">Thi đua A/B/C</h4>
                    <p className="text-xs text-slate-600">Phù hợp khi tổng kết theo mức A, B, C dựa trên tiêu chuẩn thiết lập sẵn. Giáo viên đối chiếu minh chứng và quyết định xếp loại.</p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                    <h4 className="font-bold text-[#102744]">Thi đua linh hoạt 360</h4>
                    <p className="text-xs text-slate-600">Phù hợp khi cần tích lũy điểm số chi tiết từng lỗi, điểm cộng/trừ và xếp hạng 4 tổ theo thời gian thực (ví dụ: 100 điểm nền trừ lỗi trừ điểm).</p>
                  </div>
                </div>
                <p className="text-xs font-semibold text-teal-800 bg-teal-50 p-3 rounded-xl border border-teal-200">
                  🔒 <strong>Cam kết dữ liệu:</strong> Việc chuyển đổi qua lại giữa 2 phương thức hoàn toàn không làm mất mát dữ liệu lịch sử đã lưu trước đó.
                </p>
              </div>
            )}
          </div>

          {/* Section 4: Kiểm duyệt & Chốt sổ */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t4')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">4</div>
                <span>Quy trình Trung tâm Kiểm duyệt & Tổng hợp Sổ tuần</span>
              </div>
              {expandedSections.t4 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t4 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>Tại <strong>Trung tâm kiểm duyệt</strong>, GVCN xem xét các phiếu đề xuất do Cán bộ lớp (Lớp trưởng, Tổ trưởng, Thủ quỹ, Bí thư) gửi lên theo thời gian thực.</p>
                <ol className="list-decimal pl-5 space-y-2">
                  <li><strong>Kiểm tra chi tiết:</strong> Xem minh chứng, nội dung vi phạm hoặc khoản thu/chi quỹ lớp.</li>
                  <li><strong>Phê duyệt / Từ chối / Yêu cầu sửa:</strong> Bấm Duyệt để cập nhật điểm thi đua hoặc số dư quỹ, hoặc bấm Yêu cầu sửa đổi kèm góp ý nếu phát hiện sai sót.</li>
                  <li><strong>Xuất báo cáo:</strong> Tải xuống bảng tổng kết tuần / học kỳ dưới định dạng Excel hoặc PDF để lưu trữ hồ sơ chủ nhiệm.</li>
                </ol>
                {availableTabs.some(t => t.id === 'moderation') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('moderation')}
                    className="mt-2 inline-flex items-center gap-2 bg-[#102744] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#0b3c5d]"
                  >
                    Mở Trung tâm kiểm duyệt ngay →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Section 5: Góc Kỉ niệm lớp */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t5')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">5</div>
                <span>Quản lý Hoạt động & Góc Kỉ niệm lớp (Yearbook)</span>
              </div>
              {expandedSections.t5 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t5 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>Nơi lưu giữ những khoảnh khắc đẹp của tập thể lớp. Cán bộ lớp và học sinh có thể gửi ảnh sinh hoạt, ngoại khóa; GVCN kiểm duyệt và hiển thị lên bộ sưu tập chung.</p>
                <p>Bạn cũng có thể xem ảnh chế độ phóng to 100% sắc nét và xuất file Kỷ yếu lớp học dạng PDF khi kết thúc năm học.</p>
                {availableTabs.some(t => t.id === 'class_memories') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('class_memories')}
                    className="inline-flex items-center gap-2 bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-teal-800"
                  >
                    Khám phá Góc Kỉ niệm lớp →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Section 6: Vòng quay may mắn & Công cụ dạy học */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('t6')}
              className="w-full p-5 bg-slate-50 hover:bg-slate-100/80 flex items-center justify-between text-left font-extrabold text-slate-800 text-base"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#102744] text-white flex items-center justify-center text-sm">6</div>
                <span>Vòng quay may mắn & Quản lý danh sách lớp bộ môn</span>
              </div>
              {expandedSections.t6 ? <ChevronUp className="w-5 h-5 text-slate-500" /> : <ChevronDown className="w-5 h-5 text-slate-500" />}
            </button>
            {expandedSections.t6 && (
              <div className="p-6 space-y-4 text-sm text-slate-700 leading-relaxed border-t border-slate-100">
                <p>Công cụ hỗ trợ giáo viên gọi tên học sinh trả bài ngẫu nhiên trong giờ dạy cực kỳ sinh động:</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li><strong>Quản lý lớp bộ môn:</strong> Bấm <strong>+ Thêm lớp bộ môn</strong> phía trên vòng quay để dán danh sách học sinh từ Excel (mỗi học sinh một dòng) cho các lớp khác mà bạn đang giảng dạy.</li>
                  <li><strong>Cấu hình quay:</strong> Lọc quay toàn bộ lớp hoặc loại trừ học sinh vừa được gọi, tùy chỉnh hiệu ứng âm thanh và ánh sáng sinh động.</li>
                </ul>
                {availableTabs.some(t => t.id === 'lucky_wheel') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('lucky_wheel')}
                    className="mt-2 inline-flex items-center gap-2 bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-teal-800"
                  >
                    Mở Vòng quay may mắn →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AREA 2: OFFICER & STUDENT GUIDE */}
      {activeMainTab === 'officer' && (
        <div className="space-y-6">
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-5 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-600 text-white rounded-xl">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-blue-900 text-base">Sổ tay nghiệp vụ dành cho Cán bộ lớp & Học sinh</h3>
                <p className="text-blue-800 text-sm mt-0.5">Chọn đúng vai trò của bạn để xem hướng dẫn thao tác chi tiết từng bước.</p>
              </div>
            </div>
          </div>

          {/* Officer role selector buttons */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'lop_truong', label: '👑 Lớp trưởng' },
              { id: 'to_truong', label: '👥 4 Tổ trưởng' },
              { id: 'pho_lao_dong', label: '🧹 Phó lao động' },
              { id: 'thu_quy', label: '💰 Thủ quỹ lớp' },
              { id: 'bi_thu', label: '⭐ Bí thư Chi đoàn' }
            ].map(role => (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedOfficerRole(role.id)}
                className={`px-4 py-2.5 rounded-xl text-sm font-extrabold transition-all ${
                  selectedOfficerRole === role.id
                    ? 'bg-[#006B55] text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {role.label}
              </button>
            ))}
          </div>

          {/* Role specific guide content */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
            {selectedOfficerRole === 'lop_truong' && (
              <div className="space-y-4">
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <Award className="w-5 h-5 text-teal-600" /> Hướng dẫn nhiệm vụ Lớp trưởng
                </h3>
                <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 leading-relaxed">
                  <li><strong>Điểm danh hằng ngày:</strong> Mở phân hệ Điểm danh lớp, cập nhật chính xác số lượng vắng có phép và không phép của từng buổi học.</li>
                  <li><strong>Theo dõi tiến độ 4 tổ:</strong> Kiểm tra xem các tổ trưởng đã hoàn thành việc ghi nhận thi đua và nộp phiếu tổng hợp tuần hay chưa.</li>
                  <li><strong>Báo cáo tuần:</strong> Phối hợp cùng GVCN tổng kết các chỉ số thi đua để đọc trước lớp trong buổi sinh hoạt cuối tuần.</li>
                </ol>
                {availableTabs.some(t => t.id === 'monitor_overview') && (
                  <button type="button" onClick={() => onNavigate('monitor_overview')} className="mt-2 bg-[#102744] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#0b3c5d]">
                    Vào không gian Lớp trưởng →
                  </button>
                )}
              </div>
            )}

            {selectedOfficerRole === 'to_truong' && (
              <div className="space-y-4">
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <Users className="w-5 h-5 text-teal-600" /> Hướng dẫn 4 Tổ trưởng (Thi đua & Ghi nhận)
                </h3>
                <div className="space-y-3 text-sm text-slate-700 leading-relaxed">
                  <p>Tổ trưởng có trách nhiệm ghi nhận các vi phạm hoặc đóng góp của học sinh trong tổ mình:</p>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li><strong>Nhập lỗi nhanh:</strong> Gõ nội dung vi phạm, hệ thống hỗ trợ nhập nhiều lỗi ngăn cách bằng dấu phẩy hoặc chấm phẩy. Lưu ý: <em>Vắng có phép = 0đ</em>.</li>
                    <li><strong>Nộp phiếu tổng hợp tuần:</strong> Kiểm tra lại toàn bộ bản ghi của tổ trong tuần, bấm gửi <strong>Phiếu tổng hợp tuần</strong> lên GVCN.</li>
                    <li><strong>Sửa đổi khi có yêu cầu:</strong> Nếu GVCN yêu cầu bổ sung, mở lại phiếu, chỉnh sửa theo góp ý và gửi lại ngay lập tức.</li>
                  </ul>
                </div>
                {availableTabs.some(t => t.id === 'flexible_entry') && (
                  <button type="button" onClick={() => onNavigate('flexible_entry')} className="mt-2 bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-teal-800">
                    Vào Ghi nhận Thi đua Tổ →
                  </button>
                )}
              </div>
            )}

            {selectedOfficerRole === 'pho_lao_dong' && (
              <div className="space-y-4">
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-teal-600" /> Hướng dẫn Phó lao động (Lịch trực nhật & In PDF)
                </h3>
                <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 leading-relaxed">
                  <li><strong>Lập lịch trực nhật:</strong> Chọn tuần, ngày và buổi học, phân công học sinh quét dọn, đổ rác đúng vị trí được giao.</li>
                  <li>
                    <strong>In / Lưu PDF lịch trực nhật:</strong> Tại màn hình Lịch trực nhật, bấm nút nổi bật <span className="bg-slate-100 px-2 py-0.5 rounded font-bold border">In / Lưu PDF</span>. Trong cửa sổ in của trình duyệt, chọn khổ giấy <strong>A4 Ngang (Landscape)</strong> và <strong>Tắt Đầu trang & chân trang</strong> để lưu file PDF hoặc in thẳng ra giấy với chữ ký tên thật của Phó lao động.
                  </li>
                  <li><strong>Ghi nhận sự việc vệ sinh:</strong> Báo cáo các vấn đề phát sinh về cơ sở vật chất hoặc vệ sinh lớp học để GVCN nắm bắt kịp thời.</li>
                </ol>
                {availableTabs.some(t => t.id === 'labor_schedule') && (
                  <button type="button" onClick={() => onNavigate('labor_schedule')} className="mt-2 bg-[#102744] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#0b3c5d]">
                    Mở Lịch trực nhật →
                  </button>
                )}
              </div>
            )}

            {selectedOfficerRole === 'thu_quy' && (
              <div className="space-y-4">
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-teal-600" /> Hướng dẫn Thủ quỹ lớp (Quản lý Sổ quỹ)
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                  <li><strong>Lập phiếu Thu / Chi:</strong> Ghi rõ nội dung thu (quỹ lớp, quỹ liên hoan...) hoặc chi (mua phấn, dụng cụ vệ sinh...) kèm số tiền cụ thể.</li>
                  <li><strong>Quy tắc duyệt:</strong> Số dư quỹ lớp chỉ chính thức thay đổi sau khi GVCN kiểm tra và bấm phê duyệt phiếu thu/chi. Thủ quỹ tuyệt đối không tự ý thu chi ngoài quy chế.</li>
                </ul>
                {availableTabs.some(t => t.id === 'fund') && (
                  <button type="button" onClick={() => onNavigate('fund')} className="mt-2 bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-teal-800">
                    Mở Sổ quỹ lớp →
                  </button>
                )}
              </div>
            )}

            {selectedOfficerRole === 'bi_thu' && (
              <div className="space-y-4">
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <Award className="w-5 h-5 text-teal-600" /> Hướng dẫn Bí thư Chi đoàn (Kế hoạch & Hoạt động)
                </h3>
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 leading-relaxed">
                  <li><strong>Đăng ký kế hoạch:</strong> Lên lịch các hoạt động phong trào, Đoàn thanh niên, sinh hoạt chủ điểm theo tuần/tháng.</li>
                  <li><strong>Đóng góp Kỉ niệm lớp:</strong> Chụp lại hình ảnh các phong trào Đoàn và gửi lên mục Góc Kỉ niệm lớp để lưu giữ dấu ấn thanh niên học tập.</li>
                </ul>
                {availableTabs.some(t => t.id === 'plans') && (
                  <button type="button" onClick={() => onNavigate('plans')} className="mt-2 bg-[#102744] text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-[#0b3c5d]">
                    Mở Kế hoạch & Chi đoàn →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AREA 3: VIDEOS & FAQ */}
      {activeMainTab === 'videos' && (
        <div className="space-y-8">
          {/* Video Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
                  <Video className="w-5 h-5 text-teal-600" /> Video Hướng dẫn Nhanh (1–2 phút)
                </h3>
                <p className="text-sm text-slate-600">Xem trực quan các thao tác trọng tâm. GVCN có thể dán link YouTube/Google Drive mới bất cứ lúc nào.</p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
              {DEFAULT_VIDEOS.map(vid => {
                const linkVal = customVideoLinks[vid.id] || vid.defaultUrl;
                const embedUrl = convertToEmbedUrl(linkVal);
                const isEditing = editingVideoId === vid.id;

                return (
                  <div key={vid.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="aspect-video bg-slate-900 relative">
                        {embedUrl ? (
                          <iframe
                            src={embedUrl}
                            title={vid.title}
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center text-xs">
                            <Video className="w-8 h-8 mb-2 opacity-50" />
                            Video đang được GVCN cập nhật — xem hướng dẫn chi tiết bên trên.
                          </div>
                        )}
                      </div>
                      <div className="p-4 space-y-1">
                        <h4 className="font-extrabold text-[#102744] text-sm">{vid.title}</h4>
                        <p className="text-xs text-slate-600 line-clamp-2">{vid.desc}</p>
                      </div>
                    </div>

                    <div className="p-4 pt-0 border-t border-slate-100 mt-2">
                      {isEditing ? (
                        <div className="space-y-2 mt-2">
                          <input
                            type="text"
                            placeholder="Dán link YouTube / Drive..."
                            value={videoUrlInput}
                            onChange={(e) => setVideoUrlInput(e.target.value)}
                            className="w-full p-2 text-xs border rounded-lg focus:ring-2 focus:ring-teal-600"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveVideoUrl(vid.id)}
                              className="flex-1 bg-teal-700 text-white py-1.5 rounded-lg text-xs font-bold"
                            >
                              Lưu link
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVideoId(null)}
                              className="px-3 bg-slate-200 text-slate-700 py-1.5 rounded-lg text-xs font-bold"
                            >
                              Hủy
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVideoId(vid.id);
                            setVideoUrlInput(customVideoLinks[vid.id] || '');
                          }}
                          className="w-full mt-2 bg-slate-100 hover:bg-slate-200 text-[#102744] py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Chỉnh sửa link video (GVCN)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* FAQ Section */}
          <div className="space-y-4 pt-4">
            <h3 className="text-lg font-extrabold text-[#102744] flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-teal-600" /> Hỏi đáp nhanh (FAQ) & Xử lý sự cố thường gặp
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              {filteredFaq.map((item, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-extrabold text-[#102744] text-sm leading-snug">{item.q}</h4>
                    <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2 py-0.5 rounded text-[10px] font-bold shrink-0">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.a}</p>
                </div>
              ))}
              {filteredFaq.length === 0 && (
                <div className="col-span-2 text-center py-10 text-slate-500 text-sm">
                  Không tìm thấy câu hỏi phù hợp với từ khóa bạn vừa nhập.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer Support Block */}
      <footer className="bg-gradient-to-r from-slate-900 to-[#102744] text-white rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4 mt-8 shadow-md">
        <div className="space-y-1 text-center md:text-left">
          <h4 className="font-extrabold text-base text-teal-300">Cần hỗ trợ thêm hoặc gặp sự cố khẩn cấp?</h4>
          <p className="text-xs text-slate-300">
            Liên hệ trực tiếp Giáo viên chủ nhiệm ({teacherName}) hoặc nhóm Zalo học tập của lớp để được giải đáp nhanh nhất.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="bg-teal-600/30 border border-teal-400/40 text-teal-200 px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-400" /> Hệ thống bảo mật 2 lớp
          </span>
        </div>
      </footer>
    </div>
  );
}

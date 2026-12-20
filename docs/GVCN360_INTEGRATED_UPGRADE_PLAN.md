# Kế hoạch Tích hợp và Nâng cấp Toàn diện - GVCN 360 AI PRO

- **Tác giả sáng kiến:** Nguyễn Thị Ngọc Ánh
- **Đơn vị công tác:** Trường THPT Hòa Đa
- **Lớp thực nghiệm:** 12D6 (46 học sinh)
- **Năm học:** 2026–2027
- **Mục tiêu tài liệu:** Báo cáo kiểm định hiện trạng mã nguồn, thiết kế lưu trữ minh chứng, khởi tạo vận hành chính thức, nhập hồi cứu và chuyển giao nhân rộng phục vụ hồ sơ Sáng kiến kinh nghiệm (SKKN) cấp tỉnh.

---

## 1. Bảng Kiểm định Hiện trạng Mã nguồn & Nghiệp vụ

| Phân hệ / Chức năng | Trạng thái hiện tại | Bằng chứng Mã nguồn / Tệp liên quan | Đánh giá độ tin cậy |
| :--- | :--- | :--- | :--- |
| **1. Cấu hình Quy chế Thi đua 360** | Đã có giao diện & logic đầy đủ | `FlexibleConfigTab.tsx`, `src/utils/flexibleEmulation.ts`, `class_config` | **Đã kiểm nghiệm** (Lưu version quy chế, chuyển đổi A/B/C và 360, rà soát lịch sử CP). |
| **2. Ghi nhận Vi phạm / Phát biểu / Việc tốt** | Đã có giao diện & logic | `FlexibleTeamEntryTab.tsx`, `parseAndClassifyViolationText` | **Đã kiểm nghiệm** (Tổ trưởng 1-4 ghi nhận theo tổ, tự động nhận diện từ khóa). |
| **3. Xử lý Vắng (CP / KP / Chưa xác minh)** | Đã có logic chuẩn hóa | `checkAttendanceExcusedDuplication`, `isUnexcusedAbsenceRecord` | **Đã hoàn thành logic** (Vắng CP = 0đ, không tính vi phạm; Vắng KP trừ điểm cấu hình). |
| **4. Phó lao động (Lịch trực & Vệ sinh)** | Đã hoàn thành & nghiệm thu | `LaborDeputyWorkspaceTabs.tsx`, `labor_schedule_drafts`, `labor_hygiene_drafts`, `kiem_tra_ve_sinh` | **Đã nghiệm thu thực tế** (Lưu nháp Firestore, khôi phục ổn định, kiểm duyệt GVCN). |
| **5. Tổ trưởng & Lớp trưởng** | Đã có phân quyền & giao diện | `MonitorWorkspaceTabs.tsx`, `OfficerManagementSection.tsx`, `OfficerReconciliationModal.tsx` | **Đã kiểm thử cơ bản** (Cán bộ lớp kiêm nhiệm, đối chiếu chuyên cần). |
| **6. Trung tâm Kiểm duyệt GVCN** | Đã hoàn thành | `ModerationTab.tsx`, `TicketRecord`, `firestore.rules` | **Đã hoàn thành** (Duyệt đơn, duyệt hàng loạt, cập nhật điểm tự động qua transaction/batch). |

---

## 2. Thiết kế Lưu trữ Minh chứng, Khởi tạo Vận hành & Chuyển giao (TD-00C)

1. **Phân tách giai đoạn dữ liệu:** Phân biệt rõ dữ liệu thử nghiệm, dữ liệu thực nghiệm trước khởi tạo, dữ liệu lưu trữ lịch sử, dữ liệu vận hành chính thức và dữ liệu hồi cứu.
2. **Kho lưu trữ & Xuất minh chứng:** Hỗ trợ xuất Excel, PDF và tạo bản sao lưu ẩn danh (anonymized PII) phục vụ hồ sơ SKKN chuẩn Sở GD&ĐT Lâm Đồng.
3. **Khởi tạo vận hành chính thức:** Cho phép GVCN khởi tạo kỳ vận hành sạch mà vẫn bảo toàn danh sách 46 học sinh, tổ, phân quyền cán bộ lớp, cấu hình thi đua và nhật ký SKKN.
4. **Quản lý quỹ lớp & Hồi cứu:** Giữ lại số dư sổ quỹ thực tế, hỗ trợ nhập hồi cứu theo tuần/học kỳ với phân quyền chặt chẽ cho GVCN và Tổ trưởng.
5. **Chuyển giao nhân rộng:** Cho phép áp dụng cho nhiều lớp, nhiều trường, nhiều năm học độc lập.

---

## 3. Lộ trình Nâng cấp Chi tiết (TD-01 đến SKKN-05)

### Giai đoạn Thi đua linh hoạt 360 (TD-01 đến TD-05)
- **TD-01:** Chuẩn hóa toàn diện giao diện hiển thị điểm linh hoạt theo thời gian thực (Tuần / Học kỳ / Cả năm) cho 46 học sinh 12D6 (Mã minh chứng: GP2.02, BM07).
- **TD-02:** Hoàn thiện cơ chế cảnh báo chống trùng lặp khi Tổ trưởng hoặc Lớp trưởng ghi nhận trùng sự việc trong cùng buổi.
- **TD-03:** Đồng bộ trạng thái Vắng CP (0 điểm) tuyệt đối không đưa vào nhóm vi phạm thi đua.
- **TD-04:** Chốt điểm thi đua tuần tự động và lưu snapshot tuần (`FlexibleWeekSnapshot`).
- **TD-05:** Tổng kết điểm học kỳ I và học kỳ II cho hồ sơ xếp loại rèn luyện học sinh.

### Giai đoạn Phó lao động (LD-03 đến LD-07)
- **LD-03:** Vận hành ổn định Lịch trực nhật và Khôi phục bản nháp (Đã nghiệm thu BUG-LD-002).
- **LD-04:** Kiểm tra vệ sinh theo ngày, buổi học và checklist 9 hạng mục (`LaborHygieneTab`).
- **LD-05:** Quản lý tài sản phòng học và báo cáo sự cố thiết bị.
- **LD-06:** Lao động tập thể và phân công khu vực lao động ngoài lớp.
- **LD-07:** Báo cáo tổng hợp công tác lao động gửi GVCN định kỳ.

### Giai đoạn Lớp trưởng & Cán bộ lớp (LT-01 đến LT-04, LT-FAST-02B)
- **LT-01:** Điểm danh toàn lớp theo buổi, phân loại Vắng chưa xác minh / CP / KP.
- **LT-02:** Đối chiếu báo cáo chuyên cần giữa Lớp trưởng và 4 Tổ trưởng.
- **LT-03:** Tổng hợp bảng thi đua tuần của lớp trước khi trình GVCN duyệt.
- **LT-04:** Quản lý sổ tay lớp trưởng và lịch sinh hoạt chi đoàn.
- **LT-FAST-02B:** Hoàn thiện lưu nháp, khôi phục và xóa nháp điểm danh trên máy chủ (`monitor_attendance_drafts`) với chuẩn hóa `getMonitorAttendanceDraftId` và phân quyền Firestore Rules.

### Giai đoạn Tích hợp Mô hình & Hồi cứu (TD-FAST-01 đến TD-FAST-03, TD-00D)
- **TD-FAST-01 (Điểm danh dùng chung & Thi đua):** Thống nhất phân hệ điểm danh hằng ngày dùng chung cho cả bộ A/B/C và Thi đua linh hoạt 360, hỗ trợ phân loại có mặt, đi muộn, vắng CP (0 điểm), vắng KP và vắng chưa xác minh; tránh tính điểm trùng lặp.
- **TD-FAST-02 (Nhập hồi cứu & Vận hành xuyên suốt):** Thiết kế phân hệ nhập hồi cứu dữ liệu các tuần trước (theo học sinh, tổ, tuần, Excel) có phân quyền kiểm duyệt của GVCN và theo dõi bảng trạng thái mức độ hoàn thiện từng tuần.
- **TD-FAST-03 (Tổng kết Học kỳ & Chuyển giao):** Tổng hợp dữ liệu theo tuần, tháng, HKI, HKII, cả năm và hỗ trợ khởi tạo vận hành chính thức sạch dữ liệu (giữ nguyên 46 học sinh 12D6, tổ, cán bộ lớp, tài khoản và phân quyền).

### Giai đoạn Trung tâm Hướng dẫn & Chuyển giao (HD-FAST-01, TD-00E)
- **HD-FAST-01 (Trung tâm Hướng dẫn Sử dụng):** Xây dựng tài liệu và giao diện hướng dẫn chi tiết cho GVCN (kết nối Gemini, khởi tạo, phân quyền, cấu hình), cán bộ lớp (Lớp trưởng, Phó lao động, Tổ trưởng, Thủ quỹ, Bí thư), hướng dẫn lần đầu sử dụng (checklist thiết lập) và hướng dẫn theo từng màn hình nghiệp vụ.

### Giai đoạn Ổn định Hệ thống & Bảo mật (HT-01 đến HT-04)
- **HT-01:** Kiểm tra chặt chẽ `firestore.rules` cho mọi collection (drafts, tickets, records).
- **HT-02:** Tối ưu hóa truy vấn Firestore và bộ nhớ đệm client (`getDocFromServer`).
- **HT-03:** Kiểm tra xử lý ngoại lệ mạng và thông báo lỗi thân thiện (`handleFirestoreError`).
- **HT-04:** Rà soát toàn bộ tệp nhật ký minh chứng SKKN.
- **SHARED-PDF-01 (Kế hoạch giai đoạn sau):** Xây dựng Bộ xuất PDF và báo cáo dùng chung toàn ứng dụng (Lịch trực nhật, Vệ sinh, Điểm danh, Thi đua cá nhân/tổ, Phiếu kiểm duyệt, Báo cáo tuần/tháng/học kỳ, Sổ quỹ, Kế hoạch chủ nhiệm, Hồ sơ minh chứng SKKN).

### Giai đoạn Sáng kiến kinh nghiệm (SKKN-01 đến SKKN-05)
- **SKKN-01:** Tổng hợp số liệu thực nghiệm lớp 12D6 (46 học sinh) năm học 2026–2027.
- **SKKN-02:** Xây dựng biểu mẫu đánh giá, phiếu khảo sát trước và sau khi áp dụng mô hình (BM07, BM09).
- **SKKN-03:** Lập danh mục minh chứng (PL04, PL06, PL07) và mã QR/tài liệu đính kèm.
- **SKKN-04:** Viết báo cáo sáng kiến kinh nghiệm theo chuẩn Sở GD&ĐT Lâm Đồng.
- **SKKN-05:** Nghiệm thu toàn hệ thống và lưu trữ hồ sơ bàn giao.

---
*Kế hoạch được cập nhật theo Master Prompt TD-00D, TD-00E & LT-FAST-02B.1, bảo toàn tuyệt đối 100% dữ liệu hiện có và sẵn sàng cho các bước triển khai tiếp theo khi có chỉ đạo.*

# Kế hoạch Thiết kế Lưu trữ Minh chứng, Khởi tạo Vận hành Chính thức và Chuyển giao - GVCN 360 AI PRO

- **Tác giả sáng kiến:** Nguyễn Thị Ngọc Ánh
- **Đơn vị công tác:** Trường THPT Hòa Đa
- **Lớp thực nghiệm:** 12D6 (46 học sinh)
- **Năm học:** 2026–2027
- **Mục tiêu tài liệu:** Thiết kế chi tiết cơ chế phân biệt dữ liệu (thử nghiệm, thực tế, lưu trữ, chính thức, hồi cứu), xuất hồ sơ minh chứng ẩn danh phục vụ SKKN cấp tỉnh, khởi tạo kỳ vận hành sạch, quản lý sổ quỹ lớp, thiết lập thời điểm bắt đầu, nhập hồi cứu và nhân rộng chuyển giao cho nhiều lớp/trường khác.

---

## 1. Phân loại và Phân tách Các Giai đoạn Dữ liệu

Để phục vụ công tác đánh giá khoa học và bảo vệ sáng kiến kinh nghiệm, hệ thống tách bạch rõ ràng các nhóm dữ liệu:
1. **Dữ liệu thử nghiệm (Sandbox / Development Data):** Dữ liệu giả lập trong quá trình lập trình và kiểm thử chức năng ban đầu. *Không bao giờ* được dùng để tính điểm chính thức hay báo cáo hiệu quả giáo dục.
2. **Dữ liệu thực nghiệm trước khởi tạo (Experimental Data - Lớp 12D6):** Toàn bộ dữ liệu ghi nhận thực tế trong giai đoạn thử nghiệm ứng dụng (gồm Lịch trực nhật đã nghiệm thu BUG-LD-002, phiếu kiểm duyệt, điểm thi đua linh hoạt).
3. **Dữ liệu lưu trữ lịch sử (Archived Data):** Bản sao lưu toàn bộ dữ liệu thực nghiệm được niêm phong ở trạng thái chỉ đọc (Read-only snapshot) gắn mã định danh phiên.
4. **Dữ liệu vận hành chính thức (Official Operation Data):** Dữ liệu phát sinh từ tuần bắt đầu sử dụng chính thức do GVCN và Cán bộ lớp ghi nhận.
5. **Dữ liệu nhập hồi cứu (Retroactive Data):** Dữ liệu các tuần trước được GVCN hoặc Tổ trưởng nhập bổ sung theo phân quyền rõ ràng, có đánh dấu nguồn gốc và không giả mạo thời gian thực.

---

## 2. Kho Lưu trữ và Xuất Minh chứng An toàn

- **Tính năng xuất minh chứng:** Cho phép xuất toàn bộ hồ sơ (vi phạm, điểm cộng, chuyên cần CP/KP, phiếu duyệt, sổ quỹ, kế hoạch) ra Excel, PDF và định dạng lưu trữ cấu trúc.
- **Tách biệt minh chứng ẩn danh (Anonymized Evidence):**
  - *Bản lưu nội bộ:* Đầy đủ thông tin học sinh để nhà trường và GVCN quản lý.
  - *Bản minh chứng SKKN:* Tự động ẩn danh tên học sinh (thành HS01, HS02,...) theo chuẩn bảo mật thông tin cá nhân (PII), dùng riêng cho việc nộp hội đồng khoa học và báo cáo sáng kiến.
- **Danh mục minh chứng liên kết:** Ánh xạ trực tiếp với các phụ lục SKKN (PL04, PL06, PL07) và biểu mẫu (BM07, BM09).

---

## 3. Quy trình Khởi tạo Kỳ vận hành Chính thức

- **Đối tượng thực hiện:** Chỉ tài khoản GVCN có quyền quản lý lớp tương ứng.
- **Dữ liệu được bảo toàn tuyệt đối:**
  - Danh sách 46 học sinh và `studentId`.
  - Phân chia 4 tổ học tập.
  - Tài khoản cán bộ lớp & phân quyền kiêm nhiệm.
  - Cấu hình lớp, trường, năm học, học kỳ & Quy chế Thi đua linh hoạt 360.
  - Nhật ký SKKN và Gemini API key.
- **Thao tác an toàn trước khởi tạo:**
  1. Kiểm kê bản ghi từng phân hệ.
  2. Hiển thị báo cáo xem trước dữ liệu giữ lại và dữ liệu chuyển lưu trữ.
  3. Tự động tạo bản sao lưu an toàn và kiểm tra khả năng đọc khôi phục.
  4. Yêu cầu GVCN xác thực bằng mã xác nhận hành động.
  5. Ghi nhật ký lịch sử người thực hiện, thời điểm và phạm vi khởi tạo.

---

## 4. Quản lý Quỹ lớp & Thời điểm Bắt đầu

- **Sổ quỹ lớp:** Lưu trữ sổ quỹ cũ thành lịch sử; yêu cầu GVCN đối chiếu và xác nhận số dư đầu kỳ chính thức cho kỳ vận hành mới (không mặc định xóa sạch nếu có số dư thực tế).
- **Thời điểm bắt đầu:** GVCN tự do lựa chọn tuần bắt đầu sử dụng chính thức (không bắt buộc từ Tuần 1, hỗ trợ cả học kỳ I và II).

---

## 5. Nhập Dữ liệu Hồi cứu & Nhân rộng Chuyển giao

- **Chế độ nhập hồi cứu:**
  - Chỉ GVCN nhập các tuần trước.
  - GVCN cấp quyền cho Tổ trưởng nhập bổ sung trong phạm vi tổ và tuần được giao.
  - Không nhập các tuần trước.
- **Nhân rộng chuyển giao:** Cho phép thiết lập cấu hình cho lớp mới, năm học mới, danh sách học sinh mới mà không sao chép dữ liệu thật của lớp 12D6.

---
*Tài liệu thiết kế làm căn cứ kiểm định kỹ thuật và chuẩn bị cho các bước triển khai thực tế tiếp theo khi có yêu cầu xác nhận từ GVCN.*

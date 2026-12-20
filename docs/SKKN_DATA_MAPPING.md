# Ánh xạ Dữ liệu và Nghiệp vụ (Data Mapping) - GVCN 360 AI PRO

- **Tác giả sáng kiến:** Nguyễn Thị Ngọc Ánh
- **Đơn vị:** Trường THPT Hòa Đa
- **Mục tiêu:** Đối chiếu cấu trúc dữ liệu Firestore, phân quyền hệ thống và các biểu mẫu quản lý giáo dục (BM09, GP1.06, GP2.03, GP5.03, PL04, PL06, PL07).

---

## 1. Cấu trúc Collections Firestore & Ánh xạ Nghiệp vụ

| Collection / Path | Mô tả nghiệp vụ | Kiểu dữ liệu / Schema Rules | Liên kết Biểu mẫu SKKN |
| :--- | :--- | :--- | :--- |
| `users/{uid}/workspaces/{ws}/students` | Quản lý danh sách 46 học sinh lớp 12D6, thông tin cá nhân, tổ, vai trò kiêm nhiệm. | `isValidStudent` | GP-1.06, PL04 |
| `users/{uid}/workspaces/{ws}/tickets` | Lưu trữ các phiếu báo cáo (chuyên nề nếp, điểm danh, trực nhật, kiểm tra vệ sinh `kiem_tra_ve_sinh`...). | `isValidTicket` | GP-5.03, BM07 |
| `users/{uid}/workspaces/{ws}/labor_schedule_drafts` | Lưu bản nháp Lịch trực nhật theo tuần của Phó lao động (Đã nghiệm thu). | `isValidLaborScheduleDraft` | PL07 |
| `users/{uid}/workspaces/{ws}/labor_hygiene_drafts` | Lưu bản nháp Kiểm tra vệ sinh theo tuần, ngày, buổi (Prompt 3). | `isValidLaborHygieneDraft` | GP-2.03, PL06 |
| `officer_memberships` | Quản lý phân quyền tài khoản đăng nhập cho học sinh kiêm nhiệm (Cán bộ lớp). | `isValidOfficerMembership` | GP-1.06 |

---

## 2. Đối chiếu Tiêu chí SKKN Cấp tỉnh

- **GP1.06 (Giải pháp phân quyền cán bộ lớp):** Thực hiện thông qua phân hệ Phó lao động và phân quyền đăng nhập riêng biệt với bảo mật Firestore Rules.
- **GP2.03 (Giải pháp quản lý vệ sinh lớp học):** Checklist 9 hạng mục chấm điểm hằng ngày theo buổi Sáng / Chiều, đánh giá từng học sinh trực nhật, liên kết thi đua 360 (miễn trừ cho vắng có phép hoặc trực bổ sung).
- **GP5.03 (Giải pháp kiểm duyệt số hóa):** Quy trình Phó lao động lưu nháp kiểm tra vệ sinh (`labor_hygiene_drafts`) và gửi phiếu kiểm tra `kiem_tra_ve_sinh` lên Trung tâm kiểm duyệt GVCN phê duyệt.
- **BM07 & BM09:** Cung cấp đầy đủ nhật ký kiểm thử, minh chứng kỹ thuật và đánh giá hiệu quả thực nghiệm trên lớp 12D6 Trường THPT Hòa Đa năm học 2026–2027.
- **PL04, PL06 & PL07:** Phụ lục danh sách 46 học sinh, quy trình vệ sinh và trực nhật linh hoạt Sáng/Chiều.

---
*Ghi chú: Tài liệu ánh xạ dữ liệu là cơ sở khoa học chứng minh tính đồng bộ giữa công nghệ phần mềm và nghiệp vụ quản lý giáo dục.*

# Chỉ mục Minh chứng (Evidence Index) - GVCN 360 AI PRO

- **Tác giả sáng kiến:** Nguyễn Thị Ngọc Ánh
- **Đơn vị:** Trường THPT Hòa Đa
- **Mục tiêu:** Đánh số và phân loại các tài liệu minh chứng (MC, BM, KS, GP, PL) phục vụ đánh giá đề tài sáng kiến kinh nghiệm.

---

## Bảng Chỉ mục Minh chứng

| Mã Minh chứng | Tên / Loại minh chứng | Mô tả nội dung | Nguồn lưu trữ |
| :--- | :--- | :--- | :--- |
| **MC-03** | Lịch trực nhật (Đã nghiệm thu) | Lưu nháp và khôi phục lịch trực nhật. | `labor_schedule_drafts` |
| **MC-06** | Kiểm tra Vệ sinh & Trực nhật (Prompt 3) | Giao diện checklist 9 hạng mục, đánh giá học sinh theo buổi học, lưu nháp `labor_hygiene_drafts`. | `LaborHygieneTab` |
| **MC-07** | Phiếu Kiểm tra Vệ sinh (`kiem_tra_ve_sinh`) | Bản ghi phiếu gửi GVCN kiểm duyệt và đồng bộ điểm thi đua 360. | Collection `tickets` |
| **BM-07** | Biên bản Kiểm thử Nghiệp vụ | Bảng tổng hợp kiểm thử phân hệ Kiểm tra vệ sinh và hồi quy hệ thống. | `docs/SKKN_TEST_LOG.md` |
| **BM-09** | Báo cáo Tổng kết Thực nghiệm | Đánh giá hiệu quả ứng dụng thực tế tại lớp 12D6. | Hồ sơ SKKN Trường THPT Hòa Đa |
| **GP-1.06** | Giải pháp Quản lý Cán bộ lớp | Cơ chế phân quyền và phân công nhiệm vụ linh hoạt cho học sinh kiêm nhiệm. | Mã nguồn phân quyền ứng dụng |
| **GP-2.03** | Giải pháp Quản lý Vệ sinh & Lao động | Quy trình chấm điểm vệ sinh 9 hạng mục hằng ngày theo buổi học. | `LaborHygieneTab` |
| **GP-5.03** | Giải pháp Kiểm duyệt số hóa | Số hóa quy trình gửi phiếu và phê duyệt giữa học sinh và GVCN. | Trung tâm kiểm duyệt |
| **PL04 / PL06 / PL07**| Phụ lục Dữ liệu & Quy trình | Dữ liệu học sinh, quy trình vệ sinh lớp học và trực nhật linh hoạt. | `src/data/`, `firestore.rules` |

---
*Ghi chú: Hệ thống minh chứng được liên kết xuyên suốt với các biểu mẫu và giải pháp của SKKN.*

# Tài liệu Thiết kế: Rà soát Liên thông và Chống trùng Sự việc Toàn hệ thống (CROSS-SOURCE-DEDUP-DESIGN)

- **Tác giả sáng kiến:** Nguyễn Thị Ngọc Ánh
- **Đơn vị công tác:** Trường THPT Hòa Đa
- **Lớp thực nghiệm:** 12D6
- **Năm học:** 2026–2027
- **Nguyên tắc cốt lõi:** **MỘT HỌC SINH – MỘT SỰ VIỆC – MỘT LẦN TÍNH ĐIỂM.**

---

## 1. Tổng quan & Mục tiêu

Trong hệ thống quản lý thi đua và chuyên cần lớp học **GVCN 360 AI PRO**, dữ liệu ghi nhận được đóng góp từ nhiều nguồn ban cán sự lớp khác nhau nhằm đảm bảo tính dân chủ, minh bạch và phân công nhiệm vụ rõ ràng. Tuy nhiên, việc vận hành đa nguồn dễ dẫn đến nguy cơ một sự việc (ví dụ: một học sinh đi muộn hoặc vắng học trong một buổi) bị ghi nhận trùng lặp hoặc chồng chéo giữa Tổ trưởng, Lớp trưởng và Phó lao động, gây ảnh hưởng đến sự công bằng trong điểm thi đua.

Tài liệu này đề ra thiết kế toàn diện nhằm rà soát liên thông và chống trùng sự việc toàn hệ thống, đảm bảo nguyên tắc: **Một học sinh – Một sự việc – Một lần tính điểm**, đồng thời bảo toàn báo cáo gốc, lịch sử kiểm duyệt và quy chế điểm hiện hành.

---

## 2. Khảo sát Nguồn dữ liệu & Cấu trúc Firestore

Hệ thống hiện tại phân định rõ 3 nguồn thu thập dữ liệu ban cán sự lớp:

### Nguồn 1: Tổ trưởng (Thi đua linh hoạt 360 & Vi phạm theo tổ)
- **Collection chính:** `flexible_emulation_records`
- **Handler máy chủ:** `/api/flexible-emulation/submit` và các API duyệt/hủy.
- **Cơ chế chống trùng hiện tại:** Sử dụng hàm `isSuspectedDuplicate` (`src/utils/flexibleDuplicate.ts`) dựa trên mã/ID học sinh, ngày sự việc `eventDate`, loại sự việc `eventType`, nội dung chuẩn hóa (`normalizeDuplicateText`) và ca/tiết `subjectOrPeriod`.
- **Trạng thái:** `pending` (chờ GVCN duyệt), `approved` (dã duyệt, tính điểm), `rejected` (từ chối), `cancelled` (hủy).

### Nguồn 2: Lớp trưởng (Điểm danh hằng ngày & Chuyên cần)
- **Collection chính:** `monitor_attendance_drafts` (lưu nháp) và collection quản lý điểm danh/chuyên cần tổng hợp.
- **Phạm vi ghi nhận:** Sĩ số, vắng có phép (CP), vắng không phép (KP), vắng chưa xác minh, đi muộn.
- **Đặc thù:** Cung cấp bức tranh toàn cảnh về chuyên cần toàn lớp theo buổi sáng/chiều.

### Nguồn 3: Phó lao động (Trực nhật, Vệ sinh & Lao động tập thể)
- **Collection chính:** `labor_hygiene_drafts` và `tickets` (với loại phiếu `kiem_tra_ve_sinh`, `lao_dong_tap_the`).
- **Phạm vi ghi nhận:** Kết quả kiểm tra trực nhật 9 hạng mục, đánh giá học sinh trực nhật, vi phạm vệ sinh, lao động tập thể.

---

## 3. Phân tích Khả năng Đối chiếu (Cross-Source Matching Capabilities)

Để liên thông dữ liệu giữa 3 nguồn, hệ thống cần đối chiếu dựa trên các tiêu chí chuẩn hóa sau:

1. **Phạm vi không gian:** Trường, Lớp (`workspaceId`), Năm học (`academicYearId`).
2. **Định danh học sinh:** Mã định danh học sinh (`studentId` hoặc `studentCode`).
3. **Thời gian thực tế:** Ngày xảy ra sự việc (`eventDate` — bắt buộc sử dụng ngày phát sinh thực tế, không dùng ngày gửi phiếu).
4. **Không gian thời gian chi tiết:** Buổi (Sáng/Chiều), Tiết học hoặc Ca trực (`subjectOrPeriod` / `shift` / `period`).
5. **Phân loại sự việc:** Loại sự việc (`eventType`) và Nội dung chuẩn hóa (`normalizedContent`).
6. **Nguồn báo cáo:** Phân biệt Tổ trưởng, Lớp trưởng hay Phó lao động (`source`).
7. **Trạng thái kiểm duyệt:** Chỉ xét các phiếu `pending` hoặc `approved`, loại bỏ `rejected` và `cancelled`.
8. **Mã định danh sự việc chung (`unifiedEventId`):** Khóa duy nhất tổng hợp từ `[workspaceId]:[studentCode]:[eventDate]:[shift]:[eventCategoryKey]`.

---

## 4. Phân tích Các Tình huống Xung đột & Trùng lặp

1. **Gửi lặp lại cùng một phiếu (Duplicate Submissions):**
   - *Nguyên nhân:* Cán bộ lớp bấm gửi nhiều lần do mạng chậm.
   - *Giải pháp:* Sử dụng `idempotencyKey` và cơ chế chống trùng tuần tự theo chữ ký bản ghi (`fingerprint`).

2. **Nhiều nguồn báo cáo cùng một sự việc (Cross-Source Overlap):**
   - *Ví dụ:* Lớp trưởng ghi nhận học sinh A vắng tiết 1 buổi sáng, đồng thời Tổ trưởng Tổ 1 cũng ghi nhận học sinh A vắng/vi phạm chuyên cần cùng thời điểm.
   - *Giải pháp:* Thiết lập thuật toán **Cross-Source Dedup Engine** gộp nhóm các sự việc có cùng học sinh, cùng ngày, cùng buổi/tiết và cùng bản chất vào chung một `unifiedEventId`.

3. **Hai sự việc độc lập trong cùng ngày (Independent Events):**
   - *Ví dụ:* Sáng đi muộn (vi phạm nề nếp), chiều quên trực nhật (vi phạm vệ sinh).
   - *Giải pháp:* Phân biệt dựa trên từ khóa cốt lõi (`eventKey`) và tiết/buổi khác nhau (`shift`/`period`). Không gộp nhầm hai sự việc khác tính chất.

4. **Nghi trùng do thiếu thông tin ngày, buổi hoặc tiết:**
   - *Giải pháp:* Yêu cầu chuẩn hóa nhập liệu bắt buộc ngày sự việc. Nếu thiếu thông tin buổi/tiết, hệ thống đưa vào diện `needs_reconciliation` (cần GVCN rà soát thủ công) thay vì tự động xóa hoặc tự động tính điểm.

5. **Báo cáo mâu thuẫn về vắng CP / KP:**
   - *Quy tắc nghiệp vụ:*
     - **Vắng có phép (Excused Absence):** Luôn bằng **0 điểm** (không trừ điểm thi đua, chỉ ghi nhận chuyên cần).
     - **Vắng chưa xác minh (Unverified Absence):** Không tự động trừ điểm cho đến khi GVCN xác minh rõ nguyên nhân (CP hay KP).

---

## 5. Đề xuất Cơ chế Chống Tính Điểm Trùng (Anti-Double-Scoring Architecture)

### 5.1. Kiến trúc Phía Máy chủ (Server-Side Dedup & Transactions)
- Khi nộp phiếu hoặc duyệt phiếu, máy chủ thực hiện truy vấn kiểm tra các bản ghi đã được duyệt (`approved`) trong cùng phạm vi `studentId`, `eventDate`, và `eventKey`.
- Nếu phát hiện bản ghi trùng lặp từ nguồn khác hoặc cùng nguồn, hệ thống tự động gán nhãn `deduplicated: true` hoặc liên kết vào bản ghi gốc (`linkedRecordId`) thay vì tạo mới một dòng điểm trừ độc lập thứ hai.

### 5.2. An toàn Đồng thời khi Duyệt hàng loạt (Batch Approval Concurrency Safety)
- Khi GVCN sử dụng tính năng duyệt hàng loạt (`Batch Approve`), hệ thống áp dụng cơ chế khóa giao dịch Firestore (Transactions) để kiểm tra trạng thái tính điểm của từng học sinh trong lô, ngăn chặn việc một cú click kép hoặc hai trình duyệt đồng thời duyệt cùng một phiếu dẫn đến cộng/trừ điểm 2 lần.

---

## 6. Kế hoạch Triển khai Từng bước (Rollout Plan)

- **Giai đoạn 1 (Chuẩn hóa định danh):** Xây dựng hàm sinh `unifiedEventId` thống nhất cho cả 3 phân hệ (Tổ trưởng, Lớp trưởng, Phó lao động).
- **Giai đoạn 2 (Tích hợp Cross-Source Dedup Engine):** Bổ sung bộ lọc kiểm tra chéo nguồn trước khi đưa vào hàng đợi duyệt của Trung tâm kiểm duyệt.
- **Giai đoạn 3 (Kiểm thử & Bàn giao):** Chạy kiểm thử mô phỏng đa nguồn đồng thời, đảm bảo tuân thủ tuyệt đối nguyên tắc *Một học sinh – Một sự việc – Một lần tính điểm*.

---
*Tài liệu kỹ thuật phục vụ lưu trữ hồ sơ Sáng kiến kinh nghiệm (SKKN) năm học 2026–2027.*

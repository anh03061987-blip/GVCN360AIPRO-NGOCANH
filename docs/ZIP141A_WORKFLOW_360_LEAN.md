GVCN 360 AI PRO – ZIP141A / WORKFLOW-360-LEAN-01
Ngày 19/12/2026
TRẠNG THÁI: BẢN THỬ MỐC A, CHƯA NGHIỆM THU, KHÔNG THAY THẾ BẢN CHÍNH THỨC

1. CƠ SỞ VÀ PHẠM VI
Nguồn: gvcn-360-ai-pro - 140(2).zip (SHA-256 c9e998ce7ea478f08af3c99c66b2e8aef14455b85cb946913c55c24dd8cbe083).
Bản gốc nguyên vẹn. Chỉ thay đổi bản sao cục bộ; không đăng nhập, sửa/xóa dữ liệu thật hoặc triển khai.
Mốc A: giảm tải Phó lao động, phân luồng thông tin quản lý, gom thao tác duyệt 360 trên các bản ghi hiện có. Chưa thay đổi động cơ điểm, schema phiếu tổ hoặc quy chế phát biểu.

2. THAY ĐỔI ĐÃ TÍCH HỢP
- Giữ lịch phân công trực nhật, ca sáng/chiều, quy trình lưu nháp lịch và in lịch cũ.
- Thay bảng kiểm vệ sinh bắt buộc bằng biểu mẫu chỉ gửi khi có sự việc, có 9 nội dung tham chiếu đã thống nhất và lựa chọn Sự việc khác. Chọn tuần, ngày, buổi, mô tả thực tế, người liên quan tùy chọn. Không quy trách nhiệm tự động.
- Không gửi khi không có sự việc. Không mặc định sạch khi không có báo cáo. Không chuyển nháp/phiếu cũ sang dữ liệu mới; nháp cũ vẫn xem được. Không xóa các bản ghi cũ.
- Phiếu thông tin mới sử dụng cấu trúc ticket kiem_tra_ve_sinh đã có, gắn hygieneData.kind=incident_information; không tạo bản ghi thi đua. Không đưa phiếu mới vào bộ chuẩn hóa sự kiện vệ sinh liên nguồn; dữ liệu lịch sử vẫn theo logic cũ. Giữ nguyên backend và Firestore Rules.
- Tổng hợp lao động theo tuần tự đọc dữ liệu, bỏ nút gửi thêm báo cáo tuần. Bản kiến trúc này vẫn dùng danh mục tham chiếu cố định; cấu hình GVCN động chưa tích hợp.
- Thêm tab Thông tin cần nắm bắt (điểm danh, Chi đoàn, sự việc vệ sinh mới). Có thể đọc ngay, ghi nhận vệ sinh tùy chọn. Điểm danh/Chi đoàn vẫn giữ xử lý nghiệp vụ cũ để bảo toàn sổ chính thức và kế hoạch. Chưa chuyển hẳn các luồng này thành thông báo mới.
- Gom bản ghi chờ xử lý trong trung tâm 360 theo tổ/tuần, xem chi tiết và chọn duyệt các bản ghi đủ điều kiện qua hộp xác nhận cũ. Giữ kiểm tra nghi trùng, phê duyệt đặc biệt, khóa tuần, quyền GVCN và lịch sử. Chưa phải một phiếu tổ bền vững; chưa thay đổi giao diện tổ trưởng gửi theo cá nhân. GVCN xem trực tiếp các bản ghi đã gửi; chưa có luồng duyệt sơ bộ phiếu tổ lớp trưởng.
- Xem trước Phó lao động: gửi thông tin mới không ghi thật.

3. KẾT QUẢ KIỂM THỬ
Môi trường Node v24.24.0, npm 11.21.3; cài dependencies bằng npm install --legacy-peer-deps do xung đột peer dependency Vite/esbuild. Không sửa package.json/bun.lock; không đưa node_modules/package-lock sinh tạm vào gói.
Build sản xuất: PASS (vite build + esbuild server). Cảnh báo __dirname và chunk lớn còn tồn tại.
Kiểm thử đơn vị mới: 9/9 PASS.
Hồi quy node --import tsx --test tests/*.test.ts:
  ZIP140 đối chứng: 695 mục, 693 pass, 1 fail, 1 skip.
  ZIP141A: 704 mục, 702 pass, 1 fail, 1 skip.
  Mục lỗi ở cả hai là file flexible-emulation-submit.test.ts (bên trong 7/11; SUBMIT-03,05,07,08 lỗi). FLEX_VERIFY_PENDING và các kỳ vọng HTTP 200 là vấn đề chưa giải quyết. Không tuyên bố toàn bộ hồi quy đã đạt.
Lint: ZIP140 và ZIP141A cùng 6 lỗi TypeScript (2 lỗi xlsx origin, 3 lỗi chữ ký hàm test, 1 lỗi ép kiểu WeeklySnapshot); không có lỗi mới quan sát được. Build không thay thế lint.
Chưa kiểm thử end-to-end qua Firebase/Google AI Studio; chưa xác nhận ảnh màn hình, quyền thực tế, dữ liệu 2 bản ghi vệ sinh và 9 nháp trong cloud. Không ghi điểm thật.

4. TỆP THAY ĐỔI
src/App.tsx
src/components/tabs/LaborDeputyWorkspaceTabs.tsx
src/components/tabs/FlexibleEmulationTabs.tsx
src/utils/crossSourceNormalizer.ts
src/utils/leanWorkflow.ts (mới)
tests/lean-workflow.test.ts (mới)
docs/ZIP141A_WORKFLOW_360_LEAN.md (mới).
Không sửa backend, Firestore Rules, động cơ tính điểm, file điểm học tập, công cụ vnEdu, hồ sơ HS hoặc snapshot tuần.

5. HƯỚNG DẪN THỬ AN TOÀN
- Sao lưu ZIP140 và xuất dữ liệu trước khi kiểm thử. Tạo một bản sao project/ môi trường kiểm thử độc lập, không dùng lớp thật để thử ghi.
- Giải nén ZIP đầy đủ vào bản sao project; hoặc thay đúng 7 đường dẫn trong PATCH trên bản sao ZIP140. Không copy vào bản sản xuất.
- Chạy npm install --legacy-peer-deps; npm run build; npm run lint; node --import tsx --test tests/*.test.ts. Dùng Node tương thích package engines tại môi trường triển khai, so sánh lại với baseline.
- Kiểm tra Phó lao động: lịch trực không đổi; không cần báo nếu tốt; thử gửi sự việc bằng tài khoản PLĐ kiểm thử; không bắt buộc chọn HS; GVCN thấy tại Thông tin cần nắm bắt. Xác minh không tạo flexible_emulation_records, không đổi điểm. Xem nháp cũ nếu có; báo cáo tuần không cần gửi.
- Kiểm tra GVCN: mở các nhóm Tổ/Tuần, xem chi tiết; thử bản ghi đủ điều kiện và bản ghi nghi trùng, tuần khóa, vi phạm đặc biệt. Duyệt chỉ bằng dataset giả lập, không thao tác điểm thật.
- Không nghiệm thu hoặc đưa vào sử dụng chính thức cho đến khi các lỗi đối chứng được giải quyết và mốc B/C kiểm thử đạt.

6. CÔNG VIỆC TIẾP THEO – CHƯA HOÀN THÀNH
B1. Thiết kế phiếu tổng kết tuần độc lập theo ownerUid/workspaceId/năm học/tuần/tổ, phiên bản, trạng thái, danh sách tham chiếu bản ghi chi tiết. Tổ trưởng lưu nháp xuyên tuần, gửi một phiếu; xác nhận không phát sinh. Kiểm soát chỉnh sửa và gửi lại; duyệt trực tiếp GVCN hoặc sơ bộ lớp trưởng. Không cho phép hai lần áp dụng; không nhập trùng giữa tổ, người nhập hoặc phiên gửi. Chặn chốt tuần chưa xác nhận đủ tổ, trừ khi GVCN xác nhận có lý do.
B2. Thực hiện API + Firestore Rules + truy vấn đúng tổ, kiểm soát phiên bản, transaction, quyền và audit. Không tự di trú hồ sơ lịch sử; chỉ áp dụng theo quy chế/tuần hiệu lực do GVCN chỉ định.
C1. Quy tắc phát biểu: tắt; cộng theo lượt; bắt buộc tối thiểu (ví dụ 5); trừ cố định hoặc mỗi lượt thiếu; cộng toàn bộ/vượt mức; miễn/giảm có xác nhận. Phân biệt chưa khai với xác nhận 0. Chỉ tính một lần sau duyệt phiếu tổ. Đóng băng chính sách từng tuần, giữ mọi điểm đã chốt.
C2. Kiểm thử dữ liệu giả: đủ/thiếu/0/chưa nhập/vắng CP; không phát sinh; đổi quy chế; duỵêt trực tiếp, duyệt sơ bộ, duyệt lặp, concurrency, sửa và gửi lại; lịch sử và vnEdu không đổi. Đồng bộ điểm cá nhân, tổ, báo cáo tuần, hồ sơ rèn luyện.
D. Nghiệm thu app trước; chỉ sau nghiệm thu thực tế mới đưa mô tả chức năng hoàn thành và số liệu đo lường vào SKKN.

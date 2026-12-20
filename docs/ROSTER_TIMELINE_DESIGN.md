# ROSTER-FAST-01.1 — Thiết kế quản lý biến động sĩ số theo thời điểm

## Quy ước nghiệp vụ
- Ngày hiệu lực vào học là ngày đầu tiên thuộc sĩ số. Ngày hiệu lực nghỉ/chuyển đi không thuộc sĩ số; endDate của StudyInterval là ngày học cuối cùng (bao gồm ngày này).
- Dùng chung một bộ kiểm tra và tái dựng lịch sử cho sĩ số theo ngày, khoảng học, danh sách tuần và tổ theo ngày. Danh sách giao tuần là hợp các học sinh còn học ít nhất một ngày trong khoảng; không dùng tổ cuối tuần để suy ra tổ của mọi sự việc.
- ID và mã HS phải xác định duy nhất cùng một hồ sơ. Không mặc định tổ 1, không áp dụng biến động khác lớp/năm học. Mọi biến động cùng ngày của một HS cần được xác minh; khi vào học kèm phân tổ, dùng newTeam trong sự kiện vào học. Không dùng thứ tự mảng để quyết định trạng thái.
- assessRosterAtDate và getClassSizeAtDate trả readyForOfficialUse, anomalies. false nghĩa là không được dùng kết quả để ghi chuyên cần hoặc chốt thi đua. Các hàm danh sách chỉ trả phần xem trước hợp lệ, không phải danh sách đã xác nhận. Ngay cả true chỉ xác nhận tính nhất quán nội bộ, không chứng minh dữ liệu Firestore đã tải đầy đủ hay được xác thực. Tầng tích hợp phải kiểm tra quyền, phạm vi, phiên bản danh sách và xác nhận mốc gốc của GVCN. Hàm tuần cũng phải kiểm tra anomalies trước khi sử dụng chính thức.
- Các trường workspaceId/academicYearId tùy chọn trên hồ sơ cũ chỉ được chấp nhận sau khi tầng tải dữ liệu xác định đúng đường dẫn đã xác thực; sự kiện bắt buộc đúng phạm vi. Không tự áp dụng mã nguồn cho lớp cụ thể.

## Lưu trữ dự kiến (chưa triển khai)
- Giữ collection học sinh hiện tại: users/{ownerUid}/workspaces/{workspaceId}/students/{studentCode}; không tạo bản sao hồ sơ học sinh để thay thế collection này. Bảo lưu studentId, studentCode và các tham chiếu cũ.
- Đề xuất collection roster_events và roster_baselines dưới đúng users/{ownerUid}/workspaces/{workspaceId}, có academicYearId, định danh sự kiện và phiên bản. Tên collection/schema sẽ chốt khi kiểm tra Rules và quy trình thực tế. Định danh giáo viên phải lấy từ phiên Auth và đường dẫn đã kiểm tra; không tin ownerUid từ giao diện.
- Mốc gốc theo năm học chỉ được tạo sau khi GVCN xem trước, đối chiếu danh sách đầu năm và xác nhận; không tự coi toàn bộ hồ sơ hiện tại đã học từ ngày khai giảng. Không tạo sự kiện nghỉ học giả hoặc tự ghi dữ liệu. Lịch sử chưa rõ cần được xác minh. Không áp dụng mốc năm học ví dụ trong code cho mọi lớp.
- Ghi biến động theo cơ chế lưu vết phiên bản (tạo mới, điều chỉnh có lý do, lưu người thực hiện và thời gian máy chủ); không xóa hồ sơ hoặc xóa sự kiện đã được dùng để tính điểm. Nếu sửa sai cần lưu vết và cảnh báo ảnh hưởng báo cáo đã chốt.
- Quyền ghi chỉ GVCN chủ sở hữu được xác thực, không cấp quyền cho cán bộ lớp/phiên thao tác thay. Quyền đọc tối thiểu theo vai trò; không hiển thị lý do nghỉ học nhạy cảm cho cán bộ lớp. Rules phải kiểm tra phạm vi, trường cho phép và kiểu dữ liệu; xác thực ngày lịch thực, tính hợp lệ toàn lịch sử, đồng thời và chống ghi đè phải kiểm tra ở tầng nghiệp vụ tin cậy/transaction, không chỉ bằng regex. Kiểm thử trên emulator hoặc môi trường riêng trước khi triển khai.

## Kế hoạch tích hợp
1. Hiển thị xem trước dữ liệu theo ngày, cảnh báo thiếu lịch sử, xác nhận mốc gốc và sự kiện; chưa tự cập nhật dữ liệu thật.
2. Sau nghiệm thu quyền và ghi dữ liệu, cung cấp danh sách theo ngày cho điểm danh (cả duyệt phiếu và ghi trực tiếp), rồi lịch trực và thi đua. Phiếu lịch sử phải dùng ngày xảy ra sự việc, không dùng roster hiện tại. Chưa bỏ giới hạn nhập bù trước khi hoàn thành xác nhận mốc gốc.
3. Chốt cách tính điểm tuần giao thời điểm chuyển đi/chuyển tổ và điều chỉnh điểm sau khi chốt với GVCN; không tự chọn chính sách phân điểm theo ngày.

## Kết quả kiểm thử cục bộ
ZIP 91 nguyên bản: 246/246 test độc lập. Bản vá: 270/270, gồm 221 test cũ giữ nguyên và 49 test roster (25 test cũ, sửa 2 kỳ vọng ngày kết thúc để phù hợp ngày hiệu lực; thêm 24 test). TypeScript strict riêng rosterTimeline đạt với tsc 5.8.3. Chạy Node 22.16 native strip-types trên bản sao tạm có đổi đuôi import .ts; tệp phân phối giữ import nguyên chuẩn dự án. Chưa chạy full build, chưa kiểm thử Firestore Rules/transaction hoặc tích hợp UI, không ghi dữ liệu thật. BM07/BM09 chưa cập nhật trong dự án; dùng kết quả này để ghi đúng phạm vi kiểm thử.

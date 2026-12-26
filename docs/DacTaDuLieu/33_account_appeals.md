### 1.1.33. account_appeals

**Mục đích:** Lưu trữ các khiếu nại mở khóa tài khoản do người dùng có tài khoản đang bị khóa gửi trực tiếp từ màn hình đăng nhập, kèm thông tin khóa tại thời điểm gửi và kết quả giải quyết của quản trị viên.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của đơn khiếu nại mở khóa |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với status) | Thời điểm gửi khiếu nại |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật trạng thái gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| userId | UUID | FK -> users(id), NOT NULL, INDEX, UNIQUE (khi đang PENDING) | Mã tài khoản đang bị khóa gửi khiếu nại |
| lockReasonSnapshot | VARCHAR(500) | nullable | Bản sao lý do khóa tài khoản tại thời điểm gửi khiếu nại |
| lockedAtSnapshot | TIMESTAMPTZ | nullable | Bản sao thời điểm khóa tài khoản để đối chiếu |
| reason | TEXT | NOT NULL | Lý do giải trình đề nghị mở khóa của người dùng |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'PENDING', INDEX (với createdAt) | Trạng thái xử lý: PENDING (chờ duyệt), APPROVED (chấp nhận & mở khóa), REJECTED (từ chối) |
| adminNote | TEXT | nullable | Ghi chú phản hồi của quản trị viên |
| resolvedById | UUID | FK -> users(id), nullable | Mã quản trị viên xử lý khiếu nại |
| resolvedAt | TIMESTAMPTZ | nullable | Thời điểm hoàn tất xử lý khiếu nại |

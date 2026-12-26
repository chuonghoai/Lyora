### 1.1.36. support_requests

**Mục đích:** Lưu trữ các phiếu yêu cầu hỗ trợ do người dùng gửi lên đội ngũ quản trị (gồm danh mục, tiêu đề, mô tả, trạng thái xử lý và liên kết tới hội thoại trao đổi).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của phiếu yêu cầu hỗ trợ |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với client_id, status) | Thời điểm người dùng gửi yêu cầu hỗ trợ |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật phiếu hỗ trợ gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm phiếu hỗ trợ |
| client_id | UUID | FK -> users(id), NOT NULL, INDEX (với createdAt) | Mã người dùng gửi yêu cầu hỗ trợ |
| title | VARCHAR(160) | NOT NULL | Tiêu đề ngắn gọn của yêu cầu hỗ trợ |
| description | TEXT | NOT NULL | Mô tả chi tiết vấn đề cần được hỗ trợ |
| category | VARCHAR(40) | NOT NULL | Danh mục: ACCOUNT_SUPPORT, CONTENT_MODERATION, TECHNICAL_ISSUE, GENERAL_INQUIRY |
| status | VARCHAR(20) | NOT NULL, DEFAULT 'PENDING', INDEX (với createdAt) | Trạng thái: PENDING (chờ tiếp nhận), IN_PROGRESS (đang xử lý), RESOLVED (đã giải quyết), CLOSED (đã đóng) |
| primary_admin_id | UUID | FK -> users(id), nullable, INDEX | Mã quản trị viên tiếp nhận xử lý chính |
| conversation_id | UUID | FK -> support_conversations(id), nullable, INDEX | Mã hội thoại hỗ trợ liên kết để trao đổi trực tiếp |
| accepted_at | TIMESTAMPTZ | nullable | Thời điểm quản trị viên tiếp nhận phiếu |
| resolved_at | TIMESTAMPTZ | nullable | Thời điểm đánh dấu đã giải quyết |
| closed_at | TIMESTAMPTZ | nullable | Thời điểm đóng phiếu hỗ trợ |

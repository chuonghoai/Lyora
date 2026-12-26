### 1.1.30. notifications

**Mục đích:** Lưu trữ toàn bộ thông báo gửi tới người dùng và quản trị viên (kết bạn, tương tác bài viết, hội nhóm, kiểm duyệt, báo cáo, cảnh cáo, hỗ trợ và thông báo hệ thống).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của thông báo |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với recipient_id, is_read) | Thời điểm phát sinh thông báo |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật thông báo gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm thông báo |
| recipient_id | UUID | NOT NULL, INDEX (với is_read, createdAt) | Mã người dùng hoặc quản trị viên nhận thông báo |
| actor_id | UUID | NOT NULL | Mã người dùng / quản trị viên thực hiện hành động tạo thông báo |
| type | VARCHAR(40) | NOT NULL | Loại thông báo (49 loại sự kiện như FRIEND_REQUEST, POST_REACTED, POST_COMMENTED, GROUP_JOIN_APPROVED, REPORT_RESOLVED, SUPPORT_REQUEST_CREATED...) |
| title | VARCHAR(255) | NOT NULL | Tiêu đề ngắn gọn của thông báo |
| description | VARCHAR(500) | NOT NULL | Nội dung mô tả chi tiết của thông báo |
| target_path | VARCHAR(120) | nullable | Đường dẫn điều hướng trên giao diện khi người dùng nhấn vào thông báo |
| is_read | BOOLEAN | NOT NULL, DEFAULT false, INDEX (với recipient_id, createdAt) | Trạng thái đã đọc (true) hoặc chưa đọc (false) |

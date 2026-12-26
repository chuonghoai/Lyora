### 1.1.26. ai_conversations

**Mục đích:** Lưu trữ kênh trò chuyện riêng giữa từng người dùng (hoặc quản trị viên) với Trợ lý Lyora AI cùng mốc thời gian đọc gần nhất.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của kênh trò chuyện AI |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm khởi tạo kênh trò chuyện AI |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật kênh gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm kênh |
| user_id | UUID | FK -> users(id), NOT NULL | Mã người dùng sở hữu kênh trò chuyện Lyora AI |
| last_read_at | TIMESTAMPTZ | nullable | Mốc thời gian đọc tin nhắn gần nhất trong kênh AI |

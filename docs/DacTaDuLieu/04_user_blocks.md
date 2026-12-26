### 1.1.4. user_blocks

**Mục đích:** Lưu trữ danh sách quan hệ chặn giữa các người dùng để ngăn tương tác, nhắn tin và giới hạn hiển thị hồ sơ/bài viết giữa hai phía.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi chặn người dùng |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm thực hiện chặn |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi (hoặc bỏ chặn) |
| blocker_id | UUID | FK -> users(id), NOT NULL, INDEX, CHECK (blocker_id != blocked_id) | Mã người dùng thực hiện chặn |
| blocked_id | UUID | FK -> users(id), NOT NULL, INDEX, CHECK (blocker_id != blocked_id) | Mã người dùng bị chặn |

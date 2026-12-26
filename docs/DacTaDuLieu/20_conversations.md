### 1.1.20. conversations

**Mục đích:** Lưu trữ thông tin các cuộc hội thoại nhắn tin xã hội (chat 1-1 và nhóm chat) giữa các người dùng.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của cuộc hội thoại |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm khởi tạo cuộc hội thoại |
| updatedAt | TIMESTAMPTZ | NOT NULL, INDEX (với id) | Thời điểm cập nhật/có tin nhắn mới gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm hoặc giải tán nhóm chat |
| type | ENUM | NOT NULL, DEFAULT 'DIRECT' | Loại hội thoại: DIRECT (1-1), GROUP (nhóm chat) |
| title | VARCHAR(100) | nullable | Tên hiển thị của nhóm chat (null đối với chat 1-1) |
| avatar_url | VARCHAR(500) | nullable | Đường dẫn URL ảnh đại diện của nhóm chat |
| direct_user_key | VARCHAR(75) | nullable | Khóa định danh cặp người dùng cho chat 1-1 để tránh tạo trùng |
| creator_id | UUID | FK -> users(id), nullable | Mã người dùng khởi tạo cuộc hội thoại |

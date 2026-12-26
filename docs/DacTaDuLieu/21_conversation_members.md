### 1.1.21. conversation_members

**Mục đích:** Lưu trữ danh sách thành viên tham gia từng cuộc hội thoại xã hội, vai trò trong nhóm chat và mốc thời gian đọc tin nhắn để tính số lượng tin chưa đọc.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi thành viên hội thoại |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo bản ghi |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm (khi rời hoặc bị xóa khỏi nhóm chat) |
| conversation_id | UUID | FK -> conversations(id), NOT NULL, UNIQUE (với user_id) | Mã cuộc hội thoại xã hội |
| user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với conversation_id), INDEX | Mã người dùng là thành viên |
| role | ENUM | NOT NULL, DEFAULT 'MEMBER' | Vai trò trong hội thoại (ví dụ OWNER, MEMBER) |
| joined_at | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm tham gia cuộc hội thoại |
| last_read_at | TIMESTAMPTZ | nullable | Mốc thời gian tin nhắn gần nhất người dùng đã đọc |
| last_unread_checkpoint_at | TIMESTAMPTZ | nullable | Mốc thời gian dùng để tính lại số tin nhắn chưa đọc |

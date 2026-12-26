### 1.1.35. support_conversation_members

**Mục đích:** Lưu trữ danh sách thành viên (người dùng, quản trị viên chính, quản trị viên cộng tác) tham gia từng cuộc hội thoại hỗ trợ hoặc nội bộ quản trị, cùng trạng thái hoạt động và mốc đọc tin nhắn.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi thành viên |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo bản ghi |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| conversation_id | UUID | FK -> support_conversations(id), NOT NULL, UNIQUE (với user_id) | Mã cuộc hội thoại hỗ trợ / quản trị |
| user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với conversation_id), INDEX (với is_active) | Mã tài khoản tham gia |
| member_role | VARCHAR(24) | NOT NULL | Vai trò: CLIENT (người dùng), PRIMARY_ADMIN (quản trị viên chính), ADMIN_COLLABORATOR (cộng tác viên) |
| joined_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Thời điểm tham gia hội thoại |
| added_by | UUID | FK -> users(id), nullable | Mã người thêm thành viên này vào hội thoại |
| left_at | TIMESTAMPTZ | nullable | Thời điểm rời hoặc bị gỡ khỏi hội thoại |
| is_active | BOOLEAN | NOT NULL, DEFAULT true, INDEX (với user_id) | Cờ trạng thái đang còn trong hội thoại |
| last_read_at | TIMESTAMPTZ | nullable | Mốc thời gian đọc tin nhắn gần nhất |

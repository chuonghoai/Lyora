### 1.1.34. support_conversations

**Mục đích:** Lưu trữ thông tin các cuộc hội thoại thuộc phân hệ hỗ trợ và quản trị: hỗ trợ người dùng, chủ động liên hệ khiếu nại bài viết, nhắn tin nội bộ 1-1 và nhóm chat nội bộ giữa các quản trị viên.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của cuộc hội thoại hỗ trợ/quản trị |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm khởi tạo cuộc hội thoại |
| updatedAt | TIMESTAMPTZ | NOT NULL, INDEX (với type, status) | Thời điểm cập nhật / có tin nhắn mới gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm hoặc xóa nhóm quản trị |
| type | VARCHAR(24) | NOT NULL, INDEX (với status, updatedAt) | Loại hội thoại: SUPPORT (hỗ trợ), ADMIN_OUTREACH (liên hệ khiếu nại), ADMIN_DIRECT (chat nội bộ 1-1), ADMIN_GROUP (nhóm quản trị) |
| subject | VARCHAR(200) | NOT NULL | Tiêu đề / chủ đề cuộc hội thoại |
| avatar_url | VARCHAR(500) | nullable | Đường dẫn URL ảnh đại diện (dùng cho nhóm chat quản trị) |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'ACTIVE', INDEX | Trạng thái hội thoại: ACTIVE (đang mở), CLOSED (đã đóng) |
| client_id | UUID | FK -> users(id), nullable, INDEX, UNIQUE (với primary_admin_id khi type='SUPPORT') | Mã người dùng tham gia (null đối với chat nội bộ quản trị) |
| related_entity_type | VARCHAR(40) | nullable, UNIQUE (với related_entity_id khi POST_APPEAL) | Loại đối tượng liên kết: SUPPORT_REQUEST, POST_APPEAL |
| related_entity_id | UUID | nullable, UNIQUE (với related_entity_type khi POST_APPEAL) | Mã phiếu hỗ trợ hoặc khiếu nại bài viết liên kết |
| direct_pair_key | VARCHAR(80) | nullable, UNIQUE (khi type='ADMIN_DIRECT') | Khóa cặp quản trị viên giúp tránh tạo trùng chat nội bộ 1-1 |
| created_by | UUID | FK -> users(id), nullable | Mã tài khoản khởi tạo hội thoại |
| primary_admin_id | UUID | FK -> users(id), nullable, UNIQUE (với client_id khi type='SUPPORT') | Mã quản trị viên phụ trách chính |
| closed_at | TIMESTAMPTZ | nullable | Thời điểm đóng cuộc hội thoại |

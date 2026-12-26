### 1.1.37. support_request_histories

**Mục đích:** Lưu trữ nhật ký lịch sử các thay đổi trên phiếu yêu cầu hỗ trợ và hội thoại hỗ trợ/quản trị (tạo mới, tiếp nhận, thêm/gỡ quản trị viên, đổi trạng thái, chuyển quyền trưởng nhóm, giải tán nhóm...).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi lịch sử |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với request_id, conversation_id) | Thời điểm phát sinh thao tác |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| request_id | UUID | FK -> support_requests(id), nullable, INDEX (với createdAt) | Mã phiếu yêu cầu hỗ trợ liên quan (nếu có) |
| conversation_id | UUID | FK -> support_conversations(id), nullable, INDEX (với createdAt) | Mã hội thoại hỗ trợ/quản trị liên quan (nếu có) |
| actor_id | UUID | FK -> users(id), nullable | Mã tài khoản thực hiện hành động |
| action | VARCHAR(40) | NOT NULL | Mã hành động: CREATED, ACCEPTED, ADMIN_ADDED, ADMIN_REMOVED, STATUS_CHANGED, OUTREACH_INITIATED, ADMIN_DIRECT_CREATED, ADMIN_GROUP_CREATED, ADMIN_GROUP_UPDATED, ADMIN_GROUP_MEMBER_LEFT, ADMIN_GROUP_OWNER_TRANSFERRED, ADMIN_GROUP_DISSOLVED, CONVERSATION_LOCKED, CONVERSATION_UNLOCKED |
| detail | VARCHAR(500) | NOT NULL | Mô tả ngắn gọn nội dung thay đổi |
| metadata | JSONB | nullable | Dữ liệu chi tiết bổ sung phục vụ tra cứu lịch sử |

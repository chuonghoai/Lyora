### 1.1.3. friend_suggestion_feedback

**Mục đích:** Lưu trữ phản hồi của người dùng khi gỡ bỏ một người khỏi danh sách gợi ý kết bạn, kèm thời hạn hết hiệu lực để kiểm soát việc hiển thị lại gợi ý.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi phản hồi gợi ý |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm người dùng thao tác gỡ gợi ý |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với target_user_id), INDEX (với expires_at) | Mã người dùng thực hiện phản hồi |
| target_user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với user_id) | Mã người dùng bị gỡ khỏi danh sách gợi ý |
| action | ENUM | NOT NULL, DEFAULT 'DISMISSED' | Loại phản hồi: DISMISSED (đã gỡ khỏi gợi ý) |
| expires_at | TIMESTAMPTZ | NOT NULL, INDEX (với user_id) | Thời điểm hết hạn ẩn gợi ý (mặc định sau 30 ngày) |

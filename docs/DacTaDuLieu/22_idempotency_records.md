### 1.1.22. idempotency_records

**Mục đích:** Lưu trữ khóa chống trùng lặp yêu cầu khi khởi tạo nhóm chat, đảm bảo cùng một thao tác gửi lại nhiều lần chỉ tạo duy nhất một cuộc hội thoại nhóm.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi chống trùng lặp |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm ghi nhận yêu cầu |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với idempotency_key) | Mã người dùng gửi yêu cầu |
| idempotency_key | VARCHAR(64) | NOT NULL, UNIQUE (với user_id) | Khóa định danh duy nhất cho mỗi yêu cầu tạo nhóm |
| resource_type | VARCHAR(32) | NOT NULL, DEFAULT 'GROUP_CONVERSATION' | Loại tài nguyên được tạo (mặc định GROUP_CONVERSATION) |
| resource_id | UUID | FK -> conversations(id), NOT NULL | Mã cuộc hội thoại nhóm đã được tạo |
| request_hash | VARCHAR(64) | NOT NULL | Mã băm nội dung yêu cầu để đối chiếu tính nhất quán |

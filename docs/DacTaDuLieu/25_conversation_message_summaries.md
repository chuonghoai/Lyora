### 1.1.25. conversation_message_summaries

**Mục đích:** Lưu trữ các bản tóm tắt nội dung tin nhắn do AI tạo ra cho một cuộc hội thoại xã hội, thuộc quyền sở hữu của từng người dùng để xem lại về sau.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản tóm tắt |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo bản tóm tắt |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản tóm tắt gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản tóm tắt |
| conversation_id | UUID | FK -> conversations(id), NOT NULL, INDEX (với owner_id, anchor_message_created_at) | Mã cuộc hội thoại xã hội được tóm tắt |
| owner_id | UUID | FK -> users(id), NOT NULL, INDEX (với conversation_id, anchor_message_created_at) | Mã người dùng yêu cầu tạo bản tóm tắt |
| anchor_message_id | UUID | FK -> messages(id), nullable | Mã tin nhắn mốc cuối của đoạn được tóm tắt |
| anchor_message_created_at | TIMESTAMPTZ | NOT NULL, INDEX | Thời điểm của tin nhắn mốc cuối |
| from_message_id | UUID | FK -> messages(id), nullable | Mã tin nhắn bắt đầu của đoạn được tóm tắt |
| from_message_created_at | TIMESTAMPTZ | NOT NULL | Thời điểm của tin nhắn bắt đầu |
| message_count | INT | NOT NULL | Tổng số tin nhắn đã được đưa vào phân tích tóm tắt |
| summary_scope | VARCHAR(16) | NOT NULL | Phạm vi tóm tắt được chọn |
| title | VARCHAR(160) | NOT NULL | Tiêu đề ngắn gọn của bản tóm tắt |
| overview | TEXT | NOT NULL | Nội dung tổng quan cuộc trao đổi |
| key_points | JSONB | NOT NULL, DEFAULT '[]' | Danh sách các ý chính do AI rút ra |
| action_items | JSONB | NOT NULL, DEFAULT '[]' | Danh sách các đầu việc / việc cần làm (nếu có) |
| participants_summary | JSONB | NOT NULL, DEFAULT '[]' | Tóm tắt ngắn đóng góp theo từng người tham gia |
| model_name | VARCHAR(80) | nullable | Tên mô hình AI đã tạo bản tóm tắt |

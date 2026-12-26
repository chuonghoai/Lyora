### 1.1.23. messages

**Mục đích:** Lưu trữ toàn bộ tin nhắn trong cả hai phạm vi hội thoại xã hội (SOCIAL) và hội thoại hỗ trợ/nội bộ quản trị (SUPPORT), bao gồm tin nhắn văn bản, tệp đính kèm, bài viết chia sẻ và trả lời tin nhắn.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của tin nhắn |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm gửi tin nhắn |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật tin nhắn gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm tin nhắn |
| conversation_scope | VARCHAR(16) | NOT NULL | Phạm vi hội thoại: SOCIAL (nhắn tin xã hội), SUPPORT (hỗ trợ / nội bộ quản trị) |
| social_conversation_id | UUID | FK -> conversations(id), nullable | Mã hội thoại xã hội (khi conversation_scope = 'SOCIAL') |
| support_conversation_id | UUID | FK -> support_conversations(id), nullable | Mã hội thoại hỗ trợ (khi conversation_scope = 'SUPPORT') |
| sender_id | UUID | FK -> users(id), NOT NULL | Mã người dùng gửi tin nhắn |
| type | VARCHAR(16) | NOT NULL | Loại tin nhắn: TEXT, IMAGE, VIDEO, AUDIO, POST, SYSTEM |
| content | TEXT | NOT NULL, DEFAULT '' | Nội dung văn bản của tin nhắn |
| attachments | JSONB | NOT NULL, DEFAULT '[]' | Mảng tệp phương tiện đính kèm (ảnh, video, âm thanh) |
| shared_post_id | UUID | FK -> posts(id), nullable | Mã bài viết được chia sẻ trong tin nhắn (nếu có) |
| shared_post_url | VARCHAR(500) | nullable | Đường dẫn tới bài viết được chia sẻ |
| reply_to_message_id | UUID | FK -> messages(id), nullable | Mã tin nhắn gốc nếu đây là tin nhắn trả lời |
| client_message_id | VARCHAR(100) | nullable | Mã định danh tạm phía giao diện để tránh gửi trùng |

### 1.1.27. ai_messages

**Mục đích:** Lưu trữ lịch sử toàn bộ tin nhắn hỏi đáp giữa người dùng và Trợ lý Lyora AI (bao gồm nội dung, tệp đính kèm, bài viết chia sẻ, trạng thái phản hồi và độ trễ xử lý).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của tin nhắn AI |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo tin nhắn |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật tin nhắn gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm tin nhắn (hoặc xóa lịch sử trò chuyện) |
| ai_conversation_id | UUID | FK -> ai_conversations(id), NOT NULL | Mã kênh trò chuyện Lyora AI |
| sender_role | VARCHAR(16) | NOT NULL | Vai trò người gửi: người dùng hoặc trợ lý AI |
| type | VARCHAR(16) | NOT NULL | Loại tin nhắn (văn bản, phương tiện, bài viết...) |
| content | TEXT | NOT NULL, DEFAULT '' | Nội dung câu hỏi hoặc câu trả lời của AI |
| attachments | JSONB | NOT NULL, DEFAULT '[]' | Mảng tệp phương tiện đính kèm |
| shared_post_id | UUID | FK -> posts(id), nullable | Mã bài viết được đưa vào ngữ cảnh trao đổi (nếu có) |
| shared_post_url | VARCHAR(500) | nullable | Đường dẫn tới bài viết chia sẻ |
| reply_to_message_id | UUID | FK -> ai_messages(id), nullable | Mã tin nhắn gốc được trả lời |
| client_message_id | VARCHAR(100) | nullable | Mã định danh tạm phía giao diện để chống gửi trùng |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'COMPLETED' | Trạng thái tin nhắn (mặc định COMPLETED) |
| model_name | VARCHAR(80) | nullable | Tên mô hình AI đã sinh câu trả lời |
| latency_ms | INT | nullable | Thời gian phản hồi tính bằng mili giây |

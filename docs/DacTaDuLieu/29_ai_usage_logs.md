### 1.1.29. ai_usage_logs

**Mục đích:** Lưu trữ nhật ký kỹ thuật của mỗi lượt gọi AI (tính năng, trạng thái, độ trễ, số lượng token, lỗi) phục vụ thống kê hiệu suất và xuất báo cáo CSV. Không lưu nội dung prompt hoặc phản hồi của người dùng.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi nhật ký AI |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX | Thời điểm thực hiện lượt gọi AI |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| feature | VARCHAR(32) | NOT NULL, INDEX (với createdAt) | Tính năng AI: AI_CHAT, POST_MODERATION, POST_SUGGESTION, POST_TAGGING, FRIEND_PROFILE_TAGGING, MESSAGE_SUMMARY, HEALTH_CHECK, SYSTEM_HEALTH_ASSESSMENT |
| status | VARCHAR(24) | NOT NULL, INDEX (với createdAt) | Kết quả: SUCCESS, STOPPED, BLOCKED_SAFETY, RATE_LIMITED, TIMEOUT, ERROR |
| errorCode | VARCHAR(48) | nullable | Mã lỗi kỹ thuật nếu lượt gọi thất bại |
| provider | VARCHAR(32) | NOT NULL, DEFAULT 'gemini' | Nhà cung cấp dịch vụ AI |
| modelName | VARCHAR(80) | nullable | Tên mô hình AI thực tế đã xử lý |
| isFallback | BOOLEAN | NOT NULL, DEFAULT false | Cờ đánh dấu có sử dụng mô hình dự phòng hay không |
| latencyMs | INT | nullable | Thời gian xử lý tính bằng mili giây |
| promptTokens | INT | nullable | Số lượng token đầu vào |
| outputTokens | INT | nullable | Số lượng token đầu ra |
| totalTokens | INT | nullable | Tổng số token tiêu thụ |
| userId | UUID | FK -> users(id), nullable, INDEX (với createdAt) | Mã người dùng kích hoạt lượt gọi (null nếu do hệ thống tự chạy) |
| actorRole | VARCHAR(16) | nullable | Vai trò tác nhân: CLIENT, ADMIN, SYSTEM |
| metadata | JSONB | NOT NULL, DEFAULT '{}' | Thông tin phụ kỹ thuật (giọng điệu, kích thước lô, nhóm vi phạm...) |

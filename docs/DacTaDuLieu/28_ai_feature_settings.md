### 1.1.28. ai_feature_settings

**Mục đích:** Lưu trữ cấu hình vận hành trực tiếp (runtime) cho toàn bộ các tính năng AI trên hệ thống, cho phép quản trị viên bật/tắt và tinh chỉnh thông số mà không cần khởi động lại máy chủ.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cấu hình AI |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo cấu hình |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật cấu hình gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm cấu hình |
| scope | VARCHAR(32) | NOT NULL, DEFAULT 'GLOBAL', UNIQUE (khi chưa xóa mềm) | Phạm vi áp dụng cấu hình (mặc định GLOBAL) |
| aiChatEnabled | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái bật/tắt Trợ lý Lyora AI |
| aiChatHistoryLimit | INT | NOT NULL, DEFAULT 14 | Số lượng tin nhắn ngữ cảnh tối đa gửi kèm khi chat AI |
| aiChatMaxOutputTokens | INT | NOT NULL, DEFAULT 1536 | Giới hạn độ dài phản hồi tối đa của Trợ lý AI |
| postSuggestionEnabled | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái bật/tắt AI gợi ý nội dung bài viết |
| postSuggestionDailyQuotaPerUser | INT | NOT NULL, DEFAULT 30 | Hạn mức lượt gợi ý bài viết mỗi ngày cho từng người dùng |
| postModerationEnabled | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái bật/tắt AI kiểm duyệt bài viết tự động |
| postModerationFailMode | VARCHAR(16) | NOT NULL, DEFAULT 'FAIL_CLOSED' | Chế độ xử lý khi AI kiểm duyệt gián đoạn: FAIL_CLOSED hoặc FAIL_OPEN |
| postTaggingEnabled | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái bật/tắt tiến trình gắn nhãn chủ đề bài viết bằng AI |
| postTaggingBatchSize | INT | NOT NULL, DEFAULT 20 | Số lượng bài viết xử lý mỗi lượt gắn nhãn chủ đề |
| feedRankingEnabled | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái bật/tắt xếp hạng bảng tin đề xuất |
| updatedById | UUID | FK -> users(id), nullable | Mã quản trị viên cập nhật cấu hình gần nhất |
| updatedNote | VARCHAR(300) | nullable | Ghi chú của quản trị viên cho lần cập nhật |

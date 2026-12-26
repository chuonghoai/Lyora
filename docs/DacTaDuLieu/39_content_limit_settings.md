### 1.1.39. content_limit_settings

**Mục đích:** Lưu trữ cấu hình giới hạn nội dung động toàn hệ thống (số tệp đính kèm, dung lượng tối đa MB, số ký tự tối đa của bài viết/bình luận/tin nhắn và chế độ không giới hạn). Chỉ Quản trị cấp cao có quyền cập nhật.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cấu hình giới hạn |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo cấu hình |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật cấu hình gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| scope | VARCHAR(32) | NOT NULL, DEFAULT 'GLOBAL', UNIQUE (khi chưa xóa mềm) | Phạm vi áp dụng cấu hình (mặc định GLOBAL) |
| isUnlimited | BOOLEAN | NOT NULL, DEFAULT false | Cờ bật chế độ không giới hạn cho toàn bộ thông số |
| postMaxFiles | INT | NOT NULL, DEFAULT 8 | Số lượng tệp phương tiện tối đa mỗi bài viết (1–50) |
| postMaxFileSizeMb | INT | NOT NULL, DEFAULT 25 | Dung lượng tối đa mỗi tệp của bài viết tính bằng MB (1–100) |
| messageMaxFiles | INT | NOT NULL, DEFAULT 8 | Số lượng tệp phương tiện tối đa mỗi tin nhắn (1–50) |
| messageMaxFileSizeMb | INT | NOT NULL, DEFAULT 25 | Dung lượng tối đa mỗi tệp của tin nhắn tính bằng MB (1–100) |
| profileImageMaxSizeMb | INT | NOT NULL, DEFAULT 5 | Dung lượng tối đa ảnh đại diện/ảnh bìa cá nhân tính bằng MB (1–50) |
| groupImageMaxSizeMb | INT | NOT NULL, DEFAULT 10 | Dung lượng tối đa ảnh đại diện/ảnh bìa hội nhóm tính bằng MB (1–50) |
| postMaxCharacters | INT | NOT NULL, DEFAULT 5000 | Số ký tự tối đa mỗi bài viết (100–50.000) |
| commentMaxCharacters | INT | NOT NULL, DEFAULT 1000 | Số ký tự tối đa mỗi bình luận (50–10.000) |
| messageMaxCharacters | INT | NOT NULL, DEFAULT 5000 | Số ký tự tối đa mỗi tin nhắn (100–20.000) |
| updatedById | UUID | FK -> users(id), nullable | Mã quản trị cấp cao cập nhật cấu hình gần nhất |

### 1.1.14. hashtags

**Mục đích:** Lưu trữ danh mục các thẻ chủ đề (Hashtag) được sử dụng trong bài viết, hỗ trợ khám phá xu hướng, ghim chủ đề nổi bật và kiểm duyệt trạng thái bởi quản trị viên.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của Hashtag |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm Hashtag được tạo lần đầu |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật thông tin Hashtag gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm Hashtag |
| name | VARCHAR(60) | NOT NULL | Tên hiển thị gốc của Hashtag |
| normalized_name | VARCHAR(60) | UNIQUE, NOT NULL | Tên chuẩn hóa (không dấu/chữ thường) đảm bảo không trùng lặp |
| slug | VARCHAR(60) | NOT NULL, INDEX | Đường dẫn thân thiện cho trang Hashtag |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'ACTIVE', INDEX | Trạng thái kiểm duyệt: ACTIVE (hoạt động), MUTED (tạm ẩn khỏi xu hướng), BLOCKED (chặn) |
| is_featured | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Cờ ghim làm chủ đề nổi bật bởi quản trị viên |
| moderation_reason | VARCHAR(500) | nullable | Lý do kiểm duyệt Hashtag |
| moderated_by_id | UUID | nullable | Mã quản trị viên thực hiện kiểm duyệt |
| moderated_at | TIMESTAMPTZ | nullable | Thời điểm kiểm duyệt Hashtag |

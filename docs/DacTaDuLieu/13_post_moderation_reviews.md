### 1.1.13. post_moderation_reviews

**Mục đích:** Lưu trữ hàng đợi các bài viết (tạo mới, chỉnh sửa hoặc chia sẻ) bị AI kiểm duyệt tự động chặn lại và được tác giả gửi yêu cầu kiểm duyệt thủ công tới quản trị viên.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của yêu cầu kiểm duyệt thủ công |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với status, authorId) | Thời điểm tác giả gửi yêu cầu kiểm duyệt |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật yêu cầu gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| actionType | VARCHAR(16) | NOT NULL, DEFAULT 'CREATE' | Hành động gốc: CREATE (đăng mới), UPDATE (sửa), SHARE (chia sẻ) |
| targetPostId | UUID | FK -> posts(id), nullable, INDEX | Mã bài viết đích nếu hành động là chỉnh sửa hoặc chia sẻ |
| publishedPostId | UUID | FK -> posts(id), nullable | Mã bài viết đã được xuất bản sau khi quản trị viên phê duyệt |
| authorId | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng là tác giả bài viết |
| content | TEXT | NOT NULL, DEFAULT '' | Nội dung văn bản của bài viết chờ duyệt |
| visibility | VARCHAR(16) | NOT NULL, DEFAULT 'PUBLIC' | Chế độ hiển thị mong muốn: PUBLIC, FRIENDS, PRIVATE |
| media | JSONB | NOT NULL, DEFAULT '[]' | Mảng phương tiện đính kèm bài viết chờ duyệt |
| taggedUserIds | JSONB | nullable | Danh sách mã người dùng được gắn thẻ |
| mentions | JSONB | nullable | Danh sách vị trí nhắc tên (@mention) trong bài viết |
| authorNote | TEXT | nullable | Ghi chú giải trình thêm của tác giả |
| aiSeverity | VARCHAR(16) | NOT NULL, DEFAULT 'MEDIUM' | Mức độ nghiêm trọng do AI đánh giá: LOW, MEDIUM, HIGH |
| aiCategories | JSONB | NOT NULL, DEFAULT '[]' | Danh sách nhóm vi phạm do AI phát hiện |
| aiSummary | VARCHAR(300) | NOT NULL | Tóm tắt ngắn lý do AI gắn cờ |
| aiExplanation | TEXT | NOT NULL | Giải thích chi tiết từ bộ kiểm duyệt AI |
| aiModel | VARCHAR(80) | nullable | Tên mô hình AI đã thực hiện đánh giá |
| isTechnicalFallback | BOOLEAN | NOT NULL, DEFAULT false | Cờ đánh dấu yêu cầu phát sinh do dịch vụ AI tạm gián đoạn |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'PENDING', INDEX | Trạng thái xử lý: PENDING (chờ duyệt), APPROVED (đã duyệt), REJECTED (từ chối) |
| reviewedById | UUID | FK -> users(id), nullable | Mã quản trị viên thực hiện duyệt |
| reviewedAt | TIMESTAMPTZ | nullable | Thời điểm quản trị viên ra quyết định |
| adminNote | TEXT | nullable | Ghi chú phản hồi của quản trị viên |

### 1.1.7. post_comments

**Mục đích:** Lưu trữ bình luận và câu trả lời bình luận lồng nhau trên các bài viết, hỗ trợ nội dung văn bản kèm một tệp phương tiện tùy chọn.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bình luận |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm đăng bình luận |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm chỉnh sửa bình luận gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bình luận |
| postId | UUID | FK -> posts(id), NOT NULL, INDEX | Mã bài viết chứa bình luận |
| authorId | UUID | FK -> users(id), NOT NULL | Mã người dùng là tác giả bình luận |
| parentId | UUID | nullable, INDEX | Mã bình luận cha nếu đây là bình luận trả lời |
| content | TEXT | NOT NULL | Nội dung văn bản của bình luận |
| media | JSONB | nullable | Thông tin tệp phương tiện đính kèm bình luận (nếu có) |
| reactionsCount | INT | NOT NULL, DEFAULT 0 | Tổng số lượt bày tỏ cảm xúc trên bình luận |

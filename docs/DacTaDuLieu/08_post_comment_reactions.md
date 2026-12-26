### 1.1.8. post_comment_reactions

**Mục đích:** Lưu trữ cảm xúc mà từng người dùng bày tỏ cho mỗi bình luận bài viết.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cảm xúc bình luận |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với commentId, type) | Thời điểm thả cảm xúc |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm thay đổi loại cảm xúc gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| commentId | UUID | FK -> post_comments(id), NOT NULL, UNIQUE (với userId) | Mã bình luận được thả cảm xúc |
| userId | UUID | FK -> users(id), NOT NULL, UNIQUE (với commentId) | Mã người dùng thả cảm xúc |
| type | ENUM | NOT NULL, DEFAULT 'LIKE' | Loại cảm xúc: LIKE, LOVE, HAHA, WOW, SAD, ANGRY |

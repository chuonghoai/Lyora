### 1.1.6. post_reactions

**Mục đích:** Lưu trữ cảm xúc mà từng người dùng bày tỏ cho mỗi bài viết (mỗi cặp người dùng – bài viết tối đa một cảm xúc).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cảm xúc bài viết |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm người dùng thả cảm xúc |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm đổi loại cảm xúc gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| postId | UUID | FK -> posts(id), NOT NULL, UNIQUE (với userId) | Mã bài viết được thả cảm xúc |
| userId | UUID | FK -> users(id), NOT NULL, UNIQUE (với postId) | Mã người dùng bày tỏ cảm xúc |
| type | ENUM | NOT NULL, DEFAULT 'LIKE' | Loại cảm xúc: LIKE, LOVE, HAHA, WOW, SAD, ANGRY |

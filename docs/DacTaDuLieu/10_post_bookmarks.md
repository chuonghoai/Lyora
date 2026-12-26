### 1.1.10. post_bookmarks

**Mục đích:** Lưu trữ danh sách các bài viết mà người dùng đã đánh dấu lưu (bookmark). Khi bỏ lưu, bản ghi sẽ bị xóa.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi lưu bài viết |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với userId) | Thời điểm người dùng lưu bài viết |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| userId | UUID | FK -> users(id), NOT NULL, UNIQUE (với postId) | Mã người dùng lưu bài viết |
| postId | UUID | FK -> posts(id), NOT NULL, UNIQUE (với userId), INDEX | Mã bài viết được lưu |

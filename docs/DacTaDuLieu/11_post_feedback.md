### 1.1.11. post_feedback

**Mục đích:** Lưu trữ phản hồi ẩn bài viết của người xem trên bảng tin cá nhân, phục vụ lọc bài không muốn thấy và điều chỉnh xếp hạng bảng tin đề xuất.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi phản hồi bài viết |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm người dùng thao tác ẩn bài viết |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| userId | UUID | FK -> users(id), NOT NULL, UNIQUE (với postId, type), INDEX | Mã người dùng gửi phản hồi |
| postId | UUID | FK -> posts(id), NOT NULL, UNIQUE (với userId, type) | Mã bài viết được ẩn khỏi bảng tin |
| type | ENUM | NOT NULL, DEFAULT 'HIDE', UNIQUE (với userId, postId) | Loại phản hồi: HIDE (ẩn bài viết khỏi bảng tin) |

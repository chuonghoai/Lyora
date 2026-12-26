### 1.1.9. post_shares

**Mục đích:** Lưu trữ lịch sử các lượt chia sẻ bài viết (đăng lại lên bảng tin hoặc chia sẻ liên kết).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của lượt chia sẻ |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm chia sẻ bài viết |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật bản ghi gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| postId | UUID | FK -> posts(id), NOT NULL, INDEX | Mã bài viết gốc được chia sẻ |
| userId | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng thực hiện chia sẻ |
| shareMode | ENUM | NOT NULL, DEFAULT 'LINK' | Hình thức chia sẻ: FEED (đăng lại lên bảng tin), LINK (chia sẻ liên kết) |
| sharedPostCopyId | UUID | nullable | Mã bản sao bài viết mới được tạo khi chia sẻ kiểu FEED |

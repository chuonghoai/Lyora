### 1.1.12. post_appeals

**Mục đích:** Lưu trữ các khiếu nại do tác giả gửi lên khi bài viết bị quản trị viên ẩn, cùng kết quả xử lý và minh chứng phản hồi từ ban quản trị.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của đơn khiếu nại bài viết |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tác giả gửi khiếu nại |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật trạng thái khiếu nại gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| postId | UUID | FK -> posts(id), NOT NULL, INDEX | Mã bài viết bị ẩn đang được khiếu nại |
| appellantId | UUID | FK -> users(id), NOT NULL, INDEX | Mã tác giả gửi khiếu nại |
| reasonCategory | VARCHAR(120) | NOT NULL | Nhóm lý do khiếu nại |
| reasonDetail | TEXT | NOT NULL | Nội dung giải trình chi tiết của tác giả |
| status | VARCHAR(24) | NOT NULL, DEFAULT 'PENDING', INDEX | Trạng thái khiếu nại: PENDING (chờ xử lý), RESTORED (đã khôi phục bài), REJECTED (từ chối) |
| adminEvidence | TEXT | nullable | Minh chứng hoặc lý do phản hồi của quản trị viên |
| resolvedById | UUID | FK -> users(id), nullable | Mã quản trị viên xử lý khiếu nại |
| resolvedAt | TIMESTAMPTZ | nullable | Thời điểm hoàn tất xử lý khiếu nại |

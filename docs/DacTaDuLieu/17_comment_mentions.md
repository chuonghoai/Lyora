### 1.1.17. comment_mentions

**Mục đích:** Lưu trữ thông tin các lượt nhắc tên (@mention) người dùng bên trong bình luận bài viết.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của lượt nhắc tên trong bình luận |
| comment_id | UUID | FK -> post_comments(id), NOT NULL, INDEX | Mã bình luận chứa lượt nhắc tên |
| mentioned_user_id | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng được nhắc tên |
| display_name | VARCHAR(150) | NOT NULL | Tên hiển thị tại thời điểm nhắc tên |
| offset | INT | NOT NULL | Vị trí ký tự bắt đầu của thẻ @mention trong bình luận |
| length | INT | NOT NULL | Độ dài ký tự của thẻ @mention |
| created_at | TIMESTAMPTZ | NOT NULL | Thời điểm tạo lượt nhắc tên |

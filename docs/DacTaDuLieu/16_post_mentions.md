### 1.1.16. post_mentions

**Mục đích:** Lưu trữ thông tin các lượt nhắc tên (@mention) người dùng bên trong nội dung bài viết, kèm vị trí ký tự để hiển thị liên kết chính xác trên giao diện.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của lượt nhắc tên |
| post_id | UUID | FK -> posts(id), NOT NULL, INDEX | Mã bài viết chứa lượt nhắc tên |
| mentioned_user_id | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng được nhắc tên |
| display_name | VARCHAR(150) | NOT NULL | Tên hiển thị tại thời điểm nhắc tên |
| offset | INT | NOT NULL | Vị trí ký tự bắt đầu của thẻ @mention trong nội dung |
| length | INT | NOT NULL | Độ dài ký tự của thẻ @mention |
| created_at | TIMESTAMPTZ | NOT NULL | Thời điểm tạo lượt nhắc tên |

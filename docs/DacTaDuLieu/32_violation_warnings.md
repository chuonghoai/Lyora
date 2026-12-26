### 1.1.32. violation_warnings

**Mục đích:** Lưu trữ lịch sử các cảnh cáo vi phạm gửi tới người dùng sau khi quản trị viên xử lý báo cáo (cảnh cáo, ẩn bài, gỡ bài hoặc khóa tài khoản). Chỉ chính người nhận mới xem được.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cảnh cáo |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với userId) | Thời điểm ban hành cảnh cáo |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật cảnh cáo gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm cảnh cáo |
| userId | UUID | FK -> users(id), NOT NULL, INDEX (với createdAt) | Mã người dùng nhận cảnh cáo vi phạm |
| targetType | VARCHAR(16) | NOT NULL | Đối tượng liên quan: POST (bài viết), USER (tài khoản) |
| postId | UUID | nullable, INDEX | Mã bài viết bị xử lý (không gắn khóa ngoại để giữ lịch sử khi bài đã xóa; null nếu cảnh cáo tài khoản) |
| postExcerpt | TEXT | nullable | Trích đoạn nội dung bài viết tại thời điểm xử lý |
| action | VARCHAR(16) | NOT NULL | Biện pháp xử lý: NONE, WARN, HIDE_POST, REMOVE_POST, LOCK_USER |
| accountLocked | BOOLEAN | NOT NULL, DEFAULT false | Cờ đánh dấu tài khoản có bị khóa kèm theo quyết định xử lý hay không |
| reasons | VARCHAR[] | NOT NULL, DEFAULT '{}' | Danh sách lý do vi phạm đã được tổng hợp |
| note | TEXT | NOT NULL | Lời nhắc / giải thích từ quản trị viên gửi tới người dùng |
| issuedById | UUID | nullable | Mã quản trị viên ban hành cảnh cáo |
| readAt | TIMESTAMPTZ | nullable | Thời điểm người dùng đã đọc cảnh cáo (null nếu chưa đọc) |

### 1.1.2. friendships

**Mục đích:** Lưu trữ quan hệ kết bạn và lời mời kết bạn giữa hai tài khoản người dùng trong hệ thống.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi quan hệ bạn bè |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tạo lời mời hoặc thiết lập quan hệ bạn bè |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật trạng thái gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| user_id | UUID | FK -> users(id), NOT NULL, INDEX (với status), CHECK (user_id != friend_id) | Mã người dùng gửi lời mời / phía thứ nhất của quan hệ |
| friend_id | UUID | FK -> users(id), NOT NULL, INDEX (với status), CHECK (user_id != friend_id) | Mã người dùng nhận lời mời / phía thứ hai của quan hệ |
| status | ENUM | NOT NULL, DEFAULT 'ACCEPTED' | Trạng thái kết bạn (ví dụ PENDING, ACCEPTED) |

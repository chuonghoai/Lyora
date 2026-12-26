### 1.1.1. User

**Mục đích:** Lưu trữ thông tin tất cả tài khoản trong hệ thống (cả admin lẫn người dùng thường). Đây là bảng trung tâm, hầu hết các bảng khác đều liên kết tới đây.

| **Tên cột**   | **Kiểu dữ liệu** | **Ràng buộc**                | **Giải thích**                                                                        |
| ------------- | ---------------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| id            | BIGINT           | PK, NOT NULL, AUTO_INCREMENT | Định danh duy nhất của mỗi tài khoản. Hệ thống tự tăng, không cần nhập tay            |
| created_at    | TIMESTAMP        | NOT NULL                     | Thời điểm tài khoản được tạo. Dùng để thống kê user mới                               |
| updated_at    | TIMESTAMP        | NOT NULL                     | Thời điểm thông tin tài khoản được cập nhật gần nhất                                  |
| full_name     | VARCHAR          | nullable                     | Họ và tên đầy đủ của người dùng                                                       |
| email         | VARCHAR          | nullable                     | Địa chỉ email, dùng để đăng nhập và liên lạc                                          |
| password      | VARCHAR          | nullable                     | Mật khẩu đã được mã hóa bằng BCrypt. Null nếu đăng nhập Google                        |
| phone         | VARCHAR          | nullable                     | Số điện thoại của người dùng                                                          |
| date_of_birth | DATE             | nullable                     | Ngày sinh (chỉ lưu ngày, không lưu giờ phút giây)                                     |
| gender        | ENUM             | nullable                     | Giới tính. Giá trị hợp lệ giới hạn bởi Enum                                           |
| avatar_url    | TEXT             | nullable                     | Đường dẫn URL tới ảnh đại diện. Dùng TEXT vì URL có thể rất dài                       |
| status        | ENUM             | nullable                     | Trạng thái tài khoản: ACTIVE (hoạt động), INACTIVE (chưa kích hoạt), BANNED (bị khóa) |
| role          | ENUM             | nullable                     | Phân quyền: USER (người dùng thường), ADMIN (quản trị viên)                           |
| provider      | ENUM             | nullable                     | Phương thức đăng nhập: LOCAL (email/mật khẩu), GOOGLE (đăng nhập qua Google)          |

### 1.1.2. Movie

**Mục đích:** Lưu trữ thông tin metadata của từng bộ phim. Không chứa video trực tiếp video được tổ chức qua bảng Season và Episode.

| **Tên cột**  | **Kiểu dữ liệu** | **Ràng buộc**                | **Giải thích**                                                   |
| ------------ | ---------------- | ---------------------------- | ---------------------------------------------------------------- |
| id           | BIGINT           | PK, NOT NULL, AUTO_INCREMENT | Định danh duy nhất của từng bộ phim                              |
| created_at   | TIMESTAMP        | NOT NULL                     | Ngày phim được thêm vào hệ thống                                 |
| updated_at   | TIMESTAMP        | NOT NULL                     | Ngày thông tin phim được cập nhật gần nhất                       |
| title        | VARCHAR          | nullable                     | Tên phim (vd: "Avengers: Endgame")                               |
| post_url     | VARCHAR          | nullable                     | URL ảnh poster - ảnh thumbnail nhỏ hiển thị trong danh sách phim |
| banner_url   | VARCHAR          | nullable                     | URL ảnh banner - ảnh lớn làm nền trang chi tiết phim             |
| description  | TEXT             | nullable                     | Nội dung tóm tắt cốt truyện. Dùng TEXT vì mô tả có thể rất dài   |
| release_year | INT              | nullable                     | Năm phát hành phim (vd: 2019)                                    |
| rating       | DOUBLE           | nullable                     | Điểm đánh giá trung bình, thang 0.0 đến 10.0                     |
| movie_type   | VARCHAR          | nullable                     | Phân loại: "SERIES" (phim bộ, nhiều tập) hoặc "SINGLE" (phim lẻ) |
| view_count   | BIGINT           | nullable                     | Tổng số lượt xem tích lũy của bộ phim                            |
| favorites    | BIGINT           | nullable                     | Tổng số lượt người dùng thêm vào danh sách yêu thích             |
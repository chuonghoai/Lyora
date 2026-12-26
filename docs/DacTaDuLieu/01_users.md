### 1.1.1. users

**Mục đích:** Lưu trữ thông tin tất cả tài khoản trong hệ thống Lyora (bao gồm Người dùng, Quản trị viên và Quản trị cấp cao), thông tin hồ sơ cá nhân, trạng thái khóa, đánh dấu vi phạm ảnh hồ sơ, tín hiệu vị trí gần đúng và nhãn sở thích AI phục vụ gợi ý bạn bè. Đây là bảng trung tâm mà hầu hết các bảng khác liên kết tới.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của mỗi tài khoản |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm tài khoản được tạo |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm thông tin tài khoản được cập nhật gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm tài khoản (null nếu chưa bị xóa) |
| email | VARCHAR(255) | UNIQUE, NOT NULL | Địa chỉ email duy nhất dùng để đăng nhập và nhận OTP |
| passwordHash | VARCHAR(255) | NOT NULL | Mật khẩu đã được mã hóa băm an toàn (ẩn khỏi truy vấn mặc định) |
| fullName | VARCHAR(150) | NOT NULL | Họ và tên hiển thị của người dùng |
| phoneNumber | VARCHAR(20) | nullable | Số điện thoại liên hệ của người dùng |
| bio | VARCHAR(300) | nullable | Đoạn giới thiệu ngắn trên trang cá nhân |
| location | VARCHAR(120) | nullable | Nơi ở hiện tại hiển thị trên hồ sơ |
| avatarUrl | VARCHAR(500) | nullable | Đường dẫn URL tới ảnh đại diện |
| coverUrl | VARCHAR(500) | nullable | Đường dẫn URL tới ảnh bìa hồ sơ |
| hometown | VARCHAR(120) | nullable | Quê quán của người dùng |
| workplace | VARCHAR(120) | nullable | Nơi làm việc hiện tại |
| education | VARCHAR(120) | nullable | Thông tin học vấn / trường học |
| website | VARCHAR(200) | nullable | Đường dẫn website hoặc trang cá nhân bên ngoài |
| role | ENUM | NOT NULL, DEFAULT 'CLIENT', INDEX | Vai trò phân quyền: CLIENT (người dùng), ADMIN (quản trị viên), SUPER_ADMIN (quản trị cấp cao) |
| isActive | BOOLEAN | NOT NULL, DEFAULT true | Trạng thái hoạt động của tài khoản (false nếu đang bị khóa) |
| isOnline | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Trạng thái trực tuyến hiện tại của người dùng |
| lockReason | VARCHAR(500) | nullable | Lý do tài khoản bị quản trị viên khóa |
| lockedAt | TIMESTAMPTZ | nullable | Thời điểm tài khoản bị khóa |
| avatarViolationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm ảnh đại diện |
| avatarViolationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm ảnh đại diện |
| avatarViolationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm ảnh đại diện |
| avatarViolationEvidenceUrl | VARCHAR(500) | nullable | URL ảnh minh chứng ảnh đại diện bị đánh dấu vi phạm |
| coverViolationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm ảnh bìa |
| coverViolationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm ảnh bìa |
| coverViolationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm ảnh bìa |
| coverViolationEvidenceUrl | VARCHAR(500) | nullable | URL ảnh minh chứng ảnh bìa bị đánh dấu vi phạm |
| geo_lat | DOUBLE PRECISION | nullable | Vĩ độ làm tròn gần đúng ~1 km (ẩn khỏi truy vấn mặc định, người dùng tự nguyện bật) |
| geo_lng | DOUBLE PRECISION | nullable | Kinh độ làm tròn gần đúng ~1 km (ẩn khỏi truy vấn mặc định, người dùng tự nguyện bật) |
| geo_city_slug | VARCHAR(80) | nullable, INDEX | Mã định danh tỉnh/thành phố chuẩn hóa từ vị trí |
| geo_updated_at | TIMESTAMPTZ | nullable | Thời điểm cập nhật vị trí gần đúng gần nhất |
| is_nearby_discoverable | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Cờ cho phép hiển thị trong gợi ý bạn bè quanh đây |
| profile_interest_topics | TEXT[] | NOT NULL, DEFAULT '{}' | Danh sách chủ đề sở thích do AI trích xuất từ hồ sơ |
| profile_org_tags | TEXT[] | NOT NULL, DEFAULT '{}' | Danh sách thẻ trường học/tổ chức/nơi làm việc do AI chuẩn hóa |
| profile_interest_status | ENUM | NOT NULL, DEFAULT 'PENDING', INDEX | Trạng thái gắn nhãn hồ sơ AI: PENDING, DONE, SKIPPED, FAILED |
| profile_interest_hash | VARCHAR(64) | nullable | Mã băm nội dung hồ sơ lúc gắn nhãn để tránh gọi AI lặp lại |
| profile_interest_attempts | INT | NOT NULL, DEFAULT 0 | Số lần đã thử gắn nhãn hồ sơ bằng AI |

### 1.1.38. platform_activity_hourly

**Mục đích:** Lưu trữ số liệu thống kê hoạt động nền tảng được tổng hợp theo từng khung giờ của mỗi ngày (người dùng hoạt động đồng thời cao nhất, số kết nối, số yêu cầu, sự kiện thời gian thực...) phục vụ biểu đồ phân tích quản trị.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi thống kê giờ |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm khởi tạo bản ghi |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật số liệu gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| date_key | VARCHAR(10) | NOT NULL, INDEX, UNIQUE (với hour) | Khóa ngày theo định dạng YYYY-MM-DD |
| hour | SMALLINT | NOT NULL, UNIQUE (với date_key) | Khung giờ trong ngày (0 đến 23) |
| peak_concurrent_users | INT | NOT NULL, DEFAULT 0 | Số người dùng trực tuyến đồng thời cao nhất trong giờ |
| peak_concurrent_connections | INT | NOT NULL, DEFAULT 0 | Số kết nối thời gian thực đồng thời cao nhất trong giờ |
| total_requests | INT | NOT NULL, DEFAULT 0 | Tổng số yêu cầu gửi tới hệ thống trong giờ |
| realtime_events | INT | NOT NULL, DEFAULT 0 | Tổng số sự kiện thời gian thực đã xử lý trong giờ |
| unique_active_users | INT | NOT NULL, DEFAULT 0 | Số người dùng duy nhất có hoạt động trong giờ |

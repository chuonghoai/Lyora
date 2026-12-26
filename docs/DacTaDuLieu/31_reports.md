### 1.1.31. reports

**Mục đích:** Lưu trữ các lượt báo cáo vi phạm do người dùng gửi đối với bài viết hoặc tài khoản người dùng khác, cùng trạng thái và quyết định xử lý của quản trị viên.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của lượt báo cáo |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với status) | Thời điểm người dùng gửi báo cáo |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật báo cáo gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm báo cáo |
| reporterId | UUID | FK -> users(id), NOT NULL, INDEX, UNIQUE (với targetType, targetId khi đang PENDING) | Mã người dùng gửi báo cáo |
| targetType | VARCHAR(16) | NOT NULL, INDEX (với targetId, status) | Loại đối tượng bị báo cáo: POST (bài viết), USER (tài khoản) |
| targetId | UUID | NOT NULL, INDEX (với targetType, status) | Mã bài viết hoặc tài khoản bị báo cáo |
| targetOwnerId | UUID | FK -> users(id), NOT NULL, INDEX | Mã chủ sở hữu của bài viết (hoặc chính tài khoản bị báo cáo) |
| reason | VARCHAR(40) | NOT NULL | Lý do báo cáo: SPAM, HARASSMENT, HATE_SPEECH, VIOLENCE, ADULT_CONTENT, SCAM, MISINFORMATION, IMPERSONATION, INTELLECTUAL_PROPERTY, OTHER |
| description | TEXT | nullable | Mô tả chi tiết do người báo cáo cung cấp |
| status | VARCHAR(16) | NOT NULL, DEFAULT 'PENDING', INDEX | Trạng thái xử lý: PENDING (chờ xử lý), RESOLVED (đã xử lý), DISMISSED (bác bỏ) |
| action | VARCHAR(16) | nullable | Biện pháp áp dụng: NONE, WARN, HIDE_POST, REMOVE_POST, LOCK_USER |
| ownerLocked | BOOLEAN | NOT NULL, DEFAULT false | Cờ ghi nhận quản trị viên có khóa luôn tài khoản tác giả khi xử lý báo cáo bài viết hay không |
| resolutionNote | TEXT | nullable | Ghi chú kết luận xử lý của quản trị viên |
| resolvedById | UUID | FK -> users(id), nullable | Mã quản trị viên giải quyết báo cáo |
| resolvedAt | TIMESTAMPTZ | nullable | Thời điểm hoàn tất xử lý báo cáo |

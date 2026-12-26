### 1.1.18. groups

**Mục đích:** Lưu trữ thông tin các hội nhóm cộng đồng, chính sách gia nhập/duyệt bài, nội quy, câu hỏi đầu vào, số liệu thành viên/bài viết và trạng thái kiểm duyệt/vi phạm của hội nhóm (bao gồm ảnh đại diện và ảnh bìa nhóm).

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của hội nhóm |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX | Thời điểm tạo hội nhóm |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật thông tin hội nhóm gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm / giải tán hội nhóm |
| name | VARCHAR(120) | NOT NULL, INDEX | Tên hiển thị của hội nhóm |
| description | TEXT | NOT NULL, DEFAULT '' | Mô tả mục đích và nội dung hoạt động của nhóm |
| avatarUrl | VARCHAR(500) | nullable | Đường dẫn URL ảnh đại diện của nhóm |
| coverUrl | VARCHAR(500) | nullable | Đường dẫn URL ảnh bìa của nhóm |
| privacy | ENUM | NOT NULL, DEFAULT 'PUBLIC', INDEX | Quyền riêng tư: PUBLIC (công khai), PRIVATE (riêng tư) |
| joinPolicy | ENUM | NOT NULL, DEFAULT 'OPEN' | Chính sách tham gia: OPEN (mở), APPROVAL_REQUIRED (cần duyệt), QUESTIONS_REQUIRED (trả lời câu hỏi) |
| requirePostApproval | BOOLEAN | NOT NULL, DEFAULT false | Cờ yêu cầu ban quản trị nhóm duyệt bài trước khi đăng |
| joinQuestions | JSONB | NOT NULL, DEFAULT '[]' | Danh sách câu hỏi đầu vào khi xin gia nhập nhóm |
| rules | JSONB | NOT NULL, DEFAULT '[]' | Danh sách nội quy của hội nhóm |
| creatorId | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng tạo hội nhóm |
| membersCount | INT | NOT NULL, DEFAULT 1 | Tổng số thành viên hiện có của nhóm |
| postsCount | INT | NOT NULL, DEFAULT 0 | Tổng số bài viết đã duyệt trong nhóm |
| isLocked | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Cờ tạm khóa hội nhóm bởi quản trị viên hệ thống |
| lockedReason | VARCHAR(500) | nullable | Lý do hội nhóm bị tạm khóa |
| lockedAt | TIMESTAMPTZ | nullable | Thời điểm tạm khóa hội nhóm |
| lockedById | UUID | nullable | Mã quản trị viên thực hiện khóa nhóm |
| isViolationFlagged | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Cờ đánh dấu vi phạm chung của hội nhóm |
| violationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm hội nhóm |
| violationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm hội nhóm |
| violationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm |
| avatarViolationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm ảnh đại diện nhóm |
| avatarViolationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm ảnh đại diện nhóm |
| avatarViolationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm ảnh đại diện nhóm |
| avatarViolationEvidenceUrl | VARCHAR(500) | nullable | URL ảnh minh chứng ảnh đại diện nhóm vi phạm |
| coverViolationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm ảnh bìa nhóm |
| coverViolationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm ảnh bìa nhóm |
| coverViolationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm ảnh bìa nhóm |
| coverViolationEvidenceUrl | VARCHAR(500) | nullable | URL ảnh minh chứng ảnh bìa nhóm vi phạm |

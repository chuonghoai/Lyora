### 1.1.5. posts

**Mục đích:** Lưu trữ toàn bộ bài viết trên bảng tin, trang cá nhân và trong hội nhóm cộng đồng, bao gồm nội dung đa phương tiện, số liệu tương tác tổng hợp, trạng thái kiểm duyệt của quản trị viên, chủ đề AI phục vụ xếp hạng đề xuất và thông tin duyệt/ghim bài trong nhóm.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bài viết |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX | Thời điểm đăng bài viết |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm chỉnh sửa bài viết gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bài viết |
| authorId | UUID | FK -> users(id), NOT NULL, INDEX | Mã người dùng là tác giả bài viết |
| content | TEXT | NOT NULL, DEFAULT '' | Nội dung văn bản của bài viết |
| visibility | ENUM | NOT NULL, DEFAULT 'PUBLIC', INDEX | Chế độ hiển thị: PUBLIC (công khai), FRIENDS (bạn bè), PRIVATE (chỉ mình tôi) |
| media | JSONB | NOT NULL, DEFAULT '[]' | Mảng đối tượng phương tiện đính kèm (ảnh, video, âm thanh) |
| taggedUserIds | JSONB | nullable | Danh sách mã người dùng được gắn thẻ trong bài viết |
| sharedPostId | UUID | nullable, INDEX | Mã bài viết gốc nếu đây là bài viết được chia sẻ lại |
| reactionsCount | INT | NOT NULL, DEFAULT 0 | Tổng số lượt bày tỏ cảm xúc tích lũy |
| commentsCount | INT | NOT NULL, DEFAULT 0 | Tổng số bình luận tích lũy |
| sharesCount | INT | NOT NULL, DEFAULT 0 | Tổng số lượt chia sẻ tích lũy |
| moderationStatus | ENUM | NOT NULL, DEFAULT 'ACTIVE', INDEX | Trạng thái kiểm duyệt: ACTIVE (hiển thị), HIDDEN (bị quản trị viên ẩn) |
| moderationReason | VARCHAR(500) | nullable | Lý do quản trị viên ẩn bài viết |
| moderatedAt | TIMESTAMPTZ | nullable | Thời điểm bài viết bị kiểm duyệt ẩn |
| moderatedById | UUID | nullable | Mã quản trị viên thực hiện kiểm duyệt ẩn |
| isViolationFlagged | BOOLEAN | NOT NULL, DEFAULT false, INDEX | Cờ đánh dấu bài viết vi phạm tiêu chuẩn cộng đồng |
| violationReason | VARCHAR(500) | nullable | Lý do đánh dấu vi phạm bài viết |
| violationFlaggedAt | TIMESTAMPTZ | nullable | Thời điểm đánh dấu vi phạm |
| violationFlaggedById | UUID | nullable | Mã quản trị viên đánh dấu vi phạm |
| topics | TEXT[] | NOT NULL, DEFAULT '{}' | Danh sách tối đa 3 chủ đề do AI tự động gắn |
| topicsStatus | ENUM | NOT NULL, DEFAULT 'PENDING', INDEX | Trạng thái gắn chủ đề AI: PENDING, DONE, SKIPPED, FAILED |
| topicsAttempts | INT | NOT NULL, DEFAULT 0 | Số lần đã thử gắn chủ đề bằng AI |
| contentHash | VARCHAR(64) | nullable | Mã băm nội dung tại lần gắn chủ đề gần nhất để tránh gọi AI lặp |
| groupId | UUID | nullable, INDEX | Mã hội nhóm nếu bài viết được đăng trong nhóm cộng đồng |
| groupApprovalStatus | ENUM | nullable | Trạng thái duyệt bài trong nhóm: PENDING, APPROVED, REJECTED |
| groupRejectionReason | VARCHAR(500) | nullable | Lý do ban quản trị nhóm từ chối bài viết |
| groupReviewedById | UUID | nullable | Mã trưởng nhóm / quản trị nhóm duyệt hoặc từ chối bài |
| groupReviewedAt | TIMESTAMPTZ | nullable | Thời điểm duyệt hoặc từ chối bài trong nhóm |
| groupPinnedAt | TIMESTAMPTZ | nullable | Thời điểm bài viết được ghim lên đầu hội nhóm (null nếu không ghim) |

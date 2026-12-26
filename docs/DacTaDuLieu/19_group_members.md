### 1.1.19. group_members

**Mục đích:** Lưu trữ danh sách thành viên, yêu cầu gia nhập, lời mời tham gia và vai trò quản trị bên trong từng hội nhóm cộng đồng.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi thành viên nhóm |
| createdAt | TIMESTAMPTZ | NOT NULL, INDEX (với groupId, status) | Thời điểm tạo yêu cầu, lời mời hoặc tham gia |
| updatedAt | TIMESTAMPTZ | NOT NULL | Thời điểm cập nhật trạng thái/vai trò gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm bản ghi |
| groupId | UUID | FK -> groups(id), NOT NULL, INDEX | Mã hội nhóm cộng đồng |
| userId | UUID | FK -> users(id), NOT NULL, INDEX (với status) | Mã người dùng |
| role | ENUM | NOT NULL, DEFAULT 'MEMBER' | Vai trò trong nhóm: OWNER (trưởng nhóm), ADMIN (quản trị nhóm), MEMBER (thành viên) |
| status | ENUM | NOT NULL, DEFAULT 'APPROVED', INDEX | Trạng thái tham gia: PENDING (chờ duyệt), APPROVED (đã duyệt), INVITED (được mời) |
| joinAnswers | JSONB | nullable | Câu trả lời đầu vào khi người dùng xin gia nhập nhóm |
| invitedById | UUID | nullable | Mã bạn bè gửi lời mời tham gia nhóm (nếu có) |
| reviewedById | UUID | nullable | Mã trưởng nhóm / quản trị nhóm duyệt yêu cầu |
| reviewedAt | TIMESTAMPTZ | nullable | Thời điểm phê duyệt yêu cầu gia nhập |
| joinedAt | TIMESTAMPTZ | nullable | Thời điểm chính thức trở thành thành viên nhóm |

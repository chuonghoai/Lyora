### 1.1.24. message_reactions

**Mục đích:** Lưu trữ cảm xúc mà người dùng thả trên từng tin nhắn trong cuộc hội thoại.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của bản ghi cảm xúc tin nhắn |
| createdAt | TIMESTAMPTZ | NOT NULL | Thời điểm thả cảm xúc lần đầu |
| updatedAt | TIMESTAMPTZ | NOT NULL, INDEX (với message_id) | Thời điểm cập nhật cảm xúc gần nhất |
| deletedAt | TIMESTAMPTZ | nullable | Thời điểm xóa mềm / gỡ cảm xúc |
| message_id | UUID | FK -> messages(id), NOT NULL, UNIQUE (với user_id, type) | Mã tin nhắn được thả cảm xúc |
| user_id | UUID | FK -> users(id), NOT NULL, UNIQUE (với message_id, type) | Mã người dùng thả cảm xúc |
| type | VARCHAR(16) | NOT NULL, UNIQUE (với message_id, user_id) | Loại cảm xúc: LIKE, LOVE, HAHA, WOW, SAD, ANGRY |
| count | INT | NOT NULL, DEFAULT 1 | Số lần thả cùng loại cảm xúc này của người dùng trên tin nhắn |

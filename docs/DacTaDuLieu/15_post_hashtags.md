### 1.1.15. post_hashtags

**Mục đích:** Bảng liên kết nhiều–nhiều giữa bài viết và các thẻ Hashtag được gắn trong bài viết.

| **Tên cột** | **Kiểu dữ liệu** | **Ràng buộc** | **Giải thích** |
| :--- | :--- | :--- | :--- |
| id | UUID | PK, NOT NULL | Định danh duy nhất của liên kết bài viết – Hashtag |
| post_id | UUID | FK -> posts(id), NOT NULL, UNIQUE (với hashtag_id) | Mã bài viết gắn thẻ Hashtag |
| hashtag_id | UUID | FK -> hashtags(id), NOT NULL, UNIQUE (với post_id), INDEX (với created_at) | Mã Hashtag được gắn vào bài viết |
| created_at | TIMESTAMPTZ | NOT NULL, INDEX (với hashtag_id) | Thời điểm gắn Hashtag vào bài viết |

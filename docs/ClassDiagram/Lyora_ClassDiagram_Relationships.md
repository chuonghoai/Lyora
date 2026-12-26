# Tài liệu Mô tả Mối quan hệ Các Bảng — Sơ đồ Lớp Hệ thống Lyora

Tài liệu này đi kèm với file sơ đồ lớp [Lyora_ClassDiagram.drawio](file:///D:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/docs/ClassDiagram/Lyora_ClassDiagram.drawio), ghi chú đầy đủ **39 thực thể (bảng PostgreSQL)**, **20 Enumeration** và **toàn bộ mối quan hệ** được trích xuất trực tiếp từ mã nguồn TypeORM của `lyora_backend`.

---

## 1. Quy ước biểu diễn (Tuân thủ `ClassDiagram_template.drawio`)

- **Bảng / Thực thể (`Class`):** Hình chữ nhật 3 phần dạng `swimlane` (`Tên Class` | danh sách thuộc tính `- ten: Kieu` | `+ [getter/setter method]`), nền trắng `#FFFFFF`, viền và chữ đen `#000000`.
- **Enum (`<<enumeration>>`):** Hộp riêng gồm tiêu đề `<<enumeration>> EnumName`, đường kẻ ngang và danh sách giá trị hợp lệ, nối tới bảng sử dụng bằng **đường nét đứt không mũi tên** (`dashed=1`, `endArrow=none`).
- **Quan hệ giữa các bảng:** **Đường liền vuông góc không mũi tên** (`orthogonalEdgeStyle`, `endArrow=none`, `startArrow=none`), có nhãn bản số tách rời đặt gần hai đầu đường nối (`1`, `0..1`, `0..*`, `1..*`).
- **Màu sắc:** Thuần **đen trắng** (`#000000` và `#FFFFFF`).
- **Cột khóa ngoại (FK):** Các cột khóa ngoại đơn thuần (như `userId`, `postId`, `groupId`, ...) được biểu diễn bằng đường nối quan hệ thay vì liệt kê lặp trong hộp lớp. Các cột tham chiếu đa hình/nghiệp vụ không có FK cứng (`targetId`, `relatedEntityId`, `sharedPostCopyId`) vẫn được giữ lại để làm rõ cấu trúc dữ liệu.
- **Kế thừa chung:** Ngoại trừ 3 bảng liên kết nhẹ (`comment_mentions`, `post_hashtags`, `post_mentions`), 36 bảng còn lại đều kế thừa `AbstractBaseEntity` (`id`, `createdAt`, `updatedAt`, `deletedAt`).

---

## 2. Danh mục 39 bảng theo 7 phân hệ

| Phân hệ (Zone) | Số bảng | Danh sách Class (tên bảng PostgreSQL) |
| :--- | :---: | :--- |
| **Zone 1: Người dùng & Quan hệ xã hội** | 5 | `User` (`users`), `Friendship` (`friendships`), `UserBlock` (`user_blocks`), `FriendSuggestionFeedback` (`friend_suggestion_feedback`), `Notification` (`notifications`) |
| **Zone 2: Hội nhóm cộng đồng** | 2 | `Group` (`groups`), `GroupMember` (`group_members`) |
| **Zone 3: Bài viết, Tương tác & Hashtag/Mention** | 11 | `Post` (`posts`), `PostComment` (`post_comments`), `PostCommentReaction` (`post_comment_reactions`), `CommentMention` (`comment_mentions`), `PostReaction` (`post_reactions`), `PostShare` (`post_shares`), `PostBookmark` (`post_bookmarks`), `PostFeedback` (`post_feedback`), `Hashtag` (`hashtags`), `PostHashtag` (`post_hashtags`), `PostMention` (`post_mentions`) |
| **Zone 4: Kiểm duyệt, Báo cáo vi phạm & Khiếu nại** | 5 | `PostModerationReview` (`post_moderation_reviews`), `PostAppeal` (`post_appeals`), `Report` (`reports`), `ViolationWarning` (`violation_warnings`), `AccountAppeal` (`account_appeals`) |
| **Zone 5: Nhắn tin xã hội & Hội thoại thời gian thực** | 6 | `Conversation` (`conversations`), `ConversationMember` (`conversation_members`), `IdempotencyRecord` (`idempotency_records`), `Message` (`messages`), `MessageReaction` (`message_reactions`), `ConversationMessageSummary` (`conversation_message_summaries`) |
| **Zone 6: Hỗ trợ người dùng & Nhắn tin quản trị** | 4 | `SupportConversation` (`support_conversations`), `SupportConversationMember` (`support_conversation_members`), `SupportRequest` (`support_requests`), `SupportRequestHistory` (`support_request_histories`) |
| **Zone 7: Trợ lý Lyora AI, Cấu hình & Giám sát** | 6 | `AiConversation` (`ai_conversations`), `AiMessage` (`ai_messages`), `AiFeatureSetting` (`ai_feature_settings`), `AiUsageLog` (`ai_usage_logs`), `ContentLimitSetting` (`content_limit_settings`), `PlatformActivityHourly` (`platform_activity_hourly`) |
| **Tổng cộng** | **39** | **39 bảng thực thể chính** *(+ 1 lớp trừu tượng `AbstractBaseEntity`)* |

---

## 3. Đặc tả chi tiết toàn bộ mối quan hệ giữa các bảng

> **Ghi chú về bảng có nhiều khóa ngoại cùng trỏ về `User`:** Trong sơ đồ vẽ tổng thể, để tránh rối đường nối, các quan hệ phụ (như `reviewedById`, `resolvedById`, `moderatedById`, `lockedById`, `addedBy`, ...) được gộp vào đường nối chính từ `User` tới bảng tương ứng; cột FK đầy đủ của từng vai trò đều được liệt kê tường minh trong các bảng dưới đây.

### 3.1. Zone 1 — Người dùng & Quan hệ xã hội

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `1 — 0..*` | `Friendship` (`friendships`) | `user_id`, `friend_id` → `users.id` | Lưu lời mời và quan hệ bạn bè hai chiều giữa hai người dùng (`PENDING`, `ACCEPTED`, `REJECTED`, `BLOCKED`). |
| `User` (`users`) | `1 — 0..*` | `UserBlock` (`user_blocks`) | `blocker_id`, `blocked_id` → `users.id` | Lưu danh sách người dùng bị chặn (người chặn → người bị chặn). |
| `User` (`users`) | `1 — 0..*` | `FriendSuggestionFeedback` (`friend_suggestion_feedback`) | `user_id`, `target_user_id` → `users.id` | Lưu phản hồi bỏ qua (`DISMISSED`) gợi ý kết bạn của người dùng kèm hạn `expiresAt`. |
| `User` (`users`) | `1 — 0..*` | `Notification` (`notifications`) | `recipientId`, `actorId` *(tham chiếu logic `users.id`)* | Lưu thông báo gửi tới người nhận (`recipientId`) do một tác nhân (`actorId`) kích hoạt. |

*Tham chiếu nội bộ khác trên `User`:* `avatarViolationFlaggedById` và `coverViolationFlaggedById` lưu ID quản trị viên đánh dấu vi phạm ảnh đại diện / ảnh bìa.

---

### 3.2. Zone 2 — Hội nhóm cộng đồng

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `1 — 0..*` | `Group` (`groups`) | `creatorId` → `users.id` *(+ các cột kiểm duyệt `lockedById`, `violationFlaggedById`, `avatarViolationFlaggedById`, `coverViolationFlaggedById`)* | Một người dùng có thể tạo nhiều hội nhóm cộng đồng; các cột phụ lưu Admin thực hiện khóa/đánh dấu vi phạm. |
| `Group` (`groups`) | `1 — 0..*` | `GroupMember` (`group_members`) | `groupId` → `groups.id` | Một hội nhóm chứa nhiều bản ghi thành viên / yêu cầu tham gia / lời mời. |
| `User` (`users`) | `1 — 0..*` | `GroupMember` (`group_members`) | `userId` → `users.id` *(+ `invitedById`, `reviewedById`)* | Một người dùng có thể tham gia nhiều hội nhóm với vai trò (`OWNER`, `ADMIN`, `MEMBER`) và trạng thái (`PENDING`, `APPROVED`, `INVITED`). |

---

### 3.3. Zone 3 — Bài viết, Tương tác & Hashtag / Mention

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `1 — 0..*` | `Post` (`posts`) | `authorId` → `users.id` *(+ `moderatedById`, `violationFlaggedById`, `groupReviewedById`)* | Một người dùng có thể đăng nhiều bài viết; các cột phụ lưu Admin/Group Admin kiểm duyệt. |
| `Group` (`groups`) | `0..1 — 0..*` | `Post` (`posts`) | `groupId` *(nullable, tham chiếu `groups.id`)* | Bài viết có thể đăng ngoài bảng tin cá nhân (`null`) hoặc thuộc một hội nhóm cộng đồng cụ thể. |
| `Post` (`posts`) | `0..1 — 0..*` | `Post` (`posts`) | `sharedPostId` *(tự tham chiếu `posts.id`)* | Quan hệ tự tham chiếu: một bài viết mới có thể chia sẻ lại từ một bài viết gốc (`sharedPostId`). |
| `Post` (`posts`) | `1 — 0..*` | `PostComment` (`post_comments`) | `postId` → `posts.id` | Một bài viết có nhiều bình luận. |
| `User` (`users`) | `1 — 0..*` | `PostComment` (`post_comments`) | `authorId` → `users.id` | Một người dùng viết nhiều bình luận. |
| `PostComment` (`post_comments`) | `0..1 — 0..*` | `PostComment` (`post_comments`) | `parentId` *(tự tham chiếu `post_comments.id`)* | Quan hệ tự tham chiếu hỗ trợ bình luận lồng nhau (trả lời bình luận cha). |
| `PostComment` (`post_comments`) | `1 — 0..*` | `PostCommentReaction` (`post_comment_reactions`) | `commentId` → `post_comments.id` | Một bình luận nhận nhiều lượt thả cảm xúc. |
| `User` (`users`) | `1 — 0..*` | `PostCommentReaction` (`post_comment_reactions`) | `userId` → `users.id` | Một người dùng thả cảm xúc cho nhiều bình luận. |
| `PostComment` (`post_comments`) | `1 — 0..*` | `CommentMention` (`comment_mentions`) | `comment_id` → `post_comments.id` | Một bình luận có thể gắn thẻ `@mention` nhiều người dùng. |
| `User` (`users`) | `1 — 0..*` | `CommentMention` (`comment_mentions`) | `mentioned_user_id` → `users.id` | Một người dùng có thể được nhắc tên trong nhiều bình luận. |
| `Post` (`posts`) | `1 — 0..*` | `PostReaction` (`post_reactions`) | `postId` → `posts.id` | Một bài viết có nhiều lượt thả 6 loại cảm xúc (`LIKE`, `LOVE`, `HAHA`, `WOW`, `SAD`, `ANGRY`). |
| `User` (`users`) | `1 — 0..*` | `PostReaction` (`post_reactions`) | `userId` → `users.id` | Một người dùng thả cảm xúc cho nhiều bài viết. |
| `Post` (`posts`) | `1 — 0..*` | `PostShare` (`post_shares`) | `postId` → `posts.id` *(+ `sharedPostCopyId` tham chiếu bản sao)* | Ghi nhận các lượt chia sẻ (`FEED` / `LINK`) của một bài viết. |
| `User` (`users`) | `1 — 0..*` | `PostShare` (`post_shares`) | `userId` → `users.id` | Một người dùng chia sẻ nhiều bài viết. |
| `Post` (`posts`) | `1 — 0..*` | `PostBookmark` (`post_bookmarks`) | `postId` → `posts.id` | Một bài viết có thể được lưu (bookmark) bởi nhiều người dùng. |
| `User` (`users`) | `1 — 0..*` | `PostBookmark` (`post_bookmarks`) | `userId` → `users.id` | Một người dùng có thể lưu nhiều bài viết. |
| `Post` (`posts`) | `1 — 0..*` | `PostFeedback` (`post_feedback`) | `postId` → `posts.id` | Lưu phản hồi ẩn bài viết (`HIDE`) trên bảng tin của bài viết. |
| `User` (`users`) | `1 — 0..*` | `PostFeedback` (`post_feedback`) | `userId` → `users.id` | Một người dùng có thể ẩn nhiều bài viết khỏi bảng tin cá nhân. |
| `User` (`users`) | `0..1 — 0..*` | `Hashtag` (`hashtags`) | `moderatedById` *(nullable, tham chiếu `users.id`)* | Quản trị viên kiểm duyệt / ghim / khóa các Hashtag. |
| `Post` (`posts`) | `1 — 0..*` | `PostHashtag` (`post_hashtags`) | `post_id` → `posts.id` | Bảng trung gian N-N giữa `Post` và `Hashtag`. |
| `Hashtag` (`hashtags`) | `1 — 0..*` | `PostHashtag` (`post_hashtags`) | `hashtag_id` → `hashtags.id` | Một Hashtag xuất hiện trong nhiều bài viết. |
| `Post` (`posts`) | `1 — 0..*` | `PostMention` (`post_mentions`) | `post_id` → `posts.id` | Một bài viết có thể `@mention` nhiều người dùng. |
| `User` (`users`) | `1 — 0..*` | `PostMention` (`post_mentions`) | `mentioned_user_id` → `users.id` | Một người dùng có thể được nhắc tên trong nhiều bài viết. |

---

### 3.4. Zone 4 — Kiểm duyệt, Báo cáo vi phạm & Khiếu nại

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `1 — 0..*` | `PostModerationReview` (`post_moderation_reviews`) | `authorId` → `users.id` *(bắt buộc)*, `reviewedById` → `users.id` *(nullable)* | Lưu bài viết bị AI kiểm duyệt chặn chờ Admin xem xét thủ công (`authorId`: tác giả gửi duyệt, `reviewedById`: Admin xử lý). |
| `Post` (`posts`) | `0..1 — 0..*` | `PostModerationReview` (`post_moderation_reviews`) | `targetPostId` → `posts.id` *(nullable)*, `publishedPostId` → `posts.id` *(nullable)* | `targetPostId`: bài gốc khi sửa/chia sẻ; `publishedPostId`: bài được tạo sau khi Admin duyệt. |
| `Post` (`posts`) | `1 — 0..*` | `PostAppeal` (`post_appeals`) | `postId` → `posts.id` | Một bài viết bị ẩn có thể có các lượt khiếu nại từ tác giả. |
| `User` (`users`) | `1 — 0..*` | `PostAppeal` (`post_appeals`) | `appellantId` → `users.id` *(bắt buộc)*, `resolvedById` → `users.id` *(nullable)* | Người khiếu nại và Admin giải quyết khiếu nại bài viết. |
| `User` (`users`) | `1 — 0..*` | `Report` (`reports`) | `reporterId` → `users.id`, `targetOwnerId` → `users.id`, `resolvedById` → `users.id` *(nullable)* | Người báo cáo, chủ sở hữu đối tượng bị báo cáo và Admin xử lý vụ việc. |
| `User` (`users`) | `1 — 0..*` | `ViolationWarning` (`violation_warnings`) | `userId` → `users.id` *(+ `issuedById` tham chiếu Admin ban hành)* | Lưu lịch sử cảnh cáo vi phạm gửi cho người dùng. |
| `Post` (`posts`) | `0..1 — 0..*` | `ViolationWarning` (`violation_warnings`) | `postId` *(nullable, tham chiếu logic `posts.id`)* | Cảnh cáo có thể gắn với một bài viết vi phạm cụ thể hoặc trực tiếp với tài khoản (`null`). |
| `User` (`users`) | `1 — 0..*` | `AccountAppeal` (`account_appeals`) | `userId` → `users.id` *(bắt buộc)*, `resolvedById` → `users.id` *(nullable)* | Khiếu nại mở khóa tài khoản bị khóa và Admin xử lý. |

*Liên kết đa hình đáng chú ý:* `Report.targetId` đi kèm `Report.targetType` (`POST` hoặc `USER`) — trỏ logic tới `posts.id` hoặc `users.id` thay vì dùng FK cứng.

---

### 3.5. Zone 5 — Nhắn tin xã hội & Hội thoại thời gian thực

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `0..1 — 0..*` | `Conversation` (`conversations`) | `creator_id` → `users.id` *(nullable)* | Người tạo cuộc hội thoại (chat 1-1 hoặc nhóm chat). |
| `Conversation` (`conversations`) | `1 — 1..*` | `ConversationMember` (`conversation_members`) | `conversation_id` → `conversations.id` *(ON DELETE CASCADE)* | Danh sách thành viên thuộc một hội thoại xã hội. |
| `User` (`users`) | `1 — 0..*` | `ConversationMember` (`conversation_members`) | `user_id` → `users.id` | Một người dùng tham gia nhiều cuộc hội thoại. |
| `User` (`users`) | `1 — 0..*` | `IdempotencyRecord` (`idempotency_records`) | `user_id` → `users.id` | Chống tạo trùng hội thoại theo khóa `idempotencyKey` của từng user. |
| `Conversation` (`conversations`) | `1 — 0..*` | `IdempotencyRecord` (`idempotency_records`) | `resource_id` → `conversations.id` | Liên kết khóa idempotency tới bản ghi `Conversation` đã tạo. |
| `Conversation` (`conversations`) | `0..1 — 0..*` | `Message` (`messages`) | `social_conversation_id` → `conversations.id` *(nullable)* | Tin nhắn thuộc kênh nhắn tin xã hội (`scope = SOCIAL`). |
| `SupportConversation` (`support_conversations`) | `0..1 — 0..*` | `Message` (`messages`) | `support_conversation_id` → `support_conversations.id` *(nullable)* | Tin nhắn thuộc kênh hỗ trợ / quản trị (`scope = SUPPORT`). |
| `User` (`users`) | `1 — 0..*` | `Message` (`messages`) | `sender_id` → `users.id` | Người gửi tin nhắn. |
| `Post` (`posts`) | `0..1 — 0..*` | `Message` (`messages`) | `shared_post_id` → `posts.id` *(nullable)* | Bài viết được chia sẻ trực tiếp trong tin nhắn (`type = POST`). |
| `Message` (`messages`) | `0..1 — 0..*` | `Message` (`messages`) | `reply_to_message_id` *(tự tham chiếu `messages.id`)* | Quan hệ tự tham chiếu khi trả lời (reply) một tin nhắn trước đó. |
| `Message` (`messages`) | `1 — 0..*` | `MessageReaction` (`message_reactions`) | `message_id` → `messages.id` | Cảm xúc thả vào tin nhắn. |
| `User` (`users`) | `1 — 0..*` | `MessageReaction` (`message_reactions`) | `user_id` → `users.id` | Người dùng thả cảm xúc vào tin nhắn. |
| `Conversation` (`conversations`) | `1 — 0..*` | `ConversationMessageSummary` (`conversation_message_summaries`) | `conversation_id` → `conversations.id` | Các bản tóm tắt hội thoại được AI tạo ra cho cuộc chat. |
| `User` (`users`) | `1 — 0..*` | `ConversationMessageSummary` (`conversation_message_summaries`) | `owner_id` → `users.id` | Người dùng sở hữu / yêu cầu bản tóm tắt. |
| `Message` (`messages`) | `0..1 — 0..*` | `ConversationMessageSummary` (`conversation_message_summaries`) | `anchor_message_id`, `from_message_id` → `messages.id` *(nullable)* | Đánh dấu phạm vi tin nhắn đầu – cuối của bản tóm tắt AI. |

---

### 3.6. Zone 6 — Hỗ trợ người dùng & Nhắn tin quản trị

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `0..1 — 0..*` | `SupportConversation` (`support_conversations`) | `client_id`, `created_by`, `primary_admin_id` → `users.id` *(nullable)* | Hội thoại hỗ trợ Client–Admin, `ADMIN_OUTREACH`, chat nội bộ `ADMIN_DIRECT` / `ADMIN_GROUP`. |
| `SupportConversation` (`support_conversations`) | `1 — 1..*` | `SupportConversationMember` (`support_conversation_members`) | `conversation_id` → `support_conversations.id` *(ON DELETE CASCADE)* | Danh sách thành viên (`CLIENT`, `PRIMARY_ADMIN`, `ADMIN_COLLABORATOR`) trong phòng hỗ trợ. |
| `User` (`users`) | `1 — 0..*` | `SupportConversationMember` (`support_conversation_members`) | `user_id` → `users.id` *(+ `added_by` nullable → `users.id`)* | Người dùng / Admin tham gia và Admin đã mời thêm thành viên. |
| `User` (`users`) | `1 — 0..*` | `SupportRequest` (`support_requests`) | `client_id` → `users.id` *(bắt buộc)*, `primary_admin_id` → `users.id` *(nullable)* | Yêu cầu hỗ trợ do Client gửi và Admin chính tiếp nhận xử lý. |
| `SupportConversation` (`support_conversations`) | `0..1 — 0..*` | `SupportRequest` (`support_requests`) | `conversation_id` → `support_conversations.id` *(ON DELETE SET NULL)* | Phòng chat hỗ trợ được tạo/mở lại khi Admin tiếp nhận yêu cầu. |
| `SupportRequest` (`support_requests`) | `0..1 — 0..*` | `SupportRequestHistory` (`support_request_histories`) | `request_id` → `support_requests.id` *(ON DELETE CASCADE)* | Nhật ký thay đổi trạng thái của yêu cầu hỗ trợ. |
| `SupportConversation` (`support_conversations`) | `0..1 — 0..*` | `SupportRequestHistory` (`support_request_histories`) | `conversation_id` → `support_conversations.id` *(ON DELETE CASCADE)* | Nhật ký sự kiện gắn với phòng hội thoại hỗ trợ/quản trị. |
| `User` (`users`) | `0..1 — 0..*` | `SupportRequestHistory` (`support_request_histories`) | `actor_id` → `users.id` *(nullable)* | Người thực hiện thao tác được ghi trong lịch sử. |

*Liên kết đa hình đáng chú ý:* `SupportConversation.relatedEntityId` đi kèm `relatedEntityType` (`SUPPORT_REQUEST` hoặc `POST_APPEAL`) dùng để liên kết ngữ cảnh khi Admin chủ động trao đổi (`ADMIN_OUTREACH`).

---

### 3.7. Zone 7 — Trợ lý Lyora AI, Cấu hình & Giám sát hệ thống

| Bảng A | Bản số | Bảng B | Cột khóa ngoại (FK) thực tế trong DB | Ý nghĩa nghiệp vụ |
| :--- | :---: | :--- | :--- | :--- |
| `User` (`users`) | `1 — 0..1` | `AiConversation` (`ai_conversations`) | `user_id` → `users.id` | Mỗi người dùng có 1 kênh trò chuyện riêng với Trợ lý Lyora AI. |
| `AiConversation` (`ai_conversations`) | `1 — 0..*` | `AiMessage` (`ai_messages`) | `ai_conversation_id` → `ai_conversations.id` *(ON DELETE CASCADE)* | Danh sách tin nhắn giữa người dùng và Lyora AI. |
| `Post` (`posts`) | `0..1 — 0..*` | `AiMessage` (`ai_messages`) | `shared_post_id` → `posts.id` *(nullable)* | Bài viết được gửi kèm cho Lyora AI phân tích / tóm tắt (`type = POST`). |
| `AiMessage` (`ai_messages`) | `0..1 — 0..*` | `AiMessage` (`ai_messages`) | `reply_to_message_id` *(tự tham chiếu `ai_messages.id`)* | Quan hệ tự tham chiếu khi trả lời / thử lại theo một tin nhắn AI cụ thể. |
| `User` (`users`) | `0..1 — 0..*` | `AiFeatureSetting` (`ai_feature_settings`) | `updatedById` → `users.id` *(nullable)* | Admin cập nhật gần nhất cho cấu hình runtime các tính năng AI. |
| `User` (`users`) | `0..1 — 0..*` | `AiUsageLog` (`ai_usage_logs`) | `userId` → `users.id` *(nullable)* | Ghi nhận token, độ trễ, trạng thái, model mỗi lần gọi Gemini AI (gắn với user nếu do người dùng kích hoạt). |
| `User` (`users`) | `0..1 — 0..*` | `ContentLimitSetting` (`content_limit_settings`) | `updatedById` → `users.id` *(nullable)* | `SUPER_ADMIN` cập nhật cấu hình giới hạn dung lượng tệp & độ dài nội dung toàn hệ thống. |
| `PlatformActivityHourly` (`platform_activity_hourly`) | *(Độc lập)* | — | *Không có khóa ngoại* | Bảng tổng hợp số liệu hoạt động nền tảng theo từng giờ (`dateKey`, `hour`) từ cron job mỗi 1 phút. |

---

## 4. Danh mục 20 Enumeration trên sơ đồ

| Enum | Các giá trị | Bảng sử dụng |
| :--- | :--- | :--- |
| `EUserRole` | `CLIENT`, `ADMIN`, `SUPER_ADMIN` | `User` |
| `EUserProfileInterestStatus` | `PENDING`, `DONE`, `SKIPPED`, `FAILED` | `User` |
| `EFriendshipStatus` | `PENDING`, `ACCEPTED`, `REJECTED`, `BLOCKED` | `Friendship` |
| `EGroupPrivacy` | `PUBLIC`, `PRIVATE` | `Group` |
| `EGroupJoinPolicy` | `OPEN`, `APPROVAL_REQUIRED`, `QUESTIONS_REQUIRED` | `Group` |
| `EGroupMemberRole` | `OWNER`, `ADMIN`, `MEMBER` | `GroupMember` |
| `EGroupMemberStatus` | `PENDING`, `APPROVED`, `INVITED` | `GroupMember` |
| `EPostVisibility` | `PUBLIC`, `FRIENDS`, `PRIVATE` | `Post`, `PostModerationReview` |
| `EPostModerationStatus` | `ACTIVE`, `HIDDEN` | `Post` |
| `EPostReactionType` | `LIKE`, `LOVE`, `HAHA`, `WOW`, `SAD`, `ANGRY` | `PostReaction`, `PostCommentReaction`, `MessageReaction` |
| `EHashtagStatus` | `ACTIVE`, `MUTED`, `BLOCKED` | `Hashtag` |
| `EPostAppealStatus` | `PENDING`, `RESTORED`, `REJECTED` | `PostAppeal`, `AccountAppeal` *(tương đương `APPROVED` ở `AccountAppealStatus`)* |
| `EReportStatus` | `PENDING`, `RESOLVED`, `DISMISSED` | `Report` |
| `EReportAction` | `NONE`, `WARN`, `HIDE_POST`, `REMOVE_POST`, `LOCK_USER` | `Report`, `ViolationWarning` |
| `EConversationType` | `DIRECT`, `GROUP` | `Conversation` |
| `EMessageType` | `TEXT`, `IMAGE`, `VIDEO`, `AUDIO`, `POST`, `SYSTEM` | `Message` |
| `ESupportConversationType` | `SUPPORT`, `ADMIN_OUTREACH`, `ADMIN_DIRECT`, `ADMIN_GROUP` | `SupportConversation` |
| `ESupportRequestStatus` | `PENDING`, `IN_PROGRESS`, `RESOLVED`, `CLOSED` | `SupportRequest` |
| `EAiMessageStatus` | `COMPLETED`, `STOPPED`, `ERROR` | `AiMessage` |
| `EAiFeatureType` | `AI_CHAT`, `POST_MODERATION`, `POST_SUGGESTION`, `POST_TAGGING`, `FRIEND_PROFILE_TAGGING`, `MESSAGE_SUMMARY`, `HEALTH_CHECK`, `SYSTEM_HEALTH_ASSESSMENT` | `AiUsageLog` |

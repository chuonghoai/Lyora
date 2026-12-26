# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Khách (`Guest` — chưa đăng nhập):** Người dùng ghé thăm nền tảng để duyệt bảng tin công khai, xem luồng video, chi tiết bài viết, hồ sơ người dùng công khai, hội nhóm công khai, chủ đề nổi bật (Hashtag), tìm kiếm nội dung; thực hiện đăng ký (xác thực OTP email), đăng nhập, quên mật khẩu; gửi và tra cứu trạng thái khiếu nại mở khóa nếu tài khoản bị khóa.
- **Người dùng cá nhân (`CLIENT`):** Thành viên tham gia mạng xã hội để đăng bài viết đa phương tiện (văn bản, ảnh, video, âm thanh) có hỗ trợ gợi ý nội dung bằng AI; tương tác bài viết (6 cảm xúc, bình luận lồng nhau, `@mention`, `#hashtag`, chia sẻ, lưu/ẩn bài viết); sử dụng trợ lý **Lyora AI**; kết bạn (gợi ý bạn bè quanh đây/bạn chung/AI) và chặn người dùng; tham gia, tạo và quản trị hội nhóm cộng đồng; nhắn tin thời gian thực (1-1, nhóm chat, cảm xúc tin nhắn, tóm tắt hội thoại bằng AI); theo dõi thông báo, quản lý phiên đăng nhập đa thiết bị, báo cáo vi phạm, xem cảnh cáo, khiếu nại bài viết bị ẩn và gửi yêu cầu hỗ trợ.
- **Quản trị viên (`ADMIN`):** Đội ngũ điều hành phụ trách giám sát bảng điều khiển tổng quan; quản lý tài khoản người dùng (xem danh sách, thống kê, trạng thái trực tuyến, tạo mới, khóa/mở khóa, đánh dấu/gỡ vi phạm ảnh đại diện và ảnh bìa); kiểm duyệt bài viết, bình luận, Hashtag và hội nhóm; duyệt hàng đợi bài viết bị AI gắn cờ; xử lý báo cáo vi phạm và khiếu nại bài viết/tài khoản; tiếp nhận hỗ trợ người dùng, nhắn tin nội bộ và chủ động trao đổi khiếu nại (`outreach`); quản trị tính năng AI (cấu hình runtime, health check, tagging jobs, nhật ký và xuất báo cáo CSV); phân tích hoạt động nền tảng và kiểm tra/đánh giá sức khỏe hệ thống bằng AI.
- **Quản trị cấp cao (`SUPER_ADMIN`):** Kế thừa toàn bộ quyền của `ADMIN`, bổ sung hai quyền đặc thù: **xóa vĩnh viễn tài khoản người dùng** và **chỉnh sửa cấu hình giới hạn nội dung toàn hệ thống** (`content-limits`).

## Product Purpose

Lyora là nền tảng mạng xã hội cộng đồng và giao tiếp thời gian thực hiện đại, kết nối người dùng thông qua bảng tin bài viết, video, hội nhóm cộng đồng, kênh nhắn tin tức thời và hệ sinh thái trợ lý/kiểm duyệt **Lyora AI**. Sản phẩm hướng tới xây dựng một không gian giao tiếp gắn kết, an toàn, văn minh và minh bạch cho cộng đồng người dùng Việt Nam.

## Positioning

Nền tảng mạng xã hội tích hợp liền mạch giữa dòng thời gian cộng đồng (Bảng tin đề xuất AI, Video, Hội nhóm, Hashtag), kênh liên lạc thời gian thực (Nhắn tin 1-1, nhóm chat, hỗ trợ trực tuyến) và lớp AI thực dụng (Trợ lý Lyora AI streaming, gợi ý viết bài, kiểm duyệt nội dung tự động, tóm tắt hội thoại, gợi ý kết bạn thông minh) trên một giao diện thống nhất, tinh gọn và thân thiện với người dùng Việt Nam.

## Operating Context

- **Môi trường hoạt động:** Ứng dụng web hiện đại trên trình duyệt máy tính (Desktop Web) và thiết bị di động (Mobile Web).
- **Quy trình hoạt động Khách (`Guest`):** Truy cập bảng tin công khai / Video / Hội nhóm công khai / Hashtag / Tìm kiếm → Đăng ký tài khoản bằng OTP email hoặc Đăng nhập / Quên mật khẩu (3 bước OTP) → Nếu tài khoản bị khóa, có thể gửi và tra cứu khiếu nại mở khóa trực tiếp từ màn hình đăng nhập.
- **Quy trình hoạt động Người dùng (`CLIENT`):** Đăng nhập → Lướt bảng tin (`mới nhất`, `đề xuất`, `phổ biến`), Video, Hội nhóm và Hashtag → Đăng bài viết đa phương tiện (có thể dùng AI gợi ý nội dung, đi qua lớp AI kiểm duyệt tự động và gửi duyệt thủ công nếu bị chặn) → Tương tác (cảm xúc, bình luận, trả lời, chia sẻ, lưu/ẩn bài), theo dõi lịch sử hoạt động → Kết nối bạn bè (gợi ý quanh đây/bạn chung/AI) hoặc chặn người dùng → Nhắn tin 1-1 / nhóm chat thời gian thực (kèm cảm xúc tin nhắn, kho media/bài viết, tóm tắt AI) & trò chuyện với trợ lý **Lyora AI** → Quản lý thông báo, phiên đăng nhập đa thiết bị, cảnh cáo vi phạm, khiếu nại bài viết, báo cáo vi phạm và yêu cầu hỗ trợ.
- **Quy trình hoạt động Quản trị (`ADMIN` / `SUPER_ADMIN`):** Đăng nhập Trung tâm quản trị (`/admin`) → Theo dõi bảng điều khiển tổng quan và biểu đồ hoạt động nền tảng → Quản lý người dùng, bài viết, bình luận, Hashtag và hội nhóm → Duyệt hàng đợi AI chặn bài, xử lý báo cáo vi phạm và khiếu nại bài viết/tài khoản → Tiếp nhận và phối hợp xử lý yêu cầu hỗ trợ, nhắn tin nội bộ/outreach → Quản trị cấu hình runtime AI, theo dõi nhật ký/báo cáo CSV, kiểm tra và đánh giá sức khỏe hệ thống bằng AI (`SUPER_ADMIN` thực hiện thêm xóa vĩnh viễn tài khoản và cập nhật giới hạn nội dung hệ thống).

## Capabilities and Constraints

- **Phạm vi chức năng cốt lõi (Core Capabilities):**
  - *Phân hệ Xác thực (`src/ui/auth`):* Đăng ký xác thực OTP email, đăng nhập JWT kép (Access/Refresh Token), quên mật khẩu 3 bước OTP, khiếu nại mở khóa tài khoản bị khóa, quản lý & thu hồi phiên đăng nhập đa thiết bị theo thời gian thực.
  - *Phân hệ Người dùng (`src/ui/client`):* Bảng tin (lọc `all`/`mine`/`friends`/`saved`/`groups`, sắp xếp `latest`/`recommended`/`popular`), Video (`/videos`), Chi tiết bài viết (`/post/:postId`), Đăng bài đa phương tiện (ảnh/video/âm thanh) kèm AI gợi ý & AI kiểm duyệt, Tương tác (6 cảm xúc, bình luận lồng nhau, `@mention`, `#hashtag`, chia sẻ, lưu/ẩn bài, lịch sử hoạt động), Tìm kiếm tổng hợp (`/search`) & Hashtag (`/hashtag/:tag`), Bạn bè & gợi ý thông minh (`/friends`), Danh sách đã chặn (`/blocked-users`), Hội nhóm cộng đồng (`/groups`, `/groups/:groupId`), Nhắn tin thời gian thực 1-1/nhóm & tóm tắt hội thoại bằng AI (`/messages`), Trợ lý **Lyora AI** streaming, Thông báo thời gian thực, Báo cáo vi phạm, Cảnh cáo vi phạm (`/warnings`), Khiếu nại bài viết, Hỗ trợ khách hàng (`/support`), Hồ sơ cá nhân (`/:userId`) và cài đặt màn hình/trợ năng cục bộ.
  - *Phân hệ Quản trị (`src/ui/admin`):* Bảng điều khiển tổng quan (`/admin`), Quản lý người dùng & hồ sơ quản trị (`/admin/users`, xóa vĩnh viễn chỉ `SUPER_ADMIN`), Quản lý/kiểm duyệt bài viết, bình luận, bảng xếp hạng lượt thích, hàng đợi AI chặn bài, khiếu nại bài viết & Hashtag (`/admin/posts`, `/admin/posts/likes-leaderboard`), Quản lý/kiểm duyệt hội nhóm (`/admin/groups`), Xử lý báo cáo vi phạm & khiếu nại tài khoản (`/admin/reports`), Hỗ trợ người dùng (`/admin/support`), Nhắn tin nội bộ & outreach (`/admin/messages`), Quản trị tính năng AI (`/admin/ai`), Báo cáo & phân tích hoạt động nền tảng (`/admin/analytics`), Cài đặt hệ thống — giới hạn nội dung & sức khỏe hệ thống (`/admin/settings`, chỉnh sửa giới hạn chỉ `SUPER_ADMIN`) và Hồ sơ quản trị (`/admin/profile`).
  - *Tác vụ nền & Tự động hóa (`System / AI Cron`):* Kiểm duyệt bài viết tự động bằng AI khi tạo/sửa/chia sẻ bài viết; job gắn nhãn chủ đề bài viết bằng AI (mỗi 2 phút) phục vụ đề xuất bảng tin; job gắn nhãn hồ sơ người dùng bằng AI (mỗi 2 phút) phục vụ gợi ý kết bạn; job tổng hợp hoạt động nền tảng theo giờ (mỗi 1 phút).
- **Phạm vi ngoài lề (Out of Scope):**
  - Không bao gồm các hoạt động thương mại điện tử, mua bán hàng hóa, thanh toán đơn hàng hay cấp phát key bản quyền phần mềm.
  - Hiện chưa bao gồm tính năng gọi thoại / gọi video trực tuyến thời gian thực (WebRTC).
- **Ràng buộc kỹ thuật & Kiến trúc (Technical Constraints):**
  - Cấu trúc Monorepo: `lyora_web` (React 19 + Vite 8 + TailwindCSS 4 + TanStack Query 5 + Zustand 5 + React Router 7 + Socket.IO Client 4.8 + Zod 4) kết hợp `lyora_backend` (NestJS 11 + TypeORM 0.3 + PostgreSQL + Redis + Socket.IO 4.8 + Cloudinary + Nodemailer + Google Gemini AI `@google/genai`).
  - Phân quyền 3 vai trò thực tế: `CLIENT`, `ADMIN`, `SUPER_ADMIN` (cùng trạng thái `Guest` chưa đăng nhập cho các route công khai).
  - Kiến trúc phân lớp nghiêm ngặt (Strict Layered Architecture): Tách biệt Core, Data Layer (Repository/Service/Query), UI Layer (View-Controller) và Routing Guards.
  - Giao diện trực quan thống nhất (Unified Theme): Chỉ áp dụng 1 theme sáng chuẩn mực (Light Mode), không chia tách Dark/Light mode.
  - Ngôn ngữ thống nhất (Unified Language): 100% tiếng Việt chuẩn mực, rõ ràng cho mọi thành phần UI và thông báo người dùng; không sử dụng thư viện i18n phức tạp.

## Brand Commitments

- **Tên nền tảng:** Lyora.
- **Phong cách thị giác (Visual North Star):** "Cyber Precision & Ambient Clarity" quy định tại `DESIGN.md`. Sắc xanh chủ đạo Primary Blue (`#2563eb`), điểm nhấn công nghệ tím (`#aa3bff`), bề mặt nền sáng tinh khiết (`#ffffff`, `#f8fafc`).
- **Giọng điệu (Voice & Tone):** Thân thiện, gãy gọn, minh bạch, văn minh và hiện đại.

## Evidence on Hand

- `lyora_backend/src/modules/`: **20 module nghiệp vụ** (`admin-ai`, `ai`, `ai-chat`, `auth`, `blocks`, `conversations`, `friends`, `groups`, `hashtags`, `health`, `mail`, `messages`, `notifications`, `platform-activity`, `posts`, `realtime`, `reports`, `support`, `system-settings`, `users`), **22 REST Controllers**, **1 WebSocket Gateway** (`/realtime`), **3 Cron Jobs nền** và **32 file migration** trong `lyora_backend/src/database/migrations/`.
- `lyora_web/src/features/`: **15 thư mục feature data-layer** (`admin-ai`, `ai-chat`, `auth`, `blocks`, `conversations`, `friends`, `groups`, `hashtags`, `messages`, `notifications`, `posts`, `reports`, `support`, `system`, `user`).
- `lyora_web/src/ui/`: **30 màn hình** phân chia theo 3 phân hệ `auth` (3), `client` (13), `admin` (14) cùng các thành phần dùng chung trong `shared/`.
- Hệ thống Design Tokens và quy chuẩn giao diện chi tiết được ban hành trong `DESIGN.md`.

## Product Principles

1. **Kết nối trực tiếp & Tức thời (Direct & Real-time):** Trải nghiệm đăng bài, tương tác, kết bạn, nhận thông báo, nhắn tin và trò chuyện với Lyora AI phải đạt độ phản hồi nhanh nhạy, mượt mà và tin cậy cao.
2. **Minh bạch & Văn minh (Safety & Moderation):** Nội dung cộng đồng được bảo vệ bởi cả AI kiểm duyệt tự động lẫn quy trình kiểm duyệt, cảnh cáo, báo cáo vi phạm và khiếu nại rõ ràng, công tâm.
3. **Tinh gọn & Tập trung (Clarity over Clutter):** Giao diện loại bỏ hoàn toàn các yếu tố thương mại rườm rà hay AI-slop; tập trung tối đa vào nội dung bài viết, cộng đồng và trải nghiệm kết nối con người.
4. **Nhất quán chuẩn mực (Unified Identity):** Tuyệt đối tuân thủ ngôn ngữ tiếng Việt tự nhiên và hệ thống Design Tokens đồng bộ từ cổng người dùng đến trung tâm quản trị.

## Accessibility & Inclusion

- Độ tương phản màu chữ đạt chuẩn WCAG (Contrast ratio > 4.5:1 cho văn bản thông thường, > 10:1 cho tiêu đề chính).
- Vùng chạm tối thiểu 44x44px trên các thiết bị cảm ứng và giao diện di động.
- Hỗ trợ tùy chỉnh trợ năng trực tiếp trên Cổng người dùng: **cỡ chữ hiển thị** (`Mặc định` / `Lớn hơn`) và **giảm hiệu ứng chuyển động** (`reduceMotion`).
- Trạng thái giao diện đầy đủ (Loading spinner/skeleton, Empty state trực quan, Error feedback rõ ràng bằng tiếng Việt).

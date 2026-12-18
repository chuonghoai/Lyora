# BÁO CÁO KIỂM TRA TOÀN DIỆN TÍNH NĂNG & PHÂN TÍCH KHOẢNG TRỐNG NGHIỆP VỤ (FEATURE AUDIT & BUSINESS GAP ANALYSIS)

> **Dự án:** Lyora Monorepo (`lyora_backend` & `lyora_web`)  
> **Ngày kiểm tra:** 17/12/2026  
> **Phạm vi:** Toàn bộ mã nguồn Backend, Frontend, cấu trúc Database/Entities/Migrations và tài liệu dự án trên nhánh `main` (commit `15c61af`)  
> **Phương pháp:** Kiểm tra tĩnh (Static End-to-End Audit) xuyên suốt Frontend (`UI View/Controller` → `Feature Service/Repository`) → Backend (`Controller/DTO/Guard` → `Service`) → Database (`TypeORM Entities/Migrations`) và Realtime (`WebSocket`). Không chạy kiểm thử động trên môi trường SMTP/Cloudinary/PostgreSQL thực tế; các luồng chưa thực thi trực tiếp được kết luận dựa trên mã nguồn.  
> **Nguyên tắc thực hiện:** Chỉ đọc và lập báo cáo; không chỉnh sửa mã nguồn, không thay đổi CSDL, không tạo branch/commit/issue.

---

## MỤC LỤC

- [PHẦN I - TỔNG QUAN DỰ ÁN](#phần-i---tổng-quan-dự-án)
- [PHẦN II - DANH SÁCH TÍNH NĂNG HIỆN CÓ](#phần-ii---danh-sách-tính-năng-hiện-có)
- [PHẦN III - ĐÁNH GIÁ HỒ SƠ VÀ TÀI KHOẢN CÁ NHÂN](#phần-iii---đánh-giá-hồ-sơ-và-tài-khoản-cá-nhân)
- [PHẦN IV - BUSINESS GAP ANALYSIS](#phần-iv---business-gap-analysis)
- [PHẦN V - ĐỀ XUẤT TÍNH NĂNG VÀ NGHIỆP VỤ MỚI](#phần-v---đề-xuất-tính-năng-và-nghiệp-vụ-mới)
- [PHẦN VI - ROADMAP ĐỀ XUẤT](#phần-vi---roadmap-đề-xuất)
- [PHẦN VII - KẾT LUẬN](#phần-vii---kết-luận)

---

## PHẦN I - TỔNG QUAN DỰ ÁN

### 1.1. Mô hình hoạt động & Định vị sản phẩm

Theo tài liệu hiện hành ([PRODUCT.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/PRODUCT.md), [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md), [shared-ui-l10n-rules.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/.agents/rules/shared-ui-l10n-rules.md)) và mã nguồn thực tế, **Lyora** hiện đang được xây dựng là một **nền tảng mạng xã hội và truyền thông tương tác thời gian thực phi thương mại**, bao gồm:
- Bảng tin bài viết ngắn (văn bản thuần, ảnh, video, âm thanh), tương tác cảm xúc, bình luận 2 cấp và chia sẻ lại.
- Kết bạn hai chiều, chặn người dùng hai chiều, hội nhóm cộng đồng (`PUBLIC`/`PRIVATE`), nhắn tin thời gian thực (1-1, nhóm chat, kênh hỗ trợ).
- Tích hợp AI (Gemini) cho gợi ý soạn bài, kiểm duyệt trước khi đăng, gắn chủ đề ngầm phục vụ đề xuất bảng tin, và trợ lý AI Chat.
- Hệ thống quản trị tập trung cho Admin (quản lý người dùng, kiểm duyệt bài viết/kháng cáo/hashtag, quản lý nhóm, hỗ trợ người dùng, chat nội bộ Admin, giám sát AI và hoạt động hệ thống).

> [!IMPORTANT]
> **Độ lệch định vị chiến lược (Positioning Gap):** Khi đối chiếu hiện trạng với định hướng mục tiêu **"Website chia sẻ kiến thức và bài viết"**, nền tảng hiện tại thiên về **mạng xã hội giao tiếp tổng hợp (Social Feed + Chat)** hơn là một nền tảng tri thức. Hệ thống thiếu cấu trúc bài viết dài/chuyên sâu (tiêu đề, Markdown/Rich Text, mục lục), thiếu chế độ đọc công khai cho khách (Guest), thiếu danh mục/chủ đề công khai cho người đọc, thiếu tính năng lưu bài viết (Bookmark bị lỗi 404/501) và thiếu cơ chế theo dõi một chiều (Follow tác giả/chủ đề). Ngược lại, dự án tuân thủ tốt phạm vi phi thương mại (không có giỏ hàng, thanh toán hay Cyber Key).

### 1.2. Các vai trò người dùng thực tế

Kiểm tra toàn bộ mã nguồn xác định **chỉ tồn tại 2 vai trò hệ thống**, không có vai trò `STAFF` hay `MODERATOR` ở tầng phân quyền hệ thống:

1. **Vai trò hệ thống (`UserRole`):**
   - `CLIENT`: Người dùng cộng đồng (đăng bài, tương tác, kết bạn, tham gia hội nhóm, nhắn tin, gửi yêu cầu hỗ trợ, dùng AI Chat).
   - `ADMIN`: Quản trị viên hệ thống (truy cập Trung tâm Quản trị `/admin`, quản lý người dùng, kiểm duyệt nội dung/kháng cáo/hashtag/nhóm, xử lý hỗ trợ, chat nội bộ Admin, cấu hình & theo dõi AI, xem thống kê).
   - **Bằng chứng:** `UserRole` enum tại [role.enum.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/common/enums/role.enum.ts#L1-L4), [api.types.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/core/types/api.types.ts#L37), và [user.entity.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/entities/user.entity.ts#L44-L50).
   - **Lệch tài liệu:** [PRODUCT.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/PRODUCT.md#L33) và [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md#L23) vẫn đề cập vai trò `STAFF`, nhưng tìm kiếm toàn bộ `lyora_backend/src` và `lyora_web/src` trả về **0 kết quả** cho `STAFF`.
2. **Các vai trò ngữ cảnh (Contextual Roles) bên trong từng module:**
   - **Hội nhóm cộng đồng (`GroupMemberRole`):** `OWNER`, `ADMIN`, `MEMBER` ([group.enums.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/groups/enums/group.enums.ts)) — chưa có vai trò `MODERATOR`.
   - **Hội thoại chat nhóm (`ConversationMemberRole`):** `OWNER`, `MEMBER` ([conversation-member-role.enum.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/conversations/enums/conversation-member-role.enum.ts)).
   - **Kênh hỗ trợ & Chat nội bộ Admin (`SupportConversationMemberRole`):** `CLIENT`, `PRIMARY_ADMIN`, `ADMIN_COLLABORATOR` (`lyora_backend/src/modules/support/enums/support.enums.ts`).
   - **Telemetry AI (`AiActorRole`):** `CLIENT`, `ADMIN`, `SYSTEM` (`lyora_backend/src/modules/ai/enums/ai-telemetry.enums.ts`).

### 1.3. Kiến trúc tổng quan & Quy mô mã nguồn

- **Kiến trúc Monorepo:**
  - **Backend (`lyora_backend`):** NestJS 11, TypeScript 5.9, TypeORM 0.3, PostgreSQL, Redis 7 (`ioredis` có cơ chế fallback về `Map`/`Set` trong bộ nhớ tại [redis.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/redis/redis.service.ts)), Socket.IO (`/realtime`), Cloudinary, Nodemailer, `@google/genai`.
  - **Frontend (`lyora_web`):** React 19, TypeScript 5.9, Vite 8, TailwindCSS 4, TanStack Query 5 (`staleTime` 10 phút, `gcTime` 15 phút), Zustand 5, React Router 7, Zod 4, Axios 1.13 (kèm hàng đợi làm mới token khi gặp 401). Áp dụng **Single Theme (Light Mode)** và **100% tiếng Việt trực tiếp** (không i18n).
- **Số liệu kiểm kê mã nguồn thực tế:**
  - **Backend:** **310** tệp `.ts`, **18** module trong `lyora_backend/src/modules/` (`admin-ai`, `ai`, `ai-chat`, `auth`, `blocks`, `conversations`, `friends`, `groups`, `hashtags`, `health`, `mail`, `messages`, `notifications`, `platform-activity`, `posts`, `realtime`, `support`, `users`), **20** HTTP controllers (19 module controllers + `AppController`), **1** WebSocket Gateway (`RealtimeGateway`), **31** entity bảng dữ liệu (+ `AbstractBaseEntity` = 32 tệp `.entity.ts`), **25** tệp migration (trong đó có 2 cặp trùng timestamp: `1732000013000` và `1732000022000`).
  - **Frontend:** **426** tệp nguồn (`.ts`, `.tsx`, `.js`, `.jsx`), **14** feature trong `lyora_web/src/features/` (`admin-ai`, `ai-chat`, `auth`, `blocks`, `conversations`, `friends`, `groups`, `hashtags`, `messages`, `notifications`, `posts`, `support`, `system`, `user`), **4** nhánh UI trong `lyora_web/src/ui/` (`admin`, `auth`, `client`, `shared`), **26** route màn hình đang hoạt động (3 auth + 12 client + 11 admin) cùng 3 route chuyển hướng cũ (`/posts/:postId`, `/profile`, `/profile/:userId`) tại [AppRoutes.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/routes/AppRoutes.tsx).
- **Cơ chế xác thực & phân quyền:**
  - Backend đăng ký 3 Global Guards trong [app.module.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/app.module.ts#L107-L118): `ThrottlerGuard` → `JwtAuthGuard` → `RolesGuard`, cùng `PlatformActivityInterceptor`. Mặc định mọi HTTP route yêu cầu JWT hợp lệ và chưa bị blacklist trong Redis trừ khi gắn `@Public()`; nếu route không gắn `@Roles(...)` thì `RolesGuard` cho phép cả `CLIENT` và `ADMIN`.
  - [main.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/main.ts#L61-L67) cấu hình `helmet()`, CORS và `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`. Lưu ý: Backend **không** gọi `app.setGlobalPrefix('api')` (khác với mô tả `:3000/api` trong [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md#L131)).
  - Frontend bảo vệ route qua `GuestRoute` ([GuestRoute.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/core/guards/GuestRoute.tsx)) và `RoleRoute` ([RoleRoute.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/core/guards/RoleRoute.tsx)). Cả phân hệ Client (`/`) và Admin (`/admin`) đều `requireAuth={true}`; chưa có cơ chế truy cập công khai cho khách vãng lai.

### 1.4. Bảng tổng quan các nhóm nghiệp vụ chính

| STT | Nhóm nghiệp vụ | Module Backend | Feature / UI Frontend | Đánh giá tổng quan |
|---|---|---|---|---|
| 1 | Tài khoản & Xác thực | `auth`, `mail` | `features/auth`, `ui/auth` | **Một phần** (thiếu đổi mật khẩu khi đăng nhập, quản lý phiên, xóa tài khoản) |
| 2 | Hồ sơ cá nhân | `users`, `auth` | `features/user`, `ui/client/profile` | **Một phần** (Client khá đầy đủ trừ tab Dấu ấn & Đã lưu; **Admin chưa có UI hồ sơ cá nhân**) |
| 3 | Bài viết & Nội dung | `posts`, `ai` | `features/posts`, `ui/client/{home,videos,post-detail}` | **Một phần** (tốt cho feed ngắn; thiếu tiêu đề/Markdown, bookmark lỗi 404/501, draft local-only) |
| 4 | Danh mục, Chủ đề & Hashtag | `hashtags`, `posts` (tagging) | `features/hashtags`, `ui/client/hashtag`, `ui/admin/posts` | **Một phần** (Hashtag hoàn chỉnh; Chủ đề 20 `POST_TOPICS` mới chạy ngầm nội bộ, chưa mở cho user) |
| 5 | Tìm kiếm, Lọc & Sắp xếp | `posts`, `friends`, `groups`, `hashtags` | `ui/client/search`, `ClientLayout` | **Một phần** (tìm được 4 loại đối tượng; thiếu bộ lọc ngày/chủ đề/tác giả/media và sort nâng cao) |
| 6 | Tương tác bài viết | `posts` | `features/posts`, `ui/client/home`, `post-detail` | **Một phần** (6 cảm xúc, comment 2 cấp, share; thiếu sửa/xóa comment phía Client, lỗi bookmark) |
| 7 | Kết nối & Chặn người dùng | `friends`, `blocks` | `features/{friends,blocks}`, `ui/client/{friends,blocked-users}` | **Một phần** (kết bạn & chặn 2 chiều hoạt động; thiếu danh sách lời mời đã gửi, thiếu Follow 1 chiều) |
| 8 | Hội nhóm cộng đồng | `groups` | `features/groups`, `ui/{client,admin}/groups` | **Hoàn chỉnh** ở luồng cốt lõi (thiếu danh mục nhóm, vai Moderator, cấm/ban thành viên) |
| 9 | Tin nhắn & Realtime | `conversations`, `messages`, `realtime` | `features/{conversations,messages}`, `ui/{client,admin}/messages` | **Một phần** (chat 1-1, nhóm, AI, reply, media tốt; thiếu tệp tài liệu, sửa/thu hồi, **gọi thoại/video = 0%**) |
| 10 | Thông báo | `notifications`, `realtime` | `features/notifications`, `ClientLayout`, `AdminHeader` | **Một phần** (realtime tốt; Client chỉ có popover 30 mục; thiếu xóa & cấu hình thông báo) |
| 11 | Kiểm duyệt & Vi phạm | `posts` (moderation/appeals), `hashtags`, `users`, `groups` | `ui/admin/{posts,users,groups}`, `PostAppealModal` | **Một phần** (AI queue & kháng cáo tốt; **thiếu hoàn toàn Client báo cáo vi phạm**, `/admin/reports` chưa mở) |
| 12 | Hỗ trợ người dùng | `support` | `features/support`, `ui/{client,admin}/support` | **Một phần** (phiếu hỗ trợ & chat 2 chiều tốt; thiếu đánh giá CSAT và FAQ/Trung tâm trợ giúp) |
| 13 | Quản trị hệ thống & AI | `users`, `admin-ai`, `ai-chat` | `features/{user,admin-ai,ai-chat}`, `ui/admin/{users,ai}`, `ui/shared/ai-chat` | **Một phần** (Quản lý AI & User tốt; thiếu `/admin/comments`, `/admin/settings`, Audit Log, phân cấp Super Admin) |
| 14 | Thống kê & Hạ tầng | `platform-activity`, `health` | `features/system`, `ui/admin/{dashboard,analytics}` | **Một phần** (Dashboard dữ liệu thật; `/admin/analytics` chỉ có AI; `/health` liveness-only) |

---

## PHẦN II - DANH SÁCH TÍNH NĂNG HIỆN CÓ

Quy ước nhãn trạng thái xuyên suốt báo cáo:
- **Hoàn chỉnh:** Hoạt động đầy đủ xuyên suốt Frontend → Backend → Database.
- **Một phần:** Có luồng chạy được nhưng thiếu tính năng con hoặc thiếu kết nối một phần.
- **Chỉ có UI (chưa có BE):** Có giao diện/state giả lập ở Frontend nhưng Backend không có API/DB.
- **UI lỗi (gọi API 404/501):** UI có gắn nút/gọi API nhưng Backend không có endpoint hoặc trả lỗi chưa triển khai.
- **Chỉ có BE (chưa nối FE):** Có API/DB ở Backend nhưng chưa có giao diện sử dụng.
- **Chưa tồn tại:** Chưa triển khai ở cả Backend và Frontend.

### 2.1. Tài khoản & Xác thực

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Đăng ký tài khoản qua OTP Email | Gửi OTP 6 số (TTL 5 phút, cooldown 60s, tối đa 5 lần thử sai), tạo `User` với `UserRole.CLIENT` | Khách (`@Public`) | **Hoàn chỉnh** | [auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L23-L37), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L74-L100), `RegisterView` |
| Đăng nhập & cấp JWT kép | Xác thực `bcrypt`, chặn user `isActive=false` (trả `ACCOUNT_LOCKED` + lý do), cấp `accessToken` + `refreshToken` theo `sessionId` | Khách (`@Public`) | **Hoàn chỉnh** | [auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L39-L45), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L102-L131), `LoginView` |
| Quên & Đặt lại mật khẩu 3 bước | Gửi OTP → xác thực OTP lấy `resetToken` UUID → đặt lại mật khẩu và thu hồi toàn bộ session Redis | Khách (`@Public`) | **Hoàn chỉnh** | [auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L47-L69), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L133-L260), `ForgotPasswordView` |
| Làm mới phiên (Refresh Token Rotation) | Xoay vòng refresh token lưu trong Redis (`session:{userId}:{sessionId}`), Axios queue tự động xử lý 401 | Client, Admin | **Hoàn chỉnh** | [auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L71-L76), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L262-L310), `apiClient.ts` |
| Đăng xuất | Blacklist `accessToken` trong Redis theo TTL còn lại, thu hồi `sessionId`, đặt `isOnline=false` | Client, Admin | **Hoàn chỉnh** | [auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L78-L86), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L312-L343) |
| Đổi mật khẩu khi đang đăng nhập | Cho phép đổi mật khẩu bằng mật khẩu hiện tại | Client, Admin | **Chưa tồn tại** | Không có route `change-password` trong `AuthController` hay `UsersController` |
| Quản lý danh sách phiên/thiết bị | Xem các phiên đang đăng nhập và thu hồi từ xa (Redis đã lưu `user:sessions:{userId}`) | Client, Admin | **Một phần** (hạ tầng Redis có sẵn, thiếu API/UI) | [redis.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/redis/redis.service.ts#L220-L277) (chỉ có nút "Làm mới phiên ngay" ở [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L1037-L1049)) |
| Đóng / Xóa tài khoản cá nhân | Tự khóa hoặc xóa tài khoản | Client | **Chưa tồn tại** | Không có API/UI cho user tự đóng/xóa tài khoản |

### 2.2. Hồ sơ cá nhân

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Xem hồ sơ cá nhân & công khai | Xem trang `/me` hoặc `/:userId`, ẩn `email` & `phoneNumber` nếu không phải chính chủ, tôn trọng trạng thái chặn | Client (`/:userId`), BE mở cho Admin | **Một phần** (Client hoàn chỉnh; **Admin không có UI hồ sơ cá nhân**) | [users.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.controller.ts#L87-L92,L206-L214), [ProfileView.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileView.tsx) |
| Chỉnh sửa thông tin hồ sơ | Cập nhật `fullName`, `phoneNumber`, `bio` (<=300), `location`, `hometown`, `workplace`, `education`, `website` | Client (UI+BE), Admin (**Chỉ có BE**) | **Một phần** (Admin có API `PATCH /auth/me` & `PATCH /users/me/profile` nhưng không có UI) | [update-profile.dto.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/dto/update-profile.dto.ts), [ProfileEditModal.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileEditModal.tsx) |
| Tải lên & gỡ ảnh đại diện / ảnh bìa | Upload ảnh lên Cloudinary (`lyora/profiles`, tối đa 5MB), tự động gỡ cờ vi phạm khi đổi/gỡ ảnh | Client (UI+BE), Admin (**Chỉ có BE**) | **Một phần** (Admin thiếu UI; ngoài ra UI chỉ ghi JPG/PNG/WEBP trong khi BE cho phép thêm GIF) | [profile-media.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/services/profile-media.service.ts#L13-L20), [users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L167-L186) |
| Tab "Dấu ấn & Đã lưu" trên hồ sơ | Liệt kê bài được chia sẻ/gắn thẻ, bài đã yêu thích, bài đã lưu | Client | **Chỉ có UI (chưa có BE)** | [ProfileActivitySection.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileActivitySection.tsx#L139-L148), [profile.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/features/user/services/profile.service.ts#L138-L147) |
| Huy hiệu "Đã xác thực" trên hồ sơ | Hiển thị badge `"Đã xác thực"` khi `isOwnProfile === true` | Client | **Chỉ có UI (hardcoded)** | [ProfileHeader.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileHeader.tsx#L173-L177) (Entity `User` không có cột `isEmailVerified`) |

### 2.3. Bài viết, Nội dung & Khám phá kiến thức

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| CRUD bài viết ngắn (Plain text + Media) | Tạo, xem, sửa, xóa mềm bài viết (`content` tối đa 5000 ký tự, `visibility`: `PUBLIC`/`FRIENDS`/`PRIVATE`), đính kèm tối đa 8 ảnh/video/audio (25MB/tệp) hoặc ghi âm 60s | Client, Admin | **Hoàn chỉnh** (Lưu ý: `ClientPostDetailView` thiếu nút xóa bài) | `PostsController`, `PostsService`, `PostComposer`, `PostEditModal`, `ClientPostDetailView` |
| Tiêu đề bài viết & Markdown / Rich Text | Tiêu đề bài viết, định dạng văn bản giàu ngữ nghĩa (heading, code block, list, mục lục) | Client, Admin | **Chưa tồn tại** | [post.entity.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/posts/entities/post.entity.ts) chỉ có `content` text thuần; `SocialRichText` chỉ parse `#hashtag` và `@mention` |
| Bản nháp bài viết (Drafts) | Lưu nháp nội dung văn bản, visibility, mentions khi đang soạn bài | Client | **Chỉ có UI (`localStorage`)** | `post-feed.controller.ts` (`lyora:post-composer-draft`; không lưu DB, không lưu file media) |
| Lưu bài viết (Bookmark / Save) | Nút lưu bài viết trên `PostCard`/`ClientPostDetailView` và lọc `filter=saved` | Client | **UI lỗi (404 / 501)** | `PostCard.tsx`, `ClientPostDetailView.tsx`, `post.repository.ts` gọi `POST /posts/:id/bookmark` (không có BE); `posts.service.ts` ném `NotImplementedException` cho `filter='saved'` |
| Bảng tin đề xuất cá nhân hóa (AI Feed Ranking) | Chấm điểm bài viết 30 ngày theo tương tác, độ thân thiết tác giả, sở thích `topics` (suy giảm 0.97/ngày), phạt bài đã xem/ẩn, giữ đa dạng tác giả, cache `FeedSnapshot` Redis | Client | **Hoàn chỉnh** | `FeedRankingService`, `GET /posts?sort=recommended`, `HomeView` |
| Gợi ý nội dung bài viết bằng AI | Gợi ý nội dung bài viết theo `tone`, `topic`, nội dung hiện tại và media (tối đa 18MB), giới hạn quota/ngày theo Redis | Client, Admin | **Hoàn chỉnh** | `POST /posts/ai-suggestions`, `PostAiSuggestionService`, `PostAiSuggestionPanel` |
| Gắn chủ đề tự động bằng AI (`topics`) | Cron mỗi 2 phút gán 0–3 chủ đề trong 20 `POST_TOPICS` vào `post.topics` | Hệ thống / Admin AI | **Chỉ có BE (nội bộ)** | `PostTaggingService`, `post-topics.constant.ts` — chưa phơi bày ra API/UI lọc chủ đề |
| Kênh Video (`/videos`) | Trình phát video dọc theo trang, đa clip, tự động phát, PiP, bảng tương tác & bình luận bên cạnh | Client | **Một phần** (lỗi UI: `VideoCompanionPanel.tsx` dùng `post.comments` thay vì `visibleComments` nên bấm "Xem thêm bình luận" không hiện) | `GET /posts?mediaType=VIDEO`, `VideosView`, `VideoCompanionPanel.tsx` |
| Ẩn bài viết khỏi bảng tin cá nhân | Ẩn/bỏ ẩn bài không muốn thấy (`PostFeedback`) | Client | **Hoàn chỉnh** | `POST /posts/:id/hide`, `DELETE /posts/:id/hide`, `PostFeedback` |
| Lên lịch xuất bản, Phiên bản (Versioning), Chuỗi bài (Series), Bộ sưu tập, Bài nổi bật, Lịch sử đọc | Các nghiệp vụ phát triển nội dung kiến thức chuyên sâu | Client, Admin | **Chưa tồn tại** | Không có cột/entity/API/UI (chỉ có Redis `feed:seen` 3 ngày cho thuật toán feed, không phải lịch sử đọc của người dùng) |

### 2.4. Danh mục, Hashtag & Tìm kiếm

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Hashtag & Mention trong bài viết/bình luận | Trích xuất tối đa 20 `#hashtag`, gợi ý `#` và `@mention`, chặn hashtag `BLOCKED`, trang `/hashtag/:tag` (`latest`/`popular`) | Client | **Hoàn chỉnh** | `HashtagsController`, `HashtagsService`, `PostHashtag`, `PostMention`, `CommentMention`, `HashtagFeedView` |
| Hashtag thịnh hành (Trending) | Top hashtag nổi bật/nhiều bài (cache Redis 180s), hiển thị sidebar trang chủ | Client | **Hoàn chỉnh** | `GET /hashtags/trending`, `HomeView` |
| Quản trị Hashtag | Lọc/tìm kiếm/sắp xếp hashtag, gắn/gỡ nổi bật (`isFeatured`), kiểm duyệt `ACTIVE`/`MUTED`/`BLOCKED` | Admin | **Hoàn chỉnh** | `AdminHashtagsController`, `AdminHashtagsTab` |
| Theo dõi Hashtag / Danh mục chủ đề công khai | Theo dõi chủ đề quan tâm và lọc bài viết theo chuyên mục | Client, Admin | **Chưa tồn tại** | Chưa có bảng `user_followed_hashtags` hay danh mục công khai |
| Tìm kiếm nhanh & Trang `/search` | Gợi ý nhanh hashtag/bạn bè/mọi người + trang `/search` tìm kiếm mọi người, hội nhóm, hashtag, bài viết | Client | **Một phần** (thiếu bộ lọc theo ngày, tác giả, chủ đề, loại media và sắp xếp `popular` trên `/search`) | `ClientLayout`, `SearchResultsView`, `search.controller.ts` |

### 2.5. Tương tác, Kết bạn, Chặn & Hội nhóm

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Cảm xúc bài viết & bình luận | 6 loại cảm xúc (`LIKE`, `LOVE`, `HAHA`, `WOW`, `SAD`, `ANGRY`), danh sách người thả cảm xúc | Client | **Một phần** (Bài viết hoàn chỉnh; `reactToComment` trả thiếu `mentions` và chưa hỗ trợ `mode: 'set'`) | `POST /posts/:id/reactions`, `POST /posts/:id/comments/:commentId/reactions`, `posts.service.ts` |
| Bình luận 2 cấp | Bình luận kèm 1 ảnh/video và `@mention`, trả lời theo `parentId`, phân trang | Client | **Một phần** (Client **không có sửa/xóa bình luận** của mình; `PostDetailModal` không phân trang comment) | `POST /posts/:id/comments`, `GET /posts/:id/comments`, `PostDetailModal.tsx` |
| Chia sẻ lại bài viết (Repost / Copy Link) | Chia sẻ lên bảng tin (`FEED`, có AI moderation) hoặc sao chép liên kết (`LINK`), xem danh sách lượt chia sẻ | Client | **Hoàn chỉnh** | `POST /posts/:id/share`, `GET /posts/:id/shares`, `SharePostModal`, `PostSharesModal` |
| Đánh dấu bình luận hữu ích / Ghim bình luận | Tương tác chất lượng cao cho bình luận kiến thức | Client | **Chưa tồn tại** | Không có cột/API/UI |
| Kết bạn hai chiều | Gợi ý bạn bè, tìm thành viên, lời mời đã nhận, gửi/chấp nhận/hủy/từ chối/hủy kết bạn qua WebSocket | Client | **Một phần** (thiếu API/UI xem danh sách lời mời đã gửi; 4 REST mutation endpoint trong `FriendsController` không được FE dùng) | `FriendsController`, `RealtimeGateway`, `FriendsView`, `friends.repository.ts` |
| Theo dõi một chiều (Follow tác giả) | Theo dõi tác giả mà không cần kết bạn hai chiều | Client | **Chưa tồn tại** | Chỉ có `Friendship` hai chiều |
| Chặn người dùng hai chiều | Chặn/bỏ chặn, danh sách đã chặn (`/blocked-users`), ẩn bài viết, chặn DM/lời mời kết bạn/mention/hồ sơ | Client | **Một phần** (còn kẽ hở: chưa lọc comment của người bị chặn trên bài bên thứ 3 và trong `friendsPreview` của bên thứ 3) | `BlocksController`, `UserBlock`, `BlockedUsersView`, `posts.service.ts`, `users.service.ts` |
| Hội nhóm cộng đồng (Client) | Tạo/sửa/giải tán nhóm, `PUBLIC`/`PRIVATE`, `OPEN`/`APPROVAL_REQUIRED`/`QUESTIONS_REQUIRED`, mời bạn, duyệt thành viên, duyệt bài viết nhóm, ghim tối đa 3 bài, tab bài viết của tôi trong nhóm | Client | **Hoàn chỉnh** (chỉ thiếu danh mục nhóm, vai `MODERATOR`, và cấm/ban vĩnh viễn thành viên bị kick) | `GroupsController`, `Group`, `GroupMember`, `GroupsView`, `GroupDetailView` |
| Quản lý hội nhóm (Admin) | Thống kê nhóm, lọc/tìm kiếm, xem thành viên & bài viết, khóa/mở nhóm, gắn/gỡ cờ vi phạm nhóm & avatar/cover, xóa nhóm | Admin | **Hoàn chỉnh** (lưu ý `PATCH /admin/groups/:id/settings` chưa được UI gọi, UI dùng `PATCH /groups/:id`) | `AdminGroupsController`, `AdminGroupsView`, `AdminGroupDetailView` |

### 2.6. Tin nhắn, Hỗ trợ, Thông báo & Realtime

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Chat 1-1 & Chat nhóm (Social) | Tạo chat 1-1 (idempotent), tạo nhóm (3–100 thành viên), đổi tên, thêm/xóa thành viên, chuyển chủ nhóm, rời/giải tán | Client | **Một phần** (thiếu upload/đổi `avatarUrl` nhóm chat dù DB có cột; thiếu WS push khi đổi thành viên/tên nhóm) | `ConversationsController`, `Conversation`, `ConversationMember`, `MessagesPage` |
| Nhắn tin đa phương tiện & Realtime | Gửi text, ảnh, video, ghi âm (<=120s), chia sẻ bài viết, trả lời (reply), chuyển tiếp (forward), kho media, phân trang cursor, gõ phím, unread summary | Client, Admin | **Một phần** (thiếu gửi tệp tài liệu PDF/DOC, sửa/xóa/thu hồi tin nhắn, reaction tin nhắn, tìm kiếm tin nhắn, "Đã xem" cho người nhận) | `MessagesController`, `MessagesService`, `Message`, `RealtimeGateway`, `useRealtimeConversationChat.ts` |
| Kênh tin nhắn nội bộ & Outreach của Admin | Quản lý chat với Client (`SUPPORT`, `ADMIN_OUTREACH`), chat 1-1 & nhóm nội bộ giữa các Admin (`ADMIN_DIRECT`, `ADMIN_GROUP` có avatar), kèm kênh Lyora AI | Admin | **Hoàn chỉnh** (nhỏ: mọi thành viên `ADMIN_GROUP` đều đổi được tên/avatar nhóm) | `AdminSupportController`, `SupportConversation`, `AdminMessagesView` |
| Gọi thoại & Video trực tuyến | Được mô tả trong `PRODUCT.md` và `README.md` | Client | **Chưa tồn tại (0%)** | Không có WebRTC, không có signaling event trong `RealtimeGateway`, không có UI cuộc gọi |
| Hỗ trợ người dùng (Tickets & Outreach) | Tạo phiếu hỗ trợ 4 danh mục, nhận xử lý (pessimistic lock), chuyển trạng thái (`PENDING`→`IN_PROGRESS`→`RESOLVED`→`CLOSED`), tự khóa/mở chat, thêm/gỡ cộng tác viên Admin, lịch sử 14 hành động, outreach từ kháng cáo bài viết | Client, Admin | **Một phần** (thiếu đánh giá/CSAT sau giải quyết, thiếu FAQ/Trung tâm trợ giúp, thiếu đính kèm ảnh khi tạo phiếu) | `ClientSupportController`, `AdminSupportController`, `SupportRequest`, `SupportRequestHistory`, `ClientSupportView`, `AdminSupportView` |
| Thông báo cộng đồng & quản trị | 43 `NotificationType`, phát realtime `notification.created` / `notification.updated`, đánh dấu đọc / đọc tất cả, trang "Xem tất cả" phân trang/lọc cho Admin | Client, Admin | **Một phần** (Client chỉ có popover 30 thông báo gần nhất, chưa dùng `GET /notifications/all`; cả hai vai trò thiếu xóa thông báo & cấu hình tắt/bật thông báo) | `NotificationsController`, `Notification`, `AdminNotificationsModal`, `ClientLayout` |
| Trạng thái trực tuyến (Online Presence) | Theo dõi kết nối socket | Hệ thống | **Một phần** (`User.isOnline` chỉ đổi khi login/logout, không cập nhật theo WS connect/disconnect và không broadcast realtime) | [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L335,L387), `RealtimeGateway` |

### 2.7. Kiểm duyệt, Quản trị, AI & Thống kê

| Chức năng | Mô tả ngắn | Vai trò | Trạng thái | Bằng chứng source code |
|---|---|---|---|---|
| Kiểm duyệt AI trước khi đăng & Hàng chờ duyệt | Gemini kiểm duyệt `CREATE`/`UPDATE`/`SHARE`; nếu vi phạm/fallback sẽ chặn `422` và tạo `PostModerationReview` để Admin duyệt/từ chối | Client, Admin | **Một phần** (lỗi: `PostModerationReview` không lưu `groupId` nên duyệt bài nhóm bị chặn sẽ đăng thành bài cá nhân) | `PostAiModerationService`, `POST /posts/moderation-reviews`, `AdminAiModerationQueueTab` |
| Kiểm duyệt bài viết, bình luận & Kháng cáo | Admin ẩn/khôi phục/xóa bài, xóa bình luận, gắn/gỡ cờ vi phạm bài viết, xử lý kháng cáo kèm bằng chứng; Client gửi kháng cáo | Client, Admin | **Một phần** (cờ vi phạm bài viết thiếu UI trong `ui/admin/posts`, chỉ có ở `ui/admin/users` & `ui/admin/groups`; `/admin/comments` đang `Chưa mở`) | `AdminPostsController`, `PostAppeal`, `AdminPostsView`, `PostAppealModal`, `adminNav.ts` |
| Báo cáo nội dung vi phạm từ người dùng | Người dùng báo cáo bài viết, bình luận, nhóm hoặc tài khoản vi phạm | Client, Admin | **Chưa tồn tại** | Không có entity/endpoint báo cáo; mục `/admin/reports` trong [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L93-L98) gắn `implemented: false` (`Chưa mở`) |
| Quản trị tài khoản người dùng | Danh sách lọc/tìm kiếm/sắp xếp, tạo tài khoản (`CLIENT`/`ADMIN`), khóa/mở khóa (kèm lý do), cờ vi phạm avatar/cover, xem online status | Admin | **Một phần** (thiếu sửa thông tin user, đổi role, xóa user, và chưa ngăn Admin gắn cờ ảnh lên Admin khác) | `UsersController`, `AdminUsersView`, `AdminUserDetailView`, `CreateUserModal`, `LockUserModal` |
| Trợ lý AI Chat | Streaming Socket.IO, tách Knowledge Base theo vai trò (`client`/`admin`/`common`), nhận tối đa 4 ảnh/1 audio, **hỗ trợ tóm tắt bài viết chia sẻ** | Client, Admin | **Hoàn chỉnh** | `AiChatController`, `AiChatService`, `AiKnowledgeRetriever`, `AiChatWorkspace` |
| Quản trị tính năng AI & Phân tích AI | Bật/tắt 5 tính năng AI, chỉnh quota/token/failMode, health check Gemini, chạy tagging thủ công, biểu đồ & xuất CSV nhật ký | Admin | **Hoàn chỉnh** (chỉ xuất CSV, chưa có JSON; model đọc chỉ-đọc từ `.env`) | `AdminAiController`, `AiFeatureSetting`, `AiUsageLog`, `AdminAiView`, `AdminAnalyticsView` |
| Dashboard & Thống kê hoạt động hệ thống | Thống kê User, Post, AI, Top bài viết yêu thích theo tháng, hoạt động theo giờ (`PlatformActivityHourly`, cron 1 phút), kiểm tra `/health` | Admin | **Một phần** (Dashboard thiếu thống kê Group; `/admin/analytics` chỉ có số liệu AI; `/health` chưa kiểm tra DB/Redis) | `PlatformActivityController`, `HealthController`, `DashboardView`, `AdminAnalyticsView` |
| Cài đặt hệ thống & Nhật ký thao tác Admin | Bật/tắt tính năng toàn trang web và lưu Audit Log hành động quản trị | Admin | **Chưa tồn tại** | Mục `/admin/settings` trong [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L120-L125) gắn `implemented: false` (`Chưa mở`) |

---

## PHẦN III - ĐÁNH GIÁ HỒ SƠ VÀ TÀI KHOẢN CÁ NHÂN

Hạng mục này được đánh giá tách biệt hoàn toàn giữa **Client** và **Admin** (không nhầm lẫn giữa tài khoản cá nhân của Admin với chức năng quản trị tài khoản Client tại `/admin/users`).

### 3.1. Đánh giá chuyên sâu: Client (`CLIENT`)

#### A. Quản lý hồ sơ cá nhân
- **Xem hồ sơ cá nhân & hồ sơ công khai:** Hoạt động đầy đủ tại `/me` và `/:userId` ([AppRoutes.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/routes/AppRoutes.tsx#L250-L256), [ProfileView.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileView.tsx)). API `GET /users/me/profile` và `GET /users/:id/profile` ([users.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.controller.ts#L87-L92,L206-L214)) trả đầy đủ thông tin, kèm thống kê bạn bè, bạn chung và tự động ẩn `email`, `phoneNumber` nếu người xem không phải chủ sở hữu ([users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L256-L260)).
- **Chỉnh sửa thông tin cá nhân & giới thiệu:** Hoạt động qua `ProfileEditModal` ([ProfileEditModal.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileEditModal.tsx)) gọi `PATCH /users/me/profile` (`UpdateProfileDto` tại [update-profile.dto.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/dto/update-profile.dto.ts)). Cho phép cập nhật: `fullName` (2–150 ký tự), `phoneNumber` (8–20 ký tự), `bio` (tối đa 300 ký tự), `location`, `hometown`, `workplace`, `education` (tối đa 120 ký tự mỗi trường), `website` (kiểm tra URL hợp lệ, chặn `javascript:`/`data:`).
- **Thay đổi & gỡ ảnh đại diện / ảnh bìa:** Hoạt động qua `POST /users/me/media` ([profile-media.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/services/profile-media.service.ts)), lưu lên Cloudinary thư mục `lyora/profiles` (giới hạn 5MB). Khi Client thay đổi hoặc gỡ ảnh đã bị Admin gắn cờ vi phạm, [users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L167-L186) tự động xóa cờ vi phạm. *Lưu ý nhỏ:* giao diện [ProfileEditModal.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileEditModal.tsx#L80) ghi nhận `"Định dạng JPG, PNG, WEBP (tối đa 5MB)"` nhưng Backend cho phép thêm `image/gif`.
- **Xem bài viết của bản thân & sao chép liên kết hồ sơ:** Hiển thị tại `ProfileOverviewSection` (`GET /posts?authorId=...`), hỗ trợ sửa/xóa/kháng cáo bài viết bị ẩn và nút `"Sao chép liên kết"` trên `ProfileHeader`.

#### B. Quản lý tài khoản & Bảo mật
- **Quên mật khẩu & Đăng xuất:** Hoạt động đầy đủ (`/forgot-password` qua `GuestRoute` với OTP email 3 bước; nút `"Đăng xuất"` trong menu tài khoản của [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L867-L886) gọi `POST /auth/logout` thu hồi session và blacklist access token).
- **Những lỗ hổng/thiếu sót nghiêm trọng phía Client:**
  1. **Không có đổi mật khẩu khi đang đăng nhập:** Không tồn tại API hoặc giao diện đổi mật khẩu bằng mật khẩu cũ. Client muốn đổi mật khẩu bắt buộc phải đăng xuất ra luồng Quên mật khẩu.
  2. **Không có quản lý phiên đăng nhập / thiết bị:** Dù `RedisService` lưu danh sách `sessionId` theo user (`user:sessions:{userId}`), không có endpoint `GET /auth/sessions` hay `DELETE /auth/sessions/:id`. Menu `"Cài đặt & quyền riêng tư"` tại [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L1024-L1050) chỉ có nút `"Làm mới phiên ngay"` (refresh token hiện tại).
  3. **Không có đóng / xóa tài khoản:** Không có API/UI để Client tự vô hiệu hóa hoặc xóa tài khoản.
  4. **Huy hiệu `"Đã xác thực"` bị hardcode:** [ProfileHeader.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileHeader.tsx#L173-L177) luôn hiển thị badge `"Đã xác thực"` cho mọi chủ hồ sơ dù [user.entity.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/entities/user.entity.ts) không có cột `isEmailVerified` hay `emailVerifiedAt`, và người dùng cũng không thể đổi email.

#### C. Quản lý trải nghiệm cá nhân
- **Đã triển khai:** Quản lý bài viết đã đăng (tuy nhiên `ClientPostDetailView` thiếu nút xóa bài), quản lý danh sách bạn bè (`ProfileFriendsSection`, `/friends`), quản lý danh sách đã chặn (`/blocked-users`), và cài đặt trợ năng cục bộ (cỡ chữ Mặc định/Lớn hơn, giảm chuyển động tại [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L892-L980)).
- **Chưa hoàn thiện / Gãy luồng:**
  - **Tab `"Dấu ấn & Đã lưu"` (`ProfileActivitySection`):** Chỉ có giao diện. Hàm `getProfileActivity` trong [profile.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/features/user/services/profile.service.ts#L138-L147) trả về rỗng hoàn toàn (`tagged: [], reacted: [], saved: [], authored: []`), và [ProfileActivitySection.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileActivitySection.tsx#L139-L148) tự hiển thị thông báo các tính năng này chưa được máy chủ hỗ trợ.
  - **Lưu bài viết (Bookmark):** Nút lưu trên `PostCard` và `ClientPostDetailView` gọi `POST /posts/:id/bookmark` dẫn tới lỗi 404.
  - **Quản lý bình luận của bản thân, danh sách theo dõi, cấu hình quyền riêng tư hồ sơ và cấu hình thông báo:** Hoàn toàn chưa tồn tại.

---

### 3.2. Đánh giá chuyên sâu: Admin (`ADMIN`)

#### A. Quản lý hồ sơ cá nhân của Admin
> [!WARNING]
> **Khoảng trống lớn nhất ở phân hệ tài khoản:** Admin **có đầy đủ API Backend** để tự quản lý hồ sơ cá nhân nhưng **hoàn toàn không có giao diện (UI)** để xem và chỉnh sửa hồ sơ của chính mình.

- **Bằng chứng Backend:** Các endpoint `GET /auth/me`, `PATCH /auth/me` ([auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts#L88-L101)), `GET /users/me/profile`, `PATCH /users/me/profile`, `POST /users/me/media` ([users.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.controller.ts#L87-L130)) đều mở cho `@Roles(UserRole.CLIENT, UserRole.ADMIN)`.
- **Bằng chứng Frontend thiếu UI:**
  - [AppRoutes.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/routes/AppRoutes.tsx#L262-L363) không có route nào dành cho hồ sơ cá nhân của Admin (ví dụ `/admin/profile` hay `/admin/account`).
  - [RoleRoute.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/core/guards/RoleRoute.tsx#L34-L40) và [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L47-L49) chặn cứng Admin truy cập `/me` (chuyển hướng về `/admin`).
  - Footer tài khoản trong [AdminSidebar.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/components/AdminSidebar.tsx#L148-L252) chỉ hiển thị chữ cái đầu tên (`initial` — **thậm chí không hiển thị `avatarUrl`**), `displayName`, `userEmail`, và menu thả lên chỉ có duy nhất một nút `"Đăng xuất"`.
  - Admin chỉ có thể xem thông tin của chính mình một cách gián tiếp (ở chế độ chỉ đọc) bằng cách mở `/admin/users/:selfId` — vốn là màn hình kiểm duyệt người dùng ([AdminUserDetailView.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/users/AdminUserDetailView.tsx#L390-L396)), không có bất kỳ nút chỉnh sửa họ tên, ảnh đại diện, ảnh bìa, bio hay số điện thoại liên hệ nào.

#### B. Quản lý tài khoản & Bảo mật của Admin
- **Đăng xuất & Quên mật khẩu:** Có (đăng xuất từ `AdminSidebar`; quên mật khẩu hoạt động khi chưa đăng nhập qua `/forgot-password` vì `AuthService.sendForgotPasswordOtp` không phân biệt role, chỉ kiểm tra `isActive`).
- **Chưa tồn tại cho Admin:** Đổi mật khẩu khi đang đăng nhập, quản lý phiên/thiết bị đăng nhập, xác minh email/đổi email, làm mới phiên thủ công trên UI, xác thực hai lớp (2FA).

#### C. Quản lý quyền & Thông tin quản trị
- **Xem vai trò & quyền hạn:** Admin chỉ thấy nhãn vai trò `"Quản trị"` một cách gián tiếp trên header/sidebar hoặc trang chi tiết `/admin/users/:selfId`; chưa có trang liệt kê rõ vai trò và ma trận quyền hạn.
- **Bảo vệ chống tự nâng quyền / tự chỉnh sửa trái phép:**
  - **Điểm tốt:** `UpdateProfileDto` ([update-profile.dto.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/dto/update-profile.dto.ts)) không chứa trường `role`, `isActive`, `email`, `passwordHash` và `main.ts` bật `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`, đồng thời không có API cập nhật `role` người dùng. Do đó Admin **không thể** tự sửa quyền của bản thân hoặc người khác qua HTTP API.
  - **Điểm bất cập trong phân cấp quản trị:** Hệ thống chỉ có một cấp `ADMIN` duy nhất (không có `SUPER_ADMIN` hay `MODERATOR`). Hàm `lockUser` ([users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L575-L589)) cấm Admin tự khóa mình và cấm khóa tài khoản `ADMIN` khác. Tuy nhiên, `POST /users` + [CreateUserModal.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/users/CreateUserModal.tsx#L238-L289) cho phép **mọi Admin tạo thêm tài khoản `ADMIN` mới** mà không cần `SUPER_ADMIN`, và một khi đã tạo thì **không có cách nào khóa, hạ quyền hay xóa tài khoản `ADMIN` đó** từ ứng dụng. Ngoài ra, `flagAvatarViolation` / `flagCoverViolation` ([users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L609-L701)) không kiểm tra `target.role === UserRole.ADMIN`, cho phép một Admin gắn cờ vi phạm lên ảnh đại diện/ảnh bìa của Admin khác (trên UI `AdminUserDetailView` cũng chưa ẩn nút này với Admin).

---

### 3.3. Bảng đối chiếu bắt buộc: Hồ sơ & Tài khoản cá nhân (Client vs Admin)

| STT | Chức năng | Client | Admin | Đánh giá chi tiết & Bằng chứng |
|---|---|---|---|---|
| 1 | Xem hồ sơ cá nhân | **Hoàn chỉnh** | **Chỉ có BE (thiếu UI chuyên biệt)** | Client: `/me`, `ProfileView`. Admin: có `GET /auth/me`, `GET /users/me/profile` nhưng không có `/admin/profile`; chỉ xem gián tiếp chỉ-đọc qua `/admin/users/:selfId` (`AdminUserDetailView`). |
| 2 | Chỉnh sửa họ tên | **Hoàn chỉnh** | **Chỉ có BE (chưa nối FE)** | Client: `ProfileEditModal` → `PATCH /users/me/profile`. Admin: BE cho phép `PATCH /users/me/profile` & `PATCH /auth/me` nhưng Admin UI không có form sửa. |
| 3 | Thay đổi ảnh đại diện | **Hoàn chỉnh** | **Chỉ có BE (chưa nối FE)** | Client: `ProfileEditModal` → `POST /users/me/media` + `PATCH /users/me/profile`. Admin: BE hỗ trợ `ADMIN` nhưng Admin UI không có nút upload và `AdminSidebar` chỉ hiện chữ cái đầu. |
| 4 | Chỉnh sửa Bio | **Hoàn chỉnh** | **Chỉ có BE (chưa nối FE)** | Client: `ProfileEditModal` (`bio` tối đa 300 ký tự). Admin: chỉ có trên `UpdateProfileDto` BE, không có Admin UI. |
| 5 | Đổi mật khẩu (khi đã đăng nhập) | **Chưa tồn tại** | **Chưa tồn tại** | Cả BE và FE đều không có endpoint/form đổi mật khẩu bằng mật khẩu cũ. |
| 6 | Khôi phục mật khẩu (Quên mật khẩu) | **Hoàn chỉnh** | **Hoàn chỉnh** (qua trang Guest) | `POST /auth/forgot-password/{send-otp,verify-otp,reset}` & `ForgotPasswordView` dùng chung khi đã đăng xuất (với Admin nên bổ sung cơ chế bảo vệ/xác nhận bổ sung). |
| 7 | Đăng xuất | **Hoàn chỉnh** | **Hoàn chỉnh** | `POST /auth/logout` blacklist access token, thu hồi `sessionId` trong Redis, đặt `isOnline=false`. Client: `ClientLayout`; Admin: `AdminSidebar`. |
| 8 | Quản lý phiên đăng nhập / thiết bị | **Một phần** (rất hạn chế) | **Chưa tồn tại** (ở UI) | Redis lưu `user:sessions:{userId}`, nhưng không có API liệt kê hay thu hồi từng thiết bị. Client chỉ có nút `"Làm mới phiên ngay"` (`ClientLayout.tsx:1037`); Admin không có UI. |
| 9 | Xóa / đóng tài khoản | **Chưa tồn tại** | **Không phù hợp** (tự xóa) | Client chưa có chức năng tự đóng/xóa tài khoản. Với Admin, không nên tự xóa tài khoản (phải do Super Admin thu hồi/hạ quyền). |
| 10 | Cấu hình thông báo | **Chưa tồn tại** | **Chưa tồn tại** | Không có bảng/API/UI tắt-bật thông báo theo loại sự kiện, email hay realtime. |
| 11 | Cấu hình quyền riêng tư hồ sơ | **Chưa tồn tại** | **Không phù hợp** | Client chỉ ẩn cứng `email`/`phoneNumber` ở `UsersService.getPublicProfile`; chưa có cài đặt ẩn bạn bè, chọn ai được nhắn tin/kết bạn. Admin không có hồ sơ công khai mạng xã hội. |
| 12 | Xem lịch sử hoạt động cá nhân | **Chỉ có UI (chưa có BE)** | **Chưa tồn tại** | Client: tab `"Dấu ấn & Đã lưu"` (`ProfileActivitySection.tsx`) luôn rỗng vì `profile.service.ts:138-147` trả mảng rỗng. Admin: không có Nhật ký thao tác quản trị (Audit Log) cá nhân hay hệ thống. |
| 13 | Thay đổi ảnh bìa (Cover) *(bổ sung)* | **Hoàn chỉnh** | **Chỉ có BE** (không cần thiết cao) | Client có upload/gỡ `coverUrl`. Với Admin chỉ cần ảnh đại diện nhận diện ở bảng điều khiển, ảnh bìa không bắt buộc. |
| 14 | Thông tin mở rộng (SĐT, nơi ở, công việc, học vấn, website) *(bổ sung)* | **Hoàn chỉnh** | **Chỉ có BE (chưa nối FE)** | Client có đầy đủ trong `ProfileEditModal` & `ProfileAboutSection`. Admin nên được chỉnh tối thiểu họ tên, SĐT/liên hệ nội bộ, chức danh công việc (`workplace`), giới thiệu ngắn. |
| 15 | Xác minh & đổi Email tài khoản *(bổ sung)* | **Một phần** (chỉ xác thực OTP lúc đăng ký; badge `"Đã xác thực"` bị hardcode) | **Chưa tồn tại** | Không có cột `isEmailVerified` trong `User` entity, không có luồng đổi email có xác thực OTP. |
| 16 | Quản lý bài viết đã đăng *(bổ sung)* | **Hoàn chỉnh** (trừ thiếu nút xóa ở `ClientPostDetailView`) | **Hoàn chỉnh** (ở phạm vi bài Admin đăng trong `/admin/posts`) | Client quản lý bài tại `ProfileOverviewSection`. Admin đăng và quản lý bài chính thức tại `AdminPostsView` (`authorRole=ADMIN`). |
| 17 | Lưu bài viết (Bookmark) *(bổ sung)* | **UI lỗi (404 / 501)** | **Không phù hợp** | Client bấm Lưu bị 404 (`POST /posts/:id/bookmark` không tồn tại) và `filter=saved` trả 501. |
| 18 | Quản lý bình luận của bản thân *(bổ sung)* | **Chưa tồn tại** | **Không phù hợp** | Client không xem được lịch sử bình luận và cũng không thể sửa/xóa bình luận của mình. |
| 19 | Quản lý danh sách đã chặn *(bổ sung)* | **Hoàn chỉnh** | **Không phù hợp** | Client có `/blocked-users` (`BlocksController`). Admin không được phép dùng `BlocksController` (`@Roles(CLIENT)`). |
| 20 | Xem vai trò & quyền hạn cá nhân *(bổ sung)* | **Không cần thiết chi tiết** | **Một phần** | Admin chỉ thấy nhãn `"Quản trị"`, chưa có màn hình mô tả quyền hạn; bảo vệ chống tự đổi role ở BE đã hoạt động tốt. |
| 21 | Trợ năng hiển thị (cỡ chữ, giảm chuyển động) *(bổ sung)* | **Hoàn chỉnh** (client-side) | **Chưa tồn tại** | Client có trong `ClientLayout.tsx:892-980`; Admin chưa có. |
| 22 | Xem hồ sơ công khai của bản thân *(bổ sung)* | **Hoàn chỉnh** | **Không phù hợp** | Client xem được `/:userId`. Admin được tách biệt khỏi Cổng Người Dùng (`RoleRoute`), hợp lý về mặt phân tách cổng vận hành. |

### 3.4. Những điểm khác biệt hợp lý giữa Admin và Client

Khi thiết kế hoàn thiện cho hai vai trò, cần **giữ nguyên sự tách biệt hợp lý** thay vì sao chép nguyên xi hồ sơ Client sang Admin:
1. **Không đưa hồ sơ Admin thành trang mạng xã hội công khai:** Admin vận hành ở `/admin`; việc chặn Admin truy cập `/` và `/me` (`RoleRoute`) giúp tách bạch tài khoản cá nhân và tài khoản điều hành.
2. **Admin không có chức năng tự xóa tài khoản hay chặn người dùng (`Blocks`):** Tránh mất dấu kiểm toán (audit trail) và tránh xung đột khi Admin cần kiểm duyệt mọi tài khoản Client.
3. **Admin không được tự thay đổi `role` hay tự mở khóa:** Mọi thay đổi vai trò/khóa tài khoản Admin chỉ nên thuộc thẩm quyền `SUPER_ADMIN` (khi mở rộng phân cấp).
4. **Admin cần trang "Tài khoản & Hồ sơ cá nhân" (`/admin/profile`) tinh gọn:** Tập trung vào họ tên, ảnh đại diện, số điện thoại/chức danh nội bộ, giới thiệu ngắn, **đổi mật khẩu**, **quản lý phiên đăng nhập**, **xem vai trò/quyền hạn**, và **lịch sử thao tác quản trị của bản thân** — thay vì ảnh bìa, danh sách bạn bè hay tab dấu ấn mạng xã hội.

---

## PHẦN IV - BUSINESS GAP ANALYSIS

### 4.1. Độ lệch định vị: Mạng xã hội vs Website chia sẻ kiến thức và bài viết

| Trục nghiệp vụ | Hiện trạng của Lyora | Yêu cầu của Website chia sẻ kiến thức & bài viết | Khoảng trống (Business Gap) |
|---|---|---|---|
| **Cấu trúc bài viết** | Status ngắn tối đa 5000 ký tự, văn bản thuần + `#hashtag`/`@mention` | Có tiêu đề rõ ràng, định dạng Markdown/Rich Text (code block, heading, mục lục), thời gian đọc, bản nháp DB | Thiếu cấu trúc bài viết tri thức chuẩn mực; khó viết bài chuyên sâu |
| **Phân loại & Khám phá** | Hashtag + 20 `POST_TOPICS` chạy ngầm nội bộ cho feed ranking | Danh mục/chuyên mục công khai, gắn nhãn trình độ, chuỗi bài viết (Series), bộ sưu tập | Người đọc không duyệt được bài theo chuyên mục dù AI đã phân loại sẵn `post.topics` |
| **Quyền truy cập đọc** | Bắt buộc đăng nhập mới vào được `/` và `/post/:postId` (`RoleRoute`) | Khách vãng lai đọc được bài `PUBLIC`, chia sẻ liên kết mở được, chuẩn SEO | Không chia sẻ kiến thức ra ngoài cộng đồng/công cụ tìm kiếm được |
| **Lưu trữ & Tái sử dụng tri thức** | Nút Bookmark gọi API 404; không có lịch sử đọc hay bộ sưu tập | Lưu bài viết hoạt động thật, phân loại vào bộ sưu tập cá nhân, lưu lịch sử đã đọc | Người học không thể lưu giữ và hệ thống hóa bài viết hay |
| **Tương tác chất lượng** | 6 biểu tượng cảm xúc, bình luận 2 cấp (không sửa/xóa) | Đánh dấu bình luận hữu ích/đáp án chuẩn, sửa/xóa bình luận của mình | Khó chắt lọc thảo luận chuyên môn giá trị trong bài viết |
| **Kiểm soát chất lượng cộng đồng** | Client không thể báo cáo bài viết/bình luận vi phạm | Người đọc báo cáo nội dung sai lệch/vi phạm bản quyền/spam để Admin xử lý | Cộng đồng không tham gia giám sát chất lượng tri thức |

### 4.2. Độ lệch giữa Tài liệu dự án và Mã nguồn thực tế

1. **Gọi thoại & Video trực tuyến:** [PRODUCT.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/PRODUCT.md#L11,L16,L20,L25,L31,L56) và [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md#L3,L17,L34,L76) khẳng định có gọi thoại/video thời gian thực, nhưng thực tế **0% mã nguồn** (không có WebRTC, signaling hay UI).
2. **Vai trò `STAFF`:** Được ghi trong [PRODUCT.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/PRODUCT.md#L33) và [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md#L23) nhưng không tồn tại trong `UserRole` hay bất kỳ tệp code nào.
3. **Tiền tố API & Biến môi trường JWT:** [README.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/README.md#L131) ghi `:3000/api` nhưng [main.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/main.ts) không dùng `setGlobalPrefix('api')`. `README.md` liệt kê `JWT_EXPIRES_IN=7d` nhưng [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L378-L382) và [redis-keys.constant.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/common/constants/redis-keys.constant.ts#L29-L30) dùng hằng số cứng `7 * 24 * 3600` (7 ngày cho Access Token) và `30 * 24 * 3600` (30 ngày cho Refresh Token).
4. **Quy mô module trong `README.md`:** Chỉ liệt kê 5 module backend (`ai`, `auth`, `posts`, `users`, `health`) và 3 feature web, trong khi thực tế đã phát triển tới 18 module backend và 14 feature web.
5. **Chính sách Seed & Đồng bộ DB:** `lyora_backend/seed/users.seed.ts` cập nhật lại email đã tồn tại thay vì thuần chỉ insert mới; `lyora_backend/src/config/database.config.ts` bật `synchronize: true` khi `NODE_ENV=dev|development` dù có sẵn 25 file migration.

### 4.3. Những luồng nghiệp vụ chưa hoàn chỉnh, gãy kết nối FE↔BE và lỗi cụ thể

| Mức độ | Hạng mục & Bằng chứng cụ thể | Tác động nghiệp vụ & Bảo mật |
|---|---|---|
| **Critical** | **Access Token TTL 7 ngày & không kiểm tra `isActive` tại `JwtStrategy` / `RealtimeGateway`:** [jwt.strategy.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/strategies/jwt.strategy.ts#L24-L35) chỉ đọc payload JWT mà không kiểm tra `User.isActive`; `RealtimeGateway.handleConnection` không kiểm tra Redis token blacklist lẫn `User.isActive`. | Tài khoản bị Admin khóa (`lockUser`) hoặc đã đăng xuất vẫn có thể gọi HTTP API (nếu giữ access token) và kết nối WebSocket cho đến hết hạn 7 ngày. |
| **Critical** | **Hardcoded JWT Fallback Secret:** [jwt.strategy.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/strategies/jwt.strategy.ts#L13-L15) đặt chuỗi fallback `'lyora_super_secret_jwt_key_replace_in_production_2026'`. | Rủi ro giả mạo JWT nghiêm trọng nếu biến môi trường `JWT_SECRET` bị thiếu khi triển khai. |
| **Critical** | **Bookmark / Lưu bài viết bị gãy toàn phần:** `PostCard.tsx`, `ClientPostDetailView.tsx` và `post.repository.ts` gọi `POST /posts/:id/bookmark` (không tồn tại trên `PostsController` → 404); `posts.service.ts` trả `NotImplementedException` (501) khi `filter=saved`; `profile.service.ts:144` hardcode `saved: []`. | Nút "Lưu bài viết" hiển thị công khai trên UI nhưng luôn báo lỗi khi người dùng bấm. |
| **Critical** | **Thiếu hoàn toàn tính năng Báo cáo vi phạm từ Client:** Không có entity/endpoint/UI cho Client báo cáo bài viết, bình luận, nhóm hoặc người dùng; mục `/admin/reports` trong [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L93-L98) bị khóa `Chưa mở`. | Người dùng không thể báo cáo nội dung xấu lọt qua AI moderation; mọi xử lý chỉ thụ động chờ Admin tự đi tìm hoặc chờ AI chặn trước. |
| **High** | **Admin không có UI Hồ sơ cá nhân & đổi mật khẩu:** [AppRoutes.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/routes/AppRoutes.tsx), [AdminSidebar.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/components/AdminSidebar.tsx) thiếu hoàn toàn hồ sơ cá nhân; cả Client và Admin thiếu đổi mật khẩu khi đang đăng nhập. | Admin không thể tự cập nhật tên, avatar hay thông tin liên hệ qua giao diện dù Backend đã có API. |
| **High** | **Bài viết trong Hội nhóm bị mất `groupId` khi qua hàng chờ duyệt AI:** `PostModerationReview` (`post-moderation-review.entity.ts`) và `BlockedSubmissionSnapshot` (`posts.service.ts`) không lưu `groupId`. | Khi Admin duyệt bài bị AI chặn từ một Hội nhóm (`AdminAiModerationQueueTab`), bài viết được xuất bản thành bài cá nhân (`groupId: null`) thay vì đăng vào nhóm. |
| **High** | **`VideoCompanionPanel` không hiển thị bình luận tải thêm:** `VideoCompanionPanel.tsx` gán `visibleComments` ở dòng 157 nhưng dòng 178–197 lại lặp qua `post.comments`. | Người dùng bấm "Xem thêm bình luận" ở `/videos`, API trả về bình luận mới nhưng danh sách trên màn hình không cập nhật. |
| **High** | **`reactToComment` làm mất `@mention` và không hỗ trợ `mode: 'set'`:** `posts.service.ts` trả về `PostCommentResponse` thiếu `mentions` và từ chối `reactionType: null`. | Khi thả cảm xúc vào bình luận có gắn thẻ người dùng, highlight `@mention` biến mất khỏi UI cho tới khi tải lại trang. |
| **High** | **Lộ thông tin tài khoản (Email Enumeration & Lock Leak) ở Auth:** `sendForgotPasswordOtp` trả `404` nếu email không tồn tại, `sendRegisterOtp` trả `409` nếu đã tồn tại; `login` ([auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L108-L120)) kiểm tra `isActive` trước `bcrypt.compare`. | Kẻ tấn công có thể dò danh sách email hợp lệ và kiểm tra tài khoản có đang bị khóa (kèm lý do khóa) mà không cần biết đúng mật khẩu. |
| **High** | **Chặn người dùng còn kẽ hở ở bình luận & hồ sơ bên thứ 3:** `getComments`, `createComment`, `toggleCommentReaction` chỉ kiểm tra chặn với `post.authorId`, không kiểm tra với `comment.authorId`/`parentComment.authorId`; `buildProfileRelationshipSummary` ([users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L345-L420)) không lọc người bị chặn khỏi `friendsPreview` của bên thứ 3. | Hai người đã chặn nhau vẫn thấy và tương tác bình luận của nhau trên bài viết trong nhóm hoặc bài của bạn chung. |
| **Medium** | **Huy hiệu `"Đã xác thực"` giả trên hồ sơ & chưa cập nhật `User.isOnline` theo WebSocket:** [ProfileHeader.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileHeader.tsx#L173-L177) hardcode badge; `User.isOnline` chỉ đổi khi login/logout. | Người dùng đóng trình duyệt không bấm Đăng xuất mãi mãi hiển thị `isOnline: true`; badge xác thực không phản ánh dữ liệu thật. |
| **Medium** | **Chức năng UI/BE lệch pha hoặc chưa nối:** `PostRepository.getFriends` gọi `GET /posts/friends` (404); `FriendsController` có 4 REST mutation không dùng vì FE đi qua WebSocket; `GET /friends/requests/sent` chưa có; `AdminPostsService.getAppeals` tải toàn bộ `post_appeals` vào RAM để lọc/phân trang bằng JS; `PATCH /admin/groups/:id/settings` không được UI gọi; `GroupsController` thiếu `@Roles`; `ClientPostDetailView` thiếu nút xóa bài; `PostDetailModal` không phân trang bình luận; `ui/admin/posts` thiếu nút flag/unflag vi phạm; Client chưa nối `GET /notifications/all`. | Gây code chết, giảm hiệu năng khi dữ liệu tăng, và tạo trải nghiệm không nhất quán giữa các màn hình cùng tính năng. |
| **Medium** | **Vấn đề DB / Redis / Accessibility nhỏ:** Trùng timestamp migration (`1732000013000` và `1732000022000`); [redis.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/redis/redis.service.ts#L60) đặt `rejectUnauthorized: false` cho `rediss://`; [AdminSidebar.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/components/AdminSidebar.tsx#L100,L108) gán nhầm `aria-label` của Hỗ trợ cho cả badge Tin nhắn; 2 file stub chết `ui/client/messages/components/{ChatComposer,ChatMessageList}.tsx`; `SupportService.updateAdminGroupSubject` cho mọi thành viên đổi tên/avatar nhóm Admin. | Rủi ro xung đột thứ tự migration khi triển khai môi trường mới, suy giảm bảo mật TLS Redis và lỗi nhỏ về trợ năng/bảo trì. |

### 4.4. Những hạn chế ảnh hưởng đến trải nghiệm người dùng (UX)

1. **Client thiếu trung tâm thông báo đầy đủ:** Chỉ xem được tối đa 30 thông báo gần nhất trong popover, không có tìm kiếm hay lọc chưa đọc như bên Admin (`AdminNotificationsModal`).
2. **Client không sửa/xóa được bình luận đã đăng:** Nếu gõ nhầm hoặc muốn cập nhật nội dung bình luận kiến thức, người dùng không có cách tự sửa hay xóa (trừ khi nhờ Admin xóa).
3. **Bản nháp chỉ nằm ở `localStorage`:** Chuyển thiết bị hoặc xóa bộ nhớ trình duyệt sẽ mất bản nháp; hình ảnh/video đính kèm cũng không được lưu.
4. **Không có avatar và cập nhật realtime cho nhóm chat Social:** Dù bảng `conversations` có cột `avatar_url`, mọi nhóm chat cộng đồng đều không đặt được ảnh đại diện; đổi tên/thêm/xóa thành viên nhóm chat không tự cập nhật ngay qua WebSocket cho các thành viên khác.
5. **Trang `/admin` có 3 mục `"Chưa mở"`:** Quản lý bình luận (`/admin/comments`), Báo cáo & Kiểm duyệt (`/admin/reports`), Cài đặt hệ thống (`/admin/settings`) hiển thị trên sidebar nhưng bị khóa vô hiệu hóa, tạo cảm giác sản phẩm đang hoàn thiện dở dang.

---

## PHẦN V - ĐỀ XUẤT TÍNH NĂNG VÀ NGHIỆP VỤ MỚI

Các đề xuất dưới đây được chắt lọc bám sát đặc thù **"Website chia sẻ kiến thức và bài viết"**, phân biệt rõ 4 loại: `Missing Feature`, `Incomplete Feature`, `Improvement`, `New Business`, và sắp xếp ưu tiên từ trên xuống theo giá trị thực tiễn và khả năng kế thừa kiến trúc hiện có.

### 5.1. Bảng tổng hợp danh sách đề xuất (Xếp theo thứ tự ưu tiên)

| Mã | Tên tính năng | Phân loại | Nhóm | Đối tượng | Cần thiết | Phức tạp |
|---|---|---|---|---|---|---|
| **FEAT-001** | Đổi mật khẩu cho người dùng đã đăng nhập | `Incomplete Feature` | Hồ sơ & Tài khoản | Client, Admin | **Critical** | **Low** |
| **FEAT-002** | Cổng Hồ sơ & Tài khoản cá nhân Admin (`/admin/profile`) | `Incomplete Feature` | Hồ sơ & Tài khoản | Admin | **Critical** | **Low** |
| **FEAT-003** | Hoàn thiện Lưu bài viết (Bookmark) & Tab "Bài viết đã lưu" | `Incomplete Feature` | Đọc & Khám phá | Client | **Critical** | **Low** |
| **FEAT-004** | Hệ thống Báo cáo nội dung & tài khoản vi phạm (Client → Admin) | `Missing Feature` | Kiểm duyệt & Cộng đồng | Client, Admin | **Critical** | **Medium** |
| **FEAT-005** | Cứng hóa bảo mật JWT, trạng thái khóa & WebSocket Handshake | `Improvement` | Hồ sơ & Bảo mật | Hệ thống | **Critical** | **Medium** |
| **FEAT-006** | Chỉnh sửa & xóa bình luận của bản thân | `Incomplete Feature` | Tương tác | Client | **High** | **Low** |
| **FEAT-007** | Trang quản lý bình luận tập trung cho Admin (`/admin/comments`) | `Incomplete Feature` | Quản trị | Admin | **High** | **Low** |
| **FEAT-008** | Quản lý phiên đăng nhập & thiết bị (thu hồi phiên từ xa) | `Missing Feature` | Tài khoản & Bảo mật | Client, Admin | **High** | **Medium** |
| **FEAT-009** | Tiêu đề bài viết & Trình soạn thảo Markdown/Rich Text (Mục lục & Thời gian đọc) | `Missing Feature` | Nội dung kiến thức | Client, Admin | **High** | **Medium** |
| **FEAT-010** | Chế độ Đọc công khai cho Khách (Guest Access) & Tối ưu chia sẻ | `Missing Feature` | Đọc & Khám phá | Khách, Client | **High** | **Low-Medium** |
| **FEAT-011** | Hệ thống Danh mục / Chủ đề kiến thức công khai (từ 20 `POST_TOPICS`) | `Incomplete Feature` | Nội dung & Phân loại | Client, Admin | **High** | **Medium** |
| **FEAT-012** | Tìm kiếm nâng cao & Bộ lọc đa tiêu chí trên `/search` | `Incomplete Feature` | Đọc & Khám phá | Client | **High** | **Medium** |
| **FEAT-013** | Hoàn thiện Tab "Dấu ấn tương tác" & Trang thông báo đầy đủ cho Client | `Incomplete Feature` | Trải nghiệm cá nhân | Client | **High** | **Low-Medium** |
| **FEAT-014** | Bản nháp bài viết lưu máy chủ (DB Drafts) & Lên lịch xuất bản | `Incomplete Feature` | Nội dung kiến thức | Client, Admin | **High** | **Medium** |
| **FEAT-015** | Nhật ký thao tác quản trị (Admin Audit Log) | `Missing Feature` | Quản trị | Admin | **High** | **Medium** |
| **FEAT-016** | Phân cấp quyền quản trị (`SUPER_ADMIN` / `MODERATOR`) & vòng đời tài khoản Admin | `Missing Feature` | Quản trị & Phân quyền | Admin | **Medium** | **Medium** |
| **FEAT-017** | Cấu hình tùy chọn thông báo & quyền riêng tư hồ sơ | `Missing Feature` | Tài khoản & Trải nghiệm | Client, Admin (thông báo) | **Medium** | **Medium** |
| **FEAT-018** | Đóng/xóa tài khoản cá nhân (Client) & trạng thái xác minh Email | `Missing Feature` | Tài khoản & Bảo mật | Client | **Medium** | **Medium** |
| **FEAT-019** | Theo dõi một chiều (Tác giả & Chủ đề/Hashtag) | `New Business` | Cộng đồng kiến thức | Client | **Medium** | **Medium** |
| **FEAT-020** | Bộ sưu tập bài viết đã lưu (Collections) & Chuỗi bài viết (Series) | `New Business` | Nội dung & Khám phá | Client, Admin | **Medium** | **Medium** |
| **FEAT-021** | Bài viết liên quan & Lịch sử đọc bài viết (Reading History) | `Missing Feature` | Đọc & Khám phá | Client | **Medium** | **Low-Medium** |
| **FEAT-022** | Phân tích tổng quan nền tảng (`/admin/analytics`) & Cài đặt hệ thống (`/admin/settings`) | `Incomplete Feature` | Quản trị & Thống kê | Admin | **Medium** | **Medium** |
| **FEAT-023** | Đính kèm tệp tài liệu (PDF/DOCX/MD) & Đánh dấu bình luận hữu ích | `Improvement` | Nội dung & Tương tác | Client, Admin | **Low** | **Low** |
| **FEAT-024** | Tóm tắt bài viết bằng AI 1 chạm ngay trên giao diện đọc bài | `Improvement` | Trải nghiệm đọc | Client | **Low** | **Low** |
| **FEAT-025** | Lịch sử phiên bản bài viết (Revision History) & Nhãn trình độ kiến thức | `New Business` | Nội dung kiến thức | Client, Admin | **Low** | **High** |

---

### 5.2. Chi tiết các đề xuất theo nhóm nghiệp vụ

#### Nhóm A — Hồ sơ, Tài khoản & Bảo mật

##### FEAT-001: Đổi mật khẩu cho người dùng đã đăng nhập
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-001` (`Incomplete Feature`) |
| Tên tính năng | Đổi mật khẩu cho người dùng đã đăng nhập |
| Nhóm nghiệp vụ | Tài khoản & Bảo mật |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Người dùng đang đăng nhập không thể đổi mật khẩu (phải đăng xuất và dùng OTP quên mật khẩu). |
| Mô tả nghiệp vụ | Bổ sung `PATCH /auth/change-password` nhận `currentPassword`, `newPassword`, `confirmPassword`. Xác minh `bcrypt`, từ chối trùng mật khẩu cũ, cập nhật `passwordHash`, tùy chọn thu hồi các phiên đăng nhập khác (`revokeAllUserSessions` trừ phiên hiện tại). Tích hợp form ở menu Cài đặt Client và `/admin/profile`. |
| Giá trị mang lại | Hoàn thiện vòng đời bảo mật tài khoản tối thiểu cho cả hai vai trò. |
| Mức độ cần thiết | **Critical** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `AuthService`, `UsersService.updatePassword`, `RedisService` |
| Cơ sở đề xuất | `AuthController` ([auth.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.controller.ts)) và [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx) không có API/UI đổi mật khẩu. |

##### FEAT-002: Cổng Hồ sơ & Tài khoản cá nhân Admin (`/admin/profile`)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-002` (`Incomplete Feature`) |
| Tên tính năng | Cổng Hồ sơ & Tài khoản cá nhân Admin (`/admin/profile`) |
| Nhóm nghiệp vụ | Hồ sơ cá nhân & Tài khoản |
| Đối tượng sử dụng | `ADMIN` |
| Vấn đề hiện tại | Backend đã mở `GET/PATCH /auth/me`, `GET/PATCH /users/me/profile`, `POST /users/me/media` cho `ADMIN`, nhưng `AdminSidebar` chỉ có nút `"Đăng xuất"` và không hiện avatar. |
| Mô tả nghiệp vụ | Thêm route `/admin/profile` (`AdminProfileView`) cho phép Admin xem/chỉnh sửa họ tên, ảnh đại diện, số điện thoại liên hệ, chức danh (`workplace`), giới thiệu ngắn, xem vai trò/quyền hạn hiện tại, đổi mật khẩu (`FEAT-001`) và quản lý phiên (`FEAT-008`). Đồng thời hiển thị `avatarUrl` thật trên `AdminSidebar` và cho phép truy cập từ menu footer. Tuyệt đối khóa chỉnh sửa `role`, `isActive`, `email` trên UI/DTO. |
| Giá trị mang lại | Lấp đầy hoàn toàn khoảng trống quản lý hồ sơ cá nhân của Admin mà không cần mở cổng Client cho Admin. |
| Mức độ cần thiết | **Critical** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `users.controller.ts`, `userRepository`, `FEAT-001` |
| Cơ sở đề xuất | [users.controller.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.controller.ts#L87-L130) và [AdminSidebar.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/components/AdminSidebar.tsx#L148-L252). |

##### FEAT-005: Cứng hóa bảo mật JWT, trạng thái khóa & WebSocket Handshake
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-005` (`Improvement`) |
| Tên tính năng | Cứng hóa bảo mật JWT, trạng thái khóa & WebSocket Handshake |
| Nhóm nghiệp vụ | Tài khoản & Bảo mật |
| Đối tượng sử dụng | Hệ thống (`CLIENT`, `ADMIN`) |
| Vấn đề hiện tại | `JwtStrategy` không kiểm tra `isActive` (access token sống 7 ngày bất chấp `.env`), `jwt.strategy.ts:15` có fallback secret cứng, `RealtimeGateway` không kiểm tra blacklist token và `isActive`, `sendForgotPasswordOtp` lộ email tồn tại, `login` kiểm tra `isActive` trước mật khẩu. |
| Mô tả nghiệp vụ | (1) Rút ngắn Access Token TTL (15–30 phút) và đọc cấu hình từ `jwt.accessExpiresIn`; (2) Xóa fallback secret cứng ở `JwtStrategy`; (3) Kiểm tra `isActive` (cache Redis ngắn hạn theo `userId`, vô hiệu hóa khi `lockUser`) trong `JwtAuthGuard` và kiểm tra cả blacklist + `isActive` trong `RealtimeGateway.handleConnection`; (4) Cập nhật `User.isOnline` theo vòng đời kết nối socket; (5) Chuẩn hóa thông báo OTP/đăng nhập tránh lộ trạng thái tài khoản trước khi xác thực mật khẩu. |
| Giá trị mang lại | Đảm bảo người dùng bị khóa hoặc đã đăng xuất bị ngắt quyền truy cập HTTP & Realtime ngay lập tức. |
| Mức độ cần thiết | **Critical** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `AuthModule`, `UsersService`, `RedisService`, `RealtimeGateway` |
| Cơ sở đề xuất | [jwt.strategy.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/strategies/jwt.strategy.ts#L13-L35), [auth.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/auth/auth.service.ts#L108-L120,L378), `RealtimeGateway.handleConnection`. |

##### FEAT-008: Quản lý phiên đăng nhập & thiết bị
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-008` (`Missing Feature`) |
| Tên tính năng | Quản lý phiên đăng nhập & thiết bị (thu hồi phiên từ xa) |
| Nhóm nghiệp vụ | Tài khoản & Bảo mật |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Redis lưu `session:{userId}:{sessionId}` nhưng người dùng không xem được mình đang đăng nhập ở đâu và không thu hồi riêng từng phiên được. |
| Mô tả nghiệp vụ | Mở rộng giá trị session lưu thêm `userAgent`, `ipMasked`, `createdAt`, `lastActiveAt`. Bổ sung `GET /auth/sessions`, `DELETE /auth/sessions/:sessionId` và `POST /auth/sessions/revoke-others`. Hiển thị danh sách thiết bị ở Cài đặt Client và `/admin/profile`. |
| Giá trị mang lại | Giúp người dùng và Admin phát hiện đăng nhập bất thường và tự ngắt phiên từ xa. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `RedisService`, `AuthService`, `FEAT-005` |
| Cơ sở đề xuất | [redis.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/redis/redis.service.ts#L220-L277) và [ClientLayout.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/ClientLayout.tsx#L1024-L1050). |

##### FEAT-017: Cấu hình tùy chọn thông báo & quyền riêng tư hồ sơ
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-017` (`Missing Feature`) |
| Tên tính năng | Cấu hình tùy chọn thông báo & quyền riêng tư hồ sơ |
| Nhóm nghiệp vụ | Hồ sơ cá nhân & Thông báo |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` (chỉ phần cấu hình thông báo) |
| Vấn đề hiện tại | Không có nơi tắt/bật các nhóm thông báo (tương tác bài viết, bình luận, hội nhóm, bạn bè) và không có tùy chọn ẩn danh sách bạn bè hoặc giới hạn ai có thể nhắn tin/gắn thẻ với Client. |
| Mô tả nghiệp vụ | Tạo entity `UserPreference` (`userId`, `notifyInteractions`, `notifyGroups`, `notifyFriendRequests`, `notifyEmailDigest`, `profileFriendsVisibility`: `PUBLIC|FRIENDS|PRIVATE`, `allowTagging`: `EVERYONE|FRIENDS|NONE`). Kết nối vào `NotificationsService`, `UsersService.getPublicProfile` và `HashtagsService`. |
| Giá trị mang lại | Giảm nhiễu thông báo và tăng quyền kiểm soát riêng tư cá nhân cho người viết/đọc. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `UsersModule`, `NotificationsModule`, `FEAT-002` |
| Cơ sở đề xuất | `ClientLayout` có mục `"Cài đặt & quyền riêng tư"` nhưng chỉ chứa Danh sách chặn & Làm mới phiên. |

##### FEAT-018: Đóng/xóa tài khoản cá nhân (Client) & trạng thái xác minh Email
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-018` (`Missing Feature`) |
| Tên tính năng | Đóng/xóa tài khoản cá nhân (Client) & trạng thái xác minh Email |
| Nhóm nghiệp vụ | Tài khoản & Hồ sơ |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | `ProfileHeader.tsx:173-177` đang hardcode chữ `"Đã xác thực"`, Client không thể đổi email và không thể tự đóng tài khoản. |
| Mô tả nghiệp vụ | Thêm `emailVerifiedAt` vào `User` (hiển thị badge thật thay cho hardcode), bổ sung luồng đổi email qua OTP (`POST /auth/change-email/*`), và luồng tự vô hiệu hóa / yêu cầu xóa tài khoản (`POST /auth/deactivate` xác nhận mật khẩu + OTP, thu hồi session). |
| Giá trị mang lại | Minh bạch trạng thái xác thực và đáp ứng quyền kiểm soát dữ liệu cá nhân của người dùng. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `UsersService`, `AuthService`, `MailService` |
| Cơ sở đề xuất | [ProfileHeader.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/client/profile/ProfileHeader.tsx#L173-L177), [user.entity.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/entities/user.entity.ts). |

---

#### Nhóm B — Nội dung & Soạn thảo kiến thức

##### FEAT-009: Tiêu đề bài viết & Trình soạn thảo Markdown/Rich Text
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-009` (`Missing Feature`) |
| Tên tính năng | Tiêu đề bài viết & Trình soạn thảo Markdown/Rich Text (Mục lục & Thời gian đọc) |
| Nhóm nghiệp vụ | Bài viết & Nội dung kiến thức |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Bài viết chỉ là văn bản thuần (`content` <= 5000 ký tự), không có tiêu đề, không có định dạng heading/code block/bảng/liên kết tài liệu — không phù hợp cho bài chia sẻ kiến thức. |
| Mô tả nghiệp vụ | Bổ sung `title` (nullable, tối đa 200 ký tự để tương thích ngược bài ngắn), `contentFormat` (`PLAIN | MARKDOWN`), tăng giới hạn `content` cho bài Markdown (ví dụ 30.000 ký tự), tự tính `readingTimeMinutes` và sinh mục lục (TOC) từ heading ở trang chi tiết `/post/:postId`, render an toàn (sanitize XSS) đồng thời giữ nguyên parser `#hashtag` và `@mention`. |
| Giá trị mang lại | Biến Lyora từ bảng tin status ngắn thành nền tảng đăng tải bài viết kiến thức chuẩn mực, dễ đọc. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PostsModule`, `PostAiModerationService`, `ClientPostDetailView`, `PostComposer` |
| Cơ sở đề xuất | `Post` entity và `CreatePostDto` chỉ hỗ trợ văn bản thuần 5000 ký tự. |

##### FEAT-011: Hệ thống Danh mục / Chủ đề kiến thức công khai
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-011` (`Incomplete Feature`) |
| Tên tính năng | Hệ thống Danh mục / Chủ đề kiến thức công khai (từ 20 `POST_TOPICS`) |
| Nhóm nghiệp vụ | Danh mục & Phân loại |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | `PostTaggingService` đã phân loại `post.topics` từ 20 `POST_TOPICS` vào DB nhưng hoàn toàn ẩn với người dùng và tác giả không thể tự chọn chủ đề khi đăng bài. |
| Mô tả nghiệp vụ | Chuẩn hóa bảng `topics` (hoặc expose danh mục 20 chủ đề hiện có kèm nhãn tiếng Việt, mô tả, trạng thái ẩn/hiện), cho phép tác giả chọn 1–3 chủ đề khi đăng/sửa bài (AI hỗ trợ gợi ý tự động), trả `topics` trong `PostResponse`, và thêm thanh lọc chủ đề trên trang chủ & trang `/topics/:slug`. Admin quản lý chủ đề ngay trong `/admin/posts`. |
| Giá trị mang lại | Giúp người đọc duyệt kiến thức có cấu trúc thay vì phụ thuộc hoàn toàn vào hashtag tự phát. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PostTaggingService`, `post-topics.constant.ts`, `PostsController` |
| Cơ sở đề xuất | `Post.topics` đã có sẵn cột `text[]` và dữ liệu từ `PostTaggingService`, chỉ chưa mở ra API/UI. |

##### FEAT-014: Bản nháp bài viết lưu máy chủ (DB Drafts) & Lên lịch xuất bản
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-014` (`Incomplete Feature`) |
| Tên tính năng | Bản nháp bài viết lưu máy chủ (DB Drafts) & Lên lịch xuất bản |
| Nhóm nghiệp vụ | Quản lý nội dung |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Draft hiện chỉ lưu text ở `localStorage` trình duyệt, mất khi đổi máy hoặc xóa cache; chưa có lên lịch đăng bài (hữu ích cho cả tác giả và Admin đăng thông báo/bài hệ thống). |
| Mô tả nghiệp vụ | Bổ sung `publishStatus` (`DRAFT | SCHEDULED | PUBLISHED`) và `scheduledAt` trên `Post`. Bài `DRAFT`/`SCHEDULED` chỉ tác giả xem và chỉnh sửa được tại mục `"Bản nháp của tôi"`. Cron job mỗi phút kiểm tra bài đến `scheduledAt`, chạy AI moderation (nếu bật) và xuất bản công khai. |
| Giá trị mang lại | Hỗ trợ viết bài kiến thức dài hơi qua nhiều buổi và giúp Admin/tác giả chủ động lịch phát hành nội dung. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PostsModule`, `ScheduleModule`, `FEAT-009` |
| Cơ sở đề xuất | `post-feed.controller.ts` đang dùng `lyora:post-composer-draft` trong `localStorage`. |

##### FEAT-020: Bộ sưu tập bài viết đã lưu (Collections) & Chuỗi bài viết (Series)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-020` (`New Business`) |
| Tên tính năng | Bộ sưu tập bài viết đã lưu (Bookmark Collections) & Chuỗi bài viết (Series) |
| Nhóm nghiệp vụ | Hệ sinh thái kiến thức |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Người đọc không thể gom bài viết theo từng lộ trình học tập; tác giả viết nhiều phần rời rạc không liên kết được thành chuỗi bài. |
| Mô tả nghiệp vụ | Cho phép tạo Bộ sưu tập cá nhân (nhiều thư mục cho bài đã bookmark) và Chuỗi bài viết (`Series`: tiêu đề, mô tả, danh sách bài sắp theo thứ tự phần 1, 2, 3...) hiển thị điều hướng "Bài trước / Bài tiếp theo" ngay trong `/post/:postId`. |
| Giá trị mang lại | Tạo cấu trúc học tập theo lộ trình và tăng thời gian đọc sâu trên nền tảng. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `FEAT-003`, `FEAT-009` |
| Cơ sở đề xuất | Nhu cầu đặc thù của website chia sẻ kiến thức và bài viết. |

##### FEAT-025: Lịch sử phiên bản bài viết (Revision History) & Nhãn trình độ kiến thức
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-025` (`New Business`) |
| Tên tính năng | Lịch sử phiên bản bài viết (Revision History) & Nhãn trình độ (`Cơ bản` / `Trung cấp` / `Nâng cao`) |
| Nhóm nghiệp vụ | Quản lý & Hệ sinh thái kiến thức |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Khi tác giả sửa bài kiến thức (`PATCH /posts/:id`), nội dung cũ bị ghi đè mất hoàn toàn và người đọc không biết bài phù hợp trình độ nào. |
| Mô tả nghiệp vụ | Lưu snapshot phiên bản cũ vào `post_revisions` mỗi lần cập nhật bài viết đã xuất bản (cho phép xem diff và khôi phục bản trước), kèm trường tùy chọn `difficultyLevel` (`BEGINNER | INTERMEDIATE | ADVANCED`). |
| Giá trị mang lại | Bảo toàn tri thức qua các lần cập nhật và giúp người học chọn đúng tài liệu phù hợp năng lực. |
| Mức độ cần thiết | **Low** |
| Độ phức tạp | **High** |
| Phụ thuộc | `FEAT-009`, `FEAT-011` |
| Cơ sở đề xuất | `PostsService.update` hiện ghi đè trực tiếp `post.content` không lưu lịch sử. |

---

#### Nhóm C — Trải nghiệm đọc & Khám phá kiến thức

##### FEAT-003: Hoàn thiện Lưu bài viết (Bookmark) & Tab "Bài viết đã lưu"
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-003` (`Incomplete Feature`) |
| Tên tính năng | Hoàn thiện Lưu bài viết (Bookmark) & Tab "Bài viết đã lưu" |
| Nhóm nghiệp vụ | Tương tác & Trải nghiệm đọc |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Nút lưu bài viết trên `PostCard` và `ClientPostDetailView` đã có sẵn nhưng gọi `POST /posts/:id/bookmark` bị 404; `GET /posts?filter=saved` ném `501 NotImplementedException`; tab `Bài viết đã lưu` trên hồ sơ luôn rỗng. |
| Mô tả nghiệp vụ | Tạo entity `post_bookmarks` (`userId`, `postId`, unique `(userId, postId)`), triển khai `POST /posts/:id/bookmark` (toggle, trả `{ isBookmarked, bookmarkCount }`), hoàn thiện `GET /posts?filter=saved` (tôn trọng quyền xem/chặn/ẩn bài), trả đúng `isBookmarked`/`bookmarkCount` trong `PostResponse` thay vì hardcode `0`/`false`, và nối vào tab `"Bài viết đã lưu"` trên `ProfileActivitySection`. |
| Giá trị mang lại | Khắc phục ngay tính năng bị hỏng trên giao diện và giải quyết nhu cầu lưu giữ kiến thức cốt lõi của người đọc. |
| Mức độ cần thiết | **Critical** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `PostsModule`, `ProfileActivitySection` |
| Cơ sở đề xuất | `PostCard.tsx`, `ClientPostDetailView.tsx`, `post.repository.ts`, `posts.service.ts` (`filter=saved` throws 501). |

##### FEAT-010: Chế độ Đọc công khai cho Khách (Guest Access) & Tối ưu chia sẻ
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-010` (`Missing Feature`) |
| Tên tính năng | Chế độ Đọc công khai cho Khách (Guest Access) & Tối ưu chia sẻ liên kết |
| Nhóm nghiệp vụ | Đọc & Khám phá kiến thức |
| Đối tượng sử dụng | Khách vãng lai (chưa đăng nhập), `CLIENT` |
| Vấn đề hiện tại | `AppRoutes.tsx` đặt toàn bộ `/` dưới `RoleRoute requireAuth={true}` và các API `GET /posts`, `GET /posts/:id`, `GET /hashtags/:tag` đều yêu cầu JWT. Người chưa có tài khoản mở link bài viết được chia sẻ sẽ bị ép văng về `/login`. |
| Mô tả nghiệp vụ | Cho phép đọc công khai (Read-only) bài viết `visibility = PUBLIC` và không thuộc nhóm `PRIVATE` tại `/post/:postId`, `/hashtag/:tag`, trang khám phá `/` (từ `OptionalJwtAuthGuard`), chỉ yêu cầu đăng nhập khi tương tác (thích, bình luận, lưu, chia sẻ, nhắn tin). Bổ sung thẻ meta OpenGraph cho link chia sẻ bài viết. |
| Giá trị mang lại | Mở rộng khả năng lan tỏa kiến thức ra ngoài hệ thống — yếu tố sống còn của một website bài viết công khai. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Low-Medium** |
| Phụ thuộc | `JwtAuthGuard` (Optional mode), `PostsController`, `AppRoutes.tsx` |
| Cơ sở đề xuất | [AppRoutes.tsx](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/routes/AppRoutes.tsx#L147-L148) và `PostsController`. |

##### FEAT-012: Tìm kiếm nâng cao & Bộ lọc đa tiêu chí trên `/search`
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-012` (`Incomplete Feature`) |
| Tên tính năng | Tìm kiếm nâng cao & Bộ lọc đa tiêu chí trên `/search` |
| Nhóm nghiệp vụ | Tìm kiếm & Khám phá |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Trang `/search` chỉ hỗ trợ tìm chuỗi thô trên mọi người/nhóm/hashtag/bài viết, không lọc được theo chủ đề, thời gian, tác giả, loại nội dung hay độ phổ biến. |
| Mô tả nghiệp vụ | Mở rộng `PostQueryDto` và `SearchResultsView` với bộ lọc: khoảng thời gian (`from`/`to`), chủ đề (`topic` từ `FEAT-011`), tác giả (`authorId`), loại media (`ALL|TEXT|IMAGE|VIDEO|DOCUMENT`), và sắp xếp (`relevance | latest | popular`). Tận dụng Postgres full-text search / GIN index trên `title` và `content`. |
| Giá trị mang lại | Giúp người học tìm đúng bài viết chuyên môn nhanh chóng khi kho bài viết lớn dần. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PostsService`, `SearchResultsView`, `FEAT-009`, `FEAT-011` |
| Cơ sở đề xuất | `SearchResultsView` (`search.controller.ts`) và `PostQueryDto`. |

##### FEAT-021: Bài viết liên quan & Lịch sử đọc bài viết (Reading History)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-021` (`Missing Feature`) |
| Tên tính năng | Bài viết liên quan (Related Posts) & Lịch sử đọc bài viết (Reading History) |
| Nhóm nghiệp vụ | Đọc & Khám phá kiến thức |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Xem xong một bài tại `/post/:postId` không có gợi ý bài viết liên quan bên dưới; hệ thống chỉ ghi nhận `feed:seen` 3 ngày trong Redis cho thuật toán bảng tin chứ không có lịch sử đọc cho người dùng. |
| Mô tả nghiệp vụ | Bổ sung `GET /posts/:id/related` dựa trên `topics` và `hashtags` chung để hiển thị ở cuối `ClientPostDetailView`. Tạo bảng `post_reading_history` (`userId`, `postId`, `lastReadAt`, `scrollProgress`) để người dùng xem lại các bài đã đọc và tiếp tục đọc dở. |
| Giá trị mang lại | Tăng chiều sâu phiên đọc và giữ chân người đọc khám phá chuỗi kiến thức liên quan. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Low-Medium** |
| Phụ thuộc | `PostsModule`, `HashtagsModule`, `ClientPostDetailView` |
| Cơ sở đề xuất | `FeedRankingService.markSeen` chỉ lưu Redis ngắn hạn nội bộ; `ClientPostDetailView` chưa có khối bài liên quan. |

##### FEAT-024: Tóm tắt bài viết bằng AI 1 chạm ngay trên trang bài viết
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-024` (`Improvement`) |
| Tên tính năng | Tóm tắt bài viết bằng AI 1 chạm ngay trên giao diện đọc bài |
| Nhóm nghiệp vụ | Đọc & Trải nghiệm AI |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Hiện tại AI đã có khả năng tóm tắt bài viết nhưng người dùng phải chia sẻ bài đó vào khung chat `Lyora AI` mới dùng được. |
| Mô tả nghiệp vụ | Bổ sung nút `"Tóm tắt nhanh (AI)"` trên `ClientPostDetailView` (và bài dài trên Feed), gọi endpoint sử dụng `AiService` (kèm cache Redis theo `(postId, contentHash)` để tiết kiệm token và quota) trả về 3–5 ý chính ngay trong thẻ bài viết. Quản lý bật/tắt từ `/admin/ai`. |
| Giá trị mang lại | Giúp người đọc nắm nhanh luận điểm chính của bài viết dài trước khi đọc chi tiết, tận dụng hạ tầng AI sẵn có với chi phí rất thấp. |
| Mức độ cần thiết | **Low** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `AiModule`, `AdminAiModule`, `FEAT-009` |
| Cơ sở đề xuất | `ai-chat.service.ts` và `ai-chat-prompt.builder.ts` đã triển khai logic tóm tắt bài chia sẻ trong AI Chat. |

---

#### Nhóm D — Tương tác & Cộng đồng kiến thức

##### FEAT-004: Hệ thống Báo cáo nội dung & tài khoản vi phạm (Client → Admin)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-004` (`Missing Feature`) |
| Tên tính năng | Hệ thống Báo cáo nội dung & tài khoản vi phạm (Client → Admin) |
| Nhóm nghiệp vụ | Kiểm duyệt & An toàn cộng đồng |
| Đối tượng sử dụng | `CLIENT` (gửi báo cáo), `ADMIN` (tiếp nhận & xử lý) |
| Vấn đề hiện tại | Client hoàn toàn không thể báo cáo bài viết, bình luận, hội nhóm hoặc người dùng vi phạm. Mục `"Báo cáo & Kiểm duyệt"` (`/admin/reports`) trong `adminNav.ts` đang bị khóa `Chưa mở`. |
| Mô tả nghiệp vụ | Tạo entity `ContentReport` (`reporterId`, `targetType`: `POST | COMMENT | USER | GROUP`, `targetId`, `reasonCategory`, `description`, `status`: `PENDING | REVIEWING | RESOLVED | DISMISSED`, `resolutionAction`, `resolvedById`, `resolvedNote`, `resolvedAt`). Gắn nút `"Báo cáo vi phạm"` trên `PostCard`, bình luận, `ProfileHeader`, `GroupDetailView`. Xây dựng trang `/admin/reports` mở khóa mục menu sẵn có, cho phép Admin xem ngữ cảnh vi phạm và thực hiện hành động trực tiếp (ẩn bài, xóa bình luận, gắn cờ, khóa user/nhóm, gửi thông báo kết quả). |
| Giá trị mang lại | Khép kín quy trình kiểm duyệt chủ động + cộng đồng phản ánh, bảo vệ chất lượng tri thức và an toàn nền tảng. |
| Mức độ cần thiết | **Critical** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PostsModule`, `GroupsModule`, `UsersModule`, `NotificationsModule` |
| Cơ sở đề xuất | [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L93-L98) đã định nghĩa `/admin/reports` nhưng chưa triển khai. |

##### FEAT-006: Chỉnh sửa & xóa bình luận của bản thân
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-006` (`Incomplete Feature`) |
| Tên tính năng | Chỉnh sửa & xóa bình luận của bản thân (Client) |
| Nhóm nghiệp vụ | Tương tác bài viết |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Client đăng bình luận xong không thể sửa lỗi chính tả hoặc tự xóa; chỉ Admin mới có `DELETE /admin/posts/:postId/comments/:commentId`. Ngoài ra cần đồng bộ nút xóa bài viết trên `ClientPostDetailView` và sửa lỗi pagination ở `VideoCompanionPanel`/`PostDetailModal`. |
| Mô tả nghiệp vụ | Thêm `PATCH /posts/:postId/comments/:commentId` (cập nhật nội dung, mentions, media, ghi nhận `isEdited`/`editedAt`, kiểm tra AI moderation nếu bật) và `DELETE /posts/:postId/comments/:commentId` (cho tác giả bình luận, tác giả bài viết hoặc quản trị nhóm; xóa mềm kèm phản hồi con và cập nhật lại `commentsCount` chính xác). |
| Giá trị mang lại | Hoàn thiện quyền làm chủ nội dung thảo luận cơ bản cho người dùng. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `PostsController`, `PostsService`, `PostCard`, `ClientPostDetailView` |
| Cơ sở đề xuất | `PostsController` chỉ có `POST` và `GET` comment; `AdminPostsController` mới có `DELETE` comment. |

##### FEAT-013: Hoàn thiện Tab "Dấu ấn tương tác" & Trang thông báo đầy đủ cho Client
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-013` (`Incomplete Feature`) |
| Tên tính năng | Hoàn thiện Tab "Dấu ấn tương tác" (`ProfileActivitySection`) & Trung tâm thông báo đầy đủ cho Client |
| Nhóm nghiệp vụ | Trải nghiệm cá nhân & Thông báo |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | (1) Tab `Được chia sẻ & Gắn thẻ` và `Yêu thích` trên `ProfileActivitySection` luôn trả mảng rỗng; (2) Client chỉ xem được 30 thông báo mới nhất trong popover (chưa dùng `GET /notifications/all` như Admin); (3) Danh sách lời mời kết bạn đã gửi chưa có API/UI (`GET /friends/requests/sent`). |
| Mô tả nghiệp vụ | Bổ sung API lấy bài viết người dùng được gắn thẻ/nhắc tên và bài đã bày tỏ cảm xúc (tôn trọng quyền riêng tư & chặn); nối `GET /notifications/all` vào modal/trang `"Tất cả thông báo"` cho Client (có tìm kiếm, lọc chưa đọc, xóa thông báo); bổ sung `GET /friends/requests/sent` và hiển thị trên `/friends`. |
| Giá trị mang lại | Loại bỏ hoàn toàn các giao diện đang ở trạng thái "chưa hỗ trợ" trên hồ sơ cá nhân và đồng bộ trải nghiệm thông báo giữa Client và Admin. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Low-Medium** |
| Phụ thuộc | `PostsService`, `NotificationsController`, `FriendsController`, `FEAT-003` |
| Cơ sở đề xuất | [profile.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/features/user/services/profile.service.ts#L138-L147), `NotificationsController.findMinePaginated`, `use-friends.query.ts`. |

##### FEAT-019: Theo dõi một chiều (Tác giả & Chủ đề/Hashtag)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-019` (`New Business`) |
| Tên tính năng | Theo dõi một chiều (Tác giả & Chủ đề/Hashtag) |
| Nhóm nghiệp vụ | Kết nối cộng đồng kiến thức |
| Đối tượng sử dụng | `CLIENT` |
| Vấn đề hiện tại | Hệ thống chỉ có kết bạn hai chiều (`Friendship`), buộc người đọc phải kết bạn (và được chấp nhận) mới có tín hiệu ưu tiên bài viết từ một tác giả chuyên môn trên bảng tin. |
| Mô tả nghiệp vụ | Bổ sung `user_follows` (`followerId`, `followingUserId`) và `topic_follows` (`userId`, `topicKey` hoặc `hashtagId`). Tách rõ: *Bạn bè* dùng cho kết nối riêng tư (`FRIENDS` visibility, nhắn tin trực tiếp), còn *Theo dõi* cho phép nhận bài `PUBLIC` của tác giả/chủ đề vào tab `"Đang theo dõi"` và cộng điểm cho `FeedRankingService`. |
| Giá trị mang lại | Phù hợp tuyệt đối với mô hình chia sẻ kiến thức nơi người học muốn theo dõi chuyên gia mà không cần quan hệ bạn bè cá nhân. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `FeedRankingService`, `UsersModule`, `HashtagsModule`, `FEAT-011` |
| Cơ sở đề xuất | Hiện tại chỉ có `FriendshipStatus` hai chiều; [use-posts.query.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/features/posts/hooks/use-posts.query.ts) và `ProfileHeader` chưa có nút Theo dõi. |

##### FEAT-023: Đính kèm tệp tài liệu (PDF/DOCX/MD) & Đánh dấu bình luận hữu ích
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-023` (`Improvement`) |
| Tên tính năng | Đính kèm tệp tài liệu (PDF/DOCX/MD) trong bài viết/tin nhắn & Đánh dấu bình luận hữu ích |
| Nhóm nghiệp vụ | Nội dung & Tương tác kiến thức |
| Đối tượng sử dụng | `CLIENT`, `ADMIN` |
| Vấn đề hiện tại | Upload bài viết và tin nhắn chỉ chấp nhận ảnh/video/audio; bình luận chỉ có 6 reaction cảm tính, tác giả không ghim hoặc đánh dấu bình luận giải đáp hay nhất. |
| Mô tả nghiệp vụ | Mở rộng whitelist MIME (an toàn, giới hạn dung lượng, `resource_type: 'raw'` trên Cloudinary) cho tài liệu `.pdf`, `.md`, `.txt`, `.docx` trong bài viết (tài liệu tham khảo) và tin nhắn. Thêm `isHelpfulByAuthor` / `pinnedCommentId` cho bình luận dưới bài viết. |
| Giá trị mang lại | Phục vụ trực tiếp việc chia sẻ tài liệu học tập, slide và làm nổi bật câu trả lời chất lượng trong phần bình luận. |
| Mức độ cần thiết | **Low** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `MediaUploadService`, `MessagesService`, `PostsService` |
| Cơ sở đề xuất | `PostsController.upload` và `MessagesService.uploadMedia` hiện chặn toàn bộ MIME ngoài ảnh/video/audio. |

---

#### Nhóm E — Quản trị, Kiểm duyệt & Vận hành

##### FEAT-007: Trang quản lý bình luận tập trung cho Admin (`/admin/comments`)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-007` (`Incomplete Feature`) |
| Tên tính năng | Trang quản lý bình luận tập trung cho Admin (`/admin/comments`) |
| Nhóm nghiệp vụ | Quản trị & Kiểm duyệt |
| Đối tượng sử dụng | `ADMIN` |
| Vấn đề hiện tại | Menu `"Quản lý bình luận"` (`/admin/comments`) trong `adminNav.ts` đang bị khóa `Chưa mở`. Admin muốn xóa bình luận phải mở từng bài viết chi tiết để tìm. |
| Mô tả nghiệp vụ | Bổ sung `GET /admin/comments` (phân trang, tìm kiếm nội dung, lọc theo tác giả/bài viết/có media/đã xóa mềm) sử dụng lại `DELETE /admin/posts/:postId/comments/:commentId` sẵn có. Tạo `AdminCommentsView` và kích hoạt route `/admin/comments`. |
| Giá trị mang lại | Giúp Admin kiểm soát nhanh bình luận spam/độc hại trên toàn hệ thống và hoàn thiện mục menu đang treo. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Low** |
| Phụ thuộc | `AdminPostsModule`, `adminNav.ts`, `AppRoutes.tsx` |
| Cơ sở đề xuất | [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L86-L91). |

##### FEAT-015: Nhật ký thao tác quản trị (Admin Audit Log)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-015` (`Missing Feature`) |
| Tên tính năng | Nhật ký thao tác quản trị (Admin Audit Log) |
| Nhóm nghiệp vụ | Quản trị & An toàn hệ thống |
| Đối tượng sử dụng | `ADMIN` |
| Vấn đề hiện tại | Chỉ module `Support` có `SupportRequestHistory`, còn toàn bộ hành động nhạy cảm khác của Admin (khóa/mở user, ẩn/xóa bài, duyệt AI review, đổi cấu hình AI, khóa nhóm, khóa hashtag) không có bảng nhật ký tập trung để truy vết. |
| Mô tả nghiệp vụ | Tạo bảng `admin_audit_logs` (`actorId`, `action`, `targetType`, `targetId`, `reason`, `beforeSnapshot`, `afterSnapshot`, `ipAddress`, `createdAt`). Ghi nhận tự động qua service/interceptor tại các controller Admin; cung cấp trang tra cứu lọc theo Admin, loại thao tác, thời gian. |
| Giá trị mang lại | Đảm bảo tính giải trình, phòng chống lạm quyền và hỗ trợ điều tra sự cố vận hành. |
| Mức độ cần thiết | **High** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | Các controller Admin, `FEAT-002` |
| Cơ sở đề xuất | `AdminPostsController`, `UsersController`, `AdminGroupsController`, `AdminAiController` chưa ghi log thao tác tập trung. |

##### FEAT-016: Phân cấp quyền quản trị (`SUPER_ADMIN` / `MODERATOR`) & vòng đời tài khoản Admin
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-016` (`Missing Feature`) |
| Tên tính năng | Phân cấp quyền quản trị (`SUPER_ADMIN` / `MODERATOR`) & vòng đời tài khoản Admin |
| Nhóm nghiệp vụ | Quản trị & Phân quyền |
| Đối tượng sử dụng | `ADMIN` (tách thành `SUPER_ADMIN` và `MODERATOR`) |
| Vấn đề hiện tại | Chỉ có 1 cấp `ADMIN` phẳng: mọi Admin đều tạo thêm được Admin mới (`CreateUserModal`), nhưng không ai khóa/hạ quyền/xóa được Admin đó; cũng chưa chặn việc Admin gắn cờ vi phạm ảnh lên Admin khác. |
| Mô tả nghiệp vụ | Tách hoặc mở rộng vai trò quản trị (`SUPER_ADMIN`, `MODERATOR` / kiểm duyệt viên — đồng bộ hóa lại khái niệm `STAFF` cũ trong `PRODUCT.md`). Chỉ `SUPER_ADMIN` mới được tạo/khóa/hạ quyền `ADMIN`/`MODERATOR` và chỉnh cấu hình hệ thống/AI; `MODERATOR` tập trung duyệt bài, xử lý báo cáo, kháng cáo và hỗ trợ người dùng. |
| Giá trị mang lại | Giải quyết triệt để rủi ro quản trị viên ngang hàng tạo tài khoản quản trị không kiểm soát và tạo đúng vai trò Kiểm duyệt viên cho nền tảng kiến thức. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `UserRole`, `RolesGuard`, `UsersService`, `FEAT-015` |
| Cơ sở đề xuất | [users.service.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_backend/src/modules/users/users.service.ts#L575-L589,L609-L701) và [PRODUCT.md](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/PRODUCT.md#L12,L33). |

##### FEAT-022: Phân tích tổng quan nền tảng (`/admin/analytics`) & Cài đặt hệ thống (`/admin/settings`)
| Tiêu chí | Nội dung |
|---|---|
| Mã đề xuất | `FEAT-022` (`Incomplete Feature`) |
| Tên tính năng | Phân tích tổng quan nền tảng (`/admin/analytics`) & Trang Cài đặt hệ thống (`/admin/settings`) |
| Nhóm nghiệp vụ | Quản trị & Thống kê |
| Đối tượng sử dụng | `ADMIN` |
| Vấn đề hiện tại | `/admin/analytics` hiện chỉ chứa phân tích AI (chưa có tăng trưởng người dùng, bài viết, nhóm, chủ đề nổi bật, hoạt động giờ); `/admin/settings` đang bị khóa `Chưa mở` (chỉ có bật/tắt AI chứ chưa có bật/tắt tính năng trang web như `PRODUCT.md` nêu); `/health` chưa kiểm tra DB/Redis. |
| Mô tả nghiệp vụ | Bổ sung tab `"Tổng quan nền tảng"` trong `/admin/analytics` (biểu đồ tăng trưởng User/Post/Group/Report theo ngày/tuần/tháng + chuyển biểu đồ `PlatformActivity` vào đây). Tạo bảng `system_settings` và UI `/admin/settings` quản lý cờ bật/tắt tính năng (đăng ký mới, tạo nhóm, chế độ bảo trì, cấu hình giới hạn upload) + nâng cấp `/health` kiểm tra PostgreSQL & Redis. |
| Giá trị mang lại | Hoàn thiện bức tranh điều hành và đúng cam kết tài liệu về quản lý cấu hình trang web. |
| Mức độ cần thiết | **Medium** |
| Độ phức tạp | **Medium** |
| Phụ thuộc | `PlatformActivityModule`, `HealthModule`, `FEAT-015` |
| Cơ sở đề xuất | `AdminAnalyticsView.tsx`, `HealthController`, [adminNav.ts](file:///d:/study/ute/4%20-%20HK1/CongNghePhanMemMoi/Project/Lyora/lyora_web/src/ui/admin/adminNav.ts#L120-L125). |

---

## PHẦN VI - ROADMAP ĐỀ XUẤT

### Phase 1: Hoàn thiện nghiệp vụ cốt lõi, sửa lỗi gãy FE↔BE & vá lỗ hổng bảo mật
- **Mục tiêu:** Đảm bảo 100% tính năng đang hiển thị hoạt động trơn tru, bịt các lỗ hổng bảo mật xác thực/phân quyền và khắc phục khoảng trống hồ sơ/tài khoản cá nhân của Admin và Client.
- **Hạng mục triển khai:**
  - `FEAT-001` (Đổi mật khẩu khi đăng nhập) & `FEAT-002` (Cổng hồ sơ cá nhân Admin `/admin/profile` + hiện avatar trên `AdminSidebar`).
  - `FEAT-003` (Sửa triệt để Bookmark 404/501 & nối tab `"Bài viết đã lưu"`).
  - `FEAT-004` (Hệ thống Báo cáo vi phạm từ Client & mở khóa `/admin/reports`).
  - `FEAT-005` (Cứng hóa JWT TTL, xóa fallback secret, kiểm tra `isActive` + blacklist trên HTTP/WS, đồng bộ `User.isOnline`, chống email enumeration).
  - **Sửa lỗi kỹ thuật tồn đọng (Bug Fixes):** Lưu `groupId` trong `PostModerationReview` & `BlockedSubmissionSnapshot`; sửa `VideoCompanionPanel.tsx` dùng `visibleComments`; sửa `reactToComment` trả kèm `mentions` & `mode: 'set'`; kiểm tra chặn theo `comment.authorId` & `friendsPreview`; thêm nút xóa bài tại `ClientPostDetailView` và phân trang bình luận tại `PostDetailModal`; chuyển `AdminPostsService.getAppeals` sang lọc/phân trang SQL; xử lý 2 cặp migration trùng timestamp & dọn dead code (`PostRepository.getFriends`, stub `ChatComposer`/`ChatMessageList`).
- **Tiêu chí hoàn thành:** Không còn nút/API 404–501 trên UI; Admin có trang hồ sơ cá nhân & đổi mật khẩu; tài khoản bị khóa bị ngắt kết nối tức thời cả REST và WebSocket.

### Phase 2: Bổ sung nghiệp vụ nền tảng cho Website chia sẻ kiến thức & kiểm duyệt ưu tiên cao
- **Mục tiêu:** Chuyển đổi trải nghiệm lõi từ mạng xã hội status ngắn sang nền tảng chia sẻ bài viết kiến thức chuẩn mực, mở rộng khả năng tiếp cận và hoàn thiện công cụ kiểm duyệt.
- **Hạng mục triển khai:**
  - `FEAT-009` (Tiêu đề bài viết + trình soạn thảo Markdown/Rich Text + mục lục + thời gian đọc).
  - `FEAT-010` (Chế độ đọc công khai cho Khách với bài `PUBLIC` + OpenGraph chia sẻ).
  - `FEAT-011` (Công khai hóa hệ thống Danh mục/Chủ đề từ 20 `POST_TOPICS`).
  - `FEAT-012` (Tìm kiếm nâng cao & bộ lọc đa tiêu chí trên `/search`).
  - `FEAT-014` (Bản nháp bài viết lưu DB & lên lịch xuất bản).
  - `FEAT-006` (Sửa/xóa bình luận của bản thân phía Client) & `FEAT-007` (Mở khóa trang `/admin/comments`).
  - `FEAT-008` (Quản lý phiên đăng nhập/thiết bị) & `FEAT-013` (Hoàn thiện tab Dấu ấn tương tác, Thông báo đầy đủ cho Client, danh sách lời mời đã gửi).
  - `FEAT-015` (Nhật ký thao tác quản trị — Admin Audit Log).
- **Tiêu chí hoàn thành:** Tác giả viết và lên lịch được bài viết dài có tiêu đề/Markdown/chủ đề; khách vãng lai đọc được bài `PUBLIC`; toàn bộ 3 mục `"Chưa mở"` chính về kiểm duyệt (`/admin/comments`, `/admin/reports`) đã vận hành; Client quản lý được toàn bộ phiên, thông báo và bình luận của mình.

### Phase 3: Mở rộng trải nghiệm chia sẻ, cá nhân hóa và cộng đồng kiến thức
- **Mục tiêu:** Tăng tỷ lệ giữ chân người đọc/tác giả, hoàn thiện phân cấp quản trị và tùy biến trải nghiệm cá nhân.
- **Hạng mục triển khai:**
  - `FEAT-016` (Phân cấp `SUPER_ADMIN` / `MODERATOR` & quản lý vòng đời tài khoản quản trị).
  - `FEAT-017` (Cấu hình tùy chọn thông báo & quyền riêng tư hồ sơ).
  - `FEAT-018` (Đóng/xóa tài khoản Client & dữ liệu `emailVerifiedAt` thật).
  - `FEAT-019` (Theo dõi một chiều Tác giả & Chủ đề/Hashtag).
  - `FEAT-020` (Bộ sưu tập bài viết đã lưu & Chuỗi bài viết — Series).
  - `FEAT-021` (Bài viết liên quan & Lịch sử đọc bài viết).
  - `FEAT-022` (Phân tích tổng quan nền tảng tại `/admin/analytics`, mở khóa `/admin/settings` và nâng cấp `/health` kiểm tra DB/Redis).
- **Tiêu chí hoàn thành:** Người đọc có thể theo dõi tác giả/chủ đề, gom bài vào bộ sưu tập và học theo chuỗi bài viết; hệ thống quản trị phân tách rõ Super Admin và Moderator, mở đủ 100% menu `adminNav.ts`.

### Phase 4: Tính năng nâng cao & mở rộng hệ sinh thái tri thức
- **Mục tiêu:** Nâng cao chất lượng học thuật và tối ưu giá trị AI sẵn có trên nền tảng.
- **Hạng mục triển khai:**
  - `FEAT-023` (Đính kèm tệp tài liệu PDF/DOCX/MD & đánh dấu bình luận hữu ích).
  - `FEAT-024` (Tóm tắt bài viết bằng AI 1 chạm ngay trên trang đọc bài).
  - `FEAT-025` (Lịch sử phiên bản bài viết & nhãn trình độ kiến thức).
- **Tiêu chí hoàn thành:** Bài viết kiến thức hỗ trợ đầy đủ tài liệu đính kèm, bình luận giải đáp nổi bật, tóm tắt AI tức thì và lưu vết chỉnh sửa nội dung.

---

## PHẦN VII - KẾT LUẬN

### 7.1. Đánh giá mức độ hoàn thiện hiện tại

1. **Ở góc độ nền tảng mạng xã hội & giao tiếp hiện tại:** Dự án có nền tảng kỹ thuật nghiêm túc, kiến trúc phân lớp rõ ràng (View-Controller, Repository-Service-Query, Guards, Zod/class-validator), phạm vi đã phát triển vượt xa mô tả trong `README.md` (18 module backend, 14 feature web, hệ thống AI moderation/suggestion/tagging/chat và quản trị hỗ trợ rất công phu). Mức độ hoàn thiện chức năng mạng xã hội ước đạt khoảng **70–75%** (nổi bật ở Hội nhóm, Nhắn tin text/media, Hỗ trợ, AI Chat & Kiểm duyệt AI; còn thiếu gọi thoại/video như tài liệu quảng bá và còn các lỗi nối FE↔BE ở Bookmark, Dấu ấn hồ sơ, Video comments).
2. **Ở góc độ Website chia sẻ kiến thức và bài viết (định hướng mục tiêu):** Mức độ đáp ứng hiện chỉ đạt khoảng **40–45%**. Nguyên nhân cốt lõi là mô hình bài viết mới dừng ở status ngắn không tiêu đề/không Markdown, bắt buộc đăng nhập mới đọc được bài `PUBLIC`, thiếu danh mục chủ đề công khai, thiếu bookmark hoạt động, thiếu theo dõi tác giả/chủ đề và thiếu cơ chế Client báo cáo nội dung vi phạm.

### 7.2. Top 5 vấn đề quan trọng nhất cần giải quyết ngay

1. **Bảo mật phiên & khóa tài khoản (`FEAT-005`):** Khắc phục Access Token 7 ngày không kiểm tra `isActive`, loại bỏ fallback JWT secret cứng và đồng bộ kiểm tra blacklist + `isActive` tại `RealtimeGateway`.
2. **Khoảng trống tài khoản cá nhân Admin & Đổi mật khẩu (`FEAT-001`, `FEAT-002`):** Tạo cổng `/admin/profile` để Admin dùng các API `/users/me/*` sẵn có và bổ sung đổi mật khẩu khi đang đăng nhập cho cả Client lẫn Admin.
3. **Sửa lỗi gãy Bookmark 404/501 (`FEAT-003`):** Triển khai backend cho nút Lưu bài viết đã gắn sẵn trên giao diện và nối vào tab `"Bài viết đã lưu"`.
4. **Bổ sung Báo cáo vi phạm từ Client (`FEAT-004`):** Trao quyền cho cộng đồng báo cáo bài viết/bình luận/người dùng xấu và mở khóa trang `/admin/reports`.
5. **Sửa các lỗi logic đang ảnh hưởng trực tiếp dữ liệu & UX:** Giữ `groupId` qua hàng chờ duyệt AI, sửa `VideoCompanionPanel` hiển thị comment tải thêm, trả `mentions` khi react comment, kiểm tra `Blocks` trên bình luận bên thứ 3, và xóa badge `"Đã xác thực"` hardcode.

### 7.3. Top 5 tính năng nên triển khai tiếp theo để phục vụ mô hình chia sẻ kiến thức

1. **`FEAT-009` — Tiêu đề bài viết & Trình soạn thảo Markdown/Rich Text (Mục lục & Thời gian đọc):** Đòn bẩy quan trọng nhất để nâng tầm chất lượng bài viết.
2. **`FEAT-010` — Chế độ Đọc công khai cho Khách (Guest Access):** Cho phép chia sẻ và tiếp cận bài viết tri thức công khai mà không buộc đăng nhập ngay.
3. **`FEAT-011` — Công khai hóa Danh mục / Chủ đề từ `POST_TOPICS` sẵn có:** Tận dụng ngay công sức AI tagging đang chạy nền mỗi 2 phút.
4. **`FEAT-012` — Tìm kiếm nâng cao & Bộ lọc đa tiêu chí trên `/search`:** Giúp tra cứu tri thức hiệu quả theo chủ đề, tác giả và thời gian.
5. **`FEAT-019` & `FEAT-020` — Theo dõi một chiều & Bộ sưu tập / Chuỗi bài viết (Series):** Hoàn thiện vòng lặp kết nối tri thức giữa người viết chuyên môn và người đọc.

### 7.4. Những tính năng KHÔNG nên triển khai (và lý do)

1. **Gọi thoại / Video trực tuyến (WebRTC):** Tài liệu `PRODUCT.md`/`README.md` đang liệt kê tính năng này nhưng mã nguồn chưa có gì (0%). Với định hướng **website chia sẻ kiến thức và bài viết**, đầu tư WebRTC (STUN/TURN server, signaling, UI cuộc gọi, xử lý mạng yếu) tiêu tốn chi phí phát triển và hạ tầng rất lớn nhưng không phục vụ mục tiêu cốt lõi đọc/viết/thảo luận tri thức. Nên loại bỏ cam kết này khỏi `PRODUCT.md` và `README.md` để tập trung nguồn lực.
2. **Stories 24h / Video ngắn giải trí theo thuật toán gây nghiện / Livestream:** Làm loãng bản sắc nền tảng chia sẻ kiến thức, đẩy chi phí lưu trữ/băng thông video tăng cao và cạnh tranh trực diện bất lợi với mạng xã hội giải trí.
3. **Thương mại điện tử, bán khóa học, thanh toán, giỏ hàng hay Cyber Key:** Vi phạm trực tiếp nguyên tắc phi thương mại đã quy định tại `PRODUCT.md` và `.agents/rules/shared-ui-l10n-rules.md`.
4. **Thư viện đa ngôn ngữ (i18n JSON) & chuyển đổi Light/Dark Mode:** Trái với quy chuẩn thống nhất một ngôn ngữ (100% tiếng Việt) và một giao diện sáng chuẩn mực (`DESIGN.md`, `shared-ui-l10n-rules.md`), làm tăng chi phí bảo trì UI không cần thiết ở giai đoạn hiện tại.
5. **Hệ thống Gamification phức tạp (huy hiệu rườm rà, bảng xếp hạng cày điểm) trước khi có kiểm soát chất lượng:** Dễ kích thích spam bài viết/bình luận vô nghĩa để lấy điểm khi công cụ báo cáo vi phạm (`FEAT-004`) và quản lý bình luận (`FEAT-007`) còn chưa hoàn thiện.

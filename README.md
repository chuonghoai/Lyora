# Lyora — Social Networking & Real-Time Communication Platform

Lyora là nền tảng mạng xã hội cộng đồng và giao tiếp thời gian thực hiện đại, hỗ trợ người dùng kết nối bạn bè, tham gia hội nhóm, chia sẻ bài viết đa phương tiện, nhắn tin tức thời và tương tác với hệ sinh thái trợ lý/kiểm duyệt **Lyora AI**. Dự án được kiến trúc dưới dạng **npm Monorepo** bao gồm dịch vụ Backend API & WebSocket (NestJS) và ứng dụng Web Frontend hợp nhất (ReactJS).

---

## 1. Project Overview & Scope

Hệ sinh thái Lyora tích hợp 2 không gian làm việc (workspaces) chính:

- **`lyora_backend`**: RESTful API, WebSocket thời gian thực (`/realtime`), Cron Jobs nền và dịch vụ AI được xây dựng bằng NestJS 11, TypeScript, TypeORM, PostgreSQL, Redis, Socket.IO, Cloudinary, Nodemailer và Google Gemini AI (`@google/genai`).
- **`lyora_web`**: Ứng dụng Web Frontend hợp nhất xây dựng bằng React 19, TypeScript, Vite 8, TailwindCSS 4, TanStack Query 5, Zustand 5 và React Router 7.

Hệ thống phân quyền theo 3 vai trò thực tế (`CLIENT`, `ADMIN`, `SUPER_ADMIN`) cùng trạng thái khách chưa đăng nhập (`Guest`), phục vụ 3 phân hệ chính:

- **Phân Hệ Xác Thực (Auth Module — `/login`, `/register`, `/forgot-password`):**
  - Đăng ký tài khoản kèm xác thực mã OTP qua email.
  - Đăng nhập, cơ chế xác thực JWT kép (Access/Refresh Token) và phân luồng bảo vệ route (`GuestRoute`, `RoleRoute`).
  - Quên mật khẩu 3 bước OTP (gửi mã → xác thực mã → đặt lại mật khẩu).
  - Quản lý & thu hồi phiên đăng nhập đa thiết bị theo thời gian thực (`session.revoked`).
  - Gửi và tra cứu khiếu nại mở khóa tài khoản bị khóa trực tiếp từ màn hình đăng nhập.
- **Cổng Người Dùng (Client Portal — `/` | `Guest` & `CLIENT`):**
  - **Bảng tin & nội dung:** Lướt bảng tin theo bộ lọc (`all`, `mine`, `friends`, `saved`, `groups`) và chế độ sắp xếp (`latest`, `recommended` đề xuất AI, `popular`); xem luồng **Video** (`/videos`), chi tiết bài viết (`/post/:postId`), chủ đề **Hashtag** (`/hashtag/:tag`) và **Tìm kiếm tổng hợp** (`/search` kèm lịch sử & gợi ý nhanh).
  - **Đăng bài & AI hỗ trợ:** Đăng bài viết đa phương tiện (văn bản, ảnh, video, âm thanh), chọn quyền riêng tư (`PUBLIC`/`FRIENDS`/`PRIVATE`), gắn thẻ bạn bè, nhắc tên (`@mention`), `#hashtag`; gợi ý nội dung bài viết bằng AI (5 giọng điệu, nhận ngữ cảnh media); kiểm duyệt tự động bằng AI và gửi yêu cầu duyệt thủ công khi bị AI chặn.
  - **Tương tác xã hội:** 6 loại cảm xúc bài viết & bình luận, bình luận/trả lời lồng nhau, chia sẻ bài viết (`FEED`/`LINK`), lưu/bỏ lưu (bookmark), ẩn/hiện bài khỏi bảng tin cá nhân, xem lịch sử hoạt động cá nhân và khiếu nại bài viết bị ẩn.
  - **Bạn bè & an toàn:** Quản lý danh sách bạn bè, lời mời kết bạn (hỗ trợ realtime), gợi ý kết bạn thông minh (`ALL`, `NEARBY` quanh đây theo bán kính 5–100 km, `MUTUAL`, `COMMON`), bật/tắt chia sẻ vị trí gần đúng, gỡ/hoàn tác gợi ý và **Chặn người dùng** (`/blocked-users`).
  - **Hội nhóm cộng đồng (`/groups`, `/groups/:groupId`):** Khám phá, tạo/chỉnh sửa/giải tán nhóm (`PUBLIC`/`PRIVATE`), chính sách tham gia (mở, duyệt tay, trả lời câu hỏi), mời bạn bè, phân quyền (`OWNER`/`ADMIN`/`MEMBER`), duyệt/từ chối yêu cầu tham gia & bài viết chờ duyệt (lẻ hoặc hàng loạt), ghim bài viết và theo dõi bài viết cá nhân trong nhóm.
  - **Nhắn tin & Lyora AI (`/messages`):** Nhắn tin thời gian thực 1-1 và nhóm chat (văn bản, ảnh, video, âm thanh, chia sẻ bài viết, trả lời tin nhắn), trạng thái đang nhập (`typing`), đánh dấu đã đọc, 6 cảm xúc tin nhắn, kho media/bài viết, **tóm tắt lịch sử hội thoại bằng AI** và kênh trò chuyện streaming với **Trợ lý Lyora AI**.
  - **Thông báo, báo cáo & hỗ trợ:** Thông báo thời gian thực (chấp nhận kết bạn nhanh ngay trong popup), báo cáo vi phạm bài viết/tài khoản (10 nhóm lý do), xem cảnh cáo vi phạm (`/warnings`), gửi yêu cầu hỗ trợ & trò chuyện trực tiếp với quản trị viên (`/support`).
  - **Hồ sơ & trợ năng:** Xem/cập nhật hồ sơ cá nhân (`/:userId`, tải ảnh đại diện/ảnh bìa), đổi mật khẩu, chỉnh cỡ chữ (`normal`/`large`) và giảm hiệu ứng chuyển động (`reduceMotion`).
- **Trung Tâm Quản Trị (Admin Portal — `/admin` | `ADMIN` & `SUPER_ADMIN`):**
  - **Tổng quan (`/admin`):** Dashboard thống kê người dùng, bài viết, báo cáo chờ xử lý, hỗ trợ chờ tiếp nhận và hoạt động nền tảng.
  - **Quản lý người dùng (`/admin/users`, `/admin/users/:userId`):** Danh sách, thống kê, trạng thái trực tuyến, hồ sơ quản trị, tạo tài khoản, khóa/mở khóa (ngắt socket realtime), đánh dấu/gỡ vi phạm ảnh đại diện/ảnh bìa; **xóa vĩnh viễn tài khoản** (chỉ `SUPER_ADMIN`).
  - **Quản lý bài viết & Hashtag (`/admin/posts`, `/admin/posts/likes-leaderboard`):** Thống kê, bảng xếp hạng lượt thích, ẩn/khôi phục/đánh dấu vi phạm/xóa bài viết & bình luận, duyệt hàng đợi AI gắn cờ, xử lý khiếu nại bài viết, kiểm duyệt & ghim Hashtag.
  - **Quản lý hội nhóm (`/admin/groups`, `/admin/groups/:groupId`):** Thống kê, xem thành viên/bài viết, chỉnh cấu hình, khóa/mở khóa, đánh dấu vi phạm (nhóm/avatar/cover) và giải tán nhóm.
  - **Báo cáo & Kiểm duyệt (`/admin/reports`):** Xử lý vụ việc báo cáo bài viết/tài khoản (`NONE`, `WARN`, `HIDE_POST`, `REMOVE_POST`, `LOCK_USER`) và khiếu nại mở khóa tài khoản.
  - **Hỗ trợ & giao tiếp nội bộ (`/admin/support`, `/admin/messages`):** Tiếp nhận & cập nhật yêu cầu hỗ trợ, phối hợp nhiều quản trị viên (`ADMIN_COLLABORATOR`), chủ động trao đổi khiếu nại bài viết (`ADMIN_OUTREACH`), chat nội bộ 1-1 và nhóm chat quản trị (`ADMIN_DIRECT`, `ADMIN_GROUP`).
  - **Quản trị AI (`/admin/ai`):** Tổng quan & phân tích hiệu suất AI (lượt gọi, độ trễ, token, lỗi), bật/tắt và tinh chỉnh cấu hình runtime (AI Chat, gợi ý bài viết + quota, kiểm duyệt + `FAIL_CLOSED`/`FAIL_OPEN`, job gắn chủ đề, bảng tin đề xuất), kiểm tra kết nối AI thủ công, chạy ngay/thử lại tagging jobs, tra cứu logs và xuất báo cáo CSV.
  - **Phân tích & Cài đặt hệ thống (`/admin/analytics`, `/admin/settings`):** Biểu đồ & báo cáo hoạt động nền tảng theo ngày/giờ; xem tình trạng sức khỏe hệ thống (Backend/DB/Redis) và yêu cầu AI đánh giá sức khỏe; xem và cập nhật **giới hạn nội dung toàn hệ thống** (chỉnh sửa chỉ `SUPER_ADMIN`).

> [!NOTE]
> **Phạm vi sản phẩm:** Nền tảng Lyora tập trung 100% vào mạng xã hội cộng đồng và giao tiếp thời gian thực; dự án **không** bao gồm hoạt động thương mại điện tử, thanh toán đơn hàng hay cấp phát key bản quyền phần mềm, và **hiện chưa triển khai** gọi thoại / gọi video trực tuyến (WebRTC).

Key Highlights:
- **Strict Layered Architecture:** Tách biệt triệt để các tầng Core, Data Layer (Repository/Service/Query), UI Layer (View-Controller) và Routing.
- **Unified Visual Identity:** Áp dụng hệ thống thiết kế Cyber Precision & Ambient Clarity (`DESIGN.md`) với giao diện trực quan thống nhất (Single Theme - Light Mode).
- **Unified Language:** 100% tiếng Việt chuẩn mực, rõ ràng cho mọi thành phần giao diện người dùng và thông báo hệ thống.
- **Real-time Communication:** Tích hợp Socket.IO (`/realtime`) cho nhắn tin, cảm xúc, thông báo, kết bạn, chặn người dùng, thu hồi phiên đăng nhập và streaming Lyora AI.
- **AI-assisted Community Platform:** Kết hợp Google Gemini AI cho trợ lý streaming, gợi ý nội dung bài viết, kiểm duyệt tự động, gắn nhãn chủ đề đề xuất bảng tin, gắn nhãn gợi ý bạn bè, tóm tắt hội thoại và đánh giá sức khỏe hệ thống.
- **Zero-Tolerance Quality:** Kiểm soát nghiêm ngặt toàn bộ kiểu dữ liệu (Strict TypeScript) và kiểm định mã nguồn (ESLint Flat Config) trên toàn monorepo.

---

## 2. Project Structure

```text
Lyora/
├── .agents/                        # AI Agent rules, skills, and standardized workflows
├── architecture_backend/           # Comprehensive NestJS Backend Architecture documentation
├── architecture_web/               # Comprehensive ReactJS Web Frontend Architecture documentation
├── DESIGN.md                       # Design System Tokens & Brand Visual Guidelines
├── PRODUCT.md                      # Product definition, actors, scope & principles
│
├── lyora_backend/                  # Backend API & WebSocket Workspace (NestJS :3000)
│   ├── src/
│   │   ├── common/                 # Interceptors, Filters, Guards, Decorators, DTOs, Enums, BaseEntity
│   │   ├── config/                 # App, AI, Cloudinary, Database, Feed, Friend Suggestions, JWT, Mail, Redis
│   │   ├── database/               # TypeORM PostgreSQL module, data sources & 32 migrations
│   │   ├── redis/                  # Redis caching service & RedisThrottlerStorage
│   │   ├── modules/                # 20 domain modules
│   │   │   ├── admin-ai/           # AI telemetry overview, analytics, runtime settings, CSV export
│   │   │   ├── ai/                 # Core AI abstraction (Gemini provider, runtime config, usage recorder)
│   │   │   ├── ai-chat/            # Streaming Lyora AI assistant & internal knowledge base
│   │   │   ├── auth/               # OTP register/reset, login, JWT dual-token, multi-device sessions
│   │   │   ├── blocks/             # User blocking & unblock management
│   │   │   ├── conversations/      # Social 1-1 & group chat management (idempotency support)
│   │   │   ├── friends/            # Friend requests, search, @mention & smart suggestions (geo/mutual/AI)
│   │   │   ├── groups/             # Community groups, join workflows, moderation & admin groups
│   │   │   ├── hashtags/           # Trending/suggested hashtags, mentions & admin moderation
│   │   │   ├── health/             # Public health check endpoint
│   │   │   ├── mail/               # SMTP mail service (OTP & notifications)
│   │   │   ├── messages/           # Messages, media uploads, reactions, read receipts & AI summaries
│   │   │   ├── notifications/      # 49 notification types & realtime updates
│   │   │   ├── platform-activity/  # Hourly platform activity aggregation (Cron) & analytics API
│   │   │   ├── posts/              # Posts, video feed, reactions, comments, shares, bookmarks, AI moderation/suggestions/tagging
│   │   │   ├── realtime/           # Socket.IO /realtime gateway & event handlers
│   │   │   ├── reports/            # User/post reports, violation warnings & account appeals
│   │   │   ├── support/            # Client support tickets, admin outreach & internal admin chat
│   │   │   ├── system-settings/    # Dynamic content limits & system health AI assessment
│   │   │   └── users/              # User accounts, public/admin profiles, profile media & moderation
│   │   └── main.ts                 # Application bootstrap (CORS, Helmet, ValidationPipe)
│   ├── seed/                       # Database seed scripts & mock data generators
│   ├── script/                     # Dev runner & database maintenance scripts
│   ├── test/                       # E2E & integration test suites
│   └── package.json
│
├── lyora_web/                      # Unified Web Frontend Workspace (React 19 + Vite :5173)
│   ├── src/
│   │   ├── core/                   # Shared infrastructure (apiClient, storage, toast, stores, websocket, UI primitives)
│   │   ├── features/               # 15 Pure TypeScript Data Layer modules (Repositories, Services, Query Hooks, Models)
│   │   │   ├── admin-ai/
│   │   │   ├── ai-chat/
│   │   │   ├── auth/
│   │   │   ├── blocks/
│   │   │   ├── conversations/
│   │   │   ├── friends/
│   │   │   ├── groups/
│   │   │   ├── hashtags/
│   │   │   ├── messages/
│   │   │   ├── notifications/
│   │   │   ├── posts/
│   │   │   ├── reports/
│   │   │   ├── support/
│   │   │   ├── system/
│   │   │   └── user/
│   │   ├── ui/                     # UI View Layer (30 screens across auth, client, admin + shared components)
│   │   │   ├── admin/              # Admin Portal (14 views: dashboard, users, posts, leaderboard, groups, reports, support, messages, ai, analytics, settings, profile)
│   │   │   ├── auth/               # Auth Views (3 views: login, register, forgot-password)
│   │   │   ├── client/             # Client Portal (13 views: home, videos, groups, group detail, search, hashtag, post detail, messages, friends, blocked-users, warnings, support, profile)
│   │   │   └── shared/             # Reusable cross-portal UI components (account security, violation indicators, etc.)
│   │   ├── routes/                 # Centralized routing (AppRoutes.tsx, paths.ts, RoleRoute, GuestRoute)
│   │   └── tests/                  # Vitest unit & integration test suites
│   ├── vite.config.ts              # Vite configuration with path aliases (@, @core, @features, @ui)
│   └── package.json
│
├── scripts/                        # Monorepo helper scripts (dev.mjs)
├── package.json                    # Root workspace orchestrator scripts
└── README.md                       # Master project documentation
```

---

## 3. Technology Stack

| Layer | Backend (`lyora_backend`) | Frontend (`lyora_web`) |
| :--- | :--- | :--- |
| **Runtime & Language** | Node.js (`^20.19.0 \|\| >=22.12.0`), TypeScript 5.9 | Browser, TypeScript 5.9 |
| **Framework & Build** | NestJS 11, `@nestjs/cli` 11 | React 19, Vite 8 |
| **Database & Cache** | PostgreSQL (`pg`), TypeORM 0.3, Redis (`ioredis` 5 + `RedisThrottlerStorage`) | StorageService, TokenStorage |
| **Realtime & Scheduling** | Socket.IO 4.8 (`@nestjs/platform-socket.io`), `@nestjs/schedule` (Cron) | Socket.IO Client 4.8 |
| **AI & Cloud Services** | Google Gemini AI (`@google/genai`), Cloudinary 2, Nodemailer 10 | - |
| **Server State & Data** | - | TanStack React Query 5 (10-min default cache) |
| **Client State** | - | Zustand 5 (`authStore`, `toastStore`, `websocketStore`) |
| **Validation** | `class-validator`, `class-transformer` | Zod 4 runtime schemas |
| **Styling & UI** | - | TailwindCSS 4, Custom Design Tokens, `emoji-picker-react` |
| **Routing & Guards** | NestJS Guards (`ThrottlerGuard`, `JwtAuthGuard`, `RolesGuard`) | React Router 7 (`RoleRoute`, `GuestRoute`) |
| **HTTP & Security** | Express, Helmet 8, CORS, `@nestjs/throttler` 6, `bcrypt` 6 | Axios 1.8 with 401 refresh token queue |
| **Testing Engine** | Jest 29 (`ts-jest`, `supertest`) | Vitest 5 |
| **Code Linter** | ESLint 9 (Flat Config) | ESLint 9 (Flat Config) |

---

## 4. Architecture Overview

### 4.1. Unidirectional Data Flow

Lyora Web enforces a strict, single-direction data flow with decoupled boundaries:

```text
[UI View] (*View.tsx)
    │  Initializes controller once: `const controller = use...Controller()`
    ▼
[UI Controller] (*.controller.ts)
    │  Dispatches mutation/query from Data Layer
    ▼
[Query Hook] (*.query.ts) ── [Query Key Factory] (*.keys.ts)
    │  Calls domain service
    ▼
[Feature Service] (*.service.ts)
    │  Executes client business logic, updates storage
    ▼
[Feature Repository] (*.repository.ts)
    │  Abstracts HTTP calls
    ▼
[Core API Client] (apiClient.ts)
    │  Injects Bearer token & handles 401 token refresh queue
    ▼
[NestJS Backend API] (:3000/api)
```

### 4.2. View-Controller Contract

- Every View initializes its controller **exactly once**: `const controller = use[ModuleName]Controller();`.
- The View directly accesses state and handlers via the `controller` object (e.g., `controller.handleSubmit`, `controller.formData`, `controller.isLoading`).
- Zero destructuring or handler re-declaration in Views.
- Subcomponents directly receive `{ controller: [ModuleName]Controller }`.

### 4.3. Cache Configuration

- Default system-wide `staleTime`: **10 minutes** (`600,000 ms`).
- Default system-wide `gcTime`: **15 minutes** (`900,000 ms`).
- Cache invalidation is centralized via hierarchical Query Key Factories (`authKeys`, `postKeys`, `groupKeys`, `messagesKeys`, `notificationsKeys`, `friendsKeys`, `systemKeys`, `userKeys`, etc.).

### 4.4. Realtime WebSocket & Background Jobs

- **WebSocket Gateway (`/realtime` namespace):** Xác thực JWT khi kết nối, tự động đưa client vào phòng `user:{userId}`, `session:{sessionId}` và `role:admins` (với `ADMIN`/`SUPER_ADMIN`). Hỗ trợ rate-limit riêng cho các sự kiện:
  - Nhắn tin: `message.send`, `message.typing.start/stop`, `message.react`, `message.reaction.remove`, `message.read`.
  - Lyora AI streaming: `ai.chat.send`, `ai.chat.stop`, `ai.chat.retry`.
  - Bạn bè & Chặn: `friend.request.send/accept/remove`, `friend.remove`, `friendship.updated`, `user.block.updated`.
  - Hệ thống & Phiên: `notification.created/updated`, `session.updated`, `session.revoked` (thu hồi phiên/khóa/xóa tài khoản).
- **Cron Jobs nền (`@nestjs/schedule`):**
  - `post-topic-tagging` (`0 */2 * * * *`): Tự động gắn nhãn chủ đề bài viết bằng AI theo lô phục vụ bảng tin đề xuất.
  - Friend profile tagging (`0 */2 * * * *`): Tự động gắn nhãn hồ sơ người dùng bằng AI theo lô phục vụ gợi ý kết bạn.
  - Platform activity aggregation (`*/1 * * * *`): Tổng hợp và lưu trữ chỉ số hoạt động nền tảng theo giờ.

---

## 5. Installation & Setup

### 5.1. Prerequisites

- **Node.js:** Version `^20.19.0` hoặc `>=22.12.0` (khuyến nghị LTS).
- **npm:** Version `10.x` trở lên.
- **PostgreSQL:** Version `15+` chạy tại `localhost:5432` với database `lyora_db`.
  - Có thể khởi chạy nhanh bằng Docker:
    ```bash
    docker run --name lyora-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=lyora_db -p 5432:5432 -d postgres:16-alpine
    ```
- **Redis (tùy chọn khi dev, khuyến nghị cho production):** Dùng cho cache, session revocation và `RedisThrottlerStorage`.

### 5.2. Install Dependencies

Cài đặt dependencies cho toàn bộ workspaces từ thư mục gốc monorepo:

```bash
npm install
```

### 5.3. Environment Configuration

Tạo hoặc kiểm tra tệp `lyora_backend/.env` (sử dụng giá trị riêng của môi trường bạn, **không** commit bí mật thật):

```env
# App & CORS
PORT=3000
NODE_ENV=dev
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173

# Database (PostgreSQL)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/lyora_db
# Mặc định true khi NODE_ENV=dev/development, luôn false khi production
DB_SYNCHRONIZE=true

# JWT
JWT_SECRET=your_jwt_access_secret_here
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_jwt_refresh_secret_here
JWT_REFRESH_EXPIRES_IN=30d

# Redis (tùy chọn)
REDIS_URL=
REDIS_HOST=
REDIS_PORT=6379
REDIS_PASSWORD=

# Mail / SMTP (dùng cho OTP đăng ký & quên mật khẩu)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your_smtp_user@example.com
SMTP_PASS=your_smtp_app_password
SMTP_FROM=Lyora <no-reply@lyora.com>

# Cloudinary (lưu trữ ảnh/video/âm thanh)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Gemini AI
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODEL=gemma-4-31b-it
AI_REQUEST_TIMEOUT_MS=20000
AI_MAX_OUTPUT_TOKENS=2048
AI_DAILY_QUOTA_PER_USER=30
AI_CHAT_STREAM_TIMEOUT_MS=60000
AI_CHAT_MAX_OUTPUT_TOKENS=1536
AI_CHAT_HISTORY_LIMIT=14
AI_POST_MODERATION_ENABLED=true
AI_POST_MODERATION_FAIL_MODE=FAIL_CLOSED

# Bảng tin đề xuất (Feed Ranking)
FEED_RANKING_ENABLED=true
FEED_TOPIC_TAGGING_ENABLED=true
FEED_TOPIC_BATCH_SIZE=20
FEED_WEIGHT_GRAVITY=1.5
FEED_WEIGHT_FRIEND=1
FEED_WEIGHT_INTERACTION=0.5
FEED_WEIGHT_INTEREST=1
FEED_PENALTY_SEEN=0.5
FEED_PENALTY_INTERACTED=0.5

# Gợi ý bạn bè (Friend Suggestions)
FRIEND_SUGGESTION_DEFAULT_RADIUS_KM=25
FRIEND_SUGGESTION_DISMISS_DAYS=30
FRIEND_PROFILE_TAGGING_ENABLED=true
FRIEND_PROFILE_TAGGING_BATCH_SIZE=20
```

> [!TIP]
> **Đồng bộ schema Database:** Theo [database.config.ts](lyora_backend/src/config/database.config.ts), `DB_SYNCHRONIZE` mặc định bật (`true`) khi `NODE_ENV` là `dev`/`development` và luôn tắt (`false`) ở `production`. Khi chạy migration thủ công (hoặc triển khai production), sử dụng lệnh `npm run migration:run`.

### 5.4. Running the Development Environment

Chạy đồng thời Backend và Frontend:

```bash
npm run dev
```

Hoặc chạy riêng từng workspace:

```bash
# Start Backend only (:3000)
npm run backend:dev

# Start Frontend only (:5173)
npm run web:dev
```

---

## 6. Monorepo Scripts Reference

Các script chính có thể thực thi trực tiếp từ thư mục gốc monorepo:

| Command | Action | Workspace Target |
| :--- | :--- | :--- |
| `npm run dev` | Run Backend and Frontend concurrently | Both |
| `npm run build` | Build all workspaces for production | Both |
| `npm run test` | Execute test suites across all workspaces | Both |
| `npm run lint` | Run ESLint checks concurrently | Both |
| `npm run backend:install` | Clean install backend dependencies (`npm ci`) | `lyora_backend` |
| `npm run backend:dev` | Start NestJS in watch mode (`:3000`) | `lyora_backend` |
| `npm run backend:build` | Compile NestJS production bundle | `lyora_backend` |
| `npm run backend:start` | Run compiled NestJS production server | `lyora_backend` |
| `npm run backend:deploy:build` | Install and build backend for deployment | `lyora_backend` |
| `npm run backend:test` | Run Jest unit tests | `lyora_backend` |
| `npm run backend:lint` | Run ESLint with auto-fix | `lyora_backend` |
| `npm run backend:seed` | Insert default seed data into PostgreSQL | `lyora_backend` |
| `npm run backend:db:reset` | Clean and truncate all database tables | `lyora_backend` |
| `npm run migration:run` | Run pending TypeORM database migrations | `lyora_backend` |
| `npm run web:install` | Clean install web dependencies (`npm ci`) | `lyora_web` |
| `npm run web:dev` | Start Vite dev server (`:5173`) | `lyora_web` |
| `npm run web:build` | Run TypeScript check & Vite build | `lyora_web` |
| `npm run web:preview` | Preview production Vite build locally | `lyora_web` |
| `npm run web:deploy:build` | Install and build web for deployment | `lyora_web` |
| `npm run web:test` | Run Vitest unit & integration test suites | `lyora_web` |
| `npm run web:lint` | Run ESLint checks | `lyora_web` |

---

## 7. Testing & Quality Verification

Để kiểm tra chất lượng toàn bộ dự án:

```bash
# 1. Run all linters (must return 0 errors)
npm run lint

# 2. Run all builds (TypeScript & bundler compilation)
npm run build

# 3. Run all test suites
npm run test
```

Phạm vi kiểm thử:
- **`lyora_backend`**: Jest unit tests (`npm run backend:test`) và E2E tests (`npm run test:e2e --workspace=lyora_backend`).
- **`lyora_web`**: Vitest unit & integration test suites (`npm run web:test`).

---

## 8. Official Documentation Links

- **Product Definition:** [PRODUCT.md](PRODUCT.md)
- **Design System & Tokens:** [DESIGN.md](DESIGN.md)
- **Backend Architecture:** [architecture_backend/README.md](architecture_backend/README.md)
  - [API Rules & Conventions](architecture_backend/api_rules.md)
  - [Security & Performance Guidelines](architecture_backend/security_and_performance.md)
  - [Development Workflow & Lifecycle](architecture_backend/workflow.md)
- **Frontend Architecture:** [architecture_web/README.md](architecture_web/README.md)
  - [View-Controller Architecture](architecture_web/architecture/controller.md)
  - [Data Flow & TanStack Query](architecture_web/architecture/data_flow.md)
  - [UI View Layer Rules](architecture_web/architecture/ui.md)
  - [Service & Repository Pattern](architecture_web/architecture/service_repository.md)
  - [Core State & Providers](architecture_web/architecture/provider.md)
  - [Routing & Navigation](architecture_web/navigation/README.md)
  - [Feature Development & Definition of Done](architecture_web/feature-development/README.md)
- **AI Agent Guidelines & Skills:** [.agents/README.md](.agents/README.md)

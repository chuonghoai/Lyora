# Backend Architecture (`lyora_backend`)

Backend của hệ thống được xây dựng bằng **NestJS** trên nền tảng **Node.js** và **TypeScript**, đặt tại thư mục **`lyora_backend/`** trong cấu trúc Monorepo.

---

## 1. Các luồng hoạt động chính (API Flow)

Dựa trên kiến trúc chuẩn của NestJS, luồng hoạt động của mọi request API diễn ra như sau:

```mermaid
graph TD
    Client["Client Request (lyora_web)"] --> Middleware["Middleware / Helmet / CORS"]
    Middleware --> Guard["Guards (JwtAuthGuard / RolesGuard)"]
    Guard --> InterceptorPre["Interceptors (Pre-controller: Logging)"]
    InterceptorPre --> Pipe["Pipes (ValidationPipe)"]
    Pipe --> Controller["NestJS Controller (@Controller)"]
    Controller --> Service["Business Service (@Injectable)"]
    Service --> DAL["Data Access Layer (TypeORM Repository / Entities)"]
    DAL --> Database[("Database (PostgreSQL)")]
    Service --> Redis[("Redis (Token / Cache / Fallback In-Memory)")]
    Service -.-> External["External Services"]
    Service --> InterceptorPost["Interceptors (Post-controller: TransformResponse)"]
    InterceptorPost --> Client
    Service -.-> ExceptionFilter["Exception Filters (HttpExceptionFilter)"]
    ExceptionFilter -.-> Client
```

---

## 2. Ranh giới kiến trúc Monorepo & Bảo mật Secrets

- **Độc lập tuyệt đối:** `lyora_backend` là một workspace backend độc lập. Không phụ thuộc vào source code của `lyora_web`.
- **Không chia sẻ Secrets với Frontend:**
  - Toàn bộ thông tin nhạy cảm (Database URL, Database Password, JWT Secret, Redis URL, API Keys bên thứ ba) **BẮT BUỘC** được lưu trữ trong file `.env` nội bộ của `lyora_backend` và nạp qua `ConfigService`.
  - **TUYỆT ĐỐI KHÔNG** chia sẻ các secrets này sang `lyora_web` hoặc bất kỳ nơi nào có thể bị đóng gói vào bundle của trình duyệt.
- **Loại bỏ i18n:** Backend trả về các mã lỗi chuẩn (`statusCode`, `error`, `message`) bằng tiếng Việt thống nhất; không duy trì hệ thống đa ngôn ngữ `nestjs-i18n`.

---

## 3. Module AI Cốt Lõi (`AiModule`)

- **Ranh giới hạ tầng:** `lyora_backend/src/modules/ai/` chỉ đóng vai trò hạ tầng dùng chung (không khai báo Controller, không chứa nghiệp vụ bài viết hay kiểm duyệt).
- **Trừu tượng hóa nhà cung cấp (Provider Abstraction):** `AiService` giao tiếp qua token `AI_PROVIDER` (`IAiProvider`), mặc định triển khai bằng `GeminiProvider` (`@google/genai`) có cơ chế retry lỗi tạm thời và fallback sang `gemma-4-31b-it`. Các biến cấu hình (`AI_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_OUTPUT_TOKENS`, `AI_DAILY_QUOTA_PER_USER`) được nạp qua `aiConfig` từ `.env` nội bộ của `lyora_backend`.
- **Bảo mật:** API key tuyệt đối chỉ nằm ở `lyora_backend/.env`, không truyền sang `lyora_web` và không log nội dung prompt/phản hồi người dùng.
- **Mở rộng tính năng AI mới:** Feature module (ví dụ `PostsModule`) import `AiModule`, inject `AiService`, định nghĩa prompt + JSON Schema + kiểm soát hạn mức Redis tại service nghiệp vụ riêng của module đó.

---

## 4. Bảng tin đề xuất (`GET /posts?sort=recommended`)

- **Chấm điểm bằng công thức, không gọi AI khi tải bảng tin:** `FeedRankingService` lấy tối đa 500 bài trong 30 ngày (cùng điều kiện quyền xem của `findAllPaginated`), chấm điểm theo độ thân với tác giả, tương tác của bài, sở thích chủ đề, độ mới (giảm dần kiểu Hacker News), rồi đa dạng hóa (không quá 2 bài liên tiếp cùng tác giả). Bài cũ hơn cửa sổ được nối phía sau theo thứ tự mới nhất.
- **Snapshot 10 phút:** thứ tự xếp hạng của mỗi người dùng lưu ở Redis `feed:ranked:{scope}:{userId}`; lật trang đọc tiếp snapshot nên không trùng/sót bài. Trang 1 dựng lại nếu snapshot cũ hơn 1 phút; đăng/chia sẻ/ẩn bài xóa snapshot. Bài đã hiện lưu ở `feed:seen:{userId}` (3 ngày) để giảm điểm.
- **AI gắn chủ đề theo lô:** `PostTaggingService` (cron 2 phút, khóa Redis `lock:post-tagging`) gửi tối đa 20 bài `topicsStatus = PENDING` trong **một** request Gemini, chỉ được chọn trong danh sách cố định `constants/post-topics.constant.ts`. Lỗi thì thử lại tối đa 3 lần rồi `FAILED`; bảng tin vẫn chạy bình thường khi thiếu chủ đề.
- **Ẩn bài:** `POST/DELETE /posts/:id/hide` ghi bảng `post_feedback`; bài bị ẩn không hiện trên bảng tin/tìm kiếm/video và làm giảm điểm tác giả + chủ đề đó.
- **Cấu hình:** `FEED_RANKING_ENABLED`, `FEED_TOPIC_TAGGING_ENABLED`, `FEED_TOPIC_BATCH_SIZE`, các trọng số `FEED_WEIGHT_*` / `FEED_PENALTY_*` trong `config/feed.config.ts`.

---

## 5. Nguồn chân lý (Source of Truth)
- Module tham chiếu chuẩn: `AuthModule` (`auth.controller.ts`, `auth.service.ts`, `jwt.strategy.ts`).
- Đọc tiếp các quy định chi tiết tại:
  - [API Rules (Controller, Service, DTO, Repository)](api_rules.md)
  - [Security & Performance Rules](security_and_performance.md)
  - [Development Workflow & API Lifecycle](workflow.md)

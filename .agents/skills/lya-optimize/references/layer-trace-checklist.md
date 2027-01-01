# Layer Trace & Completion Report Reference (`/lya-optimize`)

Tài liệu tham chiếu nhanh giúp truy vết đầy đủ thành phần liên quan theo đúng kiến trúc Lyora Monorepo trong **Phase 2 – Phase 5**, kèm mẫu báo cáo chuẩn cho **Phase 6**.

---

## 1. Ma trận truy vết đa layer (Cross-Layer Trace Matrix)

### A. Frontend (`lyora_web`)

Luồng dữ liệu chuẩn:
`Routes/Guards (src/routes/) -> UI View (*View.tsx) -> UI Controller (*.controller.ts) -> Query/Mutation Hook (*.query.ts, *.keys.ts) -> Feature Service (*.service.ts) -> Feature Repository (*.repository.ts) -> Core API / Store / WS (src/core/)`

| Layer / Vị trí | Cần kiểm tra gì khi nghiệp vụ thay đổi? |
| :--- | :--- |
| **Routes & Guards** (`src/routes/paths.ts`, `AppRoutes.tsx`, `src/core/guards/`) | Điều kiện truy cập (`RoleRoute`, `GuestRoute`), tham số URL/query params, luồng redirect sau thao tác. |
| **UI View** (`src/ui/{admin,auth,client}/**/*View.tsx`) | Hiển thị trạng thái mới (empty/loading/error/success), điều kiện disable/ẩn/hiện nút bấm, văn bản Tiếng Việt, tuân thủ `DESIGN.md`, không nhúng logic phức tạp vào JSX, truy cập qua `controller.`. |
| **UI Controller** (`src/ui/**/*.controller.ts`) | Handler điều phối sự kiện, optimistic/local state, validation đầu vào trước khi gọi mutation, thông báo toast, tránh duplicate state. |
| **TanStack Query** (`src/features/*/hooks/*.query.ts`, `*.keys.ts`) | Query keys (có phụ thuộc filter/params mới không?), `invalidateQueries` / `setQueryData`, `enabled` condition, `staleTime` mặc định (10 phút trong `AppProviders`). |
| **Feature Service & Model** (`src/features/*/services/`, `models/`, `types/`) | Logic chuẩn hóa/biến đổi dữ liệu, Zod schema runtime validation, mapping DTO giữa API và UI model. |
| **Feature Repository & Core API** (`src/features/*/repositories/`, `src/core/api/apiClient.ts`) | HTTP method, endpoint path, query params, request body, response envelope (`ApiResponse`, `ApiError`). |
| **State & Realtime** (`src/core/store/`, `src/core/websocket/`) | Zustand store synchronization, WebSocket event listeners/emitters, cleanup subscription khi unmount hoặc logout. |
| **Shared Core** (`src/core/components/`, `hooks/`, `utils/`) | Rà soát mọi module đang tái sử dụng thành phần `@core` trước khi chỉnh sửa để tránh regression chéo. |

### B. Backend (`lyora_backend` — khi thuộc phạm vi)

Luồng xử lý chuẩn:
`Middleware -> Guards -> Interceptors (Pre) -> Pipes -> NestJS Controller -> Business Service -> TypeORM Repository / Entity -> PostgreSQL / Redis / WebSocket Gateway`

| Layer / Vị trí | Cần kiểm tra gì khi nghiệp vụ thay đổi? |
| :--- | :--- |
| **Guards & Auth** (`src/common/guards/`, `src/modules/auth/`) | Quyền truy cập theo vai trò (`SUPER_ADMIN`, `ADMIN`, `CLIENT`), kiểm tra ownership tài nguyên. |
| **DTO & Validation** (`src/modules/*/dto/`) | Rule `class-validator`, whitelist/transform của `ValidationPipe`, thông báo lỗi Tiếng Việt rõ ràng. |
| **Controller** (`src/modules/*/*.controller.ts`) | Route path, HTTP verb, query/param/body binding, Swagger/response format qua `TransformResponse`. |
| **Service & Business Logic** (`src/modules/*/*.service.ts`) | Quy tắc xử lý mới, transaction/rollback khi ghi nhiều bảng, side effects (notification, counter, event), các service khác đang inject service này. |
| **Entity & Database** (`src/modules/*/entities/`, `src/database/`) | Ràng buộc cột (`nullable`, `unique`, `enum`), foreign keys, index, tác động lên dữ liệu cũ đang tồn tại trong DB. |
| **Redis & WebSocket** (`src/redis/`, gateways) | Cache invalidation key, rate limit/quota, payload event realtime phát cho client. |

---

## 2. Điểm kiểm tra rủi ro đồng bộ & Regression (High-Risk Checkpoints)

- **Cache Staleness:** Với `staleTime: 10 phút` mặc định ở Frontend, mọi thay đổi dữ liệu qua mutation hoặc WebSocket phải xác định rõ danh sách Query Keys cần `invalidateQueries` hoặc cập nhật cache tương ứng.
- **Contract Parity:** Request/Response DTO ở `lyora_backend` phải khớp 100% với types/Zod schemas ở `lyora_web/src/features/*` (kể cả field optional/nullable và mã lỗi).
- **Realtime Parity:** Nếu chức năng có WebSocket, tên event và cấu trúc payload phải đồng bộ giữa Backend Gateway và `lyora_web/src/core/websocket` / feature listeners.
- **Authorization Parity:** Điều kiện ẩn/hiện hoặc chặn thao tác ở Frontend (`RoleRoute`, UI state) phải tương ứng với quyền thực thi ở Backend (`JwtAuthGuard`, `RolesGuard`, ownership check).
- **Shared Blast Radius:** Trước khi sửa file trong `lyora_web/src/core` hoặc `lyora_backend/src/common`, luôn tìm tất cả call sites trên toàn monorepo để đánh giá ảnh hưởng sang các tính năng không thuộc phạm vi task.

---

## 3. Mẫu Completion Report chuẩn (Phase 6)

```markdown
## Completion Report (`/lya-optimize`)

### 1. Requirement Summary
- **Yêu cầu thay đổi:** ...
- **Nghiệp vụ trước khi thay đổi:** ...
- **Nghiệp vụ sau khi thay đổi:** ...

### 2. Implementation Summary
- **Thành phần đã chỉnh sửa:**
  - Frontend (`lyora_web`): ...
  - Backend (`lyora_backend`): ... (hoặc Không thuộc phạm vi)
- **File tạo mới / xóa bỏ:** ... (hoặc Không có)
- **Thay đổi quan trọng theo từng layer:**
  - UI / View & Controller: ...
  - Data Layer / State / Cache: ...
  - Backend Service / DTO / Entity: ...

### 3. Business Logic Changes
- **Cơ chế hoạt động mới:** ...
- **Quy tắc nghiệp vụ được thay đổi:** ...
- **Trường hợp đặc biệt / edge cases đã xử lý:** ...

### 4. Testing Results
- **Các kiểm tra đã chạy:**
  - `...`: [PASS / FAIL / NOT RUN - lý do]
- **Kết quả kiểm chứng luồng nghiệp vụ & regression:** ...
- **Lỗi còn tồn tại (nếu có):** ...

### 5. Remaining Issues
- **Nội dung chưa triển khai:** ...
- **Vấn đề cần Developer xác nhận:** ...
- **Rủi ro hoặc giới hạn môi trường còn tồn tại:** ... (gắn nhãn Severity theo `shared-reporting-rules.md` nếu có issue)
```

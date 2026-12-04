---
name: lya-optimize
description: >-
  Thay đổi cơ chế, nghiệp vụ, quy tắc xử lý hoặc luồng hoạt động của các chức năng hiện có trong dự án Lyora theo yêu cầu Developer, triển khai đồng bộ trên toàn bộ các layer liên quan (UI, Controller, State, Data Layer, Backend). Dùng khi cần điều chỉnh cách hoạt động của tính năng hiện có; phân biệt với sửa bug (/lya-fixbug), tạo tính năng mới (/lya-newFeature) và refactor thuần không đổi hành vi.
---

# lya-optimize

**Mục đích:** Tiếp nhận yêu cầu từ Developer về việc thay đổi cơ chế, nghiệp vụ, quy tắc xử lý, luồng hoạt động hoặc cơ chế tương tác của các chức năng hiện có trong dự án **Lyora Monorepo** (`lyora_web` và `lyora_backend`), phân tích nghiệp vụ hiện tại, truy vết đầy đủ thành phần bị ảnh hưởng và triển khai điều chỉnh đồng bộ trên toàn bộ các layer liên quan.

> [!NOTE]
> `/lya-optimize` **không** đơn thuần là skill refactor cấu trúc code hay tối ưu hiệu năng. Phạm vi của skill bao gồm cả việc thay đổi cách thức hoạt động, quy tắc xử lý, luồng nghiệp vụ và cơ chế tương tác của một chức năng đang tồn tại theo yêu cầu của Developer.

---

## Dependencies (Quy tắc phải tuân thủ)

- [Shared Workflow](../../rules/shared-workflow.md)
- [Shared Architecture Rules](../../rules/shared-architecture-rules.md)
- [Shared UI & Content Consistency Rules](../../rules/shared-ui-l10n-rules.md)
- [Shared Reporting Rules](../../rules/shared-reporting-rules.md)
- [Frontend Architecture (lyora_web)](../../../architecture_web/README.md)
- [Backend Architecture (lyora_backend)](../../../architecture_backend/README.md)
- [Design System Tokens](../../../DESIGN.md)
- [Design Taste Skill](../design-taste-frontend/SKILL.md) *(áp dụng trong phạm vi thay đổi nếu có điều chỉnh UI đáng kể; tuyệt đối không redesign toàn màn hình ngoài phạm vi yêu cầu)*
- [Layer Trace & Report Reference](./references/layer-trace-checklist.md) *(checklist truy vết chi tiết theo từng layer Lyora và mẫu báo cáo hoàn thành)*

---

## Phân biệt với các Skill hiện có

| Skill / Loại tác vụ | Trách nhiệm chính | Điểm phân biệt ranh giới |
| :--- | :--- | :--- |
| **`/lya-optimize`** | Thay đổi hoặc điều chỉnh cơ chế, nghiệp vụ, quy tắc xử lý, luồng tương tác của chức năng **hiện có** theo yêu cầu Developer. | Chủ đích thay đổi hành vi/nghiệp vụ đang có và đồng bộ đa layer theo yêu cầu mới. |
| [`/lya-fixbug`](../lya-fixbug/SKILL.md) | Truy vết root cause và lập kế hoạch sửa lỗi khi chức năng hoạt động **sai so với thiết kế hoặc nghiệp vụ hiện tại**. | Không thay đổi định nghĩa nghiệp vụ; chỉ khắc phục sai lệch/lỗi so với hành vi đúng vốn có. |
| [`/lya-newFeature`](../lya-newFeature/SKILL.md) | Thiết kế và lập kế hoạch xây dựng chức năng **hoàn toàn mới** chưa tồn tại trong hệ thống. | Tạo năng lực mới từ đầu; không phải điều chỉnh lại cơ chế của tính năng đang vận hành. |
| [`/lya-analyzeTask`](../lya-analyzeTask/SKILL.md) | Chỉ phân tích requirement, scope, rủi ro và tác động kiến trúc trước khi làm. | Chỉ đọc và xuất báo cáo phân tích; **không** triển khai chỉnh sửa code. |
| **Refactor thuần túy** *(chưa có skill riêng)* | Cải thiện cấu trúc mã nguồn nội bộ (tách hàm, dọn dẹp, tối ưu tổ chức code). | **Giữ nguyên 100%** hành vi nghiệp vụ và kết quả đầu ra bên ngoài. |

**Nguyên tắc phối hợp & bàn giao (Cross-References):**
- Nếu trong quá trình phân tích xác định yêu cầu thực chất là sửa lỗi sai thiết kế hiện tại -> tham chiếu hoặc đề xuất chuyển sang [`/lya-fixbug`](../lya-fixbug/SKILL.md).
- Nếu yêu cầu là xây dựng module/chức năng mới hoàn toàn chưa có trong codebase -> tham chiếu hoặc đề xuất chuyển sang [`/lya-newFeature`](../lya-newFeature/SKILL.md).
- Khi cần viết bộ test case độc lập hoặc integration test chuyên sâu cho Backend -> tham chiếu [`/lya-createTestCase`](../lya-createTestCase/SKILL.md) và [`/lya-newTesting`](../lya-newTesting/SKILL.md) thay vì sao chép lại quy trình của các skill đó.
- Khi cần review toàn bộ branch so với `main` -> sử dụng [`/lya-review-code`](../lya-review-code/SKILL.md).

---

## Nguyên tắc hoạt động cốt lõi

1. Ưu tiên hiểu đúng yêu cầu và nghiệp vụ trước khi chỉnh sửa code.
2. Không tự ý thay đổi nghiệp vụ ngoài phạm vi Developer yêu cầu.
3. Không mặc định rằng yêu cầu chỉ ảnh hưởng đến UI hoặc một layer cụ thể.
4. Chủ động truy vết các thành phần liên quan để xác định phạm vi thay đổi thực tế.
5. Đảm bảo tính đồng bộ giữa UI, Controller, Service, API, State Management và Data Layer.
6. Tái sử dụng kiến trúc, convention và các thành phần sẵn có (`@core`, `@features`, NestJS modules/guards/interceptors).
7. Không tạo mock data, hardcode dữ liệu nghiệp vụ hoặc bổ sung logic giả lập để làm cho chức năng hoạt động.
8. Không tự ý thay đổi API contract hoặc database schema nếu chưa có cơ sở từ yêu cầu và phân tích kỹ thuật.
9. Không xóa bỏ hoặc làm hỏng các chức năng hiện có không thuộc phạm vi thay đổi.
10. Tuân thủ nghiêm ngặt kiến trúc, coding convention, ESLint, `DESIGN.md`, ngôn ngữ Tiếng Việt thống nhất (không dùng i18n) và định hướng phi thương mại (Social Community Domain) của dự án Lyora.

---

## Quy tắc tương tác với Developer

1. Nếu yêu cầu rõ ràng, có thể tiến hành phân tích và triển khai theo quy trình ngay.
2. Nếu thiếu thông tin ảnh hưởng trực tiếp đến tính đúng đắn của nghiệp vụ, **bắt buộc phải hỏi lại** Developer trước khi triển khai.
3. Không hỏi những thông tin có thể xác định chính xác bằng cách khảo sát codebase.
4. Không tự ý lựa chọn một phương án nghiệp vụ khi có nhiều phương án hợp lý nhưng tạo ra kết quả khác nhau.
5. Không mở rộng task sang những chức năng không được yêu cầu.
6. Khi phát hiện vấn đề ngoài phạm vi nhưng có ảnh hưởng trực tiếp đến kết quả, cần báo cáo rõ và xin ý kiến Developer trước khi hành động.

---

## Quy trình triển khai (6-Phase Workflow)

### Phase 1: Requirement Analysis

Tiếp nhận yêu cầu từ Developer và phân tích đầy đủ 6 điểm sau:

1. **Chức năng hoặc nghiệp vụ cần thay đổi.**
2. **Cơ chế hoạt động hiện tại.**
3. **Cơ chế hoạt động mong muốn.**
4. **Những điểm khác biệt giữa logic hiện tại và logic mới.**
5. **Các điều kiện, quy tắc và trường hợp đặc biệt.**
6. **Những chức năng khác có khả năng bị ảnh hưởng.**

> [!IMPORTANT]
> Nếu yêu cầu chưa rõ ràng hoặc có nhiều cách hiểu khác nhau, phải trao đổi với Developer trước khi triển khai. Tuyệt đối không tự suy diễn các quy tắc nghiệp vụ chưa được xác nhận.

---

### Phase 2: Existing Implementation Investigation

Khảo sát code hiện tại để xác định toàn bộ thành phần liên quan (xem thêm checklist chi tiết tại [Layer Trace & Report Reference](./references/layer-trace-checklist.md)).

**Đối với Frontend (`lyora_web`):**
- UI / View components (`src/ui/{admin,auth,client}/**/*View.tsx` và subcomponents).
- Controller (`*.controller.ts`).
- State Management (Zustand stores trong `src/core/store/`, local state).
- TanStack Query (`src/features/*/hooks/*.query.ts`, `*.keys.ts`).
- API layer (`src/core/api/apiClient.ts`, `src/features/*/repositories/*.repository.ts`, `src/features/*/services/*.service.ts`).
- Request / Response handling.
- Data transformation & validation (`src/features/*/models/`, `types/`).
- Cache và invalidation (lưu ý cấu hình mặc định `staleTime` trong `AppProviders`).
- WebSocket hoặc các cơ chế realtime (`src/core/websocket/`) nếu có.
- Routing và navigation (`src/routes/paths.ts`, `src/routes/AppRoutes.tsx`, `src/core/guards/`).
- Shared components, hooks và utilities (`src/core/components/`, `src/core/hooks/`, `src/core/utils/`).

**Đối với Backend (`lyora_backend`, nếu yêu cầu có liên quan):**
- Controller (`src/modules/**/*.controller.ts`).
- Service (`src/modules/**/*.service.ts`).
- Repository / TypeORM query (`src/modules/**/*.repository.ts` hoặc repository inject trong service).
- Entity / DTO (`entities/*.entity.ts`, `dto/*.dto.ts` với `class-validator`).
- Database schema & quan hệ bảng.
- Authentication / Authorization (`JwtAuthGuard`, `RolesGuard`, decorators).
- Validation (`ValidationPipe`, custom pipes).
- Event / WebSocket / Redis cache (`src/redis/`, gateways).
- Các nghiệp vụ phụ thuộc khác trong `src/modules/`.

**Giới hạn khảo sát:** Chỉ khảo sát và thay đổi những thành phần thực sự liên quan đến yêu cầu.

---

### Phase 3: Impact Analysis & Implementation Planning

Trước khi chỉnh sửa code, xác định rõ 7 hạng mục:

1. **Những file cần chỉnh sửa.**
2. **Những file cần tạo mới** *(chỉ khi thực sự cần thiết)*.
3. **Những logic cần loại bỏ hoặc thay thế.**
4. **Những API cần điều chỉnh hoặc bổ sung.**
5. **Những thay đổi liên quan đến data model** *(Zod schema, TypeScript DTO/interface, Entity)*.
6. **Những chức năng phụ thuộc cần cập nhật.**
7. **Các rủi ro regression có thể xảy ra.**

Xây dựng phương án triển khai phù hợp với kiến trúc hiện tại (đối chiếu [Shared Architecture Rules](../../rules/shared-architecture-rules.md)).

> [!CAUTION]
> Nếu phát hiện yêu cầu có ảnh hưởng lớn đến kiến trúc, gây breaking change cho API contract / database schema, hoặc phát sinh thay đổi ngoài phạm vi ban đầu, phải **DỪNG** và trao đổi với Developer trước khi mở rộng phạm vi.

---

### Phase 4: Implementation

Tiến hành triển khai đồng bộ theo phương án đã xác định, tuân thủ các nguyên tắc bắt buộc cho từng layer:

- **UI Layer (`lyora_web/src/ui`):**
  - Điều chỉnh giao diện phù hợp với nghiệp vụ mới.
  - Cập nhật trạng thái hiển thị, điều kiện tương tác và luồng điều hướng.
  - Đảm bảo UI phản ánh chính xác trạng thái dữ liệu thực tế.
  - Không đưa business logic phức tạp trực tiếp vào View; giữ nguyên View-Controller contract (`const controller = use...Controller()`, không destructure, không định nghĩa lại handler trong View).
  - Tuân thủ tokens từ `DESIGN.md`, Tiếng Việt chuẩn mực (không i18n) và không tự ý redesign màn hình ngoài phạm vi thay đổi.

- **Controller / State Management (`*.controller.ts`, `src/core/store`):**
  - Điều chỉnh cách xử lý sự kiện và điều phối nghiệp vụ.
  - Đảm bảo trạng thái được cập nhật đúng.
  - Tránh duplicate state và logic xử lý trùng lặp.

- **Data Layer (`lyora_web/src/features`):**
  - Điều chỉnh API calls (`*.repository.ts`), business logic dữ liệu (`*.service.ts`), query/mutation (`*.query.ts`), query keys (`*.keys.ts`), Zod schemas (`models/`) và data transformation.
  - Cập nhật cache invalidation và refetch khi cần thiết.
  - Đảm bảo request/response tương thích với API contract.
  - Không tạo dữ liệu giả để thay thế dữ liệu từ backend.

- **Backend (`lyora_backend`, nếu thuộc phạm vi):**
  - Điều chỉnh business logic tại đúng layer (`Controller -> Service -> Repository/Entity`).
  - Đảm bảo validation, authorization và tính nhất quán dữ liệu.
  - Kiểm tra ảnh hưởng đến các API và nghiệp vụ phụ thuộc.
  - Chỉ thay đổi database schema khi thực sự cần thiết và được xác định rõ trong phạm vi triển khai.

- **Shared Layer (`lyora_web/src/core`, `lyora_backend/src/common`):**
  - Cập nhật các thành phần dùng chung nếu nghiệp vụ mới thực sự yêu cầu.
  - Rà soát tất cả call sites để đảm bảo không gây ảnh hưởng ngoài ý muốn đến các module khác.

---

### Phase 5: Verification & Regression Testing

Sau khi triển khai, thực hiện đầy đủ các bước kiểm chứng:

1. Kiểm tra các luồng nghiệp vụ chính.
2. Kiểm tra các trường hợp biên và điều kiện đặc biệt.
3. Kiểm tra tính đồng bộ giữa UI và dữ liệu backend.
4. Kiểm tra API request/response.
5. Kiểm tra trạng thái loading, success và error.
6. Kiểm tra các chức năng liên quan có nguy cơ bị regression.
7. Chạy các lệnh kiểm tra chất lượng và test hiện có trong phạm vi thay đổi:
   - Với `lyora_web`: `npm run web:lint`, `npm run web:build`, `npm run web:test`.
   - Với `lyora_backend`: `npm run backend:lint`, `npm run backend:build`, `npm run backend:test`.
8. Bổ sung hoặc cập nhật test nếu cần thiết (tham chiếu [`/lya-createTestCase`](../lya-createTestCase/SKILL.md) hoặc [`/lya-newTesting`](../lya-newTesting/SKILL.md)).

> [!IMPORTANT]
> Không được kết luận chức năng hoạt động tốt nếu chưa có bằng chứng kiểm chứng tương ứng. Nếu không thể thực hiện một số bước kiểm thử do thiếu môi trường hoặc dependency (ví dụ: DB/server chưa chạy), phải nêu rõ giới hạn đó trong báo cáo.

---

### Phase 6: Completion Report

Sau khi hoàn thành, cung cấp báo cáo đầy đủ 5 phần (các vấn đề/rủi ro còn lại phân loại mức độ theo [Shared Reporting Rules](../../rules/shared-reporting-rules.md)):

1. **Requirement Summary**
   - Tóm tắt yêu cầu thay đổi.
   - Nghiệp vụ trước và sau khi thay đổi.
2. **Implementation Summary**
   - Những thành phần đã chỉnh sửa.
   - Những file đã tạo mới hoặc xóa bỏ.
   - Những thay đổi quan trọng ở từng layer.
3. **Business Logic Changes**
   - Mô tả cơ chế hoạt động mới.
   - Những quy tắc nghiệp vụ được thay đổi.
   - Những trường hợp đặc biệt đã xử lý.
4. **Testing Results**
   - Các test / lệnh kiểm tra đã chạy.
   - Kết quả thực tế (lệnh, số test pass/fail, lint/build status).
   - Những lỗi còn tồn tại (nếu có).
5. **Remaining Issues**
   - Những nội dung chưa triển khai.
   - Những vấn đề cần Developer xác nhận.
   - Những rủi ro hoặc giới hạn môi trường còn tồn tại.

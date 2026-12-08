# WorkGo — Tổng hợp Tài liệu API toàn đồ án

Tài liệu này tổng hợp đầy đủ **toàn bộ API hiện có trong mã nguồn** của hệ thống **WorkGo** (kiến trúc Spring Boot Microservices + API Gateway + WebSocket/STOMP + Next.js Web BFF).

- **Tổng số REST API Backend**: **368 endpoints** trên **7 microservice**
- **Realtime**: **1 WebSocket/STOMP endpoint** (2 kênh push server-to-client)
- **Web BFF (`website-frontend`)**: **3 Next.js API routes** (`/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`)

---

## 1. Danh mục Microservices & Tài liệu chi tiết

| # | Service | Port mặc định | Context Path | Gateway Prefix | Database | Số lượng API | Tài liệu chi tiết |
|---|---|---:|---|---|---|---|---|
| 1 | `identity-service` | `8081` | `/identity` | `/api/v1/identity/**` | PostgreSQL (`5433`) | **65** REST | [identity-service.md](./identity-service.md) |
| 2 | `catalog-service` | `8082` | `/catalog` | `/api/v1/catalog/**` | PostgreSQL (`5434`) | **54** REST | [catalog-service.md](./catalog-service.md) |
| 3 | `order-service` | `8083` | `/order` | `/api/v1/order/**` | PostgreSQL (`5435`) | **80** REST | [order-service.md](./order-service.md) |
| 4 | `payment-service` | `8084` | `/payment` | `/api/v1/payment/**` | PostgreSQL (`5436`) | **55** REST *(4 dev endpoints GET/POST)* | [payment-service.md](./payment-service.md) |
| 5 | `job-service` | `8085` | `/job` | `/api/v1/job/**` | PostgreSQL (`5437`) | **35** REST *(1 endpoint PUT/PATCH)* | [job-service.md](./job-service.md) |
| 6 | `communication-service` | `8086` | `/communication` | `/api/v1/communication/**` | MongoDB (`27017`) | **18** REST + **1** WS/STOMP | [communication-service.md](./communication-service.md) |
| 7 | `trust-service` | `8087` | `/trust` | `/api/v1/trust/**` | PostgreSQL (`5438`) | **61** REST | [trust-service.md](./trust-service.md) |
| — | `api-gateway` | `8888` | — | `/api/v1/**` (`StripPrefix=2`) | — | Router & Global Filters | Mục 2 bên dưới |
| — | `website-frontend` (Next.js BFF) | — | `/api/auth` | Same-origin Web | — | **3** BFF routes | Mục 5 bên dưới |

---

## 2. Kiến trúc định tuyến & Bảo mật tại API Gateway (`api-gateway`)

- **Base URL qua Gateway**: `http://localhost:8888/api/v1` (mọi route áp dụng `StripPrefix=2`, bỏ `/api/v1` và giữ nguyên context-path của từng service).
- **Nguồn cấu hình**: `api-gateway/src/main/resources/application.yml`, `AuthenticationFilter.java`, `CorrelationIdFilter.java`.

### 2.1. Chặn Internal Endpoints tại Gateway
Mọi đường dẫn có tiền tố sau khi qua API Gateway **luôn trả về `403 Forbidden`** (kể cả khi gửi kèm JWT hay `X-Internal-Key`):
- `/api/v1/{identity|catalog|order|payment|job|communication|trust}/internal/**`

Các API nội bộ (service-to-service và `/internal/operations/**`) chỉ được gọi trực tiếp tới từng service kèm header `X-Internal-Key` khớp biến môi trường `INTERNAL_API_KEY`.

### 2.2. Các Endpoint Public (Không cần Bearer JWT qua Gateway)
- **Auth & Đăng ký & Hỗ trợ bảo mật**:
  - `/api/v1/identity/auth/token`, `/introspect`, `/logout`, `/refresh`
  - `/api/v1/identity/users/registration`
  - `/api/v1/identity/support/security-access`
  - `GET /api/v1/identity/providers/{uuid}` (chỉ khớp UUID chuẩn)
- **Payment Gateway Callbacks & Dev Mock (mọi method)**:
  - `/api/v1/payment/gateway/**` (VNPay / MoMo IPN & Return — tự xác thực chữ ký HMAC)
  - `/api/v1/payment/dev/**` (chỉ hoạt động khi chạy `@Profile("dev")`)
- **Public GET Read-Only**:
  - `GET /api/v1/catalog/categories`, `/categories/**`
  - `GET /api/v1/catalog/services`, `/services/*` *(ngoại trừ `GET /catalog/services/my-services` yêu cầu JWT)*
  - `GET /api/v1/catalog/packages/**`, `/addons/**`, `/medias/**`, `/rules/**`, `/slots/**`
  - `GET /api/v1/job/jobs`, `/jobs/*` *(ngoại trừ `GET /job/jobs/my-jobs` và `GET /job/jobs/receipt` yêu cầu JWT)*
  - `GET /api/v1/trust/providers/*/reviews`, `/services/*/reviews`
- **WebSocket Handshake**:
  - `GET /api/v1/communication/ws` với header `Upgrade: websocket` và `Connection: upgrade` (được định tuyến tới `ws://localhost:8086/communication/ws`; xác thực JWT diễn ra tại frame STOMP `CONNECT`).

### 2.3. Quy tắc Xác thực & Phân quyền tại Gateway
- Với mọi endpoint không thuộc danh sách public, Gateway yêu cầu header `Authorization: Bearer <accessToken>` và gọi `POST /identity/auth/introspect` để xác minh trực tiếp (không cache).
  - Token thiếu/không hợp lệ -> `401 Unauthorized` với `{ "code": 1401, "message": "Unauthenticated" }`.
  - Lỗi kết nối tới `identity-service` -> `503 Service Unavailable` (tránh làm client tự logout nhầm).
  - Thiếu vai trò cho phép -> `403 Forbidden`.
- **Phân tách vai trò chính**:
  - `ROLE_CLIENT`: đăng/quản lý job, đặt dịch vụ, thanh toán bằng ví, nghiệm thu, mở tranh chấp, đánh giá.
  - `ROLE_PROVIDER`: tạo/quản lý dịch vụ, ứng tuyển & gửi proposal, thực hiện/bàn giao đơn hàng, xem sổ cái uy tín.
  - `ROLE_ADMIN`: vận hành nghiệp vụ hàng ngày — xử lý tranh chấp, kiểm duyệt job/review/report, duyệt điểm thưởng, xử lý payout & đối soát, hỗ trợ input/preview/revision, xem audit log của chính mình.
  - `ROLE_SUPER_ADMIN`: quản trị hệ thống — quản lý tài khoản & cấp/thu hồi quyền, quản lý danh mục, duyệt KYC provider, ban hành chế tài/phục hồi/rà soát điểm, cấu hình chính sách phí, giám sát escrow/đơn hàng, xem toàn bộ và xuất CSV audit logs. *(Lưu ý: `ROLE_SUPER_ADMIN` không tự động kế thừa quyền nghiệp vụ của `ROLE_ADMIN`.)*

---

## 3. Quy ước Request / Response & Headers chung

### 3.1. Headers quan trọng
| Header | Phạm vi | Mô tả |
|---|---|---|
| `Authorization` | Các API cần xác thực | `Bearer <accessToken>` (JWT access token TTL 15 phút) |
| `X-Correlation-Id` | Toàn hệ thống | Trace ID (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu client không gửi và trả lại trong response header |
| `Idempotency-Key` | Tạo job, tạo đơn, nạp ví, rút tiền, tạo đơn từ proposal | Khóa chống gửi trùng lặp (bắt buộc UUID ở `/order/internal/orders/from-proposal`) |
| `X-Content-Sha256` | Upload tệp đính kèm / KYC / bằng chứng / media | Checksum SHA-256 tùy chọn để kiểm tra toàn vẹn nội dung upload (hoặc query `sha256`) |
| `X-Internal-Key` | Chỉ gọi nội bộ `/internal/**` | Khóa bí mật nội bộ giữa các microservice; **không bao giờ gửi từ browser/mobile** |

### 3.2. Cấu trúc Response chuẩn
- **Standard Envelope (`ApiResponse<T>`)** — dùng cho hầu hết public/user/admin APIs:
  ```json
  {
    "code": 1000,
    "message": "optional message",
    "result": { "...": "..." }
  }
  ```
- **Phân trang**: `PageResponse<T>` (`totalPages`, `pageSize`, `totalElements`, `currentPage`, `data`) hoặc Spring `Page<T>` tùy endpoint (được ghi rõ trong tài liệu từng service).
- **Raw DTO / Stream**: Phần lớn các endpoint `/internal/**`, các endpoint tải nhị phân `.../content`, xuất CSV `.../audit-logs/export`, callback VNPay/MoMo và một số ngoại lệ đặc thù (như `GET /identity/addresses/my`, `POST /identity/providers/{id}/recovery-grants`, `GET/POST /payment/wallet/cash-returns/**`) trả thẳng DTO/stream mà không bọc `ApiResponse`.

---

## 4. Nhóm API vận hành (Operations) chuẩn hóa trên các Microservice

Tất cả 7 microservice đều cung cấp endpoint vận hành nội bộ dưới `/<context>/internal/operations/**` (bảo vệ bằng `X-Internal-Key`, bị chặn `403` tại Gateway):
- `GET /<context>/internal/operations/ready` — Kiểm tra readiness DB và chỉ số hàng đợi outbox/projection/timer (JSON, trả `503` nếu lỗi).
- `GET /<context>/internal/operations/metrics` — Xuất chỉ số Prometheus (`text/plain;version=0.0.4`).
- `POST /<context>/internal/operations/storage-probe` & `GET /<context>/internal/operations/storage-metrics` — Kiểm thử ghi/đọc/xóa và xuất metrics kho lưu trữ tệp (Local/R2), có trên **6 service có lưu trữ tệp**: `identity`, `catalog`, `order`, `job`, `communication`, `trust` *(không có ở `payment-service`)*.

---

## 5. Web Frontend BFF API Routes (`website-frontend`)

Ứng dụng Next.js (`website-frontend/src/app/api/auth/*/route.ts` -> `src/lib/auth-bff.js`) cung cấp 3 route BFF cùng origin để giữ `refreshToken` an toàn trong `HttpOnly; SameSite=Strict` cookie (`wg-refresh-<generation>`), không lộ `refreshToken` ra JavaScript trình duyệt:

| Method | Path | Headers bắt buộc | Request Body | Response | Mô tả |
|---|---|---|---|---|---|
| `POST` | `/api/auth/login` | `Origin` (khớp host/origin), `X-WorkGo-Session` (UUID), `Sec-Fetch-Site` | `{ userName, password }` | `{ code: 1000, result: { token, authenticated: true, expiresAt } }` + `Set-Cookie` | Ủy nhiệm đăng nhập tới `/api/v1/identity/auth/token`, lưu `refreshToken` vào cookie `HttpOnly` (Max-Age 7 ngày) |
| `POST` | `/api/auth/refresh` | `Origin`, `X-WorkGo-Session` (UUID), `Cookie: wg-refresh-<generation>=...` | `{}` | `{ code: 1000, result: { token, authenticated: true, expiresAt } }` + `Set-Cookie` mới | Xoay vòng refresh token từ cookie tới `/api/v1/identity/auth/refresh` (tự sinh `requestId` UUID) |
| `POST` | `/api/auth/logout` | `Origin`, `X-WorkGo-Session` (UUID), `Cookie` (optional) | `{ token? }` | `{ code: 1000 }` + xóa cookie (`Max-Age=0`) | Gọi `/api/v1/identity/auth/logout` thu hồi phiên và xóa cookie refresh token |


---

## FE Gotchas — Cảnh báo đặc thù cho FE

### G1. Endpoint KHÔNG bọc `ApiResponse<T>`

Hầu hết API trả envelope `ApiResponse<T>` (`code` + `message` (tùy chọn) + `result`; `@JsonInclude(NON_NULL)`; `code=1000` success). Các endpoint dưới đây **trả trực tiếp DTO / `PageResponse` / Spring `Page` / raw stream / redirect / void / CSV / callback**, **không** có wrapper `ApiResponse`. FE **không** được đọc `result`. (Riêng `GET /api/v1/identity/addresses/my` là raw `PageResponse`; `GET /api/v1/payment/gateway/vnpay/return` + `GET /api/v1/payment/gateway/momo/return` trả `ResponseEntity<Void>` redirect `302`.)

| # | Method & Path | Response thực tế | Ghi chú FE |
|---|---|---|---|
| 1 | `GET` `/api/v1/identity/addresses/my` | `PageResponse<AddressResponse>` (raw, không `ApiResponse`) | Field phân trang `data/currentPage/pageSize/totalElements/totalPages`. |
| 2 | `POST` `/api/v1/identity/providers/{id}/recovery-grants` | raw `ProviderRecoveryGrant` | Xem `identity-service`. |
| 3 | `POST` `/api/v1/identity/providers/{id}/recovery-completion` | raw `JsonNode` — `ReputationAccount` `{ providerId, score, version }` | FE chưa dùng; không mở `result`. |
| 4 | `GET` `/api/v1/identity/provider-verifications/documents/{documentId}/content` | raw `byte[]` / stream file | Cần Bearer JWT; query `expires`,`signature`. |
| 5 | `GET` `/api/v1/identity/admin/audit-logs/export` | raw `byte[]` / stream file | Cần `ROLE_SUPER_ADMIN`. Query `cursor`,`limit`. Header `X-Next-Cursor`. |
| 6 | `GET` `/api/v1/catalog/medias/{serviceMediaId}/content` | raw `byte[]` / stream file | **Public** qua Gateway (`GET /catalog/medias/**`); không cần JWT. |
| 7 | `GET` `/api/v1/catalog/admin/audit-logs/export` | raw `byte[]` / stream file | `ROLE_SUPER_ADMIN`. |
| 8 | `GET` `/api/v1/order/orders/files/{fileId}/content` | raw `byte[]` / stream file | Cần Bearer JWT; query `expires`,`signature`. URL lấy từ `GET /order/orders/{orderId}/files/{fileId}/download-url`. |
| 9 | `POST` `/api/v1/payment/wallet/cash-returns/{id}/confirm` | raw `CashDecisionReceipt` | Không `result`. |
| 10 | `GET` `/api/v1/payment/wallet/cash-returns/{orderId}` | raw `CashDecisionReceipt` | Không `result`. |
| 11 | `GET` `/api/v1/payment/gateway/vnpay/ipn` | raw `VnPayIpnResponse` `{ RspCode, Message }` | Public callback VNPay; không `ApiResponse`. |
| 12 | `GET` `/api/v1/payment/gateway/vnpay/return` | `ResponseEntity<Void>` (không body payload; redirect nếu route return/moMo return) | Public; kiểm tra `Location`, không `ApiResponse`. |
| 13 | `POST` `/api/v1/payment/gateway/momo/ipn` | `ResponseEntity<Void>` (không body payload; redirect nếu route return/moMo return) | Public callback MoMo; không `ApiResponse`. Body JSON map. |
| 14 | `GET` `/api/v1/payment/gateway/momo/return` | `ResponseEntity<Void>` (không body payload; redirect nếu route return/moMo return) | Public; không `ApiResponse`. |
| 15 | `GET` `/api/v1/payment/admin/audit-logs/export` | raw `byte[]` / stream file | `ROLE_SUPER_ADMIN`. |
| 16 | `GET` `/api/v1/job/admin/audit-logs/export` | raw `String` CSV | `ROLE_ADMIN`/`ROLE_SUPER_ADMIN`. Query `cursor`,`limit`. Header `X-Next-Cursor`. |
| 17 | `GET` `/api/v1/job/jobs/attachments/{attachmentId}/content` | raw `byte[]` / stream file | Bearer JWT; query `expires`,`signature`. URL từ `GET /job/jobs/{id}/attachments/{attachmentId}/download-url`. |
| 18 | `GET` `/api/v1/communication/admin/audit-logs/export` | raw `byte[]` / stream file | `ROLE_ADMIN`/`ROLE_SUPER_ADMIN`. |
| 19 | `GET` `/api/v1/communication/attachments/{attachmentId}/content` | raw `byte[]` / stream file | Bearer JWT; query `expires`,`signature`. URL từ `GET /communication/conversations/{id}/attachments/{attachmentId}/download-url`. |
| 20 | `GET` `/api/v1/trust/evidence/{id}/content` | raw `byte[]` / stream file | Bearer JWT; query `expires`,`signature`. URL từ `GET /trust/evidence/{id}/download-url`. |
| 21 | `GET` `/api/v1/trust/admin/audit-logs/export` | raw `String` CSV | `ROLE_ADMIN`/`ROLE_SUPER_ADMIN`. Query `cursor`,`limit`. |


> Ghi chú: `GET/POST` nào trả `ResponseEntity<byte[]>`, `byte[]`, `StreamingResponseBody`, `String` CSV, `void`, redirect hoặc callback **không** có `code/message/result`. FE dùng `responseType: 'blob'`, `arrayBuffer`, `text/csv`, hoặc để browser redirect; không `JSON.parse`. Các endpoint `/internal/**` trả raw DTO **không phải** để FE gọi (bị `403`).

**Phân biệt `download-url` trả `ApiResponse`:** `GET .../download-url` route `GET /api/v1/identity/provider-verifications/{verificationId}/documents/{documentId}/download-url`, `GET /api/v1/order/orders/{orderId}/files/{fileId}/download-url`, `GET /api/v1/job/jobs/{id}/attachments/{attachmentId}/download-url`, `GET /api/v1/communication/conversations/{id}/attachments/{attachmentId}/download-url`, `GET /api/v1/trust/evidence/{id}/download-url` trả `ApiResponse<...Download...>`; chỉ route `.../content` là raw stream. Xem G3.

### G2. `PageResponse` vs Spring `Page`

Hai loại phân trang trong repo có **tên field khác nhau**. `PageResponse<T>` và Spring `Page<T>` đều nằm trong `result` khi bọc `ApiResponse`, hoặc trả raw cho `GET /identity/addresses/my`.

| Loại | Field phân trang | Field phần tử | Kiểu phần tử | Ghi chú |
|---|---|---|---|---|
| **`PageResponse<T>`** (workgo common) | `currentPage`, `pageSize`, `totalElements`, `totalPages`, `data` | `data[]` | `T` | `currentPage`,`pageSize`,`totalElements`,`totalPages` số; `totalElements` `long`. |
| **Spring `Page<T>`** (`org.springframework.data.domain.Page`) | `content`, `number`, `size`, `totalElements`, `totalPages`, `sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`... | `content[]` | `T` | FE chỉ nên rely `content`,`number`,`size`,`totalElements`,`totalPages`. `number` là `currentPage`, `size` là `pageSize`. |

**Endpoint trả `PageResponse` (kể cả `result.data` khi bọc `ApiResponse`):**
- `GET /identity/addresses/my` *(raw `PageResponse`, không `ApiResponse`)*
- `GET /identity/providers`, `GET /identity/provider-verifications/my`, `GET /identity/provider-verifications`, `GET /identity/users`, `GET /identity/admin/audit-logs`, `GET /identity/provider-verifications` *(xem identity. `GET /identity/provider-verifications/{id}/documents` trả `ApiResponse<List<VerificationDocumentResponse>>`, KHÔNG phải `PageResponse`.)*
- `GET /identity/provider-verifications` params `status`,`page`,`size`.
- `GET /catalog/addons/service/{serviceId}`, `GET /catalog/rules/services/{serviceId}`, `GET /catalog/slots/services/{serviceId}`, `GET /catalog/categories`, `GET /catalog/categories/roots`, `GET /catalog/categories/{parentId}/children`, `GET /catalog/packages/services/{serviceId}`, `GET /catalog/services`, `GET /catalog/services/my-services`, `GET /catalog/medias/services/{serviceId}`, `GET /catalog/admin/audit-logs`
- `GET /order/orders`, `GET /order/orders/{orderId}/history`, `GET /order/orders/{orderId}/evidence`, `GET /order/admin/orders`, `GET /order/admin/orders/{orderId}/history`
- `GET /payment/admin/audit-logs`
- `GET /job/jobs`, `GET /job/jobs/my-jobs`, `GET /job/jobs/{id}/applications`, `GET /job/applications/my-applications`, `GET /job/jobs/{id}/proposals`
- `GET /communication/admin/audit-logs`, `GET /communication/conversations`, `GET /communication/conversations/{id}/messages`, `GET /communication/notifications`
- `GET /trust/disputes/my-disputes`, `GET /trust/reports/my-reports`, `GET /trust/reviews/my-reviews`, `GET /trust/providers/{id}/reviews`, `GET /trust/services/{id}/reviews`, `GET /trust/clients/{id}/reviews`, `GET /trust/reviews/my-reviews`... *(RatingSummaryDto wraps `reviews` `PageResponse<ReviewDto>`.)*
- Admin trust nested `RatingSummaryDto.reviews` là `PageResponse<ReviewDto>`.

**Endpoint trả Spring `Page` (field `content`, `number`, `size`, ...):**
- `GET /order/admin/input-support`
- `GET /order/admin/revision-support`
- `GET /payment/admin/escrows`
- `GET /job/admin/jobs`
- `GET /job/admin/jobs/{id}/history`
- `GET /job/admin/audit-logs`
- `GET /trust/reputation/me/ledger`
- `GET /trust/admin/reviews`
- `GET /trust/admin/reports`
- `GET /trust/admin/disputes`
- `GET /trust/admin/audit-logs`

> `adminApi.listAuditLogs` (website) tự normalize cả `data`/`content`, `currentPage`/`number`, `pageSize`/`size`, `adminActionLogId`/`id`. FE khác không được giả định `data` cho Spring `Page`. `GET /identity/provider-verifications` trả `PageResponse`.

### G3. Các route download file: `.../download-url` và `.../content`

**Kết luận JWT khi đi qua API Gateway** (kiểm tra trực tiếp `AuthenticationFilter.PUBLIC_*`, `PROTECTED_*`, `PUBLIC_PREFIXES`; không có route `download-url`/`content` nào nằm trong `PUBLIC_GET_ENDPOINTS` ngoại trừ `GET /api/v1/catalog/medias/**`).

**Route `.../download-url`** (trả `ApiResponse<...DownloadUrlResponse>` / `ApiResponse<FileDownloadUrlResponse>` / `ApiResponse<AttachmentVerificationService.Download>` / `ApiResponse<PrivateEvidenceService.Download>` / `ApiResponse<JobAttachmentService.Download>`; `result.url` là URL presigned/path ký):
| Method | `.../download-url` | Bearer JWT để GET download-url qua Gateway? | Bearer JWT + `expires` + `signature` để GET `.../content` qua Gateway? |
|---|---|---|---|
| `GET` | `/api/v1/identity/provider-verifications/{verificationId}/documents/{documentId}/download-url` | **Có** | **Có** (content không public) |
| `GET` | `/api/v1/order/orders/{orderId}/files/{fileId}/download-url` | **Có** | **Có**; query `expires`,`signature`. `fileId` ở path. |
| `GET` | `/api/v1/job/jobs/{id}/attachments/{attachmentId}/download-url` | **Có** | **Có**; query `expires`,`signature` |
| `GET` | `/api/v1/communication/conversations/{id}/attachments/{attachmentId}/download-url` | **Có** | **Có**; query `expires`,`signature` |
| `GET` | `/api/v1/trust/evidence/{id}/download-url` | **Có** | **Có**; query `expires`,`signature` |

**Route `.../content`** (raw `byte[]`; KHÔNG bọc `ApiResponse`):
| Method | `.../content` | Bearer JWT khi đi qua Gateway? | Chữ ký nội bộ trong query? |
|---|---|---|---|
| `GET` | `/api/v1/catalog/medias/{serviceMediaId}/content` | **Không** — `GET /catalog/medias/**` public | Không; service trả bytes trực tiếp. |
| `GET` | `/api/v1/identity/provider-verifications/documents/{documentId}/content` | **Có** | `expires`,`signature`. |
| `GET` | `/api/v1/order/orders/files/{fileId}/content` | **Có** | `expires`,`signature`. |
| `GET` | `/api/v1/job/jobs/attachments/{attachmentId}/content` | **Có** | `expires`,`signature`. |
| `GET` | `/api/v1/communication/attachments/{attachmentId}/content` | **Có** | `expires`,`signature`. |
| `GET` | `/api/v1/trust/evidence/{id}/content` | **Có** | `expires`,`signature`. |

> **Multipart upload**: `X-Content-Sha256` (hoặc query `sha256`) là checksum SHA-256 tùy chọn để verify upload. Không nhầm với `signature` + `expires` query dùng để **download** ký nội bộ. **Bearer JWT** vẫn bắt buộc ở Gateway cho cả `download-url` và `content`, ngoại trừ `GET /api/v1/catalog/medias/{serviceMediaId}/content`.

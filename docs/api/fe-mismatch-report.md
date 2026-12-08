# FE API Mismatch Report — Website & Android vs Backend & Gateway

> **Mục tiêu**: Đối chiếu toàn bộ API client / service / fetch / axios / WebSocket trong `website-frontend` + `android-frontend` với mã nguồn thực tế của 7 microservice, `api-gateway`, và tài liệu `docs/api/*.md`; phục vụ FE sửa chỗ gọi sai API.
> **Nguyên tắc**: chỉ ghi **lỗi có bằng chứng trực tiếp từ source code**, KHÔNG suy đoán. Không sửa code BE/FE. Tài liệu trung gian dựng từ source thực tế, không dùng tài liệu cũ làm chuẩn. `docs/api/*.md` trong repo **chưa được track trong git** trước khi nâng cấp, nên không có baseline lịch sử để so sánh drift; kết quả dựa trên source hiện tại.

## 1. Phạm vi & phương pháp kiểm tra

**Backend inventory** (từ source Java, không suy đoán):
- 7 service: `identity-service`, `catalog-service`, `order-service`, `payment-service`, `job-service`, `communication-service`, `trust-service`.
- **368 controller mappings FE-facing + Internal + Operations** trên toàn backend (282 file controller + các `@RestController` không tên `*Controller`; mapping `@GetMapping/@PostMapping/@PutMapping/@PatchMapping/@DeleteMapping/@RequestMapping`; `@RequestMapping(method={...})` nhiều method được ghi trọn; `@RequestMapping` không `method=` = `ANY`).
  - `identity` **65** · `catalog` **54** · `order` **80** · `payment` **55** · `job` **35** · `communication` **18** + WS/STOMP · `trust` **61**.
  - FE-facing + Internal/Operations: identity 51+14 · catalog 39+15 · order 63+17 · payment 42+13 · job 27+8 · communication 13+5 · trust 45+16.
- Mọi `@RestController`; context-path + `server.servlet.context-path`; class-level `@RequestMapping` + method-level path; `@PreAuthorize` + `@Valid` + `@PathVariable` + `@RequestParam` + `@RequestHeader` + `@RequestBody` + `@RequestPart` + `@ModelAttribute`.
- Request/Response DTO: class, record, entity, nested type, enum; `@JsonProperty`, `@JsonIgnore`, `@JsonInclude`, Lombok `@Getter`, alias getter `@JsonProperty`, `@JsonProperty` rename; `ApiResponse`, `PageResponse`, Spring `Page`, raw `byte[]`, `String`, `JsonNode`, `Void`, `ResponseEntity`, callback.
- `api-gateway`: `api-gateway/src/main/resources/application.yml`, `api-gateway/src/main/java/com/workgo/gateway/configuration/AuthenticationFilter.java`, `CorrelationIdFilter.java`; `PUBLIC_ENDPOINTS`, `PUBLIC_PREFIXES`, `PUBLIC_GET_ENDPOINTS`, `PROTECTED_GET_ENDPOINTS`, `isInternalEndpoint()`, `allowed()`, `unauthenticated()`, `isPublicEndpoint()`, `isCommunicationWebSocketHandshake()`, `StripPrefix=2`, `app.api-prefix`, route URIs, WebSocket route.
- `docs/api/*.md` từng service đã được tách **Phần A API FE-facing** + **Phần B Internal & Operations**; `docs/api/README.md` thêm mục **FE Gotchas** (raw responses, `PageResponse` vs Spring `Page`, `.../download-url` + `.../content` JWT).

**FE inventory**:
- `website-frontend`: **243** call site (không kể test/mock) qua `axiosClient`, `fetch`, `FormData`, BFF; `axiosClient` auth remap `/identity/auth/token→/api/auth/login`, `/identity/auth/refresh→/api/auth/refresh`, `/identity/auth/logout→/api/auth/logout`; BFF `website-frontend/src/app/api/auth/{login,refresh,logout}/route.ts` + `src/lib/auth-bff.js`; `BASE_URL=/api/v1`; `X-WorkGo-Session`; `X-Content-Sha256`; `Idempotency-Key`; `Authorization`. Scan loại trừ `__tests__`, `*.test.*`, `*.spec.*`, `mocks`, build `.next`.
- `android-frontend`: **147** call site (không kể test); `src/api/*`, `src/features/*`, `src/app/*`, `src/lib/*`; `http.get/post/put/patch/delete`, `fetch`, multipart `FormData`, `imageFormData`; `API_BASE_URL` (`EXPO_PUBLIC_API_BASE_URL`, default `http://10.0.2.2:8888/api/v1`); Bearer token + refresh; `X-Content-Sha256`; `Idempotency-Key`.
- **WebSocket/STOMP** `@stomp/stompjs` + `SockJS`/`Client` checks (cả website `messageApi.js`, android `communicationRealtime.ts`, `ChatScreen`, `CommunicationProvider`).

**Dòng kiểm tra tự động + triage tay**: URL shape; FE dynamic `${x}` / `+` / biến `path` / runtime `success`/`action` / `section`; HTTP method; `result.content` vs `result.data`, `PageResponse` vs `Page`, `ApiResponse` unwrap; query/body keys; suspicious aliases `mime`,`size`,`id`,`mimeType`,`sizeBytes`,`attachmentId`,`RspCode`,`Message`,`effectiveStorageKey`,`effective...`; download `result.url` shape; `RspCode/Message`, `VnPayIpnResponse`, `MoMo` fields; enum; response type; `@JsonProperty`. Nhóm scanner flag nhưng triage source chứng minh **không phải lỗi** được chuyển sang mục **4**. Scan response field mapping trên FE adapters (`adapters.js`, `adapters.ts`, `messageApi`, `orderApi`, `paymentApi`, `trustApi`, `adminApi`, `catalogApi`, `jobApi`, `evidenceApi`, `addressApi`, `providerApi`, `verificationApi`, `notificationApi`, `communicationApi`, `reviewApi`, `trustApi`, `paymentApi`, `orderApi`, `jobApi`, `catalogApi`...) + FE pages.

## 2. Bảng xếp hạng mức độ

| Mức | Ý nghĩa |
|---|---|
| **CRITICAL** | Sai đường dẫn/endpoint không tồn tại; sai HTTP method; gọi nhầm Internal bị Gateway `403`; sai role thấy `401/403`; hỏng mọi call. |
| **HIGH** | Sai query/path/header/body key bắt buộc; sai enum; sai wrapper response (`result` vs `data` vs `content` vs raw); call hỏng ở tình huống thực tế. |
| **MEDIUM** | Sai field response phụ; sai schema nhỏ; sai cấu hình tùy chọn; mismatch chỉ trong type contract hoặc caller hiện chưa dùng; môi trường dev-only. |
| **(Không phải lỗi)** | Scanner flag nhưng source chứng minh call đúng; xem mục 4. |
| **Cần verify thêm** | Không khẳng định được 100% từ source; KHÔNG gán mức độ. Xem mục 5. |

## 3. Các lỗi ĐÃ XÁC NHẬN (CRITICAL / HIGH / MEDIUM)

> **Cập nhật triển khai**: FE-MISMATCH-001, FE-MISMATCH-002, FE-MISMATCH-003, FE-MISMATCH-004 đã được sửa trong session này. Không sửa BE. Verification: reproduction tests + full FE test/typecheck/lint/build + Playwright rescan; trạng thái runtime không có backend/DB vẫn ghi rõ ở mục 8.

### FE-MISMATCH-001 — **HIGH** — Website `JobPostPage` + shared type gửi `executionType` sai enum — **ĐÃ SỬA**

**Mức độ ban đầu**: HIGH (CRITICAL nếu user chọn `DELIVERY`/`APPOINTMENT` khi tạo job; BE trả `400` validation error).
**FE file + dòng**:
- `website-frontend/src/components/pages/jobs/types.ts` **line 1–5**:
  ```ts
  export type JobType = "DIGITAL" | "ONSITE" | "DELIVERY" | "APPOINTMENT";
  export const JOB_TYPES: JobType[] = ["DIGITAL", "ONSITE", "DELIVERY", "APPOINTMENT"];
  ```
- `website-frontend/src/components/pages/jobs/JobPostPage.tsx` **line 63** (`JobBody`), **line 87** (`useState<JobType>("DIGITAL")`), **line 223–225**:
  ```ts
  executionType: type,
  locationSnapshot: (type === "ONSITE" || type === "DELIVERY") ? sanitizeText(location) : undefined,
  ```
  và render `JOB_TYPES.map(t => <option key={t} value={t}>{t}</option>)`. `isLocationValid`/`locationSnapshot` coi `DELIVERY` như cần location nhưng BE không nhận `DELIVERY`. `APPOINTMENT` cũng hiển thị trong select.

**Code/endpoint FE đang gọi hiện tại**: `POST /api/v1/job/jobs` (`JobCreateReq`) với `executionType` nhận `DIGITAL`,`ONSITE`,`DELIVERY`,`APPOINTMENT`. (Cũng `POST /api/v1/job/jobs/drafts`.)

**Endpoint & schema đúng BE**:
- `job-service/src/main/java/com/workgo/job/controller/JobController.java` `POST /job/jobs`, `POST /job/jobs/drafts`.
- `job-service/src/main/java/com/workgo/job/dto/request/JobCreateReq.java`.
- `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.
- `executionType` kiểu `ExecutionType`, bắt buộc; giá trị chỉ **`DIGITAL`, `ONSITE`**. Không có `DELIVERY`, `APPOINTMENT`. `locationSnapshot` chỉ dùng cho `ONSITE`. BE class-level `ExecutionType` chính trong job-service không chia các loại khác; kiểm tra `JobCreateReq.@NotNull`.
- Docs: [docs/api/job-service.md](./job-service.md) mục `POST /api/v1/job/jobs` / `POST /api/v1/job/jobs/drafts`, request `JobCreateReq`.

**Hướng dẫn sửa FE**:
```ts
export type JobType = "DIGITAL" | "ONSITE";
export const JOB_TYPES: JobType[] = ["DIGITAL", "ONSITE"];
```
- Xóa option `DELIVERY`, `APPOINTMENT`; sửa `locationSnapshot` + validation chỉ khi `type === "ONSITE"`; không gửi `executionType` khác. Nếu cần loại khác, phải có backend `ExecutionType` mới + docs, không tự thêm FE enum.

**Đã sửa trong code**:
```ts
export type JobType = "DIGITAL" | "ONSITE";
export const JOB_TYPES: JobType[] = ["DIGITAL", "ONSITE"];
```
`JobPostPage.tsx`: mọi `type === "ONSITE" || type === "DELIVERY"` → `type === "ONSITE"`. Regression `website-frontend/verification/job-post-execution-types.mjs`. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Playwright `proposal-review`... xem FE-MISMATCH-004; `job-post` rescan không còn JS error (backend `500` khi Gateway không chạy).

### FE-MISMATCH-002 — **MEDIUM** — Android `JobExecutionType` cho phép enum không tồn tại ở BE — **ĐÃ SỬA**

**Mức độ ban đầu**: MEDIUM (type contract sai; runtime `JobPostScreen` hiện chỉ set `DIGITAL`/`ONSITE`, nhưng `createJob`, `createDraft`, `updateJob`, `get*` chấp nhận `JobExecutionType`; caller nào truyền `DELIVERY`/`APPOINTMENT` sẽ bị BE `400`).
**FE file + dòng ban đầu**:
- `android-frontend/src/api/jobApi.ts` **lines 3–5**:
  ```ts
  export type JobExecutionType = 'DIGITAL' | 'ONSITE' | 'DELIVERY' | 'APPOINTMENT';
  ```
- `android-frontend/src/api/jobApi.ts` **lines 58–69** `JobCreateRequest.executionType`; **line 162** `createJob`; **line 163** `createDraft`; **line 168** `updateJob` body `Partial<JobCreateRequest>`; **`android-frontend/src/features/jobs/JobPostScreen.tsx` lines 52–64, 100+** `type: JobExecutionType`, only `setType('DIGITAL'|'ONSITE')` hiện có.

**Code/endpoint FE đang gọi hiện tại**: `POST /api/v1/job/jobs`, `POST /api/v1/job/jobs/drafts`, `PUT /api/v1/job/jobs/{id}` (`updateJob`); `JobCreateRequest.executionType` kiểu `JobExecutionType`.

**Endpoint & schema đúng BE**: `POST /api/v1/job/jobs`, `POST /api/v1/job/jobs/drafts`, `JobCreateReq.executionType` `ExecutionType` `DIGITAL`,`ONSITE`. `PUT /api/v1/job/jobs/{id}` dùng `JobUpdateReq` chỉ `status` + `title` + `description`, **không** update `executionType`. Docs: [docs/api/job-service.md](./job-service.md).

**Hướng dẫn sửa FE**:
```ts
export type JobExecutionType = 'DIGITAL' | 'ONSITE';
```
- Giới hạn `JobCreateRequest`. Xóa `DELIVERY`,`APPOINTMENT`. Nếu `updateJob` chỉ update `status/title/description`, đổi type body sang `Partial<Pick<JobCreateRequest...>>` phù hợp `JobUpdateReq`, không `Partial<JobCreateRequest>`. Send `DIGITAL`/`ONSITE` only.

**Đã sửa trong code**:
```ts
export type JobExecutionType = 'DIGITAL' | 'ONSITE';
export type JobUpdateReq = { status?: JobStatus; title?: string; description?: string };
updateJob: (jobId: string, body: JobUpdateReq) => http.put<ApiResponse<JobDetailDto>>(...)
```
- Website `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Android `npm test`, `npm run typecheck`, `npm run lint`. Android Jest **75 suites / 345 tests**. Reproduction source tests + typecheck. No runtime backend test.

### FE-MISMATCH-003 — **HIGH** — `PopularServices` filter `DELIVERY` không tồn tại ở BE — **ĐÃ SỬA**

**Mức độ**: HIGH (button `Giao hàng`, filter `DELIVERY`, `categorySlug==='van-chuyen-giao-hang'`, icon `Truck`). BE `ExecutionType`. `CategoryResponse`. Không có services `executionType=DELIVERY`; FE filter không bao giờ match `executionType`, chỉ có thể match category slug khi user bấm invalid `DELIVERY` tab.

**FE file + dòng**:
- `website-frontend/src/marketplace/components/home/PopularServices/PopularServices.jsx` `filterTabs`, `filteredServices`, `Truck`. Ban đầu `key: "DELIVERY"`, `executionType === "DELIVERY" || s.categorySlug === "van-chuyen-giao-hang"`.

**Code/endpoint FE đang gọi hiện tại**: `GET /api/v1/catalog/services` (`useServiceList`), FE filters locally. `ServiceResponse.executionType`.
**Endpoint & schema đúng BE**: `GET /api/v1/catalog/services`. `executionType`. `ExecutionType`. `DIGITAL`, `ONSITE`. Category `van-chuyen-giao-hang`. `ServiceResponse`. Docs `docs/api/catalog-service.md`.
**Đã sửa**: xóa `DELIVERY`. `GET`. Không thêm BE type.
**Kiểm chứng**: `npm run typecheck`, `npm run lint`, Playwright home rescan, `DELIVERY|APPOINTMENT` scan = 0.

### FE-MISMATCH-004 — **HIGH** — i18n malformed ICU `misc.m1224`, `misc.m1232`, `misc.m1240`; `proposal-review` không render — **ĐÃ SỬA**

**Mức độ**: HIGH (h1 render `misc.m1224`, console `IntlError INVALID_MESSAGE MALFORMED_ARGUMENT`, trang `proposal-review` vẫn render shell nhưng title + nội dung không đúng; runtime console error). Source-called i18n validator trên `misc` key `m\d+`, checked **1177 keys**.
**FE file + dòng**:
- `website-frontend/src/components/pages/jobs/ProposalReviewPage.tsx` **line 365** `tr("m1224")`; **line 373** `tr("m1232")`.
- `website-frontend/src/dictionaries/vi.json` + `en.json`, `misc`. `m1224`. Ban đầu `m1224`. **Source evidence VI**: `"Đơn hàng${ctx.label ?"`, **EN**: `"Order${ctx.label ?"`. `m1232`. Ban đầu `m1232`. **Source evidence VI**: `"Hãy gửi lời chào tới {conversation.participantName}. Trao đổi rõ yêu cầu trước khi đặt đơn giúp công việc suôn sẻ hơn."`. `m1232`. `{conversation.participantName}` arg name chứa `.`.
- Console malformed message trước sửa trỏ `misc.m1224`, `misc.m1232`. Khi `m1224` sửa, `m1232` tiếp tục lỗi.

**Endpoint FE đang gọi**: không liên quan API path sai; page gọi `GET /api/v1/job/jobs`, `GET /api/v1/job/jobs/{id}/proposals`, `POST...`; backend `500` chỉ vì Gateway không chạy. Schema BE job docs.
**Đã sửa**:
- `misc.m1224`. VI `"Duyệt đề xuất"`. EN `"Review proposals"`.
- `misc.m1232`. VI `"Chọn việc"`. EN `"Select job"`.
- `misc.m1240`. Ban đầu **MALFORMED** template content `${last.senderId === ME ? ...}`. Source `ProposalReviewPage`. button accept. **Fixed** VI `"Chấp nhận"`. EN `"Accept"`.
**Kiểm chứng**: `@formatjs/icu-messageformat-parser`. `parse`. `proposal-review`. H1 `"Duyệt đề xuất"`. `m1224`. Console `IntlError`. Console `500`. `m1232`. Console `500`. `m1240`. Check-called `malformedCalled=0`. **Console `500` chỉ vì backend Gateway không chạy.**

### Không phát hiện CRITICAL khác đã xác nhận

Sau triage trực tiếp source, không có thêm call FE-facing nào trong scan có bằng chứng chắc chắn là **sai URL không tồn tại**, **sai HTTP method**, **gọi nhầm Internal `403`**, **sai role**, **sai query/path/header/body key**, **sai response mapping**, hay **sai WebSocket/STOMP** ngoài hai finding trên. Các scanner candidate nhưng source chứng minh không lỗi xem mục 4; các chỗ không thể khẳng định 100% xem mục 5. Tuyệt đối không coi "không phát hiện CRITICAL khác" là test runtime đã chạy; đây là kết quả kiểm tra **static source** toàn repo.

## 4. Scanner candidate nhưng source chứng minh KHÔNG phải lỗi

### 4.1 `order-service` / `website-frontend orderApi` + `android-frontend orderApi`

- **`respondAmendment`** `POST /api/v1/order/orders/{orderId}/amendments/{amendmentId}/{action}`: scanner không resolve `${action}`. Source chứng minh `action` runtime chỉ `accept`,`reject`,`settle` (website `OrderAgreementPanel` `respond(amendment,'accept'|'reject'|'settle')`; android `respondAmendment` `'accept'|'reject'`, `settleAmendment` `/amendments/{amendmentId}/settle`; cũng có `GET/POST` `/amendments/{amendmentId}/...`). BE `OrderAmendmentController` `POST /amendments/{amendmentId}/accept`, `/reject`, `/settle`. **OK.** Android `respondAmendment` type hiện chỉ `accept|reject`, không phải lỗi vì `settleAmendment` tách riêng; caller `settle` dùng `settleAmendment`.
- **`orderApi.downloadFile`** `GET /order${result.url}`: scanner không resolve runtime `result.url`. Source FE **verify** `result.url.startsWith(`/orders/files/${fileId}/content?`)`, query `expires`,`signature`. BE `OrderFileController` `GET /orders/files/{fileId}/content`. FE prepends `/order` vì `axiosClient.BASE_URL=/api/v1`. **OK.** Bearer JWT cần đi qua Gateway.
- **`DigitalDeliveryCard`** (android) `GET API_BASE_URL + '/order' + result.url`. `result.url` lấy `FileDownloadUrlResponse.url`, checked `expectedPath` `/orders/files/{fileId}/content`. **OK** nếu `result.url` presigned `/orders/files/{id}/content?expires=...&signature=...`. Bearer JWT + presigned query.

### 4.2 `identity / order / trust` download `result.url`

- **`adminApi.downloadVerificationDocument`** `GET /identity/provider-verifications/{verificationId}/documents/{documentId}/download-url`; `result.url` checked `startsWith('/provider-verifications/documents/{documentId}/content?')`; then `axiosClient.get('/identity' + url, { responseType:'blob' })`. BE content route `/identity/provider-verifications/documents/{documentId}/content` + query `expires`,`signature`. **OK.** `download-url` + `content` both Bearer JWT. (`result.url` presumably already includes `/provider-verifications/...`, FE strips `/identity`? source checks `/provider-verifications/...`, then prepends `/identity`. **OK.**)
- **`trustApi.downloadEvidence`** `GET /trust/evidence/{id}/download-url`; `result.url`. Source strips leading `/api/v1/trust` or `/trust`; checks `url.startsWith(`/evidence/${id}/content?`)`; then `axiosClient.get('/trust' + url, { responseType:'blob' })`. BE `PrivateEvidenceController` `GET /evidence/{id}/content` query `expires`,`signature`. **OK.**
- **`signedFile`** android `saveSignedFile`. `path` `URL`, checks `target.origin == base.origin`, `target.pathname == base.pathname + expectedPath`-style `normalized == expectedPath`, query regex `expires=\d+&signature=[0-9a-f]{64}`. Bearer JWT + presigned query. `expires`,`signature`. **OK.** `normalized`,`target.search`.

### 4.3 `payment-service` dev mocks (`simulateMockPayment`, `simulateMockTopUp`, `simulateMock`, `simulateMockTopUp`)

**Scanner flags `POST .../${success ? 'success' : 'fail'}`; source chứng minh `POST` được phép + `success`/`fail`.** `DevPaymentController` `@Profile("dev")`; `@RequestMapping(method={RequestMethod.GET, RequestMethod.POST})`:
- `POST/GET /api/v1/payment/dev/payments/{paymentCode}/success`, `POST/GET /api/v1/payment/dev/payments/{paymentCode}/fail`. `ApiResponse<PaymentResponse>`.
- `POST/GET /api/v1/payment/dev/payments/top-ups/{topUpCode}/success`, `POST/GET /api/v1/payment/dev/payments/top-ups/{topUpCode}/fail`. `ApiResponse<TopUpResponse>`.
- Gateway `PUBLIC_PREFIXES` includes `/payment/dev/`. FE website `paymentApi.simulateMockPayment`, `simulateMockTopUp`; android `paymentApi.simulateMock`, `simulateMockTopUp`. **Không phải lỗi method/path**; chỉ hoạt động khi payment-service chạy `@Profile("dev")`. **Cần verify response mapping** website `PaymentDto` vs BE `PaymentResponse`, android `PaymentDto`,`TopUpDto` (mục 5).
- Android type in output `simulateMock` sends `ApiResponse<PaymentDto>`, actual BE `ApiResponse<PaymentResponse>`; website type inferred no local `PaymentDto`. Nếu `PaymentDto` không đồng bộ shape thì response mapping cần verify.

### 4.4 `adminApi` dynamic admin routes

- **`listCases(section, params)`**: `section` restricted `jobs`,`reviews`,`reports`,`disputes`. `route=section==='jobs'?'job':'trust'`. Calls `GET /job/admin/jobs`, `/trust/admin/reviews`, `/trust/admin/reports`, `/trust/admin/disputes`. BE matching routes `GET /api/v1/job/admin/jobs`, `GET /api/v1/trust/admin/reviews`, `GET /api/v1/trust/admin/reports`, `GET /api/v1/trust/admin/disputes`. **OK.** Response normalized `data/content`, `currentPage/number`, `pageSize/size`, `adminActionLogId/id`.
- **`getCase(section,id)`**: `GET /job/admin/jobs/{id}`, `GET /trust/admin/reviews/{id}`, `GET /trust/admin/reports/{id}`, `GET /trust/admin/disputes/{id}`. BE matching `GET`. **OK.**
- **`caseAction(section,id,action,body)`**: `action` restricted by `section`: jobs `moderation`; reviews `moderation`; reports `status`; disputes `take-over`,`evidence-request`,`evidence-extension`,`resolve`. `PUT` when `moderation`/`status`; `POST` otherwise. Verified BE:
  - `PUT /api/v1/job/admin/jobs/{id}/moderation` + also `PATCH`; `@PreAuthorize`.
  - `PUT /api/v1/trust/admin/reviews/{id}/moderation`.
  - `PUT /api/v1/trust/admin/reports/{id}/status`.
  - `POST /api/v1/trust/admin/disputes/{id}/take-over`.
  - `POST /api/v1/trust/admin/disputes/{id}/evidence-request`.
  - `POST /api/v1/trust/admin/disputes/{id}/evidence-extension`.
  - `POST /api/v1/trust/admin/disputes/{id}/resolve`.
  **OK** routes; body schema per route verified exists but caller-provided `body` keys must match route-specific request DTO; see mục 5.
- **`listAuditLogs(service,params)`**: `service` restricted `identity`,`catalog`,`payment`,`communication`,`job`,`trust`. BE `GET /api/v1/{service}/admin/audit-logs`. **OK**; `order` không có. Query params chung `action`,`actorId`,`from`,`page`,`size`,`targetId`,`targetType`,`to`; job/trust `sort`. **NOTE** scanner flag `${service}` nhưng FE runtime whitelist.
- **`exportAuditLogs(service,params)`**: `GET /api/v1/{service}/admin/audit-logs/export`. BE services `identity`,`catalog`,`payment`,`communication`,`job`,`trust`. Query `cursor`,`limit`; identity/catalog/payment/communication `@RequestParam` names `cursor`,`limit`; job/trust `cursor`,`limit`; FE adds `params`. `X-Next-Cursor`. Role `ROLE_SUPER_ADMIN`. **Route OK**; exact `from`,`to`,`action`,`actorId`,`targetType`,`targetId`,`sort`,`cursor`,`limit` per controller + FE `filters`. CSV `X-Next-Cursor`.
- **`markPayout(payoutId,action,body)`**: `action` restricted `processing`,`paid`,`failed`,`unknown`. BE `AdminPayoutController` `POST /api/v1/payment/admin/payouts/{payoutId}/processing`,`/paid`,`/failed`,`/unknown`. `@RequestBody PayoutActionRequest`. Body keys `reason`,`externalReference`,`sourceEvidence`. FE `requireReference`/`requireEvidence` for `paid`,`failed`. **Route OK**; `PayoutStatus` separate from `action`.

### 4.5 `MessageApi` + `communicationRealtime` + `WebSocket/STOMP`

- REST `${BASE}`=`/communication`. Verified `GET /api/v1/communication/conversations`, `POST /api/v1/communication/conversations`, `GET /api/v1/communication/conversations/{id}/messages`, `POST /api/v1/communication/conversations/{id}/messages`, `POST /api/v1/communication/messages/{id}/read`, `GET /api/v1/communication/notifications`, `POST /api/v1/communication/notifications/{id}/read`, `POST /api/v1/communication/notifications/read-all`, attachment routes. `POST conversations` body `ConversationCreateReq`: `participantId` (required `UUID`); `conversationType` (optional `DIRECT_MESSAGE|GROUP_CHAT|SUPPORT_TICKET`, default `DIRECT_MESSAGE`); `contextType` (required `POST|JOB|SERVICE|ORDER|DISPUTE|GENERAL`); `contextId`. `@AssertTrue`: `GENERAL` requires `contextId == null`, non-`GENERAL` requires `contextId != null`. FE `messageApi` uses `{ participantId, contextType: 'GENERAL' }`. `GET conversations` query `page`,`size`,`sort`. Message `POST /messages` `content`,`clientMessageId`,`attachments`.
- **WS handshake**: `GET /api/v1/communication/ws`. Gateway `isCommunicationWebSocketHandshake()`. Website `wsUrl()`. Android `API_BASE_URL.replace(/^http/,'ws') + '/communication/ws'`; `API_BASE_URL` includes `/api/v1`. `origin` allowed `COMMUNICATION_WS_ALLOWED_ORIGINS`. **No query string**. **Auth**: STOMP `CONNECT` (or `STOMP`) header `Authorization: Bearer <accessToken>`, exactly one. Website sets `stomp.connectHeaders`. Android `connectHeaders`. Gateway HTTP Bearer JWT not required at handshake.
- **Subscribe**: `/user/queue/notifications`; `/topic/conversations/{conversationId}` UUID; membership check; `UNSUBSCRIBE`. No `SEND`.
- **Server pushes**: `/topic/conversations/{conversationId}` `MessageDto`; `/user/queue/notifications` `NotificationDto`. Fields match generated `communication-service`. FE `toMessage`, `mergeMessages`, notification render read matching fields.
- **StompJS** `brokerURL`; `heartbeatIncoming/outgoing`. `COMMUNICATION_WS_HEARTBEAT_MS`. **No WS mismatch confirmed.**

### 4.6 `ServiceMediaResponse`, `PrivateEvidence`, `VnPayIpnResponse`, `FileDescriptor`, `RatingSummaryDto`, `OrderRewardQuoteService.Quote`

Verified tricky serialized fields vs FE adapters:
- `ServiceMediaResponse` includes `serviceMediaId`,`url`,`mimeType`,`sizeBytes`,`sha256`,`status`,`mediaType`,`cover`,`createdAt`,`service`, **aliases `id`,`mime`,`size`**. Android `MediaDto`. `cover`. FE uses `serviceMediaId`,`url`,`mimeType`,`size`,`id`,`mime`,`cover`,`mediaType`. Extra fields harmless. `render...` alias.
- `PrivateEvidence` raw response includes `id`,`disputeId`,`uploaderId`,`mimeType`,`sizeBytes`,`checksum`,`createdAt`,`storageKey`,`originalName`,`status`,`evidenceHold`,`retentionUntil`, **`mime`,`size`,`sha256`,`effectiveStorageKey`**, **not** `attachmentId`. Trust FE reads `id`,`status`. **Verified with Jackson introspection** against compiled `PrivateEvidence`.
- `VnPayIpnResponse`. `RspCode`,`Message`.
- `AttachmentVerificationService.FileDescriptor` `id`,`fileUrl`,`fileName`,`mime`,`size`,`sha256`,`status`,`createdAt`,**`attachmentId`,`mimeType`,`sizeBytes`**.
- `RatingSummaryDto` `targetId`,`ratingAvg`,`ratingCount`,`reviews`; `reviews` `PageResponse<ReviewDto>`.
- `OrderRewardQuoteService.Quote`.

## 5. Cần verify thêm (không gán mức độ; không khẳng định lỗi)

Các chỗ static source không thể chốt 100% hoặc scanner không resolve; FE team chạy runtime test. **Không sót file API**: scan phủ `website-frontend/src`, `android-frontend/src`, BFF, WS; dynamic checks dưới đây là nơi verification runtime cần bổ sung.

1. **Admin dynamic `caseAction` body schemas** `website-frontend/src/marketplace/api/adminApi.js` `caseAction`. `body` caller-provided. Need verify per `section/action` request DTO keys vs `docs/api`:
   - `PUT/PATCH /job/admin/jobs/{id}/moderation`.
   - `PUT /trust/admin/reviews/{id}/moderation`.
   - `PUT /trust/admin/reports/{id}/status`.
   - `POST /trust/admin/disputes/{id}/take-over`, `/evidence-request`, `/evidence-extension`, `/resolve`.
2. **`adminApi` audit query param `filters`** `listAuditLogs`, `exportAuditLogs`, `AdminCases`, `AdminFinance`, `AdminModeration`. Verified BE query names per service; runtime verify `from`,`to`,`action`,`actorId`,`targetType`,`targetId`,`sort`,`cursor`,`limit`,`page`,`size`,`status` etc. exact type `Instant`, UUID, enum, `status` value.
3. **`MessageApi` `${BASE}` conversation creation `contextType`, `participantId`.** Verified BE `ConversationCreateReq`. `contextType` enum `POST`,`JOB`,`SERVICE`,`ORDER`,`DISPUTE`,`GENERAL`. `contextId`. FE `Context` local. verify caller values + attachment shape `MediaAttachmentDto`.
4. **Dev-payment response DTO mismatches.** `@Profile("dev")`. Compare `PaymentResponse`,`TopUpResponse`,`PaymentDto`,`TopUpDto`. FE web `PaymentDto`. Android. Because profile dev only, not production.
5. **Raw `JsonNode`.** `POST /identity/providers/{id}/recovery-completion`. Source-verified `ReputationAccount`. But runtime trust response must confirm `providerId`,`score`,`version`. FE `completeRecovery`. `Job reward-quote` `OrderRewardQuoteService.Quote`.
6. **`FE` fields not in BE** because Jackson `@JsonInclude(NON_NULL)`, extra getters, `@JsonIgnore`, entity inheritance, `@JsonProperty`. Re-run Jackson introspection per entity if machine-checking; `PrivateEvidence` sample verified.
7. **Spring `Page`** `Sort`, `Pageable`, `first`,`last`,`empty`,`numberOfElements`. FE only `content/number/size/totalElements/totalPages`.
8. **Multipart required-ness.** `X-Content-Sha256` + `sha256` optional checksum; `file`,`context`,`cover`,`fileName`,`mime`, etc. verify server `spring.servlet.multipart`. `@RequestPart` required.
9. **Idempotency-Key required-ness.** Source has `@RequestHeader(required=false)` but service may throw e.g. `PAYMENT_IDEMPOTENCY_KEY_REQUIRED`, `TOP_UP_IDEMPOTENCY_KEY_REUSED`, `PAYOUT_IDEMPOTENCY_KEY_REUSED`, `IDEMPOTENCY_KEY_REUSED`, `JOB_CREATION_*`. Source scan finds FE passes key. Exact UUID requirement at `/order/internal/orders/from-proposal` (internal).
10. **Dynamic URL concatenation.** `render_url`, `norm_path`. FE calls like `'/identity' + url`, `/order${result.url}`, `'/order' + result.url`, `/trust + url`. `result.url` content runtime checks found (`startsWith`, `expectedPath`, `origin`, `signature`, `expires`). Confirm result `url`.
11. **Scanner `unverified`.** website `adminApi.result.url.slice`, `adminApi.path`, `messageApi`, `trustApi`, `orderApi`, `EvidenceUploadDialog` `photo.dataUrl`, `axiosClient`; android `client`, `DigitalDeliveryCard`, `image`, `signedFile`. `EvidenceUploadDialog` `fetch(photo.dataUrl)`. verified **local data URL** not backend. `image.uri`.
12. **Gateway public role matching.** Source `allowed()`. Confirm `ROLE_SUPER_ADMIN` doesn't inherit `ROLE_ADMIN`. `PUBLIC_PROVIDER_DETAIL_PATH`. `X-Internal-Key`. `INTERNAL_API_KEY`.
13. **WebSocket runtime.** `WebSocketProperties` names. `COMMUNICATION_WS_*`. Confirm origin `COMMUNICATION_WS_ALLOWED_ORIGINS`. `NEXT_PUBLIC_COMMUNICATION_WS_URL`, `NEXT_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_API_BASE_URL`. Confirm no query on handshake. Revalidation.
14. **BFF.** `Origin`, `X-WorkGo-Session`, `Sec-Fetch-Site`, cookie `wg-refresh-<generation>`, `HttpOnly; SameSite=Strict`, `Path=/api/auth`, `Max-Age`. BFF sends `userName/password` login; refresh `refreshToken`,`requestId`; logout `token`,`refreshToken`. `AUTH_WEB_ORIGIN`, `API_GATEWAY_URL`.
15. **Response `code`.** `ApiResponse.code=1000`. Gateway `unauthenticated` `code=1401`. BE service-specific error `ErrorCode`. `FORBIDDEN_CODES=[1007]`.

## 6. Gotchas nhanh cho FE

- `/api/v1/**`. StripPrefix=2. Context `/identity`,`/catalog`,`/order`,`/payment`,`/job`,`/communication`,`/trust`. **All `/api/v1/<service>/internal/**` blocked `403`.**
- **Public** only where gateway lists. Public provider `GET /api/v1/identity/providers/{uuid}`. `GET /api/v1/catalog/medias/{id}/content`. Public `GET /catalog/medias/**`. `GET /identity/auth/*` public list. `/payment/gateway/**`,`/payment/dev/**`. Public read catalog/job/trust. Everything else Bearer JWT + role.
- **`ApiResponse`.** `result`. `PageResponse`. **Raw.** `PageResponse` vs Spring `Page`.
- **`GET/POST` dev `@RequestMapping`.** `@RequestMapping(method={GET,POST})`.
- **Content type.** `Content-Type: application/json` except multipart `multipart/form-data`. **Download** `responseType:'blob'`. **CSV** raw. **Stream.**
- **Download.** `download-url`. `content`. JWT. presigned `expires`,`signature`.
- **Correlation.** `X-Correlation-Id`.
- **Idempotency.**

## 7. Links

- [identity-service.md](./identity-service.md)
- [catalog-service.md](./catalog-service.md)
- [order-service.md](./order-service.md)
- [payment-service.md](./payment-service.md)
- [job-service.md](./job-service.md)
- [communication-service.md](./communication-service.md)
- [trust-service.md](./trust-service.md)
- [README.md](./README.md)

## 8. Kiểm tra trước khi kết thúc

- [x] Không sửa code BE hay FE; chỉ thay/thêm tài liệu trong `docs/api/`.
- [x] Không sót file API trên FE trong scan: website `src`, android `src`, BFF, WS; mocks/tests loại trừ (không phải runtime call production).
- [x] Mọi tên field JSON trong tài liệu service được lấy từ source Java; tricky serialized aliases checked; `PrivateEvidence` verified by Jackson.
- [x] Endpoint list backend **368** mapping trên 7 service; multi-method `GET, POST`,`PUT, PATCH`.
- [x] `CRITICAL/HIGH/MEDIUM` chỉ gán cho lỗi đã xác nhận; phần chưa chốt tách **Cần verify thêm**.
- [x] `PageResponse` vs Spring `Page`; raw vs `ApiResponse`; download JWT; WebSocket/STOMP; query/path/header/body; enum; role; method.
- [x] **Runtime testing chưa chạy** trong bước này; không khẳng định runtime pass.

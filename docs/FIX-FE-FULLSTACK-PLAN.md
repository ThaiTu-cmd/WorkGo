# PLAN SỬA CHỮA & HOÀN THIỆN WORKGO FE (FULL-STACK · BẢN ĐẦY ĐỦ & TỐI ƯU TOKEN)

> **Cập nhật triển khai 14/12/2026:** Đã thực hiện các phần source/config/test còn thiếu trên nhánh `codex/complete-fe-fullstack-plan`, dựa trên `6272775e`. Chưa commit/push/merge/deploy trong đợt này. Ô `[x]` chỉ xác nhận phần triển khai hoặc kiểm tra được mô tả; các tích hợp đối tác và CD thật có ô riêng. Người dùng đã xác nhận **chưa có cấu hình đối tác; hoàn thiện code/config và giữ tích hợp thật chưa nghiệm thu**. Chi tiết trong [báo cáo](FIX-FE-FULLSTACK-AUDIT.md) và [hướng dẫn cấu hình](FIX-FE-INTEGRATIONS.md).

### Phần còn cần môi trường bên ngoài

| Mục | Phần đã triển khai | Nghiệm thu còn mở |
|---|---|---|
| 2.2 | Verify beneficiary có proof ký, form hai client, hủy payout, debt/top-up navigation | Adapter ngân hàng và cổng thanh toán thật |
| 5.1 / 5.2 / 5.4 | Tìm kiếm/lọc/phân trang DB, notification đúng bản ghi, i18n vi/en | Xem kết quả kiểm thử local ở mục 8 |
| 8 / CD | CI checks, Compose, migration hook | Merge/main, CD/VPS và bật production gates |
| 9 / Auth | Đổi/reset mật khẩu OTP email, xác thực email, Google PKCE | SMTP/Google sandbox và bản Android ký thực tế |
| 9 / Catalog | Moderation, FAQ, wishlist, khóa/mở slot, sort server | Code và kiểm quyền đã hoàn thành |
| 9 / Tệp/FCM | Upload riêng tư ba luồng, registry/thu hồi token, Android consent | R2/Firebase trên hạ tầng và thiết bị thật |

> **Cách dùng:** Tài liệu độc lập (1 file duy nhất), đã đối chiếu 100% với 7 microservices + `api-gateway` + `WG-POLICY-1.0` (`D01`–`D10`) + `cd.yml`/`ci.yml`. Đánh dấu `[x]` sau mỗi mục xong.
> **Chiến lược tối ưu Token + Không gây lỗi:**
> 1. Chỉ đọc/sửa đúng các file được liệt kê trong từng task (không quét lại toàn repo).
> 2. **Bắt buộc chạy đúng lệnh test thực tế của repo ngay sau mỗi task** (xem Rule 8 về kiến trúc test không có root `pom.xml` và Node test runner trên Web) → pass mới sang task tiếp theo.
> 3. Chỉ chạy full typecheck/lint/build 1 lần vào cuối mỗi Phase; **tạm bỏ qua bước smoke test tay trên domain Internet** (nhưng code tuân thủ 100% rule production để khi merge `main` sẽ ăn ngay).

---

## 1. RULES BẮT BUỘC (PRODUCTION + TỐI GIẢN BE + CHUẨN TEST REPO)

1. **Ưu tiên tận dụng BE có sẵn:** Các phần FE dùng lại API đã có. Đợt hoàn thiện này bổ sung contract truy vấn Catalog/notification và API của optional backlog khi BE hiện có chưa đáp ứng yêu cầu; cập nhật đồng thời caller, quyền, migration và test. Các thay đổi nền tảng ban đầu gồm:
   - **(a) Task 1.1:** Vá cấu hình Storage (`job`, `communication`, `trust`) + cho phép bật 2 cờ `JOB_PROPOSAL_ACCEPT_ENABLED` / `TRUST_DECISION_EXECUTION_ENABLED` qua biến môi trường thay vì hardcode `'false'`.
   - **(b) Task 1.2:** Endpoint `profile-media` dùng lại `FileStorage` (`R2FileStorage`) sẵn có của `identity-service` + hook migration tự động trong `cd.yml`.
   - **(c) Task 3.1 + 3.2:** Hồ sơ chuyên sâu Full-Stack (`identity-service`) + mở đủ whitelist GET công khai ở `api-gateway`/`identity`/`trust` + thêm 1 param `providerId` ở `catalog-service`.
2. **Production Internet (`Oracle ARM64 + Cloudflare R2 + Nginx + cd.yml`):**
   - Push/merge vào `main` sẽ tự chạy `.github/workflows/cd.yml` (backup R2 → migration → build → `dc up -d` → reload Nginx) ⇒ **code trên nhánh riêng (`fix/fe-phase-*`), test xanh mới merge `main`**.
   - **Cấm hardcode `localhost` / `127.0.0.1` / `http://` ở Web:** Web gọi HTTP tương đối `/api/v1/...` (Nginx proxy thẳng Gateway, `client_max_body_size 60m`), WebSocket tự dùng `wss://${location.host}/api/v1/communication/ws`, Meet callback dùng `${location.origin}/${locale}/meet/callback`.
   - **Chuẩn hóa URL tương đối cho Android (`React Native`):** Khác với trình duyệt Web, `<Image>` (`expo-image`) và `fetch` trên React Native **không tự hiểu đường dẫn tương đối `/api/v1/...`**. Bắt buộc qua helper `resolveMediaUrl(url)` ghép với origin của `API_BASE_URL` (giữ nguyên URL tuyệt đối `https://...` từ `R2_PUBLIC_BASE_URL`).
   - Production chạy `SPRING_PROFILES_ACTIVE=prod`, Nginx chặn `404` mọi `/(internal|dev)/` ⇒ không dựa vào mock `/dev/payments/...`, ẩn tab `MOCK` khi `MOCK_PAYMENT_ENABLED === false` và gỡ sạch tab `STRIPE` giả (BE chỉ hỗ trợ `VNPAY` & `MOMO`).
   - Ảnh từ `/api/v1/...` hoặc `R2_PUBLIC_BASE_URL` trên Web dùng `<img>` hoặc `<Image unoptimized />`.
3. **DB Live (`ddl-auto: validate`) & `postgres-schema.sql` 2 chế độ (`fresh` + `upgrade`):**
   - `docker/postgres-schema.sql` có cả khối `\if :workgo_fresh` (cho DB mới qua `init-postgres.sh`) VÀ khối `upgrade` ở cuối file. Mọi thay đổi schema PostgreSQL phải cập nhật đồng thời **cả 2 khối trong `docker/postgres-schema.sql`** VÀ tạo file migration idempotent (`IF NOT EXISTS`) trong `deploy/oracle/migrations/<service>/` để `cd.yml` tự chạy trước `dc up -d`.
   - Mọi cột mới đều `NULLABLE` hoặc có `DEFAULT` (an toàn rollback, cấm dùng `down -v`).
4. **Storage & `R2FileStorage`:** Cấm lưu base64 vào DB (`users.avatar_url` dài `varchar(255)`). Cấm ô nhập URL ảnh ngoại lai ở form upload (chỉ giữ fallback đọc cho bản ghi cũ). Kiểm tra magic-byte (`FileTypeDetector`), dung lượng, `sha256`. `profile-media` dùng lại `FileStorage` sẵn có của `identity-service` (không tạo bucket/secret mới).
5. **Phân quyền 4 vai trò (không kế thừa ngầm):** `ROLE_ADMIN` (Jobs/Reviews moderation, Reports/Disputes + `evidence-extension` 72h, `reward-reviews`, Payout/Reconciliation, `order/admin/*-support`) vs `ROLE_SUPER_ADMIN` (Users/Roles, KYC + xem tài liệu R2, Categories, FeePolicy/FeeAssessments, Sanctions/Appeals/`security-support`/0–4 Score/5–19 Recovery/Legacy Reputation Init, read-only Orders/Escrows, Audit CSV 6 services). Admin chỉ có trên Web, không làm trên Android.
6. **Nghiệp vụ chốt (`WG-POLICY-1.0` · `D01`–`D10`):**
   - Tiền tệ VND nguyên; lấy cấu hình phí động từ `GET /payment/fee-policies/current` (mặc định phí thành công 10%, phí hủy `min(2%, 100k)`); nạp min 10k, rút min 50k; CASH chỉ cho ONSITE, max 2tr/đơn (tách `cash-paid`, `cash-received` và biên nhận hoàn tiền mặt trực tiếp `cash-returns`).
   - Sàn việc làm đấu thầu (`job-service`) v1 **chỉ cho phép `DIGITAL`** (`ProposalService` chặn `UNSUPPORTED_EXECUTION_TYPE` với `ONSITE` — việc `ONSITE` đặt qua Catalog).
   - Nghiệm thu 72h DIGITAL / 24h ONSITE (gia hạn 1 lần); sửa bài in-scope không giới hạn (đơn từ Proposal có `revisionLimit = 0` vẫn phải cho yêu cầu sửa lỗi in-scope; >3 vòng hoặc >7 ngày gợi ý chuyển Admin); phụ lục tăng giá bằng Ví phải `settle` giữ tiền bổ sung trước khi hiệu lực.
   - ONSITE no-show: 15p cảnh báo cần liên hệ / ≥2 lần liên hệ + 30p mở hồ sơ sự cố/dời lịch/an toàn.
   - Uy tín 0–100 (khởi đầu 80 + huy hiệu *"Mới — chưa đủ lịch sử"* tới khi đủ 3 đơn/3 Client; dải hạn chế 60–79 / 40–59 / 20–39 / 5–19 phục hồi có giám sát / 0–4 chờ `SUPER_ADMIN` xét; nợ phí `outstandingFee > 0` hoặc `isFinanciallyRestricted` chặn nhận việc mới cho tới khi nạp bù); review double-blind; có kênh `/support/security-access` ngoài login trên cả Web & Android.
7. **An toàn UX & i18n:** Chống bấm đúp + giữ `Idempotency-Key` cho giao dịch tiền/tạo đơn/lưu nháp Job; đổi tài khoản xóa sạch cache/socket; không để mojibake (`X?c nh?n`, `Â·`, `?`).
8. **Chuẩn lệnh Test thực tế của Repo (QUAN TRỌNG):**
   - **Backend:** Repo **không có `pom.xml` gốc** → cấm chạy `.\mvnw.cmd -pl ...`; bắt buộc chạy `.\mvnw.cmd -f <service>\pom.xml test -Dtest=...` cho từng service.
   - **Website FE:** `website-frontend` **không cài Jest/Vitest**; unit test viết bằng chuẩn Node test runner (`.mjs` trong `website-frontend/verification/` hoặc `website-frontend/tests/`) chạy qua `node --test ...` kết hợp `npm --prefix website-frontend run typecheck` (`tsc --noEmit`).
   - **Android FE:** Dùng Jest có sẵn: `npm --prefix android-frontend test -- <Pattern>` và `npm --prefix android-frontend run typecheck`.

---

## 2. BẢN ĐỒ R2 STORAGE & 11 ĐIỂM MEDIA (TRA CỨU NHANH)

| Service (`/api/v1/...`) | Endpoint Upload / Download có sẵn | Giới hạn / MIME | Trạng thái & Việc cần làm |
|---|---|---|---|
| `identity` (`8081`) | `POST /provider-verifications/{id}/documents`, `GET .../documents`, `.../download-url`, `DELETE /provider-verifications/{id}` | 10MB, max 5 · `jpg/png/webp/pdf` | **KYC:** BE có sẵn, Web bỏ rơi file, Android chỉ cho nhập số CCCD & thiếu chọn 4 loại giấy tờ, Admin cần xem/tải mượt → **Task 1.3 + Task 2.3**.<br>**Avatar/Cover/Portfolio:** Thêm `profile-media` dùng `FileStorage` sẵn + helper `resolveMediaUrl` cho Android → **Task 1.2 + Phase 3**. |
| `catalog` (`8082`) | `POST /medias/services/{id}/upload`, `GET /medias/{id}/content` (Public CDN) | Ảnh 5MB, Video 50MB · `jpg/png/webp/mp4` | Gỡ 3 ô `<input type="url">` ở `Step3Media.jsx`, bật upload & phát `VIDEO` trên **cả Web (`MediaGallery.jsx`) lẫn Android (`adapters.ts`, `ServiceDetailScreen.tsx`, `ServiceFormScreen.tsx`)** → **Task 1.5**. |
| `order` (`8083`) | `POST /orders/{id}/files?context=WORK_EVIDENCE\|DELIVERY`, `GET .../download-url` | Evidence 10MB, Delivery 50MB | Delivery & Evidence chạy tốt; thêm thumbnail `storedFileId` (qua `resolveMediaUrl` trên Android), gỡ `<input type="file">` chết ở `OrderCancelPage.jsx:222` → **Task 1.5**. |
| `job` (`8085`) | `POST /jobs/{id}/attachments`, `GET .../download-url` | 20MB, max 10 · `png/jpg/webp/pdf/zip` | Vá thiếu `multipart: 20MB` ở `application.yml` (**Task 1.1**); nối tải file trên Web + Android (`saveSignedFile`) (**Task 1.5**). |
| `communication` (`8086`) | `POST /conversations/{id}/attachments`, `GET .../download-url` | 20MB, max 10 · `png/jpg/webp/pdf/zip/mp4` | Vá `public-base-url` đang rò `localhost:8086` (**Task 1.1**); Android `ChatScreen.tsx` đã có sẵn (cần cập nhật test URL mới), Web Chat thiếu hoàn toàn → nối upload + download cho Web Chat (**Task 1.4**). |
| `trust` (`8087`) | `POST /disputes/{id}/evidence`, `GET /evidence/{id}/download-url` | 10MB, max 10 · `png/jpg/pdf` (+`webp`) | Thêm `image/webp` (**Task 1.1**); gỡ `supplementUrl`/`appealEvidence` giả & fix refresh state trên Web (**Task 1.5**). |

---

## 3. PHASE 1 (P0): CHUẨN HÓA R2 STORAGE, CỜ GATE DEPLOY & HOOK MIGRATION CD

### Task 1.1 — Vá 3 lỗi cấu hình Storage BE (`job`, `communication`, `trust`) & Cờ Env Gate (`compose`)
- **Files:** `job-service/src/main/resources/application.yml`, `communication-service/src/main/resources/application.yml`, `communication-service/.../service/AttachmentVerificationService.java:85-95,245-310`, `trust-service/.../service/PrivateEvidenceService.java:250-255`, `docker-compose.yml:22-23,405-420`, `deploy/oracle/compose.oracle.yml:141,198-220`, `deploy/oracle/env.oracle.example`, `.github/workflows/cd.yml:190-205`.
- **Sửa gì:**
  - `job-service`: thêm `spring.servlet.multipart.max-file-size: 20MB`, `max-request-size: 21MB`.
  - `communication-service`: thêm `COMMUNICATION_STORAGE_PUBLIC_BASE_URL: /api/v1/communication` (yml + compose); `canonicalFileUrl` trả `/api/v1/communication/attachments/{uuid}/content` và `extractTrustedFileId` chấp nhận cả đường dẫn tương đối `/api/v1/communication/attachments/{uuid}/content` lẫn `/communication/attachments/{uuid}/content` (giữ `download()` trả `/communication/attachments/{id}/content?expires=...&signature=...` để tương thích `saveSignedFile` trên Android!).
  - `trust-service`: thêm magic-byte `RIFF....WEBP` (`image/webp`) vào whitelist `PrivateEvidenceService`.
  - **Mở khóa cấu hình Env cho 2 Gate nghiệp vụ:** Trong `docker-compose.yml` và `deploy/oracle/compose.oracle.yml`, đổi hardcode `JOB_PROPOSAL_ACCEPT_ENABLED: 'false'` → `${JOB_PROPOSAL_ACCEPT_ENABLED:-false}` và `TRUST_DECISION_EXECUTION_ENABLED: 'false'` → `${TRUST_DECISION_EXECUTION_ENABLED:-false}` (thêm vào `env.oracle.example` & `cd.yml` từ `vars.JOB_PROPOSAL_ACCEPT_ENABLED || 'false'` và `vars.TRUST_DECISION_EXECUTION_ENABLED || 'false'` để bật ngay trên VPS mà không cần sửa code lại).
- **Checklist & Test:**
  - [x] Sửa code/config & bổ sung unit test cho `AttachmentVerificationServiceTest`, `PrivateEvidenceServiceTest`.
  - [x] **Test:**
    - `.\mvnw.cmd -f job-service\pom.xml test -Dtest=JobAttachmentServiceTest`
    - `.\mvnw.cmd -f communication-service\pom.xml test -Dtest=AttachmentVerificationServiceTest,R2StorageContractTest`
    - `.\mvnw.cmd -f trust-service\pom.xml test -Dtest=PrivateEvidenceServiceTest` → **PASS**.

### Task 1.2 — Endpoint Public `profile-media` (`identity` + `api-gateway`), Helper `resolveMediaUrl` (Android) & Hook Migration `cd.yml`
- **Files:**
  - Tạo trong `identity-service`: `entity/ProfileMedia.java`, `enumeration/ProfileMediaContext.java` (`USER_AVATAR|PROVIDER_COVER|PORTFOLIO_MEDIA`), `repository/ProfileMediaRepository.java`, `dto/response/ProfileMediaResponse.java`, `service/ProfileMediaService.java`, `controller/ProfileMediaController.java`.
  - Sửa: `identity-service/.../configuration/SecurityConfig.java:60-66`, `api-gateway/.../configuration/AuthenticationFilter.java:58-70`, `docker/postgres-schema.sql` (**cả khối `fresh` và khối `upgrade` cho `identity`**), `.github/workflows/cd.yml:223-232`.
  - Tạo: `deploy/oracle/migrations/identity/001_profile_media.sql`.
  - Android: tạo/bổ sung `resolveMediaUrl(url)` trong `android-frontend/src/lib/env.ts` và áp dụng tại `android-frontend/src/api/adapters.ts:102-107`, `android-frontend/src/ui/Avatar.tsx`.
- **Sửa gì:**
  - Bảng `profile_media` (`media_id uuid PK`, `owner_user_id uuid NOT NULL`, `context varchar(32) NOT NULL`, `storage_key varchar(255) NOT NULL`, `mime_type varchar(100) NOT NULL`, `original_name varchar(255)`, `size_bytes bigint NOT NULL`, `sha256 varchar(64) NOT NULL`, `status varchar(32) NOT NULL DEFAULT 'READY'`, `created_at timestamptz NOT NULL`).
  - `POST /api/v1/identity/profile-media/upload` (JWT, max 5MB, magic-byte `jpg/png/webp`, dùng `FileStorage` sẵn có) → trả `url: "/api/v1/identity/profile-media/{mediaId}/content"`.
  - `GET /api/v1/identity/profile-media/{mediaId}/content` (**PUBLIC** ở `AuthenticationFilter.PUBLIC_GET_ENDPOINTS` `/identity/profile-media/**` & `identity-service` `SecurityConfig` `.requestMatchers(HttpMethod.GET, "/profile-media/*/content").permitAll()`, header `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`). `DELETE /api/v1/identity/profile-media/{mediaId}` (owner only).
  - Android `resolveMediaUrl(url)`: nếu `url` bắt đầu bằng `/api/v1/`, ghép với `new URL(API_BASE_URL).origin + url`; nếu bắt đầu bằng `/medias/`, ghép `${API_BASE_URL}/catalog${url}`; nếu `https?://` giữ nguyên. Cập nhật `ChatScreen.test.tsx` khớp URL `/api/v1/communication/...` mới.
  - Trong `cd.yml` (ngay sau `backup-r2.sh` khi `workgo-postgres-identity` đang chạy, trước `dc up -d`):
    ```bash
    for f in deploy/oracle/migrations/identity/*.sql; do
      [ -f "$f" ] || continue
      sudo docker exec -i workgo-postgres-identity psql -v ON_ERROR_STOP=1 -U "${DB_USERNAME:-postgres}" -d identity_db < "$f"
    done
    ```
- **Checklist & Test:**
  - [x] Triển khai SQL (`fresh` + `upgrade` + `001_profile_media.sql`), Java classes, Gateway public GET, Android `resolveMediaUrl` và hook `cd.yml`.
  - [x] **Test:**
    - `.\mvnw.cmd -f identity-service\pom.xml test -Dtest=ProfileMediaServiceTest,IntrospectionScopeContractTest,R2StorageContractTest`
    - `.\mvnw.cmd -f api-gateway\pom.xml test`
    - `npm --prefix android-frontend test -- env ChatScreen` → **PASS**.

### Task 1.3 — Upload KYC thật (4 loại giấy tờ + Xóa/Nộp lại) trên Web & Android *(100% BE sẵn)*
- **Files:**
  - Web: `website-frontend/src/marketplace/api/verificationApi.js`, `components/pages/provider/ProviderOnboardingPage.tsx:138-236,392-541`, `marketplace/pages/VerificationCenter/VerificationCenterPage.jsx:26,48,89-120,210-245`.
  - Android: `android-frontend/src/api/verificationApi.ts`, `src/features/provider/OnboardingScreen.tsx` (mở rộng thành Trung tâm Hồ sơ & Xác thực KYC hoàn chỉnh), `src/features/account/AccountScreen.tsx`.
- **Sửa gì:**
  - Thêm `uploadDocument`, `listDocuments`, `downloadDocument`, `remove` (`DELETE /identity/provider-verifications/{id}`) vào `verificationApi` trên cả Web & Android; sửa `getMy` chấp nhận cả `(page, size)` và `({ page, size })`.
  - Hỗ trợ đủ **4 loại giấy tờ của BE**: `IDENTITY_CARD` (CCCD/CMND), `BUSINESS_LICENSE` (GPKD), `TAX_CODE` (Mã số thuế), `PROFESSIONAL_CERT` (Chứng chỉ nghề) — bỏ hardcode chỉ `IDENTITY_CARD` trên Android `OnboardingScreen.tsx:230`.
  - Chuyển Onboarding & VerificationCenter sang luồng 2 bước chuẩn: tạo/lấy bản ghi `PENDING` `verificationId` → chọn & upload ảnh/PDF thật (`<= 10MB`, tối đa 5 tệp, có nút Retry upload từng tệp nếu rớt mạng, nút Xem/Tải tệp đã nộp qua `saveSignedFile`/blob, và nút Hủy yêu cầu `PENDING` để nộp lại nếu chọn nhầm); gỡ `<input id="doc-url" type="url">` ở `VerificationCenterPage.jsx`.
- **Checklist & Test:**
  - [x] Cập nhật Web & Android + test `website-frontend/verification/identity-kyc-fe03.mjs` & `OnboardingScreen.test.tsx`.
  - [x] **Test:** `node --test website-frontend/verification/identity-kyc-fe03.mjs` + `npm --prefix website-frontend run typecheck` + `npm --prefix android-frontend test -- --watch=false --runInBand OnboardingScreen` → **PASS**.

### Task 1.4 — Chat Attachments, Realtime `/user/queue/notifications` & Bỏ `localStorage` tên/ngữ cảnh trên Web Chat *(100% BE sẵn)*
- **Files:** `website-frontend/src/marketplace/api/messageApi.js:103-104,138-149,420-426`, `components/pages/messages/{types.ts, MessageComposer.tsx, ChatWindow.tsx:121-123, MessagesPage.tsx}`.
- **Sửa gì:**
  - Thêm `uploadAttachment(conversationId, file)` (`POST /communication/conversations/{id}/attachments`) & `downloadAttachment(conversationId, attachmentId)` (`GET .../download-url` → tải blob kèm Bearer token); sửa `toMessage()` map đủ `dto.attachments` cho cả REST và STOMP.
  - Bỏ ép cứng `contextType: 'GENERAL'` khi mở hội thoại gắn `ORDER` / `SERVICE` / `JOB` (BE `InternalChatContextController` đã xác minh ngữ cảnh thật); bỏ cache tên giả trong `localStorage` không gắn `userId`.
  - Thêm nút đính kèm tệp ≤ 20MB (`png/jpg/webp/pdf/zip/mp4`), chip preview & trạng thái upload ở `MessageComposer.tsx`; render danh sách tệp tải được + nút **Báo cáo tin nhắn** (`targetType: 'MESSAGE'`) ở `ChatWindow.tsx` (đồng bộ thêm nút Báo cáo ở Android `ChatScreen.tsx`).
- **Checklist & Test:**
  - [x] Triển khai Web Chat attachments, lấy tên người đối thoại từ public profile sau reload và dùng context ID do server lưu; test tại `website-frontend/verification/chat-attachments.mjs`.
  - [x] **Test:** `node --test website-frontend/verification/chat-attachments.mjs` (4 test) + `npm --prefix website-frontend run typecheck` + `npm --prefix website-frontend run lint` → **PASS** (lint còn 3 warning có sẵn).

### Task 1.5 — Tải Job Attachments, Video Service (Web + Android), Thumbnail Evidence & Dọn input giả *(100% FE-only)*
- **Files:**
  - Web: `website-frontend/src/marketplace/api/{jobApi.js, adapters.js:73-77}`, `components/pages/jobs/{JobListPage.tsx, SubmitProposalPage.tsx, ProposalReviewPage.tsx}`, `marketplace/pages/ServiceForm/components/Step3Media/Step3Media.jsx:67,99,119`, `ServiceDetail/components/MediaGallery/MediaGallery.jsx`, `OrderCancel/OrderCancelPage.jsx:219-226`, `components/pages/trust/DisputeCenterPage.tsx:418-476,923-977,1173-1181`, `OrderDashboard/components/WorkEvidencePanel.jsx:91-106`.
  - Android: `android-frontend/src/api/{jobApi.ts, adapters.ts:32,102-107}`, `src/features/jobs/JobDetailScreen.tsx`, `src/features/catalog/ServiceDetailScreen.tsx:58-64`, `src/features/provider/ServiceFormScreen.tsx`, `src/features/orders/EvidenceGrid.tsx:52`.
- **Sửa gì:**
  - Thêm `downloadAttachment(jobId, attachmentId)` + UI tải tệp đính kèm Job trên cả Web (blob download) & Android (`saveSignedFile`).
  - **Video dịch vụ trên cả Web & Android:** Gỡ 3 ô `<input type="url">` ở `Step3Media.jsx`, thêm preview `URL.createObjectURL`; giữ `mediaType: 'VIDEO'` trong **cả Web `adapters.js` lẫn Android `adapters.ts:104`**; render `<video controls>` ở `MediaGallery.jsx` (Web) và hiển thị thẻ phát/mở video `.mp4` + cho phép chọn upload video ≤ 50MB trên Android `ServiceDetailScreen.tsx` & `ServiceFormScreen.tsx`.
  - Gỡ `<input type="file">` chết ở `OrderCancelPage.jsx:222`; gỡ `supplementUrl` & `appealEvidence` giả ở `DisputeCenterPage.tsx`, bỏ mọi `.catch()` nuốt lỗi báo thành công giả, sửa `submitSupplement` cập nhật lại state `items` từ `listEvidence` thật.
  - Thêm thumbnail tải lười cho `storedFileId` ở `WorkEvidencePanel.jsx` & `EvidenceGrid.tsx` (dùng `resolveMediaUrl`).
- **Checklist & Test (Cuối Phase 1):**
  - [x] Thực hiện toàn bộ chỉnh sửa trên Web & Android.
  - [x] **Test:** `node --test website-frontend/verification/r2-media-frontend.mjs website-frontend/verification/trust-dispute-fe08.mjs` + Web build trên bản sao kiểm tra có `node_modules` tại chỗ + `npm --prefix android-frontend test -- JobDetailScreen ServiceDetailScreen` + `npm --prefix android-frontend run typecheck` → **PASS**.

---

## 4. PHASE 2 (P0–P1): SỬA CRASH, ĐỒNG BỘ VÒNG ĐỜI ORDER/CASH/DEBT/ADMIN & CỨU ĐIỀU HƯỚNG *(100% FE-ONLY)*

### Task 2.1 — Sửa Crash CASH, Hoàn thiện Phụ lục/Sửa bài/Cash-Return, Nối Đánh giá/Tranh chấp/Tiến độ Phán quyết (Web)
- **Files:** `OrderDashboard/{OrderDashboardPage.jsx:174,307-345, components/OrderAgreementPanel.jsx:128-133, components/RevisionPanel.jsx, components/RewardQuoteBox.jsx}`, `OrderCancel/OrderCancelPage.jsx`, `components/pages/trust/{ReviewFormPage.tsx:55-65,185-195, DisputeCenterPage.tsx}`, `marketplace/hooks/useServiceDetail.js`, `ServiceDetail/components/ReviewsSection/ReviewsSection.jsx:13-43`.
- **Sửa gì:**
  - **Sửa crash & chuẩn hóa CASH:** Đổi `formatMoney` → `formatPrice` trên `OrderDashboardPage.jsx` (hết crash đơn CASH); chuẩn hóa giao diện + i18n cho khối **Biên nhận hoàn tiền mặt trực tiếp (`cashReturn`: `getCashReturn` / `confirmCashReturn`)** và 2 bước xác nhận `cash-paid` (Client) / `cash-received` (Provider).
  - **Phụ lục & Sửa bài đúng `D02`/`D03`:** Xóa dòng lặp ở `OrderAgreementPanel.jsx`, nối hiển thị `getOrderRewardQuote` & `getAmendmentRewardQuote` + nút **`settle` phụ lục tăng giá bằng Ví**; trong `RevisionPanel.jsx`, đảm bảo đơn DIGITAL từ Job Proposal (`revisionLimit === 0`) **không bị khóa nút yêu cầu sửa lỗi in-scope**, và khi `revisionsUsed >= 3` hoặc quá 7 ngày thì hiển thị cảnh báo + nút chuyển mở Tranh chấp/Admin hỗ trợ.
  - **Hủy đơn & Phí động:** `OrderCancelPage.jsx` đọc `paymentApi.getCurrentFeePolicy()` để hiển thị đúng phí hủy dự kiến `min(rate, cap)` thay số cứng.
  - **Đánh giá, Tranh chấp & Tiến độ Saga (`getDecisionProgress`):** Thêm nút **"Viết đánh giá"** (`COMPLETED`) & **"Mở tranh chấp / Hậu thanh toán (14 ngày)"** trên `OrderDashboardPage`; sửa `ReviewFormPage` đọc `order?.orderStatus ?? order?.status`, tải đơn cả `CLIENT`+`PROVIDER`, hiển thị rõ trạng thái double-blind (`isPublished` / `publishEligibleAt`); `useServiceDetail` gọi `trustApi.getServiceReviews` & `ReviewsSection` tính % sao thật (bỏ `92%/6%/2%`); `DisputeCenterPage` tải đơn cả `CLIENT`+`PROVIDER`, gọi `getMyReports()`, và **gọi `trustApi.getDecisionProgress(disputeId)`** để hiển thị trạng thái thực thi Saga tiền/timer giống Android!
- **Checklist & Test:**
  - [x] Sửa code & bổ sung kiểm thử hủy đơn, sửa bài và đánh giá trong `website-frontend/verification/`.
  - [x] **Test:** `node --test website-frontend/verification/order-workspace.mjs website-frontend/verification/order-cancellation-fee.mjs website-frontend/verification/service-reviews.mjs` (5 test) + `npm --prefix website-frontend run typecheck` → **PASS**.

### Task 2.2 — Beneficiaries, Hủy Payout, Dọn Cổng Thanh toán Production & Banner Nợ phí `FeeReceivable` (Web + Android)
- **Blocker (13/12/2026):** Người dùng xác nhận dự án chưa có dịch vụ xác minh ngân hàng hoặc thông tin sandbox cấp `beneficiaryEvidence` có chữ ký. Backend `POST /payment/wallet/beneficiaries` yêu cầu `verifiedBeneficiaryId` và `beneficiaryEvidence` hợp lệ; FE không thể tự tạo bằng chứng này. Giữ mục triển khai và test tổng thể chưa tích cho đến khi có nguồn xác minh thật; tiếp tục các phần độc lập như hủy payout, banner nợ phí và cổng thanh toán.
- **Files:**
  - Web: `marketplace/api/paymentApi.js`, `components/pages/payment/{PayoutSettingsPage.tsx:192-226, PaymentGatewayPage.tsx:36-65, WalletPage.tsx}`, `components/pages/finance/FinancePage.tsx:44-57`, `marketplace/pages/MyServices/MyServicesPage.jsx`.
  - Android: `src/api/paymentApi.ts`, `src/features/payment/{PayoutSettingsScreen.tsx:193-235, TopUpScreen.tsx, PaymentScreen.tsx, WalletScreen.tsx}`, `src/features/provider/MyServicesScreen.tsx`, `src/features/account/AccountScreen.tsx`, `src/app/_layout.tsx:40-69`.
- **Sửa gì:**
  - **Beneficiaries & Cancel Payout:** Thêm `createBeneficiary` (`POST /payment/wallet/beneficiaries`), `cancelPayout` (`POST /payment/wallet/payouts/{id}/cancel`), `getCurrentFeePolicy` (`GET /payment/fee-policies/current` cho Android `paymentApi.ts`); thêm form đăng ký tài khoản ngân hàng (`bankCode`, `bankName`, `accountName`, `accountNumber`) trên Web & Android (hết kẹt khi 0 beneficiary); đồng bộ min rút 50k / min nạp 10k; thêm nút Hủy lệnh rút `REQUESTED`; truyền `topUpId` trong `FinancePage.tsx`; thêm Stack titles ví/nạp/rút ở `_layout.tsx`.
  - **Chuẩn hóa Cổng Nạp/Thanh toán Production:** Trên `PaymentGatewayPage.tsx` (Web), **xóa tab `STRIPE` giả** và xóa comment/badge `Mock Demo`; chỉ hiện tab `MOCK` khi `MOCK_PAYMENT_ENABLED` bật (dev), mặc định `MOMO` / `VNPAY`; xử lý thông báo rõ ràng khi cổng đối tác trả mã chưa cấu hình merchant trên môi trường pilot; kiểm tra luồng redirect `/[locale]/payment/result` & polling `getTopUp`/`getPayment` trên cả Web & Android.
  - **Banner Hạn chế Tài chính & Trả nợ phí (`outstandingFee > 0` / `isFinanciallyRestricted`):** Hiển thị banner cảnh báo thống nhất kèm nút **"Nạp bù nợ phí ngay"** (truyền sẵn `amount = debt`) trên `MyServicesPage.jsx` / `MyServicesScreen.tsx` và `AccountScreen.tsx` để Provider biết rõ lý do bị chặn đăng dịch vụ / nhận việc mới và nạp bù 1 chạm (`FeeReceivableService` tự khấu trừ khi nạp thành công).
- **Checklist & Test:**
  - [x] Triển khai Web & Android: verify beneficiary qua adapter HTTPS/proof ký và giữ ID khi retry; hủy payout, debt banner và khôi phục đúng topUpId trong Finance. Tích hợp ngân hàng thật giữ riêng ở mục 9.
  - [x] **Test:** Web `verification/finance-navigation.mjs`, `verification/payout-actions.mjs`; Android `BankVerificationCard`, `PayoutSettings`, `WalletScreen`, `TopUpScreen`; Payment verifier/ownership/rate/retry tests. Các đường dẫn `website-frontend/tests/*.test.mjs` cũ không tồn tại, đã dùng runner thực tế. Xem nghiệm thu Gateway ở mục 8.

### Task 2.3 — Hợp nhất & Hoàn thiện Admin Console Web (Escrow, Moderation + `evidence-extension` + Cash/Post-Payment, RewardReviews, KYC Docs, CSS)
- **Files:**
  - **Xóa:** `src/app/[locale]/admin/escrow/page.tsx` (file placeholder che mất `AdminEscrow`), `src/marketplace/pages/AdminConsole/AdminConsolePage.jsx`, và `src/components/admin/AdminCases.tsx` (sau khi gộp trọn tính năng vào `AdminModeration.tsx`).
  - **Sửa:** `src/app/[locale]/admin/[section]/page.tsx`, `src/app/[locale]/admin/verifications/page.tsx`, `src/marketplace/api/adminApi.js`, `src/components/admin/{adminNav.ts, adminPolicy.js, moderationPolicy.js, AdminModeration.tsx, AdminRewardReviews.tsx, AdminEscrow.tsx, AdminSanctions.tsx, AdminScoreReviews.tsx}`.
- **Sửa gì:**
  - Xóa placeholder `admin/escrow/page.tsx` để mở khóa `AdminEscrow.tsx` (`ROLE_SUPER_ADMIN`); xóa 2 dòng dead code sau `notFound()` ở `admin/[section]/page.tsx`.
  - **Hợp nhất `AdminCases.tsx` vào `AdminModeration.tsx` + `moderationPolicy.js` (`ROLE_ADMIN`):**
    1. Bổ sung action **`extendEvidence` (`POST /trust/admin/disputes/{id}/evidence-extension`)** cho phép Admin gia hạn nộp chứng cứ 1 lần tối đa 72h có lý do theo `D05`!
    2. Gộp đầy đủ form phán quyết **`CASH_PAYMENT` / `POST_PAYMENT`** (`operation: 'SUPPORT'`, `workAccepted`, `paymentReceived`, `actualReceivedAmount`) và cờ ngoại lệ **`seriousEvidenceError`** khi sửa quyết định sai (`faultType === 'CORRECTION'`) từ `AdminCases.tsx` sang `AdminModeration.tsx` (cập nhật `disputeDecisionBody` trong `moderationPolicy.js`).
    3. Mở route `/[locale]/admin/reward-reviews` (`ROLE_ADMIN` trong `adminNav.ts` + `adminPolicy.js` + `admin/[section]/page.tsx`) cho `AdminRewardReviews.tsx` và áp dụng CSS `admin.module.css`.
  - **Admin KYC (`admin/verifications/page.tsx`):** Hiển thị thêm tên doanh nghiệp / user của Provider (map từ `listProviders`) cạnh UUID và cho phép xem trước ảnh / tải file KYC R2 mượt qua `download-url`.
  - Áp dụng đồng bộ `admin.module.css` cho `AdminEscrow`, `AdminSanctions` (gồm cả hàng chờ `security-support`, `sanction-appeals`, `reputation-initialization`, `recovery-grants`, `recovery-completion`), `AdminScoreReviews`, `AdminRewardReviews`.
- **Checklist & Test:**
  - [x] Xóa file shadowing/trùng lặp, hợp nhất logic dispute/extension/reward-reviews và style chuẩn `admin.module.css`.
  - [x] **Test:** `npm --prefix website-frontend test` (gồm RBAC trong `verification/admin-moderation.mjs`) + `npm --prefix website-frontend run typecheck` → **PASS**.

### Task 2.4 — Sửa lỗi Điều hướng, Menu Provider, Ràng buộc DIGITAL cho Job & Dọn UI giả (Web)
- **Files:** `marketplace/components/common/Header/{Header.jsx:256-263, AccountMenu.jsx:45-88}`, `components/pages/jobs/{JobListPage.tsx:53-62,166-179, JobPostPage.tsx, ProposalReviewPage.tsx:115-140}`, `components/home/PopularServices/PopularServices.jsx:47-98`, `pages/Checkout/CheckoutPage.jsx`, `pages/ServiceDetail/{ServiceDetailPage.jsx:30,110-115, components/ProviderCard/ProviderCard.jsx}`, `pages/ServiceForm/components/{Step1Info/Step1Info.jsx, Step2Pricing/Step2Pricing.jsx}`, `components/pages/public/PublicInfoPage.tsx:141,200-235`.
- **Sửa gì:**
  - **Menu Tài khoản & Điều hướng:** Bổ sung `my-services` (*"Dịch vụ của tôi"*) và `availability` (*"Cài đặt lịch làm việc"*) vào nhóm Chuyên gia trong `AccountMenu.jsx` (ẩn/gộp gọn các mục chỉ dành cho `PROVIDER` khi user mới là `CLIENT`, chỉ hiện *"Trở thành Chuyên gia"* + *"Khung giờ dịch vụ"*); fix `<a href="#cta">` trong mobile drawer `Header.jsx`.
  - **Sàn Việc làm (`Jobs`):**
    - Trong `JobPostPage.tsx`: **khóa `executionType = 'DIGITAL'`** kèm chú thích rõ *"Sàn đấu thầu việc làm v1 chỉ áp dụng cho công việc trực tuyến (DIGITAL); dịch vụ tại chỗ (ONSITE) vui lòng đặt trực tiếp trên Danh mục Dịch vụ"* (tránh tạo Job ONSITE bị BE chặn `UNSUPPORTED_EXECUTION_TYPE` lúc duyệt đề xuất!); xử lý thông báo thân thiện khi gặp mã `ACCEPTANCE_DISABLED` ở `ProposalReviewPage.tsx`.
    - Fix dropdown danh mục `JobListPage.tsx` (`res?.result?.data ?? res?.result`) + xóa banner thử nghiệm; `ProposalReviewPage.tsx` không fallback sang `searchJobs` của người khác khi Client có 0 job.
  - **Catalog, Checkout & Báo cáo vi phạm:** Slice `PopularServices` theo `startIndex`; lưu `checkoutOrder` vào `sessionStorage` chống mất dữ liệu khi F5; click `ProviderCard` mở `provider-profile`; thay nút Tim giả trên `ServiceDetailPage.jsx` bằng nút **"Báo cáo dịch vụ"** (`POST /trust/reports` với `targetType: 'SERVICE'`, `targetId: serviceId`); gỡ tags/9 checkbox giả ở `ServiceForm` & mã ticket giả `localStorage` ở `PublicInfoPage.tsx`.
- **Checklist & Test:**
  - [x] Sửa luồng điều hướng, Job DIGITAL, checkout, báo cáo dịch vụ và UI giả theo mục này.
  - [x] **Test:** `node --test website-frontend/verification/job-post-execution-types.mjs website-frontend/verification/session-safety.mjs` + Web build trên bản sao kiểm tra có `node_modules` tại chỗ → **PASS**.

### Task 2.5 — Cứu luồng Jobs, Khóa Job DIGITAL, Hỗ trợ Khóa bảo mật & Sửa đứt điều hướng (Android)
- **Files:** `features/home/HomeScreen.tsx`, `features/account/{AccountScreen.tsx, LoginScreen.tsx}`, `features/jobs/{JobDetailScreen.tsx:32,47, ProposalReviewScreen.tsx:33,234-267, JobPostScreen.tsx, SubmitProposalScreen.tsx}`, `features/orders/{OrderDetailScreen.tsx, OrderAgreementCard.tsx, DigitalDeliveryCard.tsx:178,265, OrderInputCard.tsx:42-43, CancellationCard.tsx}`, `features/catalog/ServiceDetailScreen.tsx`, `features/trust/DisputeCenterScreen.tsx`, `features/notifications/NotificationsScreen.tsx:37`, `features/reviews/{OrderReviewCard.tsx, ServiceReviewsSection.tsx}`, `features/provider/{ServiceFormScreen.tsx:261, hooks.ts:102,146-149, AvailabilityScreen.tsx:68}`, tạo `src/app/account/reviews.tsx` và `src/app/auth/security-support.tsx`.
- **Sửa gì:**
  - **Jobs trên Android:** Gắn lối mở `/jobs` & `/jobs/new` trên `HomeScreen`/`Explore`/`AccountScreen`; fix `claims.sub` → `claims.userId` (`JobDetailScreen`); **khóa `executionType = 'DIGITAL'` ở `JobPostScreen.tsx`** (đồng bộ rule BE v1) + xử lý lỗi `ACCEPTANCE_DISABLED` rõ ràng; tự gọi `orderSync` lúc mount (`ProposalReviewScreen`); thêm `<LoginRequired />` cho các màn Jobs và guard kiểm tra `outstandingFee` / `isFinanciallyRestricted` / `sanctions` trên `SubmitProposalScreen.tsx` (giống Web `SubmitProposalPage`).
  - **Hỗ trợ mở khóa bảo mật ngoài Login (`D01`/`D09`):** Tạo màn `/auth/security-support` nối `POST /identity/support/security-access` và đặt link *"Tài khoản bị khóa bảo mật? Gửi yêu cầu hỗ trợ"* ngay dưới `LoginScreen.tsx` (đồng bộ với Web `/[locale]/security-support`).
  - **Orders, Phụ lục, Sửa bài & Báo cáo:**
    - Trên `OrderDetailScreen`: chuẩn hóa i18n cho thẻ `cashReturn`, thêm nút **Mở tranh chấp** (prefill `orderId`) & **Báo cáo**; trên `OrderAgreementCard.tsx` nối `getAmendmentRewardQuote` & nút `settle` phụ lục ví; trên `DigitalDeliveryCard.tsx` không chặn sửa lỗi in-scope khi `revisionLimit === 0`, gợi ý chuyển Admin khi `>= 3` vòng / `7` ngày, gỡ branch chết & thêm chọn hạn sửa bài; bọc `try/catch` `JSON.parse` ở `OrderInputCard`; đọc `getCurrentFeePolicy()` ở `CancellationCard.tsx` / `CheckoutScreen.tsx`; thêm nút **Báo cáo dịch vụ/công việc** trên `ServiceDetailScreen` & `JobDetailScreen`.
    - Truyền `role` khi mở order từ `NotificationsScreen`; hiển thị double-blind/hạn đánh giá (`OrderReviewCard`), phân trang review (`ServiceReviewsSection`), tạo màn `/account/reviews` (`getMyReviews`); cho thêm Add-on khi tạo mới + mô tả gói + lưu `DRAFT` (`ServiceFormScreen`); cho bật/tắt rule `ACTIVE`/`INACTIVE` (`AvailabilityScreen`).
- **Checklist & Test (Cuối Phase 2):**
  - [x] Triển khai các luồng Android nêu trên; chặn màn Jobs cần quyền trước khi chạy query và remount theo `userId` khi đổi tài khoản. Chi tiết Job vẫn công khai đúng `GET /jobs/{id}` của backend.
  - [x] **Test:** `npm --prefix android-frontend test -- --watch=false --silent` (81 suite, 352 test) + `npm --prefix android-frontend run typecheck` → **PASS**.

---

## 5. PHASE 3 (P1): NÂNG CẤP CHUYÊN SÂU HỒ SƠ FULL-STACK (USER + PROVIDER + CLIENT)

### Task 3.1 — Schema & Migration Hồ sơ mở rộng (`identity-service`)
- **Files:** Sửa `docker/postgres-schema.sql` (**cập nhật đồng thời khối `fresh` VÀ khối `upgrade` của `identity`**), tạo `deploy/oracle/migrations/identity/002_deep_profile_v2.sql`.
- **Sửa gì:**
  - `users`: thêm nullable `bio TEXT`, `date_of_birth DATE`, `gender VARCHAR(20)`, `city VARCHAR(120)`, `languages VARCHAR(255)`.
  - `provider_profiles`: đổi `bio` → `TEXT`; thêm nullable `headline VARCHAR(160)`, `cover_url VARCHAR(255)`, `service_area VARCHAR(255)`, `years_of_experience INTEGER`, `languages VARCHAR(255)`, `working_hours VARCHAR(255)`, `certifications_json TEXT`.
  - Tạo bảng: `skills` (`skill_id UUID PK`, `name VARCHAR(80) UNIQUE`, `slug VARCHAR(100) UNIQUE`, `description VARCHAR(255)`, `created_at TIMESTAMPTZ` + seed ~20 kỹ năng `ON CONFLICT DO NOTHING`), `provider_skills` (`provider_profile_id`, `skill_id`, `level VARCHAR(32)`, `created_at`, PK composite), `portfolio_items` (`portfolio_item_id UUID PK`, `provider_profile_id`, `category_id`, `title VARCHAR(160)`, `description TEXT`, `cover_url VARCHAR(255)`, `media_urls_json TEXT`, `project_url VARCHAR(500)`, `completed_date DATE`, `status VARCHAR(32) DEFAULT 'PUBLISHED'`, `created_at`, `updated_at`).
- **Checklist & Test:**
  - [x] Cập nhật cả 2 khối `fresh`/`upgrade` trong `postgres-schema.sql` & viết `002_deep_profile_v2.sql` idempotent 100%.

### Task 3.2 — Backend API Hồ sơ mở rộng (`identity`, `api-gateway`, `trust`, +1 param `catalog`)
- **Files:**
  - `identity-service` (`User`, `ProviderProfile`, `Skill`, `ProviderSkill`, `PortfolioItem` entities/repos/DTOs/services/controllers, `UserController`, `SecurityConfig.java`),
  - `trust-service/src/main/java/com/workgo/trust/configuration/SecurityConfig.java:41-44`,
  - `api-gateway/src/main/java/com/workgo/gateway/configuration/AuthenticationFilter.java:58-70`,
  - `catalog-service/src/main/java/com/workgo/catalog/{controller/ServiceController, service/ServiceService, repository/ServiceRepository}.java`.
- **Sửa gì:**
  - `UserUpdateRequest` cập nhật trường mới & **chặn `avatarUrl` dạng `data:`**. `ProviderProfileResponse` trả thêm `avatarUrl` (từ `user`), `isFinanciallyRestricted`, và các trường mới.
  - Thêm endpoints ở `identity-service`: `GET /identity/skills` (Public), `GET /identity/providers/{id}/skills` (Public), `PUT /identity/providers/myProfile/skills` (Provider, max 15), `GET /identity/providers/{id}/portfolio` (Public), `GET/POST/PUT/DELETE /identity/providers/myProfile/portfolio[/{itemId}]` (Provider, max 12), `GET /identity/users/{userId}/public-profile` (Public, chỉ trả tên hiển thị/avatar/thành phố/ngôn ngữ/bio/ngày tham gia, tuyệt đối không lộ email/phone/địa chỉ).
  - **Mở đầy đủ Whitelist GET công khai (tránh lỗi `401` khi khách chưa đăng nhập xem hồ sơ):**
    1. `identity-service` `SecurityConfig.java`: `.requestMatchers(HttpMethod.GET, "/skills", "/users/*/public-profile", "/profile-media/*/content").permitAll()` (các nhánh `/providers/*/skills` và `/providers/*/portfolio` đã nằm trong `/providers/**` nhưng kiểm tra không bị đè bởi `/providers/myProfile/**` — phải thêm `/providers/myProfile/**` vào dòng `.authenticated()` ở line 62!).
    2. `trust-service` `SecurityConfig.java`: mở thêm `HttpMethod.GET` cho `"/providers/*/reputation"` và `"/clients/*/reviews"`.
    3. `api-gateway` `AuthenticationFilter.java` (`PUBLIC_GET_ENDPOINTS` + `PROTECTED_GET_ENDPOINTS`): mở `/identity/skills`, `/identity/providers/*/skills`, `/identity/providers/*/portfolio`, `/identity/users/*/public-profile`, `/identity/profile-media/**`, `/trust/providers/*/reputation`, `/trust/clients/*/reviews`; đồng thời thêm `/identity/providers/myProfile/**` vào `PROTECTED_GET_ENDPOINTS`.
  - Thêm `@RequestParam(value = "providerId", required = false) UUID providerId` vào `GET /catalog/services`.
- **Checklist & Test:**
  - [x] Triển khai BE + viết `DeepProfileAndPortfolioTest`, `ServiceProviderFilterTest`, cập nhật test Gateway & Trust Security. Bổ sung mapping `isFinanciallyRestricted` vào `ProviderProfileResponse` sau test tái hiện đỏ→xanh; kiểm quyền public/protected và ownership bằng test. PostgreSQL tạm: schema identity fresh PASS, `002_deep_profile_v2.sql` chạy lặp 2 lần PASS, dữ liệu User/Provider/Portfolio đọc lại đúng; container tạm đã dừng. Chưa chạy E2E toàn stack qua Gateway.
  - [x] **Test:**
    - `.\mvnw.cmd -f identity-service\pom.xml test -Dtest=DeepProfileAndPortfolioTest,IntrospectionScopeContractTest`
    - `.\mvnw.cmd -f catalog-service\pom.xml test -Dtest=ServiceProviderFilterTest`
    - `.\mvnw.cmd -f trust-service\pom.xml test`
    - `.\mvnw.cmd -f api-gateway\pom.xml test` → **PASS**.

### Task 3.3 — User Profile Hub & Client Public Profile (Web)
- **Files:** `marketplace/api/{authApi.js, adapters.js}`, `components/pages/profile/{ProfileSettingsPage.tsx, ProfileSettingsPage.module.css}`, tạo `components/pages/profile/ClientPublicProfilePage.tsx`, sửa `MarketplaceShell.tsx` (thêm `client-profile` + param `userId`), `AccountMenu.jsx`.
- **Sửa gì:** Thêm `uploadProfileMedia`, `getPublicUserProfile`, `identityMediaUrl`; `ProfileSettingsPage` upload Avatar thật qua R2 (bỏ base64 & ô URL), hiện `@userName`/roles/status/`createdAt`, sửa Email + trường mở rộng (`bio`, ngày sinh, giới tính, thành phố, ngôn ngữ), Tab 2 hiện tổng quan đơn/ví/địa chỉ/đánh giá Client (`GET /trust/clients/{id}/reviews`, `my-reviews`), nút thông minh theo role; tạo `ClientPublicProfilePage` (kèm nút Báo cáo `USER`) mở được từ Order/Job/Proposal.
- **Checklist & Test:**
  - [x] Triển khai User Profile Hub, Client Public Profile & viết test `website-frontend/verification/profile-hub.mjs`.
  - [x] **Test:** `node --test website-frontend/verification/profile-hub.mjs` + `npm --prefix website-frontend run typecheck` → **PASS**.

### Task 3.4 — Provider Profile chuyên sâu & Hiển thị Hạn chế/Phục hồi Uy tín `D09` (Web)
- **Files:** `marketplace/api/{providerApi.js, catalogApi.js}`, tạo `components/pages/provider/{ProviderPortfolioSection.tsx, ProviderSkillsEditor.tsx, ProviderCertificationsSection.tsx}`, sửa `ProviderProfilePage.tsx` & `.module.css`.
- **Sửa gì:**
  - Mở public cho khách xem khi có `providerId` (chỉ đòi login khi bấm Nhắn tin/Báo cáo); Hero hiển thị Cover R2 + Avatar thật + Headline + KYC badge + Accepting badge (chủ hồ sơ có nút gạt nhanh **Đang nhận việc / Tạm ngưng nhận việc** `isAcceptingOrders`) + 4 KPI (**`ratingAvg`/`ratingCount`**, **`completedOrderCount`**, **Reputation `0–100` + huy hiệu *"Mới — chưa đủ lịch sử"*** từ `GET /trust/providers/{id}/reputation` + giới hạn số đơn đồng thời theo dải điểm `D09`, **Kinh nghiệm & Khu vực**).
  - Fix nút Chat truyền `participantId` (`userId` của Provider) + thêm nút Báo cáo (`USER`); 4 Tab (**Tổng quan** bio/skills/chứng chỉ/khu vực/giờ làm, **Portfolio** gallery R2 + CRUD, **Dịch vụ** dùng `listServices({ providerId })` render `ServiceCard` bấm được, **Đánh giá** phân bố sao + tên reviewer + phân trang).
  - Chủ hồ sơ có form sửa đủ trường + bảng KYC + khối **Trạng thái Uy tín, Sổ cái điểm (`reputation/me/ledger`), Lịch sử Xét điểm 0–4 (`ScoreReviewHistory`), Chế tài & Gửi kháng nghị 7 ngày / Hướng dẫn xin Phục hồi có giám sát ở dải điểm 5–19**.
- **Checklist & Test:**
  - [x] Triển khai Provider Profile public/owner, Portfolio, Skills, Certifications, Services, Reviews, Reputation/ledger/sanction/appeal; hiện giới hạn đơn theo điểm và trạng thái Provider mới ở hero, sửa trạng thái KYC public, chuyển copy trang Provider sang `vi`/`en`. Test thực tế ở `website-frontend/verification/provider-profile.mjs` (6 test), `profile-hub.mjs` (3 test), Web build/lint PASS (3 warning cũ).
  - [x] **Test:** `node --test website-frontend/verification/provider-profile.mjs` + `npm run build` trên bản sao kiểm tra có `node_modules` tại chỗ → **PASS**.

### Task 3.5 — Đồng bộ Hồ sơ User + Provider + Client (Android)
- **Files:** `src/ui/Avatar.tsx` (thêm prop `uri` qua `resolveMediaUrl`), `src/api/{authApi.ts, providerApi.ts, catalogApi.ts, trustApi.ts}`, `features/account/{ProfileScreen.tsx, AccountScreen.tsx}`, `src/app/provider/[id].tsx` (gỡ `<LoginRequired />`), `features/provider/ProviderProfileScreen.tsx`, `features/trust/ReputationScreen.tsx`, tạo `src/app/provider/edit-profile.tsx` + `ProviderEditProfileScreen.tsx`, tạo `src/app/users/[id].tsx` + `ClientPublicProfileScreen.tsx`.
- **Sửa gì:**
  - Upload Avatar R2 & sửa trường mở rộng trên `ProfileScreen` (hiển thị Avatar thật trên `AccountScreen`); style hoàn chỉnh `ProviderProfileScreen` (Cover, Avatar, Headline, KYC/Accepting badges, Reputation 0–100 + *"Mới"* + cap đơn theo dải `D09`, Rating, Completed Orders, Skills, Chứng chỉ, Khu vực, Portfolio, Services theo `providerId`, Reviews có tên reviewer qua `public-profile` & phân trang, nút Nhắn tin & Báo cáo).
  - Tạo màn `ProviderEditProfileScreen` (sửa đủ thông tin mở rộng, bật/tắt `isAcceptingOrders`, CRUD Skills & Portfolio upload R2) và `ClientPublicProfileScreen` (xem đánh giá Client `GET /trust/clients/{id}/reviews`, mở từ Order/Job/Proposal).
- **Checklist & Test (Cuối Phase 3):**
  - [x] Triển khai màn hồ sơ User/Provider/Client, chỉnh sửa Provider và Portfolio R2; sửa giới hạn đơn Provider mới trên màn công khai; thêm test Client public profile và phân trang reviews. `ProfileScreen`, `ProviderProfileScreen`, `ProviderEditProfileScreen`, `ClientPublicProfileScreen` đều PASS; Android lint/typecheck và toàn bộ 83 suite, 356 test PASS. Chưa chạy E2E toàn stack qua Gateway.
  - [x] **Test:** `npm --prefix android-frontend test -- ProfileScreen ProviderProfileScreen` + `npm --prefix android-frontend run typecheck` → **PASS**.

---

## 6. PHASE 4 (P1–P2): TÍCH HỢP TOÀN BỘ API BE CÓ SẴN NHƯNG FE ĐANG 0% *(100% FE-ONLY)*

### Task 4.1 — Live Preview & Google Meet OAuth (`UC-B10`–`UC-B12` · 9 API sẵn)
- **Endpoints:** `GET/POST /order/orders/{id}/previews`, `GET .../previews/{pid}`, `POST .../commands` (`CONFIRM|RESCHEDULE|REJECT|CANCEL|VIEWED|CONTACT|NO_SHOW|MEET_ERROR`), `POST .../room`, `POST .../room/reconcile`, `POST/DELETE /order/meet/authorization`, `POST /order/meet/authorization/complete`.
- **Files:** Web: `orderApi.js`, tạo `OrderDashboard/components/LivePreviewPanel.jsx` + `src/app/[locale]/meet/callback/page.tsx`, nhúng `OrderDashboardPage.jsx`. Android: `orderApi.ts`, tạo `features/orders/LivePreviewCard.tsx`, nhúng `OrderDetailScreen.tsx`.
- **Checklist & Test:**
  - [x] Triển khai Web + Android: request theo version/UUID, tối đa một preview hoạt động do backend khóa, lịch/commands/room/reconcile, no-show sau 15 phút và liên hệ, trạng thái pause timer; OAuth Meet có callback Web và đường quay lại Android, lỗi 503 được hiển thị lịch sự. Cần cấu hình `ORDER_MEET_CLIENT_ID`/secret/redirect URI trên VPS để tạo phòng thật.
  - [x] **Test:** `node --test website-frontend/verification/live-preview.mjs` (2 test), Web typecheck/build bản sao (PASS), `npm --prefix android-frontend test -- --watch=false --runInBand LivePreviewCard` (2 test), Android lint/typecheck (PASS). Chưa kiểm tích hợp OAuth/Meet thật trên VPS.

### Task 4.2 — Timer Nghiệm thu, Gia hạn 1 lần & Xử lý Trễ hạn (`UC-C01`–`UC-D06` · 5 API sẵn)
- **Endpoints:** `GET /order/orders/{id}/timer`, `POST .../timer/extension`, `GET .../lateness`, `POST .../lateness/progress`, `POST .../lateness/explanation`.
- **Files:** Web: `orderApi.js`, tạo `OrderDashboard/components/OrderTimerAndLatenessPanel.jsx`, nhúng `OrderDashboardPage.jsx`. Android: `orderApi.ts`, tạo `features/orders/OrderTimerAndLatenessCard.tsx`, nhúng `OrderDetailScreen.tsx`.
- **Checklist & Test:**
  - [x] Triển khai countdown/paused state (72h DIGITAL / 24h ONSITE), nút gia hạn 1 lần trước khi hết hạn kèm lý do cho Client, form nộp bằng chứng tiến độ 24h đầu (`progress`) & giải trình 48h (`explanation`) cho Provider theo `D03`/`D04`. Backend Order bổ sung lưu lý do, trả số giây còn lại, kiểm participant khi đọc lateness và chặn nộp tiến độ sai thời hạn/gửi lặp; có migration `001_timer_extension_reason.sql` và CD hook.
  - [x] **Test:** `node --test website-frontend/verification/order-timer.mjs` (3 test), Web build trên bản sao kiểm tra (PASS), `npm --prefix android-frontend test -- --watch=false --runInBand OrderTimerAndLatenessCard` (3 test), Android lint/typecheck (PASS), `mvnw.cmd -f order-service/pom.xml test -Dtest=DeadlineExtensionReasonTest,LatenessParticipantTest,LatenessProgressWindowTest` (4 test, PASS). Chưa chạy E2E qua Gateway trên DB thật.

### Task 4.3 — Sự cố ONSITE: Liên hệ, Dời lịch & No-Show/An toàn (`UC-I01`–`UC-I03` · 5 API sẵn)
- **Endpoints:** `POST /trust/disputes/onsite/{contacts, reschedule/propose, reschedule/confirm, incidents}`, `GET /trust/disputes/orders/{id}/onsite-incident`.
- **Files:** Web: `trustApi.js`, tạo `OrderDashboard/components/OnsiteIncidentPanel.jsx`, nhúng `OrderDashboardPage.jsx` (chỉ đơn ONSITE). Android: `trustApi.ts`, tạo `features/orders/OnsiteIncidentCard.tsx`, nhúng `OrderDetailScreen.tsx`.
- **Checklist & Test:**
  - [x] Triển khai trên Web + Android đúng `D08`: đọc hồ sơ sự cố từ Trust, ghi nhận liên hệ sau 15 phút, đề xuất/xác nhận dời lịch theo version và đúng bên, lập no-show sau 30 phút + 2 liên hệ của chính bên báo cáo, báo mất an toàn/sai phạm vi kèm URL bằng chứng. Biên nhận được đối chiếu `orderId`; sau mutation tải lại dữ liệu server.
  - [x] **Test:** `node --test website-frontend/verification/onsite-incident.mjs` (3 test) + Web build/lint (PASS; 3 warning cũ) + `npm --prefix android-frontend test -- --watch=false --runInBand OnsiteIncident` (4 test) + Android lint/typecheck (PASS). Chưa chạy E2E qua Gateway trên DB thật.

### Task 4.4 — Vòng đời Jobs đầy đủ: Drafts/Receipt, Applications, Detail, My Jobs, My Applications, Edit/Close/Delete (Web + Android)
- **Endpoints:** `POST /job/jobs/drafts`, `GET /job/jobs/receipt`, `GET /job/jobs/my-jobs`, `GET /job/jobs/{id}/applications`, `GET /job/applications/my-applications`, `PUT/DELETE /job/jobs/{id}`.
- **Files:**
  - Web: `jobApi.js` (thêm `deleteJob`), tạo `components/pages/jobs/JobDetailPage.tsx`, sửa `JobListPage.tsx` (3 tab: Tất cả / Việc của tôi / Đã ứng tuyển), `JobPostPage.tsx` (nút **Lưu nháp** qua `createDraft` kèm `Idempotency-Key` + đối chiếu `getCreationReceipt` khi mạng chập chờn + chế độ Edit/Pause/Close/Delete), `ProposalReviewPage.tsx` (hiển thị cả tab/danh sách **Ứng viên đã apply** từ `getJobApplications` cạnh danh sách Đề xuất `getJobProposals`), `MarketplaceShell.tsx` (thêm `job-detail`).
  - Android: `jobApi.ts` (thêm `deleteJob`), `JobListScreen.tsx` (3 tab + lọc/phân trang), `JobDetailScreen.tsx`, `JobPostScreen.tsx` (Lưu nháp `createDraft` + `getCreationReceipt` + Edit/Close/Delete), `ProposalReviewScreen.tsx` (hiển thị thêm danh sách `getJobApplications`).
- **Checklist & Test:**
  - [x] Triển khai Web + Android: lưu nháp với idempotency key/receipt, 3 tab Jobs, chi tiết và quyền chủ Job, sửa/tạm dừng/mở lại/đóng/xóa, danh sách ứng viên cạnh báo giá; hiển thị `409 Conflict` và tải lại server.
  - [x] **Test:** `node --test website-frontend/verification/job-lifecycle.mjs` (2 test), Web typecheck/lint đích và build bản sao (PASS); `npm --prefix android-frontend test -- --watch=false --runInBand JobListScreen JobPostScreen ProposalReviewScreen` (3 suite/4 test PASS), Android lint/typecheck (PASS). Chưa chạy E2E Gateway/DB thật.

### Task 4.5 — Hàng đợi Hỗ trợ Order cho Admin & Tìm kiếm/Tổng hợp Bảng Quản trị (Web Admin)
- **Endpoints (`ROLE_ADMIN`):** `GET /order/admin/{input-support, revision-support, preview-support}`, `GET/POST /order/admin/preview-support/{orderId}/{id}`.
- **Files:** `adminApi.js`, tạo `src/components/admin/AdminOrderSupport.tsx` (3 tab: Quá hạn đầu vào `D02` / Bế tắc sửa bài `D03` / Hỗ trợ phòng Preview Meet `D03`), sửa `admin/[section]/page.tsx`, `adminNav.ts`, `adminPolicy.js` (`ROLE_ADMIN`), `admin/{users, providers, page}.tsx` (thêm ô tìm kiếm/lọc Users & Providers + thẻ tổng hợp Dashboard theo đúng role `ADMIN` vs `SUPER_ADMIN`, không gọi chéo API gây lỗi `403`).
- **Checklist & Test (Cuối Phase 4):**
  - [x] Triển khai `AdminOrderSupport` với 3 hàng đợi, đóng Preview theo version và kiểm biên nhận; bổ sung tìm kiếm Users/Providers phía Identity, Dashboard theo đúng quyền ADMIN/SUPER_ADMIN.
  - [x] **Test:** `node --test website-frontend/verification/admin-order-support.mjs` (4 test), `mvnw.cmd -f identity-service/pom.xml test -q`, Web typecheck/lint và build trên bản sao không dùng symlink (PASS; 3 warning lint cũ). Chưa chạy E2E qua Gateway/DB thật.

---

## 7. PHASE 5 (P2): HIỆU NĂNG TÌM KIẾM, THÔNG BÁO REALTIME STOMP, VÍ ESCROW & LÀM SẠCH I18N *(100% FE-ONLY)*

### Task 5.1 — Tìm kiếm Catalog Server-Side bằng tham số sẵn có của `GET /catalog/services` (Xóa N+1)
- **Đối chiếu 13/12/2026:** API hiện lọc `categoryId` theo đúng ID, chưa bao gồm danh mục con khi chọn danh mục gốc; `keyword` chỉ so khớp title/description có dấu và không tìm tên Provider. Web/Android đang dựa vào kết quả toàn sàn để xử lý các trường hợp này và các bộ lọc rating/verified/delivery. Cần giải quyết contract/tổng số kết quả trước khi bỏ tải toàn bộ, tránh báo sai phân trang hoặc mất dịch vụ.
- **Files:** Web: `marketplace/hooks/useServiceList.js`, `marketplace/api/catalogListing.js`. Android: `features/catalog/{listAllServices.ts, hooks.ts, ExploreScreen.tsx, FilterSheet.tsx}`.
- **Sửa gì:** Bỏ vòng lặp tải toàn bộ dịch vụ toàn sàn; truyền thẳng `keyword`, `categoryId`, `executionType`, `minPrice`, `maxPrice`, `page`, `size` lên `GET /catalog/services`; chỉ hydrate cover/provider cho đúng 10–12 item của trang hiện tại (dedup theo `providerId`), dùng `basePrice`/`avgRating`/`reviewCount` có sẵn từ `ServiceResponse`; Android dùng `useInfiniteQuery` + sắp xếp trang hiện tại.
- **Checklist & Test:**
  - [x] Refactor Web + Android: lấy từng trang 12 kết quả từ DB, lọc trước count, sort ổn định, tìm kiếm tiếng Việt không dấu/ký tự tổ hợp, danh mục cha/con và tên Provider. Không tải toàn sàn để lọc trên client.
  - [x] **Test:** `verification/catalog-search.mjs`, Android `ExploreScreen`/`exploreParams` và Catalog `CatalogSearchContractTest` PASS; truy vấn PostgreSQL thật có trong script nghiệm thu mục 8.

### Task 5.2 — Trung tâm Thông báo, Realtime STOMP `/user/queue/notifications` & Inbox đầy đủ (Web + Android)
- **Files:**
  - Web: tạo `components/pages/notifications/NotificationsCenterPage.tsx`, sửa `components/common/NotificationBell.tsx`, `marketplace/api/{notificationApi.js:6-10, messageApi.js}`, `MarketplaceShell.tsx` (thêm `notifications`).
  - Android: `src/api/communicationRealtime.ts`, `src/features/chat/{CommunicationProvider.tsx, InboxScreen.tsx}`, `src/features/home/HomeHeader.tsx:48-49`, `src/features/notifications/NotificationsScreen.tsx`.
- **Sửa gì:**
  - Realtime v1 dùng STOMP `/user/queue/notifications`. Optional mục 9 đã bổ sung endpoint registry FCM thật; Android mặc định tắt khi chưa cấu hình Firebase, không dùng Expo push token và không triển khai gửi FCM/APNs từ server.
  - **Subscribe STOMP `/user/queue/notifications` trên cả Web & Android:** Khi có kết nối STOMP đang mở, nhận thông báo realtime cập nhật ngay badge chưa đọc + hiện toast/in-app banner nhẹ mà không phải đợi chu kỳ polling.
  - Mở rộng `notificationTarget` hỗ trợ deep-link đủ `ORDER|SERVICE|JOB|PROPOSAL|DISPUTE|REPORT|PAYMENT|PAYOUT|REVIEW|SANCTION`; tạo trang `NotificationsCenterPage.tsx` (lọc tất cả/chưa đọc, phân trang, đánh dấu đã đọc từng mục / tất cả) trên Web.
  - Trên Android: gắn badge số thông báo & tin nhắn chưa đọc trên `HomeHeader.tsx`; nâng cấp `InboxScreen.tsx` hiển thị tên/avatar thật của đối tác (qua `provider` / `public-profile`), tin nhắn cuối, thời gian & nhãn ngữ cảnh (`ORDER`/`SERVICE`/`JOB`) thay cho `GENERAL #<id>`; bổ sung pull-to-refresh, skeleton, timestamp & deep-link đủ loại cho `NotificationsScreen.tsx`.
- **Checklist & Test:**
  - [x] Triển khai Web + Android; `PROPOSAL|REPORT|PAYOUT|SANCTION` mở đúng ID với API kiểm owner; Communication có enum tham chiếu đầy đủ; Identity/Payment có outbox bền vững, Trust phát report status qua outbox sẵn có.
  - [x] **Test:** File `website-frontend/tests/notifications.test.mjs` không tồn tại trong checkout; chạy `node --test website-frontend/verification/notifications.mjs`, Web typecheck/build và Android `InboxScreen communicationRealtime` (7/7 test), lint/typecheck → **PASS**. Xem kiểm Gateway/STOMP ở mục 8.

### Task 5.3 — Hiển thị Escrow đang giữ hộ, Biên lai Payout trên Ví & Đồng bộ `AuthModal` (Web + Android)
- **Files:** Web: `components/pages/payment/{WalletPage.tsx, walletHistory.js, PayoutSettingsPage.tsx}`, `marketplace/components/common/AuthModal/AuthModal.jsx`. Android: `features/payment/{WalletScreen.tsx, PayoutSettingsScreen.tsx}`.
- **Sửa gì:**
  - Kết hợp `GET /order/orders` (cả 2 vai trò `CLIENT` + `PROVIDER`) + `GET /payment/escrows/orders/{orderId}` để hiển thị mục **Tiền ký quỹ (Escrow) theo đơn hàng** (`HOLDING`/`FROZEN`/`RELEASED`/`REFUNDED`) cạnh `TOPUP`/`PAYOUT`/`FEE_DEBT` trên `WalletPage.tsx` & `WalletScreen.tsx`; cho phép xem chi tiết lệnh rút tiền (`GET /payment/wallet/payouts/{payoutId}` / `receipt`).
  - Đồng bộ `AuthModal.jsx` với trang Login/Register đầy đủ (thêm trường `phone` khi đăng ký + link tới `/[locale]/security-support` khi tài khoản bị khóa bảo mật).
- **Checklist & Test:**
  - [x] Cập nhật Web + Android.
  - [x] **Test:** Hai file `website-frontend/tests/*.test.mjs` nêu trên không tồn tại; chạy `verification/auth-validation.mjs`, `verification/payout-actions.mjs` (5 test), Web typecheck/build và Android `WalletScreen` (5/5 test), lint/typecheck → **PASS**. Escrow hiện lấy 20 Order gần đây mỗi vai trò; chưa E2E qua Gateway/DB thật.

### Task 5.4 — Làm sạch i18n (`vi`/`en`) & Sửa lỗi font Mojibake (Web + Android)
- **Đã hoàn thiện 14/12/2026:** Các màn chính, Admin, public information, lỗi API, metadata và nhãn helper đã chuyển sang vi/en; guard AST kiểm UI/API/hooks/utils trên hai client, chỉ cho phép tên ngôn ngữ bản địa. Nội dung DB và fixture mock không bị dịch tự động.
- **Files:** Tạo `scripts/check-i18n-integrity.mjs`; sửa Web `dictionaries/{vi.json, en.json}` (xóa code JSX lỗi ở `misc.m658`, `m377`, `m580`, `m199`, `m769`, sửa `m884`), sửa `AdminFinance.tsx:317` (`X?c nh?n`), `PayoutSettingsPage.tsx:194` (`?`) & chuỗi hardcode các trang chính; sửa Android `i18n/{vi.ts, en.ts}`, `_layout.tsx:64-68`, `AccountScreen.tsx:57`, `jobs/*`, `payment/*`, `trust/*`, `DigitalDeliveryCard.tsx:219` (`Â·`), `PayoutSettingsScreen.tsx:206` (`?`).
- **Checklist & Test:**
  - [x] Chạy `node scripts/check-i18n-integrity.mjs` và `node scripts/check-ui-copy.mjs`: 0 lỗi. CI gọi cả hai; kiểm thêm locale và placeholder cho lỗi API, public pages và enum labels.
  - [x] **Test:** `node scripts/check-i18n-integrity.mjs` → **0 lỗi** (đối chiếu key/placeholder Web + Android, mã nguồn trong bản dịch, mojibake); Web/Android typecheck & Web build kiểm tra → **PASS**. Guard hardcode đã được chạy, Web production build PASS.

---

## 8. CỔNG KIỂM CHỨNG CUỐI ĐỢT (TRƯỚC KHI MERGE `main`)

- [x] **Backend:** `./mvnw.cmd -f <service>/pom.xml package` PASS cho cả 8 module; 73 test: Identity 27, Payment 8, Catalog 21, Communication 5, Job 3, Order 3, Trust 4, Gateway 2; 0 failure/error/skipped. Bao gồm TTL/attempt/owner/PKCE/JWK, proof ngân hàng, attachment riêng tư, transaction rollback, ACK HTTP 200/201 và immutable STOMP DISCONNECT.
- [x] **Web:** 86 test PASS bằng Node runner hiện hành; lint 0 error (3 warning script cũ), typecheck PASS, production Next.js build PASS. Không dựa vào các file test không có trong repo.
- [x] **Android:** lint/typecheck PASS; toàn bộ Jest **81 suite, 365 test PASS**, 0 failure; gồm Google, PushToken, BankVerificationCard và PrivateAttachments.
- [x] **i18n:** 0 lỗi integrity và 0 chuỗi tiếng Việt hardcode trên các đường UI/API/helper được kiểm (trừ tên ngôn ngữ); public info có đủ 12 trang vi/en và kiểm chính sách 72h/24h.
- [x] **DB:** Fresh schema đủ 6 PostgreSQL DB; 11 migration của Identity/Order/Catalog/Payment/Trust chạy lặp 2 lần trên PostgreSQL thật, không lỗi; Mongo indexes khởi tạo trong replica set cô lập.
- [x] **Deploy config:** Oracle Compose standard và low-memory đều `config --quiet` PASS bằng placeholder; migration hook CD chạy đủ 5 thư mục service; chưa chạy CD thật.
- [x] **Gateway/STOMP:** Toàn bộ `node scripts/verify-fullstack-plan.mjs` **PASS**: Unicode/category/provider search; FAQ/wishlist/slot/moderation; tích hợp thiếu cấu hình trả 503; proof tổng hợp/payout-cancel/ledger; tệp Report/Order/Sanction; Proposal ownership; FCM registry/late logout; notification REPORT/PAYOUT/SANCTION, user STOMP và ACK 201. Chỉ dùng stack `wg-plan-check-*`, không dữ liệu live.
- [ ] **Tích hợp thật:** SMTP, Google sandbox/Web/Android, ngân hàng, payment gateway, R2 và Firebase/device chưa nghiệm thu vì chưa có cấu hình; theo phạm vi người dùng đã xác nhận.
- [ ] **Sau merge `main`:** Xác nhận GitHub Actions CD xanh trên revision đã merge, kiểm VPS và bật `JOB_PROPOSAL_ACCEPT_ENABLED` / `TRUST_DECISION_EXECUTION_ENABLED` khi sẵn sàng. Chưa merge/deploy hay thay cờ production trong đợt này.

## 9. OPTIONAL BACKLOG ĐÃ YÊU CẦU VÀ PHẦN NGOÀI V1

- [x] **Auth source/config:** Đổi mật khẩu; quên/reset mật khẩu OTP email; xác thực email OTP; Google Login PKCE/Web BFF/Android callback; migration, giới hạn gửi/nhập, mã hóa outbox và thu hồi refresh session. Xem [cấu hình tích hợp](FIX-FE-INTEGRATIONS.md).
- [ ] **Auth đối tác:** Gửi/nhận SMTP và đăng nhập Google thật trên sandbox/domain/thiết bị chưa nghiệm thu.
- [x] **Catalog:** Admin moderation có version/reason/audit; SUPER_ADMIN chỉ đọc; FAQ DB owner-only; wishlist theo user/phân trang; khóa/mở slot tương lai chưa giữ/đặt; sort/filter/count phía server, migration và test quyền.
- [x] **Tệp và registry source/config:** Upload private cho hủy đơn, Report, Sanction Appeal ở cả hai client; chữ ký tải kèm JWT; FCM registry TTL/session/rotation/revoke; Android consent và cấu hình native Firebase mặc định tắt; migration và test quyền.
- [ ] **R2/FCM thật:** R2 trên hạ tầng và token/permission/rotation/logout trên thiết bị Firebase chưa nghiệm thu.
- [x] **Wallet ledger:** `GET /payment/wallet/ledger` phân trang tài khoản USER_AVAILABLE hiện tại; kiểm owner và giới hạn trang.

**PLANNED ngoài v1, không triển khai:** Logistics/Live Tracking/Driver App, Admin Android, đấu thầu Job ONSITE, APPOINTMENT/HOURLY/PROJECT, milestone nhiều đợt, gửi push FCM/APNs từ server. Auth Google và registry FCM được thực hiện ở optional backlog theo yêu cầu người dùng, không đồng nghĩa đã triển khai các mục ngoài v1 này.

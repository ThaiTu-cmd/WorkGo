# Hoàn thiện FIX-FE-FULLSTACK-PLAN

Cập nhật 14/12/2026 (Asia/Saigon), nhánh `codex/complete-fe-fullstack-plan`, base `6272775e`. Các thay đổi đang nằm trong working tree; chưa commit/push/merge/deploy.

## Kết quả triển khai

Đã xử lý các phần source còn thiếu trong lần audit sau pull:

| Mục | Thay đổi hoàn thành |
|---|---|
| 2.2 — Finance | Giữ đúng topUpId/amount khi tiếp tục giao dịch; form xác minh beneficiary hai client gọi adapter backend; proof ký ràng buộc tài khoản; giữ ID khi retry; payout/debt/gateway dùng API và hạn mức hiện hành. |
| 4.4 — Job draft | Web/Android upload tệp vào draft trước khi báo lưu xong; retry giữ command và draft ID, kiểm READY receipt, chỉ publish khi người dùng chọn đăng. |
| 5.1 — Catalog search | Lọc và count trước phân trang trong DB; keyword tiếng Việt có/không dấu và NFD, danh mục cha/con, tên Provider hai thứ tự tên, giá/rating/delivery/verified/sort; hai client lấy từng trang 12 kết quả. |
| 5.2 — Notifications | Trang chi tiết đúng ID cho Proposal/Report/Payout/Sanction; owner APIs; enum reference đầy đủ; Identity/Payment notification outbox có lease/retry/ACK và metrics; Trust phát report status qua outbox hiện có. |
| 5.4 — i18n | Chuỗi UI/Admin/auth/payment/jobs/trust/public pages, metadata, lỗi API và helper đã chuyển sang vi/en; AST guard trên UI/API/hooks/utils, kiểm key/placeholder/mojibake và nội dung public pages. |
| 9 — Auth | OTP email reset/verify với TTL, rate/attempt limit, mã hóa delivery outbox; reset/change thu hồi refresh session và tăng authorizationVersion; Google PKCE/state/nonce/JWK và ticket một lần; BFF HttpOnly refresh và Android callback; không tự gộp tài khoản theo email. |
| 9 — Catalog | FAQ DB owner-only; wishlist riêng user/phân trang; moderation version/reason/audit (ADMIN ghi, SUPER_ADMIN chỉ đọc); khóa/mở slot tương lai chưa giữ/đặt; hidden service bị chặn khi tạo/preview Order. |
| 9 — Attachments/FCM | Private attachments cho hủy đơn/Report/Sanction Appeal cả hai client; MIME/magic/hash/quota/owner/chữ ký/JWT; FCM token registry theo phiên, TTL 30 ngày, consent/rotation/revoke Android, mặc định tắt. |
| Infra/CI | Migration fresh+upgrade và 11 script idempotent; CD áp dụng migration đủ 5 service; Compose local/Oracle có cấu hình đối tác; CI chạy đủ backend, Node verification/i18n/guard và Android; bộ dựng stack fixture cô lập. |

Các API và form mới không nhận proof do giao diện tự tạo; khi thiếu cấu hình SMTP/Google/ngân hàng thì trả lỗi unavailable thay vì báo thành công.

## Lỗi phát hiện thêm trong nghiệm thu

- FAQ đã public ở Gateway nhưng chưa public trong Catalog SecurityConfig: đã bổ sung whitelist GET chính xác.
- Spring phát DISCONNECT với header bất biến trong lúc đóng transport: interceptor hiện bỏ qua trước khi sửa header; có regression test.
- Communication trả HTTP 201 khi tạo notification mới và 200 khi replay: cả hai outbox worker hiện chấp nhận 200/201, vẫn kiểm receipt khớp recipient/type/reference/ID trước khi ACK. Test ACK sai/malformed giữ lease để retry.
- Đã bỏ thông tin Provider/KYC fallback gắn cứng với hai UUID demo; chỉ hiển thị dữ liệu xác minh thật từ Identity.

## Kiểm chứng

| Kiểm tra | Kết quả |
|---|---|
| Maven package/test 8 module | **PASS: 73 test, 0 failure/error/skipped** — Identity 27, Payment 8, Catalog 21, Communication 5, Job 3, Order 3, Trust 4, Gateway 2. |
| Web Node verification | **PASS: 86 test**; runner quét toàn bộ verification không phải E2E. |
| Web lint/typecheck/build | **PASS**; lint còn 3 warning ở script cũ. Next.js production build hoàn tất. |
| Android lint/typecheck | **PASS**. |
| Android Jest tổng hợp cuối | **PASS: 81 suite, 365 test**, 0 failure. |
| I18n integrity + UI guard | **PASS: 0 lỗi**, cả thông báo API và enum labels; chỉ cho phép tên ngôn ngữ bản địa. |
| PostgreSQL | **PASS** fresh schema 6 DB; 11 migration replay 2 lần; backend `ddl-auto: validate` khởi động được. |
| Mongo | Replica set và indexes khởi tạo được; token registry được kiểm bằng API và DB fixture. |
| Oracle Compose | **PASS** standard và low-memory bằng placeholder, không in secret. |
| Gateway/STOMP E2E | **PASS toàn bộ script**, gồm REPORT/PAYOUT/SANCTION REST, SANCTION realtime, ACK HTTP 201, private files ba service, quyền/version, Proposal, registry token và payout cancel hoàn tiền một lần. |
| Git diff whitespace | **PASS**; đã chuẩn hóa line ending các file thay đổi. |

Kết quả chi tiết local nằm ở `.superpowers/audit-6272775e/`; SQL replay ở `.superpowers/plan-check/migration-replay.log`. Hướng dẫn tái chạy ở [FIX-FE-INTEGRATIONS.md](FIX-FE-INTEGRATIONS.md), dùng [prepare-plan-stack.mjs](../scripts/prepare-plan-stack.mjs) và [verify-fullstack-plan.mjs](../scripts/verify-fullstack-plan.mjs). Script chỉ cho phép stack có nhãn `workgo-plan-check`, tên `wg-plan-check-*` và Gateway loopback 39188. Không dùng dữ liệu live; số dư, tài khoản và proof ngân hàng trong test đều là fixture tổng hợp.

## Chưa nghiệm thu và giới hạn

Theo xác nhận của người dùng, **chưa có dịch vụ đối tác**: SMTP OTP, Google OAuth sandbox, nguồn xác minh ngân hàng, cổng thanh toán thật, Firebase/device và R2 thật còn mở. Code/config/test ở các ranh giới này đã triển khai; không lấy mock hoặc unit test làm chứng nhận tích hợp thật. Chưa merge main, chạy CD/VPS hay bật production gates. Các mục PLANNED ngoài v1 vẫn giữ nguyên phạm vi.

So sánh npm audit Android trước/sau: **cùng 44 cảnh báo** (36 moderate, 7 high, 1 critical), **không thêm finding** do hai thư viện Expo mới. Critical hiện có là `cross-spawn` trong công cụ Node/Windows; nâng cấp dependency sẵn có cần được xử lý riêng, không áp dụng `npm audit fix --force` làm thay đổi Expo major trong đợt hoàn thiện này. Các warning React `act()` trong một số test cũ không đồng nghĩa test fail.

Giới hạn giữ nguyên của v1: danh sách escrow lấy các đơn gần đây theo thiết kế hiện có; projection/search provider IDs cần nâng cấp khi quy mô directory tiến gần giới hạn truy vấn; gửi push FCM/APNs từ server chưa thuộc v1.

Stack nghiệm thu đã ngừng phục vụ sau kiểm thử; xác nhận Gateway 39188 không còn truy cập được và Docker WSL ở trạng thái Stopped. Giữ nguyên DB/volume fixture để tra cứu; không xóa volume hoặc chạy lệnh shutdown/terminate WSL.

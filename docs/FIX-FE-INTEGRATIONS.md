# Cấu hình và nghiệm thu tích hợp WorkGo

Ngày cập nhật: 14/12/2026. Người dùng đã xác nhận chưa có dịch vụ đối tác; yêu cầu hoàn thiện code/config và để tích hợp thật ở trạng thái chưa nghiệm thu. Các cấu hình sau mặc định tắt hoặc để trống. Không đưa secret vào Git/chat.

## Email OTP và Google Login

Khai báo các biến trong `deploy/oracle/env.oracle.example`, truyền qua secret triển khai `ENV_SECRETS_B64` hiện có. Compose local và Oracle đều chuyển chúng vào Identity.

- Email: `AUTH_EMAIL_ENABLED`, `AUTH_EMAIL_SECRET` (ít nhất 32 ký tự ngẫu nhiên), `AUTH_EMAIL_FROM`, `MAIL_HOST`, `MAIL_PORT` (587 mặc định), `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_SMTP_AUTH`. SMTP yêu cầu STARTTLS. Mã OTP có TTL 5 phút, tối đa 5 lần nhập sai; gửi lại sau 60 giây, tối đa 6 yêu cầu/giờ/tài khoản và 300 yêu cầu/giờ toàn hệ thống. Nội dung mã chờ gửi được mã hóa; DB chỉ lưu hash để xác nhận. Reset mật khẩu thu hồi tất cả refresh session và tăng phiên bản phân quyền. Địa chỉ không tồn tại vẫn nhận receipt có cùng cấu trúc khi dịch vụ được bật.
- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` chỉ ở backend, `GOOGLE_REDIRECT_URI=https://<domain>/api/v1/identity/auth/google/callback`, `AUTH_WEB_ORIGIN=https://<domain>` (không có đường dẫn/dấu slash cuối). Backend kiểm chữ ký JWK, issuer/audience, nonce, verified email; flow 5 phút và ticket một lần trong 60 giây, ràng buộc PKCE của từng client. Không tự liên kết tài khoản đã tồn tại theo email. Callback Android là `workgo://auth/google-callback`; Web dùng callback cùng origin và refresh cookie HttpOnly của BFF.
- Mật khẩu mới: tối thiểu 8 ký tự, tối đa 72 byte UTF-8 theo giới hạn BCrypt; không sửa nội dung mật khẩu bằng HTML sanitizer.

Chưa nghiệm thu: gửi/nhận email thật, tài khoản Google sandbox, redirect trên domain triển khai và trên bản Android ký thực tế.

## Xác minh tài khoản ngân hàng

Payment dùng `PAYOUT_MERCHANT`, `PAYOUT_VERIFICATION_SECRET` (ít nhất 32 ký tự), `PAYOUT_BENEFICIARY_VERIFY_URL` (HTTPS), `PAYOUT_BENEFICIARY_VERIFY_API_KEY`. Web/Android gửi thông tin tài khoản đến WorkGo; client không tự tạo bằng chứng xác minh.

Adapter nhận POST JSON có các trường `userId`, `beneficiaryId`, `merchant`, `bankCode`, `accountNumber`, `accountName`, với `Authorization: Bearer <API_KEY>`. Trả HTTP 200 với object phẳng, giá trị chuỗi:

```json
{
  "kind": "BENEFICIARY",
  "status": "VERIFIED",
  "merchant": "<merchant>",
  "userId": "<UUID>",
  "beneficiaryId": "<UUID>",
  "bankCode": "<bank>",
  "accountNumber": "<account>",
  "accountName": "<name>",
  "expiresAt": "<ISO-8601 tương lai>",
  "signature": "<HMAC-SHA512 dạng hex>"
}
```

Chữ ký tính trên JSON UTF-8 của các trường còn lại (bỏ `signature`), sắp xếp tên trường tăng dần như Java `TreeMap`, không thêm khoảng trắng. Proof phải khớp user, ID, merchant và toàn bộ thông tin tài khoản. Tối đa 6 lần xác minh mới/giờ/user; retry giữ nguyên ID. Thiếu cấu hình hoặc adapter không đáp ứng trả 503, không công nhận tài khoản đã xác minh.

Chưa nghiệm thu: adapter/ngân hàng thật, nguồn chứng minh chính chủ và payout/payment gateway thật. Test tích hợp local chỉ dùng proof ký bằng secret tổng hợp và số dư fixture trong DB cô lập.

## Tệp riêng tư và token FCM

Tệp hủy đơn, Report và Sanction Appeal dùng storage riêng tư hiện có của Order/Trust/Identity, gồm kiểm magic byte, MIME, dung lượng, checksum, quota và chủ hồ sơ. URL tải có chữ ký hết hạn sau 5 phút và vẫn kiểm JWT/quyền, trả `Cache-Control: no-store`. Không dùng profile-media public cho chứng cứ.

Android: `EXPO_PUBLIC_ENABLE_FCM=false` mặc định. Khi có Firebase, cung cấp đường dẫn file bí mật bằng `GOOGLE_SERVICES_JSON`, bật cờ và build native lại. Người dùng chủ động cấp quyền trong Settings; lấy native device token, không dùng Expo push token. Server lưu đăng ký tối đa 10 thiết bị/user, TTL 30 ngày; xoay token và logout gắn với phiên hiện tại, logout muộn của tài khoản cũ không xóa đăng ký tài khoản mới. Chưa nghiệm thu quyền/token rotation/logout trên thiết bị Firebase thật. Gửi push FCM/APNs từ server nằm ngoài v1 theo kế hoạch.

Chưa nghiệm thu R2 thật; upload/download local đã được kiểm qua Gateway bằng file fixture, cùng các test đơn vị storage và quyền.

## Tái chạy kiểm thử cô lập

Chạy từ root repo, cần Docker Desktop, Java 21, Node và các image `workgo-<service>:latest`. Cài dependency Web/Android trước. Build jar cho từng service bằng `./mvnw.cmd -f <service>/pom.xml package`; repo không có root pom. Không chạy package đè jar đang được mount trong container nghiệm thu: dừng container đó trước rồi start lại.

```powershell
node scripts/prepare-plan-stack.mjs --prepare
docker compose --project-directory . -f .superpowers/plan-check/source.yml config --format json | Set-Content .superpowers/plan-check/resolved.json
node scripts/prepare-plan-stack.mjs
docker compose -f .superpowers/plan-check/compose.yml up -d
# Đợi tất cả backend/Gateway healthy, rồi:
node scripts/verify-fullstack-plan.mjs
# Giữ DB và volume để tra cứu kết quả:
docker compose -f .superpowers/plan-check/compose.yml stop
```

Script dùng duy nhất Gateway loopback cổng 39188, container/network/volume `wg-plan-check-*` và kiểm nhãn Compose `workgo-plan-check` trước khi ghi fixture. File cấu hình/credential tổng hợp nằm trong `.superpowers/plan-check`, không dùng cho production. Không chạy trên dữ liệu live. Script kiểm tìm kiếm Unicode/category/provider, FAQ/wishlist/slot/moderation, fail-closed của tích hợp chưa cấu hình, payout/cancel, các tệp riêng tư, Proposal detail, FCM registry, notification REST/STOMP và ACK outbox.

Bộ kiểm thường xuyên: `npm --prefix website-frontend test`, `node scripts/check-i18n-integrity.mjs`, `node scripts/check-ui-copy.mjs`, lint/typecheck/build Web, lint/typecheck/Jest Android và Maven test theo từng service. CI đã gọi các kiểm tra này. Các bước merge/main, CD trên VPS và bật hai production gate vẫn cần triển khai thật; không thực hiện tự động trong đợt sửa source này.

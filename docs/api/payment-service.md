# API Documentation — Payment Service (`payment-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `payment-service` |
| **Port mặc định** | `8084` |
| **Context Path** | `/payment` |
| **Direct Base URL** | `http://localhost:8084/payment` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/payment` |
| **Database** | PostgreSQL (`payment_db`, port `5436`) |
| **Tổng số endpoints** | **55** (42 FE-facing + 13 Internal/Operations) trên 19 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/payment/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/payment`. Prefix `/api/v1` + context `/payment`; Gateway `StripPrefix=2`.

## A.1. AdminAuditLogController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminAuditLogController.java`

### `GET` `/api/v1/payment/admin/audit-logs`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.searchLogs`
- **Quyền / Auth**: `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `actorId` (kiểu `UUID`, tùy chọn)
- `action` (kiểu `String`, tùy chọn)
- `targetType` (kiểu `String`, tùy chọn)
- `targetId` (kiểu `String`, tùy chọn)
- `from` (kiểu `Instant`, tùy chọn)
- `to` (kiểu `Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<AdminActionLogResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<AdminActionLogResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `adminActionLogId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `action` | `String` | string |  | |
| `targetType` | `String` | string |  | |
| `targetId` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `beforeState` | `String` | string |  | |
| `afterState` | `String` | string |  | |
| `correlationId` | `String` | string |  | |
| `source` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/AdminActionLogResponse.java`

---

### `GET` `/api/v1/payment/admin/audit-logs/export`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.exportLogs`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `actorId` (kiểu `UUID`, tùy chọn)
- `action` (kiểu `String`, tùy chọn)
- `targetType` (kiểu `String`, tùy chọn)
- `targetId` (kiểu `String`, tùy chọn)
- `from` (kiểu `Instant`, bắt buộc)
- `to` (kiểu `Instant`, bắt buộc)
- `cursor` (kiểu `int`, tùy chọn, default `0`)
- `limit` (kiểu `int`, tùy chọn, default `1000`)

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

## A.2. AdminEscrowController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminEscrowController.java`

### `GET` `/api/v1/payment/admin/escrows`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminEscrowController.java` — `AdminEscrowController.list`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<EscrowAccountResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<EscrowAccountResponse>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `adjustmentId` | `UUID` | string (UUID) |  | |
| `adjustmentTransactionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `paymentId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `heldAmount` | `BigDecimal` | number |  | |
| `platformFeeAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `releasedAmount` | `BigDecimal` | number |  | |
| `refundedAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `EscrowStatus` | string (enum) | `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN` | |
| `fundingSource` | `EscrowFundingSource` | string (enum) | `GATEWAY`, `WALLET` | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `heldAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `releasedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `refundedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `transactions` | `List<EscrowTransactionResponse>` | array |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowAccountResponse.java`


**Nested type `EscrowStatus`:**

Response chứa **enum `EscrowStatus`**; giá trị JSON: `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowStatus.java`.


**Nested type `EscrowFundingSource`:**

Response chứa **enum `EscrowFundingSource`**; giá trị JSON: `GATEWAY`, `WALLET`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowFundingSource.java`.


**Nested type `EscrowTransactionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowTransactionId` | `UUID` | string (UUID) |  | |
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `txnType` | `EscrowTxnType` | string (enum) | `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST` | |
| `amount` | `BigDecimal` | number |  | |
| `balanceAfter` | `BigDecimal` | number |  | |
| `triggeredBy` | `TriggeredBy` | string (enum) | `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN` | |
| `actorId` | `UUID` | string (UUID) |  | |
| `reasonCode` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowTransactionResponse.java`


**Nested type `EscrowTxnType`:**

Response chứa **enum `EscrowTxnType`**; giá trị JSON: `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowTxnType.java`.


**Nested type `TriggeredBy`:**

Response chứa **enum `TriggeredBy`**; giá trị JSON: `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TriggeredBy.java`.

---

## A.3. AdminFeeAssessmentController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminFeeAssessmentController.java`

### `GET` `/api/v1/payment/admin/fee-assessments`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminFeeAssessmentController.java` — `AdminFeeAssessmentController.getByStatus`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `FeeAssessmentStatus`, tùy chọn, default `OUTSTANDING`)

**Request Body**: không có.

**Response**: `ApiResponse<List<FeeAssessmentResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<FeeAssessmentResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `feeAssessmentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `feeType` | `FeeType` | string (enum) | `SUCCESS`, `CANCELLATION` | |
| `chargedParty` | `FeeChargedParty` | string (enum) | `NONE`, `CLIENT`, `PROVIDER` | |
| `chargedUserId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `baseAmount` | `Long` | number (integer) |  | |
| `amount` | `Long` | number (integer) |  | |
| `collectedAmount` | `Long` | number (integer) |  | |
| `outstandingAmount` | `Long` | number (integer) |  | |
| `status` | `FeeAssessmentStatus` | string (enum) | `WAIVED`, `COLLECTED`, `OUTSTANDING` | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/FeeAssessmentResponse.java`


**Nested type `FeeType`:**

Response chứa **enum `FeeType`**; giá trị JSON: `SUCCESS`, `CANCELLATION`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeType.java`.


**Nested type `FeeChargedParty`:**

Response chứa **enum `FeeChargedParty`**; giá trị JSON: `NONE`, `CLIENT`, `PROVIDER`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeChargedParty.java`.


**Nested type `FeeAssessmentStatus`:**

Response chứa **enum `FeeAssessmentStatus`**; giá trị JSON: `WAIVED`, `COLLECTED`, `OUTSTANDING`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeAssessmentStatus.java`.

---

## A.4. AdminFeePolicyController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminFeePolicyController.java`

### `POST` `/api/v1/payment/admin/fee-policies`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminFeePolicyController.java` — `AdminFeePolicyController.createVersion`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`FeePolicyCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `successFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `BigDecimal` | number |  | |
| `effectiveFrom` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/FeePolicyCreationRequest.java`

**Response**: `ApiResponse<FeePolicyResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `FeePolicyResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `Integer` | number (integer) |  | |
| `successFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `Long` | number (integer) |  | |
| `effectiveFrom` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/FeePolicyResponse.java`

---

### `GET` `/api/v1/payment/admin/fee-policies`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminFeePolicyController.java` — `AdminFeePolicyController.getVersions`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<FeePolicyResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<FeePolicyResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `Integer` | number (integer) |  | |
| `successFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `Long` | number (integer) |  | |
| `effectiveFrom` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/FeePolicyResponse.java`

---

## A.5. AdminPayoutController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java`

### `GET` `/api/v1/payment/admin/payouts`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java` — `AdminPayoutController.getByStatus`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `PayoutStatus`, tùy chọn, default `REQUESTED`)

**Request Body**: không có.

**Response**: `ApiResponse<List<PayoutResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PayoutResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `POST` `/api/v1/payment/admin/payouts/{payoutId}/processing`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java` — `AdminPayoutController.markProcessing`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body** (`PayoutActionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `externalReference` | `String` | string |  | |
| `sourceEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutActionRequest.java`

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `POST` `/api/v1/payment/admin/payouts/{payoutId}/paid`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java` — `AdminPayoutController.markPaid`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body** (`PayoutActionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `externalReference` | `String` | string |  | |
| `sourceEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutActionRequest.java`

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `POST` `/api/v1/payment/admin/payouts/{payoutId}/failed`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java` — `AdminPayoutController.markFailed`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body** (`PayoutActionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `externalReference` | `String` | string |  | |
| `sourceEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutActionRequest.java`

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `POST` `/api/v1/payment/admin/payouts/{payoutId}/unknown`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminPayoutController.java` — `AdminPayoutController.markUnknown`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body** (`PayoutActionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `externalReference` | `String` | string |  | |
| `sourceEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutActionRequest.java`

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

## A.6. AdminReconciliationController
Source: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminReconciliationController.java`

### `GET` `/api/v1/payment/admin/reconciliation`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminReconciliationController.java` — `AdminReconciliationController.getCases`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<ReconciliationCase>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<ReconciliationCase>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `caseType` | `String` | string |  | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `code` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `committedSteps` | `List<String>` | array |  | |
| `pendingStep` | `String` | string |  | |
| `ledgerTransactionId` | `UUID` | string (UUID) |  | |
| `since` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/ReconciliationCase.java`

---

### `POST` `/api/v1/payment/admin/reconciliation/top-ups/{topUpId}/resolve`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminReconciliationController.java` — `AdminReconciliationController.resolveTopUp`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `topUpId` (`UUID`)
- **Query params**: không

**Request Body** (`TopUpResolveRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `result` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `externalReference` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `sourceEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/TopUpResolveRequest.java`


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

**Response**: `ApiResponse<TopUpResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TopUpResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

### `POST` `/api/v1/payment/admin/reconciliation/orders/{orderId}/retry-order-sync`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/admin/AdminReconciliationController.java` — `AdminReconciliationController.retryOrderSync`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`ReconciliationActionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/ReconciliationActionRequest.java`

**Response**: `ApiResponse<ReconciliationCase>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ReconciliationCase`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `caseType` | `String` | string |  | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `code` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `committedSteps` | `List<String>` | array |  | |
| `pendingStep` | `String` | string |  | |
| `ledgerTransactionId` | `UUID` | string (UUID) |  | |
| `since` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/ReconciliationCase.java`

---

## A.7. BeneficiaryController
Source: `payment-service/src/main/java/com/workgo/payment/controller/BeneficiaryController.java`

### `GET` `/api/v1/payment/wallet/beneficiaries`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/BeneficiaryController.java` — `BeneficiaryController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<VerifiedBeneficiary>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<VerifiedBeneficiary>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/entity/VerifiedBeneficiary.java`

---

### `POST` `/api/v1/payment/wallet/beneficiaries`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/BeneficiaryController.java` — `BeneficiaryController.verified`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`PayoutCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `BigDecimal` | number |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `java.util.UUID` | string (UUID) |  | |
| `beneficiaryEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutCreationRequest.java`

**Response**: `ApiResponse<VerifiedBeneficiary>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `VerifiedBeneficiary`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/entity/VerifiedBeneficiary.java`

---

## A.8. CashDecisionController
Source: `payment-service/src/main/java/com/workgo/payment/controller/CashDecisionController.java`

### `POST` `/api/v1/payment/wallet/cash-returns/{id}/confirm`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/CashDecisionController.java` — `CashDecisionController.confirm`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Return`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `BigDecimal` | number |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/controller/CashDecisionController.java`

**Response**: `CashDecisionReceipt` trực tiếp (KHÔNG bọc `ApiResponse`). Field JSON:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `payloadHash` | `String` | string |  | |
| `feeAssessmentId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `orderAmount` | `long` | number (integer) |  | |
| `feeAmount` | `long` | number (integer) |  | |
| `cashReturnDue` | `long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `status` | `String` | string |  | |
| `returnConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `returnConfirmedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/entity/CashDecisionReceipt.java`

---

### `GET` `/api/v1/payment/wallet/cash-returns/{orderId}`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/CashDecisionController.java` — `CashDecisionController.receipt`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `CashDecisionReceipt` trực tiếp (KHÔNG bọc `ApiResponse`). Field JSON:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `payloadHash` | `String` | string |  | |
| `feeAssessmentId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `orderAmount` | `long` | number (integer) |  | |
| `feeAmount` | `long` | number (integer) |  | |
| `cashReturnDue` | `long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `status` | `String` | string |  | |
| `returnConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `returnConfirmedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/entity/CashDecisionReceipt.java`

---

## A.9. DevPaymentController
Source: `payment-service/src/main/java/com/workgo/payment/controller/DevPaymentController.java`

### `GET, POST` `/api/v1/payment/dev/payments/{paymentCode}/success`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/DevPaymentController.java` — `DevPaymentController.success`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `paymentCode` (`String`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PaymentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PaymentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentId` | `UUID` | string (UUID) |  | |
| `paymentCode` | `String` | string |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `payerId` | `UUID` | string (UUID) |  | |
| `purpose` | `PaymentPurpose` | string (enum) | `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA` | |
| `amount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `PaymentStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `paidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PaymentResponse.java`


**Nested type `PaymentPurpose`:**

Response chứa **enum `PaymentPurpose`**; giá trị JSON: `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentPurpose.java`.


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentStatus.java`.

---

### `GET, POST` `/api/v1/payment/dev/payments/{paymentCode}/fail`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/DevPaymentController.java` — `DevPaymentController.fail`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `paymentCode` (`String`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PaymentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PaymentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentId` | `UUID` | string (UUID) |  | |
| `paymentCode` | `String` | string |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `payerId` | `UUID` | string (UUID) |  | |
| `purpose` | `PaymentPurpose` | string (enum) | `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA` | |
| `amount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `PaymentStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `paidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PaymentResponse.java`


**Nested type `PaymentPurpose`:**

Response chứa **enum `PaymentPurpose`**; giá trị JSON: `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentPurpose.java`.


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentStatus.java`.

---

### `GET, POST` `/api/v1/payment/dev/payments/top-ups/{topUpCode}/success`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/DevPaymentController.java` — `DevPaymentController.topUpSuccess`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `topUpCode` (`String`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<TopUpResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TopUpResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

### `GET, POST` `/api/v1/payment/dev/payments/top-ups/{topUpCode}/fail`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/DevPaymentController.java` — `DevPaymentController.topUpFail`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `topUpCode` (`String`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<TopUpResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TopUpResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

## A.10. EscrowController
Source: `payment-service/src/main/java/com/workgo/payment/controller/EscrowController.java`

### `GET` `/api/v1/payment/escrows/orders/{orderId}`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/EscrowController.java` — `EscrowController.getEscrowOfOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<EscrowAccountResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `EscrowAccountResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `adjustmentId` | `UUID` | string (UUID) |  | |
| `adjustmentTransactionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `paymentId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `heldAmount` | `BigDecimal` | number |  | |
| `platformFeeAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `releasedAmount` | `BigDecimal` | number |  | |
| `refundedAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `EscrowStatus` | string (enum) | `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN` | |
| `fundingSource` | `EscrowFundingSource` | string (enum) | `GATEWAY`, `WALLET` | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `heldAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `releasedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `refundedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `transactions` | `List<EscrowTransactionResponse>` | array |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowAccountResponse.java`


**Nested type `EscrowStatus`:**

Response chứa **enum `EscrowStatus`**; giá trị JSON: `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowStatus.java`.


**Nested type `EscrowFundingSource`:**

Response chứa **enum `EscrowFundingSource`**; giá trị JSON: `GATEWAY`, `WALLET`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowFundingSource.java`.


**Nested type `EscrowTransactionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowTransactionId` | `UUID` | string (UUID) |  | |
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `txnType` | `EscrowTxnType` | string (enum) | `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST` | |
| `amount` | `BigDecimal` | number |  | |
| `balanceAfter` | `BigDecimal` | number |  | |
| `triggeredBy` | `TriggeredBy` | string (enum) | `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN` | |
| `actorId` | `UUID` | string (UUID) |  | |
| `reasonCode` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowTransactionResponse.java`


**Nested type `EscrowTxnType`:**

Response chứa **enum `EscrowTxnType`**; giá trị JSON: `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowTxnType.java`.


**Nested type `TriggeredBy`:**

Response chứa **enum `TriggeredBy`**; giá trị JSON: `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TriggeredBy.java`.

---

## A.11. FeePolicyController
Source: `payment-service/src/main/java/com/workgo/payment/controller/FeePolicyController.java`

### `GET` `/api/v1/payment/fee-policies/current`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/FeePolicyController.java` — `FeePolicyController.getCurrent`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<FeePolicyResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `FeePolicyResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `Integer` | number (integer) |  | |
| `successFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `Long` | number (integer) |  | |
| `effectiveFrom` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/FeePolicyResponse.java`

---

## A.12. GatewayCallbackController
Source: `payment-service/src/main/java/com/workgo/payment/controller/GatewayCallbackController.java`

### `GET` `/api/v1/payment/gateway/vnpay/ipn`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/GatewayCallbackController.java` — `GatewayCallbackController.vnpayIpn`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `params` (kiểu `Map<String, String>`, bắt buộc)

**Request Body**: không có.

**Response**: `VnPayIpnResponse` trực tiếp (KHÔNG bọc `ApiResponse`). Field JSON:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `RspCode` | `String` | string |  | |
| `Message` | `String` | string |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/gateway/VnPayIpnResponse.java`

---

### `GET` `/api/v1/payment/gateway/vnpay/return`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/GatewayCallbackController.java` — `GatewayCallbackController.vnpayReturn`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `params` (kiểu `Map<String, String>`, bắt buộc)

**Request Body**: không có.

**Response**: không có body payload (`Void`); kiểm tra HTTP status. Field JSON không áp dụng.

---

### `POST` `/api/v1/payment/gateway/momo/ipn`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/GatewayCallbackController.java` — `GatewayCallbackController.momoIpn`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`Map<String, Object>`, bắt buộc; MoMo IPN JSON; mọi value convert `String`, `null` giữ `null`; **HMAC-SHA256 `signature`** ký raw signature MoMo; cần key server `accessKey`, không nằm trong body):

Field body theo `MoMoGatewayClient.verifyCallback`:
- Bắt buộc cho chữ ký: `amount`, `extraData`, `message`, `orderId`, `orderInfo`, `orderType`, `partnerCode`, `payType`, `requestId`, `responseTime`, `resultCode`, `transId`, `signature`.
- Ràng buộc business: `partnerCode` khớp server `partnerCode`; `orderId` khớp `requestId`; nếu có `currency` phải `VND`.
- `resultCode` (`String`) `0` = success; `transId` gateway transaction id; `orderId` = paymentCode; `amount` số dương convert `BigDecimal`; `message` failure message.
- Các field khác tùy chọn với verification service hiện tại nhưng MoMo có thể gửi; `extraData`, `orderInfo`, `orderType`, `payType`, `responseTime`, `requestId`, `transId`, `resultCode`, `partnerCode`, `orderId`, `amount`, `message`.

**Response**: không có body payload (`Void`); kiểm tra HTTP status. Field JSON không áp dụng.

---

### `GET` `/api/v1/payment/gateway/momo/return`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/GatewayCallbackController.java` — `GatewayCallbackController.momoReturn`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `params` (kiểu `Map<String, String>`, bắt buộc)

**Request Body**: không có.

**Response**: không có body payload (`Void`); kiểm tra HTTP status. Field JSON không áp dụng.

---

## A.13. PaymentController
Source: `payment-service/src/main/java/com/workgo/payment/controller/PaymentController.java`

### `POST` `/api/v1/payment/payments`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/PaymentController.java` — `PaymentController.createPayment`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`PaymentCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PaymentCreationRequest.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.

**Response**: `ApiResponse<PaymentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PaymentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentId` | `UUID` | string (UUID) |  | |
| `paymentCode` | `String` | string |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `payerId` | `UUID` | string (UUID) |  | |
| `purpose` | `PaymentPurpose` | string (enum) | `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA` | |
| `amount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `PaymentStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `paidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PaymentResponse.java`


**Nested type `PaymentPurpose`:**

Response chứa **enum `PaymentPurpose`**; giá trị JSON: `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentPurpose.java`.


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentStatus.java`.

---

### `GET` `/api/v1/payment/payments/{paymentId}`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/PaymentController.java` — `PaymentController.getPayment`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `paymentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PaymentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PaymentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentId` | `UUID` | string (UUID) |  | |
| `paymentCode` | `String` | string |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `payerId` | `UUID` | string (UUID) |  | |
| `purpose` | `PaymentPurpose` | string (enum) | `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA` | |
| `amount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `PaymentStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `paidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PaymentResponse.java`


**Nested type `PaymentPurpose`:**

Response chứa **enum `PaymentPurpose`**; giá trị JSON: `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentPurpose.java`.


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentStatus.java`.

---

### `GET` `/api/v1/payment/payments`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/PaymentController.java` — `PaymentController.getPaymentsOfOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `orderId` (kiểu `UUID`, bắt buộc)

**Request Body**: không có.

**Response**: `ApiResponse<List<PaymentResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PaymentResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentId` | `UUID` | string (UUID) |  | |
| `paymentCode` | `String` | string |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `payerId` | `UUID` | string (UUID) |  | |
| `purpose` | `PaymentPurpose` | string (enum) | `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA` | |
| `amount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `PaymentStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `paidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PaymentResponse.java`


**Nested type `PaymentPurpose`:**

Response chứa **enum `PaymentPurpose`**; giá trị JSON: `FULL`, `DEPOSIT`, `BALANCE`, `EXTRA`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentPurpose.java`.


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentStatus.java`.

---

## A.14. WalletController
Source: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java`

### `GET` `/api/v1/payment/wallet`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getMyWallet`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<WalletResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `WalletResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `balance` | `long` | number (integer) |  | |
| `outstandingFee` | `long` | number (integer) |  | |
| `mayStartNewWork` | `boolean` | boolean |  | |
| `currency` | `String` | string |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/WalletResponse.java`

---

### `POST` `/api/v1/payment/wallet/top-ups`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.createTopUp`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`TopUpCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `BigDecimal` | number |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/TopUpCreationRequest.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.

**Response**: `ApiResponse<TopUpResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TopUpResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

### `GET` `/api/v1/payment/wallet/top-ups`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getMyTopUps`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<TopUpResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<TopUpResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

### `GET` `/api/v1/payment/wallet/top-ups/{topUpId}`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getMyTopUp`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `topUpId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<TopUpResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TopUpResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `simulated` | `boolean` | boolean |  | |
| `topUpId` | `UUID` | string (UUID) |  | |
| `topUpCode` | `String` | string |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `gateway` | `PaymentGateway` | string (enum) | `MOCK`, `VNPAY`, `MOMO` | |
| `paymentMethod` | `PaymentMethod` | string (enum) | `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH` | |
| `status` | `TopUpStatus` | string (enum) | `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN` | |
| `paymentUrl` | `String` | string |  | |
| `qrCodeUrl` | `String` | string |  | |
| `deeplink` | `String` | string |  | |
| `failureCode` | `String` | string |  | |
| `failureMessage` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/TopUpResponse.java`


**Nested type `PaymentGateway`:**

Response chứa **enum `PaymentGateway`**; giá trị JSON: `MOCK`, `VNPAY`, `MOMO`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentGateway.java`.


**Nested type `PaymentMethod`:**

Response chứa **enum `PaymentMethod`**; giá trị JSON: `QR`, `WALLET`, `ATM_CARD`, `INTL_CARD`, `CASH`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PaymentMethod.java`.


**Nested type `TopUpStatus`:**

Response chứa **enum `TopUpStatus`**; giá trị JSON: `INITIATED`, `PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TopUpStatus.java`.

---

### `POST` `/api/v1/payment/wallet/payouts`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.requestPayout`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`PayoutCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `BigDecimal` | number |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `java.util.UUID` | string (UUID) |  | |
| `beneficiaryEvidence` | `java.util.Map<String, String>` | object (map) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/request/PayoutCreationRequest.java`

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `GET` `/api/v1/payment/wallet/payouts`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getMyPayouts`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<PayoutResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PayoutResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `POST` `/api/v1/payment/wallet/payouts/{payoutId}/cancel`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.cancelPayout`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `GET` `/api/v1/payment/wallet/payouts/{payoutId}`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getPayout`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `payoutId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `GET` `/api/v1/payment/wallet/payouts/receipt`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getPayoutReceipt`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `key` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: `ApiResponse<PayoutResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PayoutResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `payoutId` | `UUID` | string (UUID) |  | |
| `payoutCode` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `amount` | `Long` | number (integer) |  | |
| `currency` | `String` | string |  | |
| `bankCode` | `String` | string |  | |
| `accountNumber` | `String` | string |  | |
| `accountName` | `String` | string |  | |
| `verifiedBeneficiaryId` | `UUID` | string (UUID) |  | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `status` | `PayoutStatus` | string (enum) | `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED` | |
| `externalReference` | `String` | string |  | |
| `failureReason` | `String` | string |  | |
| `processingAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `finishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/PayoutResponse.java`


**Nested type `PayoutStatus`:**

Response chứa **enum `PayoutStatus`**; giá trị JSON: `REQUESTED`, `PROCESSING`, `UNKNOWN`, `PAID`, `FAILED`, `CANCELLED`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/PayoutStatus.java`.

---

### `GET` `/api/v1/payment/wallet/fees`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.getMyFees`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<FeeAssessmentResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<FeeAssessmentResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `feeAssessmentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `feeType` | `FeeType` | string (enum) | `SUCCESS`, `CANCELLATION` | |
| `chargedParty` | `FeeChargedParty` | string (enum) | `NONE`, `CLIENT`, `PROVIDER` | |
| `chargedUserId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `baseAmount` | `Long` | number (integer) |  | |
| `amount` | `Long` | number (integer) |  | |
| `collectedAmount` | `Long` | number (integer) |  | |
| `outstandingAmount` | `Long` | number (integer) |  | |
| `status` | `FeeAssessmentStatus` | string (enum) | `WAIVED`, `COLLECTED`, `OUTSTANDING` | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/FeeAssessmentResponse.java`


**Nested type `FeeType`:**

Response chứa **enum `FeeType`**; giá trị JSON: `SUCCESS`, `CANCELLATION`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeType.java`.


**Nested type `FeeChargedParty`:**

Response chứa **enum `FeeChargedParty`**; giá trị JSON: `NONE`, `CLIENT`, `PROVIDER`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeChargedParty.java`.


**Nested type `FeeAssessmentStatus`:**

Response chứa **enum `FeeAssessmentStatus`**; giá trị JSON: `WAIVED`, `COLLECTED`, `OUTSTANDING`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/FeeAssessmentStatus.java`.

---

### `POST` `/api/v1/payment/wallet/orders/{orderId}/pay`

- **Source**: `payment-service/src/main/java/com/workgo/payment/controller/WalletController.java` — `WalletController.payOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<EscrowAccountResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `EscrowAccountResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `adjustmentId` | `UUID` | string (UUID) |  | |
| `adjustmentTransactionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `paymentId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `heldAmount` | `BigDecimal` | number |  | |
| `platformFeeAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `releasedAmount` | `BigDecimal` | number |  | |
| `refundedAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `EscrowStatus` | string (enum) | `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN` | |
| `fundingSource` | `EscrowFundingSource` | string (enum) | `GATEWAY`, `WALLET` | |
| `holdTransactionId` | `UUID` | string (UUID) |  | |
| `settleTransactionId` | `UUID` | string (UUID) |  | |
| `heldAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `releasedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `refundedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `transactions` | `List<EscrowTransactionResponse>` | array |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowAccountResponse.java`


**Nested type `EscrowStatus`:**

Response chứa **enum `EscrowStatus`**; giá trị JSON: `PENDING`, `HOLDING`, `RELEASED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `FROZEN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowStatus.java`.


**Nested type `EscrowFundingSource`:**

Response chứa **enum `EscrowFundingSource`**; giá trị JSON: `GATEWAY`, `WALLET`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowFundingSource.java`.


**Nested type `EscrowTransactionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `escrowTransactionId` | `UUID` | string (UUID) |  | |
| `escrowAccountId` | `UUID` | string (UUID) |  | |
| `txnType` | `EscrowTxnType` | string (enum) | `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST` | |
| `amount` | `BigDecimal` | number |  | |
| `balanceAfter` | `BigDecimal` | number |  | |
| `triggeredBy` | `TriggeredBy` | string (enum) | `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN` | |
| `actorId` | `UUID` | string (UUID) |  | |
| `reasonCode` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `payment-service/src/main/java/com/workgo/payment/dto/response/EscrowTransactionResponse.java`


**Nested type `EscrowTxnType`:**

Response chứa **enum `EscrowTxnType`**; giá trị JSON: `HOLD`, `FEE`, `RELEASE`, `REFUND`, `PARTIAL_REFUND`, `FREEZE`, `UNFREEZE`, `ADJUST`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/EscrowTxnType.java`.


**Nested type `TriggeredBy`:**

Response chứa **enum `TriggeredBy`**; giá trị JSON: `GATEWAY`, `ORDER`, `SYSTEM`, `ADMIN`. Source `payment-service/src/main/java/com/workgo/payment/enumeration/TriggeredBy.java`.

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/payment/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `POST` | `/api/v1/payment/internal/cash-decisions/cancel` | cancel (`cancel`) | `payment-service/src/main/java/com/workgo/payment/controller/CashDecisionController.java` |
| `POST` | `/api/v1/payment/internal/cash-fees` | recordCashFee (`recordCashFee`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalCashFeeController.java` |
| `POST` | `/api/v1/payment/internal/escrows/release` | release (`release`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `POST` | `/api/v1/payment/internal/escrows/refund` | refund (`refund`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `POST` | `/api/v1/payment/internal/escrows/settle` | settle (`settle`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `POST` | `/api/v1/payment/internal/escrows/adjust` | adjust (`adjust`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `POST` | `/api/v1/payment/internal/escrows/freeze` | freeze (`freeze`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `POST` | `/api/v1/payment/internal/escrows/unfreeze` | unfreeze (`unfreeze`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalEscrowController.java` |
| `GET` | `/api/v1/payment/internal/fee-policies/{id}` | version (`version`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalFeePolicyController.java` |
| `GET` | `/api/v1/payment/internal/fee-policies/current` | getCurrent (`getCurrent`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalFeePolicyController.java` |
| `GET` | `/api/v1/payment/internal/providers/{providerId}/financial-eligibility` | getEligibility (`getEligibility`) | `payment-service/src/main/java/com/workgo/payment/controller/internal/InternalFinancialEligibilityController.java` |
| `GET` | `/api/v1/payment/internal/operations/ready` | ready (`ready`) | `payment-service/src/main/java/com/workgo/payment/operations/OperationsController.java` |
| `GET` | `/api/v1/payment/internal/operations/metrics` | metrics (`metrics`) | `payment-service/src/main/java/com/workgo/payment/operations/OperationsController.java` |

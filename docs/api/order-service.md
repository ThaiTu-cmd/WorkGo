# API Documentation — Order Service (`order-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `order-service` |
| **Port mặc định** | `8083` |
| **Context Path** | `/order` |
| **Direct Base URL** | `http://localhost:8083/order` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/order` |
| **Database** | PostgreSQL (`order_db`, port `5435`) |
| **Tổng số endpoints** | **80** (63 FE-facing + 17 Internal/Operations) trên 25 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/order/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/order`. Prefix `/api/v1` + context `/order`; Gateway `StripPrefix=2`.

## A.1. AdminOrderController
Source: `order-service/src/main/java/com/workgo/order/controller/admin/AdminOrderController.java`

### `GET` `/api/v1/order/admin/orders`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/AdminOrderController.java` — `AdminOrderController.searchOrders`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `OrderStatus`, tùy chọn)
- `executionType` (kiểu `ExecutionType`, tùy chọn)
- `clientId` (kiểu `UUID`, tùy chọn)
- `providerId` (kiểu `UUID`, tùy chọn)
- `from` (kiểu `Instant`, tùy chọn)
- `to` (kiểu `Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<OrderResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<OrderResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `orderNumber` | `String` | string |  | |
| `sourceType` | `SourceType` | string (enum) | `SERVICE`, `PROPOSAL` | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `title` | `String` | string |  | |
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `orderStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `placedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cancelledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderResponse.java`


**Nested type `SourceType`:**

Response chứa **enum `SourceType`**; giá trị JSON: `SERVICE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/SourceType.java`.


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

---

### `GET` `/api/v1/order/admin/orders/{orderId}`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/AdminOrderController.java` — `AdminOrderController.getOrder`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderDetailResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderDetailResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `order` | `OrderResponse` | object |  | |
| `items` | `List<OrderItemResponse>` | array |  | |
| `snapshot` | `OrderSnapshotResponse` | object |  | |
| `execution` | `ExecutionResponse` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderDetailResponse.java`


**Nested type `OrderResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `orderNumber` | `String` | string |  | |
| `sourceType` | `SourceType` | string (enum) | `SERVICE`, `PROPOSAL` | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `title` | `String` | string |  | |
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `orderStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `placedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cancelledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderResponse.java`


**Nested type `SourceType`:**

Response chứa **enum `SourceType`**; giá trị JSON: `SERVICE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/SourceType.java`.


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.


**Nested type `OrderItemResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderItemId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `quantity` | `int` | number (integer) |  | |
| `unitPrice` | `BigDecimal` | number |  | |
| `amount` | `BigDecimal` | number |  | |
| `itemType` | `ItemType` | string (enum) | `PACKAGE`, `ADDON`, `PLATFORM_FEE`, `PROPOSAL` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `sortOrder` | `int` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderItemResponse.java`


**Nested type `ItemType`:**

Response chứa **enum `ItemType`**; giá trị JSON: `PACKAGE`, `ADDON`, `PLATFORM_FEE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ItemType.java`.


**Nested type `OrderSnapshotResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `rewardQuoteRef` | `String` | string |  | |
| `proposalSnapshot` | `ProposalSnapshot` | object |  | |
| `serviceSnapshot` | `ServiceSnapshot` | object |  | |
| `packageSnapshot` | `PackageSnapshot` | object |  | |
| `addOnSnapshot` | `List<AddOnSnapshot>` | array |  | |
| `pricingSnapshot` | `PricingSnapshot` | object |  | |
| `providerSnapshot` | `ProviderSnapshot` | object |  | |
| `requirementValues` | `Map<String, Object>` | object (map) |  | |
| `executionSnapshot` | `ExecutionSnapshot` | object |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderSnapshotResponse.java`


**Nested type `ProposalSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `executionType` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `jobTitle` | `String` | string |  | |
| `jobDescription` | `String` | string |  | |
| `locationSnapshot` | `String` | string |  | |
| `terms` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ProposalSnapshot.java`


**Nested type `ServiceSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `basePrice` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ServiceSnapshot.java`


**Nested type `PackageSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `packageId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `deliveryDay` | `Integer` | number (integer) |  | |
| `durationMinute` | `Integer` | number (integer) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/PackageSnapshot.java`


**Nested type `AddOnSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/AddOnSnapshot.java`


**Nested type `PricingSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `platformFeeRate` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionNo` | `Integer` | number (integer) |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/PricingSnapshot.java`


**Nested type `ProviderSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `businessName` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ProviderSnapshot.java`


**Nested type `ExecutionSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `address` | `String` | string |  | |
| `scheduleStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteHours` | `Integer` | number (integer) |  | |
| `deadlinePolicyVersion` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ExecutionSnapshot.java`


**Nested type `ExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `digital` | `DigitalExecutionResponse` | object |  | |
| `onsite` | `OnsiteExecutionResponse` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/ExecutionResponse.java`


**Nested type `DigitalExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `requirementSubmittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |
| `revisionsUsed` | `Integer` | number (integer) |  | |
| `status` | `DigitalExecutionStatus` | string (enum) | `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DigitalExecutionResponse.java`


**Nested type `OnsiteExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`

---

### `GET` `/api/v1/order/admin/orders/{orderId}/history`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/AdminOrderController.java` — `AdminOrderController.getOrderHistory`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<OrderStatusHistoryResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<OrderStatusHistoryResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderStatusHistoryId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `fromStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `toStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `actorId` | `UUID` | string (UUID) |  | |
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderStatusHistoryResponse.java`


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM`. Source `order-service/src/main/java/com/workgo/order/enumeration/RoleName.java`.

---

## A.2. CancellationController
Source: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java`

### `POST` `/api/v1/order/orders/{orderId}/cancel`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.cancel`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`CancellationCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reasonCode` | `String` | string |  | |
| `note` | `String` | string |  | |
| `caseId` | `java.util.UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/CancellationCreationRequest.java`

**Response**: `ApiResponse<CancellationRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CancellationRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `cancellationRequestId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `requestedByRole` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM` | |
| `reasonCode` | `String` | string |  | |
| `note` | `String` | string |  | |
| `refundPercent` | `Integer` | number (integer) |  | |
| `status` | `CancellationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED` | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `caseId` | `UUID` | string (UUID) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `executionStatus` | `String` | string |  | |
| `counterpartAgreed` | `Boolean` | boolean |  | |
| `feeExemptBefore24h` | `Boolean` | boolean |  | |
| `projectedCancellationFee` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/CancellationRequestResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM`. Source `order-service/src/main/java/com/workgo/order/enumeration/RoleName.java`.


**Nested type `CancellationStatus`:**

Response chứa **enum `CancellationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED`. Source `order-service/src/main/java/com/workgo/order/enumeration/CancellationStatus.java`.

---

### `POST` `/api/v1/order/orders/{orderId}/cancel/respond`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.respond`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`CancellationRespondRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `accept` | `Boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/CancellationRespondRequest.java`

**Response**: `ApiResponse<CancellationRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CancellationRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `cancellationRequestId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `requestedByRole` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM` | |
| `reasonCode` | `String` | string |  | |
| `note` | `String` | string |  | |
| `refundPercent` | `Integer` | number (integer) |  | |
| `status` | `CancellationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED` | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `caseId` | `UUID` | string (UUID) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `executionStatus` | `String` | string |  | |
| `counterpartAgreed` | `Boolean` | boolean |  | |
| `feeExemptBefore24h` | `Boolean` | boolean |  | |
| `projectedCancellationFee` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/CancellationRequestResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM`. Source `order-service/src/main/java/com/workgo/order/enumeration/RoleName.java`.


**Nested type `CancellationStatus`:**

Response chứa **enum `CancellationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED`. Source `order-service/src/main/java/com/workgo/order/enumeration/CancellationStatus.java`.

---

### `GET` `/api/v1/order/orders/{orderId}/cancellation`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.getCancellation`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<CancellationRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CancellationRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `cancellationRequestId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `requestedByRole` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM` | |
| `reasonCode` | `String` | string |  | |
| `note` | `String` | string |  | |
| `refundPercent` | `Integer` | number (integer) |  | |
| `status` | `CancellationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED` | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `caseId` | `UUID` | string (UUID) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `executionStatus` | `String` | string |  | |
| `counterpartAgreed` | `Boolean` | boolean |  | |
| `feeExemptBefore24h` | `Boolean` | boolean |  | |
| `projectedCancellationFee` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/CancellationRequestResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM`. Source `order-service/src/main/java/com/workgo/order/enumeration/RoleName.java`.


**Nested type `CancellationStatus`:**

Response chứa **enum `CancellationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `AUTO_APPROVED`, `AWAITING_ADMIN_DECISION`, `DECISION_LINKED`. Source `order-service/src/main/java/com/workgo/order/enumeration/CancellationStatus.java`.

---

### `GET` `/api/v1/order/orders/{orderId}/lateness`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.assessLate`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**:
- `asOf` (kiểu `Instant`, tùy chọn)

**Request Body**: không có.

**Response**: `ApiResponse<LatenessAssessmentService.LatenessAssessment>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `LatenessAssessment`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `digitalLatenessApplicable` | `boolean` | boolean |  | |
| `late` | `boolean` | boolean |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evaluatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responsibleLateSeconds` | `long` | number (integer) |  | |
| `responsibleLateHours` | `long` | number (integer) |  | |
| `projectedCycles` | `int` | number (integer) |  | |
| `currentCycleProposal` | `int` | number (integer) |  | |
| `projectedPenaltyPoints` | `int` | number (integer) |  | |
| `officialProgressResponded` | `boolean` | boolean |  | |
| `progressResponseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `progressSummary` | `String` | string |  | |
| `progressEvidenceRef` | `String` | string |  | |
| `proposedRemedy` | `String` | string |  | |
| `proposedRemedyAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationOpened` | `boolean` | boolean |  | |
| `verificationOpenedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationNotificationAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationOverdue` | `boolean` | boolean |  | |
| `explanationSubmitted` | `boolean` | boolean |  | |
| `explanationText` | `String` | string |  | |
| `explanationEvidenceRef` | `String` | string |  | |
| `escalatedToAdmin7d` | `boolean` | boolean |  | |
| `autoAbandonmentPenalty` | `int` | number (integer) |  | |
| `conclusion` | `ConclusionView` | object |  | |
| `financial` | `FinancialView` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `ConclusionView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `hasOfficialConclusion` | `boolean` | boolean |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `officialPenaltyPoints` | `int` | number (integer) |  | |
| `statusNote` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `FinancialView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `totalAmount` | `BigDecimal` | number |  | |
| `financialSettled` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.

---

### `POST` `/api/v1/order/orders/{orderId}/lateness/progress`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.submitProgressResponse`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`LatenessAssessmentService.ProgressResponseCommand`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `progressSummary` | `String` | string |  | |
| `evidenceRef` | `String` | string |  | |
| `proposedRemedy` | `String` | string |  | |
| `proposedRemedyAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`

**Response**: `ApiResponse<LatenessAssessmentService.LatenessAssessment>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `LatenessAssessment`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `digitalLatenessApplicable` | `boolean` | boolean |  | |
| `late` | `boolean` | boolean |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evaluatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responsibleLateSeconds` | `long` | number (integer) |  | |
| `responsibleLateHours` | `long` | number (integer) |  | |
| `projectedCycles` | `int` | number (integer) |  | |
| `currentCycleProposal` | `int` | number (integer) |  | |
| `projectedPenaltyPoints` | `int` | number (integer) |  | |
| `officialProgressResponded` | `boolean` | boolean |  | |
| `progressResponseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `progressSummary` | `String` | string |  | |
| `progressEvidenceRef` | `String` | string |  | |
| `proposedRemedy` | `String` | string |  | |
| `proposedRemedyAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationOpened` | `boolean` | boolean |  | |
| `verificationOpenedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationNotificationAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationOverdue` | `boolean` | boolean |  | |
| `explanationSubmitted` | `boolean` | boolean |  | |
| `explanationText` | `String` | string |  | |
| `explanationEvidenceRef` | `String` | string |  | |
| `escalatedToAdmin7d` | `boolean` | boolean |  | |
| `autoAbandonmentPenalty` | `int` | number (integer) |  | |
| `conclusion` | `ConclusionView` | object |  | |
| `financial` | `FinancialView` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `ConclusionView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `hasOfficialConclusion` | `boolean` | boolean |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `officialPenaltyPoints` | `int` | number (integer) |  | |
| `statusNote` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `FinancialView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `totalAmount` | `BigDecimal` | number |  | |
| `financialSettled` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.

---

### `POST` `/api/v1/order/orders/{orderId}/lateness/explanation`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/CancellationController.java` — `CancellationController.submitExplanation`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`LatenessAssessmentService.ExplanationCommand`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `explanationText` | `String` | string |  | |
| `evidenceRef` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`

**Response**: `ApiResponse<LatenessAssessmentService.LatenessAssessment>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `LatenessAssessment`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `digitalLatenessApplicable` | `boolean` | boolean |  | |
| `late` | `boolean` | boolean |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evaluatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responsibleLateSeconds` | `long` | number (integer) |  | |
| `responsibleLateHours` | `long` | number (integer) |  | |
| `projectedCycles` | `int` | number (integer) |  | |
| `currentCycleProposal` | `int` | number (integer) |  | |
| `projectedPenaltyPoints` | `int` | number (integer) |  | |
| `officialProgressResponded` | `boolean` | boolean |  | |
| `progressResponseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `progressSummary` | `String` | string |  | |
| `progressEvidenceRef` | `String` | string |  | |
| `proposedRemedy` | `String` | string |  | |
| `proposedRemedyAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationOpened` | `boolean` | boolean |  | |
| `verificationOpenedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verificationNotificationAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `explanationOverdue` | `boolean` | boolean |  | |
| `explanationSubmitted` | `boolean` | boolean |  | |
| `explanationText` | `String` | string |  | |
| `explanationEvidenceRef` | `String` | string |  | |
| `escalatedToAdmin7d` | `boolean` | boolean |  | |
| `autoAbandonmentPenalty` | `int` | number (integer) |  | |
| `conclusion` | `ConclusionView` | object |  | |
| `financial` | `FinancialView` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `ConclusionView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `hasOfficialConclusion` | `boolean` | boolean |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `officialPenaltyPoints` | `int` | number (integer) |  | |
| `statusNote` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `FinancialView`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `totalAmount` | `BigDecimal` | number |  | |
| `financialSettled` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/LatenessAssessmentService.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.

---

## A.3. DigitalOrderController
Source: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java`

### `POST` `/api/v1/order/orders/digital/{orderId}/requirements`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.submitRequirements`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`RequirementSubmissionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `checklistVersion` | `Integer` | number (integer) |  | |
| `expectedVersion` | `Long` | number (integer) |  | |
| `values` | `Map<String, Object>` | object (map) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/RequirementSubmissionRequest.java`

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

### `POST` `/api/v1/order/orders/digital/{orderId}/submissions`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.submitDelivery`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`DeliverySubmissionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `message` | `String` | string |  | |
| `files` | `List<DeliveryFileRequest>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/DeliverySubmissionRequest.java`


**Nested type `DeliveryFileRequest`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `fileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/DeliveryFileRequest.java`

**Response**: `ApiResponse<DeliveryPackageResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DeliveryPackageResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `executionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `int` | number (integer) |  | |
| `message` | `String` | string |  | |
| `status` | `DeliveryPackageStatus` | string (enum) | `SUBMITTED`, `ACCEPTED`, `REVISION_REQUESTED`, `REJECTED` | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `files` | `List<DeliveryFileResponse>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DeliveryPackageResponse.java`


**Nested type `DeliveryPackageStatus`:**

Response chứa **enum `DeliveryPackageStatus`**; giá trị JSON: `SUBMITTED`, `ACCEPTED`, `REVISION_REQUESTED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/DeliveryPackageStatus.java`.


**Nested type `DeliveryFileResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `deliveryFileId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `storedFileId` | `UUID` | string (UUID) |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `fileHash` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DeliveryFileResponse.java`

---

### `GET` `/api/v1/order/orders/digital/{orderId}/submissions`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.getSubmissions`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<DeliveryPackageResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<DeliveryPackageResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `executionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `int` | number (integer) |  | |
| `message` | `String` | string |  | |
| `status` | `DeliveryPackageStatus` | string (enum) | `SUBMITTED`, `ACCEPTED`, `REVISION_REQUESTED`, `REJECTED` | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `files` | `List<DeliveryFileResponse>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DeliveryPackageResponse.java`


**Nested type `DeliveryPackageStatus`:**

Response chứa **enum `DeliveryPackageStatus`**; giá trị JSON: `SUBMITTED`, `ACCEPTED`, `REVISION_REQUESTED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/DeliveryPackageStatus.java`.


**Nested type `DeliveryFileResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `deliveryFileId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `storedFileId` | `UUID` | string (UUID) |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `fileHash` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DeliveryFileResponse.java`

---

### `POST` `/api/v1/order/orders/digital/{orderId}/revisions`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.requestRevision`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`RevisionRequestCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `criterionRefs` | `java.util.List<String>` | array |  | |
| `scopeChange` | `Boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/RevisionRequestCreationRequest.java`

**Response**: `ApiResponse<RevisionRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RevisionRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `revisionRequestId` | `UUID` | string (UUID) |  | |
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `status` | `RevisionStatus` | string (enum) | `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `criterionRefs` | `java.util.List<String>` | array |  | |
| `scopeSnapshot` | `String` | string |  | |
| `criteriaSnapshot` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreementDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerResponse` | `String` | string |  | |
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `agreedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `adminSuggested` | `boolean` | boolean |  | |
| `supportRequired` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/RevisionRequestResponse.java`


**Nested type `RevisionStatus`:**

Response chứa **enum `RevisionStatus`**; giá trị JSON: `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/RevisionStatus.java`.

---

### `GET` `/api/v1/order/orders/digital/{orderId}/revisions`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.getRevisions`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<RevisionRequestResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<RevisionRequestResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `revisionRequestId` | `UUID` | string (UUID) |  | |
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `status` | `RevisionStatus` | string (enum) | `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `criterionRefs` | `java.util.List<String>` | array |  | |
| `scopeSnapshot` | `String` | string |  | |
| `criteriaSnapshot` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreementDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerResponse` | `String` | string |  | |
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `agreedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `adminSuggested` | `boolean` | boolean |  | |
| `supportRequired` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/RevisionRequestResponse.java`


**Nested type `RevisionStatus`:**

Response chứa **enum `RevisionStatus`**; giá trị JSON: `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/RevisionStatus.java`.

---

### `POST` `/api/v1/order/orders/digital/{orderId}/revisions/{revisionId}/respond`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.respondRevision`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `revisionId` (`UUID`)
- **Query params**: không

**Request Body** (`com.workgo.order.dto.request.RevisionResponseRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `response` | `String` | string |  | |
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/RevisionResponseRequest.java`

**Response**: `ApiResponse<RevisionRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RevisionRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `revisionRequestId` | `UUID` | string (UUID) |  | |
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `status` | `RevisionStatus` | string (enum) | `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `criterionRefs` | `java.util.List<String>` | array |  | |
| `scopeSnapshot` | `String` | string |  | |
| `criteriaSnapshot` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreementDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerResponse` | `String` | string |  | |
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `agreedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `adminSuggested` | `boolean` | boolean |  | |
| `supportRequired` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/RevisionRequestResponse.java`


**Nested type `RevisionStatus`:**

Response chứa **enum `RevisionStatus`**; giá trị JSON: `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/RevisionStatus.java`.

---

### `POST` `/api/v1/order/orders/digital/{orderId}/revisions/{revisionId}/confirm-deadline`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.confirmDeadline`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `revisionId` (`UUID`)
- **Query params**: không

**Request Body** (`com.workgo.order.dto.request.RevisionDeadlineConfirmationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/RevisionDeadlineConfirmationRequest.java`

**Response**: `ApiResponse<RevisionRequestResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RevisionRequestResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `revisionRequestId` | `UUID` | string (UUID) |  | |
| `deliveryPackageId` | `UUID` | string (UUID) |  | |
| `requestedBy` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `status` | `RevisionStatus` | string (enum) | `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `criterionRefs` | `java.util.List<String>` | array |  | |
| `scopeSnapshot` | `String` | string |  | |
| `criteriaSnapshot` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreementDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerResponse` | `String` | string |  | |
| `proposedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `agreedRepairDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `adminSuggested` | `boolean` | boolean |  | |
| `supportRequired` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/RevisionRequestResponse.java`


**Nested type `RevisionStatus`:**

Response chứa **enum `RevisionStatus`**; giá trị JSON: `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/RevisionStatus.java`.

---

### `POST` `/api/v1/order/orders/digital/{orderId}/accept`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/DigitalOrderController.java` — `DigitalOrderController.acceptDelivery`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<DigitalExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DigitalExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `requirementSubmittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |
| `revisionsUsed` | `Integer` | number (integer) |  | |
| `status` | `DigitalExecutionStatus` | string (enum) | `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DigitalExecutionResponse.java`


**Nested type `DigitalExecutionStatus`:**

Response chứa **enum `DigitalExecutionStatus`**; giá trị JSON: `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/DigitalExecutionStatus.java`.

---

## A.4. InputSupportController
Source: `order-service/src/main/java/com/workgo/order/controller/admin/InputSupportController.java`

### `GET` `/api/v1/order/admin/input-support`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/InputSupportController.java` — `InputSupportController.queue`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<OrderInputSupportService.SupportItem>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<OrderInputSupportService.SupportItem>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderInputSupportService.java`

---

## A.5. MeetAuthorizationController
Source: `order-service/src/main/java/com/workgo/order/controller/MeetAuthorizationController.java`

### `POST` `/api/v1/order/meet/authorization`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/MeetAuthorizationController.java` — `MeetAuthorizationController.start`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Map<String,String>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: object map; field `authorizationUrl` (`String`, URL OAuth authorization Google); map chỉ có key `authorizationUrl`.

---

### `POST` `/api/v1/order/meet/authorization/complete`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/MeetAuthorizationController.java` — `MeetAuthorizationController.complete`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`Callback`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `state` | `String` | string |  | |
| `code` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/MeetAuthorizationController.java`

**Response**: `ApiResponse<Boolean>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Boolean` scalar.

---

### `DELETE` `/api/v1/order/meet/authorization`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/MeetAuthorizationController.java` — `MeetAuthorizationController.disconnect`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Boolean>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Boolean` scalar.

---

## A.6. OnsiteOrderController
Source: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java`

### `GET` `/api/v1/order/orders/onsite/{orderId}/checkin-code`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.getCheckinCode`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<CheckinCodeResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CheckinCodeResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `checkinCode` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/CheckinCodeResponse.java`

---

### `POST` `/api/v1/order/orders/onsite/{orderId}/checkin`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.checkin`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`CheckinRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `code` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/CheckinRequest.java`

**Response**: `ApiResponse<OnsiteExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

### `POST` `/api/v1/order/orders/onsite/{orderId}/complete`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.complete`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OnsiteExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

### `POST` `/api/v1/order/orders/onsite/{orderId}/cash-received`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.confirmCashReceived`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`CashReceipt`, tùy chọn):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `java.math.BigDecimal` | number |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java`

**Response**: `ApiResponse<OnsiteExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

### `POST` `/api/v1/order/orders/onsite/{orderId}/cash-paid`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.cashPaid`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`CashReceipt`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amount` | `java.math.BigDecimal` | number |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java`

**Response**: `ApiResponse<OnsiteExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

### `POST` `/api/v1/order/orders/onsite/{orderId}/accept`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OnsiteOrderController.java` — `OnsiteOrderController.accept`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OnsiteExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

## A.7. OrderAgreementController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java`

### `GET` `/api/v1/order/orders/{orderId}/agreement`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.getAgreementVersions`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<OrderAgreementVersionResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<OrderAgreementVersionResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `agreementVersionId` | `UUID` | string (UUID) |  | |
| `versionNo` | `Integer` | number (integer) |  | |
| `source` | `String` | string |  | |
| `scope` | `String` | string |  | |
| `acceptanceCriteria` | `String` | string |  | |
| `inputRequirements` | `String` | string |  | |
| `paymentMethod` | `com.workgo.order.enumeration.OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `policyVersion` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `durationDays` | `Integer` | number (integer) |  | |
| `address` | `String` | string |  | |
| `scheduleStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `amendmentId` | `UUID` | string (UUID) |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAgreementVersionResponse.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

---

### `GET` `/api/v1/order/orders/{orderId}/amendments`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.getAmendments`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<OrderAmendmentResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<OrderAmendmentResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amendmentId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `paymentReceiptId` | `UUID` | string (UUID) |  | |
| `paymentAdjustedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `proposedBy` | `UUID` | string (UUID) |  | |
| `proposedByRole` | `String` | string |  | |
| `oldScope` | `String` | string |  | |
| `oldPrice` | `BigDecimal` | number |  | |
| `oldDurationDays` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `status` | `String` | string |  | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAmendmentResponse.java`

---

### `POST` `/api/v1/order/orders/{orderId}/amendments`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.propose`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`AmendmentCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/AmendmentCreationRequest.java`

**Response**: `ApiResponse<OrderAmendmentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderAmendmentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amendmentId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `paymentReceiptId` | `UUID` | string (UUID) |  | |
| `paymentAdjustedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `proposedBy` | `UUID` | string (UUID) |  | |
| `proposedByRole` | `String` | string |  | |
| `oldScope` | `String` | string |  | |
| `oldPrice` | `BigDecimal` | number |  | |
| `oldDurationDays` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `status` | `String` | string |  | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAmendmentResponse.java`

---

### `POST` `/api/v1/order/orders/{orderId}/amendments/{amendmentId}/accept`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.accept`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `amendmentId` (`UUID`)
- **Query params**: không

**Request Body** (`AmendmentRespondRequest`, tùy chọn):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `note` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/AmendmentRespondRequest.java`

**Response**: `ApiResponse<OrderAmendmentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderAmendmentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amendmentId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `paymentReceiptId` | `UUID` | string (UUID) |  | |
| `paymentAdjustedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `proposedBy` | `UUID` | string (UUID) |  | |
| `proposedByRole` | `String` | string |  | |
| `oldScope` | `String` | string |  | |
| `oldPrice` | `BigDecimal` | number |  | |
| `oldDurationDays` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `status` | `String` | string |  | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAmendmentResponse.java`

---

### `POST` `/api/v1/order/orders/{orderId}/amendments/{amendmentId}/settle`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.settle`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `amendmentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderAmendmentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderAmendmentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amendmentId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `paymentReceiptId` | `UUID` | string (UUID) |  | |
| `paymentAdjustedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `proposedBy` | `UUID` | string (UUID) |  | |
| `proposedByRole` | `String` | string |  | |
| `oldScope` | `String` | string |  | |
| `oldPrice` | `BigDecimal` | number |  | |
| `oldDurationDays` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `status` | `String` | string |  | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAmendmentResponse.java`

---

### `POST` `/api/v1/order/orders/{orderId}/amendments/{amendmentId}/reject`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderAgreementController.java` — `OrderAgreementController.reject`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `amendmentId` (`UUID`)
- **Query params**: không

**Request Body** (`AmendmentRespondRequest`, tùy chọn):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `note` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/AmendmentRespondRequest.java`

**Response**: `ApiResponse<OrderAmendmentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderAmendmentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `amendmentId` | `UUID` | string (UUID) |  | |
| `rewardQuoteRef` | `String` | string |  | |
| `paymentReceiptId` | `UUID` | string (UUID) |  | |
| `paymentAdjustedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `baseVersionNo` | `Integer` | number (integer) |  | |
| `proposedBy` | `UUID` | string (UUID) |  | |
| `proposedByRole` | `String` | string |  | |
| `oldScope` | `String` | string |  | |
| `oldPrice` | `BigDecimal` | number |  | |
| `oldDurationDays` | `Integer` | number (integer) |  | |
| `newScope` | `String` | string |  | |
| `newPrice` | `BigDecimal` | number |  | |
| `newDurationDays` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `status` | `String` | string |  | |
| `respondedBy` | `UUID` | string (UUID) |  | |
| `respondedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderAmendmentResponse.java`

---

## A.8. OrderController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderController.java`

### `POST` `/api/v1/order/orders/reward-quote`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderController.java` — `OrderController.preview`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OrderCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `rewardQuoteRef` | `String` | string |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `addonIds` | `List<UUID>` | array |  | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |
| `address` | `String` | string |  | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/OrderCreationRequest.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

**Response**: `ApiResponse<com.workgo.order.service.OrderRewardQuoteService.Quote>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Quote`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reference` | `String` | string |  | |
| `input` | `Input` | object |  | |
| `policyVersion` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `inputHash` | `String` | string |  | |
| `points` | `Integer` | number (integer) |  | |
| `remainingPairCap` | `Long` | number (integer) |  | |
| `remainingProviderCap` | `Long` | number (integer) |  | |
| `needsReview` | `boolean` | boolean |  | |
| `modelVersion` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`


**Nested type `Input`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `sourceType` | `String` | string |  | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `scope` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `durationDays` | `Integer` | number (integer) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`

---

### `POST` `/api/v1/order/orders`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderController.java` — `OrderController.createOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OrderCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `rewardQuoteRef` | `String` | string |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `addonIds` | `List<UUID>` | array |  | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |
| `address` | `String` | string |  | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/OrderCreationRequest.java`


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

**Response**: `ApiResponse<OrderResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `orderNumber` | `String` | string |  | |
| `sourceType` | `SourceType` | string (enum) | `SERVICE`, `PROPOSAL` | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `title` | `String` | string |  | |
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `orderStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `placedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cancelledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderResponse.java`


**Nested type `SourceType`:**

Response chứa **enum `SourceType`**; giá trị JSON: `SERVICE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/SourceType.java`.


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

---

### `GET` `/api/v1/order/orders`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderController.java` — `OrderController.getMyOrders`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `roleName` (kiểu `RoleName`, bắt buộc)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<OrderResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<OrderResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `orderNumber` | `String` | string |  | |
| `sourceType` | `SourceType` | string (enum) | `SERVICE`, `PROPOSAL` | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `title` | `String` | string |  | |
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `orderStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `placedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cancelledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderResponse.java`


**Nested type `SourceType`:**

Response chứa **enum `SourceType`**; giá trị JSON: `SERVICE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/SourceType.java`.


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.

---

### `GET` `/api/v1/order/orders/{orderId}`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderController.java` — `OrderController.getOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderDetailResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderDetailResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `order` | `OrderResponse` | object |  | |
| `items` | `List<OrderItemResponse>` | array |  | |
| `snapshot` | `OrderSnapshotResponse` | object |  | |
| `execution` | `ExecutionResponse` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderDetailResponse.java`


**Nested type `OrderResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `orderNumber` | `String` | string |  | |
| `sourceType` | `SourceType` | string (enum) | `SERVICE`, `PROPOSAL` | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `packageId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `title` | `String` | string |  | |
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `orderStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `paymentStatus` | `PaymentStatus` | string (enum) | `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED` | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `placedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cancelledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderResponse.java`


**Nested type `SourceType`:**

Response chứa **enum `SourceType`**; giá trị JSON: `SERVICE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/SourceType.java`.


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `PaymentStatus`:**

Response chứa **enum `PaymentStatus`**; giá trị JSON: `PENDING`, `SUCCEEDED`, `RELEASED`, `REFUNDED`, `CASH_ON_SITE`, `CASH_SETTLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/PaymentStatus.java`.


**Nested type `OrderPaymentMethod`:**

Response chứa **enum `OrderPaymentMethod`**; giá trị JSON: `WALLET`, `CASH`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderPaymentMethod.java`.


**Nested type `OrderItemResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderItemId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `quantity` | `int` | number (integer) |  | |
| `unitPrice` | `BigDecimal` | number |  | |
| `amount` | `BigDecimal` | number |  | |
| `itemType` | `ItemType` | string (enum) | `PACKAGE`, `ADDON`, `PLATFORM_FEE`, `PROPOSAL` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `sortOrder` | `int` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderItemResponse.java`


**Nested type `ItemType`:**

Response chứa **enum `ItemType`**; giá trị JSON: `PACKAGE`, `ADDON`, `PLATFORM_FEE`, `PROPOSAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ItemType.java`.


**Nested type `OrderSnapshotResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `rewardQuoteRef` | `String` | string |  | |
| `proposalSnapshot` | `ProposalSnapshot` | object |  | |
| `serviceSnapshot` | `ServiceSnapshot` | object |  | |
| `packageSnapshot` | `PackageSnapshot` | object |  | |
| `addOnSnapshot` | `List<AddOnSnapshot>` | array |  | |
| `pricingSnapshot` | `PricingSnapshot` | object |  | |
| `providerSnapshot` | `ProviderSnapshot` | object |  | |
| `requirementValues` | `Map<String, Object>` | object (map) |  | |
| `executionSnapshot` | `ExecutionSnapshot` | object |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderSnapshotResponse.java`


**Nested type `ProposalSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `executionType` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `jobTitle` | `String` | string |  | |
| `jobDescription` | `String` | string |  | |
| `locationSnapshot` | `String` | string |  | |
| `terms` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ProposalSnapshot.java`


**Nested type `ServiceSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `basePrice` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ServiceSnapshot.java`


**Nested type `PackageSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `packageId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `deliveryDay` | `Integer` | number (integer) |  | |
| `durationMinute` | `Integer` | number (integer) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/PackageSnapshot.java`


**Nested type `AddOnSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/AddOnSnapshot.java`


**Nested type `PricingSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `subtotal` | `BigDecimal` | number |  | |
| `platformFee` | `BigDecimal` | number |  | |
| `totalAmount` | `BigDecimal` | number |  | |
| `providerNetAmount` | `BigDecimal` | number |  | |
| `platformFeeRate` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `paymentMethod` | `OrderPaymentMethod` | string (enum) | `WALLET`, `CASH` | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |
| `feePolicyVersionNo` | `Integer` | number (integer) |  | |
| `cancellationFeeRate` | `BigDecimal` | number |  | |
| `cancellationFeeCap` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/PricingSnapshot.java`


**Nested type `ProviderSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `businessName` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ProviderSnapshot.java`


**Nested type `ExecutionSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `address` | `String` | string |  | |
| `scheduleStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `autoCompleteHours` | `Integer` | number (integer) |  | |
| `deadlinePolicyVersion` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/snapshot/ExecutionSnapshot.java`


**Nested type `ExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `digital` | `DigitalExecutionResponse` | object |  | |
| `onsite` | `OnsiteExecutionResponse` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/ExecutionResponse.java`


**Nested type `DigitalExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `requirementSubmittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |
| `revisionsUsed` | `Integer` | number (integer) |  | |
| `status` | `DigitalExecutionStatus` | string (enum) | `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DigitalExecutionResponse.java`


**Nested type `OnsiteExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`

---

### `GET` `/api/v1/order/orders/{orderId}/history`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderController.java` — `OrderController.getOrderHistory`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<OrderStatusHistoryResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<OrderStatusHistoryResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderStatusHistoryId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `fromStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `toStatus` | `OrderStatus` | string (enum) | `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED` | |
| `actorId` | `UUID` | string (UUID) |  | |
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OrderStatusHistoryResponse.java`


**Nested type `OrderStatus`:**

Response chứa **enum `OrderStatus`**; giá trị JSON: `PENDING_PAYMENT`, `CONFIRMED`, `IN_PROGRESS`, `DELIVERED`, `COMPLETED`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OrderStatus.java`.


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SYSTEM`. Source `order-service/src/main/java/com/workgo/order/enumeration/RoleName.java`.

---

## A.9. OrderExecutionController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderExecutionController.java`

### `GET` `/api/v1/order/orders/{orderId}/execution`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderExecutionController.java` — `OrderExecutionController.getExecution`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ExecutionResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ExecutionResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `ONSITE`, `DIGITAL` | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `completedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `digital` | `DigitalExecutionResponse` | object |  | |
| `onsite` | `OnsiteExecutionResponse` | object |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/ExecutionResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `ONSITE`, `DIGITAL`. Source `order-service/src/main/java/com/workgo/order/enumeration/ExecutionType.java`.


**Nested type `DigitalExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `requirementSubmittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |
| `revisionsUsed` | `Integer` | number (integer) |  | |
| `status` | `DigitalExecutionStatus` | string (enum) | `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/DigitalExecutionResponse.java`


**Nested type `DigitalExecutionStatus`:**

Response chứa **enum `DigitalExecutionStatus`**; giá trị JSON: `AWAITING_REQUIREMENTS`, `WORKING`, `SUBMITTED`, `REVISING`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/DigitalExecutionStatus.java`.


**Nested type `OnsiteExecutionResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `executionId` | `UUID` | string (UUID) |  | |
| `addressSnapshot` | `String` | string |  | |
| `scheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `arrivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceCompletedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientAcceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `cashReceivedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `actualReceivedAmount` | `java.math.BigDecimal` | number |  | |
| `clientCashPaidAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientCashPaidAmount` | `java.math.BigDecimal` | number |  | |
| `status` | `OnsiteExecutionStatus` | string (enum) | `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED` | |
| `bookingSlotId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/OnsiteExecutionResponse.java`


**Nested type `OnsiteExecutionStatus`:**

Response chứa **enum `OnsiteExecutionStatus`**; giá trị JSON: `SCHEDULED`, `IN_SERVICE`, `SERVICE_DONE`, `ACCEPT`, `CANCELLED`. Source `order-service/src/main/java/com/workgo/order/enumeration/OnsiteExecutionStatus.java`.

---

## A.10. OrderFileController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderFileController.java`

### `POST` `/api/v1/order/orders/{orderId}/files`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderFileController.java` — `OrderFileController.upload`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**:
- `context` (kiểu `FileContext`, bắt buộc)
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<StoredFileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `StoredFileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `storedFileId` | `UUID` | string (UUID) |  | |
| `context` | `String` | string |  | |
| `originalName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/StoredFileResponse.java`

---

### `GET` `/api/v1/order/orders/{orderId}/files/{fileId}/download-url`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderFileController.java` — `OrderFileController.createDownloadUrl`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- `fileId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<FileDownloadUrlResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `FileDownloadUrlResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/FileDownloadUrlResponse.java`

---

### `GET` `/api/v1/order/orders/files/{fileId}/content`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderFileController.java` — `OrderFileController.download`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `fileId` (`UUID`)
- **Query params**:
- `expires` (kiểu `long`, bắt buộc)
- `signature` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

## A.11. OrderInputController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java`

### `GET` `/api/v1/order/orders/{orderId}/inputs`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java` — `OrderInputController.get`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderInputChecklist>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderInputChecklist`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `checklistVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `String` | string |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmationBaseVersion` | `Long` | number (integer) |  | |
| `submittedValues` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `acceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `missingReason` | `String` | string |  | |
| `reminder24At` | `Instant` | string (ISO-8601 datetime) |  | |
| `reminder72At` | `Instant` | string (ISO-8601 datetime) |  | |
| `escalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/OrderInputChecklist.java`

---

### `POST` `/api/v1/order/orders/{orderId}/inputs`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java` — `OrderInputController.propose`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`InputChecklistRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `List< String>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/InputChecklistRequest.java`

**Response**: `ApiResponse<OrderInputChecklist>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderInputChecklist`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `checklistVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `String` | string |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmationBaseVersion` | `Long` | number (integer) |  | |
| `submittedValues` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `acceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `missingReason` | `String` | string |  | |
| `reminder24At` | `Instant` | string (ISO-8601 datetime) |  | |
| `reminder72At` | `Instant` | string (ISO-8601 datetime) |  | |
| `escalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/OrderInputChecklist.java`

---

### `POST` `/api/v1/order/orders/{orderId}/inputs/confirm`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java` — `OrderInputController.confirm`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`InputConfirmationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `checklistVersion` | `Integer` | number (integer) |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/InputConfirmationRequest.java`

**Response**: `ApiResponse<OrderInputChecklist>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderInputChecklist`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `checklistVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `String` | string |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmationBaseVersion` | `Long` | number (integer) |  | |
| `submittedValues` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `acceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `missingReason` | `String` | string |  | |
| `reminder24At` | `Instant` | string (ISO-8601 datetime) |  | |
| `reminder72At` | `Instant` | string (ISO-8601 datetime) |  | |
| `escalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/OrderInputChecklist.java`

---

### `POST` `/api/v1/order/orders/{orderId}/inputs/submit`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java` — `OrderInputController.submit`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`InputSubmissionRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `checklistVersion` | `Integer` | number (integer) |  | |
| `expectedVersion` | `Long` | number (integer) |  | |
| `values` | `Map<String,String>` | object (map) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/InputSubmissionRequest.java`

**Response**: `ApiResponse<OrderInputChecklist>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderInputChecklist`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `checklistVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `String` | string |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmationBaseVersion` | `Long` | number (integer) |  | |
| `submittedValues` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `acceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `missingReason` | `String` | string |  | |
| `reminder24At` | `Instant` | string (ISO-8601 datetime) |  | |
| `reminder72At` | `Instant` | string (ISO-8601 datetime) |  | |
| `escalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/OrderInputChecklist.java`

---

### `POST` `/api/v1/order/orders/{orderId}/inputs/review`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderInputController.java` — `OrderInputController.review`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`InputReviewRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `checklistVersion` | `Integer` | number (integer) |  | |
| `expectedVersion` | `Long` | number (integer) |  | |
| `sufficient` | `Boolean` | boolean |  | |
| `missingReason` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/InputReviewRequest.java`

**Response**: `ApiResponse<OrderInputChecklist>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderInputChecklist`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `checklistVersion` | `Integer` | number (integer) |  | |
| `agreementVersion` | `Integer` | number (integer) |  | |
| `requirements` | `String` | string |  | |
| `providerConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientConfirmedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `confirmationBaseVersion` | `Long` | number (integer) |  | |
| `submittedValues` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `acceptedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `missingReason` | `String` | string |  | |
| `reminder24At` | `Instant` | string (ISO-8601 datetime) |  | |
| `reminder72At` | `Instant` | string (ISO-8601 datetime) |  | |
| `escalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/OrderInputChecklist.java`

---

## A.12. OrderRewardPreviewController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderRewardPreviewController.java`

### `GET` `/api/v1/order/orders/{id}/reward-quote`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderRewardPreviewController.java` — `OrderRewardPreviewController.get`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderRewardQuoteService.Quote>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Quote`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reference` | `String` | string |  | |
| `input` | `Input` | object |  | |
| `policyVersion` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `inputHash` | `String` | string |  | |
| `points` | `Integer` | number (integer) |  | |
| `remainingPairCap` | `Long` | number (integer) |  | |
| `remainingProviderCap` | `Long` | number (integer) |  | |
| `needsReview` | `boolean` | boolean |  | |
| `modelVersion` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`


**Nested type `Input`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `sourceType` | `String` | string |  | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `scope` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `durationDays` | `Integer` | number (integer) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`

---

### `GET` `/api/v1/order/orders/{id}/amendments/{amendmentId}/reward-quote`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderRewardPreviewController.java` — `OrderRewardPreviewController.amendment`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- `amendmentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderRewardQuoteService.Quote>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Quote`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reference` | `String` | string |  | |
| `input` | `Input` | object |  | |
| `policyVersion` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `inputHash` | `String` | string |  | |
| `points` | `Integer` | number (integer) |  | |
| `remainingPairCap` | `Long` | number (integer) |  | |
| `remainingProviderCap` | `Long` | number (integer) |  | |
| `needsReview` | `boolean` | boolean |  | |
| `modelVersion` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`


**Nested type `Input`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `sourceType` | `String` | string |  | |
| `sourceId` | `UUID` | string (UUID) |  | |
| `scope` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `durationDays` | `Integer` | number (integer) |  | |
| `feePolicyVersionId` | `UUID` | string (UUID) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/OrderRewardQuoteService.java`

---

## A.13. OrderTimerController
Source: `order-service/src/main/java/com/workgo/order/controller/OrderTimerController.java`

### `GET` `/api/v1/order/orders/{orderId}/timer`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderTimerController.java` — `OrderTimerController.status`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<DeadlinePolicyService.TimerAck>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TimerAck`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `commandId` | `UUID` | string (UUID) |  | |
| `timerVersion` | `long` | number (integer) |  | |
| `paused` | `boolean` | boolean |  | |
| `resumeAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `requiresNewDelivery` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/DeadlinePolicyService.java`

---

### `POST` `/api/v1/order/orders/{orderId}/timer/extension`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/OrderTimerController.java` — `OrderTimerController.extend`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`DeadlinePolicyService.ExtensionCommand`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedVersion` | `long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/DeadlinePolicyService.java`

**Response**: `ApiResponse<DeadlinePolicyService.TimerAck>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `TimerAck`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `commandId` | `UUID` | string (UUID) |  | |
| `timerVersion` | `long` | number (integer) |  | |
| `paused` | `boolean` | boolean |  | |
| `resumeAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `requiresNewDelivery` | `boolean` | boolean |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/DeadlinePolicyService.java`

---

## A.14. PreviewController
Source: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java`

### `GET` `/api/v1/order/orders/{orderId}/previews`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<PreviewSession>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PreviewSession>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

### `GET` `/api/v1/order/orders/{orderId}/previews/{id}`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.get`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PreviewService.Detail>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Detail`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `session` | `PreviewSession` | object |  | |
| `events` | `List<PreviewEvent>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/PreviewService.java`


**Nested type `PreviewSession`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`


**Nested type `PreviewEvent`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `previewId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `type` | `String` | string |  | |
| `note` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `previewVersion` | `long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewEvent.java`

---

### `POST` `/api/v1/order/orders/{orderId}/previews`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.request`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`PreviewService.Request`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `requesterUserId` | `UUID` | string (UUID) |  | |
| `participantUserIds` | `List<UUID>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/internal/InternalChatContextController.java`

**Response**: `ApiResponse<PreviewSession>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PreviewSession`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

### `POST` `/api/v1/order/orders/{orderId}/previews/{id}/commands`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.command`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`PreviewService.Command`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedVersion` | `long` | number (integer) |  | |
| `action` | `String` | string |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `note` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/PreviewService.java`

**Response**: `ApiResponse<PreviewSession>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PreviewSession`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

### `POST` `/api/v1/order/orders/{orderId}/previews/{id}/room`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.room`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`RoomCommand`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedVersion` | `long` | number (integer) |  | |
| `spaceName` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java`

**Response**: `ApiResponse<PreviewSession>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PreviewSession`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

### `POST` `/api/v1/order/orders/{orderId}/previews/{id}/room/reconcile`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java` — `PreviewController.reconcile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`RoomCommand`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedVersion` | `long` | number (integer) |  | |
| `spaceName` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/controller/PreviewController.java`

**Response**: `ApiResponse<PreviewSession>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PreviewSession`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

## A.15. PreviewSupportController
Source: `order-service/src/main/java/com/workgo/order/controller/admin/PreviewSupportController.java`

### `GET` `/api/v1/order/admin/preview-support`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/PreviewSupportController.java` — `PreviewSupportController.pending`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)

**Request Body**: không có.

**Response**: `ApiResponse<List<PreviewSession>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PreviewSession>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`

---

### `GET` `/api/v1/order/admin/preview-support/{orderId}/{id}`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/PreviewSupportController.java` — `PreviewSupportController.get`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PreviewService.Detail>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Detail`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `session` | `PreviewSession` | object |  | |
| `events` | `List<PreviewEvent>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/PreviewService.java`


**Nested type `PreviewSession`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`


**Nested type `PreviewEvent`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `previewId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `type` | `String` | string |  | |
| `note` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `previewVersion` | `long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewEvent.java`

---

### `POST` `/api/v1/order/admin/preview-support/{orderId}/{id}`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/PreviewSupportController.java` — `PreviewSupportController.resolve`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`PreviewService.Command`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedVersion` | `long` | number (integer) |  | |
| `action` | `String` | string |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `note` | `String` | string |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/PreviewService.java`

**Response**: `ApiResponse<PreviewService.Detail>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Detail`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `session` | `PreviewSession` | object |  | |
| `events` | `List<PreviewEvent>` | array |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/PreviewService.java`


**Nested type `PreviewSession`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `requestKey` | `UUID` | string (UUID) |  | |
| `requesterId` | `UUID` | string (UUID) |  | |
| `hostUserId` | `UUID` | string (UUID) |  | |
| `scheduleProposerId` | `UUID` | string (UUID) |  | |
| `submissionId` | `String` | string |  | |
| `version` | `long` | number (integer) |  | |
| `lockVersion` | `Long` | number (integer) |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduleDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `scheduledAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `pauseActive` | `boolean` | boolean |  | |
| `attemptId` | `UUID` | string (UUID) |  | |
| `roomStatus` | `String` | string |  | |
| `spaceName` | `String` | string |  | |
| `meetingUri` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `closedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewSession.java`


**Nested type `PreviewEvent`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `previewId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `type` | `String` | string |  | |
| `note` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `previewVersion` | `long` | number (integer) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/entity/PreviewEvent.java`

---

## A.16. RevisionSupportController
Source: `order-service/src/main/java/com/workgo/order/controller/admin/RevisionSupportController.java`

### `GET` `/api/v1/order/admin/revision-support`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/admin/RevisionSupportController.java` — `RevisionSupportController.queue`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<DigitalFlowService.RevisionSupportItem>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<DigitalFlowService.RevisionSupportItem>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `revisionRequestId` | `UUID` | string (UUID) |  | |
| `deliveryVersion` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `responseDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deadlineAgreementDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `RevisionStatus` | string (enum) | `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED` | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/service/DigitalFlowService.java`


**Nested type `RevisionStatus`:**

Response chứa **enum `RevisionStatus`**; giá trị JSON: `OPEN`, `RESPONDED`, `AGREED`, `RESOLVED`, `REJECTED`. Source `order-service/src/main/java/com/workgo/order/enumeration/RevisionStatus.java`.

---

## A.17. WorkEvidenceController
Source: `order-service/src/main/java/com/workgo/order/controller/WorkEvidenceController.java`

### `POST` `/api/v1/order/orders/{orderId}/evidence`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/WorkEvidenceController.java` — `WorkEvidenceController.createEvidence`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**: không

**Request Body** (`WorkEvidenceCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `phase` | `EvidencePhase` | string (enum) | `BEFORE`, `DURING`, `AFTER`, `ISSUE` | |
| `fileId` | `UUID` | string (UUID) |  | |
| `latitude` | `Double` | number |  | |
| `longitude` | `Double` | number |  | |
| `capturedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/request/WorkEvidenceCreationRequest.java`


**Nested type `EvidencePhase`:**

Response chứa **enum `EvidencePhase`**; giá trị JSON: `BEFORE`, `DURING`, `AFTER`, `ISSUE`. Source `order-service/src/main/java/com/workgo/order/enumeration/EvidencePhase.java`.

**Response**: `ApiResponse<WorkEvidenceResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `WorkEvidenceResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `workEvidenceId` | `UUID` | string (UUID) |  | |
| `executionId` | `UUID` | string (UUID) |  | |
| `phase` | `EvidencePhase` | string (enum) | `BEFORE`, `DURING`, `AFTER`, `ISSUE` | |
| `uploadedBy` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `storedFileId` | `UUID` | string (UUID) |  | |
| `latitude` | `Double` | number |  | |
| `longitude` | `Double` | number |  | |
| `capturedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/WorkEvidenceResponse.java`


**Nested type `EvidencePhase`:**

Response chứa **enum `EvidencePhase`**; giá trị JSON: `BEFORE`, `DURING`, `AFTER`, `ISSUE`. Source `order-service/src/main/java/com/workgo/order/enumeration/EvidencePhase.java`.

---

### `GET` `/api/v1/order/orders/{orderId}/evidence`

- **Source**: `order-service/src/main/java/com/workgo/order/controller/WorkEvidenceController.java` — `WorkEvidenceController.getEvidence`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `orderId` (`UUID`)
- **Query params**:
- `phase` (kiểu `EvidencePhase`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<WorkEvidenceResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<WorkEvidenceResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `workEvidenceId` | `UUID` | string (UUID) |  | |
| `executionId` | `UUID` | string (UUID) |  | |
| `phase` | `EvidencePhase` | string (enum) | `BEFORE`, `DURING`, `AFTER`, `ISSUE` | |
| `uploadedBy` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `storedFileId` | `UUID` | string (UUID) |  | |
| `latitude` | `Double` | number |  | |
| `longitude` | `Double` | number |  | |
| `capturedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `order-service/src/main/java/com/workgo/order/dto/response/WorkEvidenceResponse.java`


**Nested type `EvidencePhase`:**

Response chứa **enum `EvidencePhase`**; giá trị JSON: `BEFORE`, `DURING`, `AFTER`, `ISSUE`. Source `order-service/src/main/java/com/workgo/order/enumeration/EvidencePhase.java`.

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/order/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `GET` | `/api/v1/order/internal/providers/{id}/admission-stats` | stats (`stats`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalAdmissionStatsController.java` |
| `POST` | `/api/v1/order/internal/chat-context/{type}/{id}/verify` | verify (`verify`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalChatContextController.java` |
| `POST` | `/api/v1/order/internal/orders/{orderId}/timer/pause` | pause (`pause`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `POST` | `/api/v1/order/internal/orders/{orderId}/timer/resume` | resume (`resume`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `GET` | `/api/v1/order/internal/orders/{orderId}` | getTrustSnapshot (`getTrustSnapshot`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `GET` | `/api/v1/order/internal/orders/{orderId}/payment-info` | getPaymentInfo (`getPaymentInfo`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `POST` | `/api/v1/order/internal/orders/{orderId}/dispute-decision` | applyDecision (`applyDecision`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `POST` | `/api/v1/order/internal/orders/{orderId}/payment-confirmed` | confirmPayment (`confirmPayment`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalOrderController.java` |
| `GET` | `/api/v1/order/internal/orders/{id}/reward-agreement` | get (`get`) | `order-service/src/main/java/com/workgo/order/controller/internal/InternalRewardAgreementController.java` |
| `POST` | `/api/v1/order/internal/orders/from-proposal/reward-quote` | quote (`quote`) | `order-service/src/main/java/com/workgo/order/controller/internal/ProposalOrderController.java` |
| `POST` | `/api/v1/order/internal/orders/from-proposal/reward-quote/check` | check (`check`) | `order-service/src/main/java/com/workgo/order/controller/internal/ProposalOrderController.java` |
| `POST` | `/api/v1/order/internal/orders/from-proposal` | create (`create`) | `order-service/src/main/java/com/workgo/order/controller/internal/ProposalOrderController.java` |
| `PUT` | `/api/v1/order/internal/providers/{id}/restrictions` | apply (`apply`) | `order-service/src/main/java/com/workgo/order/controller/internal/ProviderRestrictionProjectionController.java` |
| `GET` | `/api/v1/order/internal/operations/ready` | ready (`ready`) | `order-service/src/main/java/com/workgo/order/operations/OperationsController.java` |
| `GET` | `/api/v1/order/internal/operations/metrics` | metrics (`metrics`) | `order-service/src/main/java/com/workgo/order/operations/OperationsController.java` |
| `POST` | `/api/v1/order/internal/operations/storage-probe` | probe (`probe`) | `order-service/src/main/java/com/workgo/order/operations/StorageOperations.java` |
| `GET` | `/api/v1/order/internal/operations/storage-metrics` | metrics (`metrics`) | `order-service/src/main/java/com/workgo/order/operations/StorageOperations.java` |

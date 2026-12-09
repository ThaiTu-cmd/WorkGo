# API Documentation — Catalog Service (`catalog-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `catalog-service` |
| **Port mặc định** | `8082` |
| **Context Path** | `/catalog` |
| **Direct Base URL** | `http://localhost:8082/catalog` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/catalog` |
| **Database** | PostgreSQL (`catalog_db`, port `5434`) |
| **Tổng số endpoints** | **54** (39 FE-facing + 15 Internal/Operations) trên 17 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/catalog/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/catalog`. Prefix `/api/v1` + context `/catalog`; Gateway `StripPrefix=2`.

## A.1. AddOnController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java`

### `POST` `/api/v1/catalog/addons/service/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java` — `AddOnController.createAddOn`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`AddOnCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `service` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/AddOnCreationRequest.java`

**Response**: `ApiResponse<AddOnResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddOnResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `AddOnStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AddOnResponse.java`


**Nested type `AddOnStatus`:**

Response chứa **enum `AddOnStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/AddOnStatus.java`.

---

### `GET` `/api/v1/catalog/addons/service/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java` — `AddOnController.getAllByService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<AddOnResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<AddOnResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `AddOnStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AddOnResponse.java`


**Nested type `AddOnStatus`:**

Response chứa **enum `AddOnStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/AddOnStatus.java`.

---

### `GET` `/api/v1/catalog/addons/{addonId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java` — `AddOnController.getAddOn`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `addonId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<AddOnResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddOnResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `AddOnStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AddOnResponse.java`


**Nested type `AddOnStatus`:**

Response chứa **enum `AddOnStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/AddOnStatus.java`.

---

### `PUT` `/api/v1/catalog/addons/{addonId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java` — `AddOnController.updateAddOn`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `addonId` (`UUID`)
- **Query params**: không

**Request Body** (`AddOnUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/AddOnUpdateRequest.java`

**Response**: `ApiResponse<AddOnResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddOnResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addOnId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `AddOnStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AddOnResponse.java`


**Nested type `AddOnStatus`:**

Response chứa **enum `AddOnStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/AddOnStatus.java`.

---

### `DELETE` `/api/v1/catalog/addons/{addonId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AddOnController.java` — `AddOnController.deleteAddOn`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `addonId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.2. AdminAuditLogController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/admin/AdminAuditLogController.java`

### `GET` `/api/v1/catalog/admin/audit-logs`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.searchLogs`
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

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AdminActionLogResponse.java`

---

### `GET` `/api/v1/catalog/admin/audit-logs/export`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.exportLogs`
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

## A.3. AvailableRuleController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java`

### `POST` `/api/v1/catalog/rules/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java` — `AvailableRuleController.createRule`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`AvailableRuleCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `int` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `int` | number (integer) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/AvailableRuleCreationRequest.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

**Response**: `ApiResponse<AvailableRuleResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AvailableRuleResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `availableRuleId` | `UUID` | string (UUID) |  | |
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `int` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `int` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AvailableRuleResponse.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

---

### `GET` `/api/v1/catalog/rules/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java` — `AvailableRuleController.getAllRuleByService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<AvailableRuleResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<AvailableRuleResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `availableRuleId` | `UUID` | string (UUID) |  | |
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `int` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `int` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AvailableRuleResponse.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

---

### `GET` `/api/v1/catalog/rules/{ruleId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java` — `AvailableRuleController.getRule`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `ruleId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<AvailableRuleResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AvailableRuleResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `availableRuleId` | `UUID` | string (UUID) |  | |
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `int` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `int` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AvailableRuleResponse.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

---

### `PUT` `/api/v1/catalog/rules/{ruleId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java` — `AvailableRuleController.updateRule`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `ruleId` (`UUID`)
- **Query params**: không

**Request Body** (`AvailableRuleUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `Integer` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `Integer` | number (integer) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/AvailableRuleUpdateRequest.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

**Response**: `ApiResponse<AvailableRuleResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AvailableRuleResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `availableRuleId` | `UUID` | string (UUID) |  | |
| `status` | `RuleStatus` | string (enum) | `ACTIVE`, `INACTIVE` | |
| `slotDurationMinute` | `int` | number (integer) |  | |
| `endTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `startTime` | `Instant` | string (ISO-8601 datetime) |  | |
| `dayOfWeek` | `int` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/AvailableRuleResponse.java`


**Nested type `RuleStatus`:**

Response chứa **enum `RuleStatus`**; giá trị JSON: `ACTIVE`, `INACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/RuleStatus.java`.

---

### `DELETE` `/api/v1/catalog/rules/{ruleId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/AvailableRuleController.java` — `AvailableRuleController.deleteRule`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `ruleId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.4. BookingSlotController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/BookingSlotController.java`

### `GET` `/api/v1/catalog/slots/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/BookingSlotController.java` — `BookingSlotController.getAllSlotByService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `from` (kiểu `Instant`, tùy chọn)
- `to` (kiểu `Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<BookingSlotResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<BookingSlotResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `bookingSlotId` | `UUID` | string (UUID) |  | |
| `startedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `endAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `BookingStatus` | string (enum) | `AVAILABLE`, `HELD`, `BOOKED`, `BLOCKED` | |
| `version` | `String` | string |  | |
| `holdExpiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `order` | `UUID` | string (UUID) |  | |
| `availableRuleId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/BookingSlotResponse.java`


**Nested type `BookingStatus`:**

Response chứa **enum `BookingStatus`**; giá trị JSON: `AVAILABLE`, `HELD`, `BOOKED`, `BLOCKED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/BookingStatus.java`.

---

## A.5. CategoryController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java`

### `POST` `/api/v1/catalog/categories`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.createCategory`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`CategoryCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `parent` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/CategoryCreationRequest.java`

**Response**: `ApiResponse<CategoryCreationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CategoryCreationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryCreationResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `GET` `/api/v1/catalog/categories/{categoryId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.getCategory`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `categoryId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<CategoryResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CategoryResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `GET` `/api/v1/catalog/categories`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.getAllCategory`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<CategoryResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<CategoryResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `GET` `/api/v1/catalog/categories/roots`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.getAllRootCategory`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<CategoryResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<CategoryResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `GET` `/api/v1/catalog/categories/{parentId}/children`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.getAllByParent`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `parentId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<CategoryResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<CategoryResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `PUT` `/api/v1/catalog/categories/{categoryId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.updateCategory`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `categoryId` (`UUID`)
- **Query params**: không

**Request Body** (`CategoryUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `parent` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/CategoryUpdateRequest.java`

**Response**: `ApiResponse<CategoryResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `CategoryResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdBy` | `UUID` | string (UUID) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedBy` | `UUID` | string (UUID) |  | |
| `parent` | `UUID` | string (UUID) |  | |
| `children` | `Set<CategorySecondResponse>` | array |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategoryResponse.java`


**Nested type `CategorySecondResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `name` | `String` | string |  | |
| `slug` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/CategorySecondResponse.java`

---

### `DELETE` `/api/v1/catalog/categories/{categoryId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/CategoryController.java` — `CategoryController.deleteCategory`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `categoryId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.6. PackageController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java`

### `POST` `/api/v1/catalog/packages/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java` — `PackageController.createPackage`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`PackageCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `deliveryDay` | `Integer` | number (integer) |  | |
| `durationMinute` | `Integer` | number (integer) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/PackageCreationRequest.java`

**Response**: `ApiResponse<PackageResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PackageResponse`. Các field JSON của `result`:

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
| `packageStatus` | `PackageStatus` | string (enum) | `INACTIVE`, `ACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/PackageResponse.java`


**Nested type `PackageStatus`:**

Response chứa **enum `PackageStatus`**; giá trị JSON: `INACTIVE`, `ACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/PackageStatus.java`.

---

### `GET` `/api/v1/catalog/packages/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java` — `PackageController.getPackagesByService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<PackageResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<PackageResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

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
| `packageStatus` | `PackageStatus` | string (enum) | `INACTIVE`, `ACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/PackageResponse.java`


**Nested type `PackageStatus`:**

Response chứa **enum `PackageStatus`**; giá trị JSON: `INACTIVE`, `ACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/PackageStatus.java`.

---

### `GET` `/api/v1/catalog/packages/{packageId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java` — `PackageController.getPackage`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `packageId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PackageResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PackageResponse`. Các field JSON của `result`:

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
| `packageStatus` | `PackageStatus` | string (enum) | `INACTIVE`, `ACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/PackageResponse.java`


**Nested type `PackageStatus`:**

Response chứa **enum `PackageStatus`**; giá trị JSON: `INACTIVE`, `ACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/PackageStatus.java`.

---

### `PUT` `/api/v1/catalog/packages/{packageId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java` — `PackageController.updatePackage`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `packageId` (`UUID`)
- **Query params**: không

**Request Body** (`PackageUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `name` | `String` | string |  | |
| `description` | `String` | string |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `deliveryDay` | `Integer` | number (integer) |  | |
| `durationMinute` | `Integer` | number (integer) |  | |
| `revisionLimit` | `Integer` | number (integer) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/PackageUpdateRequest.java`

**Response**: `ApiResponse<PackageResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PackageResponse`. Các field JSON của `result`:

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
| `packageStatus` | `PackageStatus` | string (enum) | `INACTIVE`, `ACTIVE` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/PackageResponse.java`


**Nested type `PackageStatus`:**

Response chứa **enum `PackageStatus`**; giá trị JSON: `INACTIVE`, `ACTIVE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/PackageStatus.java`.

---

### `DELETE` `/api/v1/catalog/packages/{packageId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/PackageController.java` — `PackageController.deletePackage`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `packageId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.7. ServiceController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java`

### `POST` `/api/v1/catalog/services`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.createService`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ServiceCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/ServiceCreationRequest.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.

**Response**: `ApiResponse<ServiceCreationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceCreationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceCreationResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `GET` `/api/v1/catalog/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.getService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ServiceResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `avgRating` | `double` | number |  | |
| `reviewCount` | `long` | number (integer) |  | |
| `orderCount` | `long` | number (integer) |  | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `GET` `/api/v1/catalog/services/my-services`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.getMyServices`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ServiceResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ServiceResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `avgRating` | `double` | number |  | |
| `reviewCount` | `long` | number (integer) |  | |
| `orderCount` | `long` | number (integer) |  | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `GET` `/api/v1/catalog/services`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.getServices`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `keyword` (kiểu `String`, tùy chọn)
- `categoryId` (kiểu `UUID`, tùy chọn)
- `executionType` (kiểu `ExecutionType`, tùy chọn)
- `minPrice` (kiểu `BigDecimal`, tùy chọn)
- `maxPrice` (kiểu `BigDecimal`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ServiceResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ServiceResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `avgRating` | `double` | number |  | |
| `reviewCount` | `long` | number (integer) |  | |
| `orderCount` | `long` | number (integer) |  | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `PUT` `/api/v1/catalog/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.updateService`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`ServiceUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `basePrice` | `BigDecimal` | number |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/ServiceUpdateRequest.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

**Response**: `ApiResponse<ServiceResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `avgRating` | `double` | number |  | |
| `reviewCount` | `long` | number (integer) |  | |
| `orderCount` | `long` | number (integer) |  | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `PATCH` `/api/v1/catalog/services/{serviceId}/status`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.updateServiceStatus`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`ServiceStatusUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/ServiceStatusUpdateRequest.java`


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

**Response**: `ApiResponse<ServiceResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE` | |
| `title` | `String` | string |  | |
| `slug` | `String` | string |  | |
| `description` | `String` | string |  | |
| `basePrice` | `double` | number |  | |
| `currency` | `String` | string |  | |
| `status` | `ServiceStatus` | string (enum) | `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED` | |
| `avgRating` | `double` | number |  | |
| `reviewCount` | `long` | number (integer) |  | |
| `orderCount` | `long` | number (integer) |  | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceResponse.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ExecutionType.java`.


**Nested type `ServiceStatus`:**

Response chứa **enum `ServiceStatus`**; giá trị JSON: `DRAFT`, `PUBLISHED`, `PAUSED`, `ARCHIVED`. Source `catalog-service/src/main/java/com/workgo/catalog/enumeration/ServiceStatus.java`.

---

### `DELETE` `/api/v1/catalog/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceController.java` — `ServiceController.deleteService`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.8. ServiceMediaController
Source: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java`

### `POST` `/api/v1/catalog/medias/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.createServiceMedia`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**: không

**Request Body** (`ServiceMediaCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/ServiceMediaCreationRequest.java`

**Response**: `ApiResponse<ServiceMediaResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceMediaResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceMediaId` | `UUID` | string (UUID) |  | |
| `url` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceMediaResponse.java`

---

### `GET` `/api/v1/catalog/medias/services/{serviceId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.getServiceMediaByService`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ServiceMediaResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ServiceMediaResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceMediaId` | `UUID` | string (UUID) |  | |
| `url` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceMediaResponse.java`

---

### `GET` `/api/v1/catalog/medias/{serviceMediaId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.getServiceMedia`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceMediaId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ServiceMediaResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceMediaResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceMediaId` | `UUID` | string (UUID) |  | |
| `url` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceMediaResponse.java`

---

### `PUT` `/api/v1/catalog/medias/{serviceMediaId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.updateServiceMedia`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `serviceMediaId` (`UUID`)
- **Query params**: không

**Request Body** (`ServiceMediaUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `Boolean` | boolean |  | |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/request/ServiceMediaUpdateRequest.java`

**Response**: `ApiResponse<ServiceMediaResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceMediaResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceMediaId` | `UUID` | string (UUID) |  | |
| `url` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceMediaResponse.java`

---

### `DELETE` `/api/v1/catalog/medias/{serviceMediaId}`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.deleteServiceMedia`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceMediaId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

### `POST` `/api/v1/catalog/medias/services/{serviceId}/upload`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.uploadServiceMedia`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `serviceId` (`UUID`)
- **Query params**:
- `cover` (kiểu `boolean`, tùy chọn, default `false`)
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<ServiceMediaResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ServiceMediaResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `serviceMediaId` | `UUID` | string (UUID) |  | |
| `url` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `mediaType` | `MediaType` | string (enum) | `IMAGE`, `VIDEO`, `FILE` | |
| `cover` | `boolean` | boolean |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `service` | `UUID` | string (UUID) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `catalog-service/src/main/java/com/workgo/catalog/dto/response/ServiceMediaResponse.java`

---

### `GET` `/api/v1/catalog/medias/{serviceMediaId}/content`

- **Source**: `catalog-service/src/main/java/com/workgo/catalog/controller/ServiceMediaController.java` — `ServiceMediaController.getContent`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `serviceMediaId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/catalog/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `GET` | `/api/v1/catalog/internal/addons/services/{serviceId}` | getAllAddonsByService (`getAllAddonsByService`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalAddOnController.java` |
| `POST` | `/api/v1/catalog/internal/slots/{slotId}/hold` | holdSlot (`holdSlot`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalBookingSlotController.java` |
| `POST` | `/api/v1/catalog/internal/slots/{slotId}/confirm` | confirmSlot (`confirmSlot`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalBookingSlotController.java` |
| `POST` | `/api/v1/catalog/internal/slots/{slotId}/release` | releaseSlot (`releaseSlot`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalBookingSlotController.java` |
| `POST` | `/api/v1/catalog/internal/chat-context/{type}/{id}/verify` | verify (`verify`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalChatContextController.java` |
| `GET` | `/api/v1/catalog/internal/packages/{packageId}` | getPackage (`getPackage`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalPackageController.java` |
| `PUT` | `/api/v1/catalog/internal/providers/{providerId}/financial-restriction/receipt` | financialReceipt (`financialReceipt`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalProviderController.java` |
| `PUT` | `/api/v1/catalog/internal/providers/{providerId}/financial-restriction` | updateFinancialRestriction (`updateFinancialRestriction`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalProviderController.java` |
| `GET` | `/api/v1/catalog/internal/services/{serviceId}` | getService (`getService`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalServiceController.java` |
| `PUT` | `/api/v1/catalog/internal/services/{serviceId}/rating-stats` | updateRatingStats (`updateRatingStats`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/InternalServiceController.java` |
| `PUT` | `/api/v1/catalog/internal/providers/{id}/restrictions` | apply (`apply`) | `catalog-service/src/main/java/com/workgo/catalog/controller/internalController/ProviderRestrictionProjectionController.java` |
| `GET` | `/api/v1/catalog/internal/operations/ready` | ready (`ready`) | `catalog-service/src/main/java/com/workgo/catalog/operations/OperationsController.java` |
| `GET` | `/api/v1/catalog/internal/operations/metrics` | metrics (`metrics`) | `catalog-service/src/main/java/com/workgo/catalog/operations/OperationsController.java` |
| `POST` | `/api/v1/catalog/internal/operations/storage-probe` | probe (`probe`) | `catalog-service/src/main/java/com/workgo/catalog/operations/StorageOperations.java` |
| `GET` | `/api/v1/catalog/internal/operations/storage-metrics` | metrics (`metrics`) | `catalog-service/src/main/java/com/workgo/catalog/operations/StorageOperations.java` |

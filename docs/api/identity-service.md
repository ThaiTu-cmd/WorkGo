# API Documentation — Identity Service (`identity-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `identity-service` |
| **Port mặc định** | `8081` |
| **Context Path** | `/identity` |
| **Direct Base URL** | `http://localhost:8081/identity` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/identity` |
| **Database** | PostgreSQL (`identity_db`, port `5433`) |
| **Tổng số endpoints** | **65** (51 FE-facing + 14 Internal/Operations) trên 18 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/identity/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/identity`. Prefix `/api/v1` + context `/identity`; Gateway `StripPrefix=2`.

## A.1. AddressController
Source: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java`

### `POST` `/api/v1/identity/addresses`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java` — `AddressController.createAddress`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`AddressCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/AddressCreationRequest.java`

**Response**: `ApiResponse<AddressResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddressResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addressId` | `UUID` | string (UUID) |  | |
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AddressResponse.java`

---

### `GET` `/api/v1/identity/addresses/{addressId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java` — `AddressController.getAddress`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `addressId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<AddressResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddressResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addressId` | `UUID` | string (UUID) |  | |
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AddressResponse.java`

---

### `GET` `/api/v1/identity/addresses/my`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java` — `AddressController.getMyAddresses`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `PageResponse<AddressResponse>` trực tiếp (KHÔNG bọc `ApiResponse`). Field: `data`, `currentPage`, `pageSize`, `totalElements`, `totalPages`. `data[]` phần tử:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addressId` | `UUID` | string (UUID) |  | |
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AddressResponse.java`

---

### `PUT` `/api/v1/identity/addresses/{addressId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java` — `AddressController.updateAddress`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `addressId` (`UUID`)
- **Query params**: không

**Request Body** (`AddressUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/AddressUpdateRequest.java`

**Response**: `ApiResponse<AddressResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AddressResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `addressId` | `UUID` | string (UUID) |  | |
| `label` | `String` | string |  | |
| `contactName` | `String` | string |  | |
| `contactPhone` | `String` | string |  | |
| `line1` | `String` | string |  | |
| `ward` | `String` | string |  | |
| `district` | `String` | string |  | |
| `city` | `String` | string |  | |
| `countryCode` | `String` | string |  | |
| `latitude` | `String` | string |  | |
| `longitude` | `String` | string |  | |
| `note` | `String` | string |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AddressResponse.java`

---

### `DELETE` `/api/v1/identity/addresses/{addressId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AddressController.java` — `AddressController.deleteAddress`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `addressId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.2. AdminAuditLogController
Source: `identity-service/src/main/java/com/workgo/identity/controller/admin/AdminAuditLogController.java`

### `GET` `/api/v1/identity/admin/audit-logs`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.searchLogs`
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

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AdminActionLogResponse.java`

---

### `GET` `/api/v1/identity/admin/audit-logs/export`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/admin/AdminAuditLogController.java` — `AdminAuditLogController.exportLogs`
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

## A.3. AuthenticationController
Source: `identity-service/src/main/java/com/workgo/identity/controller/AuthenticationController.java`

### `POST` `/api/v1/identity/auth/token`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AuthenticationController.java` — `AuthenticationController.authenticate`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`AuthenticationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userName` | `String` | string |  | |
| `password` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/AuthenticationRequest.java`

**Response**: `ApiResponse<AuthenticationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AuthenticationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `token` | `String` | string |  | |
| `authenticated` | `boolean` | boolean |  | |
| `refreshToken` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AuthenticationResponse.java`

---

### `POST` `/api/v1/identity/auth/introspect`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AuthenticationController.java` — `AuthenticationController.authenticate`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`IntrospectRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `token` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/IntrospectRequest.java`

**Response**: `ApiResponse<IntrospectResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `IntrospectResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `valid` | `boolean` | boolean |  | |
| `scope` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/IntrospectResponse.java`

---

### `POST` `/api/v1/identity/auth/logout`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AuthenticationController.java` — `AuthenticationController.logout`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`LogoutRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `token` | `String` | string |  | |
| `refreshToken` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/LogoutRequest.java`

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

### `POST` `/api/v1/identity/auth/refresh`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/AuthenticationController.java` — `AuthenticationController.authenticate`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`RefreshRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `refreshToken` | `String` | string |  | |
| `requestId` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/RefreshRequest.java`

**Response**: `ApiResponse<AuthenticationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `AuthenticationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `token` | `String` | string |  | |
| `authenticated` | `boolean` | boolean |  | |
| `refreshToken` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/AuthenticationResponse.java`

---

## A.4. ProviderProfileController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java`

### `POST` `/api/v1/identity/providers`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.createProviderProfile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ProviderProfileCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/ProviderProfileCreationRequest.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.

**Response**: `ApiResponse<ProviderProfileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderProfileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/providers/myProfile`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.getMyProviderProfile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProviderProfileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderProfileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/providers/{providerId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.getProviderProfile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `providerId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProviderProfileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderProfileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/providers`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.getProvidersByStatus`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `VerificationStatus`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ProviderProfileResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ProviderProfileResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `PUT` `/api/v1/identity/providers/myProfile`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.updateMyProviderProfile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ProviderProfileUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `isAcceptingOrders` | `Boolean` | boolean |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/ProviderProfileUpdateRequest.java`

**Response**: `ApiResponse<ProviderProfileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderProfileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `PUT` `/api/v1/identity/providers/{providerId}/verification`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.updateVerificationStatus`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `providerId` (`UUID`)
- **Query params**:
- `status` (kiểu `VerificationStatus`, bắt buộc)

**Request Body**: không có.

**Response**: `ApiResponse<ProviderProfileResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderProfileResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerProfileId` | `UUID` | string (UUID) |  | |
| `providerType` | `ProviderType` | string (enum) | `INDIVIDUAL`, `COMPANY` | |
| `businessName` | `String` | string |  | |
| `bio` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `completedOrderCount` | `int` | number (integer) |  | |
| `isAcceptingOrders` | `boolean` | boolean |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `userId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderProfileResponse.java`


**Nested type `ProviderType`:**

Response chứa **enum `ProviderType`**; giá trị JSON: `INDIVIDUAL`, `COMPANY`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/ProviderType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `DELETE` `/api/v1/identity/providers/myProfile`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderProfileController.java` — `ProviderProfileController.deleteMyProviderProfile`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.5. ProviderRecoveryController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java`

### `POST` `/api/v1/identity/providers/{id}/recovery-grants`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java` — `ProviderRecoveryController.approve`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Reason`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java`

**Response**: `ProviderRecoveryGrant` trực tiếp (KHÔNG bọc `ApiResponse`). Field JSON:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `approvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reputationVersion` | `long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/ProviderRecoveryGrant.java`

---

### `POST` `/api/v1/identity/providers/{id}/recovery-completion`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java` — `ProviderRecoveryController.complete`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Reason`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java`

**Response**: raw `JsonNode`; thực tế trả về `result` của `trust-service` — `ReputationAccount`. Field JSON:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `score` | `int` | number (integer) |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/ReputationAccount.java`

---

## A.6. ProviderReputationInitializationController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderReputationInitializationController.java`

### `POST` `/api/v1/identity/providers/{id}/reputation-initialization`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderReputationInitializationController.java` — `ProviderReputationInitializationController.initialize`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Request`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/ProviderReputationInitializationController.java`

**Response**: `ApiResponse<ProviderTrustEvent>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderTrustEvent`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `approvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `deliveredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastError` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/ProviderTrustEvent.java`

---

## A.7. ProviderSanctionController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java`

### `GET` `/api/v1/identity/sanction-appeals/me`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<java.util.List<SanctionAppeal>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<SanctionAppeal>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `sanctionId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `explanation` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `String` | string |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |
| `reviewDueAt` | `Instant` | string (ISO-8601 datetime) |  | getter `getReviewDueAt` (Jackson serialization) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/SanctionAppeal.java`

---

### `GET` `/api/v1/identity/sanction-appeals/pending`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.pending`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<java.util.List<SanctionAppeal>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<SanctionAppeal>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `sanctionId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `explanation` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `String` | string |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |
| `reviewDueAt` | `Instant` | string (ISO-8601 datetime) |  | getter `getReviewDueAt` (Jackson serialization) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/SanctionAppeal.java`

---

### `GET` `/api/v1/identity/providers/{id}/sanctions`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<java.util.List<ProviderSanction>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<ProviderSanction>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `scope` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `reference` | `String` | string |  | |
| `effectiveAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revokedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revokedBy` | `UUID` | string (UUID) |  | |
| `revocationReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/ProviderSanction.java`

---

### `POST` `/api/v1/identity/providers/{id}/sanctions`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.create`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`ProviderSanctionService.Create`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `contact` | `String` | string |  | |
| `description` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

**Response**: `ApiResponse<ProviderSanction>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderSanction`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `scope` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `reference` | `String` | string |  | |
| `effectiveAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revokedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `revokedBy` | `UUID` | string (UUID) |  | |
| `revocationReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/ProviderSanction.java`

---

### `POST` `/api/v1/identity/sanctions/{id}/appeals`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.appeal`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Appeal`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `explanation` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java`

**Response**: `ApiResponse<SanctionAppeal>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `SanctionAppeal`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `sanctionId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `explanation` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `String` | string |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |
| `reviewDueAt` | `Instant` | string (ISO-8601 datetime) |  | getter `getReviewDueAt` (Jackson serialization) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/SanctionAppeal.java`

---

### `POST` `/api/v1/identity/sanction-appeals/{id}/review`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` — `ProviderSanctionController.review`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Review`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `accepted` | `boolean` | boolean |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java`

**Response**: `ApiResponse<SanctionAppeal>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `SanctionAppeal`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `sanctionId` | `UUID` | string (UUID) |  | |
| `userId` | `UUID` | string (UUID) |  | |
| `explanation` | `String` | string |  | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `String` | string |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionReason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |
| `reviewDueAt` | `Instant` | string (ISO-8601 datetime) |  | getter `getReviewDueAt` (Jackson serialization) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/SanctionAppeal.java`

---

## A.8. ProviderScoreReviewController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderScoreReviewController.java`

### `GET` `/api/v1/identity/admin/provider-score-reviews/pending`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderScoreReviewController.java` — `ProviderScoreReviewController.pending`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<ProviderScoreReviewService.Pending>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<ProviderScoreReviewService.Pending>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `score` | `int` | number (integer) |  | |
| `sourceVersion` | `long` | number (integer) |  | |
| `lowScoreSince` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/service/ProviderScoreReviewService.java`

---

### `POST` `/api/v1/identity/providers/{id}/score-review`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderScoreReviewController.java` — `ProviderScoreReviewController.review`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`ProviderScoreReviewService.Command`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `expectedReputationVersion` | `Long` | number (integer) |  | |
| `outcome` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `reference` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/service/ProviderScoreReviewService.java`

**Response**: `ApiResponse<ProviderScoreReviewService.Receipt>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Receipt`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

---

### `GET` `/api/v1/identity/providers/{id}/score-reviews`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderScoreReviewController.java` — `ProviderScoreReviewController.history`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<ProviderScoreReviewService.Receipt>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<ProviderScoreReviewService.Receipt>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

---

## A.9. ProviderVerificationController
Source: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java`

### `POST` `/api/v1/identity/provider-verifications`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.submitVerification`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ProviderVerificationCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/ProviderVerificationCreationRequest.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.

**Response**: `ApiResponse<ProviderVerificationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderVerificationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerVerificationId` | `UUID` | string (UUID) |  | |
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerProfileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderVerificationResponse.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/provider-verifications/my`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.getMyVerifications`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ProviderVerificationResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ProviderVerificationResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerVerificationId` | `UUID` | string (UUID) |  | |
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerProfileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderVerificationResponse.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/provider-verifications/{verificationId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.getVerification`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `verificationId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProviderVerificationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderVerificationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerVerificationId` | `UUID` | string (UUID) |  | |
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerProfileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderVerificationResponse.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `GET` `/api/v1/identity/provider-verifications`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.getVerificationsByStatus`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `VerificationStatus`, tùy chọn, default `PENDING`)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ProviderVerificationResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ProviderVerificationResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerVerificationId` | `UUID` | string (UUID) |  | |
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerProfileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderVerificationResponse.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `PUT` `/api/v1/identity/provider-verifications/{verificationId}/review`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.reviewVerification`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `verificationId` (`UUID`)
- **Query params**: không

**Request Body** (`ProviderVerificationReviewRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/ProviderVerificationReviewRequest.java`


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

**Response**: `ApiResponse<ProviderVerificationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProviderVerificationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerVerificationId` | `UUID` | string (UUID) |  | |
| `verificationType` | `VerificationType` | string (enum) | `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT` | |
| `documentType` | `String` | string |  | |
| `verificationStatus` | `VerificationStatus` | string (enum) | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED` | |
| `submittedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `verifiedBy` | `UUID` | string (UUID) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerProfileId` | `UUID` | string (UUID) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/ProviderVerificationResponse.java`


**Nested type `VerificationType`:**

Response chứa **enum `VerificationType`**; giá trị JSON: `IDENTITY_CARD`, `BUSINESS_LICENSE`, `TAX_CODE`, `PROFESSIONAL_CERT`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationType.java`.


**Nested type `VerificationStatus`:**

Response chứa **enum `VerificationStatus`**; giá trị JSON: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/VerificationStatus.java`.

---

### `DELETE` `/api/v1/identity/provider-verifications/{verificationId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/ProviderVerificationController.java` — `ProviderVerificationController.deleteVerification`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `verificationId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.10. SecuritySupportController
Source: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

### `POST` `/api/v1/identity/support/security-access`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java` — `SecuritySupportController.create`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`Create`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `contact` | `String` | string |  | |
| `description` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

**Response**: `ApiResponse<Receipt>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Receipt`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java`

---

### `GET` `/api/v1/identity/admin/security-support`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/SecuritySupportController.java` — `SecuritySupportController.pending`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<SecuritySupportRequest>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<SecuritySupportRequest>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `contact` | `String` | string |  | |
| `description` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/entity/SecuritySupportRequest.java`

---

## A.11. UserController
Source: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java`

### `POST` `/api/v1/identity/users/registration`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.createUser`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`UserCreationRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `password` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `email` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/UserCreationRequest.java`

**Response**: `ApiResponse<UserCreationResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserCreationResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserCreationResponse.java`

---

### `GET` `/api/v1/identity/users/myInfo`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.getMyInfo`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `GET` `/api/v1/identity/users`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.getUsers`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `10`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<UserResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<UserResponse>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `GET` `/api/v1/identity/users/{userId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.getUser`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `userId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `PUT` `/api/v1/identity/users/{userId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.updateUser`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `userId` (`UUID`)
- **Query params**: không

**Request Body** (`AdminUserUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/AdminUserUpdateRequest.java`

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `POST` `/api/v1/identity/users/{userId}/roles/grant`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.grantRole`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `userId` (`UUID`)
- **Query params**: không

**Request Body** (`RoleChangeRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/RoleChangeRequest.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `POST` `/api/v1/identity/users/{userId}/roles/revoke`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.revokeRole`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `userId` (`UUID`)
- **Query params**: không

**Request Body** (`RoleChangeRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/RoleChangeRequest.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `PUT` `/api/v1/identity/users/myInfo`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.updateMyInfo`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`UserUpdateRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/UserUpdateRequest.java`

**Response**: `ApiResponse<UserResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `UserResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `firstName` | `String` | string |  | |
| `lastName` | `String` | string |  | |
| `userName` | `String` | string |  | |
| `email` | `String` | string |  | |
| `phone` | `String` | string |  | |
| `status` | `UserStatus` | string (enum) | `ACTIVE`, `DISABLE` | |
| `avatarUrl` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `roles` | `Set<RoleResponse>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/UserResponse.java`


**Nested type `UserStatus`:**

Response chứa **enum `UserStatus`**; giá trị JSON: `ACTIVE`, `DISABLE`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/UserStatus.java`.


**Nested type `RoleResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `roleName` | `RoleName` | string (enum) | `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN` | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/RoleResponse.java`


**Nested type `RoleName`:**

Response chứa **enum `RoleName`**; giá trị JSON: `ADMIN`, `CLIENT`, `PROVIDER`, `SUPER_ADMIN`. Source `identity-service/src/main/java/com/workgo/identity/enumeration/RoleName.java`.

---

### `DELETE` `/api/v1/identity/users/{userId}`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/UserController.java` — `UserController.deleteUser`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `userId` (`UUID`)
- **Query params**: không

**Request Body** (`AccountLockRequest`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/request/AccountLockRequest.java`

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

## A.12. VerificationDocumentController
Source: `identity-service/src/main/java/com/workgo/identity/controller/VerificationDocumentController.java`

### `POST` `/api/v1/identity/provider-verifications/{verificationId}/documents`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/VerificationDocumentController.java` — `VerificationDocumentController.upload`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `verificationId` (`UUID`)
- **Query params**:
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<VerificationDocumentResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `VerificationDocumentResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `verificationDocumentId` | `UUID` | string (UUID) |  | |
| `originalName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/VerificationDocumentResponse.java`

---

### `GET` `/api/v1/identity/provider-verifications/{verificationId}/documents`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/VerificationDocumentController.java` — `VerificationDocumentController.getDocuments`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `verificationId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<VerificationDocumentResponse>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<VerificationDocumentResponse>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `verificationDocumentId` | `UUID` | string (UUID) |  | |
| `originalName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `getId` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/VerificationDocumentResponse.java`

---

### `GET` `/api/v1/identity/provider-verifications/{verificationId}/documents/{documentId}/download-url`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/VerificationDocumentController.java` — `VerificationDocumentController.createDownloadUrl`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `verificationId` (`UUID`)
- `documentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<FileDownloadUrlResponse>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `FileDownloadUrlResponse`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `identity-service/src/main/java/com/workgo/identity/dto/response/FileDownloadUrlResponse.java`

---

### `GET` `/api/v1/identity/provider-verifications/documents/{documentId}/content`

- **Source**: `identity-service/src/main/java/com/workgo/identity/controller/VerificationDocumentController.java` — `VerificationDocumentController.download`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `documentId` (`UUID`)
- **Query params**:
- `expires` (kiểu `long`, bắt buộc)
- `signature` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/identity/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `GET` | `/api/v1/identity/internal/recovery-grants/{id}` | get (`get`) | `identity-service/src/main/java/com/workgo/identity/controller/ProviderRecoveryController.java` |
| `GET` | `/api/v1/identity/internal/providers/{id}/admission` | admission (`admission`) | `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` |
| `GET` | `/api/v1/identity/internal/users/{id}/payout-eligibility` | payout (`payout`) | `identity-service/src/main/java/com/workgo/identity/controller/ProviderSanctionController.java` |
| `PUT` | `/api/v1/identity/internal/providers/by-user/{userId}/financial-restriction/receipt` | financialReceipt (`financialReceipt`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalProviderProfileController.java` |
| `GET` | `/api/v1/identity/internal/providers/{providerId}` | getProviderProfile (`getProviderProfile`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalProviderProfileController.java` |
| `PUT` | `/api/v1/identity/internal/providers/{providerId}/rating-stats` | updateRatingStats (`updateRatingStats`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalProviderProfileController.java` |
| `PUT` | `/api/v1/identity/internal/providers/by-user/{userId}/financial-restriction` | updateFinancialRestriction (`updateFinancialRestriction`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalProviderProfileController.java` |
| `GET` | `/api/v1/identity/internal/providers/by-user/{id}` | get (`get`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalProviderUserController.java` |
| `PUT` | `/api/v1/identity/internal/providers/{id}/reputation` | apply (`apply`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalReputationController.java` |
| `GET` | `/api/v1/identity/internal/users/{id}/active` | active (`active`) | `identity-service/src/main/java/com/workgo/identity/controller/internal/InternalUserStatusController.java` |
| `GET` | `/api/v1/identity/internal/operations/ready` | ready (`ready`) | `identity-service/src/main/java/com/workgo/identity/operations/OperationsController.java` |
| `GET` | `/api/v1/identity/internal/operations/metrics` | metrics (`metrics`) | `identity-service/src/main/java/com/workgo/identity/operations/OperationsController.java` |
| `POST` | `/api/v1/identity/internal/operations/storage-probe` | probe (`probe`) | `identity-service/src/main/java/com/workgo/identity/operations/StorageOperations.java` |
| `GET` | `/api/v1/identity/internal/operations/storage-metrics` | metrics (`metrics`) | `identity-service/src/main/java/com/workgo/identity/operations/StorageOperations.java` |

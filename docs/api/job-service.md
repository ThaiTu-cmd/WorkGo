# API Documentation — Job Service (`job-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `job-service` |
| **Port mặc định** | `8085` |
| **Context Path** | `/job` |
| **Direct Base URL** | `http://localhost:8085/job` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/job` |
| **Database** | PostgreSQL (`job_db`, port `5437`) |
| **Tổng số endpoints** | **35** (27 FE-facing + 8 Internal/Operations) trên 10 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/job/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/job`. Prefix `/api/v1` + context `/job`; Gateway `StripPrefix=2`.

## A.1. ApplicationController
Source: `job-service/src/main/java/com/workgo/job/controller/ApplicationController.java`

### `POST` `/api/v1/job/jobs/{id}/applications`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ApplicationController.java` — `ApplicationController.apply`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`ApplicationCreateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `message` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/ApplicationCreateReq.java`

**Response**: `ApiResponse<ApplicationDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ApplicationDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `applicationId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `message` | `String` | string |  | |
| `status` | `ApplicationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `provider` | `ProviderBasicDto` | object |  | |
| `proposals` | `List<ProposalDto>` | array |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ApplicationDto.java`


**Nested type `ApplicationStatus`:**

Response chứa **enum `ApplicationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ApplicationStatus.java`.


**Nested type `ProviderBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProviderBasicDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

### `GET` `/api/v1/job/jobs/{id}/applications`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ApplicationController.java` — `ApplicationController.forJob`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ApplicationDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ApplicationDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `applicationId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `message` | `String` | string |  | |
| `status` | `ApplicationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `provider` | `ProviderBasicDto` | object |  | |
| `proposals` | `List<ProposalDto>` | array |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ApplicationDto.java`


**Nested type `ApplicationStatus`:**

Response chứa **enum `ApplicationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ApplicationStatus.java`.


**Nested type `ProviderBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProviderBasicDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

### `GET` `/api/v1/job/applications/my-applications`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ApplicationController.java` — `ApplicationController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ApplicationDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ApplicationDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `applicationId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `message` | `String` | string |  | |
| `status` | `ApplicationStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `provider` | `ProviderBasicDto` | object |  | |
| `proposals` | `List<ProposalDto>` | array |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ApplicationDto.java`


**Nested type `ApplicationStatus`:**

Response chứa **enum `ApplicationStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ApplicationStatus.java`.


**Nested type `ProviderBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProviderBasicDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

## A.2. JobAdminController
Source: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java`

### `GET` `/api/v1/job/admin/jobs/{id}`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.detail`
- **Quyền / Auth**: `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<JobSnapshot>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobSnapshot`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `job` | `JobSummaryDto` | object |  | |
| `version` | `Long` | number (integer) |  | |
| `moderationHidden` | `boolean` | boolean |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java`


**Nested type `JobSummaryDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `applicationCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobSummaryDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.

---

### `PUT, PATCH` `/api/v1/job/admin/jobs/{id}/moderation`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.moderate`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Moderation`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `hidden` | `Boolean` | boolean |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java`

**Response**: `ApiResponse<ModerationResult>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ModerationResult`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `hidden` | `boolean` | boolean |  | |
| `version` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java`

---

### `GET` `/api/v1/job/admin/jobs`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.list`
- **Quyền / Auth**: `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `clientId` (kiểu `UUID`, tùy chọn)
- `categoryId` (kiểu `UUID`, tùy chọn)
- `status` (kiểu `com.workgo.job.enumeration.JobStatus`, tùy chọn)
- `executionType` (kiểu `com.workgo.job.enumeration.ExecutionType`, tùy chọn)
- `hidden` (kiểu `Boolean`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)

**Request Body**: không có.

**Response**: `ApiResponse<Page<JobSnapshot>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<JobSnapshot>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `job` | `JobSummaryDto` | object |  | |
| `version` | `Long` | number (integer) |  | |
| `moderationHidden` | `boolean` | boolean |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java`


**Nested type `JobSummaryDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `applicationCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobSummaryDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.

---

### `GET` `/api/v1/job/admin/jobs/{id}/history`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.history`
- **Quyền / Auth**: `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `50`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<com.workgo.job.service.AuditQueryService.AuditRecord>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<com.workgo.job.service.AuditQueryService.AuditRecord>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `action` | `String` | string |  | |
| `targetType` | `String` | string |  | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `beforeState` | `String` | string |  | |
| `afterState` | `String` | string |  | |
| `correlationId` | `String` | string |  | |
| `source` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/service/AuditQueryService.java`

---

### `GET` `/api/v1/job/admin/audit-logs/export`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.exportAudit`
- **Quyền / Auth**: `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `targetId` (kiểu `UUID`, tùy chọn)
- `actorId` (kiểu `UUID`, tùy chọn)
- `action` (kiểu `String`, tùy chọn)
- `targetType` (kiểu `String`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, bắt buộc)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, bắt buộc)
- `cursor` (kiểu `int`, tùy chọn, default `0`)
- `limit` (kiểu `int`, tùy chọn, default `1000`)

**Request Body**: không có.

**Response**: raw `String`.

---

### `GET` `/api/v1/job/admin/audit-logs`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobAdminController.java` — `JobAdminController.audit`
- **Quyền / Auth**: `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `targetId` (kiểu `UUID`, tùy chọn)
- `actorId` (kiểu `UUID`, tùy chọn)
- `action` (kiểu `String`, tùy chọn)
- `targetType` (kiểu `String`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `50`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<com.workgo.job.service.AuditQueryService.AuditRecord>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<com.workgo.job.service.AuditQueryService.AuditRecord>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `action` | `String` | string |  | |
| `targetType` | `String` | string |  | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `beforeState` | `String` | string |  | |
| `afterState` | `String` | string |  | |
| `correlationId` | `String` | string |  | |
| `source` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/service/AuditQueryService.java`

---

## A.3. JobController
Source: `job-service/src/main/java/com/workgo/job/controller/JobController.java`

### `POST` `/api/v1/job/jobs/drafts`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.draft`
- **Quyền / Auth**: `ROLE_CLIENT`; service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`JobCreateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List< JobAttachmentReq>` | array |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/JobCreateReq.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobAttachmentReq`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/JobAttachmentReq.java`

**Response**: `ApiResponse<JobDetailDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobDetailDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List<JobAttachmentDto>` | array |  | |
| `client` | `ClientBasicDto` | object |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobDetailDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.


**Nested type `JobAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`


**Nested type `ClientBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ClientBasicDto.java`

---

### `GET` `/api/v1/job/jobs/receipt`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.receipt`
- **Quyền / Auth**: `ROLE_CLIENT`; service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `key` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: `ApiResponse<JobDetailDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobDetailDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List<JobAttachmentDto>` | array |  | |
| `client` | `ClientBasicDto` | object |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobDetailDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.


**Nested type `JobAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`


**Nested type `ClientBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ClientBasicDto.java`

---

### `GET` `/api/v1/job/jobs`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.search`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `keyword` (kiểu `String`, tùy chọn)
- `categoryId` (kiểu `UUID`, tùy chọn)
- `executionType` (kiểu `ExecutionType`, tùy chọn)
- `minBudget` (kiểu `BigDecimal`, tùy chọn)
- `maxBudget` (kiểu `BigDecimal`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<JobSummaryDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<JobSummaryDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `applicationCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobSummaryDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.

---

### `GET` `/api/v1/job/jobs/my-jobs`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<JobSummaryDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<JobSummaryDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `applicationCount` | `long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobSummaryDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.

---

### `GET` `/api/v1/job/jobs/{id}`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.detail`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<JobDetailDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobDetailDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List<JobAttachmentDto>` | array |  | |
| `client` | `ClientBasicDto` | object |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobDetailDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.


**Nested type `JobAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`


**Nested type `ClientBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ClientBasicDto.java`

---

### `POST` `/api/v1/job/jobs`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.create`
- **Quyền / Auth**: `ROLE_CLIENT`; service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Idempotency-Key` (tùy chọn, kiểu `String`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`JobCreateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List< JobAttachmentReq>` | array |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/JobCreateReq.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobAttachmentReq`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/JobAttachmentReq.java`

**Response**: `ApiResponse<JobDetailDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobDetailDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List<JobAttachmentDto>` | array |  | |
| `client` | `ClientBasicDto` | object |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobDetailDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.


**Nested type `JobAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`


**Nested type `ClientBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ClientBasicDto.java`

---

### `PUT` `/api/v1/job/jobs/{id}`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.update`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`JobUpdateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/JobUpdateReq.java`


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.

**Response**: `ApiResponse<JobDetailDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobDetailDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `jobId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `categoryId` | `UUID` | string (UUID) |  | |
| `title` | `String` | string |  | |
| `description` | `String` | string |  | |
| `budgetMin` | `BigDecimal` | number |  | |
| `budgetMax` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `executionType` | `ExecutionType` | string (enum) | `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY` | |
| `locationSnapshot` | `String` | string |  | |
| `deadlineAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `JobStatus` | string (enum) | `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachments` | `List<JobAttachmentDto>` | array |  | |
| `client` | `ClientBasicDto` | object |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobDetailDto.java`


**Nested type `ExecutionType`:**

Response chứa **enum `ExecutionType`**; giá trị JSON: `DIGITAL`, `ONSITE`, `APPOINTMENT`, `HOURLY`, `PROJECT`, `DELIVERY`. Source `job-service/src/main/java/com/workgo/job/enumeration/ExecutionType.java`.


**Nested type `JobStatus`:**

Response chứa **enum `JobStatus`**; giá trị JSON: `OPEN`, `PAUSED`, `CLOSED`, `CANCELLED`, `EXPIRED`. Source `job-service/src/main/java/com/workgo/job/enumeration/JobStatus.java`.


**Nested type `JobAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`


**Nested type `ClientBasicDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `displayName` | `String` | string |  | |
| `avatarUrl` | `String` | string |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ClientBasicDto.java`

---

### `DELETE` `/api/v1/job/jobs/{id}`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.delete`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Void>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: không có (`null`/bỏ qua).

---

### `POST` `/api/v1/job/jobs/{id}/attachments`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.uploadAttachment`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<JobAttachmentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `JobAttachmentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `attachmentId` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `id` | `UUID` | string (UUID) |  | alias serialization (getter `id` annotated `@JsonProperty("id")`) |
| `mime` | `String` | string |  | alias serialization (getter `mime` annotated `@JsonProperty("mime")`) |
| `size` | `Long` | number (integer) |  | alias serialization (getter `size` annotated `@JsonProperty("size")`) |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/JobAttachmentDto.java`

---

### `GET` `/api/v1/job/jobs/{id}/attachments/{attachmentId}/download-url`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.downloadAttachment`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- `attachmentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<JobAttachmentService.Download>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Download`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/service/JobAttachmentService.java`

---

### `GET` `/api/v1/job/jobs/attachments/{attachmentId}/content`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/JobController.java` — `JobController.attachmentContent`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `attachmentId` (`UUID`)
- **Query params**:
- `expires` (kiểu `long`, bắt buộc)
- `signature` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

## A.4. ProposalController
Source: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java`

### `POST` `/api/v1/job/applications/{id}/proposal`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.submit`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`ProposalSubmitReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `price` | `BigDecimal` | number |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/request/ProposalSubmitReq.java`

**Response**: `ApiResponse<ProposalDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProposalDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

### `POST` `/api/v1/job/proposals/{id}/reward-quote`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.preview`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`, `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<com.fasterxml.jackson.databind.JsonNode>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: reward quote **`OrderRewardQuoteService.Quote`** (trả JSON runtime; type Java khai báo `JsonNode`). Field `result`:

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

### `POST` `/api/v1/job/proposals/{id}/accept`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.accept`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProposalAcceptanceDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProposalAcceptanceDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposal` | `ProposalDto` | object |  | |
| `orderSyncStatus` | `OrderSyncStatus` | string (enum) | `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED` | |
| `orderId` | `UUID` | string (UUID) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalAcceptanceDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.


**Nested type `OrderSyncStatus`:**

Response chứa **enum `OrderSyncStatus`**; giá trị JSON: `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED`. Source `job-service/src/main/java/com/workgo/job/enumeration/OrderSyncStatus.java`.

---

### `POST` `/api/v1/job/proposals/{id}/reject`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.reject`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProposalDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProposalDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

### `GET` `/api/v1/job/jobs/{id}/proposals`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.forJob`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ProposalDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ProposalDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.

---

### `GET` `/api/v1/job/proposals/{id}/order-sync`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.orderSync`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProposalAcceptanceDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProposalAcceptanceDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposal` | `ProposalDto` | object |  | |
| `orderSyncStatus` | `OrderSyncStatus` | string (enum) | `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED` | |
| `orderId` | `UUID` | string (UUID) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalAcceptanceDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.


**Nested type `OrderSyncStatus`:**

Response chứa **enum `OrderSyncStatus`**; giá trị JSON: `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED`. Source `job-service/src/main/java/com/workgo/job/enumeration/OrderSyncStatus.java`.

---

### `POST` `/api/v1/job/proposals/{id}/order-retry`

- **Source**: `job-service/src/main/java/com/workgo/job/controller/ProposalController.java` — `ProposalController.retryOrder`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_CLIENT`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ProposalAcceptanceDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ProposalAcceptanceDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposal` | `ProposalDto` | object |  | |
| `orderSyncStatus` | `OrderSyncStatus` | string (enum) | `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED` | |
| `orderId` | `UUID` | string (UUID) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalAcceptanceDto.java`


**Nested type `ProposalDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `proposalId` | `UUID` | string (UUID) |  | |
| `jobId` | `UUID` | string (UUID) |  | |
| `applicationId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `price` | `BigDecimal` | number |  | |
| `currency` | `String` | string |  | |
| `estimatedDays` | `Integer` | number (integer) |  | |
| `message` | `String` | string |  | |
| `terms` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `status` | `ProposalStatus` | string (enum) | `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `job-service/src/main/java/com/workgo/job/dto/response/ProposalDto.java`


**Nested type `ProposalStatus`:**

Response chứa **enum `ProposalStatus`**; giá trị JSON: `PENDING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `WITHDRAWN`. Source `job-service/src/main/java/com/workgo/job/enumeration/ProposalStatus.java`.


**Nested type `OrderSyncStatus`:**

Response chứa **enum `OrderSyncStatus`**; giá trị JSON: `PENDING`, `PROCESSING`, `RETRY`, `SUCCEEDED`, `FAILED`. Source `job-service/src/main/java/com/workgo/job/enumeration/OrderSyncStatus.java`.

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/job/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `POST` | `/api/v1/job/internal/chat-context/{type}/{id}/verify` | verify (`verify`) | `job-service/src/main/java/com/workgo/job/controller/InternalChatContextController.java` |
| `GET` | `/api/v1/job/internal/jobs/{id}` | job (`job`) | `job-service/src/main/java/com/workgo/job/controller/InternalJobController.java` |
| `GET` | `/api/v1/job/internal/proposals/{id}` | getProposal (`getProposal`) | `job-service/src/main/java/com/workgo/job/controller/InternalProposalController.java` |
| `PUT` | `/api/v1/job/internal/providers/{id}/restrictions` | change (`change`) | `job-service/src/main/java/com/workgo/job/controller/ProviderRestrictionController.java` |
| `GET` | `/api/v1/job/internal/operations/ready` | ready (`ready`) | `job-service/src/main/java/com/workgo/job/operations/OperationsController.java` |
| `GET` | `/api/v1/job/internal/operations/metrics` | metrics (`metrics`) | `job-service/src/main/java/com/workgo/job/operations/OperationsController.java` |
| `POST` | `/api/v1/job/internal/operations/storage-probe` | probe (`probe`) | `job-service/src/main/java/com/workgo/job/operations/StorageOperations.java` |
| `GET` | `/api/v1/job/internal/operations/storage-metrics` | metrics (`metrics`) | `job-service/src/main/java/com/workgo/job/operations/StorageOperations.java` |

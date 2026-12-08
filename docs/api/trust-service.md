# API Documentation — Trust Service (`trust-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `trust-service` |
| **Port mặc định** | `8087` |
| **Context Path** | `/trust` |
| **Direct Base URL** | `http://localhost:8087/trust` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/trust` |
| **Database** | PostgreSQL (`trust_db`, port `5438`) |
| **Tổng số endpoints** | **61** (45 FE-facing + 16 Internal/Operations) trên 13 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/trust/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/trust`. Prefix `/api/v1` + context `/trust`; Gateway `StripPrefix=2`.

## A.1. DisputeController
Source: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java`

### `GET` `/api/v1/trust/disputes/{id}/decision`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.decision`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<DecisionProgress>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DecisionProgress`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `effectiveAt` | `java.time.Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `paymentStatus` | `String` | string |  | |
| `orderStatus` | `String` | string |  | |
| `executionStatus` | `String` | string |  | |
| `timerStatus` | `String` | string |  | |
| `lastError` | `String` | string |  | |
| `terminalConflict` | `boolean` | boolean |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java`

---

### `POST` `/api/v1/trust/disputes`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.create`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`DisputeCreateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/DisputeCreateReq.java`

**Response**: `ApiResponse<DisputeDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `caseType` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/DisputeDto.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `POST` `/api/v1/trust/disputes/onsite/contacts`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.recordOnsiteContact`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OnsiteContactNoticeReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `channel` | `String` | string |  | |
| `note` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/OnsiteContactNoticeReq.java`

**Response**: `ApiResponse<OnsiteIncidentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteIncidentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `incidentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `status` | `String` | string |  | |
| `contactRequired` | `boolean` | boolean |  | |
| `contactAttempts` | `int` | number (integer) |  | |
| `firstContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `rescheduleProposedByRole` | `String` | string |  | |
| `clientConfirmedReschedule` | `boolean` | boolean |  | |
| `providerConfirmedReschedule` | `boolean` | boolean |  | |
| `rescheduleStatus` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `forceMajeure` | `boolean` | boolean |  | |
| `allegationSummary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `incidentReportedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `conclusionStatus` | `String` | string |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `concludedFaultParty` | `String` | string |  | |
| `concludedFaultType` | `String` | string |  | |
| `financialStatus` | `String` | string |  | |
| `applicableCancellationFee` | `long` | number (integer) |  | |
| `arrivalFee` | `long` | number (integer) |  | |
| `notices` | `List<ProgressNoticeDto>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OnsiteIncidentDto.java`


**Nested type `ProgressNoticeDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `noticeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `noticeType` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `summary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `contactAttemptNo` | `int` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ProgressNoticeDto.java`

---

### `POST` `/api/v1/trust/disputes/onsite/reschedule/propose`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.proposeOnsiteReschedule`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OnsiteRescheduleReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `proposedStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/OnsiteRescheduleReq.java`

**Response**: `ApiResponse<OnsiteIncidentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteIncidentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `incidentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `status` | `String` | string |  | |
| `contactRequired` | `boolean` | boolean |  | |
| `contactAttempts` | `int` | number (integer) |  | |
| `firstContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `rescheduleProposedByRole` | `String` | string |  | |
| `clientConfirmedReschedule` | `boolean` | boolean |  | |
| `providerConfirmedReschedule` | `boolean` | boolean |  | |
| `rescheduleStatus` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `forceMajeure` | `boolean` | boolean |  | |
| `allegationSummary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `incidentReportedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `conclusionStatus` | `String` | string |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `concludedFaultParty` | `String` | string |  | |
| `concludedFaultType` | `String` | string |  | |
| `financialStatus` | `String` | string |  | |
| `applicableCancellationFee` | `long` | number (integer) |  | |
| `arrivalFee` | `long` | number (integer) |  | |
| `notices` | `List<ProgressNoticeDto>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OnsiteIncidentDto.java`


**Nested type `ProgressNoticeDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `noticeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `noticeType` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `summary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `contactAttemptNo` | `int` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ProgressNoticeDto.java`

---

### `POST` `/api/v1/trust/disputes/onsite/reschedule/confirm`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.confirmOnsiteReschedule`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OnsiteRescheduleReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `proposedStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/OnsiteRescheduleReq.java`

**Response**: `ApiResponse<OnsiteIncidentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteIncidentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `incidentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `status` | `String` | string |  | |
| `contactRequired` | `boolean` | boolean |  | |
| `contactAttempts` | `int` | number (integer) |  | |
| `firstContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `rescheduleProposedByRole` | `String` | string |  | |
| `clientConfirmedReschedule` | `boolean` | boolean |  | |
| `providerConfirmedReschedule` | `boolean` | boolean |  | |
| `rescheduleStatus` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `forceMajeure` | `boolean` | boolean |  | |
| `allegationSummary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `incidentReportedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `conclusionStatus` | `String` | string |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `concludedFaultParty` | `String` | string |  | |
| `concludedFaultType` | `String` | string |  | |
| `financialStatus` | `String` | string |  | |
| `applicableCancellationFee` | `long` | number (integer) |  | |
| `arrivalFee` | `long` | number (integer) |  | |
| `notices` | `List<ProgressNoticeDto>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OnsiteIncidentDto.java`


**Nested type `ProgressNoticeDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `noticeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `noticeType` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `summary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `contactAttemptNo` | `int` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ProgressNoticeDto.java`

---

### `POST` `/api/v1/trust/disputes/onsite/incidents`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.reportOnsiteIncident`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`OnsiteIncidentReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `incidentAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `forceMajeure` | `Boolean` | boolean |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/OnsiteIncidentReq.java`

**Response**: `ApiResponse<OnsiteIncidentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteIncidentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `incidentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `status` | `String` | string |  | |
| `contactRequired` | `boolean` | boolean |  | |
| `contactAttempts` | `int` | number (integer) |  | |
| `firstContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `rescheduleProposedByRole` | `String` | string |  | |
| `clientConfirmedReschedule` | `boolean` | boolean |  | |
| `providerConfirmedReschedule` | `boolean` | boolean |  | |
| `rescheduleStatus` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `forceMajeure` | `boolean` | boolean |  | |
| `allegationSummary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `incidentReportedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `conclusionStatus` | `String` | string |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `concludedFaultParty` | `String` | string |  | |
| `concludedFaultType` | `String` | string |  | |
| `financialStatus` | `String` | string |  | |
| `applicableCancellationFee` | `long` | number (integer) |  | |
| `arrivalFee` | `long` | number (integer) |  | |
| `notices` | `List<ProgressNoticeDto>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OnsiteIncidentDto.java`


**Nested type `ProgressNoticeDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `noticeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `noticeType` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `summary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `contactAttemptNo` | `int` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ProgressNoticeDto.java`

---

### `GET` `/api/v1/trust/disputes/orders/{id}/onsite-incident`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.getOnsiteIncident`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OnsiteIncidentDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OnsiteIncidentDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `incidentId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `incidentType` | `String` | string |  | |
| `status` | `String` | string |  | |
| `contactRequired` | `boolean` | boolean |  | |
| `contactAttempts` | `int` | number (integer) |  | |
| `firstContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastContactAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `originalScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `effectiveScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledStart` | `Instant` | string (ISO-8601 datetime) |  | |
| `proposedScheduledEnd` | `Instant` | string (ISO-8601 datetime) |  | |
| `rescheduleProposedByRole` | `String` | string |  | |
| `clientConfirmedReschedule` | `boolean` | boolean |  | |
| `providerConfirmedReschedule` | `boolean` | boolean |  | |
| `rescheduleStatus` | `String` | string |  | |
| `allegedFaultParty` | `String` | string |  | |
| `forceMajeure` | `boolean` | boolean |  | |
| `allegationSummary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `locationSignal` | `String` | string |  | |
| `incidentReportedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `conclusionStatus` | `String` | string |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `concludedFaultParty` | `String` | string |  | |
| `concludedFaultType` | `String` | string |  | |
| `financialStatus` | `String` | string |  | |
| `applicableCancellationFee` | `long` | number (integer) |  | |
| `arrivalFee` | `long` | number (integer) |  | |
| `notices` | `List<ProgressNoticeDto>` | array |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OnsiteIncidentDto.java`


**Nested type `ProgressNoticeDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `noticeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `noticeType` | `String` | string |  | |
| `occurredAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `summary` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `contactAttemptNo` | `int` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ProgressNoticeDto.java`

---

### `POST` `/api/v1/trust/disputes/{id}/cancel`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.cancel`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`DisputeCancelReq`, tùy chọn):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `note` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/DisputeCancelReq.java`

**Response**: `ApiResponse<DisputeDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `caseType` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/DisputeDto.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `GET` `/api/v1/trust/disputes/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.get`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<DisputeDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `caseType` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/DisputeDto.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `GET` `/api/v1/trust/disputes/orders/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.order`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<DisputeDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<DisputeDto>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `caseType` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/DisputeDto.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `GET` `/api/v1/trust/disputes/my-disputes`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/DisputeController.java` — `DisputeController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `DisputeStatus`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<DisputeDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<DisputeDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `version` | `Long` | number (integer) |  | |
| `caseType` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/DisputeDto.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

## A.2. PrivateEvidenceController
Source: `trust-service/src/main/java/com/workgo/trust/controller/PrivateEvidenceController.java`

### `POST` `/api/v1/trust/disputes/{id}/evidence`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/PrivateEvidenceController.java` — `PrivateEvidenceController.upload`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<PrivateEvidence>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PrivateEvidence`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `uploaderId` | `UUID` | string (UUID) |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `long` | number (integer) |  | |
| `checksum` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `storageKey` | `String` | string |  | |
| `originalName` | `String` | string |  | |
| `status` | `String` | string |  | |
| `evidenceHold` | `boolean` | boolean |  | |
| `retentionUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |
| `sha256` | `String` | string |  | alias serialization (getter `getSha256` annotated `@JsonProperty("sha256")`) |
| `effectiveStorageKey` | `String` | string |  | getter `getEffectiveStorageKey` (Jackson serialization) |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/PrivateEvidence.java`

---

### `GET` `/api/v1/trust/disputes/{id}/evidence`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/PrivateEvidenceController.java` — `PrivateEvidenceController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<PrivateEvidence>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<PrivateEvidence>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `uploaderId` | `UUID` | string (UUID) |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `long` | number (integer) |  | |
| `checksum` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `storageKey` | `String` | string |  | |
| `originalName` | `String` | string |  | |
| `status` | `String` | string |  | |
| `evidenceHold` | `boolean` | boolean |  | |
| `retentionUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `mime` | `String` | string |  | alias serialization (getter `getMime` annotated `@JsonProperty("mime")`) |
| `size` | `long` | number (integer) |  | alias serialization (getter `getSize` annotated `@JsonProperty("size")`) |
| `sha256` | `String` | string |  | alias serialization (getter `getSha256` annotated `@JsonProperty("sha256")`) |
| `effectiveStorageKey` | `String` | string |  | getter `getEffectiveStorageKey` (Jackson serialization) |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/PrivateEvidence.java`

---

### `GET` `/api/v1/trust/evidence/{id}/download-url`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/PrivateEvidenceController.java` — `PrivateEvidenceController.download`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<PrivateEvidenceService.Download>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Download`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/service/PrivateEvidenceService.java`

---

### `GET` `/api/v1/trust/evidence/{id}/content`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/PrivateEvidenceController.java` — `PrivateEvidenceController.content`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `expires` (kiểu `long`, bắt buộc)
- `signature` (kiểu `String`, bắt buộc)

**Request Body**: không có.

**Response**: raw `byte[]` / stream file (KHÔNG bọc `ApiResponse`); header `Content-Type`/`Content-Disposition` do service set. Field JSON không áp dụng.

---

## A.3. ReportController
Source: `trust-service/src/main/java/com/workgo/trust/controller/ReportController.java`

### `POST` `/api/v1/trust/reports`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReportController.java` — `ReportController.create`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ReportReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/ReportReq.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.

**Response**: `ApiResponse<ReportDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ReportDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReportDto.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

### `GET` `/api/v1/trust/reports/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReportController.java` — `ReportController.get`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<ReportDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ReportDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReportDto.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

### `GET` `/api/v1/trust/reports/my-reports`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReportController.java` — `ReportController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `ReportStatus`, tùy chọn)
- `targetType` (kiểu `ReportTargetType`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ReportDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ReportDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReportDto.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

## A.4. ReputationController
Source: `trust-service/src/main/java/com/workgo/trust/controller/ReputationController.java`

### `GET` `/api/v1/trust/providers/{id}/reputation`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReputationController.java` — `ReputationController.score`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Score>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Score`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `providerId` | `UUID` | string (UUID) |  | |
| `score` | `int` | number (integer) |  | |
| `policyVersion` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/ReputationController.java`

---

### `GET` `/api/v1/trust/reputation/me/ledger`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReputationController.java` — `ReputationController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT); service `@PreAuthorize` yêu cầu `ROLE_PROVIDER`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<ReputationLedgerEntry>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<ReputationLedgerEntry>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `sourceKey` | `String` | string |  | |
| `kind` | `String` | string |  | |
| `requestedDelta` | `int` | number (integer) |  | |
| `appliedDelta` | `int` | number (integer) |  | |
| `beforeScore` | `int` | number (integer) |  | |
| `afterScore` | `int` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `payloadHash` | `String` | string |  | |
| `policyVersion` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `referenceEntryId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/ReputationLedgerEntry.java`

---

## A.5. ReviewController
Source: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java`

### `POST` `/api/v1/trust/reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.submit`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ReviewSubmitReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/request/ReviewSubmitReq.java`

**Response**: `ApiResponse<ReviewDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ReviewDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

### `GET` `/api/v1/trust/providers/{id}/reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.provider`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<RatingSummaryDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RatingSummaryDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `targetId` | `UUID` | string (UUID) |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `reviews` | `PageResponse<ReviewDto>` | object |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/RatingSummaryDto.java`


**Nested type `PageResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `totalPages` | `int` | number (integer) |  | |
| `pageSize` | `int` | number (integer) |  | |
| `totalElements` | `long` | number (integer) |  | |
| `currentPage` | `int` | number (integer) |  | |
| `data` | `List<T>` | array |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/PageResponse.java`


**Nested type `ReviewDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

### `GET` `/api/v1/trust/services/{id}/reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.service`
- **Quyền / Auth**: Public — không cần `Authorization` qua Gateway
- **Headers**: `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<RatingSummaryDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RatingSummaryDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `targetId` | `UUID` | string (UUID) |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `reviews` | `PageResponse<ReviewDto>` | object |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/RatingSummaryDto.java`


**Nested type `PageResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `totalPages` | `int` | number (integer) |  | |
| `pageSize` | `int` | number (integer) |  | |
| `totalElements` | `long` | number (integer) |  | |
| `currentPage` | `int` | number (integer) |  | |
| `data` | `List<T>` | array |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/PageResponse.java`


**Nested type `ReviewDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

### `GET` `/api/v1/trust/clients/{id}/reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.client`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<RatingSummaryDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RatingSummaryDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `targetId` | `UUID` | string (UUID) |  | |
| `ratingAvg` | `double` | number |  | |
| `ratingCount` | `long` | number (integer) |  | |
| `reviews` | `PageResponse<ReviewDto>` | object |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/RatingSummaryDto.java`


**Nested type `PageResponse`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `totalPages` | `int` | number (integer) |  | |
| `pageSize` | `int` | number (integer) |  | |
| `totalElements` | `long` | number (integer) |  | |
| `currentPage` | `int` | number (integer) |  | |
| `data` | `List<T>` | array |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/PageResponse.java`


**Nested type `ReviewDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

### `GET` `/api/v1/trust/reviews/orders/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.order`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<OrderReviewStatusDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `OrderReviewStatusDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `myDirection` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `myReviewSubmitted` | `boolean` | boolean |  | |
| `otherPartyReviewed` | `boolean` | boolean |  | |
| `isPublished` | `boolean` | boolean |  | |
| `reviewWindowExpiresAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `myReview` | `ReviewDto` | object |  | |
| `otherPartyReview` | `ReviewDto` | object |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/OrderReviewStatusDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ReviewDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

### `GET` `/api/v1/trust/reviews/my-reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/ReviewController.java` — `ReviewController.mine`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `direction` (kiểu `ReviewDirection`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ReviewDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ReviewDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reviewId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `serviceId` | `UUID` | string (UUID) |  | |
| `reviewerId` | `UUID` | string (UUID) |  | |
| `revieweeId` | `UUID` | string (UUID) |  | |
| `direction` | `ReviewDirection` | string (enum) | `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT` | |
| `rating` | `Integer` | number (integer) |  | |
| `comment` | `String` | string |  | |
| `isPublished` | `boolean` | boolean |  | |
| `moderationStatus` | `ModerationStatus` | string (enum) | `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN` | |
| `publishedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/dto/response/ReviewDto.java`


**Nested type `ReviewDirection`:**

Response chứa **enum `ReviewDirection`**; giá trị JSON: `CLIENT_TO_PROVIDER`, `PROVIDER_TO_CLIENT`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReviewDirection.java`.


**Nested type `ModerationStatus`:**

Response chứa **enum `ModerationStatus`**; giá trị JSON: `PENDING`, `APPROVED`, `REJECTED`, `HIDDEN`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ModerationStatus.java`.

---

## A.6. RewardReviewController
Source: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`

### `GET` `/api/v1/trust/admin/reward-reviews/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java` — `RewardReviewController.detail`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Detail>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Detail`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `review` | `RewardReview` | object |  | |
| `snapshot` | `com.workgo.trust.entity.RewardSnapshot` | object |  | |
| `quote` | `com.workgo.trust.service.RewardQuoteService.Quote` | object |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`


**Nested type `RewardReview`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `dueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `approvedPoints` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/RewardReview.java`


**Nested type `RewardSnapshot`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `points` | `int` | number (integer) |  | |
| `needsReview` | `boolean` | boolean |  | |
| `modelVersion` | `String` | string |  | |
| `ruleVersion` | `String` | string |  | |
| `inputHash` | `String` | string |  | |
| `lockedAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/RewardSnapshot.java`


**Nested type `Quote`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `points` | `int` | number (integer) |  | |
| `needsReview` | `boolean` | boolean |  | |
| `modelVersion` | `String` | string |  | |
| `ruleVersion` | `String` | string |  | |
| `inputHash` | `String` | string |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/service/RewardPolicy.java`

---

### `GET` `/api/v1/trust/admin/reward-reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java` — `RewardReviewController.list`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<List<RewardReview>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: array `List<RewardReview>`. Phần tử `result[]` có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `dueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `approvedPoints` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/RewardReview.java`

---

### `POST` `/api/v1/trust/admin/reward-reviews/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java` — `RewardReviewController.review`
- **Quyền / Auth**: `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Review`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `points` | `int` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`

**Response**: `ApiResponse<RewardReview>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `RewardReview`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `orderId` | `UUID` | string (UUID) |  | |
| `status` | `String` | string |  | |
| `requestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `dueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `reviewedBy` | `UUID` | string (UUID) |  | |
| `approvedPoints` | `Integer` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/RewardReview.java`

---

## A.7. TrustAdminController
Source: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

### `POST` `/api/v1/trust/admin/disputes/{id}/resolve`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.resolve`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Resolve`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `operation` | `String` | string |  | |
| `branch` | `String` | string |  | |
| `reason` | `String` | string |  | |
| `evidenceSummary` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |
| `faultType` | `String` | string |  | |
| `lateCycles` | `Integer` | number (integer) |  | |
| `supersedesDecisionId` | `UUID` | string (UUID) |  | |
| `cash` | `com.workgo.trust.service.DecisionService.CashEvidence` | object |  | |
| `seriousEvidenceError` | `boolean` | boolean |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`


**Nested type `CashEvidence`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `workAccepted` | `boolean` | boolean |  | |
| `paymentReceived` | `boolean` | boolean |  | |
| `actualReceivedAmount` | `BigDecimal` | number |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/service/DecisionService.java`

**Response**: `ApiResponse<DisputeDecision>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDecision`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `faultType` | `String` | string |  | |
| `lateCycles` | `int` | number (integer) |  | |
| `supersedesDecisionId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `evidenceSummary` | `String` | string |  | |
| `effectiveAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `settlementPayload` | `String` | string |  | |
| `paymentResult` | `String` | string |  | |
| `paymentStatus` | `String` | string |  | |
| `orderStatus` | `String` | string |  | |
| `timerStatus` | `String` | string |  | |
| `timerResult` | `String` | string |  | |
| `executionStatus` | `String` | string |  | |
| `attempts` | `int` | number (integer) |  | |
| `nextAttemptAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `leaseToken` | `UUID` | string (UUID) |  | |
| `lastError` | `String` | string |  | |
| `terminalConflict` | `boolean` | boolean |  | |
| `correlationId` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/DisputeDecision.java`

---

### `GET` `/api/v1/trust/admin/disputes/{id}/decision`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.decision`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<DisputeDecision>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDecision`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `faultType` | `String` | string |  | |
| `lateCycles` | `int` | number (integer) |  | |
| `supersedesDecisionId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `evidenceSummary` | `String` | string |  | |
| `effectiveAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `settlementPayload` | `String` | string |  | |
| `paymentResult` | `String` | string |  | |
| `paymentStatus` | `String` | string |  | |
| `orderStatus` | `String` | string |  | |
| `timerStatus` | `String` | string |  | |
| `timerResult` | `String` | string |  | |
| `executionStatus` | `String` | string |  | |
| `attempts` | `int` | number (integer) |  | |
| `nextAttemptAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `leaseToken` | `UUID` | string (UUID) |  | |
| `lastError` | `String` | string |  | |
| `terminalConflict` | `boolean` | boolean |  | |
| `correlationId` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/DisputeDecision.java`

---

### `POST` `/api/v1/trust/admin/decisions/{id}/retry`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.retry`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`CaseAction`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<DisputeDecision>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `DisputeDecision`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `decisionId` | `UUID` | string (UUID) |  | |
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `operation` | `String` | string |  | |
| `faultType` | `String` | string |  | |
| `lateCycles` | `int` | number (integer) |  | |
| `supersedesDecisionId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `evidenceSummary` | `String` | string |  | |
| `effectiveAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `settlementPayload` | `String` | string |  | |
| `paymentResult` | `String` | string |  | |
| `paymentStatus` | `String` | string |  | |
| `orderStatus` | `String` | string |  | |
| `timerStatus` | `String` | string |  | |
| `timerResult` | `String` | string |  | |
| `executionStatus` | `String` | string |  | |
| `attempts` | `int` | number (integer) |  | |
| `nextAttemptAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `leaseToken` | `UUID` | string (UUID) |  | |
| `lastError` | `String` | string |  | |
| `terminalConflict` | `boolean` | boolean |  | |
| `correlationId` | `String` | string |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/DisputeDecision.java`

---

### `PUT` `/api/v1/trust/admin/reviews/{id}/moderation`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.moderate`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Change<ModerationStatus>`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `T` | object |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<Review>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Review`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `points` | `int` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`

---

### `PUT` `/api/v1/trust/admin/reports/{id}/status`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.report`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`Change<ReportStatus>`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `status` | `T` | object |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<Report>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Report`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Report.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

### `POST` `/api/v1/trust/admin/disputes/{id}/take-over`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.take`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`CaseAction`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<Dispute>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Dispute`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `clientExtensionBaseVersion` | `Long` | number (integer) |  | |
| `providerExtensionBaseVersion` | `Long` | number (integer) |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Dispute.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `POST` `/api/v1/trust/admin/disputes/{id}/evidence-request`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.evidence`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`CaseAction`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<Dispute>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Dispute`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `clientExtensionBaseVersion` | `Long` | number (integer) |  | |
| `providerExtensionBaseVersion` | `Long` | number (integer) |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Dispute.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `POST` `/api/v1/trust/admin/disputes/{id}/evidence-extension`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.extendEvidence`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`EvidenceExtensionReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `party` | `String` | string |  | |
| `requestedUntil` | `java.time.Instant` | string (ISO-8601 datetime) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java`

**Response**: `ApiResponse<TrustAdminService.EvidenceExtensionResult>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `EvidenceExtensionResult`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `party` | `String` | string |  | |
| `evidenceDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `extensionUsed` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/service/TrustAdminService.java`

---

### `GET` `/api/v1/trust/admin/reviews`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.reviews`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `ModerationStatus`, tùy chọn)
- `moderationStatus` (kiểu `ModerationStatus`, tùy chọn)
- `targetId` (kiểu `UUID`, tùy chọn)
- `orderId` (kiểu `UUID`, tùy chọn)
- `revieweeId` (kiểu `UUID`, tùy chọn)
- `reviewerId` (kiểu `UUID`, tùy chọn)
- `serviceId` (kiểu `UUID`, tùy chọn)
- `direction` (kiểu `ReviewDirection`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `50`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<Review>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<Review>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `points` | `int` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`

---

### `GET` `/api/v1/trust/admin/reviews/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.review`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Review>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Review`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `points` | `int` | number (integer) |  | |
| `reason` | `String` | string |  | |
| `expectedVersion` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/controller/RewardReviewController.java`

---

### `GET` `/api/v1/trust/admin/reports`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.reports`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `ReportStatus`, tùy chọn)
- `assigneeId` (kiểu `UUID`, tùy chọn)
- `handledBy` (kiểu `UUID`, tùy chọn)
- `targetId` (kiểu `UUID`, tùy chọn)
- `targetType` (kiểu `ReportTargetType`, tùy chọn)
- `reporterId` (kiểu `UUID`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `50`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<Report>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<Report>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Report.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

### `GET` `/api/v1/trust/admin/reports/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.report`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Report>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Report`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `reportId` | `UUID` | string (UUID) |  | |
| `reporterId` | `UUID` | string (UUID) |  | |
| `targetType` | `ReportTargetType` | string (enum) | `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW` | |
| `targetId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `ReportStatus` | string (enum) | `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED` | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `handledBy` | `UUID` | string (UUID) |  | |
| `resolvedBy` | `UUID` | string (UUID) |  | |
| `resolutionNote` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Report.java`


**Nested type `ReportTargetType`:**

Response chứa **enum `ReportTargetType`**; giá trị JSON: `USER`, `POST`, `JOB`, `SERVICE`, `MESSAGE`, `ORDER`, `REVIEW`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportTargetType.java`.


**Nested type `ReportStatus`:**

Response chứa **enum `ReportStatus`**; giá trị JSON: `PENDING`, `REVIEWING`, `RESOLVED`, `REJECTED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/ReportStatus.java`.

---

### `GET` `/api/v1/trust/admin/disputes`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.disputes`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `status` (kiểu `DisputeStatus`, tùy chọn)
- `assigneeId` (kiểu `UUID`, tùy chọn)
- `assignedAdminId` (kiểu `UUID`, tùy chọn)
- `targetId` (kiểu `UUID`, tùy chọn)
- `orderId` (kiểu `UUID`, tùy chọn)
- `clientId` (kiểu `UUID`, tùy chọn)
- `providerId` (kiểu `UUID`, tùy chọn)
- `from` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `to` (kiểu `.format.annotation.DateTimeFormat(iso=org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) java.time.Instant`, tùy chọn)
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `50`)
- `sort` (kiểu `String`, tùy chọn, default `createdAt,desc`)

**Request Body**: không có.

**Response**: `ApiResponse<Page<Dispute>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<Dispute>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
- `result.content[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `clientExtensionBaseVersion` | `Long` | number (integer) |  | |
| `providerExtensionBaseVersion` | `Long` | number (integer) |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Dispute.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `GET` `/api/v1/trust/admin/disputes/{id}`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.dispute`
- **Quyền / Auth**: `ROLE_ADMIN`; service `@PreAuthorize` yêu cầu `ROLE_ADMIN`
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Dispute>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Dispute`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `disputeId` | `UUID` | string (UUID) |  | |
| `orderId` | `UUID` | string (UUID) |  | |
| `openedBy` | `UUID` | string (UUID) |  | |
| `openedByRole` | `String` | string |  | |
| `clientId` | `UUID` | string (UUID) |  | |
| `providerId` | `UUID` | string (UUID) |  | |
| `reason` | `String` | string |  | |
| `description` | `String` | string |  | |
| `evidenceUrl` | `String` | string |  | |
| `status` | `DisputeStatus` | string (enum) | `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED` | |
| `resolution` | `String` | string |  | |
| `assignedAdminId` | `UUID` | string (UUID) |  | |
| `claimedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceRequest` | `String` | string |  | |
| `evidenceRequestedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `evidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceAckAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceDeadline` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `providerEvidenceExtendedUntil` | `Instant` | string (ISO-8601 datetime) |  | |
| `clientExtensionUsed` | `boolean` | boolean |  | |
| `providerExtensionUsed` | `boolean` | boolean |  | |
| `clientExtensionReason` | `String` | string |  | |
| `providerExtensionReason` | `String` | string |  | |
| `clientExtensionBaseVersion` | `Long` | number (integer) |  | |
| `providerExtensionBaseVersion` | `Long` | number (integer) |  | |
| `intakeSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `intakeEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionSlaDueAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionEscalatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `decisionId` | `UUID` | string (UUID) |  | |
| `activeSlot` | `Integer` | number (integer) |  | |
| `resolvedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `updatedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `isDeleted` | `boolean` | boolean |  | |
| `version` | `Long` | number (integer) |  | |

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/entity/Dispute.java`


**Nested type `DisputeStatus`:**

Response chứa **enum `DisputeStatus`**; giá trị JSON: `OPEN`, `UNDER_REVIEW`, `RESOLVED_CLIENT`, `RESOLVED_PROVIDER`, `RESOLVED`, `REJECTED`, `CANCELLED`, `CLOSED`. Source `trust-service/src/main/java/com/workgo/trust/enumeration/DisputeStatus.java`.

---

### `GET` `/api/v1/trust/admin/audit-logs/export`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.exportAudit`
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

### `GET` `/api/v1/trust/admin/audit-logs`

- **Source**: `trust-service/src/main/java/com/workgo/trust/controller/TrustAdminController.java` — `TrustAdminController.audit`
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

**Response**: `ApiResponse<Page<com.workgo.trust.service.AuditQueryService.AuditRecord>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: Spring `Page<com.workgo.trust.service.AuditQueryService.AuditRecord>` với field: `content` (array), `number` (`int`), `size` (`int`), `totalElements` (`long`), `totalPages` (`int`); các field phụ khác (`sort`, `pageable`, `first`, `last`, `empty`, `numberOfElements`, `totalPages`, `pageable`...) tùy Spring. FE chỉ nên dùng `content/number/size/totalElements/totalPages`.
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

*Source DTO*: `trust-service/src/main/java/com/workgo/trust/service/AuditQueryService.java`

---

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/trust/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `POST` | `/api/v1/trust/internal/chat-context/{type}/{id}/verify` | verify (`verify`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalChatContextController.java` |
| `POST` | `/api/v1/trust/internal/providers/{id}/recovery` | recovery (`recovery`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalReputationController.java` |
| `POST` | `/api/v1/trust/internal/providers/{id}/approved` | approved (`approved`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalReputationController.java` |
| `GET` | `/api/v1/trust/internal/providers/{id}/reputation` | score (`score`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalReputationController.java` |
| `POST` | `/api/v1/trust/internal/rewards/snapshots` | rewardSnapshot (`rewardSnapshot`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalTrustController.java` |
| `POST` | `/api/v1/trust/internal/rewards/{id}/grant` | reward (`reward`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalTrustController.java` |
| `POST` | `/api/v1/trust/internal/reputation/penalties` | penalty (`penalty`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalTrustController.java` |
| `POST` | `/api/v1/trust/internal/events/order-completed` | completed (`completed`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalTrustController.java` |
| `GET` | `/api/v1/trust/internal/orders/{id}/dispute-status` | status (`status`) | `trust-service/src/main/java/com/workgo/trust/controller/InternalTrustController.java` |
| `POST` | `/api/v1/trust/internal/rewards/commit` | commit (`commit`) | `trust-service/src/main/java/com/workgo/trust/controller/RewardQuoteController.java` |
| `GET` | `/api/v1/trust/internal/rewards/quotes/{id}` | get (`get`) | `trust-service/src/main/java/com/workgo/trust/controller/RewardQuoteController.java` |
| `POST` | `/api/v1/trust/internal/rewards/quotes` | quote (`quote`) | `trust-service/src/main/java/com/workgo/trust/controller/RewardQuoteController.java` |
| `GET` | `/api/v1/trust/internal/operations/ready` | ready (`ready`) | `trust-service/src/main/java/com/workgo/trust/operations/OperationsController.java` |
| `GET` | `/api/v1/trust/internal/operations/metrics` | metrics (`metrics`) | `trust-service/src/main/java/com/workgo/trust/operations/OperationsController.java` |
| `POST` | `/api/v1/trust/internal/operations/storage-probe` | probe (`probe`) | `trust-service/src/main/java/com/workgo/trust/operations/StorageOperations.java` |
| `GET` | `/api/v1/trust/internal/operations/storage-metrics` | metrics (`metrics`) | `trust-service/src/main/java/com/workgo/trust/operations/StorageOperations.java` |

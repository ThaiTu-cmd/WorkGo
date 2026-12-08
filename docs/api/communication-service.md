# API Documentation — Communication Service (`communication-service`)

## 1. Thông tin chung

| Thuộc tính | Giá trị |
|---|---|
| **Service** | `communication-service` |
| **Port mặc định** | `8086` |
| **Context Path** | `/communication` |
| **Direct Base URL** | `http://localhost:8086/communication` |
| **Gateway Base URL** | `http://localhost:8888/api/v1/communication` |
| **Database** | MongoDB (`communication_db`, port `27017`) |
| **Tổng số endpoints** | **18** (13 FE-facing + 5 Internal/Operations) trên 8 controller |

---

## 2. Bảo mật chung

- Mọi endpoint không ghi rõ **Public** cần header `Authorization: Bearer <accessToken>`.
- Toàn bộ `/api/v1/communication/internal/**` **không được gọi từ FE**; API Gateway trả `403` kể cả khi có JWT hoặc `X-Internal-Key`. Xem mục cuối.
- Header tùy chọn `X-Correlation-Id` (`[A-Za-z0-9-]{1,64}`); Gateway tự sinh UUID nếu không gửi và trả lại trong response header.
- Phân quyền: `ROLE_CLIENT`, `ROLE_PROVIDER`, `ROLE_ADMIN`, `ROLE_SUPER_ADMIN`; role thực tế ghi ở từng endpoint (kết hợp gateway `AuthenticationFilter.allowed()` + `@PreAuthorize`).
- **Phần A** bên dưới là API dành cho FE đi qua API Gateway; **Phần B** cuối file là API Internal & Operations.

---

# PHẦN A — API DÀNH CHO FE (đi qua API Gateway)

Base URL qua Gateway: `http://localhost:8888/api/v1/communication`. Prefix `/api/v1` + context `/communication`; Gateway `StripPrefix=2`.

## A.1. AdminAuditLogController
Source: `communication-service/src/main/java/com/workgo/communication/controller/AdminAuditLogController.java`

### `GET` `/api/v1/communication/admin/audit-logs`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/AdminAuditLogController.java` — `AdminAuditLogController.searchLogs`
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

**Response**: `ApiResponse<PageResponse<AuditRecord>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<AuditRecord>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `adminActionLogId` | `UUID` | string (UUID) |  | |
| `actorId` | `UUID` | string (UUID) |  | |
| `actorRole` | `String` | string |  | |
| `action` | `String` | string |  | |
| `targetType` | `String` | string |  | |
| `targetId` | `UUID` | string (UUID) |  | |
| `correlationId` | `String` | string |  | |
| `source` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/service/AuditLogQueryService.java`

---

### `GET` `/api/v1/communication/admin/audit-logs/export`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/AdminAuditLogController.java` — `AdminAuditLogController.exportLogs`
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

## A.2. AttachmentController
Source: `communication-service/src/main/java/com/workgo/communication/controller/AttachmentController.java`

### `POST` `/api/v1/communication/conversations/{id}/attachments`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/AttachmentController.java` — `AttachmentController.upload`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `X-Content-Sha256` (tùy chọn, kiểu `String`); `Content-Type: multipart/form-data` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `sha256` (kiểu `String`, tùy chọn)

**Request Body**: `multipart/form-data`
- part `file` (`MultipartFile`)

**Response**: `ApiResponse<AttachmentVerificationService.FileDescriptor>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `FileDescriptor`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mime` | `String` | string |  | |
| `size` | `long` | number (integer) |  | |
| `sha256` | `String` | string |  | |
| `status` | `String` | string |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `attachmentId` | `UUID` | string (UUID) |  | alias serialization (getter `attachmentId` annotated `@JsonProperty("attachmentId")`) |
| `mimeType` | `String` | string |  | alias serialization (getter `mimeType` annotated `@JsonProperty("mimeType")`) |
| `sizeBytes` | `long` | number (integer) |  | alias serialization (getter `sizeBytes` annotated `@JsonProperty("sizeBytes")`) |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/service/AttachmentVerificationService.java`

---

### `GET` `/api/v1/communication/conversations/{id}/attachments/{attachmentId}/download-url`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/AttachmentController.java` — `AttachmentController.downloadUrl`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- `attachmentId` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<AttachmentVerificationService.Download>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Download`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `url` | `String` | string |  | |
| `expiresAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/service/AttachmentVerificationService.java`

---

### `GET` `/api/v1/communication/attachments/{attachmentId}/content`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/AttachmentController.java` — `AttachmentController.content`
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

## A.3. ConversationController
Source: `communication-service/src/main/java/com/workgo/communication/controller/ConversationController.java`

### `GET` `/api/v1/communication/conversations`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/ConversationController.java` — `ConversationController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<ConversationDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<ConversationDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `conversationType` | `ConversationType` | string (enum) | `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET` | |
| `contextType` | `ContextType` | string (enum) | `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL` | |
| `contextId` | `UUID` | string (UUID) |  | |
| `status` | `ConversationStatus` | string (enum) | `ACTIVE`, `READ_ONLY`, `ARCHIVED`, `CLOSED` | |
| `participants` | `List<ParticipantDto>` | array |  | |
| `unreadCount` | `long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastMessageAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/ConversationDto.java`


**Nested type `ConversationType`:**

Response chứa **enum `ConversationType`**; giá trị JSON: `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ConversationType.java`.


**Nested type `ContextType`:**

Response chứa **enum `ContextType`**; giá trị JSON: `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ContextType.java`.


**Nested type `ConversationStatus`:**

Response chứa **enum `ConversationStatus`**; giá trị JSON: `ACTIVE`, `READ_ONLY`, `ARCHIVED`, `CLOSED`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ConversationStatus.java`.


**Nested type `ParticipantDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastReadAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/ParticipantDto.java`

---

### `POST` `/api/v1/communication/conversations`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/ConversationController.java` — `ConversationController.create`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body** (`ConversationCreateReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `participantId` | `UUID` | string (UUID) |  | |
| `conversationType` | `ConversationType` | string (enum) | `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET` | |
| `contextType` | `ContextType` | string (enum) | `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL` | |
| `contextId` | `UUID` | string (UUID) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/request/ConversationCreateReq.java`


**Nested type `ConversationType`:**

Response chứa **enum `ConversationType`**; giá trị JSON: `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ConversationType.java`.


**Nested type `ContextType`:**

Response chứa **enum `ContextType`**; giá trị JSON: `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ContextType.java`.

**Response**: `ApiResponse<ConversationDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `ConversationDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `conversationType` | `ConversationType` | string (enum) | `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET` | |
| `contextType` | `ContextType` | string (enum) | `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL` | |
| `contextId` | `UUID` | string (UUID) |  | |
| `status` | `ConversationStatus` | string (enum) | `ACTIVE`, `READ_ONLY`, `ARCHIVED`, `CLOSED` | |
| `participants` | `List<ParticipantDto>` | array |  | |
| `unreadCount` | `long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastMessageAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/ConversationDto.java`


**Nested type `ConversationType`:**

Response chứa **enum `ConversationType`**; giá trị JSON: `DIRECT_MESSAGE`, `GROUP_CHAT`, `SUPPORT_TICKET`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ConversationType.java`.


**Nested type `ContextType`:**

Response chứa **enum `ContextType`**; giá trị JSON: `POST`, `JOB`, `SERVICE`, `ORDER`, `DISPUTE`, `GENERAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ContextType.java`.


**Nested type `ConversationStatus`:**

Response chứa **enum `ConversationStatus`**; giá trị JSON: `ACTIVE`, `READ_ONLY`, `ARCHIVED`, `CLOSED`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ConversationStatus.java`.


**Nested type `ParticipantDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `userId` | `UUID` | string (UUID) |  | |
| `joinedAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `lastReadAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/ParticipantDto.java`

---

## A.4. MessageController
Source: `communication-service/src/main/java/com/workgo/communication/controller/MessageController.java`

### `GET` `/api/v1/communication/conversations/{id}/messages`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/MessageController.java` — `MessageController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**:
- `id` (`UUID`)
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `sort` (kiểu `String`, tùy chọn)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<MessageDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<MessageDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `conversationId` | `UUID` | string (UUID) |  | |
| `senderId` | `UUID` | string (UUID) |  | |
| `content` | `String` | string |  | |
| `messageType` | `MessageType` | string (enum) | `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL` | |
| `attachments` | `List<MediaAttachmentDto>` | array |  | |
| `sentAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `readAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MessageDto.java`


**Nested type `MessageType`:**

Response chứa **enum `MessageType`**; giá trị JSON: `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/MessageType.java`.


**Nested type `MediaAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MediaAttachmentDto.java`

---

### `POST` `/api/v1/communication/conversations/{id}/messages`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/MessageController.java` — `MessageController.send`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body** (`MessageSendReq`, bắt buộc):

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `content` | `String` | string |  | |
| `messageType` | `MessageType` | string (enum) | `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL` | |
| `attachments` | `List< AttachmentReq>` | array |  | |
| `clientMessageId` | `UUID` | string (UUID) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/request/MessageSendReq.java`


**Nested type `MessageType`:**

Response chứa **enum `MessageType`**; giá trị JSON: `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/MessageType.java`.


**Nested type `AttachmentReq`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/request/AttachmentReq.java`

**Response**: `ApiResponse<MessageDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `MessageDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `conversationId` | `UUID` | string (UUID) |  | |
| `senderId` | `UUID` | string (UUID) |  | |
| `content` | `String` | string |  | |
| `messageType` | `MessageType` | string (enum) | `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL` | |
| `attachments` | `List<MediaAttachmentDto>` | array |  | |
| `sentAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `readAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MessageDto.java`


**Nested type `MessageType`:**

Response chứa **enum `MessageType`**; giá trị JSON: `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/MessageType.java`.


**Nested type `MediaAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MediaAttachmentDto.java`

---

### `POST` `/api/v1/communication/messages/{id}/read`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/MessageController.java` — `MessageController.markRead`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<MessageDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `MessageDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `conversationId` | `UUID` | string (UUID) |  | |
| `senderId` | `UUID` | string (UUID) |  | |
| `content` | `String` | string |  | |
| `messageType` | `MessageType` | string (enum) | `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL` | |
| `attachments` | `List<MediaAttachmentDto>` | array |  | |
| `sentAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `readAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MessageDto.java`


**Nested type `MessageType`:**

Response chứa **enum `MessageType`**; giá trị JSON: `TEXT`, `IMAGE`, `FILE`, `SYSTEM`, `SYSTEM_EVENT`, `PROPOSAL`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/MessageType.java`.


**Nested type `MediaAttachmentDto`:**

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `fileUrl` | `String` | string |  | |
| `fileName` | `String` | string |  | |
| `mimeType` | `String` | string |  | |
| `sizeBytes` | `Long` | number (integer) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/MediaAttachmentDto.java`

---

## A.5. NotificationController
Source: `communication-service/src/main/java/com/workgo/communication/controller/NotificationController.java`

### `GET` `/api/v1/communication/notifications`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/NotificationController.java` — `NotificationController.list`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`)
- **Path params**: không
- **Query params**:
- `page` (kiểu `int`, tùy chọn, default `0`)
- `size` (kiểu `int`, tùy chọn, default `20`)
- `unreadOnly` (kiểu `boolean`, tùy chọn, default `false`)
- `sort` (kiểu `String`, tùy chọn)

**Request Body**: không có.

**Response**: `ApiResponse<PageResponse<NotificationDto>>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `PageResponse<NotificationDto>` với các field phân trang: `data` (array), `currentPage` (`int`), `pageSize` (`int`), `totalElements` (`long`), `totalPages` (`int`).
- `result.data[]`: phần tử có các field sau:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `recipientId` | `UUID` | string (UUID) |  | |
| `type` | `String` | string |  | |
| `title` | `String` | string |  | |
| `content` | `String` | string |  | |
| `referenceType` | `ReferenceType` | string (enum) | `POST`, `JOB`, `APPLICATION`, `PROPOSAL`, `SERVICE`, `ORDER`, `PAYMENT`, `DELIVERY`, `REVIEW`, `DISPUTE` | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `readAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/NotificationDto.java`


**Nested type `ReferenceType`:**

Response chứa **enum `ReferenceType`**; giá trị JSON: `POST`, `JOB`, `APPLICATION`, `PROPOSAL`, `SERVICE`, `ORDER`, `PAYMENT`, `DELIVERY`, `REVIEW`, `DISPUTE`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ReferenceType.java`.

---

### `POST` `/api/v1/communication/notifications/{id}/read`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/NotificationController.java` — `NotificationController.markRead`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**:
- `id` (`UUID`)
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<NotificationDto>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `NotificationDto`. Các field JSON của `result`:

| Field JSON | Kiểu Java | Kiểu JSON | Enum / Giá trị | Ghi chú |
|---|---|---|---|---|
| `id` | `UUID` | string (UUID) |  | |
| `recipientId` | `UUID` | string (UUID) |  | |
| `type` | `String` | string |  | |
| `title` | `String` | string |  | |
| `content` | `String` | string |  | |
| `referenceType` | `ReferenceType` | string (enum) | `POST`, `JOB`, `APPLICATION`, `PROPOSAL`, `SERVICE`, `ORDER`, `PAYMENT`, `DELIVERY`, `REVIEW`, `DISPUTE` | |
| `referenceId` | `UUID` | string (UUID) |  | |
| `readAt` | `Instant` | string (ISO-8601 datetime) |  | |
| `createdAt` | `Instant` | string (ISO-8601 datetime) |  | |

*Source DTO*: `communication-service/src/main/java/com/workgo/communication/dto/response/NotificationDto.java`


**Nested type `ReferenceType`:**

Response chứa **enum `ReferenceType`**; giá trị JSON: `POST`, `JOB`, `APPLICATION`, `PROPOSAL`, `SERVICE`, `ORDER`, `PAYMENT`, `DELIVERY`, `REVIEW`, `DISPUTE`. Source `communication-service/src/main/java/com/workgo/communication/enumeration/ReferenceType.java`.

---

### `POST` `/api/v1/communication/notifications/read-all`

- **Source**: `communication-service/src/main/java/com/workgo/communication/controller/NotificationController.java` — `NotificationController.readAll`
- **Quyền / Auth**: Mọi user đã xác thực (Bearer JWT)
- **Headers**: `Authorization: Bearer <accessToken>` (bắt buộc); `X-Correlation-Id` (tùy chọn, trace id `[A-Za-z0-9-]{1,64}`); `Content-Type: application/json` (bắt buộc khi có body)
- **Path params**: không
- **Query params**: không

**Request Body**: không có.

**Response**: `ApiResponse<Long>` — envelope: `code` (`int`, `1000` = success), `message` (`String`, tùy chọn, `@JsonInclude NON_NULL`), `result`.

- `result`: `Long` scalar.

---

# PHẦN A2 — WEBSOCKET / STOMP

**Source**: `communication-service/src/main/java/com/workgo/communication/configuration/WebSocketConfig.java`, `WebSocketAuthChannelInterceptor.java`, `service/RealtimePublisher.java`.

## Kết nối handshake
- **URL qua Gateway**: `GET /api/v1/communication/ws` (WebSocket upgrade). Gateway `isCommunicationWebSocketHandshake()` cho phép không cần Bearer JWT ở frame HTTP; auth diễn ra ở frame STOMP `CONNECT`. Handshake bị từ chối `400` nếu có query string; `429` nếu hết capacity session; `origin` phải nằm trong `allowed-origins`.
- **URL trực tiếp**: `ws://localhost:8086/communication/ws`.
- **Auth header**: frame `CONNECT` (hoặc `STOMP`) BẮT BUỘC có **đúng 1** header native `Authorization` (trên WebSocket native dùng header key `Authorization`, không phải header HTTP) với giá trị `Bearer <accessToken>`. Header `Authorization` bị gỡ khỏi frame trước khi chuyển tiếp. Token không hợp lệ → `AccessDeniedException`; các frame không phải `CONNECT/STOMP/DISCONNECT` trước khi auth sẽ bị reject.
- Token được re-validate (introspect) cho mỗi frame sau CONNECT; khi hết hạn session bị đóng.

## Client commands được phép
- `CONNECT` / `STOMP`, `SUBSCRIBE`, `UNSUBSCRIBE`, `DISCONNECT`. Mọi command khác (kể cả `SEND`, `BEGIN`, `COMMIT`, `ACK`, `NACK`...) **bị từ chối**.
- **SUBSCRIBE chỉ được phép tới**:
  - `/user/queue/notifications`
  - `/topic/conversations/{conversationId}` — `{conversationId}` là UUID (dạng chuẩn, không phân biệt hoa/thường); caller phải là participant của conversation (check `ConversationMembershipChecker.isParticipant`); `UNSUBSCRIBE` dùng `subscription-id`.
- Subscription id header: `id` (hoặc `subscription`); SUBSCRIBE payload không dùng.

## Server → client push
- **Conversation message**: `/topic/conversations/{conversationId}` payload `MessageDto`:
  `id` (`UUID`), `conversationId` (`UUID`), `senderId` (`UUID`), `content` (`string`, nullable), `messageType` (`TEXT|IMAGE|FILE|SYSTEM|SYSTEM_EVENT|PROPOSAL`), `attachments` (`MediaAttachmentDto[]`: `id`,`fileUrl`,`fileName`,`mimeType`,`sizeBytes`,`createdAt`), `sentAt` (ISO-8601 `Instant`, nullable), `readAt` (ISO-8601 `Instant`, nullable).
- **Notification**: `/user/queue/notifications` (Spring user destination; server `convertAndSendToUser(recipientId, "/queue/notifications", payload)`) payload `NotificationDto`:
  `id` (`UUID`), `recipientId` (`UUID`), `type` (`string`, không phải enum cố định), `title` (`string`), `content` (`string`, nullable), `referenceType` (`POST|JOB|APPLICATION|PROPOSAL|SERVICE|ORDER|PAYMENT|DELIVERY|REVIEW|DISPUTE`, nullable), `referenceId` (`UUID`, nullable), `readAt` (ISO-8601, nullable), `createdAt` (ISO-8601, nullable).
- Broker `/topic`, `/queue`; user prefix `/user`; heartbeat cấu hình `websocket.heartbeat-ms`; message size limit `websocket.message-size-limit`. Không có `@MessageMapping` (FE không `SEND`).

## Cấu hình env (`app.websocket`, prefix `COMMUNICATION_WS_`, theo `application.yml`)
- `COMMUNICATION_WS_ALLOWED_ORIGINS` (default `http://localhost:5173`)
- `COMMUNICATION_WS_CONNECT_TIMEOUT_MS` (default `10000`)
- `COMMUNICATION_WS_HEARTBEAT_MS` (default `10000`)
- `COMMUNICATION_WS_REVALIDATE_INTERVAL_MS` (default `45000`) — interval re-validate session token
- `COMMUNICATION_WS_MAINTENANCE_INTERVAL_MS` (default `1000`)
- `COMMUNICATION_WS_VALIDATION_TIMEOUT_MS` (default `8000`); `COMMUNICATION_WS_VALIDATION_THREADS` (4); `COMMUNICATION_WS_VALIDATION_QUEUE_CAPACITY` (100)
- `COMMUNICATION_WS_MAX_PENDING_HANDSHAKES` (default `100`); `COMMUNICATION_WS_MAX_SESSIONS` (default `1000`); `COMMUNICATION_WS_MAX_SUBSCRIPTIONS` (default `100`)
- `COMMUNICATION_WS_MESSAGE_SIZE_LIMIT` (default `65536`, bytes)
- Giới hạn attachment (REST + message): `COMMUNICATION_MAX_ATTACHMENTS`, `COMMUNICATION_MAX_FILE_SIZE_BYTES`, `COMMUNICATION_MAX_TOTAL_SIZE_BYTES`.

# PHẦN B — API INTERNAL & OPERATIONS (FE KHÔNG ĐƯỢC GỌI)

> **Cảnh báo**: mọi đường dẫn `/api/v1/communication/internal/**` (gồm `/internal/operations/**`) bị `AuthenticationFilter.isInternalEndpoint()` chặn **`403 Forbidden`** tại API Gateway. FE không được gọi; chỉ các microservice gọi trực tiếp tới service kèm header `X-Internal-Key` khớp `INTERNAL_API_KEY`.

| Method | Path (Gateway `/api/v1`...) | Mục đích | Source |
|---|---|---|---|
| `POST` | `/api/v1/communication/internal/notifications` | create (`create`) | `communication-service/src/main/java/com/workgo/communication/controller/InternalNotificationController.java` |
| `GET` | `/api/v1/communication/internal/operations/ready` | ready (`ready`) | `communication-service/src/main/java/com/workgo/communication/operations/OperationsController.java` |
| `GET` | `/api/v1/communication/internal/operations/metrics` | metrics (`metrics`) | `communication-service/src/main/java/com/workgo/communication/operations/OperationsController.java` |
| `POST` | `/api/v1/communication/internal/operations/storage-probe` | probe (`probe`) | `communication-service/src/main/java/com/workgo/communication/operations/StorageOperations.java` |
| `GET` | `/api/v1/communication/internal/operations/storage-metrics` | metrics (`metrics`) | `communication-service/src/main/java/com/workgo/communication/operations/StorageOperations.java` |

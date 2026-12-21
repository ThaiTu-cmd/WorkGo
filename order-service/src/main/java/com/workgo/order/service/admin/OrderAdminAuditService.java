package com.workgo.order.service.admin;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.NullNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import com.workgo.order.configuration.CorrelationTrace;
import com.workgo.order.dto.PageResponse;
import com.workgo.order.entity.AdminActionLog;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.reppository.AdminActionLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class OrderAdminAuditService {

    static int MAX_PAGE_SIZE = 100;
    static int MAX_EXPORT_ROWS = 1000;
    static int MAX_REASON_LENGTH = 1000;
    static Duration MAX_EXPORT_RANGE = Duration.ofDays(92);
    static Pattern REQUEST_ID = Pattern.compile("[A-Za-z0-9-]{1,64}");
    static Set<String> SAFE_FIELDS = Set.of(
            "orderId", "revisionRequestId", "previewSessionId", "orderStatus", "status",
            "paymentStatus", "inputSupportReason", "recipientRole", "startedAt", "confirmedAt",
            "cancelledAt", "supportResolvedAt", "responseDueAt", "deadlineAgreementDueAt",
            "activeSlot", "version", "rowCount", "from", "to", "actorId", "action",
            "targetType", "targetId", "page", "limit", "cursor", "nextCursor"
    );

    AdminActionLogRepository adminActionLogRepository;
    ObjectMapper objectMapper;
    Clock clock;

    public record AuditEntry(
            String action,
            String targetType,
            String targetId,
            String reason,
            Object beforeState,
            Object afterState
    ) {}

    public record AdminActionLogResponse(
            UUID adminActionLogId,
            UUID actorId,
            String actorRole,
            String action,
            String targetType,
            String targetId,
            String reason,
            String beforeState,
            String afterState,
            String correlationId,
            String source,
            Instant createdAt
    ) {}

    public record ExportPage(String csv, Integer nextCursor) {}

    @Transactional(propagation = Propagation.MANDATORY)
    public AdminActionLog record(AuditEntry entry) {
        Authentication authentication = loadAuthentication();
        Jwt jwt = (Jwt) authentication.getPrincipal();

        return adminActionLogRepository.save(AdminActionLog.builder()
                .actorId(UUID.fromString(jwt.getClaimAsString("userId")))
                .actorRole(truncate(actorRole(authentication), 32))
                .action(truncate(entry.action(), 64))
                .targetType(truncate(entry.targetType(), 64))
                .targetId(entry.targetId() == null ? null : truncate(entry.targetId(), 128))
                .reason(entry.reason() == null ? null : truncate(entry.reason(), MAX_REASON_LENGTH))
                .beforeState(toJson(entry.beforeState()))
                .afterState(toJson(entry.afterState()))
                .correlationId(truncate(correlationId(), 128))
                .source("ORDER")
                .createdAt(clock.instant())
                .build());
    }

    // ADMIN only views own actions; SUPER_ADMIN views all.
    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<AdminActionLogResponse> searchLogs(UUID actorId, String action, String targetType,
                                                           String targetId, Instant from, Instant to,
                                                           int page, int size) {
        return searchLogs(actorId, action, targetType, targetId, null, from, to, page, size);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<AdminActionLogResponse> searchLogs(UUID actorId, String action, String targetType,
                                                           String targetId, String correlationId, Instant from, Instant to,
                                                           int page, int size) {
        if (page < 0 || size < 1 || (from != null && to != null && !from.isBefore(to))) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        UUID scopedActorId = isSuperAdmin() ? actorId : currentUserId();
        String cleanCorr = (correlationId == null || correlationId.isBlank()) ? null : correlationId.strip();
        PageRequest pageable = PageRequest.of(page, Math.min(size, MAX_PAGE_SIZE),
                Sort.by("createdAt", "adminActionLogId").descending());

        Page<AdminActionLog> pageData = cleanCorr == null
                ? adminActionLogRepository.search(scopedActorId, action, targetType, targetId, from, to, pageable)
                : adminActionLogRepository.searchWithCorrelation(scopedActorId, action, targetType, targetId, cleanCorr, from, to, pageable);

        return PageResponse.<AdminActionLogResponse>builder()
                .totalPages(pageData.getTotalPages())
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .currentPage(page)
                .data(pageData.stream()
                        .map(log -> new AdminActionLogResponse(
                                log.getAdminActionLogId(),
                                log.getActorId(),
                                log.getActorRole(),
                                log.getAction(),
                                log.getTargetType(),
                                log.getTargetId(),
                                // Free text and historical snapshots may contain PII; monitoring is metadata only.
                                null,
                                null,
                                null,
                                log.getCorrelationId(),
                                log.getSource(),
                                log.getCreatedAt()
                        ))
                        .toList())
                .build();
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ExportPage exportPage(UUID actorId, String action, String targetType, String targetId,
                                 Instant from, Instant to, int cursor, int limit) {
        return exportPage(actorId, action, targetType, targetId, null, from, to, cursor, limit);
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ExportPage exportPage(UUID actorId, String action, String targetType, String targetId, String correlationId,
                                 Instant from, Instant to, int cursor, int limit) {
        if (cursor < 0 || limit < 1 || limit > MAX_EXPORT_ROWS || (long) cursor * limit > 1_000_000L) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        if (from == null || to == null || !from.isBefore(to) || Duration.between(from, to).compareTo(MAX_EXPORT_RANGE) > 0) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }

        String cleanCorr = (correlationId == null || correlationId.isBlank()) ? null : correlationId.strip();
        PageRequest pageable = PageRequest.of(cursor, limit, Sort.by("createdAt", "adminActionLogId").ascending());
        Page<AdminActionLog> exportData = cleanCorr == null
                ? adminActionLogRepository.search(actorId, action, targetType, targetId, from, to, pageable)
                : adminActionLogRepository.searchWithCorrelation(actorId, action, targetType, targetId, cleanCorr, from, to, pageable);
        List<AdminActionLog> logs = exportData.getContent();

        StringBuilder csv = new StringBuilder("createdAt,actorId,actorRole,action,targetType,targetId,reason,beforeState,afterState,correlationId,source\n");
        for (AdminActionLog log : logs) {
            csv.append(String.join(",",
                    cell(log.getCreatedAt()), cell(log.getActorId()), cell(log.getActorRole()), cell(log.getAction()),
                    cell(log.getTargetType()), cell(log.getTargetId()), cell(null),
                    cell(null), cell(null), cell(log.getCorrelationId()), cell(log.getSource())))
                    .append("\n");
        }

        Map<String, Object> filter = new LinkedHashMap<>();
        filter.put("actorId", actorId);
        filter.put("action", action);
        filter.put("targetType", targetType);
        filter.put("targetId", targetId);
        filter.put("from", from.toString());
        filter.put("to", to.toString());
        filter.put("rowCount", logs.size());
        filter.put("cursor", cursor);
        filter.put("limit", limit);

        record(new AuditEntry("AUDIT_EXPORTED", "AUDIT_LOG", UUID.randomUUID().toString(), null, null, filter));

        return new ExportPage(csv.toString(), exportData.hasNext() ? cursor + 1 : null);
    }

    public UUID currentUserId() {
        Authentication authentication = loadAuthentication();
        Jwt jwt = (Jwt) authentication.getPrincipal();
        return UUID.fromString(jwt.getClaimAsString("userId"));
    }

    private boolean isSuperAdmin() {
        Authentication authentication = loadAuthentication();
        return authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_SUPER_ADMIN".equals(authority.getAuthority()));
    }

    private Authentication loadAuthentication() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)
                || jwt.getClaimAsString("userId") == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        return authentication;
    }

    private String actorRole(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring(5))
                .sorted()
                .collect(Collectors.joining(","));
    }

    private String correlationId() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            HttpServletRequest request = attributes.getRequest();
            String requestId = request.getHeader("X-Correlation-Id");
            if (requestId != null && REQUEST_ID.matcher(requestId).matches()) {
                return requestId;
            }
        }
        String traced = CorrelationTrace.current();
        if (traced != null && !traced.isBlank()) {
            return traced;
        }
        return UUID.randomUUID().toString();
    }

    private String toJson(Object value) {
        if (value == null) return null;
        try {
            return objectMapper.writeValueAsString(redact(objectMapper.valueToTree(value)));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot write admin audit state", e);
        }
    }

    private static JsonNode redact(JsonNode node) {
        if (node == null || node.isNull()) return NullNode.instance;
        if (node.isObject()) {
            ObjectNode result = JsonNodeFactory.instance.objectNode();
            node.fields().forEachRemaining(e -> result.set(e.getKey(),
                    SAFE_FIELDS.contains(e.getKey()) ? redact(e.getValue()) : TextNode.valueOf("[REDACTED]")));
            return result;
        }
        if (node.isArray()) {
            ArrayNode result = JsonNodeFactory.instance.arrayNode();
            node.forEach(v -> result.add(redact(v)));
            return result;
        }
        return node;
    }

    private static String truncate(String value, int max) {
        if (value == null) return null;
        return value.length() > max ? value.substring(0, max) : value;
    }

    // Neutralize CSV formula injection when opened in spreadsheet software.
    private String cell(Object value) {
        if (value == null) return "";
        String text = value.toString();
        if (!text.isEmpty() && "=+-@\t\r\n".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}

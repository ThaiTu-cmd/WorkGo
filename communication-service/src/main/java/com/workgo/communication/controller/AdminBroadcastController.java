package com.workgo.communication.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.data.mongodb.core.query.Criteria;
import com.workgo.communication.configuration.CorrelationTrace;
import com.workgo.communication.dto.request.InternalNotificationCreateReq;
import com.workgo.communication.dto.response.ApiResponse;
import com.workgo.communication.entity.CommunicationAudit;
import com.workgo.communication.exception.AppException;
import com.workgo.communication.exception.ErrorCode;
import com.workgo.communication.service.IdentityActiveUserClient;
import com.workgo.communication.service.NotificationIngestionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@RestController
@RequestMapping("/admin/notifications")
@RequiredArgsConstructor
public class AdminBroadcastController {

    private final NotificationIngestionService ingestionService;
    private final MongoTemplate mongoTemplate;
    private final ObjectMapper json;
    private final IdentityActiveUserClient identityActiveUserClient;

    public record BroadcastRequest(
            @NotEmpty @Size(max = 100) List<@NotNull UUID> recipientIds,
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 1000) String body,
            @NotBlank @Size(max = 500) String reason) {
    }

    public record BroadcastResult(
            UUID broadcastId,
            int totalRecipients,
            int createdCount,
            int replayedCount,
            List<UUID> notificationIds) {
    }

    @PostMapping("/broadcast")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<BroadcastResult> broadcast(
            @Valid @RequestBody BroadcastRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)
                || jwt.getClaimAsString("userId") == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        UUID actorId = UUID.fromString(jwt.getClaimAsString("userId"));
        String actorRoles = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring(5))
                .sorted()
                .collect(Collectors.joining(","));

        String title = request.title().strip();
        String body = request.body().strip();
        String reason = request.reason().strip();
        if (title.isEmpty() || body.isEmpty() || reason.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        Set<UUID> uniqueRecipients = new LinkedHashSet<>(request.recipientIds());
        String keyBasis = buildKeyBasis(actorId, idempotencyKey, title, body, reason, Instant.now());
        String broadcastDigest = sha256Hex(keyBasis);
        UUID broadcastId = UUID.nameUUIDFromBytes(broadcastDigest.getBytes(StandardCharsets.UTF_8));

        int createdCount = 0;
        int replayedCount = 0;
        boolean partialFailure = false;
        RuntimeException primaryFailure = null;
        List<UUID> notificationIds = new ArrayList<>(uniqueRecipients.size());
        try {
            for (UUID recipientId : uniqueRecipients) {
                String eventId = "admin-bc:" + sha256Hex(broadcastDigest + ":" + recipientId).substring(0, 64);
                var result = ingestionService.ingest(new InternalNotificationCreateReq(
                        eventId,
                        recipientId,
                        "SYSTEM_BROADCAST",
                        title,
                        body,
                        null,
                        null));
                if (result.created()) {
                    createdCount++;
                } else {
                    replayedCount++;
                }
                notificationIds.add(result.notification().id());
            }
        } catch (RuntimeException ex) {
            partialFailure = true;
            primaryFailure = ex;
            throw ex;
        } finally {
            if (createdCount > 0) {
                // Keep operational audit metadata free of notification title/body content.
                String afterState = json.createObjectNode().put("recipientCount", uniqueRecipients.size())
                        .put("createdCount", createdCount).put("replayedCount", replayedCount)
                        .put("partialFailure", partialFailure).toString();
                try {
                    mongoTemplate.insert(new CommunicationAudit(
                            UUID.randomUUID(),
                            actorId,
                            actorRoles,
                            "ADMIN_BROADCAST_SENT",
                            "NOTIFICATION_BROADCAST",
                            broadcastId,
                            reason,
                            null,
                            afterState,
                            CorrelationTrace.current(),
                            "COMMUNICATION",
                            Instant.now()), "communication_admin_audit");
                } catch (RuntimeException auditEx) {
                    if (primaryFailure != null) {
                        primaryFailure.addSuppressed(auditEx);
                    }
                    log.error("Failed to persist communication_admin_audit for broadcastId={} createdCount={} partialFailure={}",
                            broadcastId, createdCount, partialFailure, auditEx);
                }
            }
        }

        return ApiResponse.<BroadcastResult>builder()
                .code(1000)
                .result(new BroadcastResult(broadcastId, uniqueRecipients.size(), createdCount, replayedCount, notificationIds))
                .build();
    }

    public record BroadcastJobRequest(
            @NotBlank String audience,
            @Size(max = IdentityActiveUserClient.BROADCAST_LIMIT) List<@NotNull UUID> recipientIds,
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 1000) String body) {
    }

    public record BroadcastJobRecord(
            UUID id,
            String audience,
            String title,
            String body,
            int totalRecipients,
            int createdCount,
            int replayedCount,
            int failedCount,
            String status,
            UUID actorId,
            Instant createdAt,
            String payloadHash,
            Instant startedAt) {
    }

    @GetMapping("/broadcast-jobs")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<BroadcastJobRecord>> listBroadcastJobs() {
        Query query = new Query().with(Sort.by(Sort.Direction.DESC, "createdAt")).limit(50);
        List<BroadcastJobRecord> jobs = mongoTemplate.find(query, BroadcastJobRecord.class, "communication_broadcast_jobs");
        return ApiResponse.<List<BroadcastJobRecord>>builder().code(1000).result(jobs).build();
    }

    @PostMapping("/broadcast-jobs")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<BroadcastJobRecord> createBroadcastJob(
            @Valid @RequestBody BroadcastJobRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof Jwt jwt)
                || jwt.getClaimAsString("userId") == null) {
            throw new AppException(ErrorCode.UNAUTHENTICATED);
        }
        UUID actorId = UUID.fromString(jwt.getClaimAsString("userId"));
        String actorRoles = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring(5))
                .sorted()
                .collect(Collectors.joining(","));

        String audience = request.audience().strip().toUpperCase(java.util.Locale.ROOT);
        if (!Set.of("SELECTED", "ALL").contains(audience)) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        String title = request.title().strip();
        String body = request.body().strip();
        if (title.isEmpty() || body.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        Set<UUID> recipients;
        String payloadSignature;
        if ("ALL".equals(audience)) {
            payloadSignature = sha256Hex("ALL|" + title + "|" + body);
        } else {
            recipients = request.recipientIds() == null
                    ? new LinkedHashSet<>()
                    : request.recipientIds().stream().filter(java.util.Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));
            if (recipients.isEmpty()) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            String sortedIds = recipients.stream().map(UUID::toString).sorted().collect(Collectors.joining(","));
            payloadSignature = sha256Hex("SELECTED|" + title + "|" + body + "|" + sortedIds);
        }

        String keyBasis = buildKeyBasis(actorId, idempotencyKey, audience + ":" + title, body, "SYSTEM_BROADCAST_CONFIRMED", Instant.now());
        String broadcastDigest = sha256Hex(keyBasis);
        UUID broadcastId = UUID.nameUUIDFromBytes(broadcastDigest.getBytes(StandardCharsets.UTF_8));

        BroadcastJobRecord existing = mongoTemplate.findById(broadcastId, BroadcastJobRecord.class, "communication_broadcast_jobs");
        if (existing != null) {
            if (existing.payloadHash() != null && !existing.payloadHash().equals(payloadSignature)) {
                throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);
            }
            if ("COMPLETE".equals(existing.status()) || ("PROCESSING".equals(existing.status())
                    && existing.startedAt() != null && existing.startedAt().isAfter(Instant.now().minusSeconds(300)))) {
                return ApiResponse.<BroadcastJobRecord>builder().code(1000).result(existing).build();
            }
        }

        if ("ALL".equals(audience)) {
            recipients = identityActiveUserClient.fetchAllActiveUserIds();
            if (recipients == null || recipients.isEmpty()) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
        } else {
            recipients = request.recipientIds().stream()
                    .filter(java.util.Objects::nonNull)
                    .collect(Collectors.toCollection(LinkedHashSet::new));
        }

        Instant started = Instant.now();
        var running = new BroadcastJobRecord(broadcastId, audience, title, body, recipients.size(),
                0, 0, 0, "PROCESSING", actorId, existing == null ? started : existing.createdAt(), payloadSignature, started);
        if (existing == null) {
            try {
                mongoTemplate.insert(running, "communication_broadcast_jobs");
            } catch (org.springframework.dao.DuplicateKeyException concurrent) {
                throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);
            }
        } else if (mongoTemplate.findAndReplace(jobAttempt(existing), running, "communication_broadcast_jobs") == null) {
            throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);
        }

        int createdCount = 0;
        int replayedCount = 0;
        int failedCount = 0;
        for (UUID recipientId : recipients) {
            try {
                String eventId = "admin-bc:" + sha256Hex(broadcastDigest + ":" + recipientId).substring(0, 64);
                var result = ingestionService.ingest(new InternalNotificationCreateReq(
                        eventId, recipientId, "SYSTEM_BROADCAST", title, body, null, null));
                if (result.created()) createdCount++;
                else replayedCount++;
            } catch (AppException ex) {
                failedCount++;
                log.warn("Broadcast recipient failed broadcastId={} code={}", broadcastId, ex.getErrorCode().getCode());
            } catch (RuntimeException ex) {
                failedCount++;
                log.warn("Broadcast recipient failed broadcastId={}", broadcastId, ex);
            }
        }
        String status = failedCount == 0 ? "COMPLETE" : (createdCount + replayedCount > 0 ? "PARTIAL" : "FAILED");
        BroadcastJobRecord job = new BroadcastJobRecord(
                broadcastId, audience, title, body, recipients.size(),
                createdCount, replayedCount, failedCount, status, actorId,
                running.createdAt(), payloadSignature, started);
        if (mongoTemplate.findAndReplace(jobAttempt(running), job, "communication_broadcast_jobs") == null) {
            throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);
        }
        if (existing == null || createdCount > 0) {
            mongoTemplate.insert(new CommunicationAudit(
                    UUID.randomUUID(), actorId, actorRoles, "ADMIN_BROADCAST_SENT",
                    "NOTIFICATION_BROADCAST", broadcastId, "SYSTEM_BROADCAST_CONFIRMED",
                    existing == null ? null : json.createObjectNode().put("status", existing.status())
                            .put("failed", existing.failedCount()).toString(),
                    json.createObjectNode().put("audience", audience).put("total", recipients.size())
                            .put("created", createdCount).put("replayed", replayedCount)
                            .put("failed", failedCount).put("status", status).toString(),
                    CorrelationTrace.current(), "COMMUNICATION", Instant.now()), "communication_admin_audit");
        }
        return ApiResponse.<BroadcastJobRecord>builder().code(1000).result(job).build();
    }

    static String buildKeyBasis(UUID actorId, String idempotencyKey, String title, String body, String reason, Instant now) {
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            return actorId + "|KEY|" + idempotencyKey.strip();
        }
        // Scope content-only deduplication to a 5-minute retry window so repeating an announcement later still delivers.
        long bucket = now.getEpochSecond() / 300;
        return actorId + "|CONTENT|" + bucket + "|" + title + "|" + body + "|" + reason;
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private Query jobAttempt(BroadcastJobRecord job) {
        return Query.query(Criteria.where("_id").is(job.id()).and("status").is(job.status())
                .and("startedAt").is(job.startedAt()));
    }
}

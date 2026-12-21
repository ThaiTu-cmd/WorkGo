package com.workgo.trust.service;

import com.workgo.trust.entity.Report;
import com.workgo.trust.enumeration.ReportStatus;
import com.workgo.trust.enumeration.ReportTargetType;
import com.workgo.trust.exception.AppException;
import com.workgo.trust.exception.ErrorCode;
import com.workgo.trust.repository.client.CatalogClient;
import com.workgo.trust.repository.client.JobClient;

import java.time.Instant;
import java.util.UUID;

/** Durable moderation intent. The version is captured even if the client omitted it. */
public record ReportModeration(ReportTargetType type, UUID targetId, long version, UUID actorId,
                               String action, String reason, UUID authorUserId, UUID authorProviderId) {
    public static final String EVENT = "report.moderate";

    public record Target(UUID userId, UUID providerId, boolean hidden, long version) {}

    public static Target lookup(ReportTargetType type, UUID id, CatalogClient catalog, JobClient jobs) {
        if (type == ReportTargetType.SERVICE) {
            var state = catalog.moderationState(id);
            if (state != null && id.equals(state.serviceId()) && state.providerId() != null)
                return new Target(null, state.providerId(), state.hidden(), state.moderationVersion());
        } else if (type == ReportTargetType.JOB || type == ReportTargetType.POST) {
            var state = jobs.moderationState(id);
            if (state != null && id.equals(state.jobId()) && state.clientId() != null)
                return new Target(state.clientId(), null, state.hidden(), state.version());
        }
        throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
    }

    public void apply(CatalogClient catalog, JobClient jobs) {
        // An earlier PUT can have committed even when its response was lost.
        var current = lookup(type, targetId, catalog, jobs);
        if (!java.util.Objects.equals(authorUserId, current.userId())
                || !java.util.Objects.equals(authorProviderId, current.providerId()))
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        if (current.hidden()) return;
        if (current.version() != version) throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        if (type == ReportTargetType.SERVICE) {
            var ack = catalog.moderateService(targetId,
                    new CatalogClient.InternalModerationRequest(true, version, actorId, reason));
            if (ack != null && targetId.equals(ack.serviceId()) && authorProviderId.equals(ack.providerId()) && ack.hidden()) return;
        } else {
            var ack = jobs.moderateJob(targetId, new JobClient.InternalModerationRequest(true, version, actorId, reason));
            if (ack != null && targetId.equals(ack.jobId()) && authorUserId.equals(ack.clientId()) && ack.hidden()) return;
        }
        throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
    }

    static String complete(Report report, UUID actor, String action, String reason,
                           UUID userId, UUID providerId, TrustOutbox outbox) {
        report.setStatus("DISMISS".equals(action) ? ReportStatus.REJECTED : ReportStatus.RESOLVED);
        report.setResolvedAt(Instant.now());
        report.setResolvedBy(actor);
        String note = action + ": " + reason;
        report.setResolutionNote(note.length() <= 1000 ? note : reason);
        String message = "Cảm ơn bạn đã góp ý. WorkGo đã xem xét báo cáo và xử lý (" + action + "): " + reason;
        outbox.notifyWithContent(report.getReporterId(), null, "REPORT_STATUS_CHANGED",
                "Kết quả báo cáo của bạn", message, "REPORT", report.getReportId());
        if (providerId != null || (userId != null && !userId.equals(report.getReporterId()))) {
            String content = "WorkGo đã xem xét nội dung của bạn (" + action + "): " + reason;
            // The author's account cannot open the reporter's private report.
            boolean linkTarget = "WARN".equals(action) || "REQUEST_EDIT".equals(action);
            if (linkTarget) {
                outbox.notifyWithContent(userId, providerId, "REPORT_STATUS_CHANGED",
                        "Kết quả kiểm duyệt nội dung của bạn", content, report.getTargetType().name(), report.getTargetId());
            } else {
                outbox.add("REPORT", report.getReportId(), "notification.send", new TrustOutbox.Notification(
                        UUID.randomUUID(), userId, providerId, "REPORT_STATUS_CHANGED",
                        "Kết quả kiểm duyệt nội dung của bạn", content, null, null));
            }
        }
        return message;
    }
}

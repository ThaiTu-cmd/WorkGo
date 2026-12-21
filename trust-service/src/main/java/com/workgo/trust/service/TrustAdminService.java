package com.workgo.trust.service;

import com.workgo.trust.entity.*;
import com.workgo.trust.enumeration.*;
import com.workgo.trust.exception.*;
import com.workgo.trust.repository.*;
import com.workgo.trust.repository.client.CatalogClient;
import com.workgo.trust.repository.client.IdentityClient;
import com.workgo.trust.repository.client.JobClient;
import com.workgo.trust.repository.client.TrustClientException;
import com.workgo.trust.dto.request.client.*;
import com.workgo.trust.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import java.time.Instant;
import java.util.*;

@Service @RequiredArgsConstructor
public class TrustAdminService {
    private final ReviewRepository reviews;
    private final ReportRepository reports;
    private final DisputeRepository disputes;
    private final TrustAdminAuditRepository audit;
    private final TrustTransactions transactions;
    private final TrustOutbox outbox;
    private final IdentityClient identity;
    private final CatalogClient catalog;
    private final JobClient jobs;
    private final TokenUtils token;

    public record EvidenceExtensionResult(UUID disputeId, String party, Instant evidenceDueAt, boolean extensionUsed, Long version) {}

    public Review moderate(UUID id, ModerationStatus target, String reason, long version) {
        String effectiveReason = (reason == null || reason.isBlank())
                ? (target == ModerationStatus.APPROVED ? "REVIEW_RESTORED" : null)
                : reason.strip();
        admin(effectiveReason);
        if (target==null || target==ModerationStatus.PENDING) throw new AppException(ErrorCode.INVALID_REQUEST);
        var sample=reviews.findById(id).orElseThrow(()->new AppException(ErrorCode.REVIEW_NOT_FOUND));
        UUID provider=sample.getDirection()==ReviewDirection.CLIENT_TO_PROVIDER?sample.getRevieweeId():sample.getReviewerId();
        reviewIndependent(sample, provider);
        return transactions.locked(ReviewService.keys(sample.getOrderId(),provider,sample.getServiceId()),()->{
            var review=reviews.findById(id).orElseThrow(()->new AppException(ErrorCode.REVIEW_NOT_FOUND));
            version(review.getVersion(),version);
            if(review.getModerationStatus()==ModerationStatus.REJECTED)throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
            if (review.getModerationStatus()==target) throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
            log(id,"REVIEW_MODERATION",effectiveReason,review.getModerationStatus().name(),target.name());
            review.setModerationStatus(target); reviews.flush();
            if (review.isPublished() && review.getDirection()==ReviewDirection.CLIENT_TO_PROVIDER) {
                var stats=reviews.calculateRevieweeRatingStats(provider,ReviewDirection.CLIENT_TO_PROVIDER);
                outbox.add("PROVIDER",provider,"review.published.provider",new ProviderRatingStatsRequest(ReviewService.avg(stats),ReviewService.count(stats),transactions.nextVersion("rating:provider:"+provider)));
                if(review.getServiceId()!=null) {
                    var serviceStats=reviews.calculateServiceRatingStats(review.getServiceId());
                    outbox.add("SERVICE",review.getServiceId(),"review.published.service",new ServiceRatingStatsRequest(ReviewService.avg(serviceStats),ReviewService.count(serviceStats),transactions.nextVersion("rating:service:"+review.getServiceId())));
                }
            }
            return review;
        });
    }
    public record ReportResolutionResult(Report report, String action, boolean targetUpdated, String reporterMessage) {}

    public ReportResolutionResult resolveReport(UUID id, String actionRaw, long expectedReportVersion, String reasonRaw, List<String> evidenceRefs) {
        return resolveReport(id, actionRaw, expectedReportVersion, null, reasonRaw, evidenceRefs);
    }

    public ReportResolutionResult resolveReport(UUID id, String actionRaw, long expectedReportVersion, Long expectedTargetVersion, String reasonRaw, List<String> evidenceRefs) {
        String action = actionRaw == null ? "" : actionRaw.strip().toUpperCase(Locale.ROOT);
        if (!Set.of("HIDE", "REMOVE", "REQUEST_EDIT", "WARN", "DISMISS").contains(action)) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }
        String reason = (reasonRaw == null || reasonRaw.isBlank()) ? ("REPORT_ACTION_" + action) : reasonRaw.strip();
        admin(reason);
        var sample = reports.findById(id).orElseThrow(() -> new AppException(ErrorCode.REPORT_NOT_FOUND));
        reportIndependent(sample);
        boolean mutatesTarget = "HIDE".equals(action) || "REMOVE".equals(action);
        ReportTargetType targetType = sample.getTargetType();
        if (mutatesTarget && !Set.of(ReportTargetType.REVIEW, ReportTargetType.SERVICE, ReportTargetType.POST, ReportTargetType.JOB).contains(targetType)) {
            throw new AppException(ErrorCode.INVALID_REQUEST);
        }

        List<String> lockKeys = new ArrayList<>();
        lockKeys.add("report:" + id);
        if (targetType == ReportTargetType.REVIEW) {
            var revSample = reviews.findById(sample.getTargetId()).orElse(null);
            if (revSample != null) {
                UUID provider = revSample.getDirection() == ReviewDirection.CLIENT_TO_PROVIDER
                        ? revSample.getRevieweeId() : revSample.getReviewerId();
                reviewIndependent(revSample, provider);
                lockKeys.addAll(ReviewService.keys(revSample.getOrderId(), provider, revSample.getServiceId()));
            }
        }

        return transactions.locked(lockKeys, () -> {
            var r = reports.findById(id).orElseThrow(() -> new AppException(ErrorCode.REPORT_NOT_FOUND));
            version(r.getVersion(), expectedReportVersion);
            if (r.getStatus() == ReportStatus.RESOLVED || r.getStatus() == ReportStatus.REJECTED) {
                throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
            }
            boolean targetUpdated = false;
            UUID authorUserId = null;
            UUID authorProviderId = null;
            UUID actorId = token.getCurrentUserId();

            if (r.getTargetType() == ReportTargetType.REVIEW) {
                var revOpt = reviews.findById(r.getTargetId());
                if (revOpt.isEmpty()) {
                    if (mutatesTarget) throw new AppException(ErrorCode.TARGET_NOT_FOUND);
                } else {
                    var rev = revOpt.get();
                    if (rev.getDirection() == ReviewDirection.CLIENT_TO_PROVIDER) {
                        authorUserId = rev.getReviewerId();
                    } else {
                        authorProviderId = rev.getReviewerId();
                    }
                    if (mutatesTarget) {
                        if (expectedTargetVersion != null) {
                            version(rev.getVersion(), expectedTargetVersion);
                        }
                        if (rev.getModerationStatus() == ModerationStatus.REJECTED) {
                            throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
                        }
                        ModerationStatus desired = "REMOVE".equals(action) ? ModerationStatus.REJECTED : ModerationStatus.HIDDEN;
                        rev.setModerationStatus(desired);
                        reviews.flush();
                        targetUpdated = true;
                        UUID provider = rev.getDirection() == ReviewDirection.CLIENT_TO_PROVIDER
                                ? rev.getRevieweeId() : rev.getReviewerId();
                        if (rev.isPublished() && rev.getDirection() == ReviewDirection.CLIENT_TO_PROVIDER) {
                            var stats = reviews.calculateRevieweeRatingStats(provider, ReviewDirection.CLIENT_TO_PROVIDER);
                            outbox.add("PROVIDER", provider, "review.published.provider",
                                    new ProviderRatingStatsRequest(ReviewService.avg(stats), ReviewService.count(stats), transactions.nextVersion("rating:provider:" + provider)));
                            if (rev.getServiceId() != null) {
                                var serviceStats = reviews.calculateServiceRatingStats(rev.getServiceId());
                                outbox.add("SERVICE", rev.getServiceId(), "review.published.service",
                                        new ServiceRatingStatsRequest(ReviewService.avg(serviceStats), ReviewService.count(serviceStats), transactions.nextVersion("rating:service:" + rev.getServiceId())));
                            }
                        }
                    }
                }
            } else if (mutatesTarget && r.getTargetType() == ReportTargetType.SERVICE) {
                CatalogClient.InternalModerationResult res = callRemoteTarget(() ->
                        catalog.moderateService(r.getTargetId(),
                                new CatalogClient.InternalModerationRequest(true, expectedTargetVersion, actorId, reason)));
                if (res == null || !res.hidden()) {
                    throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
                }
                targetUpdated = true;
                authorProviderId = res.providerId();
            } else if (mutatesTarget && (r.getTargetType() == ReportTargetType.POST || r.getTargetType() == ReportTargetType.JOB)) {
                JobClient.InternalModerationResult res = callRemoteTarget(() ->
                        jobs.moderateJob(r.getTargetId(),
                                new JobClient.InternalModerationRequest(true, expectedTargetVersion, actorId, reason)));
                if (res == null || !res.hidden()) {
                    throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
                }
                targetUpdated = true;
                authorUserId = res.clientId();
            }

            if (mutatesTarget && !targetUpdated) {
                throw new AppException(ErrorCode.TARGET_NOT_FOUND);
            }

            String before = r.getStatus().name();
            ReportStatus nextStatus = "DISMISS".equals(action) ? ReportStatus.REJECTED : ReportStatus.RESOLVED;
            r.setStatus(nextStatus);
            if (r.getHandledBy() == null) r.setHandledBy(actorId);
            r.setResolvedAt(Instant.now());
            r.setResolvedBy(actorId);
            r.setResolutionNote(action + ": " + reason);
            reports.flush();

            String reporterContent = "Cảm ơn bạn đã góp ý. WorkGo đã xem xét báo cáo và xử lý (" + action + "): " + reason;
            outbox.notifyWithContent(r.getReporterId(), null, "REPORT_STATUS_CHANGED",
                    "Kết quả báo cáo của bạn", reporterContent, "REPORT", r.getReportId());
            if (authorUserId != null && !authorUserId.equals(r.getReporterId())) {
                String authorContent = "WorkGo đã xem xét nội dung của bạn (" + action + "): " + reason;
                outbox.notifyWithContent(authorUserId, null, "REPORT_STATUS_CHANGED",
                        "Kết quả kiểm duyệt nội dung của bạn", authorContent, "REPORT", r.getReportId());
            } else if (authorProviderId != null) {
                String authorContent = "WorkGo đã xem xét nội dung của bạn (" + action + "): " + reason;
                outbox.notifyWithContent(null, authorProviderId, "REPORT_STATUS_CHANGED",
                        "Kết quả kiểm duyệt nội dung của bạn", authorContent, "REPORT", r.getReportId());
            }
            log(id, "REPORT_RESOLUTION_" + action, reason, before, nextStatus.name());
            return new ReportResolutionResult(r, action, targetUpdated, reporterContent);
        });
    }

    private <T> T callRemoteTarget(java.util.function.Supplier<T> call) {
        try {
            return call.get();
        } catch (TrustClientException e) {
            if (e.getHttpStatus() == 404) throw new AppException(ErrorCode.TARGET_NOT_FOUND);
            if (e.getHttpStatus() == 409) throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        } catch (RuntimeException e) {
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        }
    }

    public Report report(UUID id,ReportStatus target,String reason,long version) {
        admin(reason);
        if(target==null || target==ReportStatus.PENDING) throw new AppException(ErrorCode.INVALID_REQUEST);
        var sample=reports.findById(id).orElseThrow(()->new AppException(ErrorCode.REPORT_NOT_FOUND));
        reportIndependent(sample);
        return transactions.locked(List.of("report:"+id),()->{
            var r=reports.findById(id).orElseThrow(()->new AppException(ErrorCode.REPORT_NOT_FOUND));version(r.getVersion(),version);
            if(r.getStatus()==ReportStatus.RESOLVED||r.getStatus()==ReportStatus.REJECTED||r.getStatus()==target)throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
            log(id,"REPORT_RESOLUTION",reason,r.getStatus().name(),target.name());r.setStatus(target);
            if(r.getHandledBy()==null)r.setHandledBy(token.getCurrentUserId());
            if(target==ReportStatus.RESOLVED||target==ReportStatus.REJECTED){r.setResolvedAt(Instant.now());r.setResolvedBy(token.getCurrentUserId());r.setResolutionNote(reason.strip());}reports.flush();outbox.notify(r.getReporterId(),null,"REPORT_STATUS_CHANGED","REPORT",r.getReportId());return r;
        });
    }
    public Dispute take(UUID id,String reason,long version) {
        admin(reason); var sample=disputes.findById(id).orElseThrow(DisputeNotFoundException::new);
        independent(sample);
        return transactions.locked(List.of("order:"+sample.getOrderId()),()->{
            var d=disputes.findById(id).orElseThrow(DisputeNotFoundException::new);version(d.getVersion(),version);
            if(d.getStatus()!=DisputeStatus.OPEN||d.getAssignedAdminId()!=null)throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
            Instant now = Instant.now();
            log(id,"DISPUTE_TAKE_OVER",reason,"OPEN","UNDER_REVIEW");
            d.setAssignedAdminId(token.getCurrentUserId());
            d.setClaimedAt(now);
            d.setStatus(DisputeStatus.UNDER_REVIEW);
            if (d.getEvidenceRequest() == null && d.getDecisionSlaDueAt() == null) {
                d.setDecisionSlaDueAt(now.plusSeconds(72 * 3600));
            }
            disputes.flush();return d;
        });
    }
    public Dispute requestEvidence(UUID id,String reason,long version) {
        admin(reason);var sample=disputes.findById(id).orElseThrow(DisputeNotFoundException::new);independent(sample);
        return transactions.locked(List.of("order:"+sample.getOrderId()),()->{
            var d=disputes.findById(id).orElseThrow(DisputeNotFoundException::new);version(d.getVersion(),version);assigned(d);
            if(d.getEvidenceRequest()!=null||d.getDecisionId()!=null)throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
            d.setEvidenceRequest(reason.strip());
            d.setDecisionSlaDueAt(null);
            // Deadline starts only after both durable notifications are acknowledged; worker sets it.
            outbox.notify(d.getClientId(),null,"DISPUTE_EVIDENCE_REQUESTED","DISPUTE",id);
            outbox.notify(null,d.getProviderId(),"DISPUTE_EVIDENCE_REQUESTED","DISPUTE",id);
            log(id,"DISPUTE_EVIDENCE_REQUEST",reason,"NONE","NOTIFICATION_PENDING");
            disputes.flush();return d;
        });
    }
    public EvidenceExtensionResult extendEvidence(UUID id, String partyRaw, Instant requestedUntil, String reason, long expectedVersion) {
        admin(reason);
        if (partyRaw == null || requestedUntil == null) throw new AppException(ErrorCode.INVALID_REQUEST);
        String party = partyRaw.strip().toUpperCase(Locale.ROOT);
        if (!Set.of("CLIENT", "PROVIDER").contains(party)) throw new AppException(ErrorCode.INVALID_REQUEST);
        var sample = disputes.findById(id).orElseThrow(DisputeNotFoundException::new);
        independent(sample);
        return transactions.locked(List.of("order:" + sample.getOrderId()), () -> {
            var d = disputes.findById(id).orElseThrow(DisputeNotFoundException::new);
            assigned(d);
            boolean isClient = "CLIENT".equals(party);
            boolean used = isClient ? d.isClientExtensionUsed() : d.isProviderExtensionUsed();
            Long baseVer = isClient ? d.getClientExtensionBaseVersion() : d.getProviderExtensionBaseVersion();
            Instant prevUntil = isClient ? d.getClientEvidenceExtendedUntil() : d.getProviderEvidenceExtendedUntil();
            String prevReason = isClient ? d.getClientExtensionReason() : d.getProviderExtensionReason();
            if (used && Objects.equals(baseVer, expectedVersion)) {
                if (Objects.equals(prevUntil, requestedUntil) && Objects.equals(prevReason, reason.strip())) {
                    return new EvidenceExtensionResult(d.getDisputeId(), party, prevUntil, true, d.getVersion());
                }
                throw new AppException(ErrorCode.IDEMPOTENCY_CONFLICT);
            }
            if (d.getDecisionId() != null || d.getStatus() != DisputeStatus.UNDER_REVIEW) {
                throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
            }
            version(d.getVersion(), expectedVersion);
            if (used || d.getEvidenceRequest() == null) {
                throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
            }
            Instant baseDeadline = isClient ? d.getClientEvidenceDeadline() : d.getProviderEvidenceDeadline();
            if (baseDeadline == null) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            if (!requestedUntil.isAfter(baseDeadline) || requestedUntil.isAfter(baseDeadline.plusSeconds(72 * 3600))) {
                throw new AppException(ErrorCode.INVALID_REQUEST);
            }
            if (isClient) {
                d.setClientEvidenceDeadline(requestedUntil);
                d.setClientEvidenceExtendedUntil(requestedUntil);
                d.setClientExtensionUsed(true);
                d.setClientExtensionReason(reason.strip());
                d.setClientExtensionBaseVersion(expectedVersion);
                outbox.notify(d.getClientId(), null, "DISPUTE_EVIDENCE_EXTENDED", "DISPUTE", id);
            } else {
                d.setProviderEvidenceDeadline(requestedUntil);
                d.setProviderEvidenceExtendedUntil(requestedUntil);
                d.setProviderExtensionUsed(true);
                d.setProviderExtensionReason(reason.strip());
                d.setProviderExtensionBaseVersion(expectedVersion);
                outbox.notify(null, d.getProviderId(), "DISPUTE_EVIDENCE_EXTENDED", "DISPUTE", id);
            }
            Instant maxDeadline = maxInstant(d.getClientEvidenceDeadline(), d.getProviderEvidenceDeadline());
            d.setEvidenceDeadline(maxDeadline);
            if (d.getClientEvidenceDeadline() != null && d.getProviderEvidenceDeadline() != null && maxDeadline != null) {
                d.setDecisionSlaDueAt(maxDeadline.plusSeconds(72 * 3600));
            }
            log(id, "DISPUTE_EVIDENCE_EXTENSION", reason, party + ":" + baseDeadline, party + ":" + requestedUntil);
            disputes.saveAndFlush(d);
            return new EvidenceExtensionResult(d.getDisputeId(), party, requestedUntil, true, d.getVersion());
        });
    }
    private static Instant maxInstant(Instant a, Instant b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isAfter(b) ? a : b;
    }
    private void reviewIndependent(Review r, UUID providerProfileId) {
        UUID user = token.getCurrentUserId();
        if (user.equals(r.getReviewerId()) || user.equals(r.getRevieweeId()) || providerProfileId.equals(token.getCurrentProviderIdOrNull())) {
            throw new AccessDeniedException("Review participant");
        }
        com.workgo.trust.dto.response.client.InternalProviderProfileResponse profile;
        try { profile = identity.getProviderProfile(providerProfileId); } catch (RuntimeException e) { throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE); }
        if (profile == null || !providerProfileId.equals(profile.providerProfileId()) || profile.userId() == null) {
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        }
        if (user.equals(profile.userId())) throw new AccessDeniedException("Review participant");
    }
    private void reportIndependent(Report r) {
        UUID user = token.getCurrentUserId();
        UUID currentProvider = token.getCurrentProviderIdOrNull();
        if (user.equals(r.getReporterId()) || user.equals(r.getTargetId()) || (currentProvider != null && currentProvider.equals(r.getTargetId()))) {
            throw new AccessDeniedException("Report participant");
        }
        if (r.getTargetType() == ReportTargetType.REVIEW) {
            reviews.findById(r.getTargetId()).ifPresent(rev -> {
                UUID provider = rev.getDirection() == ReviewDirection.CLIENT_TO_PROVIDER ? rev.getRevieweeId() : rev.getReviewerId();
                reviewIndependent(rev, provider);
            });
        } else if (r.getTargetType() == ReportTargetType.USER) {
            com.workgo.trust.dto.response.client.InternalProviderProfileResponse profile;
            try { profile = identity.getProviderProfile(r.getTargetId()); } catch (RuntimeException e) { profile = null; }
            if (profile != null && user.equals(profile.userId())) {
                throw new AccessDeniedException("Report participant");
            }
        }
    }
    public void independent(Dispute d) {
        UUID user=token.getCurrentUserId();
        if(user.equals(d.getClientId())||user.equals(d.getOpenedBy())||d.getProviderId().equals(token.getCurrentProviderIdOrNull()))throw new AccessDeniedException("Case participant");
        com.workgo.trust.dto.response.client.InternalProviderProfileResponse profile;
        try {profile=identity.getProviderProfile(d.getProviderId());}catch(RuntimeException e){throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);}
        if(profile==null||!d.getProviderId().equals(profile.providerProfileId())||profile.userId()==null)throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        if(user.equals(profile.userId()))throw new AccessDeniedException("Case participant");
    }
    public void assigned(Dispute d) {
        if(d.getStatus()!=DisputeStatus.UNDER_REVIEW||!token.getCurrentUserId().equals(d.getAssignedAdminId()))throw new AccessDeniedException("Assigned administrator required");
    }
    private void admin(String reason) {
        if(!token.hasRole("ROLE_ADMIN"))throw new AccessDeniedException("Administrator required");
        if(reason==null||reason.isBlank()||reason.length()>1000)throw new AppException(ErrorCode.INVALID_REQUEST);
    }
    private void version(Long actual,long expected){if(!Objects.equals(actual,expected))throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);}
    private void log(UUID id,String action,String reason,String before,String after){audit.save(new TrustAdminAudit(token.getCurrentUserId(),id,action,reason.strip(),before,after));}
}

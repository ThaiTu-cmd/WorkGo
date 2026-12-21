package com.workgo.job.service;

import com.workgo.job.entity.*;
import com.workgo.job.exception.*;
import com.workgo.job.repository.*;
import com.workgo.job.repository.client.IdentityClient;
import com.workgo.job.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

@Service @RequiredArgsConstructor
public class JobAdminService {
    private final JobAccess access;
    private final JobRepository jobs;
    private final JobAdminAuditRepository audit;
    private final TokenUtils token;
    private final ApplicationRepository applications;
    private final IdentityClient identity;
    @Transactional
    public Job moderate(UUID id, boolean hidden, String reason, long version) {
        access.role("ROLE_ADMIN");
        String effectiveReason = (reason == null || reason.isBlank())
                ? (hidden ? null : "JOB_RESTORED")
                : reason.strip();
        if (effectiveReason == null || effectiveReason.length()>1000) throw new AppException(ErrorCode.INVALID_REQUEST);
        var job=access.lock(id);
        UUID currentUser=token.getCurrentUserId();
        UUID provider=token.getCurrentProviderIdOrNull();
        if(job.getClientId().equals(currentUser)||provider!=null&&applications.existsByJob_JobIdAndProviderId(id,provider))
            throw new AccessDeniedException("Moderation conflict of interest");
        for (var app : applications.findAllByJob_JobId(id)) {
            if (provider != null && provider.equals(app.getProviderId())) {
                throw new AccessDeniedException("Moderation conflict of interest");
            }
            com.workgo.job.dto.response.client.ProviderProfileResponse profile;
            try { profile = identity.getProviderProfile(app.getProviderId()); }
            catch (RuntimeException e) { throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE); }
            if (profile == null || !app.getProviderId().equals(profile.getProviderProfileId()) || profile.getUserId() == null) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            if (currentUser.equals(profile.getUserId())) {
                throw new AccessDeniedException("Moderation conflict of interest");
            }
        }
        if (!java.util.Objects.equals(job.getVersion(),version)) throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        if (job.isModerationHidden()==hidden) throw new AppException(ErrorCode.INVALID_STATUS_TRANSITION);
        audit.save(new JobAdminAudit(currentUser,id,effectiveReason,job.isModerationHidden(),hidden));
        job.setModerationHidden(hidden);
        jobs.flush();
        return job;
    }

    public record InternalModerationResult(UUID jobId, UUID clientId, boolean hidden, long version) {}

    @Transactional(readOnly = true)
    public InternalModerationResult moderationState(UUID id) {
        var job = access.read(id);
        return new InternalModerationResult(id, job.getClientId(), job.isModerationHidden(), job.getVersion());
    }

    @Transactional
    public InternalModerationResult moderateInternal(UUID id, boolean hidden, Long expectedVersion, UUID actorId, String reason) {
        String effectiveReason = (reason == null || reason.isBlank())
                ? (hidden ? "REPORT_MODERATION_HIDE" : "JOB_RESTORED")
                : reason.strip();
        if (effectiveReason.length() > 1000) throw new AppException(ErrorCode.INVALID_REQUEST);
        var job = access.lock(id);
        if (expectedVersion != null && !java.util.Objects.equals(job.getVersion(), expectedVersion)) {
            throw new AppException(ErrorCode.CONCURRENT_MODIFICATION);
        }
        if (job.isModerationHidden() != hidden) {
            if (actorId != null) {
                audit.save(new JobAdminAudit(actorId, id, effectiveReason, job.isModerationHidden(), hidden));
            }
            job.setModerationHidden(hidden);
            jobs.flush();
        }
        return new InternalModerationResult(job.getJobId(), job.getClientId(), job.isModerationHidden(), job.getVersion());
    }
}

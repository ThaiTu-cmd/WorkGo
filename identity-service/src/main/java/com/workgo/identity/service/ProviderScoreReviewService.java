package com.workgo.identity.service;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.Exception.*;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.service.admin.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import java.time.Instant;
import java.util.*;

@Service @RequiredArgsConstructor
public class ProviderScoreReviewService {
    private final ProviderScoreReviewRepository reviews;
    private final ProviderReputationSnapshotRepository reputation;
    private final InternalProviderProfileRepository profiles;
    private final ProviderSanctionService sanctions;
    private final AdminAuditService audit;
    private final TrustScoreRecoveryClient trustRecovery;
    private final TransactionTemplate transactions;
    private static final String PENDING = "RECOVERY_PENDING";
    private static final int MAX_RECOVERY_ATTEMPTS = 2;

    public record Command(Long expectedReputationVersion,String outcome,String reason,String reference){}
    public record Pending(UUID providerId,UUID userId,int score,long sourceVersion,Instant lowScoreSince,long usedAttempts,long remainingAttempts,boolean recovering){}
    public record RecoveryDecision(String decision,Long expectedReputationVersion,String reason){}
    public record Receipt(UUID reviewId,UUID providerId,int score,long sourceVersion,String outcome,String reason,String reference,Instant reviewedAt,UUID sanctionId){}

    @Transactional(readOnly=true) @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public List<Pending> pending(){
        return reputation.pendingScoreReviews().stream()
                .map(p -> new Pending(p.getProviderId(), p.getUserId(), p.getScore(), p.getSourceVersion(),
                        p.getLowScoreSince(), p.getUsed(), Math.max(0, MAX_RECOVERY_ATTEMPTS - p.getUsed()), p.getRecovering()))
                .toList();
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public Receipt decideRecovery(UUID providerId, RecoveryDecision request) {
        if (request == null || request.decision() == null || request.expectedReputationVersion() == null) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }
        String decision = request.decision().strip().toUpperCase(Locale.ROOT);
        if (!Set.of("APPROVE", "REJECT").contains(decision)) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }
        // Commit the decision before HTTP. A lost reply can only replay the same approval.
        var review = transactions.execute(tx -> reserve(providerId, request, decision));
        if (!PENDING.equals(review.getOutcome())) return receipt(review);

        TrustScoreRecoveryClient.RecoveryReceipt result;
        try {
            result = trustRecovery.recoverLowScore(providerId, review.getReputationVersion(),
                    review.getActorId(), review.getReason());
        } catch (AppException ex) {
            if (ex.getErrorCode() == ErrorCode.STALE_VERSION || ex.getErrorCode() == ErrorCode.INVALID_STATE_TRANSITION) {
                transactions.executeWithoutResult(tx -> reviews.cancelRecovery(review.getId()));
            }
            throw ex;
        }
        return transactions.execute(tx -> complete(review, result));
    }

    private Receipt complete(ProviderScoreReview review, TrustScoreRecoveryClient.RecoveryReceipt result) {
        var score = reputation.lockByProviderId(review.getProviderId()).orElseThrow(() -> new AppException(ErrorCode.STALE_VERSION));
        if (result.sourceVersion() > score.getSourceVersion()) {
            if (result.score() >= 20) score.setLowScoreSince(null);
            else if (score.getLowScoreSince() == null) score.setLowScoreSince(Instant.now());
            score.setScore(result.score());
            score.setSourceVersion(result.sourceVersion());
            score.setPolicyVersion(result.policyVersion());
            reputation.saveAndFlush(score);
        }
        if (reviews.completeRecovery(review.getId()) == 1) {
            audit.record(AdminAction.builder()
                    .action(AdminActionType.SCORE_REVIEW_DECIDED)
                    .targetType("PROVIDER_SCORE_REVIEW").targetId(review.getId()).reason(review.getReason())
                    .beforeState(Map.of("outcome", PENDING))
                    .afterState(Map.of("outcome", "RECOVERY_APPROVED", "score", result.score(),
                            "reputationVersion", result.sourceVersion(), "actorId", review.getActorId()))
                    .build());
        }
        return receipt(reviews.findById(review.getId()).orElseThrow(() -> new AppException(ErrorCode.STALE_VERSION)));
    }

    private ProviderScoreReview reserve(UUID providerId, RecoveryDecision request, String decision) {
        var profile = profiles.findById(providerId).orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        if (profile.userId().equals(sanctions.actor())) {
            throw new AccessDeniedException("Independent score reviewer required");
        }
        profiles.lockFinancialRestriction(profile.userId()).orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        var score = reputation.lockByProviderId(providerId).orElseThrow(() -> new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        String outcome = "APPROVE".equals(decision) ? "RECOVERY_APPROVED" : "RECOVERY_REJECTED";
        String reason = request.reason() == null || request.reason().isBlank()
                ? ("APPROVE".equals(decision) ? "SCORE_RECOVERY_APPROVED" : "SCORE_RECOVERY_REJECTED")
                : request.reason().strip();
        if (reason.length() > 1000) throw new AppException(ErrorCode.REASON_REQUIRED);

        var existing = reviews.findByProviderIdAndReputationVersion(providerId, request.expectedReputationVersion()).orElse(null);
        if (existing != null) {
            if (PENDING.equals(existing.getOutcome()) && "APPROVE".equals(decision)) return existing;
            if (!existing.getOutcome().equals(outcome)) throw new AppException(ErrorCode.STALE_VERSION);
            return existing;
        }
        if (reviews.existsByProviderIdAndOutcome(providerId, PENDING)) throw new AppException(ErrorCode.STALE_VERSION);
        if (score.getSourceVersion() != request.expectedReputationVersion()) throw new AppException(ErrorCode.STALE_VERSION);
        if (score.getScore() < 0 || score.getScore() > 4) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);

        int beforeScore = score.getScore();
        if ("APPROVE".equals(decision)) {
            long used = reviews.countByUserIdAndOutcome(profile.userId(), "RECOVERY_APPROVED");
            if (used >= MAX_RECOVERY_ATTEMPTS) throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
            outcome = PENDING;
        }

        String ref = "SR-" + providerId.toString().substring(0, 8).toUpperCase(Locale.ROOT) + "-V" + request.expectedReputationVersion();
        var saved = reviews.saveAndFlush(new ProviderScoreReview(
                UUID.randomUUID(), providerId, profile.userId(), sanctions.actor(),
                beforeScore, request.expectedReputationVersion(), outcome, reason, ref, null));

        audit.record(AdminAction.builder()
                .action(AdminActionType.SCORE_REVIEW_DECIDED)
                .targetType("PROVIDER_SCORE_REVIEW")
                .targetId(saved.getId())
                .reason(reason)
                .beforeState(Map.of("score", beforeScore, "reputationVersion", request.expectedReputationVersion()))
                .afterState(Map.of("providerId", providerId, "outcome", outcome))
                .build());
        return saved;
    }

    @Transactional @PreAuthorize("hasRole('SUPER_ADMIN')")
    public Receipt review(UUID provider,Command request){
        if(request==null||request.expectedReputationVersion()==null||request.outcome()==null||!Set.of("KEEP_RESTRICTED","BAN_PROVIDER").contains(request.outcome())
                ||request.reason()==null||request.reason().isBlank()||request.reason().length()>1000||request.reference()==null||request.reference().isBlank()||request.reference().length()>200)
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        sanctions.requireSuperActor();
        var profile=profiles.findById(provider).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        if(profile.userId().equals(sanctions.actor()))throw new AccessDeniedException("Independent score reviewer required");
        profiles.lockFinancialRestriction(profile.userId()).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        var score=reputation.lockByProviderId(provider).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        String reason=request.reason().strip(),reference=request.reference().strip();
        var old=reviews.findByProviderIdAndReputationVersion(provider,request.expectedReputationVersion()).orElse(null);
        if(old!=null){
            if(!old.getOutcome().equals(request.outcome())||!old.getReason().equals(reason)||!old.getReference().equals(reference))throw new AppException(ErrorCode.STALE_VERSION);
            return receipt(old);
        }
        if(reviews.existsByProviderIdAndOutcome(provider, PENDING)) throw new AppException(ErrorCode.STALE_VERSION);
        if(score.getSourceVersion()!=request.expectedReputationVersion())throw new AppException(ErrorCode.STALE_VERSION);
        if(score.getScore()<0||score.getScore()>4)throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        if("BAN_PROVIDER".equals(request.outcome())&&!"ACTIVE".equals(profile.userStatus()))throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        UUID sanction=null;
        if("BAN_PROVIDER".equals(request.outcome()))sanction=sanctions.create(provider,new ProviderSanctionService.Create("PROVIDER",reason,reference,Instant.now(),null)).getId();
        var result=reviews.saveAndFlush(new ProviderScoreReview(UUID.randomUUID(),provider,profile.userId(),sanctions.actor(),score.getScore(),score.getSourceVersion(),request.outcome(),reason,reference,sanction));
        audit.record(AdminAction.builder().action(AdminActionType.PROVIDER_SANCTION_UPDATED).targetType("PROVIDER_SCORE_REVIEW").targetId(result.getId()).reason(reason)
                .beforeState(Map.of("score",score.getScore(),"reputationVersion",score.getSourceVersion()))
                .afterState(Map.of("providerId",provider,"outcome",request.outcome(),"reference",reference,"newWorkGranted",false)).build());
        return receipt(result);
    }

    @Transactional(readOnly=true)
    public List<Receipt> history(UUID provider){
        var profile=profiles.findById(provider).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        var auth=SecurityContextHolder.getContext().getAuthentication();
        boolean root=auth!=null&&auth.getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_SUPER_ADMIN"));
        if(!root&&!profile.userId().equals(sanctions.actor()))throw new AccessDeniedException("Provider review owner required");
        return reviews.findTop100ByProviderIdAndOutcomeNotOrderByReviewedAtDesc(provider, PENDING).stream().map(this::receipt).toList();
    }
    private Receipt receipt(ProviderScoreReview r){return new Receipt(r.getId(),r.getProviderId(),r.getScore(),r.getReputationVersion(),r.getOutcome(),r.getReason(),r.getReference(),r.getReviewedAt(),r.getSanctionId());}
}

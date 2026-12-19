package com.workgo.identity.service;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.Exception.*;
import com.workgo.identity.service.admin.*;
import com.workgo.identity.enumeration.AdminActionType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import com.workgo.identity.dto.PageResponse;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.*;
import java.util.*;
@Service @RequiredArgsConstructor
public class ProviderSanctionService {
    private final ProviderSanctionRepository sanctions;
    private final SanctionAppealRepository appeals;
    private final InternalProviderProfileRepository profiles;
    private final AdminAuditService audit;
    private final UserRepository users;
    private final RoleRepository roles;
    private final ProviderReputationSnapshotRepository reputation;
    private final ProviderRecoveryGrantRepository recoveries;
    private final SanctionProjectionService projections;
    private final PostingEligibilityService postingEligibility;
    private final NotificationOutbox notifications;
    public record Create(String scope,String reason,String reference,Instant effectiveAt,Instant expiresAt) {}
    public record RevokeSanctionRequest(@NotBlank @Size(max=1000) String reason,@NotNull Long expectedVersion) {}
    @Transactional(readOnly=true)
    public ProviderSanction get(UUID id) {
        var sanction=sanctions.findById(id).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        if(!sanction.getUserId().equals(actor())) throw new org.springframework.security.access.AccessDeniedException("Sanction owner required");
        return sanction;
    }
    public record Admission(UUID providerId,boolean mayReceiveNewOrders,boolean payoutAllowed,long sourceVersion,UUID recoveryGrantId,List<String> reasons) {}
    public UUID actor(){var auth=SecurityContextHolder.getContext().getAuthentication();if(auth==null||!(auth.getPrincipal() instanceof Jwt jwt)||jwt.getClaimAsString("userId")==null)throw new AppException(ErrorCode.UNAUTHENTICATED);return UUID.fromString(jwt.getClaimAsString("userId"));}
    @Transactional @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ProviderSanction create(UUID provider,Create req) {
        if(req==null||req.scope()==null||!Set.of("PROVIDER","ACCOUNT","SECURITY").contains(req.scope())||blank(req.reason())||req.reason().length()>1000
                ||blank(req.reference())||req.reference().length()>200||req.effectiveAt()==null
                ||req.expiresAt()!=null&&!req.expiresAt().isAfter(req.effectiveAt()))throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        requireSuperActor();
        var p=profiles.findById(provider).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        if(actor().equals(p.userId()))throw new AppException(ErrorCode.SELF_ACCOUNT_CHANGE_NOT_ALLOWED);
        profiles.lockFinancialRestriction(p.userId()).orElseThrow();
        var s=new ProviderSanction();s.setProviderId(provider);s.setUserId(p.userId());s.setActorId(actor());s.setScope(req.scope());
        s.setReason(req.reason().strip());s.setReference(req.reference().strip());s.setEffectiveAt(req.effectiveAt());s.setExpiresAt(req.expiresAt());
        s=sanctions.saveAndFlush(s);projections.refresh(provider);log(s,"SANCTION_CREATED",req.reason());notifications.enqueue(s.getUserId(),"SANCTION_CREATED","SANCTION",s.getId(),"A sanction decision is available",null);return s;
    }
    @Transactional
    public SanctionAppeal appeal(UUID id,String explanation) {
        if(blank(explanation)||explanation.length()>2000)throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        var s=sanctions.lock(id).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        if(!s.getUserId().equals(actor()))throw new org.springframework.security.access.AccessDeniedException("Sanction owner required");
        var old=appeals.findBySanctionIdAndUserId(id,actor()).orElse(null);
        if(old!=null){if(!old.getExplanation().equals(explanation.strip()))throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);return old;}
        if(s.getRevokedAt()!=null)throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        if(Instant.now().isAfter(s.getEffectiveAt().plus(Duration.ofDays(7))))throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        var a=new SanctionAppeal();a.setSanctionId(id);a.setUserId(actor());a.setExplanation(explanation.strip());a.setSubmittedAt(Instant.now());
        return appeals.saveAndFlush(a);
    }
    @Transactional @PreAuthorize("hasRole('SUPER_ADMIN')")
    public SanctionAppeal review(UUID id,boolean accepted,String reason,Long version) {
        if(blank(reason)||reason.length()>1000)throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        requireSuperActor();
        UUID sanctionId = appeals.findSanctionId(id).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        var s = sanctions.lock(sanctionId).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        if(s.getRevokedAt()!=null)throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        var a=appeals.lock(id).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        if(!Objects.equals(version,a.getVersion())||!"PENDING".equals(a.getStatus()))throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        if(actor().equals(s.getUserId())||actor().equals(s.getActorId()))throw new org.springframework.security.access.AccessDeniedException("Independent reviewer required");
        a.setStatus(accepted?"ACCEPTED":"REJECTED");a.setReviewedBy(actor());a.setReviewedAt(Instant.now());a.setDecisionReason(reason.strip());
        if(accepted){s.setRevokedAt(Instant.now());s.setRevokedBy(actor());s.setRevocationReason(reason.strip());sanctions.save(s);}
        projections.refresh(s.getProviderId(),s.getUserId());log(s,accepted?"SANCTION_REVOKED":"APPEAL_REJECTED",reason);notifications.enqueue(s.getUserId(),"SANCTION_APPEAL_REVIEWED","SANCTION",s.getId(),"Your sanction appeal has been reviewed",null);return appeals.save(a);
    }
    @Transactional(readOnly=true)
    public Admission admission(UUID provider) {
        var p=profiles.findById(provider).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        boolean active="ACTIVE".equals(p.userStatus());
        boolean blocked=sanctions.active(p.userId(),Set.of("PROVIDER","ACCOUNT","SECURITY"),Instant.now())>0;
        var score=reputation.findById(provider).orElse(null);
        var recovery=recoveries.findTopByProviderIdOrderByApprovedAtDesc(provider).orElse(null);
        UUID grant=score!=null&&score.getScore()>=5&&score.getScore()<20&&recovery!=null&&recovery.getExpiresAt().isAfter(Instant.now())&&recovery.getReputationVersion()==score.getSourceVersion()?recovery.getId():null;
        var reasons = new ArrayList<String>();
        if (!active) reasons.add("ACCOUNT_INACTIVE");
        if (blocked) reasons.add("SANCTION_ACTIVE");
        if (score == null) reasons.add("REPUTATION_PENDING");
        else if (score.getScore() < 20 && grant == null) reasons.add("LOW_REPUTATION");
        if (!p.acceptingOrders()) reasons.add("NOT_ACCEPTING_ORDERS");
        if (p.verificationStatus() != com.workgo.identity.enumeration.VerificationStatus.VERIFIED) reasons.add("PROVIDER_NOT_VERIFIED");
        if (active && !postingEligibility.personal(p.userId()).profileComplete()) reasons.add("PROFILE_INCOMPLETE");
        boolean payout=sanctions.active(p.userId(),Set.of("ACCOUNT","SECURITY"),Instant.now())==0;
        return new Admission(provider,reasons.isEmpty(),active&&payout,sanctions.revision(provider)+(score==null?0:score.getSourceVersion()),grant,List.copyOf(reasons));
    }
    public boolean payoutAllowed(UUID user){return users.findById(user).isPresent() && sanctions.active(user,Set.of("ACCOUNT","SECURITY"),Instant.now())==0;}
    @Transactional(readOnly=true) @PreAuthorize("hasRole('SUPER_ADMIN')")
    public PageResponse<ProviderSanction> listAdmin(Boolean activeOnly,String scope,UUID providerId,int page,int size) {
        if(page<0||size<1||size>100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        String normalizedScope=blank(scope)?null:scope.strip().toUpperCase(Locale.ROOT);
        if(normalizedScope!=null&&!Set.of("PROVIDER","ACCOUNT","SECURITY").contains(normalizedScope)) {
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        }
        Instant now=Instant.now();
        Pageable pageable=PageRequest.of(page,size,Sort.by(Sort.Order.desc("effectiveAt"),Sort.Order.desc("id")));
        Specification<ProviderSanction> spec=(root,query,cb)->{
            List<Predicate> predicates=new ArrayList<>();
            if(providerId!=null) predicates.add(cb.equal(root.get("providerId"),providerId));
            if(normalizedScope!=null) predicates.add(cb.equal(root.get("scope"),normalizedScope));
            if(Boolean.TRUE.equals(activeOnly)) {
                predicates.add(cb.isNull(root.get("revokedAt")));
                predicates.add(cb.lessThanOrEqualTo(root.get("effectiveAt"),now));
                predicates.add(cb.or(cb.isNull(root.get("expiresAt")),cb.greaterThan(root.get("expiresAt"),now)));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        var pageData=sanctions.findAll(spec,pageable);
        return PageResponse.<ProviderSanction>builder()
                .currentPage(pageData.getNumber())
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.getContent())
                .build();
    }
    @Transactional @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ProviderSanction revoke(UUID providerId,UUID sanctionId,RevokeSanctionRequest req) {
        if(req==null||blank(req.reason())||req.reason().strip().length()>1000||req.expectedVersion()==null) {
            throw new AppException(ErrorCode.REASON_REQUIRED);
        }
        requireSuperActor();
        var s=sanctions.lock(sanctionId).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));
        if(!providerId.equals(s.getProviderId())) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }
        if(actor().equals(s.getUserId())) throw new AppException(ErrorCode.SELF_ACCOUNT_CHANGE_NOT_ALLOWED);
        if(!Objects.equals(req.expectedVersion(),s.getVersion())) throw new AppException(ErrorCode.STALE_VERSION);
        Instant now=Instant.now();
        String previousStatus=effectiveStatus(s,now);
        if("EXPIRED".equals(previousStatus)||"REVOKED".equals(previousStatus)) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }
        profiles.lockProviderIncludingDeleted(s.getProviderId(), s.getUserId())
                .orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        String cleanReason=req.reason().strip();
        s.setRevokedAt(now);
        s.setRevokedBy(actor());
        s.setRevocationReason(cleanReason);
        s=sanctions.saveAndFlush(s);
        for (SanctionAppeal appeal : appeals.findBySanctionIdAndStatus(s.getId(), "PENDING")) {
            appeal.setStatus("CLOSED");
            appeal.setReviewedBy(s.getRevokedBy());
            appeal.setReviewedAt(now);
            appeal.setDecisionReason(cleanReason);
        }
        projections.refresh(s.getProviderId(),s.getUserId());
        audit.record(AdminAction.builder()
                .action(AdminActionType.SANCTION_REVOKED)
                .targetType("PROVIDER_SANCTION")
                .targetId(s.getId())
                .reason(cleanReason)
                .beforeState(Map.of("status",previousStatus,"version",req.expectedVersion()))
                .afterState(Map.of("status","REVOKED","action","SANCTION_REVOKED","version",s.getVersion()))
                .build());
        notifications.enqueue(s.getUserId(),"SANCTION_REVOKED","SANCTION",s.getId(),"A sanction has been revoked",null);
        return s;
    }
    public List<ProviderSanction> list(UUID provider){
        var p=profiles.findById(provider).orElseThrow(()->new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        boolean admin=SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream().anyMatch(a->a.getAuthority().equals("ROLE_SUPER_ADMIN"));
        if(!admin&&!p.userId().equals(actor()))throw new org.springframework.security.access.AccessDeniedException("Sanction owner required");
        return sanctions.findByProviderIdOrderByEffectiveAtDesc(provider);
    }
    void requireSuperActor(){
        roles.lockByName(com.workgo.identity.enumeration.RoleName.SUPER_ADMIN).orElseThrow(()->new AppException(ErrorCode.ROLE_NOT_EXISTED));
        var actor=users.lockActiveById(actor()).orElseThrow(()->new AppException(ErrorCode.UNAUTHORIZED));
        if(actor.getStatus()!=com.workgo.identity.enumeration.UserStatus.ACTIVE
                ||actor.getUserRoles().stream().noneMatch(r->r.getRole().getRoleName()==com.workgo.identity.enumeration.RoleName.SUPER_ADMIN)
                ||sanctions.active(actor.getUserId(),Set.of("ACCOUNT","SECURITY"),Instant.now())>0)throw new AppException(ErrorCode.UNAUTHORIZED);
    }
    private void log(ProviderSanction s,String action,String reason){audit.record(AdminAction.builder().action(AdminActionType.PROVIDER_SANCTION_UPDATED).targetType("PROVIDER_SANCTION").targetId(s.getId()).reason(reason).afterState(Map.of("action",action,"scope",s.getScope(),"providerId",s.getProviderId())).build());}
    static String effectiveStatus(ProviderSanction s,Instant now){
        if(s.getRevokedAt()!=null) return "REVOKED";
        if(s.getExpiresAt()!=null&&!s.getExpiresAt().isAfter(now)) return "EXPIRED";
        if(s.getEffectiveAt()!=null&&s.getEffectiveAt().isAfter(now)) return "SCHEDULED";
        return "ACTIVE";
    }
    private boolean blank(String v){return v==null||v.isBlank();}
}

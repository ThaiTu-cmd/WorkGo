package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.Mapper.ProviderProfileMapper;
import com.workgo.identity.dto.PageResponse;
import com.workgo.identity.dto.request.ProviderProfileCreationRequest;
import com.workgo.identity.dto.request.ProviderProfileUpdateRequest;
import com.workgo.identity.dto.response.ProviderProfileResponse;
import com.workgo.identity.entity.ProviderProfile;
import com.workgo.identity.entity.Role;
import com.workgo.identity.entity.User;
import com.workgo.identity.entity.UserRole;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.admin.AdminAction;
import com.workgo.identity.service.admin.AdminAuditService;
import com.workgo.identity.util.AttributeUtil;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class ProviderProfileService {

    ProviderProfileRepository providerProfileRepository;
    ProviderVerificationRepository providerVerificationRepository;
    ProviderTrustEventRepository providerTrustEvents;
    ProviderProfileMapper providerProfileMapper;
    UserRepository userRepository;
    RoleRepository roleRepository;
    UserRoleRepository userRoleRepository;
    AttributeUtil attributeUtil;
    AdminAuditService adminAuditService;


    //Tao provider profile
    public ProviderProfileResponse createProviderProfile(ProviderProfileCreationRequest request) {
        User user = attributeUtil.getCurrentUser();
        if (providerProfileRepository.existsByUser_UserId(user.getUserId()) )
            throw new AppException(ErrorCode.USER_ALREADY_PROVIDER);

        ProviderProfile providerProfile = ProviderProfile.builder()
                .providerType(request.getProviderType())
                .businessName(request.getBusinessName())
                .bio(request.getBio())
                .verificationStatus(VerificationStatus.PENDING)
                .user(user)
                .build();

        ProviderProfile savedProfile = providerProfileRepository.save(providerProfile);


        return providerProfileMapper.toProviderProfileResponse(savedProfile);
    }

    public ProviderProfileResponse getMyProviderProfile() {
        User user = attributeUtil.getCurrentUser();
        ProviderProfile providerProfile = providerProfileRepository
                .findByUser_UserId(user.getUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        return providerProfileMapper.toProviderProfileResponse(providerProfile);
    }


    public ProviderProfileResponse getProviderProfile(UUID providerId) {
        ProviderProfile providerProfile = providerProfileRepository.findById(providerId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        return providerProfileMapper.toProviderProfileResponse(providerProfile);
    }


    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<ProviderProfileResponse> getProvidersByVerificationStatus(
              String status, int page, int size, String query) {

        VerificationStatus resolvedStatus = null;
        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            try {
                resolvedStatus = VerificationStatus.valueOf(status.trim().toUpperCase(java.util.Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new AppException(ErrorCode.INVALID_KEY);
            }
        }
        return getProvidersByVerificationStatus(resolvedStatus, page, size, query);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<ProviderProfileResponse> getProvidersByVerificationStatus(
              VerificationStatus status, int page, int size, String query) {

        if (page < 0 || size < 1 || size > 100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        Sort sort = Sort.by("joinedAt", "providerProfileId").descending();

        Pageable pageable = PageRequest.of(page, size, sort);

        String term = query == null ? "" : query.trim().toLowerCase(java.util.Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        var pageData = providerProfileRepository.filterForAdmin(status, "%" + term + "%", pageable);

        return PageResponse.<ProviderProfileResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.getContent())
                .build();
    }


    public ProviderProfileResponse updateMyProviderProfile(ProviderProfileUpdateRequest request) {
        if (request == null || request.getHeadline() != null && request.getHeadline().length() > 160
                || request.getBio() != null && request.getBio().length() > 5000
                || request.getServiceArea() != null && request.getServiceArea().length() > 255
                || request.getLanguages() != null && request.getLanguages().length() > 255
                || request.getWorkingHours() != null && request.getWorkingHours().length() > 255
                || request.getCertificationsJson() != null && request.getCertificationsJson().length() > 10000
                || request.getYearsOfExperience() != null && (request.getYearsOfExperience() < 0 || request.getYearsOfExperience() > 80)
                || request.getCoverUrl() != null && request.getCoverUrl().strip().toLowerCase(java.util.Locale.ROOT).startsWith("data:"))
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        User user = attributeUtil.getCurrentUser();

        ProviderProfile providerProfile = providerProfileRepository
                .findByUser_UserId(user.getUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        providerProfileMapper.updateProviderProfile(providerProfile, request);
        providerProfile.setUpdatedAt(Instant.now());

        return providerProfileMapper.toProviderProfileResponse(providerProfileRepository.save(providerProfile));
    }


    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ProviderProfileResponse updateVerificationStatus(UUID providerId, VerificationStatus status) {
        ProviderProfile providerProfile = providerProfileRepository.findById(providerId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        User user = providerProfile.getUser();
        if (user != null) {
            providerProfile = providerProfileRepository.lockByUserId(user.getUserId())
                    .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
            user = providerProfile.getUser();
        }
        User actor = attributeUtil.getCurrentUser();
        if (user != null && actor != null && actor.getUserId().equals(user.getUserId())) {
            throw new AppException(ErrorCode.SELF_ACCOUNT_CHANGE_NOT_ALLOWED);
        }

        VerificationStatus beforeStatus = providerProfile.getVerificationStatus();

        if (status == VerificationStatus.VERIFIED) {
            boolean hasVerifiedKyc = providerVerificationRepository
                    .existsByVerificationStatusAndProviderProfile_ProviderProfileIdAndIsDeleted(
                            VerificationStatus.VERIFIED, providerId, 0);
            boolean hasPendingKyc = providerVerificationRepository
                    .existsByVerificationStatusAndProviderProfile_ProviderProfileIdAndIsDeleted(
                            VerificationStatus.PENDING, providerId, 0);
            if (!hasVerifiedKyc || hasPendingKyc) {
                throw new AppException(ErrorCode.INVALID_CONDITION_PROVIDER);
            }
        }

        providerProfile.setVerificationStatus(
                providerProfile.getVerificationStatus().transitionTo(status));

        if (status == VerificationStatus.VERIFIED && user != null) {
            grantProviderAccess(user, providerProfile);
        }

        providerProfile.setUpdatedAt(Instant.now());

        ProviderProfile savedProfile = providerProfileRepository.saveAndFlush(providerProfile);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.PROVIDER_STATUS_UPDATED)
                .targetType("PROVIDER_PROFILE")
                .targetId(providerId)
                .beforeState(Map.of("verificationStatus", beforeStatus))
                .afterState(Map.of("verificationStatus", savedProfile.getVerificationStatus()))
                .build());

        return providerProfileMapper.toProviderProfileResponse(savedProfile);
    }


    public record ApplicationDecisionResult(
            UUID providerProfileId,
            UUID verificationId,
            VerificationStatus profileStatus,
            VerificationStatus verificationStatus
    ) {}

    /**
     * Atomic decision updating both the ProviderProfile and its locked KYC verification
     * in a single transaction so neither record can end up half-reviewed or approved without valid KYC.
     */
    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ApplicationDecisionResult decideApplication(UUID providerId, String decision, String reason) {
        return decideApplication(providerId, decision, null, reason);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ApplicationDecisionResult decideApplication(
            UUID providerId, String decision, UUID expectedVerificationId, String reason) {
        String normalized = decision == null ? "" : decision.trim().toUpperCase(java.util.Locale.ROOT);
        VerificationStatus target;
        if ("APPROVE".equals(normalized) || "VERIFIED".equals(normalized)) {
            target = VerificationStatus.VERIFIED;
        } else if ("REJECT".equals(normalized) || "REJECTED".equals(normalized)) {
            target = VerificationStatus.REJECTED;
        } else {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }

        ProviderProfile profile = providerProfileRepository.findById(providerId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
        User user = profile.getUser();
        if (user != null) {
            profile = providerProfileRepository.lockByUserId(user.getUserId())
                    .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));
            user = profile.getUser();
        }
        User actor = attributeUtil.getCurrentUser();
        if (user != null && actor != null && actor.getUserId().equals(user.getUserId())) {
            throw new AppException(ErrorCode.SELF_ACCOUNT_CHANGE_NOT_ALLOWED);
        }

        String auditReason = (reason == null || reason.isBlank())
                ? ("PROVIDER_APPLICATION_" + target.name())
                : reason.trim();
        if (auditReason.length() > 500) throw new AppException(ErrorCode.REASON_REQUIRED);

        com.workgo.identity.entity.ProviderVerification kyc;
        var pendingLocked = providerVerificationRepository.lockByProviderAndStatus(providerId, VerificationStatus.PENDING);

        if (expectedVerificationId != null) {
            kyc = providerVerificationRepository.lockById(expectedVerificationId)
                    .filter(v -> v.getIsDeleted() == 0
                            && v.getProviderProfile() != null
                            && providerId.equals(v.getProviderProfile().getProviderProfileId()))
                    .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));

            // Idempotent replay of an identical decision on the exact bound KYC submission.
            if (kyc.getVerificationStatus() == target && profile.getVerificationStatus() == target) {
                return new ApplicationDecisionResult(
                        providerId, kyc.getProviderVerificationId(),
                        profile.getVerificationStatus(), kyc.getVerificationStatus());
            }

            if (kyc.getVerificationStatus() != VerificationStatus.PENDING) {
                throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
            }
            // Reject if another pending submission replaced or coexists with the reviewed one.
            boolean hasOtherPending = pendingLocked.stream()
                    .anyMatch(v -> !expectedVerificationId.equals(v.getProviderVerificationId()));
            if (hasOtherPending) {
                throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
            }
        } else {
            if (pendingLocked.isEmpty() || pendingLocked.size() > 1) {
                throw new AppException(ErrorCode.INVALID_CONDITION_PROVIDER);
            }
            kyc = pendingLocked.getFirst();
        }

        VerificationStatus beforeProfileStatus = profile.getVerificationStatus();
        VerificationStatus beforeKycStatus = kyc.getVerificationStatus();

        if (beforeProfileStatus == VerificationStatus.PENDING) {
            profile.setVerificationStatus(beforeProfileStatus.transitionTo(target));
        } else if (beforeProfileStatus == VerificationStatus.REJECTED) {
            // Resubmitted KYC after prior rejection: allow moving directly to target decision.
            profile.setVerificationStatus(target);
        } else if (beforeProfileStatus == target) {
            // Profile already matches target (e.g. already VERIFIED provider submitting renewal KYC).
            profile.setVerificationStatus(target);
        } else {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }

        Instant now = Instant.now();
        kyc.setVerificationStatus(beforeKycStatus.transitionTo(target));
        kyc.setVerifiedAt(now);
        kyc.setVerifiedBy(actor != null ? actor.getUserId() : null);
        kyc.setUpdatedAt(now);
        providerVerificationRepository.save(kyc);

        if (target == VerificationStatus.VERIFIED && user != null) {
            grantProviderAccess(user, profile);
        }

        profile.setUpdatedAt(now);
        ProviderProfile saved = providerProfileRepository.saveAndFlush(profile);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.PROVIDER_APPLICATION_DECIDED)
                .targetType("PROVIDER_APPLICATION")
                .targetId(providerId)
                .reason(auditReason)
                .beforeState(Map.of(
                        "profileStatus", beforeProfileStatus,
                        "verificationStatus", beforeKycStatus,
                        "verificationId", kyc.getProviderVerificationId().toString()))
                .afterState(Map.of(
                        "profileStatus", saved.getVerificationStatus(),
                        "verificationStatus", kyc.getVerificationStatus(),
                        "verificationId", kyc.getProviderVerificationId().toString()))
                .build());

        return new ApplicationDecisionResult(
                providerId, kyc.getProviderVerificationId(),
                saved.getVerificationStatus(), kyc.getVerificationStatus());
    }

    private void grantProviderAccess(User user, ProviderProfile profile) {
        boolean hasProviderRole = user.getUserRoles().stream()
                .anyMatch(ur -> ur.getRole().getRoleName() == RoleName.PROVIDER);
        if (!hasProviderRole) {
            Role role = roleRepository.getOrCreate(RoleName.PROVIDER);
            UserRole userRole = UserRole.builder()
                    .grantedAt(Instant.now())
                    .userNameHost("System")
                    .user(user)
                    .role(role)
                    .build();
            userRoleRepository.save(userRole);
            user.getUserRoles().add(userRole);
            user.setAuthorizationVersion(user.getAuthorizationVersion() + 1);
        }
        user.setProviderProfile(profile);
        userRepository.save(user);
        UUID providerId = profile.getProviderProfileId();
        if (!providerTrustEvents.existsById(providerId)) {
            providerTrustEvents.save(new com.workgo.identity.entity.ProviderTrustEvent(providerId, user.getUserId()));
        }
    }

    public void deleteMyProviderProfile() {
        User user = attributeUtil.getCurrentUser();
        ProviderProfile providerProfile = providerProfileRepository
                .findByUser_UserId(user.getUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        providerProfile.setIsDeleted(attributeUtil.createDeletedMark());
        providerProfile.setUpdatedAt(Instant.now());

        providerProfileRepository.save(providerProfile);
    }

}

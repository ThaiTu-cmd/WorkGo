package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.Mapper.ProviderVerificationMapper;
import com.workgo.identity.dto.PageResponse;
import com.workgo.identity.dto.request.ProviderVerificationCreationRequest;
import com.workgo.identity.dto.request.ProviderVerificationReviewRequest;
import com.workgo.identity.dto.response.ProviderVerificationResponse;
import com.workgo.identity.entity.ProviderProfile;
import com.workgo.identity.entity.ProviderVerification;
import com.workgo.identity.entity.User;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.repository.ProviderProfileRepository;
import com.workgo.identity.repository.ProviderVerificationRepository;
import com.workgo.identity.service.admin.AdminAction;
import com.workgo.identity.service.admin.AdminAuditService;
import com.workgo.identity.util.AttributeUtil;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class ProviderVerificationService {

    ProviderVerificationRepository providerVerificationRepository;
    ProviderProfileRepository providerProfileRepository;
    ProviderProfileService providerProfileService;
    ProviderVerificationMapper providerVerificationMapper;
    AttributeUtil attributeUtil;
    AdminAuditService adminAuditService;

    @Transactional
    public ProviderVerificationResponse createVerification(ProviderVerificationCreationRequest request) {
        User user = attributeUtil.getCurrentUser();

        ProviderProfile providerProfile = providerProfileRepository
                .lockByUserId(user.getUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        if (providerVerificationRepository
                .existsByProviderProfile_ProviderProfileIdAndVerificationStatusAndIsDeleted(
                        providerProfile.getProviderProfileId(), VerificationStatus.PENDING, 0)) {
            throw new AppException(ErrorCode.PROVIDER_VERIFICATION_PENDING);
        }

        Instant now = Instant.now();
        if (providerProfile.getVerificationStatus() == VerificationStatus.REJECTED) {
            providerProfile.setVerificationStatus(VerificationStatus.PENDING);
            providerProfile.setUpdatedAt(now);
            providerProfileRepository.save(providerProfile);
        }

        ProviderVerification verification = ProviderVerification.builder()
                .verificationType(request.getVerificationType())
                .documentType(request.getDocumentType())
                .submittedAt(now)
                .providerProfile(providerProfile)
                .build();

        providerVerificationRepository.save(verification);

        return providerVerificationMapper.toProviderVerificationResponse(verification);
    }


    public PageResponse<ProviderVerificationResponse> getMyVerifications(int page, int size) {
        User user = attributeUtil.getCurrentUser();

        ProviderProfile providerProfile = providerProfileRepository
                .findByUser_UserId(user.getUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED));

        Sort sort = Sort.by("createdAt").descending();
        Pageable pageable = PageRequest.of(page, size, sort);

        var pageData = providerVerificationRepository
                .findAllByProviderProfile_ProviderProfileIdAndIsDeleted(
                        providerProfile.getProviderProfileId(), 0, pageable);

        return PageResponse.<ProviderVerificationResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.stream()
                        .map(providerVerificationMapper::toProviderVerificationResponse)
                        .toList())
                .build();
    }

    public ProviderVerificationResponse getVerification(UUID verificationId) {
        ProviderVerification verification = providerVerificationRepository.findById(verificationId)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));

        if (!isAdminOrSuperAdmin()) {
            assertOwner(verification);
            if (verification.getIsDeleted() != 0) {
                throw new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED);
            }
        }

        return providerVerificationMapper.toProviderVerificationResponse(verification);
    }


    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public PageResponse<ProviderVerificationResponse> getVerificationsByStatus(
            VerificationStatus status, UUID providerProfileId, int page, int size) {

        if (page < 0 || size < 1 || size > 100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        Sort sort = Sort.by("submittedAt", "providerVerificationId").descending();
        Pageable pageable = PageRequest.of(page, size, sort);

        VerificationStatus filter = status == null && providerProfileId == null ? VerificationStatus.PENDING : status;
        Page<ProviderVerification> pageData = providerVerificationRepository.findAdminVerifications(providerProfileId, filter, pageable);

        return PageResponse.<ProviderVerificationResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.stream()
                        .map(providerVerificationMapper::toProviderVerificationResponse)
                        .toList())
                .build();
    }

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ProviderVerificationResponse reviewVerification(
            UUID verificationId, ProviderVerificationReviewRequest request) {

        VerificationStatus target = request.getVerificationStatus();
        if (target == VerificationStatus.VERIFIED || target == VerificationStatus.REJECTED) {
            ProviderVerification found = providerVerificationRepository.findById(verificationId)
                    .filter(v -> v.getIsDeleted() == 0 && v.getProviderProfile() != null)
                    .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));
            UUID providerId = found.getProviderProfile().getProviderProfileId();
            providerProfileService.decideApplication(providerId, target.name(), verificationId, "PROVIDER_VERIFICATION_REVIEWED");
            ProviderVerification updated = providerVerificationRepository.findById(verificationId)
                    .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));
            return providerVerificationMapper.toProviderVerificationResponse(updated);
        }

        ProviderVerification verification = providerVerificationRepository.lockById(verificationId)
                .filter(found -> found.getIsDeleted() == 0)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));

        User admin = attributeUtil.getCurrentUser();
        VerificationStatus beforeStatus = verification.getVerificationStatus();

        verification.setVerificationStatus(
                verification.getVerificationStatus().transitionTo(target)
        );
        verification.setVerifiedAt(Instant.now());
        verification.setVerifiedBy(admin.getUserId());
        verification.setUpdatedAt(Instant.now());

        ProviderVerification savedVerification = providerVerificationRepository.save(verification);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.PROVIDER_VERIFICATION_REVIEWED)
                .targetType("PROVIDER_VERIFICATION")
                .targetId(verificationId)
                .beforeState(Map.of("verificationStatus", beforeStatus))
                .afterState(Map.of("verificationStatus", savedVerification.getVerificationStatus()))
                .build());

        return providerVerificationMapper.toProviderVerificationResponse(savedVerification);
    }

    @Transactional
    public void deleteVerification(UUID verificationId) {
        ProviderVerification verification = providerVerificationRepository.lockById(verificationId)
                .filter(found -> found.getIsDeleted() == 0)
                .orElseThrow(() -> new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED));

        assertOwner(verification);
        if (verification.getVerificationStatus() != VerificationStatus.PENDING) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }

        verification.setIsDeleted(attributeUtil.createDeletedMark());
        verification.setUpdatedAt(Instant.now());

        providerVerificationRepository.save(verification);
    }

    //=====================================

    private void assertOwner(ProviderVerification verification) {

        if (!verification.getProviderProfile().getUser().getUserId().equals(attributeUtil.getCurrentUser().getUserId())) {
            throw new AppException(ErrorCode.PROVIDER_VERIFICATION_NOT_EXISTED);
        }
    }

    private boolean isAdminOrSuperAdmin() {

        return SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> "ROLE_SUPER_ADMIN".equals(authority.getAuthority())
                        || "ROLE_ADMIN".equals(authority.getAuthority()));
    }
}

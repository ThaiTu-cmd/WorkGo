package com.workgo.identity.controller.admin;

import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.response.AdminActorSummaryResponse;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.repository.ProviderProfileRepository;
import com.workgo.identity.repository.ProviderProfileRepository.ActorProviderProjection;
import com.workgo.identity.repository.ProviderReputationSnapshotRepository;
import com.workgo.identity.repository.ProviderVerificationRepository;
import com.workgo.identity.repository.SanctionAppealRepository;
import com.workgo.identity.repository.SecuritySupportRequestRepository;
import com.workgo.identity.repository.UserRepository;
import com.workgo.identity.repository.UserRepository.ActorUserProjection;
import com.workgo.identity.repository.UserRoleRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class AdminDirectoryAndOpsController {

    UserRepository userRepository;
    UserRoleRepository userRoleRepository;
    ProviderProfileRepository providerProfileRepository;
    ProviderVerificationRepository providerVerificationRepository;
    SanctionAppealRepository sanctionAppealRepository;
    ProviderReputationSnapshotRepository providerReputationSnapshotRepository;
    SecuritySupportRequestRepository securitySupportRequestRepository;
    com.workgo.identity.service.ProviderProfileService providerProfileService;

    public record ProviderApplicationDecisionRequest(
            String decision, UUID verificationId, String reasonCode, String reason) {}

    @PostMapping("/provider-applications/{id}/decision")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ApiResponse<com.workgo.identity.service.ProviderProfileService.ApplicationDecisionResult> decideProviderApplication(
            @org.springframework.web.bind.annotation.PathVariable UUID id,
            @RequestBody ProviderApplicationDecisionRequest request
    ) {
        String note = request.reason() != null && !request.reason().isBlank()
                ? request.reason().trim()
                : request.reasonCode();
        return ApiResponse.<com.workgo.identity.service.ProviderProfileService.ApplicationDecisionResult>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(providerProfileService.decideApplication(id, request.decision(), request.verificationId(), note))
                .build();
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> stats() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalUsers", userRepository.countAllAnyStatus());
        result.put("activeUsers", userRepository.countByStatusNative(UserStatus.ACTIVE.name()));
        result.put("disabledUsers", userRepository.countByStatusNative(UserStatus.DISABLE.name()));
        result.put("pendingProviders", providerProfileRepository.countActiveByVerificationStatus(VerificationStatus.PENDING));
        result.put("pendingProviderPeople", providerProfileRepository.countDistinctUsersAwaitingReview());
        result.put("operationsAdminCount", userRoleRepository.countByRole_RoleNameAndUser_Status(RoleName.ADMIN, UserStatus.ACTIVE));
        result.put("verifiedProviders", providerProfileRepository.countActiveByVerificationStatus(VerificationStatus.VERIFIED));
        result.put("suspendedProviders", providerProfileRepository.countActiveByVerificationStatus(VerificationStatus.SUSPENDED));
        result.put("pendingVerifications", providerVerificationRepository.countActiveByVerificationStatus(VerificationStatus.PENDING));
        result.put("pendingSanctionAppeals", sanctionAppealRepository.countByStatus("PENDING"));
        result.put("pendingScoreReviews", providerReputationSnapshotRepository.countPendingScoreReviews());
        result.put("openSecuritySupport", securitySupportRequestRepository.countByStatus("OPEN"));
        result.put("escalatedSecuritySupport", securitySupportRequestRepository.countActiveEscalated());
        return ApiResponse.<Map<String, Object>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(result)
                .build();
    }

    public record ActorLookupRequest(@NotNull @Size(max = 50) List<UUID> ids) {
    }

    @PostMapping("/actors/lookup")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<AdminActorSummaryResponse>> lookupActors(
            @RequestBody @Valid ActorLookupRequest request
    ) {
        Set<UUID> requestedIds = request.ids().stream()
                .filter(Objects::nonNull)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        if (requestedIds.isEmpty()) {
            return success(List.of());
        }

        var users = userRepository.findActorUsers(requestedIds);
        if (users.isEmpty()) return success(List.of());
        var userIds = users.stream().map(user -> UUID.fromString(user.getUserId())).toList();

        Map<UUID, ActorProviderProjection> providersByUserId = new LinkedHashMap<>();
        for (ActorProviderProjection profile : providerProfileRepository.findActorProviderSummariesByUserIds(userIds)) {
            providersByUserId.put(UUID.fromString(profile.getUserId()), profile);
        }
        Map<String, List<String>> rolesByUser = new LinkedHashMap<>();
        for (var role : userRepository.findRoleNames(userIds)) {
            rolesByUser.computeIfAbsent(role.getUserId(), ignored -> new ArrayList<>()).add(role.getRoleName());
        }

        List<AdminActorSummaryResponse> summaries = users.stream()
                .map(user -> toSummary(user, providersByUserId.get(UUID.fromString(user.getUserId())),
                        rolesByUser.getOrDefault(user.getUserId(), List.of())))
                .toList();

        return success(summaries);
    }

    private AdminActorSummaryResponse toSummary(ActorUserProjection user, ActorProviderProjection provider, List<String> roles) {
        String fullName = Stream.of(user.getFirstName(), user.getLastName())
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(part -> !part.isEmpty())
                .collect(Collectors.joining(" "));

        String displayName;
        if (!fullName.isEmpty()) {
            displayName = fullName;
        } else if (provider != null && provider.getBusinessName() != null && !provider.getBusinessName().isBlank()) {
            displayName = provider.getBusinessName().trim();
        } else {
            displayName = user.getUserName();
        }

        return new AdminActorSummaryResponse(
                UUID.fromString(user.getUserId()),
                provider == null || provider.getProviderProfileId() == null ? null : UUID.fromString(provider.getProviderProfileId()),
                displayName,
                user.getUserName(),
                user.getStatus(),
                roles,
                provider == null ? null : provider.getBusinessName(),
                provider == null ? null : provider.getProviderType(),
                provider == null ? null : provider.getVerificationStatus(),
                provider == null ? null : provider.getFinanciallyRestricted()
        );
    }

    private ApiResponse<List<AdminActorSummaryResponse>> success(List<AdminActorSummaryResponse> result) {
        return ApiResponse.<List<AdminActorSummaryResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(result)
                .build();
    }
}

package com.workgo.identity.controller.admin;

import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.response.AdminActorSummaryResponse;
import com.workgo.identity.entity.User;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.repository.ProviderProfileRepository;
import com.workgo.identity.repository.ProviderProfileRepository.ActorProviderProjection;
import com.workgo.identity.repository.ProviderReputationSnapshotRepository;
import com.workgo.identity.repository.ProviderVerificationRepository;
import com.workgo.identity.repository.SanctionAppealRepository;
import com.workgo.identity.repository.SecuritySupportRequestRepository;
import com.workgo.identity.repository.UserRepository;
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
    ProviderProfileRepository providerProfileRepository;
    ProviderVerificationRepository providerVerificationRepository;
    SanctionAppealRepository sanctionAppealRepository;
    ProviderReputationSnapshotRepository providerReputationSnapshotRepository;
    SecuritySupportRequestRepository securitySupportRequestRepository;

    @GetMapping("/stats")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> stats() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalUsers", userRepository.countAllAnyStatus());
        result.put("activeUsers", userRepository.countByStatusNative(UserStatus.ACTIVE.name()));
        result.put("disabledUsers", userRepository.countByStatusNative(UserStatus.DISABLE.name()));
        result.put("pendingProviders", providerProfileRepository.countByVerificationStatus(VerificationStatus.PENDING));
        result.put("verifiedProviders", providerProfileRepository.countByVerificationStatus(VerificationStatus.VERIFIED));
        result.put("suspendedProviders", providerProfileRepository.countByVerificationStatus(VerificationStatus.SUSPENDED));
        result.put("pendingVerifications", providerVerificationRepository.countByVerificationStatusAndIsDeleted(VerificationStatus.PENDING, 0));
        result.put("pendingSanctionAppeals", sanctionAppealRepository.countByStatus("PENDING"));
        result.put("pendingScoreReviews", providerReputationSnapshotRepository.countPendingScoreReviews());
        result.put("openSecuritySupport", securitySupportRequestRepository.countByStatus("OPEN"));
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

        List<User> directUsers = userRepository.findAllByIdAnyStatus(requestedIds);
        Map<UUID, User> usersById = new LinkedHashMap<>();
        for (User user : directUsers) {
            usersById.put(user.getUserId(), user);
        }

        Set<UUID> missingOwnerIds = new LinkedHashSet<>();
        for (String rawOwnerId : providerProfileRepository.findUserIdsByProviderProfileIds(requestedIds)) {
            UUID ownerId = UUID.fromString(rawOwnerId);
            if (!usersById.containsKey(ownerId)) {
                missingOwnerIds.add(ownerId);
            }
        }

        if (!missingOwnerIds.isEmpty()) {
            for (User user : userRepository.findAllByIdAnyStatus(missingOwnerIds)) {
                usersById.put(user.getUserId(), user);
            }
        }

        Map<UUID, ActorProviderProjection> providersByUserId = new LinkedHashMap<>();
        if (!usersById.isEmpty()) {
            for (ActorProviderProjection profile : providerProfileRepository.findActorProviderSummariesByUserIds(usersById.keySet())) {
                if (profile.getUserId() != null) {
                    providersByUserId.put(UUID.fromString(profile.getUserId()), profile);
                }
            }
        }

        List<AdminActorSummaryResponse> summaries = usersById.values().stream()
                .map(user -> toSummary(user, providersByUserId.get(user.getUserId())))
                .toList();

        return success(summaries);
    }

    private AdminActorSummaryResponse toSummary(User user, ActorProviderProjection provider) {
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

        List<String> roles = user.getUserRoles() == null ? List.of() : user.getUserRoles().stream()
                .map(ur -> ur.getRole().getRoleName().name())
                .sorted()
                .toList();

        return new AdminActorSummaryResponse(
                user.getUserId(),
                provider == null || provider.getProviderProfileId() == null ? null : UUID.fromString(provider.getProviderProfileId()),
                displayName,
                user.getUserName(),
                user.getStatus() == null ? null : user.getStatus().name(),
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

package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.Mapper.ProviderProfileMapper;
import com.workgo.identity.Mapper.UserMapper;
import com.workgo.identity.dto.response.UserResponse;
import com.workgo.identity.entity.ProviderProfile;
import com.workgo.identity.entity.ProviderVerification;
import com.workgo.identity.entity.Role;
import com.workgo.identity.entity.User;
import com.workgo.identity.entity.UserRole;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.enumeration.VerificationStatus;
import com.workgo.identity.enumeration.VerificationType;
import com.workgo.identity.repository.ProviderProfileRepository;
import com.workgo.identity.repository.ProviderSanctionRepository;
import com.workgo.identity.repository.ProviderTrustEventRepository;
import com.workgo.identity.repository.ProviderVerificationRepository;
import com.workgo.identity.repository.RoleRepository;
import com.workgo.identity.repository.UserRepository;
import com.workgo.identity.repository.UserRoleRepository;
import com.workgo.identity.service.admin.AccountAdminService;
import com.workgo.identity.service.admin.AdminAuditService;
import com.workgo.identity.util.AttributeUtil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ProviderApprovalAndRoleTests {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void decideApplicationApprovesProfileAndCccdTogetherAndAdvancesRefreshSessions() {
        var profileRepo = mock(ProviderProfileRepository.class);
        var verifRepo = mock(ProviderVerificationRepository.class);
        var trustEvents = mock(ProviderTrustEventRepository.class);
        var mapper = mock(ProviderProfileMapper.class);
        var userRepo = mock(UserRepository.class);
        var roleRepo = mock(RoleRepository.class);
        var userRoleRepo = mock(UserRoleRepository.class);
        var attr = mock(AttributeUtil.class);
        var audit = mock(AdminAuditService.class);
        var refreshSessions = mock(RefreshSessionService.class);
        var outbox = mock(NotificationOutbox.class);

        var service = new ProviderProfileService(
                profileRepo, verifRepo, trustEvents, mapper, userRepo, roleRepo,
                userRoleRepo, attr, audit, refreshSessions, outbox);

        UUID userId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID profileId = UUID.randomUUID();
        UUID verifId = UUID.randomUUID();

        Role clientRole = Role.builder().roleName(RoleName.CLIENT).build();
        Role providerRole = Role.builder().roleName(RoleName.PROVIDER).build();
        User target = User.builder()
                .userId(userId).userName("vanhoan").status(UserStatus.ACTIVE)
                .authorizationVersion(2L).userRoles(new HashSet<>()).build();
        target.getUserRoles().add(UserRole.builder().user(target).role(clientRole).build());
        User admin = User.builder().userId(adminId).userName("admin1").status(UserStatus.ACTIVE).build();

        ProviderProfile profile = ProviderProfile.builder()
                .providerProfileId(profileId).businessName("Hoag Des")
                .verificationStatus(VerificationStatus.PENDING).user(target).build();
        ProviderVerification kyc = ProviderVerification.builder()
                .providerVerificationId(verifId).verificationType(VerificationType.IDENTITY_CARD)
                .documentType("CCCD: 876443213324").verificationStatus(VerificationStatus.PENDING)
                .isDeleted(0).providerProfile(profile).build();

        when(profileRepo.findById(profileId)).thenReturn(Optional.of(profile));
        when(profileRepo.lockByUserId(userId)).thenReturn(Optional.of(profile));
        when(userRepo.lockActiveById(userId)).thenReturn(Optional.of(target));
        when(attr.getCurrentUser()).thenReturn(admin);
        when(verifRepo.lockByProviderAndStatus(profileId, VerificationStatus.PENDING)).thenReturn(List.of(kyc));
        when(verifRepo.lockById(verifId)).thenReturn(Optional.of(kyc));
        when(roleRepo.getOrCreate(RoleName.PROVIDER)).thenReturn(providerRole);
        when(userRoleRepo.save(any(UserRole.class))).thenAnswer(i -> i.getArgument(0));
        when(profileRepo.saveAndFlush(any(ProviderProfile.class))).thenAnswer(i -> i.getArgument(0));
        when(trustEvents.existsById(profileId)).thenReturn(false);

        var result = service.decideApplication(profileId, "APPROVE", verifId, "OK");

        assertEquals(VerificationStatus.VERIFIED, result.profileStatus());
        assertEquals(VerificationStatus.VERIFIED, result.verificationStatus());
        assertEquals(3L, target.getAuthorizationVersion());
        assertTrue(target.getUserRoles().stream().anyMatch(ur -> ur.getRole().getRoleName() == RoleName.PROVIDER));
        verify(refreshSessions).advanceAuthVersion(userId, 2L, 3L);
        verify(outbox).enqueue(eq(userId), eq("PROVIDER_APPLICATION_APPROVED"), eq("PROVIDER"), eq(profileId), anyString(), anyString());
    }

    @Test
    void decideApplicationAllowsRejectingPendingProfileWithoutCccdAndVerifiedRenewalKyc() {
        var profileRepo = mock(ProviderProfileRepository.class);
        var verifRepo = mock(ProviderVerificationRepository.class);
        var trustEvents = mock(ProviderTrustEventRepository.class);
        var mapper = mock(ProviderProfileMapper.class);
        var userRepo = mock(UserRepository.class);
        var roleRepo = mock(RoleRepository.class);
        var userRoleRepo = mock(UserRoleRepository.class);
        var attr = mock(AttributeUtil.class);
        var audit = mock(AdminAuditService.class);
        var refreshSessions = mock(RefreshSessionService.class);
        var outbox = mock(NotificationOutbox.class);

        var service = new ProviderProfileService(
                profileRepo, verifRepo, trustEvents, mapper, userRepo, roleRepo,
                userRoleRepo, attr, audit, refreshSessions, outbox);

        UUID userId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID profileId = UUID.randomUUID();
        User target = User.builder().userId(userId).userName("u1").status(UserStatus.ACTIVE).build();
        User admin = User.builder().userId(adminId).userName("admin1").status(UserStatus.ACTIVE).build();
        ProviderProfile orphanProfile = ProviderProfile.builder()
                .providerProfileId(profileId).businessName("Legacy").verificationStatus(VerificationStatus.PENDING).user(target).build();

        when(profileRepo.findById(profileId)).thenReturn(Optional.of(orphanProfile));
        when(profileRepo.lockByUserId(userId)).thenReturn(Optional.of(orphanProfile));
        when(attr.getCurrentUser()).thenReturn(admin);
        when(verifRepo.lockByProviderAndStatus(profileId, VerificationStatus.PENDING)).thenReturn(List.of());
        when(profileRepo.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));

        // Cannot approve without CCCD
        assertEquals(ErrorCode.INVALID_CONDITION_PROVIDER,
                assertThrows(AppException.class, () -> service.decideApplication(profileId, "APPROVE", null, "ok")).getErrorCode());

        // Can reject orphaned profile without CCCD
        var rejected = service.decideApplication(profileId, "REJECT", null, "Thiếu CCCD");
        assertEquals(VerificationStatus.REJECTED, rejected.profileStatus());
        assertNull(rejected.verificationId());

        // Already VERIFIED provider rejecting renewal KYC keeps profile VERIFIED
        UUID renewalId = UUID.randomUUID();
        orphanProfile.setVerificationStatus(VerificationStatus.VERIFIED);
        ProviderVerification renewal = ProviderVerification.builder()
                .providerVerificationId(renewalId).verificationType(VerificationType.BUSINESS_LICENSE)
                .verificationStatus(VerificationStatus.PENDING).isDeleted(0).providerProfile(orphanProfile).build();
        when(verifRepo.lockByProviderAndStatus(profileId, VerificationStatus.PENDING)).thenReturn(List.of(renewal));
        when(verifRepo.lockById(renewalId)).thenReturn(Optional.of(renewal));

        var renewalResult = service.decideApplication(profileId, "REJECT", renewalId, "Mờ ảnh");
        assertEquals(VerificationStatus.VERIFIED, renewalResult.profileStatus());
        assertEquals(VerificationStatus.REJECTED, renewalResult.verificationStatus());
    }

    @Test
    void superAdminRoleRulesEnforceProviderProfileRequirementAndFreeAdminToggle() {
        var userRepo = mock(UserRepository.class);
        var roleRepo = mock(RoleRepository.class);
        var userRoleRepo = mock(UserRoleRepository.class);
        var profileRepo = mock(ProviderProfileRepository.class);
        var sanctions = mock(ProviderSanctionRepository.class);
        var refreshSessions = mock(RefreshSessionService.class);
        var userMapper = mock(UserMapper.class);
        var audit = mock(AdminAuditService.class);

        var service = new AccountAdminService(
                userRepo, roleRepo, userRoleRepo, profileRepo, sanctions, refreshSessions, userMapper, audit);

        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        Role superRole = Role.builder().roleName(RoleName.SUPER_ADMIN).build();
        Role adminRole = Role.builder().roleName(RoleName.ADMIN).build();
        Role providerRole = Role.builder().roleName(RoleName.PROVIDER).build();
        Role clientRole = Role.builder().roleName(RoleName.CLIENT).build();

        User actor = User.builder()
                .userId(actorId).userName("workgo_root").status(UserStatus.ACTIVE)
                .userRoles(new HashSet<>(Set.of(UserRole.builder().role(superRole).build()))).build();

        User target = User.builder()
                .userId(targetId).userName("atest").status(UserStatus.ACTIVE)
                .version(1L).authorizationVersion(1L).userRoles(new HashSet<>()).build();
        target.getUserRoles().add(UserRole.builder().user(target).role(clientRole).build());

        Jwt jwt = new Jwt("tok", Instant.now(), Instant.now().plusSeconds(300),
                Map.of("alg", "HS512"),
                Map.of("sub", "workgo_root", "userId", actorId.toString(), "authTime", Instant.now().getEpochSecond()));
        SecurityContextHolder.getContext().setAuthentication(
                new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"))));

        when(roleRepo.lockByName(RoleName.SUPER_ADMIN)).thenReturn(Optional.of(superRole));
        when(userRepo.lockActiveById(actorId)).thenReturn(Optional.of(actor));
        when(userRepo.lockActiveById(targetId)).thenReturn(Optional.of(target));
        when(sanctions.active(eq(actorId), anySet(), any())).thenReturn(0L);
        when(roleRepo.getOrCreate(RoleName.ADMIN)).thenReturn(adminRole);
        when(roleRepo.getOrCreate(RoleName.PROVIDER)).thenReturn(providerRole);
        when(userRoleRepo.save(any(UserRole.class))).thenAnswer(i -> i.getArgument(0));
        when(userRepo.saveAndFlush(any(User.class))).thenAnswer(i -> i.getArgument(0));
        when(userMapper.toUserResponse(any(User.class))).thenReturn(UserResponse.builder().userId(targetId).build());

        // 1. Cannot grant PROVIDER when user has NO ProviderProfile
        when(profileRepo.existsByUser_UserId(targetId)).thenReturn(false);
        assertEquals(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED,
                assertThrows(AppException.class,
                        () -> service.replaceRoles(targetId, List.of(RoleName.CLIENT, RoleName.PROVIDER), 1L, "grant"))
                        .getErrorCode());

        // 2. Cannot remove CLIENT or grant SUPER_ADMIN
        assertEquals(ErrorCode.ROLE_NOT_GRANTABLE,
                assertThrows(AppException.class,
                        () -> service.replaceRoles(targetId, List.of(RoleName.ADMIN), 1L, "drop client"))
                        .getErrorCode());
        assertEquals(ErrorCode.ROLE_NOT_GRANTABLE,
                assertThrows(AppException.class,
                        () -> service.replaceRoles(targetId, List.of(RoleName.CLIENT, RoleName.SUPER_ADMIN), 1L, "super"))
                        .getErrorCode());

        // 3. Can freely grant ADMIN even without ProviderProfile (does NOT advance refresh session for ADMIN grant)
        service.replaceRoles(targetId, List.of(RoleName.CLIENT, RoleName.ADMIN), 1L, "grant admin");
        assertTrue(target.getUserRoles().stream().anyMatch(ur -> ur.getRole().getRoleName() == RoleName.ADMIN));
        verify(refreshSessions, never()).advanceAuthVersion(any(), anyLong(), anyLong());

        // 4. Once target has a ProviderProfile, Super Admin can re-grant PROVIDER (preserving refresh sessions when only granting PROVIDER)
        target.setProviderProfile(ProviderProfile.builder().providerProfileId(UUID.randomUUID()).user(target).build());
        long verBeforeProviderRegrant = target.getAuthorizationVersion();
        service.replaceRoles(targetId, List.of(RoleName.CLIENT, RoleName.ADMIN, RoleName.PROVIDER), 1L, "regrant provider");
        assertTrue(target.getUserRoles().stream().anyMatch(ur -> ur.getRole().getRoleName() == RoleName.PROVIDER));
        verify(refreshSessions).advanceAuthVersion(targetId, verBeforeProviderRegrant, verBeforeProviderRegrant + 1);

        // 5. Super Admin can revoke both ADMIN and PROVIDER at once
        service.replaceRoles(targetId, List.of(RoleName.CLIENT), 1L, "revoke both");
        assertEquals(1, target.getUserRoles().size());
        assertTrue(target.getUserRoles().stream().allMatch(ur -> ur.getRole().getRoleName() == RoleName.CLIENT));
    }
}

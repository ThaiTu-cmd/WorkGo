package com.workgo.identity.service.admin;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.Mapper.UserMapper;
import com.workgo.identity.dto.request.AccountLockRequest;
import com.workgo.identity.dto.request.AdminUserUpdateRequest;
import com.workgo.identity.dto.request.RoleChangeRequest;
import com.workgo.identity.dto.response.UserResponse;
import com.workgo.identity.entity.Role;
import com.workgo.identity.entity.User;
import com.workgo.identity.entity.UserRole;
import com.workgo.identity.enumeration.AdminActionType;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.repository.ProviderProfileRepository;
import com.workgo.identity.repository.RoleRepository;
import com.workgo.identity.repository.UserRepository;
import com.workgo.identity.repository.UserRoleRepository;
import com.workgo.identity.service.RefreshSessionService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class AccountAdminService {

    static Duration REAUTHENTICATION_WINDOW = Duration.ofMinutes(5);
    static Set<RoleName> MANAGED_ROLES = EnumSet.of(RoleName.ADMIN, RoleName.PROVIDER, RoleName.SUPER_ADMIN);
    static Set<RoleName> ASSIGNABLE_ROLES = EnumSet.complementOf(EnumSet.of(RoleName.CLIENT, RoleName.SUPER_ADMIN));
    static String DEFAULT_UNLOCK_REASON = "ACCOUNT_UNLOCK_CONFIRMED";
    static String DEFAULT_UPDATE_REASON = "ACCOUNT_UPDATED";
    static String DEFAULT_ROLE_REASON = "ACCOUNT_ROLES_UPDATED";

    UserRepository userRepository;
    RoleRepository roleRepository;
    UserRoleRepository userRoleRepository;
    ProviderProfileRepository providerProfileRepository;
    com.workgo.identity.repository.ProviderSanctionRepository sanctions;
    RefreshSessionService refreshSessionService;
    UserMapper userMapper;
    AdminAuditService adminAuditService;

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public UserResponse updateUser(UUID userId, AdminUserUpdateRequest request) {

        String reason = resolveOptionalReason(request.getReason(), DEFAULT_UPDATE_REASON);

        User user = loadUser(userId, request.getVersion(), true, false);
        assertNotSelf(user);

        List<String> updatedFields = new ArrayList<>();

        if (request.getFirstName() != null) {
            user.setFirstName(request.getFirstName());
            updatedFields.add("firstName");
        }

        if (request.getLastName() != null) {
            user.setLastName(request.getLastName());
            updatedFields.add("lastName");
        }

        if (request.getEmail() != null && !request.getEmail().equalsIgnoreCase(user.getEmail())) {
            if (userRepository.existsByEmailIgnoreCase(request.getEmail())) throw new AppException(ErrorCode.EMAIL_EXISTED);
            user.setEmail(request.getEmail());
            updatedFields.add("email");
        }

        if (request.getPhone() != null && !request.getPhone().equals(user.getPhone())) {
            if (userRepository.existsByPhone(request.getPhone())) throw new AppException(ErrorCode.PHONE_EXISTED);
            user.setPhone(request.getPhone());
            updatedFields.add("phone");
        }

        User savedUser = userRepository.saveAndFlush(user);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.USER_UPDATED)
                .targetType("USER")
                .targetId(userId)
                .reason(reason)
                .afterState(Map.of("updatedFields", updatedFields))
                .build());

        return userMapper.toUserResponse(savedUser);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public void lockUser(UUID userId, AccountLockRequest request) {

        assertReason(request.getReason());
        assertRecentlyAuthenticated();

        User user = loadUser(userId, request.getVersion(), true, false);
        assertNotSelf(user);

        if (hasRole(user, RoleName.SUPER_ADMIN)) assertNotLastSuperAdmin();

        UserStatus beforeStatus = user.getStatus();

        user.setStatus(UserStatus.DISABLE);
        user.setAuthorizationVersion(user.getAuthorizationVersion() + 1);

        userRepository.save(user);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.USER_DISABLED)
                .targetType("USER")
                .targetId(userId)
                .reason(request.getReason())
                .beforeState(Map.of("status", beforeStatus))
                .afterState(Map.of("status", UserStatus.DISABLE))
                .build());
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse replaceRoles(UUID userId, List<RoleName> desiredRoles, Long expectedVersion, String rawReason) {
        if (desiredRoles == null) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        String reason = resolveOptionalReason(rawReason, DEFAULT_ROLE_REASON);
        assertRecentlyAuthenticated();

        User user = loadUser(userId, expectedVersion, true, true);
        assertNotSelf(user);

        if (hasRole(user, RoleName.SUPER_ADMIN) || desiredRoles.contains(RoleName.SUPER_ADMIN)) {
            throw new AppException(ErrorCode.ROLE_NOT_GRANTABLE);
        }

        List<RoleName> beforeRoles = roleNames(user);

        var requestedFixed = EnumSet.noneOf(RoleName.class);
        var desiredAssignable = EnumSet.noneOf(RoleName.class);
        for (var role : desiredRoles) {
            if (role == null) throw new AppException(ErrorCode.ROLE_NOT_GRANTABLE);
            if (ASSIGNABLE_ROLES.contains(role)) desiredAssignable.add(role);
            else requestedFixed.add(role);
        }
        var currentFixed = EnumSet.noneOf(RoleName.class);
        var currentAssignable = EnumSet.noneOf(RoleName.class);
        for (var role : beforeRoles) {
            if (ASSIGNABLE_ROLES.contains(role)) currentAssignable.add(role);
            else currentFixed.add(role);
        }
        if (!requestedFixed.equals(currentFixed)) throw new AppException(ErrorCode.ROLE_NOT_GRANTABLE);

        var toGrant = EnumSet.copyOf(desiredAssignable);
        toGrant.removeAll(currentAssignable);
        var toRevoke = EnumSet.copyOf(currentAssignable);
        toRevoke.removeAll(desiredAssignable);

        if (toGrant.contains(RoleName.PROVIDER) && !hasProviderProfile(user)) {
            throw new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED);
        }

        for (var roleName : toGrant) {
            Role role = roleRepository.getOrCreate(roleName);
            UserRole grant = userRoleRepository.save(UserRole.builder()
                    .grantedAt(Instant.now())
                    .userNameHost(currentJwt().getSubject())
                    .user(user)
                    .role(role)
                    .build());
            user.getUserRoles().add(grant);
        }
        for (var roleName : toRevoke) {
            user.getUserRoles().stream()
                    .filter(ur -> ur.getRole().getRoleName() == roleName)
                    .findFirst()
                    .ifPresent(existing -> {
                        user.getUserRoles().remove(existing);
                        userRoleRepository.delete(existing);
                    });
        }
        if (!toGrant.isEmpty() || !toRevoke.isEmpty()) {
            long previousVersion = user.getAuthorizationVersion();
            long nextVersion = previousVersion + 1;
            user.setAuthorizationVersion(nextVersion);
            if (toRevoke.isEmpty() && toGrant.equals(EnumSet.of(RoleName.PROVIDER))) {
                refreshSessionService.advanceAuthVersion(user.getUserId(), previousVersion, nextVersion);
            }
        }

        User savedUser = userRepository.saveAndFlush(user);
        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.ROLES_REPLACED)
                .targetType("USER")
                .targetId(userId)
                .reason(reason)
                .beforeState(Map.of("roles", beforeRoles))
                .afterState(Map.of("roles", roleNames(savedUser)))
                .build());
        return userMapper.toUserResponse(savedUser);
    }

    @Transactional
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public UserResponse unlockUser(UUID userId, AccountLockRequest request) {

        String reason = resolveUnlockReason(request.getReason());
        assertRecentlyAuthenticated();

        User user = loadUser(userId, request.getVersion(), false, false);
        assertNotSelf(user);

        if (user.getStatus() != UserStatus.DISABLE) {
            throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
        }

        if (user.getUserName() != null
                && userRepository.existsByUserNameIgnoreCaseAndUserIdNot(user.getUserName(), user.getUserId())) {
            throw new AppException(ErrorCode.USERNAME_EXISTED);
        }
        if (user.getEmail() != null
                && userRepository.existsByEmailIgnoreCaseAndUserIdNot(user.getEmail(), user.getUserId())) {
            throw new AppException(ErrorCode.EMAIL_EXISTED);
        }
        if (user.getPhone() != null
                && userRepository.existsByPhoneAndUserIdNot(user.getPhone(), user.getUserId())) {
            throw new AppException(ErrorCode.PHONE_EXISTED);
        }

        UserStatus beforeStatus = user.getStatus();

        user.setStatus(UserStatus.ACTIVE);
        user.setAuthorizationVersion(user.getAuthorizationVersion() + 1);

        User savedUser = userRepository.saveAndFlush(user);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.USER_ENABLED)
                .targetType("USER")
                .targetId(userId)
                .reason(reason)
                .beforeState(Map.of("status", beforeStatus))
                .afterState(Map.of("status", UserStatus.ACTIVE))
                .build());

        return userMapper.toUserResponse(savedUser);
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse grantRole(UUID userId, RoleChangeRequest request) {

        assertReason(request.getReason());
        assertManagedRole(request.getRoleName());
        assertRecentlyAuthenticated();

        User user = loadUser(userId, request.getVersion());
        assertNotSelf(user);

        if (hasRole(user, request.getRoleName())) throw new AppException(ErrorCode.ROLE_ALREADY_GRANTED);
        if (request.getRoleName() == RoleName.PROVIDER && !hasProviderProfile(user)) {
            throw new AppException(ErrorCode.PROVIDER_PROFILE_NOT_EXISTED);
        }

        List<RoleName> beforeRoles = roleNames(user);

        Role role = roleRepository.getOrCreate(request.getRoleName());

        UserRole userRole = userRoleRepository.save(UserRole.builder()
                .grantedAt(Instant.now())
                .userNameHost(currentJwt().getSubject())
                .user(user)
                .role(role)
                .build());

        user.getUserRoles().add(userRole);
        long previousVersion = user.getAuthorizationVersion();
        long nextVersion = previousVersion + 1;
        user.setAuthorizationVersion(nextVersion);
        if (request.getRoleName() == RoleName.PROVIDER) {
            refreshSessionService.advanceAuthVersion(user.getUserId(), previousVersion, nextVersion);
        }

        User savedUser = userRepository.saveAndFlush(user);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.ROLE_GRANTED)
                .targetType("USER")
                .targetId(userId)
                .reason(request.getReason())
                .beforeState(Map.of("roles", beforeRoles))
                .afterState(Map.of("roles", roleNames(savedUser)))
                .build());

        return userMapper.toUserResponse(savedUser);
    }

    @Transactional
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public UserResponse revokeRole(UUID userId, RoleChangeRequest request) {

        assertReason(request.getReason());
        assertManagedRole(request.getRoleName());
        assertRecentlyAuthenticated();

        User user = loadUser(userId, request.getVersion());
        assertNotSelf(user);

        UserRole userRole = user.getUserRoles().stream()
                .filter(ur -> ur.getRole().getRoleName() == request.getRoleName())
                .findFirst()
                .orElseThrow(() -> new AppException(ErrorCode.ROLE_NOT_GRANTED));

        if (request.getRoleName() == RoleName.SUPER_ADMIN) assertNotLastSuperAdmin();

        List<RoleName> beforeRoles = roleNames(user);

        user.getUserRoles().remove(userRole);
        userRoleRepository.delete(userRole);
        user.setAuthorizationVersion(user.getAuthorizationVersion() + 1);

        User savedUser = userRepository.saveAndFlush(user);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.ROLE_REVOKED)
                .targetType("USER")
                .targetId(userId)
                .reason(request.getReason())
                .beforeState(Map.of("roles", beforeRoles))
                .afterState(Map.of("roles", roleNames(savedUser)))
                .build());

        return userMapper.toUserResponse(savedUser);
    }

    //=====================================

    private boolean hasProviderProfile(User user) {
        return user.getProviderProfile() != null || providerProfileRepository.existsByUser_UserId(user.getUserId());
    }

    private User loadUser(UUID userId, Long version) {
        return loadUser(userId, version, true, true);
    }

    private User loadUser(UUID userId, Long version, boolean activeOnly, boolean requireSuperAdmin) {

        roleRepository.lockByName(RoleName.SUPER_ADMIN)
                .orElseThrow(() -> new AppException(ErrorCode.ROLE_NOT_EXISTED));
        User actor = userRepository.lockActiveById(UUID.fromString(currentJwt().getClaimAsString("userId")))
                .orElseThrow(() -> new AppException(ErrorCode.UNAUTHORIZED));
        boolean jwtSuperAdmin = jwtHasRole("ROLE_SUPER_ADMIN");
        boolean jwtAdmin = jwtHasRole("ROLE_ADMIN");
        if (!jwtSuperAdmin && (requireSuperAdmin || !jwtAdmin)) {
            throw new org.springframework.security.access.AccessDeniedException("Insufficient role for account operation");
        }
        boolean actorIsSuperAdmin = jwtSuperAdmin && hasRole(actor, RoleName.SUPER_ADMIN);
        boolean actorAllowed = actorIsSuperAdmin || (!requireSuperAdmin && jwtAdmin && hasRole(actor, RoleName.ADMIN));
        if (actor.getStatus() != UserStatus.ACTIVE
                || sanctions.active(actor.getUserId(), Set.of("ACCOUNT", "SECURITY"), Instant.now()) > 0) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        if (!actorAllowed) {
            if (jwtSuperAdmin) throw new AppException(ErrorCode.UNAUTHORIZED);
            throw new org.springframework.security.access.AccessDeniedException("Insufficient role for account operation");
        }

        User user = (activeOnly ? userRepository.lockActiveById(userId) : userRepository.lockById(userId))
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));

        if (!actorIsSuperAdmin && isPrivileged(user)) {
            throw new org.springframework.security.access.AccessDeniedException("Cannot manage privileged account");
        }

        if (version == null || !version.equals(user.getVersion())) {
            throw new AppException(ErrorCode.STALE_VERSION);
        }

        return user;
    }

    private boolean isPrivileged(User user) {
        return hasRole(user, RoleName.ADMIN) || hasRole(user, RoleName.SUPER_ADMIN);
    }

    private String resolveUnlockReason(String reason) {
        return resolveOptionalReason(reason, DEFAULT_UNLOCK_REASON);
    }

    private String resolveOptionalReason(String reason, String defaultReason) {
        if (reason == null || reason.isBlank()) {
            return defaultReason;
        }
        String trimmed = reason.trim();
        if (trimmed.length() > 500) {
            throw new AppException(ErrorCode.REASON_REQUIRED);
        }
        return trimmed;
    }

    private void assertReason(String reason) {

        if (reason == null || reason.isBlank() || reason.length() > 500) {
            throw new AppException(ErrorCode.REASON_REQUIRED);
        }
    }

    private void assertManagedRole(RoleName roleName) {

        if (roleName == null || !MANAGED_ROLES.contains(roleName)) {
            throw new AppException(ErrorCode.ROLE_NOT_GRANTABLE);
        }
    }

    private void assertNotSelf(User user) {

        if (user.getUserId().toString().equals(currentJwt().getClaimAsString("userId"))) {
            throw new AppException(ErrorCode.SELF_ACCOUNT_CHANGE_NOT_ALLOWED);
        }
    }

    private void assertRecentlyAuthenticated() {

        Object authTime = currentJwt().getClaim("authTime");

        if (!(authTime instanceof Number seconds)
                || Instant.ofEpochSecond(seconds.longValue()).isBefore(Instant.now().minus(REAUTHENTICATION_WINDOW))) {
            throw new AppException(ErrorCode.REAUTHENTICATION_REQUIRED);
        }
    }

    private void assertNotLastSuperAdmin() {

        if (userRoleRepository.countByRole_RoleNameAndUser_Status(RoleName.SUPER_ADMIN, UserStatus.ACTIVE) <= 1) {
            throw new AppException(ErrorCode.LAST_SUPER_ADMIN);
        }
    }

    private boolean hasRole(User user, RoleName roleName) {

        return user.getUserRoles().stream()
                .anyMatch(userRole -> userRole.getRole().getRoleName() == roleName);
    }

    private List<RoleName> roleNames(User user) {

        return user.getUserRoles().stream()
                .map(userRole -> userRole.getRole().getRoleName())
                .sorted()
                .toList();
    }

    private boolean jwtHasRole(String authority) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(granted -> authority.equals(granted.getAuthority()));
    }

    private Jwt currentJwt() {

        return (Jwt) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }
}

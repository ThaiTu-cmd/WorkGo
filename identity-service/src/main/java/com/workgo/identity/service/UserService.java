package com.workgo.identity.service;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.Mapper.RoleMapper;
import com.workgo.identity.Mapper.UserMapper;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.PageResponse;
import com.workgo.identity.dto.request.UserCreationRequest;
import com.workgo.identity.dto.request.UserUpdateRequest;
import com.workgo.identity.dto.response.UserCreationResponse;
import com.workgo.identity.dto.response.UserResponse;
import com.workgo.identity.dto.response.RoleResponse;
import com.workgo.identity.entity.Role;
import com.workgo.identity.entity.User;
import com.workgo.identity.entity.UserRole;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.repository.RoleRepository;
import com.workgo.identity.repository.AdminUserRepository;
import com.workgo.identity.repository.UserRepository;
import com.workgo.identity.repository.UserRoleRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;


import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;


@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class UserService {

    UserMapper userMapper;
    UserRepository userRepository;
    AdminUserRepository adminUsers;
    RoleRepository roleRepository;
    PasswordEncoder passwordEncoder;
    UserRoleRepository userRoleRepository;
    RoleMapper roleMapper;
    EmailChallengeService emailChallenges;

    @org.springframework.transaction.annotation.Transactional
    public UserCreationResponse createUser(UserCreationRequest request) {
        if(request==null)throw new AppException(ErrorCode.INVALID_KEY);
        String userName = request.getUserName() != null ? request.getUserName().trim() : "";
        String email = request.getEmail() != null ? request.getEmail().trim() : "";
        String phone = (request.getPhone() != null && !request.getPhone().isBlank()) ? request.getPhone().trim() : null;
        String firstName = request.getFirstName() != null ? request.getFirstName().trim() : "";
        String lastName = request.getLastName() != null ? request.getLastName().trim() : "";

        PasswordPolicy.validate(request.getPassword());
        if(!userName.matches("[A-Za-z0-9._-]{3,50}"))throw new AppException(ErrorCode.USERNAME_INVALID);
        if(email.length()>254||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new AppException(ErrorCode.EMAIL_NOT_BLANK);
        if(phone==null||!phone.matches("0[0-9]{9}"))throw new AppException(ErrorCode.PHONE_SIZE);
        if((firstName+lastName).length()<2||firstName.length()>100||lastName.length()>100)throw new AppException(ErrorCode.DISPLAYNAME_INVALID);
        email=email.toLowerCase(java.util.Locale.ROOT);
        User pending = userRepository.findByIdentifierIgnoreCase(userName).orElse(null);
        if (isOwnPendingRegistration(pending, userName, request.getPassword()))
            return updatePendingRegistration(pending, email, phone, firstName, lastName);

        if (userRepository.existsByUserNameIgnoreCase(userName) || userRepository.existsByEmailIgnoreCase(email))
            throw new AppException(ErrorCode.USER_EXISTED);

        if (phone != null && userRepository.existsByPhone(phone))
            throw new AppException(ErrorCode.PHONE_EXISTED);

        String hashedPassword = passwordEncoder.encode(request.getPassword());

        User user = User.builder()
                .firstName(firstName)
                .lastName(lastName)
                .userName(userName)
                .password(hashedPassword)
                .phone(phone)
                .email(email)
                .status(UserStatus.ACTIVE)
                .emailVerificationRequired(emailChallenges.available())
                .build();

        userRepository.save(user);

        Role role = roleRepository.getOrCreate(RoleName.CLIENT);

        UserRole userRole = UserRole.builder()
                .grantedAt(Instant.now())
                .userNameHost("System")
                .user(user)
                .role(role)
                .build();

        userRoleRepository.save(userRole);

        HashSet<UserRole> userRoles = new HashSet<>();
        userRoles.add(userRole);

        user.setUserRoles(userRoles);
        userRepository.save(user);

        return toCreationResponse(user);
    }

    public UserResponse getMyInfo() {
        String userName = SecurityContextHolder.getContext().getAuthentication().getName();
        if (userName == null) throw new AppException(ErrorCode.USER_NOT_EXISTED);

        User user = userRepository.findByUserName(userName);
        if (user == null) throw new AppException(ErrorCode.USER_NOT_EXISTED);

        return userMapper.toUserResponse(user);
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public PageResponse<UserResponse> getUsers(int page, int size, String query){
        return getUsers(page, size, query, null, null, Set.of(), null, null);
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public PageResponse<UserResponse> getUsers(int page, int size, String query, UserStatus status, RoleName role){
        return getUsers(page, size, query, status, role, Set.of(), null, null);
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public PageResponse<UserResponse> getUsers(
            int page,
            int size,
            String query,
            UserStatus status,
            RoleName role,
            Set<AdminUserRepository.SearchField> fields,
            LocalDate from,
            LocalDate to
    ){
        if (page < 0 || size < 1 || size > 100) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        if (from != null && to != null && to.isBefore(from)) throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
        Pageable pageable = PageRequest.of(page, size);

        String term = query == null ? "" : query.trim().toLowerCase(java.util.Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        String statusValue = status == null ? "" : status.name();
        String roleValue = role == null ? "" : role.name();
        Set<AdminUserRepository.SearchField> safeFields = fields == null ? Set.of() : fields;
        var pageData = adminUsers.search(term, statusValue, roleValue, safeFields, from, to, !isSuperAdmin(), pageable);
        populateAdminRoles(pageData.getContent());

        return PageResponse.<UserResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.getContent())
                .build();
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public UserResponse getUser(UUID userId){

        UserResponse user = adminUsers.findById(userId, !isSuperAdmin())
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        populateAdminRoles(List.of(user));
        return user;
    }

    private boolean isSuperAdmin() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_SUPER_ADMIN".equals(a.getAuthority()));
    }

    private void populateAdminRoles(List<UserResponse> users) {
        if (users.isEmpty()) return;
        var ids = users.stream().map(UserResponse::getUserId).toList();
        Map<String, Set<RoleResponse>> roles = new LinkedHashMap<>();
        for (var row : userRepository.findRoleNames(ids)) {
            roles.computeIfAbsent(row.getUserId(), ignored -> new LinkedHashSet<>())
                    .add(new RoleResponse(RoleName.valueOf(row.getRoleName())));
        }
        users.forEach(user -> user.setRoles(roles.getOrDefault(user.getUserId().toString(), Set.of())));
    }

    public UserResponse updateMyInfo(UserUpdateRequest request) {

        String userName = SecurityContextHolder.getContext().getAuthentication().getName();

        User user = userRepository.findByUserName(userName);
        if (user == null) throw new AppException(ErrorCode.USER_NOT_EXISTED);

        if (request == null || request.getAvatarUrl() != null && request.getAvatarUrl().strip().toLowerCase(java.util.Locale.ROOT).startsWith("data:")
                || request.getBio() != null && request.getBio().length() > 5000
                || request.getGender() != null && request.getGender().length() > 20
                || request.getCity() != null && request.getCity().length() > 120
                || request.getLanguages() != null && request.getLanguages().length() > 255)
            throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);

        if (request.getFirstName() != null) user.setFirstName(request.getFirstName());
        if (request.getLastName() != null) user.setLastName(request.getLastName());
        if (request.getEmail() != null && !request.getEmail().strip().equalsIgnoreCase(user.getEmail())) {
            if (userRepository.existsByEmailIgnoreCase(request.getEmail().strip())) throw new AppException(ErrorCode.EMAIL_EXISTED);
            user.setEmail(request.getEmail().strip());
            user.setEmailVerifiedAt(null);
        }
        if (request.getPhone() != null) user.setPhone(request.getPhone());
        if (request.getAvatarUrl() != null) user.setAvatarUrl(request.getAvatarUrl());
        if (request.getBio() != null) user.setBio(request.getBio());
        if (request.getDateOfBirth() != null) user.setDateOfBirth(request.getDateOfBirth());
        if (request.getGender() != null) user.setGender(request.getGender());
        if (request.getCity() != null) user.setCity(request.getCity());
        if (request.getLanguages() != null) user.setLanguages(request.getLanguages());

        return userMapper.toUserResponse(userRepository.save(user));
    }

    public com.workgo.identity.dto.response.PublicUserProfileResponse getPublicProfile(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new AppException(ErrorCode.USER_NOT_EXISTED));
        return new com.workgo.identity.dto.response.PublicUserProfileResponse(user.getUserId(), user.getUserName(),
                user.getFirstName(), user.getLastName(), user.getAvatarUrl(), user.getCity(),
                user.getLanguages(), user.getBio(), user.getCreatedAt());
    }

    //go nham email luc dang ky: dung ten + mat khau cu thi duoc sua, ma cu tu mat hieu luc
    private boolean isOwnPendingRegistration(User user, String userName, String password) {
        return user != null && user.isEmailVerificationRequired() && user.getStatus() == UserStatus.ACTIVE
                && userName.equalsIgnoreCase(user.getUserName()) && passwordEncoder.matches(password, user.getPassword());
    }

    private UserCreationResponse updatePendingRegistration(User user, String email, String phone, String firstName, String lastName) {
        if (!email.equalsIgnoreCase(user.getEmail()) && userRepository.existsByEmailIgnoreCase(email))
            throw new AppException(ErrorCode.USER_EXISTED);
        if (!phone.equals(user.getPhone()) && userRepository.existsByPhone(phone))
            throw new AppException(ErrorCode.PHONE_EXISTED);

        user.setEmail(email);
        user.setPhone(phone);
        user.setFirstName(firstName);
        user.setLastName(lastName);
        userRepository.save(user);
        return toCreationResponse(user);
    }

    private UserCreationResponse toCreationResponse(User user) {
        return UserCreationResponse.builder()
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .userName(user.getUserName())
                .email(user.getEmail())
                .phone(user.getPhone())
                .emailVerificationRequired(user.isEmailVerificationRequired())
                .build();
    }
}

package com.workgo.identity.controller;

import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.PageResponse;
import com.workgo.identity.dto.request.AccountLockRequest;
import com.workgo.identity.dto.request.AdminUserUpdateRequest;
import com.workgo.identity.dto.request.RoleChangeRequest;
import com.workgo.identity.dto.request.UserCreationRequest;
import com.workgo.identity.dto.request.UserUpdateRequest;
import com.workgo.identity.dto.response.UserCreationResponse;
import com.workgo.identity.dto.response.UserResponse;
import com.workgo.identity.enumeration.RoleName;
import com.workgo.identity.enumeration.UserStatus;
import com.workgo.identity.repository.AdminUserRepository;
import com.workgo.identity.service.UserService;
import com.workgo.identity.service.admin.AccountAdminService;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/users")
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class UserController {

    UserService userService;
    AccountAdminService accountAdminService;

    @PostMapping("/registration")
    ApiResponse<UserCreationResponse> createUser(@RequestBody @Valid UserCreationRequest request){

        return ApiResponse.<UserCreationResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(userService.createUser(request))
                .build();
    }

    @GetMapping("/myInfo")
    ApiResponse<UserResponse> getMyInfo(){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(userService.getMyInfo())
                .build();
    }

    @GetMapping
    ApiResponse<PageResponse<UserResponse>> getUsers(
            @RequestParam(value = "page", required = false, defaultValue = "0") int page,
            @RequestParam(value = "size", required = false, defaultValue = "10") int size,
            @RequestParam(value = "query", required = false) String query,
            @RequestParam(value = "status", required = false) UserStatus status,
            @RequestParam(value = "role", required = false) RoleName role,
            @RequestParam(value = "fields", required = false) List<String> fields,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ){
        return ApiResponse.<PageResponse<UserResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(userService.getUsers(page, size, query, status, role, parseSearchFields(fields), from, to))
                .build();
    }

    private Set<AdminUserRepository.SearchField> parseSearchFields(List<String> rawFields) {
        if (rawFields == null || rawFields.isEmpty()) return Set.of();
        Set<AdminUserRepository.SearchField> parsed = EnumSet.noneOf(AdminUserRepository.SearchField.class);
        for (String item : rawFields) {
            if (item == null || item.isBlank()) continue;
            for (String token : item.split(",")) {
                String normalized = token.trim().toUpperCase(Locale.ROOT);
                if (normalized.isEmpty()) continue;
                try {
                    parsed.add(AdminUserRepository.SearchField.valueOf(normalized));
                } catch (IllegalArgumentException ex) {
                    throw new AppException(ErrorCode.PROFILE_FIELD_INVALID);
                }
            }
        }
        return parsed;
    }

    @GetMapping("/{userId}")
    ApiResponse<UserResponse> getUser(
            @PathVariable UUID userId
            ){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(userService.getUser(userId))
                .build();
    }

    @GetMapping("/{userId}/public-profile")
    ApiResponse<com.workgo.identity.dto.response.PublicUserProfileResponse> getPublicProfile(@PathVariable UUID userId) {
        return ApiResponse.<com.workgo.identity.dto.response.PublicUserProfileResponse>builder()
                .code(ErrorCode.SUCCESS.getCode()).message(ErrorCode.SUCCESS.getMessage())
                .result(userService.getPublicProfile(userId)).build();
    }

    @PutMapping("/{userId}")
    ApiResponse<UserResponse> updateUser(
            @PathVariable UUID userId,
            @RequestBody AdminUserUpdateRequest request
    ){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(accountAdminService.updateUser(userId, request))
                .build();
    }

    @PostMapping("/{userId}/roles/grant")
    ApiResponse<UserResponse> grantRole(
            @PathVariable UUID userId,
            @RequestBody RoleChangeRequest request
    ){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(accountAdminService.grantRole(userId, request))
                .build();
    }

    public record ReplaceRolesRequest(List<RoleName> roles, Long expectedVersion, String reason) {}

    @PutMapping("/{userId}/roles")
    ApiResponse<UserResponse> replaceRoles(
            @PathVariable UUID userId,
            @RequestBody ReplaceRolesRequest request
    ) {
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(accountAdminService.replaceRoles(userId, request.roles(), request.expectedVersion(), request.reason()))
                .build();
    }

    @PostMapping("/{userId}/roles/revoke")
    ApiResponse<UserResponse> revokeRole(
            @PathVariable UUID userId,
            @RequestBody RoleChangeRequest request
    ){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(accountAdminService.revokeRole(userId, request))
                .build();
    }

    @PutMapping("/myInfo")
    ApiResponse<UserResponse> updateMyInfo(
            @RequestBody UserUpdateRequest request
    ) {
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(userService.updateMyInfo(request))
                .build();
    }

    @PostMapping("/{userId}/unlock")
    ApiResponse<UserResponse> unlockUser(
            @PathVariable UUID userId,
            @RequestBody AccountLockRequest request
    ){
        return ApiResponse.<UserResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(accountAdminService.unlockUser(userId, request))
                .build();
    }

    @DeleteMapping("/{userId}")
    ApiResponse<Void> deleteUser(
            @PathVariable UUID userId,
            @RequestBody AccountLockRequest request
    ){

        accountAdminService.lockUser(userId, request);

        return ApiResponse.<Void>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .build();
    }

}

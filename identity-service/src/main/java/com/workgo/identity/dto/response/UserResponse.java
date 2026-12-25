package com.workgo.identity.dto.response;

import com.workgo.identity.enumeration.UserStatus;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserResponse {

    UUID userId;

    String firstName;

    String lastName;

    String userName;

    String email;
    Instant emailVerifiedAt;

    String phone;

    UserStatus status;

    String avatarUrl;
    String bio;
    java.time.LocalDate dateOfBirth;
    String gender;
    String city;
    String languages;

    Instant createdAt;

    Set<RoleResponse> roles;

    Boolean hasProviderProfile;

    Long version;
}

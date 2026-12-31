package com.workgo.identity.entity;

import com.fasterxml.jackson.annotation.JsonManagedReference;
import com.workgo.identity.enumeration.UserStatus;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.SQLRestriction;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Entity
@Table(name = "users", uniqueConstraints = {
        @UniqueConstraint(name = "uk_email_status", columnNames = {"userName", "status"}),
        @UniqueConstraint(name = "uk_user_name_status", columnNames = {"email", "status"}),
        @UniqueConstraint(name = "uk_phone_status", columnNames = {"phone", "status"})
})
@SQLRestriction("status = 'ACTIVE'")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "user_id")
    UUID userId;

    @Column(name = "first_name")
    String firstName;

    @Column(name = "last_name")
    String lastName;

    @Column(name = "user_name")
    String userName;

    @Column(name = "password")
    String password;

    @Column(name = "phone")
    String phone;

    @Column(name = "email")
    String email;
    @Column(name = "email_verified_at")
    Instant emailVerifiedAt;
    @Builder.Default
    @Column(name = "email_verification_required", nullable = false, columnDefinition = "boolean default false")
    boolean emailVerificationRequired = false;
    @Column(name="google_subject",length=255)
    String googleSubject;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    UserStatus status;

    @Column(name = "avatar_url")
    String avatarUrl;

    @Column(name = "bio", columnDefinition = "text")
    String bio;
    @Column(name = "date_of_birth")
    LocalDate dateOfBirth;
    @Column(name = "gender", length = 20)
    String gender;
    @Column(name = "city", length = 120)
    String city;
    @Column(name = "languages")
    String languages;

    @Builder.Default
    @Column(name = "authorization_version", nullable = false)
    Long authorizationVersion = 0L;

    @Version
    @Column(name = "version")
    Long version;

    @Builder.Default
    @Column(name = "created_at")
    Instant createdAt = Instant.now();

    //===FK===

    // 1-N role
    @Builder.Default
    @OneToMany(mappedBy = "user", fetch = FetchType.EAGER, cascade = CascadeType.ALL)
    Set<UserRole> userRoles = new HashSet<>();

    // 1-N address
    @Builder.Default
    @OneToMany(mappedBy = "user", fetch = FetchType.LAZY)
    Set<Address> addresses = new HashSet<>();

    @OneToOne(mappedBy = "user", fetch = FetchType.EAGER)
    ProviderProfile providerProfile;
}

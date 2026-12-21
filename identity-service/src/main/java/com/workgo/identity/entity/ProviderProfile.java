package com.workgo.identity.entity;

import com.workgo.identity.enumeration.ProviderType;
import com.workgo.identity.enumeration.VerificationStatus;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.SQLRestriction;

import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Entity
@Table(name = "provider_profiles")
@SQLRestriction("is_deleted = 0")
public class ProviderProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "provider_profile_id")
    UUID providerProfileId;

    @Enumerated(value = EnumType.STRING)
    @Column(name = "provider_type")
    ProviderType providerType;

    @Column(name = "business_name")
    String businessName;

    @Column(name = "bio", columnDefinition = "text")
    String bio;
    @Column(name = "headline", length = 160)
    String headline;
    @Column(name = "cover_url")
    String coverUrl;
    @Column(name = "service_area")
    String serviceArea;
    @Column(name = "years_of_experience")
    Integer yearsOfExperience;
    @Column(name = "languages")
    String languages;
    @Column(name = "working_hours")
    String workingHours;
    @Column(name = "certifications_json", columnDefinition = "text")
    String certificationsJson;

    @Enumerated(value = EnumType.STRING)
    @Column(name = "verification_status")
    VerificationStatus verificationStatus;

    @Builder.Default
    @Column(name = "rating_avg", updatable = false)
    double ratingAvg = 0.0;

    @Builder.Default
    @Column(name = "rating_count", updatable = false)
    long ratingCount = 0;

    @Builder.Default
    @ColumnDefault("0")
    @Column(name = "rating_aggregate_version", nullable = false, updatable = false)
    long ratingAggregateVersion = 0;

    @Builder.Default
    @ColumnDefault("0")
    @Column(name = "completed_order_count", updatable = false)
    int completedOrderCount = 0;

    @Column(name = "is_accepting_orders")
    boolean isAcceptingOrders;

    //ban sao tu payment (vi am / no phi), chi payment duoc ghi
    @Builder.Default
    @ColumnDefault("false")
    @Column(name = "is_financially_restricted", nullable = false, updatable = false)
    boolean isFinanciallyRestricted = false;

    @Builder.Default
    @ColumnDefault("0")
    @Column(name = "financial_restriction_version", nullable = false, updatable = false)
    long financialRestrictionVersion = 0;

    @Builder.Default
    @Column(name = "joined_at")
    Instant joinedAt = Instant.now();

    @Column(name = "updated_at")
    Instant updatedAt;

    @Builder.Default
    @Column(name = "is_deleted")
    int isDeleted = 0;

    //===FK===
    @OneToOne
    @JoinColumn(name = "user_id")
    User user;

    @Builder.Default
    @OneToMany(mappedBy = "providerProfile",
            fetch = FetchType.LAZY,
            cascade = CascadeType.ALL)
    Set<ProviderVerification> providerVerificationSet = new HashSet<>();

}

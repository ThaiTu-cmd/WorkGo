package com.workgo.payment.entity;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import org.hibernate.annotations.Immutable;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Entity
@Table(name = "fee_policy_versions", uniqueConstraints = {
        @UniqueConstraint(name = "uk_fee_policy_version_no", columnNames = {"version_no"})
}, indexes = {
        @Index(name = "idx_fee_policy_effective", columnList = "effective_from, version_no")
})
public class FeePolicyVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "fee_policy_version_id")
    UUID feePolicyVersionId;

    @Column(name = "version_no", nullable = false, updatable = false)
    Integer versionNo;

    @Column(name = "success_fee_rate", nullable = false, precision = 5, scale = 4, updatable = false)
    BigDecimal successFeeRate;

    @Column(name = "cancellation_fee_rate", nullable = false, precision = 5, scale = 4, updatable = false)
    BigDecimal cancellationFeeRate;

    @Column(name = "cancellation_fee_cap", nullable = false, updatable = false)
    Long cancellationFeeCap;

    @Column(name = "effective_from", nullable = false)
    Instant effectiveFrom;

    @Builder.Default
    @Column(name = "is_active", nullable = false)
    boolean active = true;

    @Column(name = "ended_at")
    Instant endedAt;

    @Column(name = "reason", columnDefinition = "TEXT", nullable = false, updatable = false)
    String reason;

    @Column(name = "created_by", updatable = false)
    UUID createdBy;

    @Builder.Default
    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt = Instant.now();

    @Version
    @Builder.Default
    @Column(name = "version", nullable = false)
    Long version = 0L;
}

package com.workgo.order.entity;

import com.workgo.order.enumeration.CancellationStatus;
import com.workgo.order.enumeration.RoleName;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
@Entity
@Table(name = "cancellation_command_receipts", uniqueConstraints = {
        @UniqueConstraint(name = "uq_cancel_receipt_order_actor_key", columnNames = {"order_id", "actor_id", "idempotency_key"})
})
public class CancellationCommandReceipt {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "receipt_id")
    UUID receiptId;

    @Column(name = "order_id", nullable = false, updatable = false)
    UUID orderId;

    @Column(name = "actor_id", nullable = false, updatable = false)
    UUID actorId;

    @Column(name = "idempotency_key", nullable = false, updatable = false, length = 128)
    String idempotencyKey;

    @Column(name = "request_hash", nullable = false, updatable = false, length = 64)
    String requestHash;

    @Column(name = "cancellation_request_id")
    UUID cancellationRequestId;

    @Column(name = "attempt_id")
    UUID attemptId;

    @Column(name = "request_version")
    Integer requestVersion;

    @Column(name = "requested_by")
    UUID requestedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "requested_by_role", length = 32)
    RoleName requestedByRole;

    @Column(name = "reason_code")
    String reasonCode;

    @Column(name = "note", columnDefinition = "TEXT")
    String note;

    @Column(name = "refund_percent")
    Integer refundPercent;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", length = 64)
    CancellationStatus status;

    @Column(name = "responded_by")
    UUID respondedBy;

    @Column(name = "responded_at")
    Instant respondedAt;

    @Column(name = "expires_at")
    Instant expiresAt;

    @Column(name = "case_id")
    UUID caseId;

    @Column(name = "decision_id")
    UUID decisionId;

    @Column(name = "execution_status", length = 64)
    String executionStatus;

    @Column(name = "counterpart_agreed")
    Boolean counterpartAgreed;

    @Column(name = "fee_exempt_before_24h")
    Boolean feeExemptBefore24h;

    @Column(name = "projected_cancellation_fee")
    Long projectedCancellationFee;

    @Column(name = "cancellation_created_at")
    Instant cancellationCreatedAt;

    @Builder.Default
    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt = Instant.now();
}

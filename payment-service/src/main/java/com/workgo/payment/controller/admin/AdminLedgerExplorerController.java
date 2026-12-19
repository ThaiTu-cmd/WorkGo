package com.workgo.payment.controller.admin;

import com.workgo.payment.dto.ApiResponse;
import com.workgo.payment.entity.FinancialRestriction;
import com.workgo.payment.entity.Payment;
import com.workgo.payment.entity.Refund;
import com.workgo.payment.entity.WalletAccount;
import com.workgo.payment.entity.WalletTopUp;
import com.workgo.payment.enumeration.FeeAssessmentStatus;
import com.workgo.payment.enumeration.OrderSyncStatus;
import com.workgo.payment.enumeration.PaymentGateway;
import com.workgo.payment.enumeration.PaymentMethod;
import com.workgo.payment.enumeration.PaymentPurpose;
import com.workgo.payment.enumeration.PaymentStatus;
import com.workgo.payment.enumeration.RefundReason;
import com.workgo.payment.enumeration.RefundStatus;
import com.workgo.payment.enumeration.TopUpStatus;
import com.workgo.payment.enumeration.TriggeredBy;
import com.workgo.payment.enumeration.WalletAccountType;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.reppository.FeeAssessmentRepository;
import com.workgo.payment.reppository.FinancialRestrictionRepository;
import com.workgo.payment.reppository.PaymentRepository;
import com.workgo.payment.reppository.RefundRepository;
import com.workgo.payment.reppository.WalletAccountRepository;
import com.workgo.payment.reppository.WalletTopUpRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@RequestMapping("/admin")
public class AdminLedgerExplorerController {

    private static final int MAX_PAGE_SIZE = 100;

    private final PaymentRepository payments;
    private final WalletTopUpRepository topUps;
    private final RefundRepository refunds;
    private final FinancialRestrictionRepository restrictions;
    private final WalletAccountRepository walletAccounts;
    private final FeeAssessmentRepository feeAssessments;

    public record AdminPaymentRow(
            UUID paymentId,
            String paymentCode,
            UUID orderId,
            UUID payerId,
            UUID providerId,
            PaymentPurpose purpose,
            BigDecimal amount,
            BigDecimal platformFeeAmount,
            BigDecimal providerNetAmount,
            String currency,
            PaymentGateway gateway,
            PaymentMethod paymentMethod,
            String gatewayTxnId,
            PaymentStatus status,
            OrderSyncStatus orderSyncStatus,
            int orderSyncRetryCount,
            String failureCode,
            String failureMessage,
            Instant paidAt,
            Instant orderSyncedAt,
            Instant expiresAt,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record AdminTopUpRow(
            UUID topUpId,
            String topUpCode,
            UUID userId,
            Long amount,
            String currency,
            PaymentGateway gateway,
            PaymentMethod paymentMethod,
            TopUpStatus status,
            String gatewayTxnId,
            UUID walletTransactionId,
            String failureCode,
            String failureMessage,
            boolean simulated,
            Instant expiresAt,
            Instant confirmedAt,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record AdminRefundRow(
            UUID refundId,
            UUID orderId,
            UUID paymentId,
            UUID escrowAccountId,
            BigDecimal amount,
            RefundReason reasonCode,
            TriggeredBy initiatedBy,
            RefundStatus status,
            String gatewayRef,
            String failureMessage,
            Instant processedAt,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record AdminFinancialRestrictionRow(
            UUID userId,
            UUID providerId,
            boolean restricted,
            String reason,
            long walletAvailableBalance,
            long outstandingFeeAmount,
            long version,
            long identitySyncedVersion,
            long catalogSyncedVersion,
            long jobSyncedVersion,
            String lastError,
            Instant updatedAt,
            Instant syncedAt
    ) {}

    @GetMapping("/payments")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Page<AdminPaymentRow>> listPayments(
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(required = false) UUID orderId,
            @RequestParam(required = false) PaymentMethod paymentMethod,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Specification<Payment> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (orderId != null) {
                predicates.add(cb.equal(root.get("orderId"), orderId));
            }
            if (paymentMethod != null) {
                predicates.add(cb.equal(root.get("paymentMethod"), paymentMethod));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<AdminPaymentRow> result = payments
                .findAll(spec, pageRequest(page, size, Sort.by("createdAt").descending()))
                .map(this::toPaymentRow);
        return ApiResponse.<Page<AdminPaymentRow>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(result)
                .build();
    }

    @GetMapping("/top-ups")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Page<AdminTopUpRow>> listTopUps(
            @RequestParam(required = false) TopUpStatus status,
            @RequestParam(required = false) UUID userId,
            @RequestParam(required = false) PaymentGateway gateway,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Specification<WalletTopUp> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (userId != null) {
                predicates.add(cb.equal(root.get("userId"), userId));
            }
            if (gateway != null) {
                predicates.add(cb.equal(root.get("gateway"), gateway));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<AdminTopUpRow> result = topUps
                .findAll(spec, pageRequest(page, size, Sort.by("createdAt").descending()))
                .map(this::toTopUpRow);
        return ApiResponse.<Page<AdminTopUpRow>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(result)
                .build();
    }

    @GetMapping("/refunds")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Page<AdminRefundRow>> listRefunds(
            @RequestParam(required = false) RefundStatus status,
            @RequestParam(required = false) UUID orderId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Specification<Refund> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (orderId != null) {
                predicates.add(cb.equal(root.get("orderId"), orderId));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<AdminRefundRow> result = refunds
                .findAll(spec, pageRequest(page, size, Sort.by("createdAt").descending()))
                .map(this::toRefundRow);
        return ApiResponse.<Page<AdminRefundRow>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(result)
                .build();
    }

    @GetMapping("/financial-restrictions")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Page<AdminFinancialRestrictionRow>> listFinancialRestrictions(
            @RequestParam(defaultValue = "true") boolean restrictedOnly,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        Sort sort = Sort.by(Sort.Order.desc("updatedAt").nullsLast(), Sort.Order.asc("userId"));
        PageRequest pageable = pageRequest(page, size, sort);
        Page<FinancialRestriction> pageData = restrictedOnly
                ? restrictions.findAllByRestrictedTrue(pageable)
                : restrictions.findAll(pageable);

        List<UUID> userIds = pageData.getContent().stream()
                .map(FinancialRestriction::getUserId)
                .toList();

        Map<UUID, Long> walletBalances = new HashMap<>();
        Map<UUID, Long> outstandingFees = new HashMap<>();

        if (!userIds.isEmpty()) {
            List<String> ownerKeys = userIds.stream().map(UUID::toString).toList();
            for (WalletAccount account : walletAccounts.findAllByAccountTypeAndOwnerKeyIn(
                    WalletAccountType.USER_AVAILABLE.name(), ownerKeys)) {
                walletBalances.put(UUID.fromString(account.getOwnerKey()),
                        account.getBalance() == null ? 0L : account.getBalance());
            }
            for (Object[] row : feeAssessments.sumOutstandingByUserIdsAndStatus(
                    userIds, FeeAssessmentStatus.OUTSTANDING)) {
                UUID chargedUserId = (UUID) row[0];
                long outstanding = row[1] == null ? 0L : ((Number) row[1]).longValue();
                outstandingFees.put(chargedUserId, outstanding);
            }
        }

        Page<AdminFinancialRestrictionRow> result = pageData.map(r -> {
            long walletBalance = walletBalances.getOrDefault(r.getUserId(), 0L);
            long outstandingFee = outstandingFees.getOrDefault(r.getUserId(), 0L);
            return new AdminFinancialRestrictionRow(
                    r.getUserId(),
                    r.getProviderId(),
                    r.isRestricted(),
                    deriveRestrictionReason(r.isRestricted(), walletBalance, outstandingFee),
                    walletBalance,
                    outstandingFee,
                    r.getVersion(),
                    r.getIdentitySyncedVersion(),
                    r.getCatalogSyncedVersion(),
                    r.getJobSyncedVersion(),
                    r.getLastError(),
                    r.getUpdatedAt(),
                    r.getSyncedAt()
            );
        });

        return ApiResponse.<Page<AdminFinancialRestrictionRow>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(result)
                .build();
    }

    private PageRequest pageRequest(int page, int size, Sort sort) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, sort);
    }

    private String deriveRestrictionReason(boolean restricted, long walletBalance, long outstandingFee) {
        if (!restricted) {
            return null;
        }
        if (walletBalance < 0 && outstandingFee > 0) {
            return "NEGATIVE_WALLET_AND_OUTSTANDING_FEE";
        }
        if (walletBalance < 0) {
            return "NEGATIVE_WALLET_BALANCE";
        }
        if (outstandingFee > 0) {
            return "OUTSTANDING_FEE";
        }
        return "FINANCIAL_RESTRICTION";
    }

    private AdminPaymentRow toPaymentRow(Payment payment) {
        return new AdminPaymentRow(
                payment.getPaymentId(),
                payment.getPaymentCode(),
                payment.getOrderId(),
                payment.getPayerId(),
                payment.getProviderId(),
                payment.getPurpose(),
                payment.getAmount(),
                payment.getPlatformFeeAmount(),
                payment.getProviderNetAmount(),
                payment.getCurrency(),
                payment.getGateway(),
                payment.getPaymentMethod(),
                payment.getGatewayTxnId(),
                payment.getStatus(),
                payment.getOrderSyncStatus(),
                payment.getOrderSyncRetryCount(),
                payment.getFailureCode(),
                payment.getFailureMessage(),
                payment.getPaidAt(),
                payment.getOrderSyncedAt(),
                payment.getExpiresAt(),
                payment.getCreatedAt(),
                payment.getUpdatedAt()
        );
    }

    private AdminTopUpRow toTopUpRow(WalletTopUp topUp) {
        return new AdminTopUpRow(
                topUp.getTopUpId(),
                topUp.getTopUpCode(),
                topUp.getUserId(),
                topUp.getAmount(),
                topUp.getCurrency(),
                topUp.getGateway(),
                topUp.getPaymentMethod(),
                topUp.getStatus(),
                topUp.getGatewayTxnId(),
                topUp.getWalletTransactionId(),
                topUp.getFailureCode(),
                topUp.getFailureMessage(),
                topUp.getGateway() == PaymentGateway.MOCK,
                topUp.getExpiresAt(),
                topUp.getConfirmedAt(),
                topUp.getCreatedAt(),
                topUp.getUpdatedAt()
        );
    }

    private AdminRefundRow toRefundRow(Refund refund) {
        return new AdminRefundRow(
                refund.getRefundId(),
                refund.getOrderId(),
                refund.getPayment() == null ? null : refund.getPayment().getPaymentId(),
                refund.getEscrowAccount() == null ? null : refund.getEscrowAccount().getEscrowAccountId(),
                refund.getAmount(),
                refund.getReasonCode(),
                refund.getInitiatedBy(),
                refund.getStatus(),
                refund.getGatewayRef(),
                refund.getFailureMessage(),
                refund.getProcessedAt(),
                refund.getCreatedAt(),
                refund.getUpdatedAt()
        );
    }
}

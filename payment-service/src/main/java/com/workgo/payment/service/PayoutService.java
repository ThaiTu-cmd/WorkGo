package com.workgo.payment.service;

import com.workgo.payment.dto.request.PayoutActionRequest;
import com.workgo.payment.dto.request.PayoutCreationRequest;
import com.workgo.payment.dto.response.PayoutResponse;
import com.workgo.payment.entity.WalletPayout;
import com.workgo.payment.enumeration.AdminActionType;
import com.workgo.payment.enumeration.PayoutStatus;
import com.workgo.payment.enumeration.WalletPostingType;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.mapper.PayoutMapper;
import com.workgo.payment.reppository.WalletPayoutRepository;
import com.workgo.payment.service.admin.AdminAction;
import com.workgo.payment.service.admin.AdminAuditService;
import com.workgo.payment.service.wallet.WalletAccountRef;
import com.workgo.payment.service.wallet.WalletPostingCommand;
import com.workgo.payment.service.wallet.WalletPostingLeg;
import com.workgo.payment.service.wallet.WalletService;
import com.workgo.payment.utils.PaymentCodeGenerator;
import com.workgo.payment.utils.TokenUtils;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import jakarta.persistence.criteria.Predicate;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class PayoutService {

    static ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

    WalletPayoutRepository walletPayoutRepository;
    PayoutMapper payoutMapper;
    WalletService walletService;
    FeeReceivableService feeReceivableService;
    AdminAuditService adminAuditService;
    PaymentCodeGenerator paymentCodeGenerator;
    TokenUtils tokenUtils;
    PayoutSourceVerifier sourceVerifier;
    NotificationOutbox notifications;
    com.workgo.payment.reppository.client.IdentityInternalClient identity;
    JdbcTemplate jdbc;

    @NonFinal
    @Value("${payment.payout.min-amount:50000}")
    long minAmount;

    @NonFinal
    @Value("${payment.payout.daily-limit:5000000}")
    long dailyLimit;

    //chuyen tien kha dung sang tai khoan cho chi; chua phai da ve ngan hang
    @Transactional
    public PayoutResponse requestPayout(PayoutCreationRequest request, String idempotencyKey) {

        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new AppException(ErrorCode.PAYMENT_IDEMPOTENCY_KEY_REQUIRED);
        }

        if (request == null || idempotencyKey.length() > 255) throw new AppException(ErrorCode.PAYOUT_INVALID);
        long amount = toWholeVnd(request.getAmount());

        if (amount < minAmount || isBlank(request.getBankCode()) || isBlank(request.getAccountNumber())
                || isBlank(request.getAccountName())) {
            throw new AppException(ErrorCode.PAYOUT_INVALID);
        }

        UUID userId = tokenUtils.getCurrentUserId();
        String hash = sourceVerifier.hash(userId, amount, request);

        // Serialize both replay and daily-cap checks before reading the command identity.
        walletService.lockedBalanceOf(WalletAccountRef.userAvailable(userId));

        Optional<WalletPayout> existed = walletPayoutRepository.findByIdempotencyKey(idempotencyKey);
        if (existed.isPresent()) {
            if (!existed.get().getUserId().equals(userId) || !hash.equals(existed.get().getPayloadHash())) {
                throw new AppException(ErrorCode.PAYOUT_IDEMPOTENCY_KEY_REUSED);
            }
            return payoutMapper.toResponse(existed.get());
        }

        //khoa vi truoc khi cong han muc ngay: 2 lenh rut cung luc khong vuot han muc
        sourceVerifier.verifyBeneficiary(userId, request);
        assertPayoutAllowed(userId);

        Instant startOfDay = LocalDate.now(VIETNAM).atStartOfDay(VIETNAM).toInstant();
        long usedToday = walletPayoutRepository.sumAmountSince(userId, startOfDay,
                List.of(PayoutStatus.CANCELLED));

        if (amount > dailyLimit || usedToday > dailyLimit - amount) {
            throw new AppException(ErrorCode.PAYOUT_LIMIT_EXCEEDED);
        }

        if (feeReceivableService.eligibilityOf(userId).getOutstandingFee() > 0) {
            throw new AppException(ErrorCode.PAYOUT_BLOCKED_BY_DEBT);
        }

        WalletPayout payout = walletPayoutRepository.saveAndFlush(WalletPayout.builder()
                .payoutCode(paymentCodeGenerator.generatePayout())
                .userId(userId)
                .amount(amount)
                .bankCode(request.getBankCode().trim())
                .accountNumber(request.getAccountNumber().trim())
                .accountName(request.getAccountName().trim())
                .idempotencyKey(idempotencyKey)
                .payloadHash(hash)
                .verifiedBeneficiaryId(request.getVerifiedBeneficiaryId())
                .build());

        payout.setHoldTransactionId(post("PAYOUT_HOLD:", WalletPostingType.PAYOUT_HOLD, payout,
                WalletAccountRef.userAvailable(userId), WalletAccountRef.payoutPending(userId)));

        notifications.enqueue(userId,"PAYOUT_STATUS_CHANGED","PAYOUT",payout.getPayoutId(),"A withdrawal request is available",null);

        return payoutMapper.toResponse(walletPayoutRepository.save(payout));
    }

    @Transactional
    public PayoutResponse cancel(UUID payoutId) {

        WalletPayout payout = walletPayoutRepository.findByIdForUpdate(payoutId)
                .filter(found -> found.getUserId().equals(tokenUtils.getCurrentUserId()))
                .orElseThrow(() -> new AppException(ErrorCode.PAYOUT_NOT_FOUND));

        if (payout.getStatus() == PayoutStatus.CANCELLED) return payoutMapper.toResponse(payout);
        transition(payout, PayoutStatus.CANCELLED);
        payout.setSettleTransactionId(returnToWallet(payout));
        payout.setFinishedAt(Instant.now());

        return payoutMapper.toResponse(walletPayoutRepository.save(payout));
    }

    @Transactional(readOnly = true)
    public List<PayoutResponse> getMyPayouts() {

        return walletPayoutRepository.findAllByUserIdOrderByCreatedAtDesc(tokenUtils.getCurrentUserId()).stream()
                .map(payoutMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PayoutResponse getMyPayout(UUID id) {
        return payoutMapper.toResponse(walletPayoutRepository.findByPayoutIdAndUserId(id, tokenUtils.getCurrentUserId())
                .orElseThrow(() -> new AppException(ErrorCode.PAYOUT_NOT_FOUND)));
    }

    @Transactional(readOnly = true)
    public PayoutResponse getMyPayoutByKey(String key) {
        return payoutMapper.toResponse(walletPayoutRepository.findByIdempotencyKey(key)
                .filter(p -> p.getUserId().equals(tokenUtils.getCurrentUserId()))
                .orElseThrow(() -> new AppException(ErrorCode.PAYOUT_NOT_FOUND)));
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public List<PayoutResponse> getByStatus(PayoutStatus status) {
        return getByStatus(status, null, null);
    }

    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public List<PayoutResponse> getByStatus(PayoutStatus status, String query, UUID userId) {
        String trimmed = query == null ? null : query.trim();
        Specification<WalletPayout> spec = (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (userId != null) {
                predicates.add(cb.equal(root.get("userId"), userId));
            }
            if (trimmed != null && !trimmed.isEmpty()) {
                String pattern = "%" + trimmed.toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_") + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("payoutCode")), pattern, '\\'),
                        cb.like(cb.lower(root.get("accountName")), pattern, '\\'),
                        cb.like(cb.lower(root.get("accountNumber")), pattern, '\\'),
                        cb.like(cb.lower(cb.coalesce(root.get("manualConfirmationReference"), "")), pattern, '\\'),
                        cb.like(cb.lower(cb.coalesce(root.get("externalReference"), "")), pattern, '\\')
                ));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        return walletPayoutRepository.findAll(spec, Sort.by("createdAt").ascending()).stream()
                .map(this::adminResponse)
                .toList();
    }

    private PayoutResponse adminResponse(WalletPayout payout) {
        PayoutResponse response = payoutMapper.toResponse(payout);
        if (payout.getManualConfirmationId() != null && payout.getStatus().canTransitionTo(PayoutStatus.PAID)) {
            response.setManualConfirmation(new PayoutResponse.ManualConfirmation(payout.getManualConfirmationId(),
                    payout.getManualConfirmationProposedBy(), payout.getManualConfirmationReference(), payout.getManualConfirmationReason()));
        }
        return response;
    }

    //ADMIN da gui lenh chuyen khoan ra ngan hang
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public PayoutResponse markProcessing(UUID payoutId, PayoutActionRequest request) {

        assertReason(request);
        WalletPayout payout = lockPayout(payoutId);
        Map<String, Object> before = state(payout);

        assertPayoutAllowed(payout.getUserId());
        if (payout.getStatus() == PayoutStatus.PROCESSING) return payoutMapper.toResponse(payout);
        transition(payout, PayoutStatus.PROCESSING);
        payout.setProcessingAt(Instant.now());

        return audited(payout, AdminActionType.PAYOUT_PROCESSING, request, before);
    }

    //chi ghi da chi khi co ma xac nhan cua ngan hang / doi tac, khong chi vi ADMIN bam duyet
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public PayoutResponse markPaid(UUID payoutId, PayoutActionRequest request) {

        assertReason(request);
        if (isBlank(request.getExternalReference())) {
            throw new AppException(ErrorCode.PAYOUT_REFERENCE_REQUIRED);
        }

        WalletPayout payout = lockPayout(payoutId);

        sourceVerifier.verifyResult(payout, request.getSourceEvidence(), request.getExternalReference(), true);

        //bam lai cung ma xac nhan sau timeout: tra ket qua cu, khong ghi but toan lan 2
        if (payout.getStatus() == PayoutStatus.PAID && matchesBankReference(payout, request.getExternalReference())) {
            return payoutMapper.toResponse(payout);
        }

        Map<String, Object> before = state(payout);

        payout.setSourceEvidenceHash(sourceVerifier.evidenceHash(request.getSourceEvidence()));
        payout.setSourceVerifiedAt(Instant.parse(request.getSourceEvidence().get("verifiedAt")));
        clearManualConfirmation(payout);
        settlePaid(payout, request.getExternalReference());
        return auditPaid(payout, request, before, "BANK_VERIFIED");
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public PayoutResponse markPaidManually(UUID payoutId, PayoutActionRequest request) {
        assertReason(request);
        if (isBlank(request.getExternalReference()) || request.getExternalReference().strip().length() > 255) {
            throw new AppException(ErrorCode.PAYOUT_REFERENCE_REQUIRED);
        }
        String reference = request.getExternalReference().strip();
        WalletPayout payout = lockPayout(payoutId);
        if (payout.getVerifiedBeneficiaryId() == null) {
            throw new AppException(ErrorCode.PAYOUT_REFERENCE_REQUIRED);
        }
        UUID actorId = tokenUtils.getCurrentUserId();
        if (request.getManualConfirmationId() == null) {
            assertEligibleForManualConfirmation(payout);
            return proposeManualConfirmation(payout, request, actorId, reference);
        }

        if (!request.getManualConfirmationId().equals(payout.getManualConfirmationId())
                || !reference.equals(payout.getManualConfirmationReference())) {
            throw new AppException(ErrorCode.PAYOUT_MANUAL_CONFIRMATION_STALE);
        }
        if (actorId.equals(payout.getManualConfirmationProposedBy())) {
            throw new AppException(ErrorCode.PAYOUT_MANUAL_CONFIRMATION_INDEPENDENT);
        }
        if (payout.getStatus() == PayoutStatus.PAID) return adminResponse(payout);
        assertEligibleForManualConfirmation(payout);

        Map<String, Object> before = state(payout);
        settlePaid(payout, reference);
        return auditPaid(payout, request, before, "MANUAL");
    }

    private PayoutResponse proposeManualConfirmation(WalletPayout payout, PayoutActionRequest request,
                                                      UUID actorId, String reference) {
        String reason = request.getReason().strip();
        if (payout.getManualConfirmationId() != null) {
            if (!actorId.equals(payout.getManualConfirmationProposedBy())) {
                throw new AppException(ErrorCode.PAYOUT_MANUAL_CONFIRMATION_STALE);
            }
            if (reference.equals(payout.getManualConfirmationReference()) && reason.equals(payout.getManualConfirmationReason())) {
                return adminResponse(payout);
            }
        }

        assertUnusedBankReference(payout, reference);
        Map<String, Object> before = state(payout);
        payout.setManualConfirmationId(UUID.randomUUID());
        payout.setManualConfirmationProposedBy(actorId);
        payout.setManualConfirmationReference(reference);
        payout.setManualConfirmationReason(reason);
        audited(payout, AdminActionType.PAYOUT_MANUAL_PROPOSED, request, before);
        return adminResponse(payout);
    }

    private void assertEligibleForManualConfirmation(WalletPayout payout) {
        if (!payout.getStatus().canTransitionTo(PayoutStatus.PAID)) throw new AppException(ErrorCode.PAYOUT_INVALID_STATUS);
    }

    private void clearManualConfirmation(WalletPayout payout) {
        payout.setManualConfirmationId(null);
        payout.setManualConfirmationProposedBy(null);
        payout.setManualConfirmationReference(null);
        payout.setManualConfirmationReason(null);
    }

    private PayoutResponse auditPaid(WalletPayout payout, PayoutActionRequest request,
                                     Map<String, Object> before, String method) {
        Map<String, Object> after = state(payout);
        after.put("confirmationMethod", method);
        return audited(payout, AdminActionType.PAYOUT_PAID, request, before, after);
    }

    private void settlePaid(WalletPayout payout, String reference) {
        transition(payout, PayoutStatus.PAID);
        assertUnusedBankReference(payout, reference);
        payout.setExternalReference(reference.strip());
        payout.setSettleTransactionId(post("PAYOUT_PAID:", WalletPostingType.PAYOUT_PAID, payout,
                WalletAccountRef.payoutPending(payout.getUserId()), WalletAccountRef.externalClearing()));
        payout.setFinishedAt(Instant.now());
    }

    private void assertUnusedBankReference(WalletPayout payout, String reference) {
        String normalizedReference = reference.strip();
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> { },
                "payout-bank-reference:" + normalizedReference);
        if (walletPayoutRepository.existsOtherBankReference(payout.getPayoutId(), normalizedReference)) {
            throw new AppException(ErrorCode.PAYOUT_REFERENCE_REUSED);
        }
    }

    //ngan hang tra ve / tu choi: tien ve lai vi user
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public PayoutResponse markFailed(UUID payoutId, PayoutActionRequest request) {

        assertReason(request);
        WalletPayout payout = lockPayout(payoutId);

        // A reference entered by an operator is not evidence that the bank did not pay.
        sourceVerifier.verifyResult(payout, request.getSourceEvidence(), request.getExternalReference(), false);
        if (payout.getStatus() == PayoutStatus.FAILED
                && matchesBankReference(payout, request.getExternalReference())) return payoutMapper.toResponse(payout);

        Map<String, Object> before = state(payout);

        transition(payout, PayoutStatus.FAILED);
        assertUnusedBankReference(payout, request.getExternalReference());
        clearManualConfirmation(payout);
        payout.setSourceEvidenceHash(sourceVerifier.evidenceHash(request.getSourceEvidence()));
        payout.setSourceVerifiedAt(Instant.parse(request.getSourceEvidence().get("verifiedAt")));
        payout.setFailureReason(request.getReason());
        payout.setExternalReference(request.getExternalReference().strip());
        payout.setSettleTransactionId(returnToWallet(payout));
        payout.setFinishedAt(Instant.now());

        return audited(payout, AdminActionType.PAYOUT_FAILED, request, before);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public PayoutResponse markUnknown(UUID payoutId, PayoutActionRequest request) {

        assertReason(request);
        WalletPayout payout = lockPayout(payoutId);
        Map<String, Object> before = state(payout);

        transition(payout, PayoutStatus.UNKNOWN);

        return audited(payout, AdminActionType.PAYOUT_UNKNOWN, request, before);
    }

    //job: dang chuyen qua lau chua co ket qua -> cho doi soat, khong tu tra tien lai
    @Transactional
    public void markUnknownIfStale(UUID payoutId) {

        WalletPayout payout = lockPayout(payoutId);

        if (payout.getStatus() != PayoutStatus.PROCESSING) return;

        transition(payout, PayoutStatus.UNKNOWN);
        walletPayoutRepository.save(payout);
        log.warn("Payout {} has no bank result, wait for reconciliation", payout.getPayoutCode());
    }

    //=====================================

    private UUID returnToWallet(WalletPayout payout) {

        return post("PAYOUT_RETURN:", WalletPostingType.PAYOUT_RETURN, payout,
                WalletAccountRef.payoutPending(payout.getUserId()), WalletAccountRef.userAvailable(payout.getUserId()));
    }

    private void assertPayoutAllowed(UUID user) {
        com.workgo.payment.reppository.client.IdentityInternalClient.PayoutEligibility result;
        try{result=identity.payoutEligibility(user);}catch(RuntimeException e){throw new AppException(ErrorCode.IDENTITY_SERVICE_UNAVAILABLE);}
        if(result==null||!user.equals(result.userId()))throw new AppException(ErrorCode.IDENTITY_SERVICE_UNAVAILABLE);
        if(!result.allowed())throw new AppException(ErrorCode.PAYOUT_RESTRICTED);
    }

    private UUID post(String keyPrefix, WalletPostingType type, WalletPayout payout,
                      WalletAccountRef from, WalletAccountRef to) {

        return walletService.post(WalletPostingCommand.builder()
                .idempotencyKey(keyPrefix + payout.getPayoutId())
                .postingType(type)
                .obligationId(payout.getPayoutId())
                .description(type + " " + payout.getPayoutCode())
                .legs(List.of(new WalletPostingLeg(from, -payout.getAmount()),
                        new WalletPostingLeg(to, payout.getAmount())))
                .build()).walletTransactionId();
    }

    private PayoutResponse audited(WalletPayout payout, AdminActionType action, PayoutActionRequest request,
                                   Map<String, Object> before) {
        return audited(payout, action, request, before, state(payout));
    }

    private PayoutResponse audited(WalletPayout payout, AdminActionType action, PayoutActionRequest request,
                                   Map<String, Object> before, Map<String, Object> after) {
        walletPayoutRepository.save(payout);

        adminAuditService.record(AdminAction.builder()
                .action(action)
                .targetType("PAYOUT")
                .targetId(payout.getPayoutId())
                .reason(request.getReason())
                .beforeState(before)
                .afterState(after)
                .build());

        return payoutMapper.toResponse(payout);
    }

    private Map<String, Object> state(WalletPayout payout) {

        Map<String, Object> state = new LinkedHashMap<>();
        state.put("status", payout.getStatus());
        state.put("amount", payout.getAmount());
        state.put("externalReference", payout.getExternalReference());
        if (payout.getManualConfirmationId() != null) {
            state.put("manualConfirmationId", payout.getManualConfirmationId());
            state.put("proposedBy", payout.getManualConfirmationProposedBy());
        }
        return state;
    }

    private boolean matchesBankReference(WalletPayout payout, String reference) {
        return payout.getExternalReference() != null && reference.strip().equals(payout.getExternalReference().strip());
    }

    private void transition(WalletPayout payout, PayoutStatus toStatus) {

        if (!payout.getStatus().canTransitionTo(toStatus)) {
            throw new AppException(ErrorCode.PAYOUT_INVALID_STATUS);
        }

        payout.setStatus(toStatus);
        payout.setUpdatedAt(Instant.now());
        notifications.enqueue(payout.getUserId(),"PAYOUT_STATUS_CHANGED","PAYOUT",payout.getPayoutId(),"Withdrawal status has changed",null);
    }

    private WalletPayout lockPayout(UUID payoutId) {

        return walletPayoutRepository.findByIdForUpdate(payoutId)
                .orElseThrow(() -> new AppException(ErrorCode.PAYOUT_NOT_FOUND));
    }

    private void assertReason(PayoutActionRequest request) {

        if (request == null || isBlank(request.getReason()) || request.getReason().strip().length() > 1000) {
            throw new AppException(ErrorCode.PAYOUT_REFERENCE_REQUIRED);
        }
    }

    private long toWholeVnd(BigDecimal amount) {

        if (amount == null || amount.signum() <= 0 || amount.stripTrailingZeros().scale() > 0) {
            throw new AppException(ErrorCode.PAYOUT_INVALID);
        }

        try {
            return amount.longValueExact();
        } catch (ArithmeticException e) {
            throw new AppException(ErrorCode.PAYOUT_INVALID);
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}

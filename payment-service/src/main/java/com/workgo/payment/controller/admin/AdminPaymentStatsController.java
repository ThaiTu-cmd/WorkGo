package com.workgo.payment.controller.admin;

import com.workgo.payment.dto.ApiResponse;
import com.workgo.payment.enumeration.EscrowFundingSource;
import com.workgo.payment.enumeration.EscrowStatus;
import com.workgo.payment.enumeration.FeeAssessmentStatus;
import com.workgo.payment.enumeration.OrderSyncStatus;
import com.workgo.payment.enumeration.PayoutStatus;
import com.workgo.payment.enumeration.TopUpStatus;
import com.workgo.payment.reppository.EscrowAccountRepository;
import com.workgo.payment.reppository.FeeAssessmentRepository;
import com.workgo.payment.reppository.FinancialRestrictionRepository;
import com.workgo.payment.reppository.WalletPayoutRepository;
import com.workgo.payment.reppository.WalletTopUpRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/admin/stats")
@RequiredArgsConstructor
public class AdminPaymentStatsController {

    private final EscrowAccountRepository escrows;
    private final WalletPayoutRepository payouts;
    private final WalletTopUpRepository topUps;
    private final FeeAssessmentRepository fees;
    private final FinancialRestrictionRepository restrictions;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> stats() {
        long reconciliationCases = topUps.countByStatus(TopUpStatus.UNKNOWN)
                + payouts.countByStatusIn(List.of(PayoutStatus.UNKNOWN, PayoutStatus.PROCESSING))
                + escrows.countByFundingSourceAndOrderSyncStatusAndStatus(
                        EscrowFundingSource.WALLET, OrderSyncStatus.FAILED, EscrowStatus.HOLDING);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("holdingEscrowCount", escrows.countByStatus(EscrowStatus.HOLDING));
        result.put("holdingEscrowAmount", escrows.sumHeldAmountByStatus(EscrowStatus.HOLDING));
        result.put("frozenEscrowCount", escrows.countByStatus(EscrowStatus.FROZEN));
        result.put("frozenEscrowAmount", escrows.sumHeldAmountByStatus(EscrowStatus.FROZEN));
        result.put("requestedPayoutCount", payouts.countByStatus(PayoutStatus.REQUESTED));
        result.put("requestedPayoutAmount", payouts.sumAmountByStatus(PayoutStatus.REQUESTED));
        result.put("unknownPayoutCount", payouts.countByStatus(PayoutStatus.UNKNOWN));
        result.put("reconciliationCaseCount", reconciliationCases);
        result.put("outstandingFeeCount", fees.countByStatus(FeeAssessmentStatus.OUTSTANDING));
        result.put("outstandingFeeAmount", fees.sumOutstandingAmountByStatus(FeeAssessmentStatus.OUTSTANDING));
        result.put("financiallyRestrictedProviders", restrictions.countByRestrictedTrue());
        result.put("collectedPlatformFeeAmount", fees.sumCollectedAmount());
        return ApiResponse.<Map<String, Object>>builder().code(1000).result(result).build();
    }
}

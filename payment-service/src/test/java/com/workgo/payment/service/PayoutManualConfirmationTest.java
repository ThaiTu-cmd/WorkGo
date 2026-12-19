package com.workgo.payment.service;

import com.workgo.payment.dto.request.PayoutActionRequest;
import com.workgo.payment.entity.WalletPayout;
import com.workgo.payment.enumeration.AdminActionType;
import com.workgo.payment.enumeration.PayoutStatus;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.mapper.PayoutMapperImpl;
import com.workgo.payment.reppository.WalletPayoutRepository;
import com.workgo.payment.service.admin.AdminAuditService;
import com.workgo.payment.service.wallet.WalletPostingResult;
import com.workgo.payment.service.wallet.WalletService;
import com.workgo.payment.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PayoutManualConfirmationTest {
    private final UUID proposer = UUID.randomUUID();
    private final UUID approver = UUID.randomUUID();
    private final WalletPayout payout = WalletPayout.builder().payoutId(UUID.randomUUID()).userId(UUID.randomUUID())
            .amount(100_000L).payoutCode("TEST-PAYOUT").status(PayoutStatus.PROCESSING)
            .verifiedBeneficiaryId(UUID.randomUUID()).build();
    private final WalletPayoutRepository rows = mock(WalletPayoutRepository.class);
    private final WalletService wallet = mock(WalletService.class);
    private final AdminAuditService audit = mock(AdminAuditService.class);
    private final TokenUtils tokens = mock(TokenUtils.class);
    private final PayoutService service = new PayoutService(rows, new PayoutMapperImpl(), wallet, null, audit,
            null, tokens, null, mock(NotificationOutbox.class), null, mock(JdbcTemplate.class));

    @Test void distinctAdminApprovesOnceAndAuditRecordsBothSteps() {
        when(rows.findByIdForUpdate(payout.getPayoutId())).thenReturn(Optional.of(payout));
        when(tokens.getCurrentUserId()).thenReturn(proposer);
        var proposal = service.markPaidManually(payout.getPayoutId(), action("bank-1", null));
        assertEquals(PayoutStatus.PROCESSING, proposal.getStatus());
        assertEquals(proposer, proposal.getManualConfirmation().proposedBy());
        var approval = action("bank-1", proposal.getManualConfirmation().id());
        assertEquals(ErrorCode.PAYOUT_MANUAL_CONFIRMATION_INDEPENDENT, assertThrows(AppException.class,
                () -> service.markPaidManually(payout.getPayoutId(), approval)).getErrorCode());
        verifyNoInteractions(wallet);

        when(tokens.getCurrentUserId()).thenReturn(approver);
        when(wallet.post(any())).thenReturn(new WalletPostingResult(UUID.randomUUID(), false, List.of()));
        assertEquals(PayoutStatus.PAID, service.markPaidManually(payout.getPayoutId(), approval).getStatus());
        assertEquals(PayoutStatus.PAID, service.markPaidManually(payout.getPayoutId(), approval).getStatus());
        verify(wallet, times(1)).post(any());
        verify(audit).record(argThat(action -> action.getAction() == AdminActionType.PAYOUT_MANUAL_PROPOSED));
        verify(audit).record(argThat(action -> action.getAction() == AdminActionType.PAYOUT_PAID
                && ((java.util.Map<?, ?>) action.getAfterState()).get("confirmationMethod").equals("MANUAL")));
    }

    @Test void referenceUsedByAnotherPayoutCannotBeProposed() {
        when(rows.findByIdForUpdate(payout.getPayoutId())).thenReturn(Optional.of(payout));
        when(tokens.getCurrentUserId()).thenReturn(proposer);
        when(rows.existsOtherBankReference(payout.getPayoutId(), "bank-1")).thenReturn(true);
        assertEquals(ErrorCode.PAYOUT_REFERENCE_REUSED, assertThrows(AppException.class,
                () -> service.markPaidManually(payout.getPayoutId(), action(" bank-1 ", null))).getErrorCode());
        assertNull(payout.getManualConfirmationId());
        verifyNoInteractions(wallet, audit);
    }

    private PayoutActionRequest action(String reference, UUID confirmationId) {
        return PayoutActionRequest.builder().reason("Checked bank transfer receipt").externalReference(reference)
                .manualConfirmationId(confirmationId).build();
    }
}

package com.workgo.identity.service;

import com.workgo.identity.Exception.*;
import com.workgo.identity.dto.response.InternalProviderProfileResponse;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.admin.AdminAuditService;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.support.SimpleTransactionStatus;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProviderScoreReviewServiceTest {
    @Test void lostReplyPreventsRejectionAndApprovalReplaysOriginalDecision() {
        var reviews = mock(ProviderScoreReviewRepository.class);
        var reputation = mock(ProviderReputationSnapshotRepository.class);
        var profiles = mock(InternalProviderProfileRepository.class);
        var sanctions = mock(ProviderSanctionService.class);
        var trust = mock(TrustScoreRecoveryClient.class);
        var manager = mock(PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenAnswer(i -> new SimpleTransactionStatus());
        var service = new ProviderScoreReviewService(reviews, reputation, profiles, sanctions,
                mock(AdminAuditService.class), trust, new TransactionTemplate(manager));
        UUID provider = UUID.randomUUID(), user = UUID.randomUUID(), actor = UUID.randomUUID();
        var profile = mock(InternalProviderProfileResponse.class);
        when(profile.userId()).thenReturn(user);
        when(profiles.findById(provider)).thenReturn(Optional.of(profile));
        when(profiles.lockFinancialRestriction(user)).thenReturn(Optional.of(
                new InternalProviderProfileRepository.FinancialRestrictionSnapshot(provider, 1)));
        when(sanctions.actor()).thenReturn(actor);
        var snapshot = new ProviderReputationSnapshot(provider);
        snapshot.setSourceVersion(3);
        when(reputation.lockByProviderId(provider)).thenReturn(Optional.of(snapshot));
        when(reviews.saveAndFlush(any())).thenAnswer(i -> {
            ProviderScoreReview row = i.getArgument(0);
            assertEquals("RECOVERY_PENDING", row.getOutcome());
            when(reviews.findByProviderIdAndReputationVersion(provider, 3)).thenReturn(Optional.of(row));
            when(reviews.findById(row.getId())).thenReturn(Optional.of(new ProviderScoreReview(row.getId(),
                    provider, user, actor, 0, 3, "RECOVERY_APPROVED", "original", "ref", null)));
            return row;
        });
        when(trust.recoverLowScore(provider, 3, actor, "original"))
                .thenThrow(new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE))
                .thenReturn(new TrustScoreRecoveryClient.RecoveryReceipt(provider, 5, 4, "WG-POLICY-1.0"));
        var approve = new ProviderScoreReviewService.RecoveryDecision("APPROVE", 3L, "original");
        assertThrows(AppException.class, () -> service.decideRecovery(provider, approve));
        var order = inOrder(manager, trust);
        order.verify(manager).commit(any());
        order.verify(trust).recoverLowScore(provider, 3, actor, "original");
        var reject = new ProviderScoreReviewService.RecoveryDecision("REJECT", 3L, "no");
        assertEquals(ErrorCode.STALE_VERSION, assertThrows(AppException.class,
                () -> service.decideRecovery(provider, reject)).getErrorCode());
        snapshot.setSourceVersion(5);
        snapshot.setScore(8);
        assertEquals("RECOVERY_APPROVED", service.decideRecovery(provider, approve).outcome());
        assertEquals(8, snapshot.getScore());
        verify(reviews, times(1)).saveAndFlush(any());
        verify(reviews, never()).cancelRecovery(any());
    }
}

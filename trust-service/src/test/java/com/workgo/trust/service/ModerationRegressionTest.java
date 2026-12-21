package com.workgo.trust.service;

import com.workgo.trust.entity.*;
import com.workgo.trust.enumeration.*;
import com.workgo.trust.repository.*;
import com.workgo.trust.repository.client.*;
import com.workgo.trust.utils.TokenUtils;
import java.util.*;
import java.util.function.Supplier;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ModerationRegressionTest {
    @Mock ReportRepository reports;
    @Mock TrustAdminAuditRepository audit;
    @Mock TrustTransactions transactions;
    @Mock TrustOutbox outbox;
    @Mock JobClient jobs;
    @Mock CatalogClient catalog;
    @Mock TokenUtils token;
    @Mock TrustOutboxEventRepository events;
    @InjectMocks TrustAdminService service;
    final UUID id=UUID.randomUUID(), target=UUID.randomUUID(), actor=UUID.randomUUID(), author=UUID.randomUUID();
    @BeforeEach void runLocked() {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("admin",null,"ROLE_ADMIN"));
        when(transactions.locked(any(),any())).thenAnswer(call -> ((Supplier<?>)call.getArgument(1)).get());
    }
    @AfterEach void clear() { SecurityContextHolder.clearContext(); }
    Report report(ReportTargetType type) {
        lenient().when(jobs.moderationState(target)).thenReturn(new JobClient.InternalModerationResult(target,author,false,3));
        lenient().when(catalog.moderationState(target)).thenReturn(new CatalogClient.InternalModerationResult(target,author,false,3));
        var row=Report.builder().reportId(id).targetId(target).targetType(type).reporterId(UUID.randomUUID()).version(0L).build();
        when(reports.findById(id)).thenReturn(Optional.of(row));
        when(token.hasRole("ROLE_ADMIN")).thenReturn(true);
        when(token.getCurrentUserId()).thenReturn(actor);
        return row;
    }
    @Test void hidePersistsIntentBeforeAnyRemoteSideEffect() {
        var row=report(ReportTargetType.POST);
        lenient().when(jobs.moderateJob(any(),any())).thenReturn(new JobClient.InternalModerationResult(target,author,true,4));
        service.resolveReport(id,"HIDE",0,3L,"x".repeat(1000),List.of());
        verify(jobs,never()).moderateJob(any(),any());
        verify(outbox).add(eq("REPORT"),eq(id),eq("report.moderate"),any());
        assertEquals(ReportStatus.REVIEWING,row.getStatus());
        verify(outbox,never()).notifyWithContent(any(),any(),any(),any(),any(),any(),any());
    }
    @Test void warnNotifiesJobOwner() {
        report(ReportTargetType.POST);
        service.resolveReport(id,"WARN",0,"edit",List.of());
        verify(outbox).notifyWithContent(eq(author),isNull(),any(),any(),contains("edit"),eq("POST"),eq(target));
    }
    @Test void requestEditNotifiesProvider() {
        report(ReportTargetType.SERVICE);
        service.resolveReport(id,"REQUEST_EDIT",0,"edit",List.of());
        verify(outbox).notifyWithContent(isNull(),eq(author),any(),any(),contains("edit"),eq("SERVICE"),eq(target));
    }
    @Test void resolutionFitsColumnEvenWithFullReason() {
        var row=report(ReportTargetType.POST);
        service.resolveReport(id,"DISMISS",0,"x".repeat(1000),List.of());
        assertTrue(row.getResolutionNote().length()<=1000);
    }
    @Test void longRecoveryReasonFitsLedger() {
        var accounts=mock(ReputationAccountRepository.class);
        var ledger=mock(ReputationLedgerRepository.class);
        var projections=mock(ReputationProjectionService.class);
        when(accounts.findById(target)).thenReturn(Optional.of(new ReputationAccount(target)));
        when(projections.currentVersion(target)).thenReturn(1L,2L);
        new ReputationService(accounts,ledger,null,transactions,null,null,projections)
                .recoverLowScore(target,1,actor,"x".repeat(1000),5,2);
        var saved=ArgumentCaptor.forClass(ReputationLedgerEntry.class);
        verify(ledger).save(saved.capture());
        assertTrue(saved.getValue().getReason().length()<=1000);
    }
}

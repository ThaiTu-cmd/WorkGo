package com.workgo.order.service;

import com.workgo.order.dto.ApiResponse;
import com.workgo.order.dto.request.CancellationCreationRequest;
import com.workgo.order.dto.request.CancellationRespondRequest;
import com.workgo.order.dto.request.EscrowRefundRequest;
import com.workgo.order.dto.response.CancellationRequestResponse;
import com.workgo.order.dto.response.client.EscrowResponse;
import com.workgo.order.dto.response.client.ProviderProfileResponse;
import com.workgo.order.dto.response.client.TrustDisputeStatus;
import com.workgo.order.entity.*;
import com.workgo.order.enumeration.*;
import com.workgo.order.enumeration.client.EscrowStatus;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.mapper.CancellationRequestMapperImpl;
import com.workgo.order.reppository.*;
import com.workgo.order.reppository.client.CatalogClient;
import com.workgo.order.reppository.client.IdentityClient;
import com.workgo.order.reppository.client.OrderNotificationClient;
import com.workgo.order.reppository.client.PaymentClient;
import com.workgo.order.reppository.client.TrustClient;
import com.workgo.order.service.admin.OrderAdminAuditService;
import com.workgo.order.utils.TokenUtils;
import feign.FeignException;
import feign.Request;
import feign.RequestTemplate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CancellationServiceTest {

    static final Instant T0 = Instant.parse("2027-01-01T00:00:00Z");

    UUID orderId;
    UUID executionId;
    UUID clientId;
    UUID providerId;
    UUID providerUserId;
    Order order;
    Execution execution;
    DigitalExecution digital;
    OnsiteExecution onsite;
    CancellationRequest storedCancellation;
    Map<String, CancellationCommandReceipt> receipts;
    Map<UUID, OrderInputNotice> notices;
    List<OrderStatusHistory> history;
    AtomicReference<Instant> currentTime;
    Clock clock;

    OrderRepository orderRepo;
    ExecutionRepository executionRepo;
    DigitalExecutionRepository digitalRepo;
    OnsiteExecutionRepository onsiteRepo;
    DeliveryPackageRepository deliveryRepo;
    CancellationRequestRepository cancellationRepo;
    CancellationCommandReceiptRepository receiptRepo;
    OrderDisputeDecisionRepository decisionRepo;
    OrderInputNoticeRepository noticeRepo;
    OrderStatusHistoryRepository historyRepo;
    OrderCompletedOutboxRepository completedOutboxRepo;
    PaymentSyncService paymentSyncService;
    OrderStatusService orderStatusService;
    LatenessAssessmentService latenessService;
    CatalogClient catalogClient;
    TrustClient trustClient;
    TokenUtils tokenUtils;
    CancellationService service;

    @BeforeEach
    void setUp() {
        orderId = UUID.randomUUID();
        executionId = UUID.randomUUID();
        clientId = UUID.randomUUID();
        providerId = UUID.randomUUID();
        providerUserId = UUID.randomUUID();
        currentTime = new AtomicReference<>(T0);
        clock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return currentTime.get(); }
        };

        order = Order.builder()
                .orderId(orderId)
                .clientId(clientId)
                .providerId(providerId)
                .executionType(ExecutionType.DIGITAL)
                .orderStatus(OrderStatus.IN_PROGRESS)
                .paymentStatus(PaymentStatus.SUCCEEDED)
                .paymentMethod(OrderPaymentMethod.WALLET)
                .totalAmount(new BigDecimal("100000"))
                .startedAt(T0.minus(Duration.ofHours(2)))
                .build();
        execution = Execution.builder()
                .executionId(executionId)
                .order(order)
                .executionType(ExecutionType.DIGITAL)
                .build();
        digital = DigitalExecution.builder()
                .executionId(executionId)
                .execution(execution)
                .status(DigitalExecutionStatus.WORKING)
                .build();
        onsite = OnsiteExecution.builder()
                .executionId(executionId)
                .execution(execution)
                .status(OnsiteExecutionStatus.IN_SERVICE)
                .build();
        storedCancellation = null;
        receipts = new HashMap<>();
        notices = new HashMap<>();
        history = new ArrayList<>();

        orderRepo = mock(OrderRepository.class);
        executionRepo = mock(ExecutionRepository.class);
        digitalRepo = mock(DigitalExecutionRepository.class);
        onsiteRepo = mock(OnsiteExecutionRepository.class);
        deliveryRepo = mock(DeliveryPackageRepository.class);
        cancellationRepo = mock(CancellationRequestRepository.class);
        receiptRepo = mock(CancellationCommandReceiptRepository.class);
        decisionRepo = mock(OrderDisputeDecisionRepository.class);
        noticeRepo = mock(OrderInputNoticeRepository.class);
        historyRepo = mock(OrderStatusHistoryRepository.class);
        completedOutboxRepo = mock(OrderCompletedOutboxRepository.class);
        paymentSyncService = mock(PaymentSyncService.class);
        latenessService = mock(LatenessAssessmentService.class);
        catalogClient = mock(CatalogClient.class);
        trustClient = mock(TrustClient.class);
        tokenUtils = mock(TokenUtils.class);

        when(orderRepo.findByIdForUpdate(orderId)).thenAnswer(inv -> Optional.of(order));
        when(orderRepo.findById(orderId)).thenAnswer(inv -> Optional.of(order));
        when(orderRepo.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(executionRepo.findByOrder_OrderId(orderId)).thenReturn(Optional.of(execution));
        when(digitalRepo.findByExecution_ExecutionId(executionId)).thenReturn(Optional.of(digital));
        when(onsiteRepo.findByExecution_ExecutionId(executionId)).thenReturn(Optional.of(onsite));
        when(deliveryRepo.countByExecution_ExecutionId(executionId)).thenReturn(0L);
        when(cancellationRepo.findByOrder_OrderId(orderId)).thenAnswer(inv -> Optional.ofNullable(storedCancellation));
        when(cancellationRepo.save(any(CancellationRequest.class))).thenAnswer(inv -> {
            CancellationRequest c = inv.getArgument(0);
            if (c.getCancellationRequestId() == null) {
                c.setCancellationRequestId(UUID.randomUUID());
            }
            storedCancellation = c;
            return c;
        });
        when(receiptRepo.findByOrderIdAndActorIdAndIdempotencyKey(any(), any(), any()))
                .thenAnswer(inv -> Optional.ofNullable(receipts.get(
                        inv.getArgument(0) + "|" + inv.getArgument(1) + "|" + inv.getArgument(2))));
        when(receiptRepo.save(any(CancellationCommandReceipt.class))).thenAnswer(inv -> {
            CancellationCommandReceipt r = inv.getArgument(0);
            if (r.getReceiptId() == null) r.setReceiptId(UUID.randomUUID());
            receipts.put(r.getOrderId() + "|" + r.getActorId() + "|" + r.getIdempotencyKey(), r);
            return r;
        });
        when(decisionRepo.findByOrderId(orderId)).thenReturn(Optional.empty());
        when(noticeRepo.findById(any(UUID.class))).thenAnswer(inv -> Optional.ofNullable(notices.get(inv.getArgument(0))));
        when(noticeRepo.findFirstByOrderIdAndRecipientIdAndTypeAndCancellationAttemptIdAndObsoleteFalseOrderByNextAttemptAtAsc(
                any(), any(), any(), any()))
                .thenAnswer(inv -> {
                    UUID oId = inv.getArgument(0);
                    UUID rId = inv.getArgument(1);
                    String type = inv.getArgument(2);
                    UUID aId = inv.getArgument(3);
                    return notices.values().stream()
                            .filter(n -> !n.isObsolete()
                                    && Objects.equals(oId, n.getOrderId())
                                    && Objects.equals(rId, n.getRecipientId())
                                    && Objects.equals(type, n.getType())
                                    && Objects.equals(aId, n.getCancellationAttemptId()))
                            .min(Comparator.comparing(OrderInputNotice::getNextAttemptAt));
                });
        when(noticeRepo.lock(any(UUID.class))).thenAnswer(inv -> Optional.ofNullable(notices.get(inv.getArgument(0))));
        when(noticeRepo.save(any(OrderInputNotice.class))).thenAnswer(inv -> {
            OrderInputNotice n = inv.getArgument(0);
            notices.put(n.getId(), n);
            return n;
        });
        when(historyRepo.save(any(OrderStatusHistory.class))).thenAnswer(inv -> {
            OrderStatusHistory h = inv.getArgument(0);
            history.add(h);
            return h;
        });
        when(trustClient.disputeStatus(orderId)).thenReturn(new TrustDisputeStatus(orderId, false, null, null));
        when(latenessService.assessLate(orderId)).thenReturn(lateAssessment(0));

        orderStatusService = new OrderStatusService(
                historyRepo, orderRepo, paymentSyncService, completedOutboxRepo, cancellationRepo,
                mock(OrderSnapshotRepository.class), mock(RewardCommitOutboxRepository.class));
        service = new CancellationService(
                orderRepo,
                executionRepo,
                digitalRepo,
                onsiteRepo,
                deliveryRepo,
                cancellationRepo,
                receiptRepo,
                decisionRepo,
                noticeRepo,
                orderStatusService,
                latenessService,
                new CancellationRequestMapperImpl(),
                catalogClient,
                trustClient,
                tokenUtils,
                clock
        );
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.initSynchronization();
        }
        actAsClient();
    }

    @AfterEach
    void tearDown() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private void actAsClient() {
        doReturn(clientId).when(tokenUtils).getCurrentUserId();
        doReturn(null).when(tokenUtils).getCurrentProviderIdOrNull();
        doThrow(new AppException(ErrorCode.FORBIDDEN)).when(tokenUtils).getCurrentProviderId();
    }

    private void actAsProvider() {
        doReturn(providerUserId).when(tokenUtils).getCurrentUserId();
        doReturn(providerId).when(tokenUtils).getCurrentProviderIdOrNull();
        doReturn(providerId).when(tokenUtils).getCurrentProviderId();
    }

    private LatenessAssessmentService.LatenessAssessment lateAssessment(long lateSeconds) {
        return new LatenessAssessmentService.LatenessAssessment(
                orderId, ExecutionType.DIGITAL, true, lateSeconds > 0,
                T0.minusSeconds(lateSeconds), currentTime.get(),
                lateSeconds, lateSeconds / 3600L, 0, 0, 0,
                false, null, null, null, null, null,
                false, null, null, null, false, false, null, null,
                false, 0,
                new LatenessAssessmentService.ConclusionView(false, null, null, null, 0, "PROJECTED"),
                new LatenessAssessmentService.FinancialView(OrderPaymentMethod.WALLET, PaymentStatus.SUCCEEDED, order.getTotalAmount(), false)
        );
    }

    private CancellationCreationRequest req(String reason, String note) {
        return CancellationCreationRequest.builder().reasonCode(reason).note(note).build();
    }

    @Test
    void clientRequestsAndProviderAgreesCancelsWithFullRefund() {
        CancellationRequestResponse created = service.cancel(orderId, req("CHANGED_MIND", "Need to stop work now"), "key-c-1");
        assertEquals(CancellationStatus.PENDING, created.getStatus());
        assertEquals(1, created.getRequestVersion());
        assertNotNull(created.getAttemptId());
        assertEquals(T0.plus(Duration.ofHours(48)), created.getExpiresAt());
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());

        actAsProvider();
        CancellationRequestResponse accepted = service.respond(orderId,
                CancellationRespondRequest.builder().accept(true).expectedAttemptId(created.getAttemptId()).build());
        assertEquals(CancellationStatus.ACCEPTED, accepted.getStatus());
        assertEquals(100, accepted.getRefundPercent());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
        assertEquals(DigitalExecutionStatus.CANCELLED, digital.getStatus());
        assertEquals(1, history.size());
    }

    @Test
    void providerRequestsAndClientAgreesCancelsWithFullRefund() {
        actAsProvider();
        CancellationRequestResponse created = service.cancel(orderId, req("OVERLOADED", "Cannot complete on schedule"), "key-p-1");
        assertEquals(CancellationStatus.PENDING, created.getStatus());

        actAsClient();
        CancellationRequestResponse accepted = service.respond(orderId,
                CancellationRespondRequest.builder().accept(true).expectedAttemptId(created.getAttemptId()).build());
        assertEquals(CancellationStatus.ACCEPTED, accepted.getStatus());
        assertEquals(100, accepted.getRefundPercent());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
    }

    @Test
    void bothSidesSubmitFreshCancelRequestsCancelsExactlyOnce() {
        CancellationRequestResponse first = service.cancel(orderId, req("LATE", "Waiting too long for reply"), "key-c-fresh");
        assertEquals(CancellationStatus.PENDING, first.getStatus());

        actAsProvider();
        CancellationRequestResponse second = service.cancel(orderId, req("OUT_OF_SCOPE", "Agree to stop order"), "key-p-fresh");
        assertEquals(CancellationStatus.ACCEPTED, second.getStatus());
        assertEquals(100, second.getRefundPercent());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
        assertEquals(1, history.size());

        // Replaying the provider's key returns the original ACCEPTED snapshot without transitioning again.
        CancellationRequestResponse replay = service.cancel(orderId, req("OUT_OF_SCOPE", "Agree to stop order"), "key-p-fresh");
        assertEquals(CancellationStatus.ACCEPTED, replay.getStatus());
        assertEquals(1, history.size());
    }

    @Test
    void lostAckRetryDoesNotConfirmCounterpartsNewRequest() {
        // 1. Client sends K1, backend saves PENDING (v1), response ACK is lost.
        CancellationRequestResponse c1 = service.cancel(orderId, req("CHANGED_MIND", "Initial client cancel request"), "client-k1");
        assertEquals(CancellationStatus.PENDING, c1.getStatus());
        assertEquals(1, c1.getRequestVersion());

        // 2. Provider declines v1 and opens a brand-new cancellation v2.
        actAsProvider();
        service.respond(orderId, CancellationRespondRequest.builder().accept(false).expectedAttemptId(c1.getAttemptId()).build());
        assertEquals(CancellationStatus.REJECTED, storedCancellation.getStatus());

        CancellationRequestResponse p2 = service.cancel(orderId, req("MISSING_INFO", "Provider new cancel request"), "provider-k2");
        assertEquals(CancellationStatus.PENDING, p2.getStatus());
        assertEquals(2, p2.getRequestVersion());
        assertNotEquals(c1.getAttemptId(), p2.getAttemptId());

        // 3. Client retries K1 after losing the original response: MUST replay v1 PENDING, NOT cancel v2!
        actAsClient();
        CancellationRequestResponse replayed = service.cancel(orderId, req("CHANGED_MIND", "Initial client cancel request"), "client-k1");
        assertEquals(CancellationStatus.PENDING, replayed.getStatus());
        assertEquals(c1.getAttemptId(), replayed.getAttemptId());
        assertEquals(1, replayed.getRequestVersion());
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
        assertEquals(CancellationStatus.PENDING, storedCancellation.getStatus());
        assertEquals(RoleName.PROVIDER, storedCancellation.getRequestedByRole());
        assertEquals(p2.getAttemptId(), storedCancellation.getAttemptId());
    }

    @Test
    void lostAckRetryAcross24hLateThresholdReplaysOriginalPending() {
        when(latenessService.assessLate(orderId)).thenReturn(lateAssessment(24 * 3600L - 60));
        CancellationRequestResponse first = service.cancel(orderId, req("LATE", "Late nearly 24 hours now"), "client-late-k1");
        assertEquals(CancellationStatus.PENDING, first.getStatus());

        // Order crosses the 24h late threshold; retry with same key must NOT auto-approve.
        currentTime.set(T0.plus(Duration.ofMinutes(2)));
        when(latenessService.assessLate(orderId)).thenReturn(lateAssessment(24 * 3600L + 60));

        CancellationRequestResponse retry = service.cancel(orderId, req("LATE", "Late nearly 24 hours now"), "client-late-k1");
        assertEquals(CancellationStatus.PENDING, retry.getStatus());
        assertEquals(first.getAttemptId(), retry.getAttemptId());
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());

        // A brand-new direct-cancel request with a fresh key IS allowed to auto-approve.
        CancellationRequestResponse direct = service.cancel(orderId, req("LATE", "Late over 24 hours now"), "client-late-k2");
        assertEquals(CancellationStatus.AUTO_APPROVED, direct.getStatus());
        assertNull(direct.getExpiresAt());
        assertEquals(100, direct.getRefundPercent());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
    }

    @Test
    void idempotencyKeyConflictAndValidationAreEnforced() {
        service.cancel(orderId, req("CHANGED_MIND", "Reason one long enough"), "dup-key");

        AppException conflict = assertThrows(AppException.class,
                () -> service.cancel(orderId, req("LATE", "Different reason payload"), "dup-key"));
        assertEquals(ErrorCode.ORDER_CANCELLATION_KEY_CONFLICT, conflict.getErrorCode());

        AppException invalid = assertThrows(AppException.class,
                () -> service.cancel(orderId, req("CHANGED_MIND", "Bad key test payload"), "bad key with spaces"));
        assertEquals(ErrorCode.ORDER_CANCELLATION_KEY_INVALID, invalid.getErrorCode());
    }

    @Test
    void fixed48hTimeoutCancelsEvenWithoutReminderAckOrLateAck() {
        CancellationRequestResponse created = service.cancel(orderId, req("NO_CONTACT", "Cannot reach provider at all"), "timeout-k1");
        Instant deadline = created.getExpiresAt();
        assertEquals(T0.plus(Duration.ofHours(48)), deadline);

        // At T+24h, reminder is enqueued (still unacknowledged because communication-service is down).
        currentTime.set(T0.plus(Duration.ofHours(24)));
        service.expireIfDue(orderId);
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
        assertTrue(notices.values().stream().anyMatch(n -> "ORDER_CANCEL_REMINDER".equals(n.getType()) && n.getAcknowledgedAt() == null));

        // At T+48h, even though reminder has NO ACK, order auto-cancels!
        currentTime.set(deadline);
        service.expireIfDue(orderId);
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
        assertEquals(CancellationStatus.AUTO_APPROVED, storedCancellation.getStatus());
        assertEquals(100, storedCancellation.getRefundPercent());
        assertEquals(deadline, storedCancellation.getExpiresAt());
        assertEquals(2, notices.values().stream().filter(n -> "ORDER_CANCEL_EXPIRED".equals(n.getType())).count());
    }

    @Test
    void lateReminderAckDoesNotExtendDeadline() {
        CancellationRequestResponse created = service.cancel(orderId, req("NO_CONTACT", "Provider silent on messages"), "late-ack-k1");
        // Reminder arrives late at T+60h; must still expire immediately instead of extending to T+84h.
        OrderInputNotice lateReminder = OrderInputNotice.builder()
                .id(UUID.randomUUID())
                .orderId(orderId)
                .recipientId(providerId)
                .type("ORDER_CANCEL_REMINDER")
                .cancellationAttemptId(created.getAttemptId())
                .nextAttemptAt(T0.plus(Duration.ofHours(24)))
                .acknowledgedAt(T0.plus(Duration.ofHours(60)))
                .build();
        notices.put(lateReminder.getId(), lateReminder);

        currentTime.set(T0.plus(Duration.ofHours(60)));
        service.expireIfDue(orderId);
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
        assertEquals(CancellationStatus.AUTO_APPROVED, storedCancellation.getStatus());
        assertEquals(T0.plus(Duration.ofHours(48)), storedCancellation.getExpiresAt());
    }

    @Test
    void respondBeforeExpiresAtSucceedsAndAtOrAfterExpiresAtIsRejected() {
        CancellationRequestResponse created = service.cancel(orderId, req("CHANGED_MIND", "Test boundary timing"), "boundary-k1");
        Instant deadline = created.getExpiresAt();

        // At deadline: reject must fail so it cannot override auto-cancellation.
        currentTime.set(deadline);
        actAsProvider();
        AppException lateReject = assertThrows(AppException.class,
                () -> service.respond(orderId, CancellationRespondRequest.builder().accept(false).build()));
        assertEquals(ErrorCode.ORDER_CANCELLATION_NOT_PENDING, lateReject.getErrorCode());

        AppException lateAccept = assertThrows(AppException.class,
                () -> service.respond(orderId, CancellationRespondRequest.builder().accept(true).build()));
        assertEquals(ErrorCode.ORDER_CANCELLATION_NOT_PENDING, lateAccept.getErrorCode());

        // Timeout job wins once deadline passed.
        service.expireIfDue(orderId);
        assertEquals(CancellationStatus.AUTO_APPROVED, storedCancellation.getStatus());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());

        // Re-test right before deadline: reject wins and timeout job becomes a no-op.
        setUp();
        CancellationRequestResponse c2 = service.cancel(orderId, req("CHANGED_MIND", "Test just before expiry"), "boundary-k2");
        currentTime.set(c2.getExpiresAt().minusSeconds(1));
        actAsProvider();
        CancellationRequestResponse rejected = service.respond(orderId, CancellationRespondRequest.builder().accept(false).build());
        assertEquals(CancellationStatus.REJECTED, rejected.getStatus());
        currentTime.set(c2.getExpiresAt().plusSeconds(10));
        service.expireIfDue(orderId);
        assertEquals(CancellationStatus.REJECTED, storedCancellation.getStatus());
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
    }

    @Test
    void activeDisputeAndTrustUnavailableBlockCancellation() {
        when(trustClient.disputeStatus(orderId)).thenReturn(new TrustDisputeStatus(orderId, true, UUID.randomUUID(), "OPEN"));
        CancellationRequestResponse created = service.cancel(orderId, req("QUALITY", "Dispute exists right now"), "disp-k1");
        assertEquals(CancellationStatus.PENDING, created.getStatus());

        actAsProvider();
        AppException activeAccept = assertThrows(AppException.class,
                () -> service.respond(orderId, CancellationRespondRequest.builder().accept(true).build()));
        assertEquals(ErrorCode.ORDER_CANCEL_DISPUTE_ACTIVE, activeAccept.getErrorCode());

        currentTime.set(T0.plus(Duration.ofHours(49)));
        service.expireIfDue(orderId);
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
        assertEquals(CancellationStatus.PENDING, storedCancellation.getStatus());
        assertEquals(currentTime.get().plus(Duration.ofHours(24)), storedCancellation.getExpiresAt());

        when(trustClient.disputeStatus(orderId)).thenThrow(new RuntimeException("trust down"));
        AppException trustDown = assertThrows(AppException.class,
                () -> service.respond(orderId, CancellationRespondRequest.builder().accept(true).build()));
        assertEquals(ErrorCode.TRUST_SERVICE_UNAVAILABLE, trustDown.getErrorCode());
        currentTime.set(storedCancellation.getExpiresAt().plusSeconds(10));
        assertThrows(AppException.class, () -> service.expireIfDue(orderId));
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
    }

    @Test
    void deliveredAndRevisedOrdersWithDeliveryHistoryCannotBeCancelled() {
        order.setOrderStatus(OrderStatus.DELIVERED);
        order.setDeliveredAt(T0);
        AppException deliveredEx = assertThrows(AppException.class,
                () -> service.cancel(orderId, req("CHANGED_MIND", "Already delivered order"), "del-k1"));
        assertEquals(ErrorCode.ORDER_CANCEL_NOT_ALLOWED, deliveredEx.getErrorCode());

        // Revision moves DELIVERED -> IN_PROGRESS while deliveredAt stays set.
        order.setOrderStatus(OrderStatus.IN_PROGRESS);
        when(latenessService.assessLate(orderId)).thenReturn(lateAssessment(48 * 3600L));
        AppException revisionEx = assertThrows(AppException.class,
                () -> service.cancel(orderId, req("LATE", "Trying to cancel during revision"), "rev-k1"));
        assertEquals(ErrorCode.ORDER_CANCEL_NOT_ALLOWED, revisionEx.getErrorCode());

        // Even if deliveredAt is null, an existing DeliveryPackage blocks cancellation.
        order.setDeliveredAt(null);
        when(deliveryRepo.countByExecution_ExecutionId(executionId)).thenReturn(1L);
        AppException pkgEx = assertThrows(AppException.class,
                () -> service.cancel(orderId, req("CHANGED_MIND", "Has delivery package already"), "pkg-k1"));
        assertEquals(ErrorCode.ORDER_CANCEL_NOT_ALLOWED, pkgEx.getErrorCode());

        // A stale PENDING cancellation on a revised order is closed without cancelling the order.
        storedCancellation = CancellationRequest.builder()
                .cancellationRequestId(UUID.randomUUID())
                .order(order)
                .requestedBy(clientId)
                .requestedByRole(RoleName.CLIENT)
                .status(CancellationStatus.PENDING)
                .attemptId(UUID.randomUUID())
                .expiresAt(T0.minusSeconds(1))
                .build();
        service.expireIfDue(orderId);
        assertEquals(OrderStatus.IN_PROGRESS, order.getOrderStatus());
        assertEquals(CancellationStatus.REJECTED, storedCancellation.getStatus());
        assertNull(storedCancellation.getRespondedBy());
        assertNull(storedCancellation.getExpiresAt());
    }

    @Test
    void deliveringOrderClosesPendingCancellationAndLegacyAgreedCancellationCanConfirm() {
        CancellationRequestResponse created = service.cancel(orderId, req("CHANGED_MIND", "Pending before delivery"), "pre-del-k1");
        assertEquals(CancellationStatus.PENDING, created.getStatus());

        orderStatusService.transition(order, OrderStatus.DELIVERED, providerId, RoleName.PROVIDER);
        assertEquals(OrderStatus.DELIVERED, order.getOrderStatus());
        assertEquals(CancellationStatus.REJECTED, storedCancellation.getStatus());
        assertNull(storedCancellation.getRespondedBy());
        assertNull(storedCancellation.getExpiresAt());

        // Legacy AWAITING_ADMIN_DECISION with counterpartAgreed=true can still be confirmed on DELIVERED.
        storedCancellation.setStatus(CancellationStatus.AWAITING_ADMIN_DECISION);
        storedCancellation.setCounterpartAgreed(true);
        CancellationRequestResponse confirmed = service.respond(orderId,
                CancellationRespondRequest.builder().accept(true).build());
        assertEquals(CancellationStatus.ACCEPTED, confirmed.getStatus());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
    }

    @Test
    void onsiteCashOrderCancelsWithZeroRefundAndAuthorizationGuardsHold() {
        order.setExecutionType(ExecutionType.ONSITE);
        order.setPaymentMethod(OrderPaymentMethod.CASH);
        order.setPaymentStatus(PaymentStatus.CASH_ON_SITE);

        // Non-participant is rejected.
        UUID stranger = UUID.randomUUID();
        when(tokenUtils.getCurrentUserId()).thenReturn(stranger);
        when(tokenUtils.getCurrentProviderIdOrNull()).thenReturn(null);
        assertEquals(ErrorCode.ORDER_NOT_FOUND,
                assertThrows(AppException.class, () -> service.cancel(orderId, req("CHANGED_MIND", "Stranger cancel"), "str-k1")).getErrorCode());

        // Client submits, self-respond rejected, provider accepts -> 0% refund.
        actAsClient();
        CancellationRequestResponse created = service.cancel(orderId, req("CHANGED_MIND", "Cash onsite cancel test"), "cash-k1");
        assertEquals(ErrorCode.ORDER_CANCELLATION_SELF_RESPOND,
                assertThrows(AppException.class, () -> service.respond(orderId, CancellationRespondRequest.builder().accept(true).build())).getErrorCode());

        actAsProvider();
        assertEquals(ErrorCode.ORDER_CANCELLATION_NOT_PENDING,
                assertThrows(AppException.class, () -> service.respond(orderId,
                        CancellationRespondRequest.builder().accept(true).expectedAttemptId(UUID.randomUUID()).build())).getErrorCode());

        CancellationRequestResponse accepted = service.respond(orderId,
                CancellationRespondRequest.builder().accept(true).expectedAttemptId(created.getAttemptId()).build());
        assertEquals(CancellationStatus.ACCEPTED, accepted.getStatus());
        assertEquals(0, accepted.getRefundPercent());
        assertEquals(OrderStatus.CANCELLED, order.getOrderStatus());
        assertEquals(OnsiteExecutionStatus.CANCELLED, onsite.getStatus());
    }

    @Test
    void paymentSyncRefundRetriesSafelyWithoutDoubleRefund() {
        PaymentClient paymentClient = mock(PaymentClient.class);
        TrustDisputeGuard guard = mock(TrustDisputeGuard.class);
        when(guard.permitsPaymentSync(orderId)).thenReturn(true);
        PaymentSyncService sync = new PaymentSyncService(
                orderRepo, mock(OrderSnapshotRepository.class), paymentClient, guard, onsiteRepo);

        order.setOrderStatus(OrderStatus.CANCELLED);
        order.setPaymentStatus(PaymentStatus.SUCCEEDED);

        Request request = Request.create(Request.HttpMethod.POST, "/internal/escrows/refund", Map.of(), null, StandardCharsets.UTF_8, new RequestTemplate());
        when(paymentClient.refund(any(EscrowRefundRequest.class)))
                .thenThrow(new FeignException.ServiceUnavailable("payment down", request, null, Map.of()))
                .thenReturn(EscrowResponse.builder()
                        .orderId(orderId)
                        .status(EscrowStatus.REFUNDED)
                        .currency("VND")
                        .heldAmount(order.getTotalAmount())
                        .build());

        sync.refund(orderId);
        assertEquals(PaymentStatus.SUCCEEDED, order.getPaymentStatus());

        sync.refund(orderId);
        assertEquals(PaymentStatus.REFUNDED, order.getPaymentStatus());

        // Third run sees REFUNDED and skips payment call entirely.
        sync.refund(orderId);
        verify(paymentClient, times(2)).refund(any(EscrowRefundRequest.class));
    }

    @Test
    void deadlineNoticeServiceResumesLegacyCustomCaseIdOnlyWithoutRealDisputeDecision() {
        UUID legacyCaseId = UUID.randomUUID();
        UUID unrelatedDisputeId = UUID.randomUUID();
        order.setOrderStatus(OrderStatus.DELIVERED);
        storedCancellation = CancellationRequest.builder()
                .cancellationRequestId(UUID.randomUUID())
                .order(order)
                .status(CancellationStatus.REJECTED)
                .caseId(legacyCaseId)
                .decisionId(null)
                .build();

        OrderTimerState timer = new OrderTimerState();
        timer.setOrderId(orderId);
        timer.getPauses().put("DISPUTE:" + legacyCaseId, T0);
        timer.getPauses().put("DISPUTE:" + unrelatedDisputeId, T0);

        OrderTimerStateRepository timerRepo = mock(OrderTimerStateRepository.class);
        when(timerRepo.findById(orderId)).thenReturn(Optional.of(timer));
        DeadlinePolicyService policy = mock(DeadlinePolicyService.class);
        DeliveryReadinessService readiness = mock(DeliveryReadinessService.class);
        when(readiness.ready(order, execution)).thenReturn(true);
        TrustDisputeGuard guard = mock(TrustDisputeGuard.class);
        when(guard.permitsPaymentSync(orderId)).thenReturn(true);

        DeadlineNoticeService noticeService = new DeadlineNoticeService(
                orderRepo, timerRepo, mock(OrderTimerNoticeRepository.class),
                mock(OrderNotificationClient.class), policy, executionRepo, readiness,
                guard, cancellationRepo, decisionRepo, clock);

        noticeService.assess(orderId);
        verify(policy).resume(eq(orderId), eq("DISPUTE"), eq(legacyCaseId), any(UUID.class), eq(false));
        verify(policy, never()).resume(eq(orderId), eq("DISPUTE"), eq(unrelatedDisputeId), any(UUID.class), anyBoolean());

        // When a dispute decision exists, legacy caseId must NOT be auto-resumed.
        clearInvocations(policy);
        when(decisionRepo.findByOrderId(orderId)).thenReturn(Optional.of(mock(OrderDisputeDecision.class)));
        noticeService.assess(orderId);
        verify(policy, never()).resume(eq(orderId), eq("DISPUTE"), eq(legacyCaseId), any(UUID.class), anyBoolean());
    }

    @Test
    void obsoleteCancelNoticesAreSkippedAndValidOnesAreDelivered() {
        OrderNotificationClient notifClient = mock(OrderNotificationClient.class);
        IdentityClient identityClient = mock(IdentityClient.class);
        when(identityClient.getProviderProfile(providerId))
                .thenReturn(ProviderProfileResponse.builder().providerProfileId(providerId).userId(providerUserId).build());
        OrderInputSupportService support = new OrderInputSupportService(
                orderRepo, mock(OrderInputChecklistRepository.class), noticeRepo, notifClient,
                executionRepo, service, identityClient, mock(OrderAdminAuditService.class),
                mock(TransactionTemplate.class), clock);

        CancellationRequestResponse created = service.cancel(orderId, req("CHANGED_MIND", "Test notice lifecycle"), "notice-k1");
        OrderInputNotice reqNotice = notices.values().stream()
                .filter(n -> "ORDER_CANCEL_REQUESTED".equals(n.getType())).findFirst().orElseThrow();
        when(notifClient.send(any())).thenReturn(ApiResponse.<OrderNotificationClient.Ack>builder()
                .code(1000)
                .result(new OrderNotificationClient.Ack(
                        reqNotice.getId(), providerUserId, "ORDER_CANCEL_REQUESTED", "ORDER", orderId))
                .build());

        // Valid while PENDING and before expiresAt -> sent and acknowledged.
        support.deliver(reqNotice.getId());
        assertNotNull(reqNotice.getAcknowledgedAt());
        assertFalse(reqNotice.isObsolete());

        // Enqueue reminder, then provider rejects -> reminder must be marked obsolete and NOT sent.
        currentTime.set(T0.plus(Duration.ofHours(24)));
        service.expireIfDue(orderId);
        OrderInputNotice reminder = notices.values().stream()
                .filter(n -> "ORDER_CANCEL_REMINDER".equals(n.getType())).findFirst().orElseThrow();
        actAsProvider();
        service.respond(orderId, CancellationRespondRequest.builder().accept(false).expectedAttemptId(created.getAttemptId()).build());

        clearInvocations(notifClient);
        support.deliver(reminder.getId());
        assertTrue(reminder.isObsolete());
        assertNull(reminder.getAcknowledgedAt());
        verifyNoInteractions(notifClient);

        // Stale ORDER_CANCEL_EXPIRED notice referencing wrong attempt is also skipped.
        OrderInputNotice staleExpired = OrderInputNotice.builder()
                .id(UUID.randomUUID())
                .orderId(orderId)
                .recipientId(clientId)
                .type("ORDER_CANCEL_EXPIRED")
                .cancellationAttemptId(UUID.randomUUID())
                .nextAttemptAt(currentTime.get())
                .build();
        notices.put(staleExpired.getId(), staleExpired);
        support.deliver(staleExpired.getId());
        assertTrue(staleExpired.isObsolete());
        verifyNoInteractions(notifClient);
    }

    @Test
    void cancellationTimeoutJobReusesServiceConstants() {
        when(cancellationRepo.findDueOrderIds(eq(CancellationStatus.PENDING),
                eq(CancellationService.CANCELLABLE),
                eq(T0.plus(CancellationService.REMINDER_BEFORE)),
                isNull(),
                eq(PageRequest.of(0, 100))))
                .thenReturn(List.of());
        CancellationTimeoutJob job = new CancellationTimeoutJob(cancellationRepo, service, clock);
        job.run();
        verify(cancellationRepo).findDueOrderIds(
                CancellationStatus.PENDING,
                CancellationService.CANCELLABLE,
                T0.plus(CancellationService.REMINDER_BEFORE),
                null,
                PageRequest.of(0, 100));
    }

    @Test
    void legacyBackfilledReminderIsReusedWithoutSendingDuplicate() {
        CancellationRequestResponse created = service.cancel(orderId, req("NO_CONTACT", "Testing legacy reminder dedup"), "dedup-k1");
        // Simulate a reminder inserted before upgrade with a legacy timestamp-based UUID, then backfilled by migration 005.
        UUID legacyId = UUID.nameUUIDFromBytes((orderId + ":" + T0.getEpochSecond() + ":ORDER_CANCEL_REMINDER:" + providerId)
                .getBytes(StandardCharsets.UTF_8));
        OrderInputNotice legacyReminder = OrderInputNotice.builder()
                .id(legacyId)
                .orderId(orderId)
                .recipientId(providerId)
                .type("ORDER_CANCEL_REMINDER")
                .cancellationAttemptId(created.getAttemptId())
                .nextAttemptAt(T0.plus(Duration.ofHours(24)))
                .acknowledgedAt(T0.plus(Duration.ofHours(24)))
                .build();
        notices.put(legacyId, legacyReminder);

        currentTime.set(T0.plus(Duration.ofHours(25)));
        service.expireIfDue(orderId);

        long reminderCount = notices.values().stream()
                .filter(n -> "ORDER_CANCEL_REMINDER".equals(n.getType()))
                .count();
        assertEquals(1L, reminderCount);
        assertTrue(notices.containsKey(legacyId));
    }

    @Test
    void legacyNoticeWithNullAttemptIdIsMarkedObsoleteAndSkipped() {
        OrderNotificationClient notifClient = mock(OrderNotificationClient.class);
        IdentityClient identityClient = mock(IdentityClient.class);
        OrderInputSupportService support = new OrderInputSupportService(
                orderRepo, mock(OrderInputChecklistRepository.class), noticeRepo, notifClient,
                executionRepo, service, identityClient, mock(OrderAdminAuditService.class),
                mock(TransactionTemplate.class), clock);

        service.cancel(orderId, req("CHANGED_MIND", "Testing unbound legacy notice"), "unbound-k1");
        OrderInputNotice legacyUnbound = OrderInputNotice.builder()
                .id(UUID.randomUUID())
                .orderId(orderId)
                .recipientId(providerId)
                .type("ORDER_CANCEL_REMINDER")
                .cancellationAttemptId(null)
                .nextAttemptAt(T0)
                .build();
        notices.put(legacyUnbound.getId(), legacyUnbound);

        support.deliver(legacyUnbound.getId());
        assertTrue(legacyUnbound.isObsolete());
        verifyNoInteractions(notifClient);
    }

    @Test
    void delayedReminderAndRequestedNoticesIncludeActualExpiresAt() {
        OrderNotificationClient notifClient = mock(OrderNotificationClient.class);
        IdentityClient identityClient = mock(IdentityClient.class);
        when(identityClient.getProviderProfile(providerId))
                .thenReturn(ProviderProfileResponse.builder().providerProfileId(providerId).userId(providerUserId).build());
        OrderInputSupportService support = new OrderInputSupportService(
                orderRepo, mock(OrderInputChecklistRepository.class), noticeRepo, notifClient,
                executionRepo, service, identityClient, mock(OrderAdminAuditService.class),
                mock(TransactionTemplate.class), clock);

        List<OrderNotificationClient.Notice> sent = new ArrayList<>();
        when(notifClient.send(any())).thenAnswer(inv -> {
            OrderNotificationClient.Notice n = inv.getArgument(0);
            sent.add(n);
            return ApiResponse.<OrderNotificationClient.Ack>builder()
                    .code(1000)
                    .result(new OrderNotificationClient.Ack(UUID.fromString(n.eventId()), n.recipientId(), n.type(), "ORDER", orderId))
                    .build();
        });

        CancellationRequestResponse created = service.cancel(orderId, req("NO_CONTACT", "Testing delayed notice copy"), "delayed-copy-k1");
        assertEquals(T0.plus(Duration.ofHours(48)), created.getExpiresAt());

        // Deliver ORDER_CANCEL_REQUESTED late at T+10h.
        currentTime.set(T0.plus(Duration.ofHours(10)));
        OrderInputNotice requested = notices.values().stream()
                .filter(n -> "ORDER_CANCEL_REQUESTED".equals(n.getType())).findFirst().orElseThrow();
        support.deliver(requested.getId());

        // Enqueue reminder at T+24h and deliver it late at T+47h (only 1 hour left).
        currentTime.set(T0.plus(Duration.ofHours(24)));
        service.expireIfDue(orderId);
        OrderInputNotice reminder = notices.values().stream()
                .filter(n -> "ORDER_CANCEL_REMINDER".equals(n.getType())).findFirst().orElseThrow();
        currentTime.set(T0.plus(Duration.ofHours(47)));
        support.deliver(reminder.getId());

        assertEquals(2, sent.size());
        assertTrue(sent.get(0).content().contains("2027-01-03 00:00 UTC"));
        assertFalse(sent.get(0).content().contains("48 hours"));
        assertTrue(sent.get(1).content().contains("2027-01-03 00:00 UTC"));
        assertFalse(sent.get(1).content().contains("24 hours"));
    }
}

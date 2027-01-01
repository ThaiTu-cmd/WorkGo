package com.workgo.order.service;

import com.workgo.order.dto.request.CancellationCreationRequest;
import com.workgo.order.dto.request.CancellationRespondRequest;
import com.workgo.order.dto.request.SlotActionRequest;
import com.workgo.order.dto.response.CancellationRequestResponse;
import com.workgo.order.dto.response.client.TrustDisputeStatus;
import com.workgo.order.entity.CancellationRequest;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.OnsiteExecution;
import com.workgo.order.entity.Order;
import com.workgo.order.entity.OrderDisputeDecision;
import com.workgo.order.entity.OrderInputNotice;
import com.workgo.order.enumeration.*;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.mapper.CancellationRequestMapper;
import com.workgo.order.reppository.*;
import com.workgo.order.reppository.client.CatalogClient;
import com.workgo.order.reppository.client.TrustClient;
import com.workgo.order.utils.TokenUtils;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class CancellationService {

    static Set<OrderStatus> CANCELLABLE = Set.of(OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS);
    static Duration RESPONSE_WINDOW = Duration.ofHours(48);
    static Duration REMINDER_BEFORE = Duration.ofHours(24);
    static Duration DIRECT_CANCEL_LATE = Duration.ofHours(24);

    OrderRepository orderRepository;
    ExecutionRepository executionRepository;
    DigitalExecutionRepository digitalExecutionRepository;
    OnsiteExecutionRepository onsiteExecutionRepository;
    CancellationRequestRepository cancellationRequestRepository;
    OrderDisputeDecisionRepository orderDisputeDecisionRepository;
    OrderInputNoticeRepository orderInputNoticeRepository;
    OrderStatusService orderStatusService;
    LatenessAssessmentService latenessAssessmentService;
    CancellationRequestMapper cancellationRequestMapper;
    CatalogClient catalogClient;
    TrustClient trustClient;
    TokenUtils tokenUtils;
    Clock clock;

    @Transactional
    public CancellationRequestResponse cancel(UUID orderId, CancellationCreationRequest request) {

        Order order = lockOrder(orderId);
        RoleName roleName = resolveRole(order);

        if (request == null || request.getReasonCode() == null || request.getReasonCode().isBlank()) {
            throw new AppException(ErrorCode.ORDER_CANCEL_REASON_REQUIRED);
        }

        UUID actorId = resolveActorId(roleName);
        Instant now = currentInstant();

        // 1. Reuse existing effective abandonment/refund decision without creating a second refund.
        Optional<OrderDisputeDecision> appliedDecision = orderDisputeDecisionRepository.findByOrderId(orderId);
        if (appliedDecision.isPresent()) {
            OrderDisputeDecision decision = appliedDecision.get();
            if (decision.getOperation() != DecisionOperation.REFUND || roleName != RoleName.CLIENT) {
                throw new AppException(ErrorCode.ORDER_CANCEL_NOT_ALLOWED);
            }
            CancellationRequest linked = cancellationRequestRepository.findByOrder_OrderId(orderId)
                    .orElseGet(() -> CancellationRequest.builder()
                            .order(order)
                            .requestedBy(actorId)
                            .requestedByRole(roleName)
                            .reasonCode(request.getReasonCode().strip())
                            .note(request.getNote())
                            .createdAt(now)
                            .build());
            linked.setCaseId(decision.getDisputeId());
            linked.setDecisionId(decision.getDecisionId());
            linked.setExecutionStatus("COMPLETED");
            linked.setStatus(CancellationStatus.DECISION_LINKED);
            linked.setRefundPercent(100);
            if (linked.getRespondedAt() == null) {
                linked.setRespondedAt(decision.getEffectiveAt());
            }
            cancellationRequestRepository.save(linked);
            return cancellationRequestMapper.toResponse(linked);
        }

        CancellationRequest existing = cancellationRequestRepository.findByOrder_OrderId(orderId).orElse(null);
        if (existing != null && existing.getDecisionId() != null) {
            if (roleName != RoleName.CLIENT) {
                throw new AppException(ErrorCode.ORDER_CANCEL_NOT_ALLOWED);
            }
            return cancellationRequestMapper.toResponse(existing);
        }

        OrderStatus orderStatus = order.getOrderStatus();

        // 2. Unpaid order cancellation still transitions immediately without refunding uncollected funds.
        if (orderStatus == OrderStatus.PENDING_PAYMENT || orderStatus == OrderStatus.PENDING_PROVIDER) {
            if (existing != null) {
                throw new AppException(ErrorCode.ORDER_CANCELLATION_EXISTED);
            }
            CancellationRequest cancellation = CancellationRequest.builder()
                    .order(order)
                    .requestedBy(actorId)
                    .requestedByRole(roleName)
                    .reasonCode(request.getReasonCode().strip())
                    .note(request.getNote())
                    .status(CancellationStatus.AUTO_APPROVED)
                    .refundPercent(0)
                    .respondedAt(now)
                    .executionStatus("NOT_APPLICABLE")
                    .feeExemptBefore24h(true)
                    .projectedCancellationFee(0L)
                    .createdAt(now)
                    .build();
            cancellationRequestRepository.save(cancellation);
            cancelOrder(order, actorId, roleName);
            return cancellationRequestMapper.toResponse(cancellation);
        }

        if (!CANCELLABLE.contains(orderStatus)) {
            throw new AppException(ErrorCode.ORDER_CANCEL_NOT_ALLOWED);
        }

        // 3. Late digital order: the client leaves without waiting for the provider.
        if (roleName == RoleName.CLIENT && isLateForDirectCancel(order)) {
            assertNoActiveDispute(orderId);
            CancellationRequest cancellation = fillRequest(existing, order, actorId, roleName, request, now);
            approve(order, cancellation, CancellationStatus.AUTO_APPROVED, actorId, roleName, now);
            return cancellationRequestMapper.toResponse(cancellation);
        }

        if (existing != null && !mayRequestAgain(existing, roleName)) {
            if (existing.getStatus() == CancellationStatus.REJECTED) {
                throw new AppException(ErrorCode.ORDER_CANCELLATION_EXISTED);
            }
            if (existing.getRequestedByRole() == roleName) {
                if (Objects.equals(existing.getReasonCode(), request.getReasonCode().strip())) {
                    return cancellationRequestMapper.toResponse(existing);
                }
                throw new AppException(ErrorCode.ORDER_CANCELLATION_EXISTED);
            }
            // Both sides asked to cancel, which is the same as consent.
            assertNoActiveDispute(orderId);
            existing.setRespondedBy(actorId);
            existing.setCounterpartAgreed(true);
            approve(order, existing, CancellationStatus.ACCEPTED, actorId, roleName, now);
            return cancellationRequestMapper.toResponse(existing);
        }

        CancellationRequest cancellation = fillRequest(existing, order, actorId, roleName, request, now);
        cancellation.setStatus(CancellationStatus.PENDING);
        cancellation.setExpiresAt(now.plus(RESPONSE_WINDOW));
        cancellation.setExecutionStatus("AWAITING_RESPONSE");
        cancellationRequestRepository.save(cancellation);

        enqueueNotice(cancellation, "ORDER_CANCEL_REQUESTED", counterpartId(order, roleName), now);

        return cancellationRequestMapper.toResponse(cancellation);
    }

    @Transactional
    public CancellationRequestResponse respond(UUID orderId, CancellationRespondRequest request) {

        Order order = lockOrder(orderId);
        RoleName roleName = resolveRole(order);

        if (request == null || request.getAccept() == null) {
            throw new AppException(ErrorCode.ORDER_CANCEL_ANSWER_REQUIRED);
        }

        CancellationRequest cancellation = cancellationRequestRepository.findByOrder_OrderId(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_CANCELLATION_NOT_FOUND));

        //don cu hai ben da dong y, dang cho ADMIN: mot ben bam xac nhan la huy
        boolean agreedBefore = cancellation.getStatus() == CancellationStatus.AWAITING_ADMIN_DECISION
                && Boolean.TRUE.equals(cancellation.getCounterpartAgreed())
                && request.getAccept();

        if (cancellation.getStatus() != CancellationStatus.PENDING && !agreedBefore) {
            throw new AppException(ErrorCode.ORDER_CANCELLATION_NOT_PENDING);
        }

        if (!agreedBefore && cancellation.getRequestedByRole() == roleName) {
            throw new AppException(ErrorCode.ORDER_CANCELLATION_SELF_RESPOND);
        }

        if (!CANCELLABLE.contains(order.getOrderStatus())
                && !(agreedBefore && order.getOrderStatus() == OrderStatus.DELIVERED)) {
            throw new AppException(ErrorCode.ORDER_CANCEL_NOT_ALLOWED);
        }

        UUID actorId = resolveActorId(roleName);
        Instant now = currentInstant();

        if (request.getAccept()) {
            assertNoActiveDispute(orderId);
            if (!agreedBefore) {
                cancellation.setRespondedBy(actorId);
                cancellation.setCounterpartAgreed(true);
            }
            approve(order, cancellation, CancellationStatus.ACCEPTED, actorId, roleName, now);
            return cancellationRequestMapper.toResponse(cancellation);
        }

        cancellation.setStatus(CancellationStatus.REJECTED);
        cancellation.setRespondedBy(actorId);
        cancellation.setRespondedAt(now);
        cancellation.setCounterpartAgreed(false);
        cancellation.setExpiresAt(null);
        cancellation.setExecutionStatus("NOT_APPLICABLE");
        cancellationRequestRepository.save(cancellation);
        return cancellationRequestMapper.toResponse(cancellation);
    }

    //CancellationTimeoutJob goi moi phut: nhac truoc 24 gio, het han ma chua tra loi thi huy
    @Transactional
    public void expireIfDue(UUID orderId) {

        Order order = lockOrder(orderId);
        CancellationRequest cancellation = cancellationRequestRepository.findByOrder_OrderId(orderId).orElse(null);
        Instant now = currentInstant();

        if (cancellation == null
                || cancellation.getStatus() != CancellationStatus.PENDING
                || cancellation.getExpiresAt() == null
                || !CANCELLABLE.contains(order.getOrderStatus())
                || now.isBefore(cancellation.getExpiresAt().minus(REMINDER_BEFORE))) {
            return;
        }

        //dang tranh chap thi khong huy; rut tranh chap xong van con du 24 gio de tra loi
        if (hasActiveDispute(orderId)) {
            cancellation.setExpiresAt(now.plus(REMINDER_BEFORE));
            cancellationRequestRepository.save(cancellation);
            return;
        }

        OrderInputNotice reminder = enqueueNotice(cancellation, "ORDER_CANCEL_REMINDER",
                counterpartId(order, cancellation.getRequestedByRole()), now);
        if (reminder.getAcknowledgedAt() == null) {
            return;
        }

        //nhac den muon thi lui han, ben kia luon co it nhat 23 gio sau khi duoc nhac
        if (reminder.getAcknowledgedAt().isAfter(cancellation.getExpiresAt().minus(REMINDER_BEFORE.minusHours(1)))) {
            cancellation.setExpiresAt(reminder.getAcknowledgedAt().plus(REMINDER_BEFORE));
            cancellationRequestRepository.save(cancellation);
            return;
        }

        if (now.isBefore(cancellation.getExpiresAt())) {
            return;
        }

        approve(order, cancellation, CancellationStatus.AUTO_APPROVED, null, RoleName.SYSTEM, now);
        enqueueNotice(cancellation, "ORDER_CANCEL_EXPIRED", order.getClientId(), now);
        enqueueNotice(cancellation, "ORDER_CANCEL_EXPIRED", order.getProviderId(), now);
    }

    @Transactional
    public CancellationRequestResponse recordEffectiveAbandonment(
            UUID orderId, UUID caseId, UUID decisionId, String executionStatus) {
        Order order = lockOrder(orderId);
        Instant now = currentInstant();
        CancellationRequest cancellation = cancellationRequestRepository.findByOrder_OrderId(orderId)
                .orElseGet(() -> CancellationRequest.builder()
                        .order(order)
                        .requestedBy(order.getClientId())
                        .requestedByRole(RoleName.CLIENT)
                        .reasonCode("ABANDONMENT_CONFIRMED")
                        .createdAt(now)
                        .build());
        cancellation.setCaseId(caseId);
        cancellation.setDecisionId(decisionId);
        cancellation.setExecutionStatus(executionStatus == null ? "IN_PROGRESS" : executionStatus);
        cancellation.setStatus(CancellationStatus.DECISION_LINKED);
        cancellation.setRefundPercent(100);
        if (cancellation.getRespondedAt() == null) {
            cancellation.setRespondedAt(now);
        }
        cancellationRequestRepository.save(cancellation);
        return cancellationRequestMapper.toResponse(cancellation);
    }

    @Transactional(readOnly = true)
    public CancellationRequestResponse getCancellation(UUID orderId) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);

        return cancellationRequestRepository.findByOrder_OrderId(orderId)
                .map(cancellationRequestMapper::toResponse)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_CANCELLATION_NOT_FOUND));
    }

    public void cancelBySystem(Order order) {
        cancelOrder(order, null, RoleName.SYSTEM);
    }

    @org.springframework.transaction.annotation.Transactional(propagation = org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void cancelPreWorkByAdmin(Order order, UUID actorId) {
        cancelOrder(order, actorId, RoleName.ADMIN);
    }

    //=====================================

    private boolean mayRequestAgain(CancellationRequest existing, RoleName roleName) {
        return existing.getStatus() == CancellationStatus.REJECTED
                && (existing.getRespondedBy() == null || existing.getRequestedByRole() != roleName);
    }

    private CancellationRequest fillRequest(CancellationRequest existing, Order order, UUID actorId, RoleName roleName,
                                            CancellationCreationRequest request, Instant now) {
        CancellationRequest cancellation = existing == null
                ? CancellationRequest.builder().order(order).build() : existing;
        cancellation.setRequestedBy(actorId);
        cancellation.setRequestedByRole(roleName);
        cancellation.setReasonCode(request.getReasonCode().strip());
        cancellation.setNote(request.getNote());
        cancellation.setRespondedBy(null);
        cancellation.setRespondedAt(null);
        cancellation.setExpiresAt(null);
        cancellation.setCounterpartAgreed(false);
        cancellation.setRefundPercent(null);
        cancellation.setFeeExemptBefore24h(true);
        cancellation.setProjectedCancellationFee(0L);
        cancellation.setCreatedAt(now);
        return cancellation;
    }

    //huy don: OrderStatusService bao payment hoan 100% sau commit, loi thi PaymentSyncJob goi lai
    private void approve(Order order, CancellationRequest cancellation, CancellationStatus status,
                         UUID actorId, RoleName roleName, Instant now) {
        cancellation.setStatus(status);
        cancellation.setRespondedAt(now);
        cancellation.setRefundPercent(order.getPaymentStatus() == PaymentStatus.SUCCEEDED ? 100 : 0);
        cancellation.setFeeExemptBefore24h(true);
        cancellation.setProjectedCancellationFee(0L);
        cancellation.setExecutionStatus("COMPLETED");
        cancellationRequestRepository.save(cancellation);
        cancelOrder(order, actorId, roleName);
    }

    private boolean isLateForDirectCancel(Order order) {
        return order.getExecutionType() == ExecutionType.DIGITAL
                && order.getOrderStatus() == OrderStatus.IN_PROGRESS
                && latenessAssessmentService.assessLate(order.getOrderId()).responsibleLateSeconds()
                >= DIRECT_CANCEL_LATE.toSeconds();
    }

    private void assertNoActiveDispute(UUID orderId) {
        if (hasActiveDispute(orderId)) {
            throw new AppException(ErrorCode.ORDER_CANCEL_DISPUTE_ACTIVE);
        }
    }

    private boolean hasActiveDispute(UUID orderId) {
        TrustDisputeStatus status;
        try {
            status = trustClient.disputeStatus(orderId);
        } catch (RuntimeException e) {
            throw new AppException(ErrorCode.TRUST_SERVICE_UNAVAILABLE);
        }
        if (status == null || !orderId.equals(status.orderId()) || status.hasActiveDispute() == null) {
            throw new AppException(ErrorCode.TRUST_SERVICE_UNAVAILABLE);
        }
        return status.hasActiveDispute();
    }

    private UUID counterpartId(Order order, RoleName requestedByRole) {
        return requestedByRole == RoleName.CLIENT ? order.getProviderId() : order.getClientId();
    }

    private OrderInputNotice enqueueNotice(CancellationRequest cancellation, String type, UUID recipientId, Instant now) {
        UUID orderId = cancellation.getOrder().getOrderId();
        UUID id = UUID.nameUUIDFromBytes((orderId + ":" + cancellation.getCreatedAt().getEpochSecond() + ":" + type
                + ":" + recipientId).getBytes(StandardCharsets.UTF_8));
        return orderInputNoticeRepository.findById(id)
                .orElseGet(() -> orderInputNoticeRepository.save(OrderInputNotice.builder()
                        .id(id)
                        .orderId(orderId)
                        .recipientId(recipientId)
                        .type(type)
                        .nextAttemptAt(now)
                        .build()));
    }

    private Instant currentInstant() {
        return clock == null ? Instant.now() : clock.instant();
    }

    private void cancelOrder(Order order, UUID actorId, RoleName roleName) {

        Execution execution = executionRepository.findByOrder_OrderId(order.getOrderId())
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_EXECUTION_NOT_FOUND));

        switch (order.getExecutionType()) {
            case DIGITAL -> digitalExecutionRepository.findByExecution_ExecutionId(execution.getExecutionId())
                    .ifPresent(digital -> {
                        digital.setStatus(DigitalExecutionStatus.CANCELLED);
                        digitalExecutionRepository.save(digital);
                    });

            case ONSITE -> onsiteExecutionRepository.findByExecution_ExecutionId(execution.getExecutionId())
                    .ifPresent(onsite -> {
                        onsite.setStatus(OnsiteExecutionStatus.CANCELLED);
                        onsiteExecutionRepository.save(onsite);

                        releaseSlotAfterCommit(onsite.getBookingSlotId(), order.getOrderId());
                    });
        }

        orderStatusService.transition(order, OrderStatus.CANCELLED, actorId, roleName);
    }

    private void releaseSlotAfterCommit(UUID slotId, UUID orderId) {

        if (slotId == null) {
            return;
        }

        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            try {
                catalogClient.releaseSlot(slotId, SlotActionRequest.builder()
                        .orderId(orderId)
                        .build());
            } catch (Exception e) {
                log.warn("Release slot {} failed for cancelled order {}", slotId, orderId, e);
            }
            return;
        }

        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    catalogClient.releaseSlot(slotId, SlotActionRequest.builder()
                            .orderId(orderId)
                            .build());
                } catch (Exception e) {
                    log.warn("Release slot {} failed for cancelled order {}", slotId, orderId, e);
                }
            }
        });
    }

    private RoleName resolveRole(Order order) {

        if (tokenUtils.getCurrentUserId().equals(order.getClientId())) {
            return RoleName.CLIENT;
        }

        UUID providerId = tokenUtils.getCurrentProviderIdOrNull();

        if (providerId != null && providerId.equals(order.getProviderId())) {
            return RoleName.PROVIDER;
        }

        throw new AppException(ErrorCode.ORDER_NOT_FOUND);
    }

    private UUID resolveActorId(RoleName roleName) {
        return roleName == RoleName.CLIENT
                ? tokenUtils.getCurrentUserId()
                : tokenUtils.getCurrentProviderId();
    }

    private Order lockOrder(UUID orderId) {
        return orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }

    private Order loadOrder(UUID orderId) {
        return orderRepository.findById(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }

}

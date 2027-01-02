package com.workgo.order.service;
import com.workgo.order.entity.*;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.reppository.*;
import com.workgo.order.reppository.client.IdentityClient;
import com.workgo.order.reppository.client.OrderNotificationClient;
import com.workgo.order.service.admin.OrderAdminAuditService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.data.domain.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor @Slf4j
public class OrderInputSupportService {
    private final OrderRepository orders;
    private final OrderInputChecklistRepository checklists;
    private final OrderInputNoticeRepository notices;
    private final OrderNotificationClient notifications;
    private final ExecutionRepository executions;
    private final CancellationService cancellationService;
    private final IdentityClient identityClient;
    private final OrderAdminAuditService adminAuditService;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    @Transactional
    public void assess(UUID orderId) {
        Order order=orders.findByIdForUpdate(orderId).orElse(null);
        if (order==null || order.getOrderStatus()!=OrderStatus.CONFIRMED) return;
        Instant now=clock.instant();
        var row=checklists.findTopByOrderIdOrderByChecklistVersionDesc(orderId).orElse(null);
        // Missing checklist is also visible to ADMIN after 7 days; no invented no-input consent.
        if (row==null) {
            if (!now.isBefore(order.getConfirmedAt().plus(Duration.ofDays(7)))) {
                order.setInputSupportReason("CHECKLIST_NOT_AGREED"); orders.save(order);
            }
            return;
        }
        if (row.getAcceptedAt()!=null) return;
        if (row.getResponseDueAt()!=null && !now.isBefore(row.getResponseDueAt())) {
            escalate(order,row,"PROVIDER_RESPONSE_OVERDUE",now); return;
        }
        Instant waitingSince=order.getConfirmedAt();
        if (row.getClientConfirmedAt()!=null && row.getClientConfirmedAt().isAfter(waitingSince)) waitingSince=row.getClientConfirmedAt();
        if (!now.isBefore(waitingSince.plus(Duration.ofDays(7)))) escalate(order,row,"INPUTS_OVERDUE_7D",now);
        if (row.getResponseDueAt()==null) {
            if (row.getReminder24At()==null && !now.isBefore(waitingSince.plus(Duration.ofHours(24)))) {
                enqueue(order,row,"ORDER_INPUT_REMINDER_24H",now); row.setReminder24At(now);
            }
            if (row.getReminder72At()==null && !now.isBefore(waitingSince.plus(Duration.ofHours(72)))) {
                enqueue(order,row,"ORDER_INPUT_REMINDER_72H",now); row.setReminder72At(now);
            }
        }
        checklists.save(row);
    }
    private void escalate(Order o,OrderInputChecklist r,String reason,Instant now) {
        if (r.getEscalatedAt()==null) r.setEscalatedAt(now);
        o.setInputSupportReason(reason); orders.save(o); checklists.save(r);
    }
    private void enqueue(Order o,OrderInputChecklist r,String type,Instant now) {
        UUID id=UUID.nameUUIDFromBytes((o.getOrderId()+":"+r.getChecklistVersion()+":"+type).getBytes(StandardCharsets.UTF_8));
        if (!notices.existsById(id)) notices.save(OrderInputNotice.builder().id(id).orderId(o.getOrderId())
                .recipientId(o.getClientId()).type(type).nextAttemptAt(now).build());
    }
    @Transactional
    public void enqueueAccepted(Order order) {
        UUID id=UUID.nameUUIDFromBytes((order.getOrderId()+":ORDER_PROVIDER_ACCEPTED").getBytes(StandardCharsets.UTF_8));
        if (!notices.existsById(id)) notices.save(OrderInputNotice.builder().id(id).orderId(order.getOrderId())
                .recipientId(order.getClientId()).type("ORDER_PROVIDER_ACCEPTED").nextAttemptAt(clock.instant()).build());
    }
    private static final java.time.format.DateTimeFormatter NOTICE_DEADLINE_FORMAT =
            java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'").withZone(ZoneOffset.UTC);

    private record NoticeText(String title,String content) {}
    private NoticeText noticeText(String type, Instant expiresAt) {
        String deadlineText = expiresAt == null ? null : NOTICE_DEADLINE_FORMAT.format(expiresAt);
        return switch (type) {
            case "ORDER_PROVIDER_ACCEPTED" -> new NoticeText("Provider accepted your order",
                    "Your order is accepted. Complete payment in the app.");
            case "ORDER_CANCEL_REQUESTED" -> new NoticeText("Cancellation requested",
                    deadlineText != null
                            ? "The other party asked to cancel this order. Answer before " + deadlineText + " or it is cancelled automatically."
                            : "The other party asked to cancel this order. Open the order details to check the response deadline.");
            case "ORDER_CANCEL_REMINDER" -> new NoticeText("Cancellation request is about to expire",
                    deadlineText != null
                            ? "Agree or decline before " + deadlineText + ", otherwise the order is cancelled automatically. Open the order details to respond."
                            : "Open the order details to check the response deadline and agree or decline before it expires, otherwise the order is cancelled automatically.");
            case "ORDER_CANCEL_EXPIRED" -> new NoticeText("Order cancelled automatically",
                    "The cancellation request was not answered in time. Any amount held by WorkGo goes back to the client wallet in full.");
            default -> new NoticeText("Order inputs required",
                    "Please provide or confirm the agreed inputs. Contact support if you need help.");
        };
    }
    //thong bao huy luu providerId, luc gui moi doi sang userId
    private UUID recipientUserId(OrderInputNotice row) {
        if (!row.getType().startsWith("ORDER_CANCEL_")) return row.getRecipientId();
        Order order=orders.findById(row.getOrderId()).orElseThrow(()->new AppException(ErrorCode.ORDER_NOT_FOUND));
        if (!row.getRecipientId().equals(order.getProviderId())) return row.getRecipientId();
        return Objects.requireNonNull(identityClient.getProviderProfile(order.getProviderId()).getUserId());
    }
    @Transactional
    public void deliver(UUID id) {
        var candidate=notices.findById(id).orElse(null);
        if (candidate==null) return;
        Order lockedOrder=null;
        boolean isCancelNotice=candidate.getType().startsWith("ORDER_CANCEL_");
        if (isCancelNotice) {
            lockedOrder=orders.findByIdForUpdate(candidate.getOrderId()).orElse(null);
        }
        var row=notices.lock(id).orElse(null);
        Instant now=clock.instant();
        if (row==null || row.isObsolete() || row.getAcknowledgedAt()!=null || row.getNextAttemptAt().isAfter(now)) return;
        if (isCancelNotice && (lockedOrder==null || !cancellationService.isCancelNoticeValid(lockedOrder,row,now))) {
            row.setObsolete(true);
            notices.save(row);
            return;
        }
        row.setAttempts(row.getAttempts()+1);
        try {
            Instant expiresAt = isCancelNotice ? cancellationService.cancellationExpiresAt(lockedOrder) : null;
            NoticeText text=noticeText(row.getType(), expiresAt);
            UUID recipientId=recipientUserId(row);
            var response=notifications.send(new OrderNotificationClient.Notice(row.getId().toString(),recipientId,row.getType(),
                    text.title(),text.content(),"ORDER",row.getOrderId()));
            var ack=response==null?null:response.getResult();
            if (ack!=null && ack.id()!=null && recipientId.equals(ack.recipientId()) && row.getType().equals(ack.type())
                    && "ORDER".equals(ack.referenceType()) && row.getOrderId().equals(ack.referenceId())) row.setAcknowledgedAt(clock.instant());
        } catch (RuntimeException ignored) { /* stable eventId makes retry after lost ACK safe */ }
        row.setNextAttemptAt(clock.instant().plusSeconds(Math.min(3600,60L*row.getAttempts())));
        notices.save(row);
    }

    /** Backend fallback text for lifecycle notification types; the web bell localizes these by key. */
    static String[] noticeText(String type) {
        return switch (type) {
            case "ORDER_PROVIDER_ACCEPTED" -> new String[]{
                    "Provider accepted your order",
                    "Your order is accepted. Complete payment in the app."};
            case "ORDER_CREATED" -> new String[]{
                    "New order received",
                    "A customer created an order with you. Open Orders to review the details and next steps."};
            case "ORDER_PAYMENT_CONFIRMED" -> new String[]{
                    "Payment confirmed",
                    "The customer paid for your order. You can start work now."};
            case "ORDER_CANCELLED" -> new String[]{
                    "Order cancelled",
                    "This order was cancelled. Open Orders for details."};
            case "ORDER_DELIVERED" -> new String[]{
                    "Order delivered",
                    "The provider delivered the order. Please review it before the deadline."};
            case "ORDER_IN_PROGRESS" -> new String[]{
                    "Order started",
                    "The provider started working on your order."};
            case "ORDER_REVISION_REQUESTED" -> new String[]{
                    "Revision requested",
                    "The customer requested a revision. Open the order to review the details."};
            case "ORDER_REVISION_RESPONDED" -> new String[]{
                    "Revision response received",
                    "The provider responded to your revision request. Open the order to review it."};
            case "ORDER_REVISION_DEADLINE_AGREED" -> new String[]{
                    "Repair deadline agreed",
                    "The customer agreed to the proposed repair deadline."};
            default -> new String[]{
                    "Order inputs required",
                    "Please provide or confirm the agreed inputs. Contact support if you need help."};
        };
    }

    @Transactional(readOnly=true) @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public Page<SupportItem> queue(int page,int size) {
        return orders.findByInputSupportReasonIsNotNullAndOrderStatus(OrderStatus.CONFIRMED,
                PageRequest.of(Math.max(0,page),Math.min(100,Math.max(1,size)),Sort.by("confirmedAt")))
                .map(this::toSupportItem);
    }

    @PreAuthorize("hasRole('ADMIN')")
    public SupportItem action(UUID orderId, InputSupportActionRequest request) {
        if (request==null || request.action()==null || request.reason()==null || request.reason().isBlank()
                || request.reason().length()>1000 || request.expectedVersion()==null) {
            throw new AppException(ErrorCode.INVALID_REQUEST_BODY);
        }
        String action=request.action().trim();
        if (!"SEND_REMINDER".equals(action) && !"RESOLVE_CLEARED".equals(action) && !"CANCEL_PRE_WORK".equals(action)) {
            throw new AppException(ErrorCode.INVALID_REQUEST_BODY);
        }
        String reason=request.reason().trim();

        // Resolve provider userId before acquiring any DB transaction or FOR UPDATE row lock.
        UUID preflightProviderId=null;
        UUID resolvedProviderUserId=null;
        if ("SEND_REMINDER".equals(action)) {
            UUID providerIdToLookup=transactionTemplate.execute(status->{
                Order snapshot=orders.findById(orderId).orElseThrow(()->new AppException(ErrorCode.ORDER_NOT_FOUND));
                if (!Objects.equals(snapshot.getVersion(),request.expectedVersion())) {
                    throw new AppException(ErrorCode.ORDER_INPUTS_STALE);
                }
                if (snapshot.getInputSupportReason()==null || snapshot.getInputSupportReason().isBlank()) {
                    throw new AppException(ErrorCode.ORDER_INPUTS_INVALID);
                }
                if (snapshot.getOrderStatus()!=OrderStatus.CONFIRMED) {
                    throw new AppException(ErrorCode.ORDER_INVALID_STATUS_TRANSITION);
                }
                return isWaitingProvider(orderId) ? snapshot.getProviderId() : null;
            });
            if (providerIdToLookup!=null) {
                preflightProviderId=providerIdToLookup;
                var profile=identityClient.getProviderProfile(providerIdToLookup);
                if (profile==null || profile.getUserId()==null) {
                    throw new AppException(ErrorCode.PROVIDER_ADMISSION_UNAVAILABLE);
                }
                resolvedProviderUserId=profile.getUserId();
            }
        }

        UUID expectedProviderId=preflightProviderId;
        UUID providerUserId=resolvedProviderUserId;
        return transactionTemplate.execute(status->{
            Order order=orders.findByIdForUpdate(orderId).orElseThrow(()->new AppException(ErrorCode.ORDER_NOT_FOUND));
            if (!Objects.equals(order.getVersion(),request.expectedVersion())) {
                throw new AppException(ErrorCode.ORDER_INPUTS_STALE);
            }
            if (order.getInputSupportReason()==null || order.getInputSupportReason().isBlank()) {
                throw new AppException(ErrorCode.ORDER_INPUTS_INVALID);
            }

            Map<String,Object> before=new LinkedHashMap<>();
            before.put("orderId",orderId.toString());
            before.put("orderStatus",order.getOrderStatus().name());
            before.put("paymentStatus",order.getPaymentStatus()==null?null:order.getPaymentStatus().name());
            before.put("inputSupportReason",order.getInputSupportReason());
            before.put("startedAt",order.getStartedAt());
            before.put("confirmedAt",order.getConfirmedAt());
            before.put("version",order.getVersion());

            switch (action) {
                case "SEND_REMINDER" -> {
                    if (order.getOrderStatus()!=OrderStatus.CONFIRMED) {
                        throw new AppException(ErrorCode.ORDER_INVALID_STATUS_TRANSITION);
                    }
                    boolean waitingProvider=isWaitingProvider(orderId);
                    UUID recipientId;
                    String recipientRole;
                    if (waitingProvider) {
                        if (providerUserId==null || !Objects.equals(expectedProviderId,order.getProviderId())) {
                            throw new AppException(ErrorCode.ORDER_INPUTS_STALE);
                        }
                        recipientId=providerUserId;
                        recipientRole="PROVIDER";
                    } else {
                        recipientId=order.getClientId();
                        recipientRole="CLIENT";
                    }

                    Map<String,Object> after=new LinkedHashMap<>(before);
                    after.put("recipientRole",recipientRole);
                    AdminActionLog auditLog=adminAuditService.record(new OrderAdminAuditService.AuditEntry(
                            "INPUT_SUPPORT_REMINDER_SENT","ORDER",orderId.toString(),reason,before,after));
                    String eventId=deterministicEventId(auditLog.getAdminActionLogId(),recipientRole);
                    dispatchAfterCommit(eventId,recipientId,"ORDER_INPUT_ADMIN_REMINDER","Order input reminder",reason,orderId);
                }
                case "RESOLVE_CLEARED" -> {
                    boolean passedInputStep=order.getOrderStatus()!=OrderStatus.PENDING_PAYMENT
                            && order.getOrderStatus()!=OrderStatus.CONFIRMED;
                    boolean checklistAccepted=checklists.findTopByOrderIdOrderByChecklistVersionDesc(orderId)
                            .map(c->c.getAcceptedAt()!=null).orElse(false);
                    if (!passedInputStep && !checklistAccepted) {
                        throw new AppException(ErrorCode.ORDER_INPUTS_INVALID);
                    }
                    order.setInputSupportReason(null);
                    order=orders.saveAndFlush(order);

                    Map<String,Object> after=new LinkedHashMap<>(before);
                    after.put("inputSupportReason",null);
                    after.put("version",order.getVersion());
                    adminAuditService.record(new OrderAdminAuditService.AuditEntry(
                            "INPUT_SUPPORT_CLEARED","ORDER",orderId.toString(),reason,before,after));
                }
                case "CANCEL_PRE_WORK" -> {
                    if (order.getOrderStatus()!=OrderStatus.CONFIRMED) {
                        throw new AppException(ErrorCode.ORDER_INVALID_STATUS_TRANSITION);
                    }
                    Execution execution=executions.findByOrder_OrderId(orderId)
                            .orElseThrow(()->new AppException(ErrorCode.ORDER_EXECUTION_NOT_FOUND));
                    if (order.getStartedAt()!=null || execution.getStartedAt()!=null) {
                        throw new AppException(ErrorCode.ORDER_CANCEL_NOT_ALLOWED);
                    }
                    UUID actorId=adminAuditService.currentUserId();
                    order.setInputSupportReason(null);
                    cancellationService.cancelPreWorkByAdmin(order,actorId);
                    order=orders.saveAndFlush(order);

                    Map<String,Object> after=new LinkedHashMap<>(before);
                    after.put("orderStatus",order.getOrderStatus().name());
                    after.put("inputSupportReason",null);
                    after.put("cancelledAt",order.getCancelledAt());
                    after.put("version",order.getVersion());
                    adminAuditService.record(new OrderAdminAuditService.AuditEntry(
                            "INPUT_SUPPORT_CANCELLED_PRE_WORK","ORDER",orderId.toString(),reason,before,after));
                }
                default -> throw new AppException(ErrorCode.INVALID_REQUEST_BODY);
            }
            return toSupportItem(order);
        });
    }

    private boolean isWaitingProvider(UUID orderId) {
        var checklist=checklists.findTopByOrderIdOrderByChecklistVersionDesc(orderId).orElse(null);
        return checklist==null || (checklist.getClientConfirmedAt()!=null && checklist.getResponseDueAt()!=null);
    }

    private String deterministicEventId(UUID auditLogId, String recipientRole) {
        return UUID.nameUUIDFromBytes((auditLogId+":"+recipientRole).getBytes(StandardCharsets.UTF_8)).toString();
    }

    private void dispatchAfterCommit(String eventId, UUID recipientId, String type, String title, String content, UUID orderId) {
        Runnable send=()->{
            try {
                notifications.send(new OrderNotificationClient.Notice(eventId,recipientId,type,title,content,"ORDER",orderId));
            } catch (RuntimeException ex) {
                log.warn("Failed to dispatch input support notification {} to {} for order {}",eventId,recipientId,orderId,ex);
            }
        };
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            send.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() { send.run(); }
        });
    }

    private SupportItem toSupportItem(Order o) {
        return new SupportItem(o.getOrderId(),o.getInputSupportReason(),o.getConfirmedAt(),
                o.getVersion(),o.getOrderStatus()==null?null:o.getOrderStatus().name());
    }

    public record SupportItem(UUID orderId,String reason,Instant confirmedAt,Long orderVersion,String orderStatus) {}

    public record InputSupportActionRequest(
            @NotBlank String action,
            @NotBlank @Size(max=1000) String reason,
            @NotNull Long expectedVersion
    ) {}
}

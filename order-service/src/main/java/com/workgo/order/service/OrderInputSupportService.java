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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.data.domain.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class OrderInputSupportService {
    private final OrderRepository orders;
    private final OrderInputChecklistRepository checklists;
    private final OrderInputNoticeRepository notices;
    private final OrderNotificationClient notifications;
    private final ExecutionRepository executions;
    private final CancellationService cancellationService;
    private final IdentityClient identityClient;
    private final OrderAdminAuditService adminAuditService;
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
    public void deliver(UUID id) {
        var row=notices.lock(id).orElse(null);
        if (row==null || row.getAcknowledgedAt()!=null || row.getNextAttemptAt().isAfter(clock.instant())) return;
        row.setAttempts(row.getAttempts()+1);
        try {
            var response=notifications.send(new OrderNotificationClient.Notice(row.getId().toString(),row.getRecipientId(),row.getType(),
                    "Order inputs required","Please provide or confirm the agreed inputs. Contact support if you need help.","ORDER",row.getOrderId()));
            var ack=response==null?null:response.getResult();
            if (ack!=null && ack.id()!=null && row.getRecipientId().equals(ack.recipientId()) && row.getType().equals(ack.type())
                    && "ORDER".equals(ack.referenceType()) && row.getOrderId().equals(ack.referenceId())) row.setAcknowledgedAt(clock.instant());
        } catch (RuntimeException ignored) { /* stable eventId makes retry after lost ACK safe */ }
        row.setNextAttemptAt(clock.instant().plusSeconds(Math.min(3600,60L*row.getAttempts())));
        notices.save(row);
    }
    @Transactional(readOnly=true) @PreAuthorize("hasRole('ADMIN')")
    public Page<SupportItem> queue(int page,int size) {
        return orders.findByInputSupportReasonIsNotNullAndOrderStatus(OrderStatus.CONFIRMED,
                PageRequest.of(Math.max(0,page),Math.min(100,Math.max(1,size)),Sort.by("confirmedAt")))
                .map(this::toSupportItem);
    }

    @Transactional @PreAuthorize("hasRole('ADMIN')")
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
                var checklist=checklists.findTopByOrderIdOrderByChecklistVersionDesc(orderId).orElse(null);
                boolean waitingProvider=checklist==null
                        || (checklist.getClientConfirmedAt()!=null && checklist.getResponseDueAt()!=null);
                UUID recipientId;
                String recipientRole;
                if (waitingProvider) {
                    var profile=identityClient.getProviderProfile(order.getProviderId());
                    if (profile==null || profile.getUserId()==null) {
                        throw new AppException(ErrorCode.PROVIDER_ADMISSION_UNAVAILABLE);
                    }
                    recipientId=profile.getUserId();
                    recipientRole="PROVIDER";
                } else {
                    recipientId=order.getClientId();
                    recipientRole="CLIENT";
                }
                notifications.send(new OrderNotificationClient.Notice(UUID.randomUUID().toString(),
                        recipientId,"ORDER_INPUT_ADMIN_REMINDER","Order input reminder",reason,"ORDER",orderId));

                Map<String,Object> after=new LinkedHashMap<>(before);
                after.put("recipientRole",recipientRole);
                adminAuditService.record(new OrderAdminAuditService.AuditEntry(
                        "INPUT_SUPPORT_REMINDER_SENT","ORDER",orderId.toString(),reason,before,after));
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

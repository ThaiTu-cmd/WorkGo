package com.workgo.order.service.admin;

import com.workgo.order.dto.PageResponse;
import com.workgo.order.dto.response.DeliveryPackageResponse;
import com.workgo.order.dto.response.OrderAmendmentResponse;
import com.workgo.order.dto.response.OrderDetailResponse;
import com.workgo.order.dto.response.OrderResponse;
import com.workgo.order.dto.response.OrderStatusHistoryResponse;
import com.workgo.order.dto.response.RevisionRequestResponse;
import com.workgo.order.dto.response.WorkEvidenceResponse;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.Order;
import com.workgo.order.entity.RevisionRequest;
import com.workgo.order.enumeration.ExecutionType;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.enumeration.RevisionStatus;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.mapper.DeliveryPackageMapper;
import com.workgo.order.mapper.OrderAgreementMapper;
import com.workgo.order.mapper.OrderMapper;
import com.workgo.order.mapper.RevisionRequestMapper;
import com.workgo.order.mapper.WorkEvidenceMapper;
import com.workgo.order.reppository.DeliveryPackageRepository;
import com.workgo.order.reppository.ExecutionRepository;
import com.workgo.order.reppository.OrderAmendmentRepository;
import com.workgo.order.reppository.OrderInputChecklistRepository;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.OrderTimerStateRepository;
import com.workgo.order.reppository.RevisionRequestRepository;
import com.workgo.order.reppository.WorkEvidenceRepository;
import com.workgo.order.service.OrderService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class OrderMonitoringService {

    static int MAX_PAGE_SIZE = 100;

    OrderRepository orderRepository;
    OrderMapper orderMapper;
    OrderService orderService;
    OrderInputChecklistRepository orderInputChecklistRepository;
    OrderTimerStateRepository orderTimerStateRepository;
    OrderAmendmentRepository orderAmendmentRepository;
    ExecutionRepository executionRepository;
    DeliveryPackageRepository deliveryPackageRepository;
    RevisionRequestRepository revisionRequestRepository;
    WorkEvidenceRepository workEvidenceRepository;
    OrderAgreementMapper orderAgreementMapper;
    DeliveryPackageMapper deliveryPackageMapper;
    RevisionRequestMapper revisionRequestMapper;
    WorkEvidenceMapper workEvidenceMapper;
    Clock clock;

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<OrderResponse> searchOrders(OrderStatus status, ExecutionType executionType,
                                                    UUID clientId, UUID providerId,
                                                    Instant from, Instant to, int page, int size) {

        Page<Order> pageData = orderRepository.searchForMonitoring(status, executionType, clientId, providerId,
                from, to, PageRequest.of(page, Math.min(size, MAX_PAGE_SIZE), Sort.by("createdAt").descending()));

        return PageResponse.<OrderResponse>builder()
                .totalPages(pageData.getTotalPages())
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .currentPage(page)
                .data(pageData.stream()
                        .map(orderMapper::toOrderResponse)
                        .toList())
                .build();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public OrderDetailResponse getOrder(UUID orderId) {
        Order order = loadOrder(orderId);
        OrderDetailResponse detail = orderService.toOrderDetail(order);

        detail.setInputChecklist(orderInputChecklistRepository.findTopByOrderIdOrderByChecklistVersionDesc(orderId)
                .map(c -> new OrderDetailResponse.InputChecklistSummary(
                        c.getId(), c.getChecklistVersion(), c.getAgreementVersion(), c.getRequirements(),
                        c.getProviderConfirmedAt(), c.getClientConfirmedAt(), c.getSubmittedValues(),
                        c.getSubmittedAt(), c.getResponseDueAt(), c.getAcceptedAt(), c.getMissingReason(),
                        c.getReminder24At(), c.getReminder72At(), c.getEscalatedAt(), c.getVersion()))
                .orElse(null));

        detail.setLatestTimer(orderTimerStateRepository.findById(orderId)
                .map(t -> new OrderDetailResponse.TimerSummary(
                        t.getOrderId(), t.getPolicyVersion(), t.getTimerVersion(), t.getLockVersion(),
                        t.getSubmissionId(), t.getStartedAt(), t.getDueAt(), t.getRemainingSeconds(),
                        t.getPausedAt(), t.getTotalPausedSeconds(), t.isRequiresNewDelivery(),
                        t.isExtensionUsed(), t.getExtensionReason(), t.getNotificationAckAt(),
                        t.getAcceptedAt(), t.getPauses() == null ? new LinkedHashMap<>() : new LinkedHashMap<>(t.getPauses())))
                .orElse(null));

        List<OrderAmendmentResponse> amendmentList = orderAmendmentRepository.findAllByOrderIdOrderByCreatedAtDesc(orderId)
                .stream()
                .map(orderAgreementMapper::toOrderAmendmentResponse)
                .toList();
        detail.setAmendments(amendmentList);

        Execution execution = executionRepository.findByOrder_OrderId(orderId).orElse(null);
        if (execution == null) {
            detail.setDeliveries(List.of());
            detail.setRevisionRequests(List.of());
            detail.setWorkEvidences(List.of());
        } else {
            UUID executionId = execution.getExecutionId();
            List<DeliveryPackageResponse> deliveryList = deliveryPackageRepository
                    .findByExecution_ExecutionIdOrderByVersionNoDesc(executionId)
                    .stream()
                    .map(deliveryPackageMapper::toResponse)
                    .toList();
            List<RevisionRequest> rawRevisions = revisionRequestRepository
                    .findByDeliveryPackage_Execution_ExecutionIdOrderByCreatedAtDesc(executionId);
            Instant firstCreated = rawRevisions.stream().map(RevisionRequest::getCreatedAt)
                    .filter(Objects::nonNull).min(Instant::compareTo).orElse(null);
            Instant now = clock.instant();
            List<RevisionRequestResponse> revisionList = rawRevisions.stream()
                    .map(r -> {
                        RevisionRequestResponse resp = revisionRequestMapper.toResponse(r);
                        if (resp != null) {
                            Instant base = firstCreated != null ? firstCreated : r.getCreatedAt();
                            resp.setAdminSuggested(rawRevisions.size() >= 3
                                    || (base != null && !now.isBefore(base.plus(Duration.ofDays(7)))));
                            resp.setSupportRequired(r.getSupportResolvedAt() == null
                                    && r.getStatus() != RevisionStatus.RESOLVED
                                    && r.getStatus() != RevisionStatus.REJECTED
                                    && ((r.getRespondedAt() == null && r.getResponseDueAt() != null && !now.isBefore(r.getResponseDueAt()))
                                    || (r.getAgreedRepairDeadline() == null && r.getDeadlineAgreementDueAt() != null && !now.isBefore(r.getDeadlineAgreementDueAt()))));
                        }
                        return resp;
                    })
                    .toList();
            List<WorkEvidenceResponse> evidenceList = workEvidenceRepository
                    .findByExecution_ExecutionId(executionId, PageRequest.of(0, MAX_PAGE_SIZE, Sort.by("createdAt").descending()))
                    .getContent()
                    .stream()
                    .map(workEvidenceMapper::toWorkEvidenceResponse)
                    .toList();
            detail.setDeliveries(deliveryList);
            detail.setRevisionRequests(revisionList);
            detail.setWorkEvidences(evidenceList);
        }

        return detail;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public PageResponse<OrderStatusHistoryResponse> getOrderHistory(UUID orderId, int page, int size) {

        loadOrder(orderId);

        return orderService.historyOf(orderId, page, Math.min(size, MAX_PAGE_SIZE));
    }

    //=====================================

    private Order loadOrder(UUID orderId) {

        return orderRepository.findById(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }
}

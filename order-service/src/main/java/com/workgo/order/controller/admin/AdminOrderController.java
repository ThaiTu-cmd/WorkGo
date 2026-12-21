package com.workgo.order.controller.admin;

import com.workgo.order.dto.ApiResponse;
import com.workgo.order.dto.PageResponse;
import com.workgo.order.dto.response.OrderDetailResponse;
import com.workgo.order.dto.response.OrderResponse;
import com.workgo.order.dto.response.OrderStatusHistoryResponse;
import com.workgo.order.enumeration.ExecutionType;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.service.admin.OrderMonitoringService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/admin/orders")
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class AdminOrderController {

    OrderMonitoringService orderMonitoringService;
    com.workgo.order.reppository.ExecutionRepository executionRepository;
    com.workgo.order.reppository.WorkEvidenceRepository workEvidenceRepository;
    com.workgo.order.mapper.WorkEvidenceMapper workEvidenceMapper;

    @GetMapping("/{orderId}/evidence")
    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    ApiResponse<PageResponse<com.workgo.order.dto.response.WorkEvidenceResponse>> getOrderEvidence(
            @PathVariable UUID orderId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        page = Math.max(0, page);
        size = Math.min(Math.max(size, 1), 100);
        var execOpt = executionRepository.findByOrder_OrderId(orderId);
        if (execOpt.isEmpty()) {
            return ApiResponse.<PageResponse<com.workgo.order.dto.response.WorkEvidenceResponse>>builder()
                    .code(ErrorCode.SUCCESS.getCode())
                    .message(ErrorCode.SUCCESS.getMessage())
                    .result(PageResponse.<com.workgo.order.dto.response.WorkEvidenceResponse>builder()
                            .currentPage(page).pageSize(size).totalElements(0).totalPages(0).data(java.util.List.of()).build())
                    .build();
        }
        var pageable = org.springframework.data.domain.PageRequest.of(
                page, size,
                org.springframework.data.domain.Sort.by("createdAt").descending());
        var pageData = workEvidenceRepository.findByExecution_ExecutionId(execOpt.get().getExecutionId(), pageable);
        return ApiResponse.<PageResponse<com.workgo.order.dto.response.WorkEvidenceResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(PageResponse.<com.workgo.order.dto.response.WorkEvidenceResponse>builder()
                        .currentPage(page).pageSize(pageData.getSize())
                        .totalElements(pageData.getTotalElements()).totalPages(pageData.getTotalPages())
                        .data(pageData.stream().map(workEvidenceMapper::toWorkEvidenceResponse).toList())
                        .build())
                .build();
    }

    @GetMapping
    ApiResponse<PageResponse<OrderResponse>> searchOrders(
            @RequestParam(value = "status", required = false) OrderStatus status,
            @RequestParam(value = "executionType", required = false) ExecutionType executionType,
            @RequestParam(value = "clientId", required = false) UUID clientId,
            @RequestParam(value = "providerId", required = false) UUID providerId,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(value = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return ApiResponse.<PageResponse<OrderResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(orderMonitoringService.searchOrders(status, executionType, clientId, providerId,
                        from, to, page, size))
                .build();
    }

    @GetMapping("/{orderId}")
    ApiResponse<OrderDetailResponse> getOrder(@PathVariable UUID orderId) {

        return ApiResponse.<OrderDetailResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(orderMonitoringService.getOrder(orderId))
                .build();
    }

    @GetMapping("/{orderId}/history")
    ApiResponse<PageResponse<OrderStatusHistoryResponse>> getOrderHistory(
            @PathVariable UUID orderId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size
    ) {
        return ApiResponse.<PageResponse<OrderStatusHistoryResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(orderMonitoringService.getOrderHistory(orderId, page, size))
                .build();
    }
}

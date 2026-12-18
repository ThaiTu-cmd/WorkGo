package com.workgo.order.controller.admin;

import com.workgo.order.dto.ApiResponse;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.PreviewSessionRepository;
import com.workgo.order.reppository.RevisionRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/admin/stats")
@RequiredArgsConstructor
public class AdminOrderStatsController {

    private final OrderRepository orderRepository;
    private final RevisionRequestRepository revisionRequestRepository;
    private final PreviewSessionRepository previewSessionRepository;
    private final Clock clock;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> stats() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalOrders", orderRepository.count());
        result.put("inProgressOrders", orderRepository.countByOrderStatus(OrderStatus.IN_PROGRESS));
        result.put("deliveredOrders", orderRepository.countByOrderStatus(OrderStatus.DELIVERED));
        result.put("completedOrders", orderRepository.countByOrderStatus(OrderStatus.COMPLETED));
        result.put("cancelledOrders", orderRepository.countByOrderStatus(OrderStatus.CANCELLED));
        result.put("inputSupportCount", orderRepository.countByInputSupportReasonIsNotNullAndOrderStatus(OrderStatus.CONFIRMED));
        result.put("revisionSupportCount", revisionRequestRepository.countSupportQueue(clock.instant()));
        result.put("previewSupportCount", previewSessionRepository.countByStatus("SUPPORT_REQUIRED"));
        return ApiResponse.<Map<String, Object>>builder().code(1000).result(result).build();
    }
}

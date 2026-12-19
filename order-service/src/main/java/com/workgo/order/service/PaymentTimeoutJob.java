package com.workgo.order.service;


import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.enumeration.PaymentStatus;
import com.workgo.order.reppository.OrderRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class PaymentTimeoutJob {

    OrderRepository orderRepository;
    OrderService orderService;

    @Scheduled(fixedDelay = 60_000)
    public void run() {

        UUID after = null;
        int batchSize = 100;
        List<UUID> orderIds;
        do {
            orderIds = orderRepository.findPendingOrderIds(List.of(OrderStatus.PENDING_PROVIDER, OrderStatus.PENDING_PAYMENT),
                    PaymentStatus.PENDING, after, PageRequest.of(0, batchSize));
            for (UUID orderId : orderIds) {
                try {
                    orderService.expireIfDue(orderId);
                } catch (Exception e) {
                    log.warn("Timeout cancel failed for order {}", orderId, e);
                }
                after = orderId;
            }
        } while (orderIds.size() == batchSize);
    }
}

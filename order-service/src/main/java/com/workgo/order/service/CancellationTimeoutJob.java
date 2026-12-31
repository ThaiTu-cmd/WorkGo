package com.workgo.order.service;


import com.workgo.order.enumeration.CancellationStatus;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.reppository.CancellationRequestRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class CancellationTimeoutJob {

    CancellationRequestRepository cancellationRequestRepository;
    CancellationService cancellationService;
    Clock clock;

    @Scheduled(fixedDelay = 60_000)
    public void run() {

        Instant dueBefore = clock.instant().plus(Duration.ofHours(24));
        UUID after = null;
        int batchSize = 100;
        List<UUID> orderIds;
        do {
            orderIds = cancellationRequestRepository.findDueOrderIds(CancellationStatus.PENDING,
                    List.of(OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS), dueBefore, after, PageRequest.of(0, batchSize));
            for (UUID orderId : orderIds) {
                try {
                    cancellationService.expireIfDue(orderId);
                } catch (Exception e) {
                    log.warn("Cancellation timeout failed for order {}, job will retry", orderId, e);
                }
                after = orderId;
            }
        } while (orderIds.size() == batchSize);
    }
}

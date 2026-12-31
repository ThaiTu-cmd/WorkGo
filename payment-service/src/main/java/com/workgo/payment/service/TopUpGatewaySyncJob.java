package com.workgo.payment.service;

import com.workgo.payment.enumeration.PaymentGateway;
import com.workgo.payment.enumeration.TopUpStatus;
import com.workgo.payment.reppository.WalletTopUpRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Limit;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

//hoi cong cho lenh nap chua co ket qua (IPN bi mat / may dev khong nhan duoc IPN)
@Component
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class TopUpGatewaySyncJob {

    static Duration MIN_AGE = Duration.ofMinutes(2);
    static Duration MAX_AGE = Duration.ofHours(24);
    static Duration QUERY_INTERVAL = Duration.ofMinutes(2);
    static int BATCH_SIZE = 20;

    WalletTopUpRepository walletTopUpRepository;
    TopUpSyncService topUpSyncService;

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void run() {

        List<PaymentGateway> gateways = topUpSyncService.getConfiguredGateways().stream()
                .filter(gateway -> gateway != PaymentGateway.MOCK)
                .toList();

        if (gateways.isEmpty()) {
            return;
        }

        Instant now = Instant.now();
        List<UUID> topUpIds = walletTopUpRepository.findIdsToQuery(
                List.of(TopUpStatus.PENDING, TopUpStatus.UNKNOWN), gateways,
                now.minus(MAX_AGE), now.minus(MIN_AGE), now.minus(QUERY_INTERVAL), Limit.of(BATCH_SIZE));

        for (UUID topUpId : topUpIds) {
            try {
                topUpSyncService.syncWithGateway(topUpId);
            } catch (Exception e) {
                log.warn("Sync top-up {} failed: {}", topUpId, e.getClass().getSimpleName());
            }
        }
    }

}

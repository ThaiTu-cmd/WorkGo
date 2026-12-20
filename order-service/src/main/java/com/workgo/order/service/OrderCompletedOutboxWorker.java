package com.workgo.order.service;

import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.enumeration.PaymentStatus;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.client.IdentityClient;
import com.workgo.order.reppository.client.TrustClient;
import feign.FeignException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import java.util.List;

@Component @RequiredArgsConstructor @Slf4j
public class OrderCompletedOutboxWorker {
    public static final List<PaymentStatus> SETTLED_PAYMENT_STATUSES =
            List.of(PaymentStatus.RELEASED, PaymentStatus.CASH_SETTLED);
    private final OrderCompletedOutboxStore store;
    private final TrustClient client;
    private final OrderRepository orders;
    private final IdentityClient identity;

    // HTTP is deliberately outside the short database claim/result transactions.
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @Scheduled(fixedDelayString = "${order.trust-outbox.poll-millis:5000}")
    public void deliver() {
        for (String id : store.due()) {
            var claim = store.claim(id);
            if (claim == null) continue;
            String step = "Trust";
            try (var trace=com.workgo.order.configuration.CorrelationTrace.use(claim.correlationId())) {
                var ack = client.orderCompleted(claim.payload());
                if (ack == null || ack.getCode() != 1000) {
                    store.finish(claim, false, false, "Invalid Trust acknowledgement");
                    continue;
                }
                step = "Identity";
                int completedCount = Math.toIntExact(orders.countByProviderIdAndOrderStatusAndPaymentStatusIn(
                        claim.payload().providerId(), OrderStatus.COMPLETED, SETTLED_PAYMENT_STATUSES));
                var profile = identity.updateCompletedOrderCount(
                        claim.payload().providerId(),
                        new IdentityClient.CompletedOrderCountRequest(completedCount));
                if (profile == null || !claim.payload().providerId().equals(profile.getProviderProfileId())) {
                    store.finish(claim, false, true, "Invalid Identity completed-order acknowledgement");
                    continue;
                }
                store.finish(claim, true, false, null);
            } catch (FeignException e) {
                // 409/5018 is a retryable concurrent-inbox conflict; 409/5017 is permanent.
                boolean concurrent = "Trust".equals(step) && e.status() == 409 && isConcurrentConflict(e);
                store.finish(claim, false, e.status() < 0 || e.status() >= 500 || e.status() == 429 || concurrent,
                        step + " HTTP " + e.status());
            } catch (RuntimeException e) {
                store.finish(claim, false, true, step + " delivery " + e.getClass().getSimpleName());
                log.warn("{} delivery failed for event {}", step, id);
            }
        }
    }

    public static boolean isConcurrentConflict(FeignException e) {
        try { return new com.fasterxml.jackson.databind.ObjectMapper().readTree(e.contentUTF8()).path("code").asInt() == 5018; }
        catch (Exception ignored) { return false; }
    }
}

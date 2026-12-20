package com.workgo.order.operations;

import com.workgo.order.configuration.CorrelationTrace;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.reppository.OrderCompletedOutboxRepository;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.client.IdentityClient;
import com.workgo.order.reppository.client.TrustClient;
import com.workgo.order.service.OrderCompletedOutboxStore;
import com.workgo.order.service.OrderCompletedOutboxWorker;
import feign.FeignException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Selective rollout reconciliation for race-failed 400 outbox rows and settled completed-order counts. */
@RestController
@RequiredArgsConstructor
@Slf4j
@RequestMapping("/internal/operations")
public class OrderCompletedOutboxOperations {
    private static final String FAILED = "FAILED";
    private static final String TRUST_HTTP_400 = "Trust HTTP 400";
    private static final int MAX_DIAGNOSTICS = 50;

    private final OrderCompletedOutboxRepository outbox;
    private final OrderCompletedOutboxStore store;
    private final OrderRepository orders;
    private final TrustClient trust;
    private final IdentityClient identity;

    public record OutboxReport(long totalFailed400, long eligible, long notReady, int attempted,
                               int sent, int stillRejected, int transientFailed, List<String> rejectedEventIds) {}

    public record CountReport(int providersInPage, int synced, int failed, UUID nextAfterProviderId) {}

    public record ReconcileReport(boolean dryRun, OutboxReport outbox, CountReport counts) {}

    @PostMapping("/order-completed/reconcile")
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ReconcileReport reconcile(@RequestParam(defaultValue = "true") boolean dryRun,
                                     @RequestParam(defaultValue = "200") int limit,
                                     @RequestParam(required = false) UUID afterProviderId) {
        int boundedLimit = Math.max(1, Math.min(1000, limit));
        var outboxReport = reconcileOutbox(dryRun, boundedLimit);
        var countReport = syncProviderCounts(dryRun, boundedLimit, afterProviderId);
        return new ReconcileReport(dryRun, outboxReport, countReport);
    }

    private OutboxReport reconcileOutbox(boolean dryRun, int limit) {
        long totalFailed400 = outbox.countByStatusAndLastError(FAILED, TRUST_HTTP_400);
        long eligible = outbox.countRaceFailedCandidates();
        long notReady = Math.max(0, totalFailed400 - eligible);
        if (dryRun || eligible == 0) {
            return new OutboxReport(totalFailed400, eligible, notReady, 0, 0, 0, 0, List.of());
        }
        int attempted = 0;
        int sent = 0;
        int stillRejected = 0;
        int transientFailed = 0;
        List<String> rejectedEventIds = new ArrayList<>();
        for (String eventId : outbox.findRaceFailedCandidates(PageRequest.of(0, limit))) {
            var event = outbox.findById(eventId).orElse(null);
            if (event == null || !FAILED.equals(event.getStatus()) || !TRUST_HTTP_400.equals(event.getLastError())) {
                continue;
            }
            attempted++;
            String correlation = event.getCorrelationId() == null ? "reconcile-" + eventId : event.getCorrelationId();
            try (var trace = CorrelationTrace.use(correlation)) {
                var ack = trust.orderCompleted(event.payload());
                if (ack != null && ack.getCode() == 1000) {
                    if (store.markReconciledSent(eventId)) sent++;
                } else {
                    stillRejected++;
                    recordRejected(rejectedEventIds, eventId);
                }
            } catch (FeignException e) {
                boolean permanent = e.status() == 400
                        || (e.status() == 409 && !OrderCompletedOutboxWorker.isConcurrentConflict(e));
                if (permanent) {
                    stillRejected++;
                    recordRejected(rejectedEventIds, eventId);
                } else {
                    transientFailed++;
                }
                log.warn("Outbox reconcile Trust HTTP {} for event {}", e.status(), eventId);
            } catch (RuntimeException e) {
                transientFailed++;
                log.warn("Outbox reconcile failed for event {}: {}", eventId, e.getClass().getSimpleName());
            }
        }
        return new OutboxReport(totalFailed400, eligible, notReady, attempted, sent, stillRejected,
                transientFailed, rejectedEventIds);
    }

    private CountReport syncProviderCounts(boolean dryRun, int limit, UUID afterProviderId) {
        var rows = orders.findProviderCompletedCounts(
                OrderStatus.COMPLETED, OrderCompletedOutboxWorker.SETTLED_PAYMENT_STATUSES,
                afterProviderId, PageRequest.of(0, limit));
        UUID nextAfter = rows.size() == limit ? rows.get(rows.size() - 1).getProviderId() : null;
        if (dryRun || rows.isEmpty()) {
            return new CountReport(rows.size(), 0, 0, nextAfter);
        }
        int synced = 0;
        int failed = 0;
        for (var row : rows) {
            try {
                int completedCount = Math.toIntExact(row.getCompletedCount());
                var profile = identity.updateCompletedOrderCount(
                        row.getProviderId(), new IdentityClient.CompletedOrderCountRequest(completedCount));
                if (profile != null && row.getProviderId().equals(profile.getProviderProfileId())) {
                    synced++;
                } else {
                    failed++;
                }
            } catch (RuntimeException e) {
                failed++;
                log.warn("Completed-order count backfill failed for provider {}: {}",
                        row.getProviderId(), e.getClass().getSimpleName());
            }
        }
        return new CountReport(rows.size(), synced, failed, nextAfter);
    }

    private void recordRejected(List<String> rejectedEventIds, String eventId) {
        if (rejectedEventIds.size() < MAX_DIAGNOSTICS) rejectedEventIds.add(eventId);
    }
}

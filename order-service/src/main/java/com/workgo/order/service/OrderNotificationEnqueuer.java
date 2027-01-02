package com.workgo.order.service;

import com.workgo.order.entity.Order;
import com.workgo.order.entity.OrderInputNotice;
import com.workgo.order.reppository.OrderInputNoticeRepository;
import com.workgo.order.reppository.client.IdentityClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.UUID;

/**
 * Enqueues order lifecycle notifications into the durable notice outbox
 * ({@code order_input_notices}) that OrderInputJob already delivers with
 * retry. Recipients are always user ids: provider profile ids are resolved
 * through identity-service first, because communication-service lists
 * notifications by the JWT userId claim.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrderNotificationEnqueuer {

    private final OrderInputNoticeRepository notices;
    private final IdentityClient identityClient;
    private final Clock clock;

    public void enqueueToProvider(Order order, String type, String discriminator) {
        if (order == null) return;
        UUID userId = resolveProviderUserId(order.getProviderId());
        if (userId == null) {
            log.warn("Skipping {} notification for order {}: provider {} userId unresolved",
                    type, order.getOrderId(), order.getProviderId());
            return;
        }
        enqueue(order.getOrderId(), userId, type, discriminator);
    }

    public void enqueueToClient(Order order, String type, String discriminator) {
        if (order == null) return;
        enqueue(order.getOrderId(), order.getClientId(), type, discriminator);
    }

    public void enqueue(UUID orderId, UUID recipientId, String type, String discriminator) {
        if (orderId == null || recipientId == null || type == null || type.isBlank()) return;
        String key = orderId + ":" + type + ":" + recipientId + ":" + (discriminator == null ? "" : discriminator);
        UUID id = UUID.nameUUIDFromBytes(key.getBytes(StandardCharsets.UTF_8));
        if (notices.existsById(id)) return;
        notices.save(OrderInputNotice.builder()
                .id(id)
                .orderId(orderId)
                .recipientId(recipientId)
                .type(type)
                .nextAttemptAt(clock.instant())
                .build());
    }

    public UUID resolveProviderUserId(UUID providerProfileId) {
        if (providerProfileId == null) return null;
        try {
            var profile = identityClient.getProviderProfile(providerProfileId);
            if (profile != null && providerProfileId.equals(profile.getProviderProfileId())) {
                return profile.getUserId();
            }
        } catch (RuntimeException ex) {
            log.warn("Failed to resolve provider userId for profile {}", providerProfileId, ex);
        }
        return null;
    }
}

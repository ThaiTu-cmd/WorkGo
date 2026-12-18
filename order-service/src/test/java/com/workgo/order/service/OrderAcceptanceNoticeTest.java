package com.workgo.order.service;

import com.workgo.order.dto.ApiResponse;
import com.workgo.order.entity.Order;
import com.workgo.order.entity.OrderInputNotice;
import com.workgo.order.reppository.OrderInputNoticeRepository;
import com.workgo.order.reppository.client.OrderNotificationClient;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderAcceptanceNoticeTest {
    @Mock OrderInputNoticeRepository notices;
    @Mock OrderNotificationClient communication;
    @Mock Clock clock;
    @InjectMocks OrderInputSupportService service;

    @Test void acceptedOrderQueuesAndAcknowledgesClientNotification() {
        UUID orderId=UUID.randomUUID(), clientId=UUID.randomUUID();
        Instant now=Instant.parse("2026-12-18T00:00:00Z");
        when(clock.instant()).thenReturn(now);
        Order order=Order.builder().orderId(orderId).clientId(clientId).build();
        service.enqueueAccepted(order);
        var saved=org.mockito.ArgumentCaptor.forClass(OrderInputNotice.class);
        verify(notices).save(saved.capture());
        OrderInputNotice notice=saved.getValue();
        assertEquals(clientId,notice.getRecipientId());
        assertEquals("ORDER_PROVIDER_ACCEPTED",notice.getType());
        when(notices.lock(notice.getId())).thenReturn(Optional.of(notice));
        when(communication.send(any())).thenAnswer(call -> {
            OrderNotificationClient.Notice sent=call.getArgument(0);
            assertEquals(notice.getId().toString(),sent.eventId());
            assertEquals(clientId,sent.recipientId());
            return ApiResponse.<OrderNotificationClient.Ack>builder().code(1000)
                    .result(new OrderNotificationClient.Ack(UUID.randomUUID(),clientId,sent.type(),"ORDER",orderId)).build();
        });
        service.deliver(notice.getId());
        assertEquals(now,notice.getAcknowledgedAt());
    }
}

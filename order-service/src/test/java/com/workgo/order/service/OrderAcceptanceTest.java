package com.workgo.order.service;

import com.workgo.order.entity.Order;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.OnsiteExecution;
import com.workgo.order.enumeration.ExecutionType;
import com.workgo.order.enumeration.PaymentStatus;
import com.workgo.order.reppository.ExecutionRepository;
import com.workgo.order.reppository.OnsiteExecutionRepository;
import com.workgo.order.reppository.client.CatalogClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.encrypt.TextEncryptor;
import org.springframework.test.util.ReflectionTestUtils;
import com.workgo.order.dto.request.PaymentConfirmedRequest;
import com.workgo.order.enumeration.OrderPaymentMethod;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.mapper.OrderMapper;
import com.workgo.order.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderAcceptanceTest {
    @Mock OrderRepository orders;
    @Mock OrderStatusService statuses;
    @Mock OrderInputSupportService notices;
    @Mock TokenUtils tokens;
    @Mock OrderMapper mapper;
    @Mock java.time.Clock clock;
    @Mock ExecutionRepository executions;
    @Mock OnsiteExecutionRepository onsiteExecutions;
    @Mock CatalogClient catalog;
    @Mock PasswordEncoder encoder;
    @Mock TextEncryptor encryptor;
    @Mock OrderInputService inputs;
    @Mock CancellationService cancellations;
    @Mock ProviderFinancialEligibility eligibility;
    @InjectMocks OrderService service;

    @Test void providerAcceptanceOpensPaymentAndIsIdempotent() {
        UUID id=UUID.randomUUID(), provider=UUID.randomUUID(), client=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(provider).clientId(client)
                .paymentMethod(OrderPaymentMethod.WALLET).orderStatus(OrderStatus.PENDING_PROVIDER).build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.hasRole("ROLE_PROVIDER")).thenReturn(true);
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(provider);
        when(tokens.getCurrentUserId()).thenReturn(UUID.randomUUID());
        when(clock.instant()).thenReturn(java.time.Instant.parse("2026-12-18T00:00:00Z"));
        when(mapper.toOrderResponse(order)).thenAnswer(call -> com.workgo.order.dto.response.OrderResponse.builder().orderStatus(order.getOrderStatus()).build());
        doAnswer(call -> { order.setOrderStatus(OrderStatus.PENDING_PAYMENT); return null; })
                .when(statuses).transition(eq(order), eq(OrderStatus.PENDING_PAYMENT), any(), any());

        assertEquals(OrderStatus.PENDING_PAYMENT,service.acceptOrder(id).getOrderStatus());
        assertEquals(OrderStatus.PENDING_PAYMENT,service.acceptOrder(id).getOrderStatus());
        verify(statuses,times(1)).transition(eq(order),eq(OrderStatus.PENDING_PAYMENT),any(),any());
        verify(notices,times(1)).enqueueAccepted(order);
    }

    @Test void differentProviderCannotAccept() {
        UUID id=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(UUID.randomUUID())
                .orderStatus(OrderStatus.PENDING_PROVIDER).build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.hasRole("ROLE_PROVIDER")).thenReturn(true);
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(UUID.randomUUID());
        assertThrows(com.workgo.order.exception.AppException.class,()->service.acceptOrder(id));
        verifyNoInteractions(statuses,notices);
    }

    @Test void paymentCallbackCannotConfirmBeforeProviderAcceptance() {
        UUID id=UUID.randomUUID();
        Order order=Order.builder().orderId(id).orderStatus(OrderStatus.PENDING_PROVIDER)
                .paymentStatus(com.workgo.order.enumeration.PaymentStatus.PENDING).build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        PaymentConfirmedRequest request=new PaymentConfirmedRequest();
        request.setPaymentId(UUID.randomUUID());
        assertThrows(com.workgo.order.exception.AppException.class,()->service.confirmPayment(id,request));
        verifyNoInteractions(statuses);
    }

    @Test void walletPaymentConfirmationStartsOnlyAfterAcceptance() {
        UUID id=UUID.randomUUID(), payment=UUID.randomUUID();
        java.time.Instant now=java.time.Instant.parse("2026-12-18T00:10:00Z");
        Order order=Order.builder().orderId(id).orderStatus(OrderStatus.PENDING_PAYMENT)
                .paymentStatus(PaymentStatus.PENDING).paymentMethod(OrderPaymentMethod.WALLET)
                .executionType(ExecutionType.DIGITAL).providerAcceptedAt(now.minusSeconds(60)).build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(clock.instant()).thenReturn(now);
        ReflectionTestUtils.setField(service,"paymentTimeoutMinutes",30L);
        doAnswer(call -> { order.setOrderStatus(OrderStatus.CONFIRMED); return null; })
                .when(statuses).transition(eq(order),eq(OrderStatus.CONFIRMED),any(),any());
        var response=service.confirmPayment(id,PaymentConfirmedRequest.builder().paymentId(payment).build());
        assertEquals(OrderStatus.CONFIRMED,response.getOrderStatus());
        assertEquals(PaymentStatus.SUCCEEDED,order.getPaymentStatus());
        verify(inputs).tryStart(id);
    }

    @Test void onsiteCashNeedsProviderAcceptanceBeforeConfirmation() {
        UUID id=UUID.randomUUID(), provider=UUID.randomUUID(), slot=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(provider).clientId(UUID.randomUUID())
                .paymentMethod(OrderPaymentMethod.CASH).paymentStatus(PaymentStatus.CASH_ON_SITE)
                .executionType(ExecutionType.ONSITE).orderStatus(OrderStatus.PENDING_PROVIDER).build();
        Execution execution=Execution.builder().executionId(UUID.randomUUID()).order(order).build();
        OnsiteExecution onsite=OnsiteExecution.builder().execution(execution).bookingSlotId(slot).build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.hasRole("ROLE_PROVIDER")).thenReturn(true);
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(provider);
        when(tokens.getCurrentUserId()).thenReturn(UUID.randomUUID());
        when(executions.findByOrder_OrderId(id)).thenReturn(Optional.of(execution));
        when(onsiteExecutions.findByExecution_ExecutionId(execution.getExecutionId())).thenReturn(Optional.of(onsite));
        when(encoder.encode(anyString())).thenReturn("hash");
        when(encryptor.encrypt(anyString())).thenReturn("encrypted");
        when(onsiteExecutions.save(onsite)).thenReturn(onsite);
        when(clock.instant()).thenReturn(java.time.Instant.parse("2026-12-18T00:00:00Z"));
        when(mapper.toOrderResponse(order)).thenAnswer(call -> com.workgo.order.dto.response.OrderResponse.builder().orderStatus(order.getOrderStatus()).build());
        doAnswer(call -> { order.setOrderStatus(OrderStatus.CONFIRMED); return null; })
                .when(statuses).transition(eq(order),eq(OrderStatus.CONFIRMED),any(),any());
        assertEquals(OrderStatus.CONFIRMED,service.acceptOrder(id).getOrderStatus());
        assertNotNull(order.getProviderAcceptedAt());
        assertNull(onsite.getSlotHoldExpiresAt());
        verify(catalog).confirmSlot(eq(slot),any());
        verify(notices).enqueueAccepted(order);
    }
}

package com.workgo.order.service;

import com.workgo.order.dto.request.CheckinRequest;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.OnsiteExecution;
import com.workgo.order.entity.Order;
import com.workgo.order.enumeration.*;
import com.workgo.order.exception.AppException;
import com.workgo.order.reppository.*;
import com.workgo.order.mapper.ExecutionMapper;
import com.workgo.order.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.UUID;
import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OnsiteCashStartTest {
    @Mock OrderRepository orders;
    @Mock ExecutionRepository executions;
    @Mock OnsiteExecutionRepository onsiteExecutions;
    @Mock OrderStatusService statuses;
    @Mock OrderInputService inputs;
    @Mock TokenUtils tokens;
    @Mock PasswordEncoder encoder;
    @Mock java.time.Clock clock;
    @Mock ExecutionMapper mapper;
    @InjectMocks OnsiteFlowService service;

    @Test void providerCannotStartCashOrderBeforeReceivingPayment() {
        UUID id=UUID.randomUUID(), provider=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(provider).executionType(ExecutionType.ONSITE)
                .paymentMethod(OrderPaymentMethod.CASH).orderStatus(OrderStatus.CONFIRMED).build();
        Execution execution=Execution.builder().executionId(UUID.randomUUID()).order(order).build();
        OnsiteExecution onsite=OnsiteExecution.builder().execution(execution)
                .status(OnsiteExecutionStatus.SCHEDULED).checkinCodeHash("hash").build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(provider);
        when(executions.findByOrder_OrderId(id)).thenReturn(Optional.of(execution));
        when(onsiteExecutions.findByExecution_ExecutionId(execution.getExecutionId())).thenReturn(Optional.of(onsite));
        when(encoder.matches("123456","hash")).thenReturn(true);
        assertThrows(AppException.class,()->service.checkin(id,CheckinRequest.builder().code("123456").build()));
        verify(statuses,never()).transition(any(),any(),any(),any());
    }

    @Test void fullCashReceiptBeforeCheckinAllowsWorkToStart() {
        UUID id=UUID.randomUUID(), provider=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(provider).executionType(ExecutionType.ONSITE)
                .paymentMethod(OrderPaymentMethod.CASH).paymentStatus(PaymentStatus.CASH_ON_SITE)
                .totalAmount(BigDecimal.valueOf(100)).orderStatus(OrderStatus.CONFIRMED).build();
        Execution execution=Execution.builder().executionId(UUID.randomUUID()).order(order).build();
        OnsiteExecution onsite=OnsiteExecution.builder().execution(execution)
                .status(OnsiteExecutionStatus.SCHEDULED).checkinCodeHash("hash").build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(provider);
        when(executions.findByOrder_OrderId(id)).thenReturn(Optional.of(execution));
        when(onsiteExecutions.findByExecution_ExecutionId(execution.getExecutionId())).thenReturn(Optional.of(onsite));
        when(clock.instant()).thenReturn(java.time.Instant.parse("2026-12-18T00:00:00Z"));
        when(encoder.matches("123456","hash")).thenReturn(true);
        service.confirmCashReceived(id,BigDecimal.valueOf(100));
        assertNotNull(onsite.getCashReceivedAt());
        assertDoesNotThrow(()->service.checkin(id,CheckinRequest.builder().code("123456").build()));
        verify(statuses).transition(eq(order),eq(OrderStatus.IN_PROGRESS),any(),eq(RoleName.PROVIDER));
    }
}

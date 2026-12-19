package com.workgo.order.service;

import com.workgo.order.dto.request.CheckinRequest;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.OnsiteExecution;
import com.workgo.order.entity.Order;
import com.workgo.order.entity.OrderAgreementVersion;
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
import java.time.Instant;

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

    @Test void providerCanStartCashOrderBeforeReceivingPayment() {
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
        assertDoesNotThrow(()->service.checkin(id,CheckinRequest.builder().code("123456").build()));
        verify(statuses).transition(eq(order),eq(OrderStatus.IN_PROGRESS),any(),eq(RoleName.PROVIDER));
    }

    @Test void providerCannotRecordCashReceiptBeforeWorkStarts() {
        UUID id=UUID.randomUUID(), provider=UUID.randomUUID();
        Order order=Order.builder().orderId(id).providerId(provider).executionType(ExecutionType.ONSITE)
                .paymentMethod(OrderPaymentMethod.CASH).paymentStatus(PaymentStatus.CASH_ON_SITE)
                .totalAmount(BigDecimal.valueOf(100)).orderStatus(OrderStatus.CONFIRMED).build();
        Execution execution=Execution.builder().executionId(UUID.randomUUID()).order(order).build();
        OnsiteExecution onsite=OnsiteExecution.builder().execution(execution)
                .status(OnsiteExecutionStatus.SCHEDULED).checkinCodeHash("hash").build();
        when(orders.findByIdForUpdate(id)).thenReturn(Optional.of(order));
        when(tokens.getCurrentProviderIdOrNull()).thenReturn(provider);
        assertThrows(AppException.class,()->service.confirmCashReceived(id,BigDecimal.valueOf(100)));
        assertNull(onsite.getCashReceivedAt());
        verify(statuses,never()).transition(any(),any(),any(),any());
    }

    @Test void cashOrderStartsWithProviderConfirmationOnItsFirstAgreement() {
        var snapshots = mock(OrderSnapshotRepository.class);
        var versions = mock(OrderAgreementVersionRepository.class);
        var agreements = new OrderAgreementService(null, snapshots, versions, null, null, null,
                null, null, null, null, clock);
        Instant placedAt = Instant.parse("2026-12-18T00:00:00Z");
        Order order = Order.builder().orderId(UUID.randomUUID()).executionType(ExecutionType.ONSITE)
                .sourceType(SourceType.SERVICE).paymentMethod(OrderPaymentMethod.CASH).placedAt(placedAt).build();
        when(versions.save(any())).thenAnswer(call -> call.getArgument(0));

        assertEquals(placedAt, agreements.currentVersion(order).getProviderConfirmedAt());
    }

    @Test void acceptanceConfirmsPreviouslyViewedWalletAgreementInPlace() {
        var versions = mock(OrderAgreementVersionRepository.class);
        var agreements = new OrderAgreementService(null, null, versions, null, null, null,
                null, null, null, null, clock);
        UUID id = UUID.randomUUID();
        Instant acceptedAt = Instant.parse("2026-12-18T00:10:00Z");
        Order order = Order.builder().orderId(id).sourceType(SourceType.SERVICE).paymentMethod(OrderPaymentMethod.WALLET)
                .providerAcceptedAt(acceptedAt).build();
        var original = OrderAgreementVersion.builder().orderId(id).versionNo(1).build();
        when(versions.findTopByOrderIdOrderByVersionNoDesc(id)).thenReturn(Optional.of(original));

        var confirmed = agreements.currentVersion(order);
        assertEquals(1, confirmed.getVersionNo());
        assertEquals(acceptedAt, confirmed.getProviderConfirmedAt());
        verify(versions).confirmInitialVersion(id, acceptedAt);
        verify(versions, never()).save(any());
    }
}

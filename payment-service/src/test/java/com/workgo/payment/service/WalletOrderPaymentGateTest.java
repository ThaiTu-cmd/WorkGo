package com.workgo.payment.service;

import com.workgo.payment.dto.response.client.OrderPaymentInfoResponse;
import com.workgo.payment.enumeration.client.OrderPaymentMethod;
import com.workgo.payment.enumeration.client.OrderStatus;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.reppository.EscrowAccountRepository;
import com.workgo.payment.reppository.client.OrderClient;
import com.workgo.payment.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WalletOrderPaymentGateTest {
    @Mock EscrowAccountRepository escrows;
    @Mock OrderClient orders;
    @Mock TokenUtils tokens;
    @InjectMocks WalletOrderPaymentService payments;

    @Test void walletCannotBeHeldBeforeProviderAccepts() {
        UUID id=UUID.randomUUID(), client=UUID.randomUUID();
        when(tokens.getCurrentUserId()).thenReturn(client);
        when(escrows.findByOrderId(id)).thenReturn(Optional.empty());
        when(orders.getPaymentInfo(id)).thenReturn(OrderPaymentInfoResponse.builder()
                .orderId(id).clientId(client).paymentMethod(OrderPaymentMethod.WALLET)
                .orderStatus(OrderStatus.PENDING_PROVIDER).build());
        assertThrows(AppException.class,()->payments.payOrder(id));
        verify(escrows,never()).save(any());
    }
}

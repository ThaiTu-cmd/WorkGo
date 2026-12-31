package com.workgo.payment.dto.gateway;

import com.workgo.payment.enumeration.PaymentGateway;

import java.time.Instant;

//ban chup (khong phai entity) de khong giu WalletTopUp cu trong persistence context
public record TopUpQueryTarget(String topUpCode, PaymentGateway gateway, Long amount, String currency,
                               Instant createdAt, Instant expiresAt) {
}

package com.workgo.payment.service.gateway;

import com.workgo.payment.dto.gateway.GatewayCallbackResult;
import com.workgo.payment.dto.gateway.GatewayCharge;
import com.workgo.payment.dto.gateway.GatewayCreateResult;
import com.workgo.payment.dto.gateway.GatewayRefundResult;
import com.workgo.payment.entity.Payment;
import com.workgo.payment.entity.Refund;
import com.workgo.payment.enumeration.PaymentGateway;

import java.util.Map;
import java.util.Optional;

public interface PaymentGatewayClient {

    PaymentGateway supports();

    boolean isConfigured();

    //hoi thang cong; empty = chua co ket qua cuoi cung
    default Optional<GatewayCallbackResult> queryPayment(GatewayCharge charge) {
        return Optional.empty();
    }

    /** Reject invalid gateway bounds before reserving an UNKNOWN top-up row. */
    default void validateCharge(long amount, String currency) {}

    GatewayCreateResult createPayment(GatewayCharge charge, String clientIp);

    GatewayCallbackResult verifyCallback(Map<String, String> params);

    // A reference is only a lookup key. Unsupported authoritative lookup fails closed.
    default GatewayCallbackResult verifyExternalResult(String reference) {
        throw new com.workgo.payment.exception.AppException(
                com.workgo.payment.exception.ErrorCode.TOP_UP_RESOLVE_INVALID);
    }

    GatewayRefundResult refund(Payment payment, Refund refund);

}

package com.workgo.payment.service;

import com.workgo.payment.dto.gateway.GatewayCallbackResult;
import com.workgo.payment.dto.gateway.GatewayCharge;
import com.workgo.payment.dto.gateway.TopUpQueryTarget;
import com.workgo.payment.dto.response.TopUpResponse;
import com.workgo.payment.enumeration.PaymentGateway;
import com.workgo.payment.enumeration.TopUpStatus;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.reppository.WalletTopUpRepository;
import com.workgo.payment.service.gateway.PaymentGatewayClient;
import com.workgo.payment.utils.TokenUtils;
import jakarta.persistence.EntityManager;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

//khong @Transactional o day: goi cong phai nam ngoai transaction
@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@Slf4j
public class TopUpSyncService {

    static List<TopUpStatus> OPEN_STATUSES = List.of(TopUpStatus.PENDING, TopUpStatus.UNKNOWN);
    static Duration MIN_QUERY_INTERVAL = Duration.ofSeconds(10);

    WalletTopUpRepository walletTopUpRepository;
    TopUpService topUpService;
    Map<PaymentGateway, PaymentGatewayClient> gatewayClients;
    TokenUtils tokenUtils;
    EntityManager entityManager;

    public TopUpResponse syncMyTopUp(UUID topUpId) {

        //exists, khong load entity: handleCallback phai doc ban moi nhat duoi khoa
        if (!walletTopUpRepository.existsByTopUpIdAndUserId(topUpId, tokenUtils.getCurrentUserId())) {
            throw new AppException(ErrorCode.TOP_UP_NOT_FOUND);
        }

        syncWithGateway(topUpId);

        return topUpService.getMyTopUp(topUpId);
    }

    public void syncWithGateway(UUID topUpId) {

        Instant now = Instant.now();

        if (walletTopUpRepository.claimForGatewayQuery(topUpId, now, now.minus(MIN_QUERY_INTERVAL),
                OPEN_STATUSES, PaymentGateway.MOCK) == 0) {
            return;
        }

        TopUpQueryTarget target = walletTopUpRepository.findQueryTarget(topUpId).orElseThrow();
        PaymentGatewayClient client = gatewayClients.get(target.gateway());

        if (client == null || !client.isConfigured()) {
            return;
        }

        try {
            client.queryPayment(GatewayCharge.builder()
                            .code(target.topUpCode())
                            .amount(BigDecimal.valueOf(target.amount()))
                            .currency(target.currency())
                            .createdAt(target.createdAt())
                            .expiresAt(target.expiresAt())
                            .build())
                    .ifPresent(result -> apply(target.gateway(), result));
        } catch (Exception e) {
            log.warn("Sync top-up {} failed: {}", target.topUpCode(), e.getClass().getSimpleName());
        }
    }

    public List<PaymentGateway> getConfiguredGateways() {

        return Arrays.stream(new PaymentGateway[]{PaymentGateway.VNPAY, PaymentGateway.MOMO, PaymentGateway.MOCK})
                .filter(gateway -> gatewayClients.containsKey(gateway) && gatewayClients.get(gateway).isConfigured())
                .toList();
    }

    //=====================================

    //cung duong voi IPN: khoa dong, idempotent
    private void apply(PaymentGateway gateway, GatewayCallbackResult result) {

        try {
            topUpService.handleCallback(gateway, result);
        } catch (RuntimeException e) {
            //transaction da rollback, bo entity da sua do trong request (open-in-view)
            entityManager.clear();
            throw e;
        }
    }

}

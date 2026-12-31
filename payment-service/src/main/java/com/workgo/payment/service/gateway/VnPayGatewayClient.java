package com.workgo.payment.service.gateway;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.payment.configuration.VnPayProperties;
import com.workgo.payment.dto.gateway.GatewayCallbackResult;
import com.workgo.payment.dto.gateway.GatewayCharge;
import com.workgo.payment.dto.gateway.GatewayCreateResult;
import com.workgo.payment.dto.gateway.GatewayRefundResult;
import com.workgo.payment.entity.Payment;
import com.workgo.payment.entity.Refund;
import com.workgo.payment.enumeration.PaymentGateway;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.reppository.client.VnPayClient;
import com.workgo.payment.utils.HmacUtils;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Component
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class VnPayGatewayClient implements PaymentGatewayClient {

    //gio Viet Nam (sample java cua vnpay dung Etc/GMT+7 la sai, do la UTC-7)
    static DateTimeFormatter VNPAY_DATE = DateTimeFormatter
            .ofPattern("yyyyMMddHHmmss")
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));

    static String SUCCESS_CODE = "00";

    VnPayProperties properties;
    VnPayClient vnPayClient;
    ObjectMapper objectMapper;

    @Override
    public PaymentGateway supports() {
        return PaymentGateway.VNPAY;
    }

    @Override
    public boolean isConfigured() {
        return !isBlank(properties.getTmnCode()) && !isBlank(properties.getHashSecret());
    }

    @Override
    public GatewayCreateResult createPayment(GatewayCharge charge, String clientIp) {

        assertConfigured();

        if (!"VND".equals(charge.getCurrency())) {
            throw new IllegalStateException("VNPay only supports VND");
        }

        Map<String, String> params = new HashMap<>();
        params.put("vnp_Version", "2.1.0");
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", properties.getTmnCode());
        params.put("vnp_Amount", charge.getAmount().movePointRight(2).setScale(0, RoundingMode.DOWN).toPlainString());
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_TxnRef", charge.getCode());
        params.put("vnp_OrderInfo", charge.getDescription());
        params.put("vnp_OrderType", "other");
        params.put("vnp_Locale", "vn");
        params.put("vnp_ReturnUrl", properties.getReturnUrl());
        params.put("vnp_IpAddr", clientIp == null ? "127.0.0.1" : clientIp);
        params.put("vnp_CreateDate", VNPAY_DATE.format(charge.getCreatedAt()));
        params.put("vnp_ExpireDate", VNPAY_DATE.format(charge.getExpiresAt()));
        params.put("vnp_BankCode", resolveBankCode(charge));

        String query = buildQuery(params);

        return GatewayCreateResult.builder()
                .paymentUrl(properties.getPayUrl() + "?" + query + "&vnp_SecureHash=" + sign(query))
                .build();
    }

    @Override
    public GatewayCallbackResult verifyCallback(Map<String, String> params) {

        assertConfigured();

        String secureHash = params.get("vnp_SecureHash");

        //chi ky tren cac field vnp_, bo 2 field chu ky
        Map<String, String> fields = params.entrySet().stream()
                .filter(entry -> entry.getKey().startsWith("vnp_"))
                .filter(entry -> !entry.getKey().equals("vnp_SecureHash")
                        && !entry.getKey().equals("vnp_SecureHashType"))
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));

        if (secureHash == null || !MessageDigest.isEqual(
                secureHash.toLowerCase().getBytes(StandardCharsets.UTF_8),
                sign(buildQuery(fields)).getBytes(StandardCharsets.UTF_8))) {
            throw new AppException(ErrorCode.GATEWAY_INVALID_SIGNATURE);
        }

        String responseCode = params.get("vnp_ResponseCode");
        boolean success = SUCCESS_CODE.equals(responseCode)
                && SUCCESS_CODE.equals(params.get("vnp_TransactionStatus"));

        if (!properties.getTmnCode().equals(params.get("vnp_TmnCode")) || (params.containsKey("vnp_CurrCode") && !"VND".equals(params.get("vnp_CurrCode")))) {
            throw new AppException(ErrorCode.TOP_UP_SOURCE_MISMATCH);
        }

        return GatewayCallbackResult.builder()
                .verified(true).currency("VND").merchant(properties.getTmnCode())
                .paymentCode(params.get("vnp_TxnRef"))
                .success(success)
                .amount(new BigDecimal(params.get("vnp_Amount")).movePointLeft(2))
                .gatewayTxnId(params.get("vnp_TransactionNo"))
                .failureCode(success ? null : "VNPAY_" + responseCode)
                .failureMessage(success ? null : "VNPay response code " + responseCode)
                .rawResponse(new TreeMap<>(params).toString())
                .build();
    }

    //querydr: hoi thang vnpay khi IPN khong toi. Loi gi cung tra empty, khong ket luan that bai
    @Override
    public Optional<GatewayCallbackResult> queryPayment(GatewayCharge charge) {

        if (!isConfigured()) {
            return Optional.empty();
        }

        try {
            String body = vnPayClient.transaction(buildQueryRequest(charge));
            return readQueryResponse(charge, body);
        } catch (Exception e) {
            //khong log message: co the chua noi dung response
            log.warn("VNPay querydr {} failed: {}", charge.getCode(), e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    //PLANNED: goi api refund (vnp_Command=refund), tam thoi de FAILED cho admin hoan tay
    @Override
    public GatewayRefundResult refund(Payment payment, Refund refund) {
        return GatewayRefundResult.builder()
                .success(false)
                .failureMessage("VNPay refund is not supported yet, admin must refund manually")
                .build();
    }

    //=====================================

    private Map<String, String> buildQueryRequest(GatewayCharge charge) {

        Map<String, String> request = new LinkedHashMap<>();
        request.put("vnp_RequestId", UUID.randomUUID().toString().replace("-", ""));
        request.put("vnp_Version", "2.1.0");
        request.put("vnp_Command", "querydr");
        request.put("vnp_TmnCode", properties.getTmnCode());
        request.put("vnp_TxnRef", charge.getCode());
        request.put("vnp_OrderInfo", "Truy van " + charge.getCode());
        //phai trung vnp_CreateDate luc tao lenh thanh toan
        request.put("vnp_TransactionDate", VNPAY_DATE.format(charge.getCreatedAt()));
        request.put("vnp_CreateDate", VNPAY_DATE.format(Instant.now()));
        request.put("vnp_IpAddr", "127.0.0.1");
        request.put("vnp_SecureHash", sign(joinFields(request::get, "vnp_RequestId", "vnp_Version", "vnp_Command",
                "vnp_TmnCode", "vnp_TxnRef", "vnp_TransactionDate", "vnp_CreateDate", "vnp_IpAddr", "vnp_OrderInfo")));
        return request;
    }

    private Optional<GatewayCallbackResult> readQueryResponse(GatewayCharge charge, String body) throws JsonProcessingException {

        JsonNode response = objectMapper.readTree(body);
        //field thieu = chuoi rong
        Function<String, String> field = name -> response.path(name).asText("");

        String secureHash = field.apply("vnp_SecureHash");
        String expected = sign(joinFields(field, "vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message",
                "vnp_TmnCode", "vnp_TxnRef", "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo",
                "vnp_TransactionType", "vnp_TransactionStatus", "vnp_OrderInfo", "vnp_PromotionCode",
                "vnp_PromotionAmount"));

        String responseCode = field.apply("vnp_ResponseCode");

        if (!MessageDigest.isEqual(secureHash.toLowerCase().getBytes(StandardCharsets.UTF_8),
                expected.getBytes(StandardCharsets.UTF_8))) {
            log.warn("VNPay querydr {} rejected: bad or missing signature, response code {}",
                    charge.getCode(), responseCode.replaceAll("[^0-9]", ""));
            return Optional.empty();
        }

        if (!properties.getTmnCode().equals(field.apply("vnp_TmnCode"))
                || !charge.getCode().equals(field.apply("vnp_TxnRef"))) {
            log.warn("VNPay querydr {} rejected: TmnCode or TxnRef mismatch", charge.getCode());
            return Optional.empty();
        }

        String status = field.apply("vnp_TransactionStatus");
        String transactionNo = field.apply("vnp_TransactionNo");
        boolean success = SUCCESS_CODE.equals(status) && "01".equals(field.apply("vnp_TransactionType"))
                && !transactionNo.isBlank();
        boolean failed = "02".equals(status);

        if (!SUCCESS_CODE.equals(responseCode) || (!success && !failed)) {
            log.info("VNPay querydr {} has no final result: response {}, status {}",
                    charge.getCode(), responseCode, status);
            return Optional.empty();
        }

        return Optional.of(GatewayCallbackResult.builder()
                .verified(true).currency("VND").merchant(properties.getTmnCode())
                .paymentCode(charge.getCode())
                .success(success)
                .amount(new BigDecimal(field.apply("vnp_Amount")).movePointLeft(2))
                .gatewayTxnId(transactionNo)
                .failureCode(success ? null : "VNPAY_TXN_" + status)
                .failureMessage(success ? null : "VNPay transaction status " + status)
                .rawResponse(body)
                .build());
    }

    private String joinFields(Function<String, String> values, String... names) {
        return Arrays.stream(names).map(values).collect(Collectors.joining("|"));
    }

    //sort theo key, encode value US_ASCII (space -> +), bo field rong, noi bang &
    private String buildQuery(Map<String, String> params) {
        return new TreeMap<>(params).entrySet().stream()
                .filter(entry -> entry.getValue() != null && !entry.getValue().isEmpty())
                .map(entry -> entry.getKey() + "=" + URLEncoder.encode(entry.getValue(), StandardCharsets.US_ASCII))
                .collect(Collectors.joining("&"));
    }

    private String sign(String data) {
        return HmacUtils.hmacSha512(properties.getHashSecret(), data);
    }

    private String resolveBankCode(GatewayCharge charge) {

        if (charge.getPaymentMethod() == null) {
            return null;
        }

        return switch (charge.getPaymentMethod()) {
            case QR -> "VNPAYQR";
            case ATM_CARD -> "VNBANK";
            case INTL_CARD -> "INTCARD";
            default -> null;
        };
    }

    private void assertConfigured() {
        if (!isConfigured()) {
            throw new IllegalStateException("VNPay is not configured (VNPAY_TMN_CODE, VNPAY_HASH_SECRET)");
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

}

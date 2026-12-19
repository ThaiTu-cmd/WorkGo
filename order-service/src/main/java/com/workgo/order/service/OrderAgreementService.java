package com.workgo.order.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.order.dto.request.AmendmentCreationRequest;
import com.workgo.order.dto.request.AmendmentRespondRequest;
import com.workgo.order.dto.request.EscrowAdjustRequest;
import com.workgo.order.dto.response.OrderAgreementVersionResponse;
import com.workgo.order.dto.response.OrderAmendmentResponse;
import com.workgo.order.dto.snapshot.ExecutionSnapshot;
import com.workgo.order.dto.snapshot.PackageSnapshot;
import com.workgo.order.dto.snapshot.PricingSnapshot;
import com.workgo.order.dto.snapshot.ProposalSnapshot;
import com.workgo.order.dto.snapshot.ServiceSnapshot;
import com.workgo.order.entity.*;
import com.workgo.order.enumeration.AmendmentStatus;
import com.workgo.order.enumeration.ExecutionType;
import com.workgo.order.enumeration.OrderPaymentMethod;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.enumeration.RoleName;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.mapper.OrderAgreementMapper;
import com.workgo.order.reppository.*;
import com.workgo.order.reppository.client.PaymentClient;
import com.workgo.order.utils.TokenUtils;
import feign.FeignException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class OrderAgreementService {

    static int WALLET_INSUFFICIENT_FUNDS = 3402;

    OrderRepository orderRepository;
    OrderSnapshotRepository orderSnapshotRepository;
    OrderAgreementVersionRepository orderAgreementVersionRepository;
    OrderAmendmentRepository orderAmendmentRepository;
    ExecutionRepository executionRepository;
    DigitalExecutionRepository digitalExecutionRepository;
    OrderAgreementMapper orderAgreementMapper;
    PaymentClient paymentClient;
    ObjectMapper objectMapper;
    TokenUtils tokenUtils;
    java.time.Clock clock;
    @NonFinal @org.springframework.beans.factory.annotation.Autowired OrderRewardQuoteService rewardQuotes;
    @NonFinal @org.springframework.beans.factory.annotation.Autowired RewardCommitOutboxRepository rewardCommits;

    @NonFinal
    @Value("${order.platform-fee-rate}")
    BigDecimal platformFeeRate;

    @Transactional
    public List<OrderAgreementVersionResponse> getAgreementVersions(UUID orderId) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);
        var versions = orderAgreementVersionRepository.findAllByOrderIdOrderByVersionNoAsc(orderId);
        if (versions.isEmpty()) versions = List.of(currentVersion(order));
        return versions.stream()
                .map(version -> confirmInitialVersion(order, version))
                .map(orderAgreementMapper::toOrderAgreementVersionResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<OrderAmendmentResponse> getAmendments(UUID orderId) {

        tokenUtils.assertParticipant(orderRepository.findById(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND)));

        return orderAmendmentRepository.findAllByOrderIdOrderByCreatedAtDesc(orderId).stream()
                .map(orderAgreementMapper::toOrderAmendmentResponse)
                .toList();
    }

    //ban 1 dung tu snapshot da dong bang luc tao don: provider chot offer/proposal, client dat/chap nhan dung ban do
    @Transactional
    public OrderAgreementVersion currentVersion(Order order) {

        return orderAgreementVersionRepository.findTopByOrderIdOrderByVersionNoDesc(order.getOrderId())
                .map(version -> confirmInitialVersion(order, version))
                .orElseGet(() -> orderAgreementVersionRepository.save(initialFromSnapshot(order)));
    }

    private Instant initialProviderConfirmation(Order order) {
        if (order.getSourceType() == com.workgo.order.enumeration.SourceType.PROPOSAL
                || order.getPaymentMethod() == OrderPaymentMethod.CASH) {
            return order.getPlacedAt() == null ? order.getCreatedAt() : order.getPlacedAt();
        }
        return order.getProviderAcceptedAt();
    }

    private OrderAgreementVersion confirmInitialVersion(Order order, OrderAgreementVersion version) {
        Instant confirmedAt = initialProviderConfirmation(order);
        if (version.getVersionNo() == 1 && version.getProviderConfirmedAt() == null && confirmedAt != null) {
            orderAgreementVersionRepository.confirmInitialVersion(order.getOrderId(), confirmedAt);
            return version.toBuilder().providerConfirmedAt(confirmedAt).build();
        }
        return version;
    }

    @Transactional
    public OrderAmendmentResponse propose(UUID orderId, AmendmentCreationRequest request) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);
        assertAmendable(order);

        OrderAgreementVersion current = currentVersion(order);
        if (current.getInputRequirements()==null) throw new AppException(ErrorCode.ORDER_INPUTS_REQUIRED);
        if (request==null || !Objects.equals(request.getBaseVersionNo(),current.getVersionNo()))
            throw new AppException(ErrorCode.ORDER_AMENDMENT_STALE);
        assertRealChange(order, current, request);

        if (orderAmendmentRepository.existsByOrderIdAndStatus(orderId, AmendmentStatus.PENDING.name())
                || orderAmendmentRepository.existsByOrderIdAndStatus(orderId, AmendmentStatus.AWAITING_PAYMENT.name())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_PENDING_EXISTS);
        }

        String quoteRef=current.getRewardQuoteRef()==null?null:rewardQuotes.quote(amendmentInput(order,current,request.getNewScope(),request.getNewPrice(),request.getNewDurationDays()));
        OrderAmendment amendment = orderAmendmentRepository.save(OrderAmendment.builder()
                .rewardQuoteRef(quoteRef)
                .orderId(orderId)
                .baseVersionNo(current.getVersionNo())
                .oldScope(current.getScope()).oldPrice(current.getPrice()).oldDurationDays(current.getDurationDays())
                .proposedBy(tokenUtils.getCurrentUserId())
                .proposedByRole(currentRole(order).name())
                .newScope(request.getNewScope())
                .newPrice(request.getNewPrice())
                .newDurationDays(request.getNewDurationDays())
                .reason(request.getReason())
                .status(AmendmentStatus.PENDING.name())
                .build());

        return orderAgreementMapper.toOrderAmendmentResponse(amendment);
    }

    @Transactional
    public OrderAmendmentResponse accept(UUID orderId, UUID amendmentId, AmendmentRespondRequest request) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);
        assertAmendable(order);

        OrderAmendment amendment = loadPendingAmendmentOfOtherSide(order, amendmentId);
        OrderAgreementVersion current = currentVersion(order);

        if (!current.getVersionNo().equals(amendment.getBaseVersionNo())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_STALE);
        }

        if (amendment.getNewPrice()!=null && order.getPaymentMethod()==OrderPaymentMethod.CASH
                && amendment.getNewPrice().compareTo(new BigDecimal("2000000"))>0)
            throw new AppException(ErrorCode.ORDER_CASH_LIMIT_EXCEEDED);
        Instant now = clock.instant();
        validateAmendmentQuote(order,current,amendment,now);
        amendment.setRespondedBy(tokenUtils.getCurrentUserId());
        amendment.setRespondedAt(now);
        amendment.setResponseNote(request == null ? null : request.getNote());

        //doi gia tren don tra bang vi: cho settle giu them / hoan chenh lech roi moi ap dung
        if (amendment.getNewPrice() != null && order.getPaymentMethod() != OrderPaymentMethod.CASH) {
            amendment.setStatus(AmendmentStatus.AWAITING_PAYMENT.name());
            return orderAgreementMapper.toOrderAmendmentResponse(orderAmendmentRepository.save(amendment));
        }

        applyAmendment(order, amendment, current);

        return orderAgreementMapper.toOrderAmendmentResponse(orderAmendmentRepository.save(amendment));
    }

    @Transactional
    public OrderAmendmentResponse settle(UUID orderId, UUID amendmentId) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);
        assertAmendable(order);

        OrderAmendment amendment = orderAmendmentRepository.findByAmendmentIdAndOrderId(amendmentId, orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_AMENDMENT_NOT_FOUND));

        if (AmendmentStatus.APPLIED.name().equals(amendment.getStatus())) {
            return orderAgreementMapper.toOrderAmendmentResponse(amendment);
        }
        if (!AmendmentStatus.AWAITING_PAYMENT.name().equals(amendment.getStatus())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_NOT_AWAITING_PAYMENT);
        }

        OrderAgreementVersion current = currentVersion(order);

        if (!current.getVersionNo().equals(amendment.getBaseVersionNo())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_STALE);
        }

        //tang gia la tru them vi client -> chi client duoc bam
        if (amendment.getNewPrice().compareTo(current.getPrice()) > 0 && currentRole(order) != RoleName.CLIENT) {
            throw new AppException(ErrorCode.FORBIDDEN);
        }

        validateAmendmentQuote(order,current,amendment,amendment.getRespondedAt());

        //payment idempotent theo amendmentId: loi sau buoc nay thi bam lai khong tru / hoan 2 lan
        adjustEscrow(order, amendment);
        applyAmendment(order, amendment, current);

        return orderAgreementMapper.toOrderAmendmentResponse(orderAmendmentRepository.save(amendment));
    }

    @Transactional
    public OrderAmendmentResponse reject(UUID orderId, UUID amendmentId, AmendmentRespondRequest request) {

        Order order = loadOrder(orderId);
        tokenUtils.assertParticipant(order);

        OrderAmendment amendment = loadPendingAmendmentOfOtherSide(order, amendmentId);
        amendment.setStatus(AmendmentStatus.REJECTED.name());
        amendment.setRespondedBy(tokenUtils.getCurrentUserId());
        amendment.setRespondedAt(clock.instant());
        amendment.setResponseNote(request == null ? null : request.getNote());

        return orderAgreementMapper.toOrderAmendmentResponse(orderAmendmentRepository.save(amendment));
    }

    //=====================================

    private void applyAmendment(Order order, OrderAmendment amendment, OrderAgreementVersion current) {

        boolean providerProposed = RoleName.PROVIDER.name().equals(amendment.getProposedByRole());
        BigDecimal price = amendment.getNewPrice() != null ? amendment.getNewPrice() : current.getPrice();

        OrderAgreementVersion next = orderAgreementVersionRepository.save(OrderAgreementVersion.builder()
                .orderId(order.getOrderId())
                .versionNo(current.getVersionNo() + 1)
                .source("AMENDMENT")
                .scope(amendment.getNewScope() != null ? amendment.getNewScope() : current.getScope())
                .acceptanceCriteria(current.getAcceptanceCriteria())
                .inputRequirements(current.getInputRequirements())
                .paymentMethod(current.getPaymentMethod()).feePolicyVersionId(current.getFeePolicyVersionId())
                .rewardQuoteRef(amendment.getRewardQuoteRef()!=null?amendment.getRewardQuoteRef():current.getRewardQuoteRef()).policyVersion(current.getPolicyVersion())
                .price(price)
                .currency(current.getCurrency())
                .durationDays(amendment.getNewDurationDays() != null ? amendment.getNewDurationDays() : current.getDurationDays())
                .address(current.getAddress())
                .scheduleStart(current.getScheduleStart())
                .scheduleEnd(current.getScheduleEnd())
                .amendmentId(amendment.getAmendmentId())
                .providerConfirmedAt(providerProposed ? amendment.getCreatedAt() : amendment.getRespondedAt())
                .clientConfirmedAt(providerProposed ? amendment.getRespondedAt() : amendment.getCreatedAt())
                .build());

        if(amendment.getRewardQuoteRef()!=null){
            var event=RewardCommitOutbox.from(order,amendment.getRewardQuoteRef());event.setConfirmedAt(amendment.getRespondedAt());rewardCommits.save(event);
        }
        if (amendment.getNewDurationDays() != null) moveDigitalDeadline(order, next.getDurationDays());

        if (amendment.getNewPrice() != null) {
            BigDecimal fee = platformFeeOf(order, price);
            order.setSubtotal(price);
            order.setTotalAmount(price);
            order.setPlatformFee(fee);
            order.setProviderNetAmount(price.subtract(fee));
        }
        order.setUpdatedAt(clock.instant());
        orderRepository.save(order);

        amendment.setStatus(AmendmentStatus.APPLIED.name());
    }

    private void adjustEscrow(Order order, OrderAmendment amendment) {

        try {
            var receipt = paymentClient.adjust(EscrowAdjustRequest.builder()
                    .orderId(order.getOrderId())
                    .amendmentId(amendment.getAmendmentId())
                    .newTotalAmount(amendment.getNewPrice())
                    .newPlatformFee(platformFeeOf(order, amendment.getNewPrice()))
                    .build());
            if (receipt==null || !order.getOrderId().equals(receipt.getOrderId())
                    || !amendment.getAmendmentId().equals(receipt.getAdjustmentId()) || receipt.getAdjustmentTransactionId()==null
                    || receipt.getEscrowAccountId()==null
                    || receipt.getStatus()!=com.workgo.order.enumeration.client.EscrowStatus.HOLDING
                    || receipt.getHeldAmount()==null || receipt.getHeldAmount().compareTo(amendment.getNewPrice())!=0
                    || receipt.getPlatformFeeAmount()==null || receipt.getPlatformFeeAmount().compareTo(platformFeeOf(order, amendment.getNewPrice()))!=0
                    || !Objects.equals(receipt.getCurrency(),order.getCurrency())) {
                throw new AppException(ErrorCode.PAYMENT_SERVICE_UNAVAILABLE);
            }
            amendment.setPaymentReceiptId(receipt.getAdjustmentTransactionId());
            amendment.setPaymentAdjustedAt(clock.instant());
        } catch (FeignException e) {
            if (e.status() >= 400 && e.status() < 500) {
                throw new AppException(paymentErrorCode(e) == WALLET_INSUFFICIENT_FUNDS
                        ? ErrorCode.ORDER_AMENDMENT_INSUFFICIENT_FUNDS
                        : ErrorCode.ORDER_AMENDMENT_PAYMENT_REJECTED);
            }
            throw new AppException(ErrorCode.PAYMENT_SERVICE_UNAVAILABLE);
        }
    }

    private int paymentErrorCode(FeignException e) {

        try {
            return objectMapper.readTree(e.contentUTF8()).path("code").asInt();
        } catch (Exception ignored) {
            return 0;
        }
    }

    //phi theo ty le da chot trong snapshot luc tao don
    private BigDecimal platformFeeOf(Order order, BigDecimal price) {

        BigDecimal rate = orderSnapshotRepository.findById(order.getOrderId())
                .map(OrderSnapshot::getPricingSnapshot)
                .map(PricingSnapshot::getPlatformFeeRate)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_AMENDMENT_INVALID));

        return price.multiply(rate).setScale(0, RoundingMode.HALF_UP);
    }

    private OrderAgreementVersion initialFromSnapshot(Order order) {

        OrderSnapshot snapshot = orderSnapshotRepository.findById(order.getOrderId()).orElse(null);
        ProposalSnapshot proposal = snapshot == null ? null : snapshot.getProposalSnapshot();

        OrderAgreementVersion.OrderAgreementVersionBuilder builder = OrderAgreementVersion.builder()
                .orderId(order.getOrderId())
                .versionNo(1)
                .paymentMethod(order.getPaymentMethod())
                .feePolicyVersionId(snapshot==null || snapshot.getPricingSnapshot()==null?null:snapshot.getPricingSnapshot().getFeePolicyVersionId())
                .policyVersion("WG-POLICY-1.0")
                .rewardQuoteRef(snapshot==null?null:snapshot.getRewardQuoteRef())
                .price(order.getSubtotal())
                .currency(order.getCurrency())
                .providerConfirmedAt(initialProviderConfirmation(order))
                .clientConfirmedAt(order.getPlacedAt());

        if (proposal != null) {
            return builder.source("PROPOSAL")
                    .scope(join(proposal.jobTitle(), proposal.jobDescription()))
                    .acceptanceCriteria(proposal.terms())
                    .durationDays(proposal.estimatedDays())
                    .build();
        }

        ServiceSnapshot service = snapshot == null ? null : snapshot.getServiceSnapshot();
        PackageSnapshot pkg = snapshot == null ? null : snapshot.getPackageSnapshot();
        ExecutionSnapshot execution = snapshot == null ? null : snapshot.getExecutionSnapshot();

        return builder.source("SERVICE_LISTING")
                .scope(join(service == null ? order.getTitle() : service.getTitle(), pkg == null ? null : pkg.getName()))
                .acceptanceCriteria(pkg == null ? null : pkg.getDescription())
                .durationDays(pkg == null ? null : OrderRewardQuoteService.durationDays(order.getExecutionType(),pkg.getDeliveryDay(),pkg.getDurationMinute()))
                .address(execution == null ? null : execution.getAddress())
                .scheduleStart(execution == null ? null : execution.getScheduleStart())
                .scheduleEnd(execution == null ? null : execution.getScheduleEnd())
                .build();
    }

    @Transactional
    public OrderAgreementVersion confirmChecklist(Order order, OrderAgreementVersion current, String requirements,
                                                   Instant providerAt, Instant clientAt) {
        if (!current.getVersionNo().equals(currentVersion(order).getVersionNo()))
            throw new AppException(ErrorCode.ORDER_INPUTS_STALE);
        return orderAgreementVersionRepository.saveAndFlush(current.toBuilder()
                .agreementVersionId(null).versionNo(current.getVersionNo()+1).source("INPUT_CHECKLIST")
                .inputRequirements(requirements).providerConfirmedAt(providerAt).clientConfirmedAt(clientAt)
                .createdAt(clientAt).build());
    }

    private void assertAmendable(Order order) {

        if (order.getOrderStatus() != OrderStatus.CONFIRMED && order.getOrderStatus()!=OrderStatus.IN_PROGRESS
                && order.getOrderStatus()!=OrderStatus.PENDING_PAYMENT) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_NOT_ALLOWED);
        }
    }

    private void assertRealChange(Order order, OrderAgreementVersion current, AmendmentCreationRequest request) {

        if (request.getReason() == null || request.getReason().isBlank()) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_INVALID);
        }

        if (request.getNewScope()!=null && request.getNewScope().isBlank()) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_INVALID);
        }
        BigDecimal newPrice = request.getNewPrice();
        if (newPrice != null && (newPrice.signum() <= 0 || newPrice.stripTrailingZeros().scale() > 0)) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_INVALID);
        }

        if (newPrice != null && order.getOrderStatus() == OrderStatus.PENDING_PAYMENT) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_PRICE_BEFORE_PAYMENT);
        }

        if (newPrice!=null && order.getPaymentMethod()==OrderPaymentMethod.CASH
                && newPrice.compareTo(new BigDecimal("2000000"))>0) throw new AppException(ErrorCode.ORDER_CASH_LIMIT_EXCEEDED);
        Integer newDays = request.getNewDurationDays();
        if (newDays != null && (newDays <= 0 || order.getExecutionType() != ExecutionType.DIGITAL)) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_INVALID);
        }

        boolean scopeChanged = request.getNewScope() != null && !request.getNewScope().isBlank()
                && !request.getNewScope().equals(current.getScope());
        boolean priceChanged = newPrice != null && newPrice.compareTo(current.getPrice()) != 0;
        boolean daysChanged = newDays != null && !newDays.equals(current.getDurationDays());

        if (!scopeChanged && !priceChanged && !daysChanged) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_INVALID);
        }
    }

    private OrderAmendment loadPendingAmendmentOfOtherSide(Order order, UUID amendmentId) {

        OrderAmendment amendment = orderAmendmentRepository.findByAmendmentIdAndOrderId(amendmentId, order.getOrderId())
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_AMENDMENT_NOT_FOUND));

        if (!AmendmentStatus.PENDING.name().equals(amendment.getStatus())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_NOT_PENDING);
        }

        if (currentRole(order).name().equals(amendment.getProposedByRole())) {
            throw new AppException(ErrorCode.ORDER_AMENDMENT_SELF_RESPOND);
        }

        return amendment;
    }

    //deadline chi doi khi phu luc da duoc ca hai ben chot, tinh lai tu moc bat dau cu
    private void moveDigitalDeadline(Order order, Integer durationDays) {

        if (order.getExecutionType() != ExecutionType.DIGITAL || durationDays == null) return;

        executionRepository.findByOrder_OrderId(order.getOrderId()).ifPresent(execution ->
                digitalExecutionRepository.findByExecution_ExecutionId(execution.getExecutionId())
                        .filter(digital -> digital.getDeadlineAt() != null && execution.getStartedAt() != null)
                        .ifPresent(digital -> {
                            digital.setDeadlineAt(execution.getStartedAt().plus(Duration.ofDays(durationDays)));
                            digitalExecutionRepository.save(digital);
                        }));
    }

    private RoleName currentRole(Order order) {

        return tokenUtils.getCurrentUserId().equals(order.getClientId()) ? RoleName.CLIENT : RoleName.PROVIDER;
    }

    private Order loadOrder(UUID orderId) {

        return orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND));
    }

    private OrderRewardQuoteService.Input amendmentInput(Order o,OrderAgreementVersion current,String scope,BigDecimal price,Integer days){
        return new OrderRewardQuoteService.Input(o.getClientId(),o.getProviderId(),"AMENDMENT",o.getOrderId(),scope==null?current.getScope():scope,
                price==null?current.getPrice():price,current.getCurrency(),days==null?current.getDurationDays():days,current.getFeePolicyVersionId());
    }
    private void validateAmendmentQuote(Order o,OrderAgreementVersion current,OrderAmendment amendment,Instant at){
        if(current.getRewardQuoteRef()==null)return; // Legacy agreement never receives a retrospective invented grant.
        if(amendment.getRewardQuoteRef()==null)throw new AppException(ErrorCode.ORDER_REWARD_QUOTE_UNAVAILABLE);
        rewardQuotes.referenceAt(amendmentInput(o,current,amendment.getNewScope(),amendment.getNewPrice(),amendment.getNewDurationDays()),amendment.getRewardQuoteRef(),at);
    }

    private String join(String first, String second) {

        return Objects.requireNonNullElse(first, "") + (second == null || second.isBlank() ? "" : "\n" + second);
    }
}

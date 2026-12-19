package com.workgo.order.dto.response;

import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class OrderDetailResponse {

    OrderResponse order;

    List<OrderItemResponse> items;

    OrderSnapshotResponse snapshot;

    ExecutionResponse execution;

    InputChecklistSummary inputChecklist;

    TimerSummary latestTimer;

    List<OrderAmendmentResponse> amendments;

    List<RevisionRequestResponse> revisionRequests;

    List<DeliveryPackageResponse> deliveries;

    List<WorkEvidenceResponse> workEvidences;

    public record InputChecklistSummary(
            UUID id,
            Integer checklistVersion,
            Integer agreementVersion,
            String requirements,
            Instant providerConfirmedAt,
            Instant clientConfirmedAt,
            String submittedValues,
            Instant submittedAt,
            Instant responseDueAt,
            Instant acceptedAt,
            String missingReason,
            Instant reminder24At,
            Instant reminder72At,
            Instant escalatedAt,
            Long version
    ) {}

    public record TimerSummary(
            UUID orderId,
            String policyVersion,
            long timerVersion,
            Long lockVersion,
            String submissionId,
            Instant startedAt,
            Instant dueAt,
            long remainingSeconds,
            Instant pausedAt,
            long totalPausedSeconds,
            boolean requiresNewDelivery,
            boolean extensionUsed,
            String extensionReason,
            Instant notificationAckAt,
            Instant acceptedAt,
            Map<String, Instant> activePauses
    ) {}

}

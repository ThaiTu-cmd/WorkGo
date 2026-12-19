package com.workgo.payment.dto.request;

import lombok.*;
import lombok.experimental.FieldDefaults;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class PayoutActionRequest {

    String reason;

    String externalReference;

    java.util.UUID manualConfirmationId;

    java.util.Map<String, String> sourceEvidence;

}

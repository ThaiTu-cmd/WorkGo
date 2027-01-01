package com.workgo.order.dto.request;


import lombok.*;
import lombok.experimental.FieldDefaults;

import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class CancellationCreationRequest {

    String reasonCode;

    String note;

    UUID expectedAttemptId;

}

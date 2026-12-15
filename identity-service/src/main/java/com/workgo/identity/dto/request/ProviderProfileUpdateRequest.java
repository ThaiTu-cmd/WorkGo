package com.workgo.identity.dto.request;

import lombok.*;
import lombok.experimental.FieldDefaults;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class ProviderProfileUpdateRequest {

    String businessName;

    String bio;
    String headline;
    String coverUrl;
    String serviceArea;
    Integer yearsOfExperience;
    String languages;
    String workingHours;
    String certificationsJson;

    Boolean isAcceptingOrders;

}

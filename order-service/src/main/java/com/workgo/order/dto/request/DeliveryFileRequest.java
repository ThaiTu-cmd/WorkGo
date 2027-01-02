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
public class DeliveryFileRequest {

    UUID fileId;

    // External link delivery (e.g. Drive/GitHub). Either fileId or fileUrl is required.
    String fileUrl;

}

package com.workgo.communication.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MessageEditReq(
        @NotBlank(message = "INVALID_REQUEST") @Size(max = 5000, message = "INVALID_REQUEST") String content) {
}

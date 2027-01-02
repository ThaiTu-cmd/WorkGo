package com.workgo.job.repository.client;

import com.workgo.job.dto.response.ApiResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.UUID;

@FeignClient(name = "jobCommunicationClient", url = "${app.services.communication:http://localhost:8086/communication}",
        configuration = {JobFeignConfiguration.class, InternalKeyFeignConfiguration.class})
public interface CommunicationClient {
    record NotificationRequest(UUID eventId, UUID recipientId, String type, String title,
                               String content, String referenceType, UUID referenceId) {}
    record NotificationAck(UUID id, UUID recipientId, String type, String referenceType, UUID referenceId) {}

    @PostMapping("/internal/notifications")
    ApiResponse<NotificationAck> notify(@RequestBody NotificationRequest request);
}

package com.workgo.job.repository.client;

import com.workgo.job.dto.response.client.ProviderProfileResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.UUID;

@FeignClient(name = "identity-service", contextId = "jobIdentityClient", url = "${app.services.identity}",
        configuration = {JobFeignConfiguration.class, InternalKeyFeignConfiguration.class})
public interface IdentityClient {
    record PostingEligibility(UUID userId, boolean profileComplete, java.util.List<String> missingFields) {}
    @GetMapping("/internal/users/{id}/posting-eligibility") PostingEligibility postingEligibility(@PathVariable UUID id);
    record Admission(UUID providerId,boolean mayReceiveNewOrders,boolean payoutAllowed,long sourceVersion,UUID recoveryGrantId){}
    @GetMapping("/internal/providers/{id}/admission") Admission admission(@PathVariable UUID id);
    @GetMapping("/internal/providers/by-user/{id}")
    ProviderProfileResponse byUser(@PathVariable UUID id);
    @GetMapping("/internal/providers/{providerId}")
    ProviderProfileResponse getProviderProfile(@PathVariable("providerId") UUID providerId);
}

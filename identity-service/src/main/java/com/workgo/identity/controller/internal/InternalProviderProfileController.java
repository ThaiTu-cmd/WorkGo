package com.workgo.identity.controller.internal;

import com.workgo.identity.dto.request.FinancialRestrictionRequest;
import com.workgo.identity.dto.request.RatingStatsRequest;
import com.workgo.identity.dto.response.InternalProviderProfileResponse;
import com.workgo.identity.service.InternalProviderProfileService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@RequestMapping("/internal/providers")
public class InternalProviderProfileController {
    private final InternalProviderProfileService providerProfileService;
    private final com.workgo.identity.repository.ProviderProfileRepository profiles;

    @GetMapping("/search")
    java.util.List<UUID> search(@org.springframework.web.bind.annotation.RequestParam(defaultValue="") String keyword,
                              @org.springframework.web.bind.annotation.RequestParam(defaultValue="false") boolean verifiedOnly) {
        if(keyword.length()>200) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST);
        String marks="àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
        String letters=java.text.Normalizer.normalize(marks,java.text.Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('đ','d');
        marks+=java.util.stream.IntStream.rangeClosed(0x300,0x36f).collect(StringBuilder::new,StringBuilder::appendCodePoint,StringBuilder::append).toString();
        String folded=java.text.Normalizer.normalize(keyword.toLowerCase(java.util.Locale.ROOT),java.text.Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('đ','d').strip();
        String pattern="%"+folded.replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        return profiles.searchPublicProviderIds(folded,pattern,marks,letters,verifiedOnly).stream().map(UUID::fromString).toList();
    }

    @PutMapping("/by-user/{userId}/financial-restriction/receipt")
    InternalProviderProfileService.RestrictionAck financialReceipt(@PathVariable UUID userId, @RequestBody FinancialRestrictionRequest request) {
        return providerProfileService.applyFinancialRestriction(userId,request);
    }

    @GetMapping("/{providerId}")
    InternalProviderProfileResponse getProviderProfile(@PathVariable UUID providerId) {
        return providerProfileService.getProviderProfile(providerId);
    }

    @PutMapping("/{providerId}/rating-stats")
    InternalProviderProfileResponse updateRatingStats(@PathVariable UUID providerId,
                                                      @RequestBody RatingStatsRequest request) {
        return providerProfileService.updateRatingStats(providerId, request);
    }

    public record CompletedOrderCountRequest(Integer completedOrderCount) {}

    @PutMapping("/{providerId}/completed-orders")
    InternalProviderProfileResponse updateCompletedOrderCount(@PathVariable UUID providerId,
                                                              @RequestBody CompletedOrderCountRequest request) {
        return providerProfileService.updateCompletedOrderCount(
                providerId, request == null ? null : request.completedOrderCount());
    }

    @PutMapping("/by-user/{userId}/financial-restriction")
    InternalProviderProfileResponse updateFinancialRestriction(@PathVariable UUID userId,
                                                               @RequestBody FinancialRestrictionRequest request) {
        return providerProfileService.updateFinancialRestriction(userId, request);
    }
}

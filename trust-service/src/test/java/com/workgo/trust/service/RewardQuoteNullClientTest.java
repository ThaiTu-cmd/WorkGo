package com.workgo.trust.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.trust.entity.RewardQuote;
import com.workgo.trust.repository.ReputationLedgerRepository;
import com.workgo.trust.repository.RewardQuoteRepository;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class RewardQuoteNullClientTest {

    @Test
    void rewardsDefaultMethodRoutesNullClientToProviderOnlyQuery() {
        var pairCalls = new AtomicInteger();
        var providerCalls = new AtomicInteger();
        var repo = (ReputationLedgerRepository) Proxy.newProxyInstance(
                ReputationLedgerRepository.class.getClassLoader(),
                new Class<?>[]{ReputationLedgerRepository.class},
                (proxy, method, args) -> {
                    if (method.isDefault()) {
                        return java.lang.reflect.InvocationHandler.invokeDefault(proxy, method, args);
                    }
                    return switch (method.getName()) {
                        case "rewardsForPair" -> { pairCalls.incrementAndGet(); yield 1L; }
                        case "rewardsForProvider" -> { providerCalls.incrementAndGet(); yield 3L; }
                        default -> 0L;
                    };
                });

        var quotes = mock(RewardQuoteRepository.class);
        when(quotes.saveAndFlush(any(RewardQuote.class))).thenAnswer(i -> i.getArgument(0));
        var service = new RewardQuoteService(quotes, repo, new ObjectMapper());

        var input = new RewardQuoteService.Input(
                UUID.randomUUID(), UUID.randomUUID(), "SERVICE", UUID.randomUUID(),
                "Design Poster theo yeu cau", new BigDecimal("600000"), "VND", 1, UUID.randomUUID());

        var quote = service.quote(input);
        assertNotNull(quote.reference());
        assertEquals(2, quote.points());
        assertEquals(4L, quote.remainingPairCap());
        assertEquals(7L, quote.remainingProviderCap());
        assertEquals(1, pairCalls.get());
        assertEquals(1, providerCalls.get());
    }
}

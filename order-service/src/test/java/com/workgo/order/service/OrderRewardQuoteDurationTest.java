package com.workgo.order.service;

import com.workgo.order.enumeration.ExecutionType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class OrderRewardQuoteDurationTest {

    @Test
    void digitalPackageWithOptionalNullDurationDefaultsToOneDay() {
        assertEquals(1, OrderRewardQuoteService.durationDays(ExecutionType.DIGITAL, null, null));
        assertEquals(1, OrderRewardQuoteService.durationDays(ExecutionType.DIGITAL, 0, null));
        assertEquals(5, OrderRewardQuoteService.durationDays(ExecutionType.DIGITAL, 5, null));
    }

    @Test
    void onsitePackageWithOptionalNullMinutesDefaultsToOneDay() {
        assertEquals(1, OrderRewardQuoteService.durationDays(ExecutionType.ONSITE, null, null));
        assertEquals(1, OrderRewardQuoteService.durationDays(ExecutionType.ONSITE, null, 0));
        assertEquals(1, OrderRewardQuoteService.durationDays(ExecutionType.ONSITE, null, 90));
        assertEquals(2, OrderRewardQuoteService.durationDays(ExecutionType.ONSITE, null, 1500));
    }
}

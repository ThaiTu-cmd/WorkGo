package com.workgo.catalog.service;

import com.workgo.catalog.entity.BookingSlot;
import com.workgo.catalog.enumeration.BookingStatus;
import com.workgo.catalog.mapper.BookingSlotMapper;
import com.workgo.catalog.repository.BookingSlotRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingSlotConfirmationTest {
    @Mock BookingSlotRepository slots;
    @Mock BookingSlotMapper mapper;
    @InjectMocks BookingSlotService service;

    @Test void lostAcknowledgementCanRetryConfirmationForSameOrder() {
        UUID slotId=UUID.randomUUID(), orderId=UUID.randomUUID();
        BookingSlot booked=BookingSlot.builder().bookingSlotId(slotId).order(orderId).status(BookingStatus.BOOKED).build();
        when(slots.findByIdForUpdate(slotId)).thenReturn(Optional.of(booked));
        var response=mock(com.workgo.catalog.dto.response.BookingSlotResponse.class);
        when(mapper.toBookingSlotResponse(booked)).thenReturn(response);
        assertSame(response,service.confirmSlot(slotId,orderId));
        verify(slots,never()).save(any());
    }
}

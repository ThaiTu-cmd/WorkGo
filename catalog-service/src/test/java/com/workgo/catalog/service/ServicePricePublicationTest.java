package com.workgo.catalog.service;

import com.workgo.catalog.dto.request.ServiceStatusUpdateRequest;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.enumeration.ServiceStatus;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.mapper.ServiceMapper;
import com.workgo.catalog.repository.*;
import com.workgo.catalog.repository.httpclient.ContextIdentityClient;
import com.workgo.catalog.utils.TokenUtils;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class ServicePricePublicationTest {
    @Test
    void serviceCannotPublishWithoutItsOnlyOrderablePrice() {
        var services = mock(ServiceRepository.class);
        var packages = mock(PackageRepository.class);
        var restrictions = mock(ProviderRestrictionService.class);
        var subject = new ServiceService(services, packages, mock(ServiceMapper.class),
                mock(CategoryRepository.class), mock(TokenUtils.class), mock(AvailableRuleRepository.class),
                mock(BookingSlotService.class), restrictions, mock(ContextIdentityClient.class));
        var id = UUID.randomUUID();
        var service = Service.builder().serviceId(id).providerId(UUID.randomUUID()).status(ServiceStatus.DRAFT).build();
        when(services.findById(id)).thenReturn(Optional.of(service));
        var request = ServiceStatusUpdateRequest.builder().status(ServiceStatus.PUBLISHED).build();

        assertThrows(AppException.class, () -> subject.updateServiceStatus(id, request));
        verify(services, never()).save(any());
    }
}

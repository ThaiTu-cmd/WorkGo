package com.workgo.catalog.service;

import com.workgo.catalog.dto.request.PackageCreationRequest;
import com.workgo.catalog.dto.request.PackageUpdateRequest;
import com.workgo.catalog.entity.Package;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.enumeration.PackageStatus;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.mapper.PackageMapper;
import com.workgo.catalog.repository.PackageRepository;
import com.workgo.catalog.repository.ServiceRepository;
import com.workgo.catalog.utils.TokenUtils;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PackageServiceTest {
    private final PackageRepository packages = mock(PackageRepository.class);
    private final ServiceRepository services = mock(ServiceRepository.class);
    private final PackageService subject = new PackageService(packages, mock(PackageMapper.class), services, mock(TokenUtils.class));

    @Test
    void secondPriceIsRejectedForSameService() {
        var serviceId = UUID.randomUUID();
        var service = Service.builder().serviceId(serviceId).build();
        var primary = Package.builder().packageId(UUID.randomUUID()).service(service).build();
        when(services.findByIdForRatingUpdate(serviceId)).thenReturn(Optional.of(service));
        when(packages.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(serviceId, PackageStatus.ACTIVE))
                .thenReturn(Optional.of(primary));

        assertThrows(AppException.class, () -> subject.createPackage(serviceId, new PackageCreationRequest()));
        verify(packages, never()).save(any());
    }

    @Test
    void oldHigherTierCannotBeOrderedByItsId() {
        var serviceId = UUID.randomUUID();
        var service = Service.builder().serviceId(serviceId).build();
        var primary = Package.builder().packageId(UUID.randomUUID()).service(service).build();
        var oldExtra = Package.builder().packageId(UUID.randomUUID()).service(service).build();
        when(packages.findById(oldExtra.getPackageId())).thenReturn(Optional.of(oldExtra));
        when(packages.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(serviceId, PackageStatus.ACTIVE))
                .thenReturn(Optional.of(primary));

        assertThrows(AppException.class, () -> subject.getPackage(oldExtra.getPackageId()));
    }

    @Test
    void orderingPriceMustMatchServicePrice() {
        var serviceId = UUID.randomUUID();
        when(services.findByIdForRatingUpdate(serviceId)).thenReturn(Optional.of(
                Service.builder().serviceId(serviceId).basePrice(java.math.BigDecimal.valueOf(100000)).build()));
        var request = PackageCreationRequest.builder().name("Main").price(java.math.BigDecimal.valueOf(200000)).build();

        assertThrows(AppException.class, () -> subject.createPackage(serviceId, request));
        verify(packages, never()).save(any());
    }

    @Test
    void changingTheOnlyPriceUpdatesTheServiceListing() {
        var serviceId = UUID.randomUUID();
        var service = Service.builder().serviceId(serviceId).basePrice(java.math.BigDecimal.valueOf(100000)).build();
        var primary = Package.builder().packageId(UUID.randomUUID()).service(service)
                .price(java.math.BigDecimal.valueOf(100000)).build();
        when(packages.findById(primary.getPackageId())).thenReturn(Optional.of(primary));
        when(packages.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(serviceId, PackageStatus.ACTIVE))
                .thenReturn(Optional.of(primary));
        when(services.findByIdForRatingUpdate(serviceId)).thenReturn(Optional.of(service));
        var request = PackageUpdateRequest.builder().price(java.math.BigDecimal.valueOf(200000)).build();

        subject.updatePackage(primary.getPackageId(), request);

        assertEquals(0, service.getBasePrice().compareTo(java.math.BigDecimal.valueOf(200000)));
        verify(services).save(service);
    }
}

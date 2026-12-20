package com.workgo.catalog.service;

import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.request.PackageCreationRequest;
import com.workgo.catalog.dto.request.PackageUpdateRequest;
import com.workgo.catalog.dto.response.PackageResponse;
import com.workgo.catalog.entity.Package;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.mapper.PackageMapper;
import com.workgo.catalog.repository.PackageRepository;
import com.workgo.catalog.repository.ServiceRepository;
import com.workgo.catalog.utils.TokenUtils;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;

import java.time.Instant;
import java.util.UUID;
import java.util.List;
import com.workgo.catalog.enumeration.PackageStatus;
import org.springframework.transaction.annotation.Transactional;

@org.springframework.stereotype.Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class PackageService {

    PackageRepository packageRepository;
    PackageMapper packageMapper;
    ServiceRepository serviceRepository;
    TokenUtils tokenUtils;


    @PreAuthorize("hasAnyRole('PROVIDER')")
    @Transactional
    public PackageResponse createPackage(UUID serviceId, PackageCreationRequest request) {
        Service service = serviceRepository.findByIdForRatingUpdate(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(service);

        if (packageRepository.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(serviceId, PackageStatus.ACTIVE).isPresent())
            throw new AppException(ErrorCode.SERVICE_PRICE_ALREADY_SET);
        if (request == null || request.getPrice() == null || service.getBasePrice() == null
                || request.getPrice().compareTo(service.getBasePrice()) != 0)
            throw new AppException(ErrorCode.SERVICE_PRICE_MISMATCH);

        Package pkg = Package.builder()
                .name(request.getName())
                .description(request.getDescription())
                .price(service.getBasePrice())
                .currency(service.getCurrency())
                .deliveryDay(request.getDeliveryDay())
                .durationMinute(request.getDurationMinute())
                .revisionLimit(request.getRevisionLimit())
                .service(service)
                .build();

        return packageMapper.toPackageResponse(packageRepository.save(pkg));
    }

    public PageResponse<PackageResponse> getPackagesByService(UUID serviceId, int page, int size) {
        serviceRepository.findById(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        var primary = packageRepository.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(serviceId, PackageStatus.ACTIVE);
        var data = page == 0 && size > 0 ? primary.map(packageMapper::toPackageResponse).stream().toList() : List.<PackageResponse>of();

        return PageResponse.<PackageResponse>builder()
                .currentPage(page)
                .pageSize(size)
                .totalElements(primary.isPresent() ? 1 : 0)
                .totalPages(primary.isPresent() ? 1 : 0)
                .data(data)
                .build();
    }

    public PackageResponse getPackage(UUID packageId) {
        Package pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new AppException(ErrorCode.PACKAGE_NOT_EXISTED));

        assertPrimary(pkg);

        return packageMapper.toPackageResponse(pkg);
    }

    @PreAuthorize("hasAnyRole('PROVIDER')")
    @Transactional
    public PackageResponse updatePackage(UUID packageId, PackageUpdateRequest request) {
        Package pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new AppException(ErrorCode.PACKAGE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(pkg.getService());
        assertPrimary(pkg);
        serviceRepository.findByIdForRatingUpdate(pkg.getService().getServiceId())
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        packageMapper.updatePackage(pkg, request);
        // Full PUT clears nullable contract terms even though MapStruct ignores nulls for price/currency.
        if (request != null) {
            pkg.setDeliveryDay(request.getDeliveryDay());
            pkg.setDurationMinute(request.getDurationMinute());
            pkg.setRevisionLimit(request.getRevisionLimit());
        }
        pkg.setUpdatedAt(Instant.now());

        if (request.getPrice() != null || request.getCurrency() != null) {
            if (request.getPrice() != null) pkg.getService().setBasePrice(request.getPrice());
            if (request.getCurrency() != null) pkg.getService().setCurrency(request.getCurrency());
            serviceRepository.save(pkg.getService());
        }

        return packageMapper.toPackageResponse(packageRepository.save(pkg));
    }

    @PreAuthorize("hasAnyRole('PROVIDER')")
    @Transactional
    public void deletePackage(UUID packageId) {
        Package pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new AppException(ErrorCode.PACKAGE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(pkg.getService());
        assertPrimary(pkg);
        if (pkg.getService().getStatus() == com.workgo.catalog.enumeration.ServiceStatus.PUBLISHED)
            throw new AppException(ErrorCode.SERVICE_PRICE_REQUIRED);

        pkg.setIsDeleted(tokenUtils.createDeletedMark());
        packageRepository.save(pkg);
    }

    private void assertPrimary(Package pkg) {
        var primary = packageRepository.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(
                pkg.getService().getServiceId(), PackageStatus.ACTIVE);
        if (primary.isEmpty() || !primary.get().getPackageId().equals(pkg.getPackageId()))
            throw new AppException(ErrorCode.PACKAGE_NOT_EXISTED);
    }

}

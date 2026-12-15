package com.workgo.catalog.controller;

import com.workgo.catalog.dto.ApiResponse;
import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.request.ServiceCreationRequest;
import com.workgo.catalog.dto.request.ServiceStatusUpdateRequest;
import com.workgo.catalog.dto.request.ServiceUpdateRequest;
import com.workgo.catalog.dto.response.ServiceCreationResponse;
import com.workgo.catalog.dto.response.ServiceResponse;
import com.workgo.catalog.enumeration.ExecutionType;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.service.ServiceService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
@RequestMapping("/services")
public class ServiceController {

    ServiceService serviceService;
    com.workgo.catalog.service.CatalogExtrasService extras;

    @PostMapping
    @PreAuthorize("hasAnyRole('PROVIDER')")
    ApiResponse<ServiceCreationResponse> createService(
            @RequestBody ServiceCreationRequest request
    ) {
        return ApiResponse.<ServiceCreationResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(serviceService.createService(request))
                .build();
    }

    @GetMapping("/{serviceId}")
    ApiResponse<ServiceResponse> getService(
            @PathVariable UUID serviceId
    ) {
        return ApiResponse.<ServiceResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(extras.visible(serviceId))
                .build();
    }

    @GetMapping("/my-services")
    @PreAuthorize("hasAnyRole('PROVIDER')")
    ApiResponse<PageResponse<ServiceResponse>> getMyServices(
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size
    ) {
        return ApiResponse.<PageResponse<ServiceResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(serviceService.getMyServices(page, size))
                .build();
    }

    @GetMapping
    ApiResponse<PageResponse<ServiceResponse>> getServices(
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "categoryId", required = false) UUID categoryId,
            @RequestParam(value = "providerId", required = false) UUID providerId,
            @RequestParam(value = "executionType", required = false) ExecutionType executionType,
            @RequestParam(value = "minPrice", required = false)BigDecimal minPrice,
            @RequestParam(value = "maxPrice", required = false) BigDecimal maxPrice,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "minRating", required = false) Double minRating,
            @RequestParam(value = "maxDeliveryDays", required = false) Integer maxDeliveryDays,
            @RequestParam(value = "verifiedOnly", defaultValue = "false") boolean verifiedOnly,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size
            ){
        return ApiResponse.<PageResponse<ServiceResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(serviceService.getServices(keyword, categoryId, providerId, executionType, minPrice, maxPrice, sort, minRating, maxDeliveryDays, verifiedOnly, page, size))
                .build();
    }


    @PutMapping("/{serviceId}")
    @PreAuthorize("hasAnyRole('PROVIDER')")
    ApiResponse<ServiceResponse> updateService(
            @PathVariable UUID serviceId,
            @RequestBody ServiceUpdateRequest request
    ) {
        return ApiResponse.<ServiceResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(serviceService.updateService(serviceId, request))
                .build();
    }


    @PatchMapping("/{serviceId}/status")
    @PreAuthorize("hasAnyRole('PROVIDER')")
    ApiResponse<ServiceResponse> updateServiceStatus(
            @PathVariable UUID serviceId,
            @RequestBody ServiceStatusUpdateRequest request
    ) {
        return ApiResponse.<ServiceResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .result(serviceService.updateServiceStatus(serviceId, request))
                .build();
    }


    @DeleteMapping("/{serviceId}")
    @PreAuthorize("hasAnyRole('PROVIDER')")
    ApiResponse<Void> deleteService(
            @PathVariable UUID serviceId
    ) {
        serviceService.deleteService(serviceId);

        return ApiResponse.<Void>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage())
                .build();
    }

}

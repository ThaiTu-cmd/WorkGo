package com.workgo.catalog.service;

import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.request.ServiceCreationRequest;
import com.workgo.catalog.dto.request.ServiceRatingStatsRequest;
import com.workgo.catalog.dto.request.ServiceStatusUpdateRequest;
import com.workgo.catalog.dto.request.ServiceUpdateRequest;
import com.workgo.catalog.dto.response.ServiceCreationResponse;
import com.workgo.catalog.dto.response.ServiceResponse;
import com.workgo.catalog.entity.Category;
import com.workgo.catalog.entity.ProviderFinancialRestriction;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.enumeration.ExecutionType;
import com.workgo.catalog.enumeration.ServiceStatus;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.mapper.ServiceMapper;
import com.workgo.catalog.entity.AvailableRule;
import com.workgo.catalog.repository.AvailableRuleRepository;
import com.workgo.catalog.repository.CategoryRepository;
import com.workgo.catalog.repository.ServiceRepository;
import com.workgo.catalog.utils.TokenUtils;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@org.springframework.stereotype.Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class ServiceService {

    ServiceRepository serviceRepository;
    com.workgo.catalog.repository.PackageRepository packageRepository;
    ServiceMapper serviceMapper;
    CategoryRepository categoryRepository;
    TokenUtils tokenUtils;
    AvailableRuleRepository availableRuleRepository;
    BookingSlotService bookingSlotService;
    ProviderRestrictionService providerRestrictionService;
    com.workgo.catalog.repository.httpclient.ContextIdentityClient identity;

    public ServiceCreationResponse createService(ServiceCreationRequest request) {

        if (serviceRepository.existsBySlug(request.getSlug())) {
            throw new AppException(ErrorCode.SERVICE_EXISTED);
        }

        if (request.getCategoryId() == null) {
            throw new AppException(ErrorCode.CATEGORY_NOT_EXISTED);
        }
        Category category = categoryRepository.findById(request.getCategoryId())
                .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_EXISTED));
        if (Boolean.FALSE.equals(category.getIsActive())) {
            throw new AppException(ErrorCode.CATEGORY_INACTIVE);
        }


        UUID providerId = tokenUtils.getCurrentProviderId();

        providerRestrictionService.assertMayCreate(providerId);

        Service service = Service.builder()
                .providerId(providerId)
                .category(category)
                .executionType(request.getExecutionType())
                .title(request.getTitle())
                .slug(request.getSlug())
                .description(request.getDescription())
                .basePrice(request.getBasePrice())
                .currency(request.getCurrency())
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();

        Service savedService = serviceRepository.save(service);

        return serviceMapper.toServiceCreationResponse(savedService);
    }

    public ServiceResponse getService(UUID serviceId) {
        Service service = serviceRepository.findById(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        return serviceMapper.toServiceResponse(service);
    }

    @Transactional
    public ServiceResponse updateRatingStats(UUID serviceId, ServiceRatingStatsRequest request) {
        if (request == null || request.getAvgRating() == null || request.getReviewCount() == null
                || request.getAggregateVersion() == null || request.getAggregateVersion() <= 0
                || !Double.isFinite(request.getAvgRating())
                || request.getAvgRating() < 0 || request.getAvgRating() > 5
                || request.getReviewCount() < 0
                || (request.getReviewCount() == 0 && request.getAvgRating() != 0)) {
            throw new AppException(ErrorCode.RATING_STATS_INVALID);
        }

        Service service = serviceRepository.findByIdForRatingUpdate(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        if (request.getAggregateVersion() < service.getRatingAggregateVersion()) {
            return serviceMapper.toServiceResponse(service);
        }
        if (request.getAggregateVersion() == service.getRatingAggregateVersion()) {
            if (request.getAvgRating() != service.getAvgRating() || request.getReviewCount() != service.getReviewCount()) {
                throw new AppException(ErrorCode.RATING_SNAPSHOT_CONFLICT);
            }
            return serviceMapper.toServiceResponse(service);
        }
        serviceRepository.updateRatingSnapshot(serviceId, request.getAvgRating(), request.getReviewCount(), request.getAggregateVersion());
        service.setAvgRating(request.getAvgRating());
        service.setReviewCount(request.getReviewCount());
        service.setRatingAggregateVersion(request.getAggregateVersion());

        return serviceMapper.toServiceResponse(service);
    }

    public PageResponse<ServiceResponse> getMyServices(int page, int size) {
        UUID providerId = tokenUtils.getCurrentProviderId();

        Sort sort = Sort.by("createdAt").descending();
        Pageable pageable = PageRequest.of(page, size, sort);

        var pageData = serviceRepository.findAllByProviderId(providerId, pageable);

        return PageResponse.<ServiceResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.stream()
                        .map(serviceMapper::toServiceResponse)
                        .toList())
                .build();
    }


    @Transactional
    public ServiceResponse updateService(UUID serviceId, ServiceUpdateRequest request) {

        Service service = serviceRepository.findByIdForRatingUpdate(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(service);

        if (request.getStatus() == ServiceStatus.PUBLISHED && service.getStatus() != ServiceStatus.PUBLISHED) {
            providerRestrictionService.assertMayPublish(service.getProviderId());
            assertHasPrice(serviceId);
        }

        if (request.getCategoryId() != null) {
            Category category = categoryRepository.findById(request.getCategoryId())
                    .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_EXISTED));
            UUID currentCategoryId = service.getCategory() == null ? null : service.getCategory().getCategoryId();
            if (!category.getCategoryId().equals(currentCategoryId) && Boolean.FALSE.equals(category.getIsActive())) {
                throw new AppException(ErrorCode.CATEGORY_INACTIVE);
            }
            service.setCategory(category);
        }

        serviceMapper.updateService(service, request);

        if (request.getBasePrice() != null || request.getCurrency() != null) {
            packageRepository.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(
                    serviceId, com.workgo.catalog.enumeration.PackageStatus.ACTIVE).ifPresent(pkg -> {
                if (request.getBasePrice() != null) pkg.setPrice(request.getBasePrice());
                if (request.getCurrency() != null) pkg.setCurrency(request.getCurrency());
                packageRepository.save(pkg);
            });
        }

        if (service.getStatus() == ServiceStatus.PUBLISHED && service.getPublishedAt() == null) {
            service.setPublishedAt(Instant.now());
        }

        service.setUpdatedAt(Instant.now());

        Service savedService = serviceRepository.save(service);

        return serviceMapper.toServiceResponse(savedService);
    }

    // Retires the service's rules and open slots with it: an ACTIVE rule left on a
    // deleted service has no service to generate slots for.
    @Transactional
    public void deleteService(UUID serviceId) {

        Service service = serviceRepository.findById(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(service);

        for (AvailableRule rule : availableRuleRepository.findAllByService_ServiceId(serviceId)) {
            rule.setIsDeleted(tokenUtils.createDeletedMark());
        }
        bookingSlotService.removeUpcomingSlotsOfService(serviceId);

        service.setIsDeleted(tokenUtils.createDeletedMark());

        serviceRepository.save(service);
    }

    public ServiceResponse updateServiceStatus(UUID serviceId, ServiceStatusUpdateRequest request) {

        if (request.getStatus() == null) {
            throw new AppException(ErrorCode.INVALID_SERVICE_STATUS);
        }

        Service service = serviceRepository.findById(serviceId)
                .orElseThrow(() -> new AppException(ErrorCode.SERVICE_NOT_EXISTED));

        tokenUtils.assertServiceOwner(service);

        if (request.getStatus() == ServiceStatus.PUBLISHED && service.getStatus() != ServiceStatus.PUBLISHED) {
            providerRestrictionService.assertMayPublish(service.getProviderId());
            assertHasPrice(serviceId);
        }

        service.setStatus(request.getStatus());

        if (request.getStatus() == ServiceStatus.PUBLISHED && service.getPublishedAt() == null) {
            service.setPublishedAt(Instant.now());
        }

        service.setUpdatedAt(Instant.now());

        Service savedService = serviceRepository.save(service);

        return serviceMapper.toServiceResponse(savedService);
    }

    private void assertHasPrice(UUID serviceId) {
        if (packageRepository.findFirstByService_ServiceIdAndPackageStatusOrderByCreatedAtAscPackageIdAsc(
                serviceId, com.workgo.catalog.enumeration.PackageStatus.ACTIVE).isEmpty())
            throw new AppException(ErrorCode.SERVICE_PRICE_REQUIRED);
    }

    public PageResponse<ServiceResponse> getServices(String keyword,
                                                     UUID categoryId,
                                                     UUID providerId,
                                                     ExecutionType executionType,
                                                     BigDecimal minPrice,
                                                     BigDecimal maxPrice,
                                                     String sort,
                                                     Double minRating,
                                                     Integer maxDeliveryDays,
                                                     boolean verifiedOnly,
                                                     int page,
                                                     int size) {

        if(page<0 || size<1 || size>100 || keyword!=null && keyword.length()>200
            || minRating!=null && (!Double.isFinite(minRating) || minRating<0 || minRating>5)
            || maxDeliveryDays!=null && (maxDeliveryDays<1 || maxDeliveryDays>365)
            || minPrice!=null && minPrice.signum()<0 || maxPrice!=null && maxPrice.signum()<0
            || minPrice!=null && maxPrice!=null && minPrice.compareTo(maxPrice)>0) throw new AppException(ErrorCode.INVALID_KEY);
        String word=foldSearch(keyword==null?"":keyword);
        List<UUID> matches=word.isEmpty()?List.of():identity.searchProviders(word,false);
        String marks="àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
        String combining=java.util.stream.IntStream.rangeClosed(0x300,0x36f).collect(StringBuilder::new,StringBuilder::appendCodePoint,StringBuilder::append).toString();
        String pattern="%"+word.replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        List<UUID> keywordCategories=word.isEmpty()?List.of():categoryRepository.searchDescendantIds(pattern,marks+combining,foldSearch(marks)).stream().map(UUID::fromString).toList();
        List<UUID> verified=verifiedOnly?identity.searchProviders("",true):List.of();
        List<UUID> categories=categoryId==null?List.of():categoryRepository.descendantIds(categoryId).stream().map(UUID::fromString).toList();
        Pageable pageable = PageRequest.of(page, size, serviceSort(sort));

        Page<Service> pageData = serviceRepository.findAll(
                buildServiceFilter(word, categoryId, providerId, executionType, minPrice, maxPrice, minRating, maxDeliveryDays, verifiedOnly, matches, verified, categories, keywordCategories),
                pageable
        );

        return PageResponse.<ServiceResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.stream()
                        .map(serviceMapper::toServiceResponse)
                        .toList())
                .build();
    }

    static Sort serviceSort(String value) {
        String key = value == null || value.isBlank() ? "NEWEST" : value;
        return switch (key) {
            case "POPULAR" -> Sort.by(Sort.Order.desc("orderCount"), Sort.Order.desc("serviceId"));
            case "RATING_DESC" -> Sort.by(Sort.Order.desc("avgRating"), Sort.Order.desc("serviceId"));
            case "PRICE_ASC" -> Sort.by(Sort.Order.asc("basePrice"), Sort.Order.asc("serviceId"));
            case "PRICE_DESC" -> Sort.by(Sort.Order.desc("basePrice"), Sort.Order.desc("serviceId"));
            case "NEWEST" -> Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("serviceId"));
            default -> throw new AppException(ErrorCode.INVALID_KEY);
        };
    }

    static String foldSearch(String value) {
        return java.text.Normalizer.normalize(value.toLowerCase(java.util.Locale.ROOT),java.text.Normalizer.Form.NFD).replaceAll("\\p{M}","").replace('đ','d').strip();
    }

    private Specification<Service> buildServiceFilter(String keyword, UUID categoryId, UUID providerId,
            ExecutionType executionType, BigDecimal minPrice, BigDecimal maxPrice, Double minRating,
            Integer maxDeliveryDays, boolean verifiedOnly, List<UUID> matches, List<UUID> verified, List<UUID> categories, List<UUID> keywordCategories) {

        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            predicates.add(cb.equal(root.get("status"), ServiceStatus.PUBLISHED));
            predicates.add(cb.isFalse(root.get("moderationHidden")));
            if (providerId != null) predicates.add(cb.equal(root.get("providerId"), providerId));

            //provider dang am vi: an khoi tim kiem, tra no xong tu hien lai
            Subquery<UUID> restrictedProviders = query.subquery(UUID.class);
            Root<ProviderFinancialRestriction> restriction = restrictedProviders.from(ProviderFinancialRestriction.class);
            restrictedProviders.select(restriction.get("providerId"))
                    .where(cb.isTrue(restriction.get("restricted")));
            predicates.add(cb.not(root.get("providerId").in(restrictedProviders)));
            Subquery<UUID> policyBlocked=query.subquery(UUID.class);
            var policy=policyBlocked.from(com.workgo.catalog.entity.ProviderRestrictionProjection.class);
            policyBlocked.select(policy.get("providerId")).where(cb.isTrue(policy.get("blocked")));
            predicates.add(cb.not(root.get("providerId").in(policyBlocked)));

            if (keyword != null && !keyword.isBlank()) {
                String pattern = "%" + keyword.replace("!","!!").replace("%","!%").replace("_","!_") + "%";
                String marks="àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ";
                String combining=java.util.stream.IntStream.rangeClosed(0x300,0x36f).collect(StringBuilder::new,StringBuilder::appendCodePoint,StringBuilder::append).toString();
                java.util.function.Function<jakarta.persistence.criteria.Expression<String>,jakarta.persistence.criteria.Expression<String>> fold = field -> cb.function("translate",String.class,cb.lower(field),cb.literal(marks+combining),cb.literal(foldSearch(marks)));
                predicates.add(cb.or(
                        cb.like(fold.apply(root.get("title")), pattern, '!'),
                        cb.like(fold.apply(root.get("description")), pattern, '!'),
                        root.get("category").get("categoryId").in(keywordCategories),
                        root.get("providerId").in(matches)
                ));
            }

            if (categoryId != null) {
                predicates.add(root.get("category").get("categoryId").in(categories));
            }

            if(verifiedOnly) predicates.add(root.get("providerId").in(verified));
            if(minRating!=null) predicates.add(cb.greaterThanOrEqualTo(root.get("avgRating"),minRating));
            if(maxDeliveryDays!=null){
                var packages=query.subquery(UUID.class);
                var pack=packages.from(com.workgo.catalog.entity.Package.class);
                packages.select(pack.get("service").get("serviceId")).where(
                    cb.equal(pack.get("service").get("serviceId"),root.get("serviceId")),
                    cb.equal(pack.get("packageStatus"),com.workgo.catalog.enumeration.PackageStatus.ACTIVE),
                    cb.equal(pack.get("isDeleted"),0),cb.lessThanOrEqualTo(pack.get("deliveryDay"),maxDeliveryDays));
                predicates.add(cb.exists(packages));
            }

            if (executionType != null) {
                predicates.add(cb.equal(root.get("executionType"), executionType));
            }

            if (minPrice != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("basePrice"), minPrice));
            }

            if (maxPrice != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("basePrice"), maxPrice));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}

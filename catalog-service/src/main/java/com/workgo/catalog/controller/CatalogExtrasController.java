package com.workgo.catalog.controller;
import com.workgo.catalog.dto.*;
import com.workgo.catalog.dto.response.*;
import com.workgo.catalog.enumeration.ServiceStatus;
import com.workgo.catalog.repository.CategoryRepository;
import com.workgo.catalog.repository.ServiceRepository;
import com.workgo.catalog.service.CatalogExtrasService;
import com.workgo.catalog.service.CategoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
@RestController @RequiredArgsConstructor
public class CatalogExtrasController {
    private final CatalogExtrasService extras;
    private final CategoryService categoryService;
    private final CategoryRepository categories;
    private final ServiceRepository services;
    public record Save(@NotNull Boolean saved){}
    public record Moderation(@NotNull Boolean hidden,@NotNull Long expectedVersion,String reason){}
    public record Slot(@NotNull Boolean blocked,String expectedVersion){}
    @GetMapping("/services/{id}/faqs") public ApiResponse<List<CatalogExtrasService.Faq>> faqs(@PathVariable UUID id){return ok(extras.faqs(id));}
    @PutMapping("/services/{id}/faqs") public ApiResponse<List<CatalogExtrasService.Faq>> faqs(@PathVariable UUID id,@RequestBody List<CatalogExtrasService.Faq> body){return ok(extras.saveFaqs(id,body));}
    @GetMapping("/services/{id}/saved") public ApiResponse<Boolean> saved(@PathVariable UUID id){return ok(extras.saved(id));}
    @PutMapping("/services/{id}/saved") public ApiResponse<Boolean> saved(@PathVariable UUID id,@Valid @RequestBody Save body){return ok(extras.save(id,body.saved()));}
    @GetMapping("/services/saved") public ApiResponse<PageResponse<ServiceResponse>> saved(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="12") int size){return ok(extras.savedList(page,size));}
    @GetMapping("/admin/stats")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Map<String, Object>> stats() {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalCategories", categories.count());
        result.put("totalServices", services.count());
        result.put("publishedServices", services.countByStatusAndModerationHiddenFalse(ServiceStatus.PUBLISHED));
        result.put("hiddenServices", services.countByModerationHiddenTrue());
        return ok(result);
    }
    @GetMapping("/admin/categories")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public ApiResponse<PageResponse<CategoryResponse>> adminCategories(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "true") boolean includeInactive) {
        return ok(categoryService.getAllCategory(page, size, includeInactive));
    }
    public record BulkCategoryStatus(@NotNull List<UUID> ids, @NotNull Boolean active) {}

    @PutMapping("/admin/categories/bulk-status")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ApiResponse<List<CategoryService.BulkStatusResult>> bulkCategories(@Valid @RequestBody BulkCategoryStatus body) {
        return ok(categoryService.bulkSetActive(body.ids(), body.active()));
    }

    @GetMapping("/admin/services")
    public ApiResponse<PageResponse<ServiceResponse>> moderation(
            @RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="12") int size,
            @RequestParam(required=false) String query,
            @RequestParam(required=false) Boolean hidden) {
        return ok(extras.moderationQueue(page, size, query, hidden));
    }
    @GetMapping("/admin/services/{id}")
    public ApiResponse<ServiceResponse> moderationDetails(@PathVariable UUID id) {
        return ok(extras.moderationDetails(id));
    }
    @PutMapping("/admin/services/{id}/moderation") public ApiResponse<ServiceResponse> moderate(@PathVariable UUID id,@Valid @RequestBody Moderation body){return ok(extras.moderate(id,body.hidden(),body.expectedVersion(),body.reason()));}
    @PutMapping("/slots/{id}/block") public ApiResponse<BookingSlotResponse> block(@PathVariable UUID id,@Valid @RequestBody Slot body){return ok(extras.blockSlot(id,body.blocked(),body.expectedVersion()));}
    private <T> ApiResponse<T> ok(T result){return ApiResponse.<T>builder().code(1000).result(result).build();}
}

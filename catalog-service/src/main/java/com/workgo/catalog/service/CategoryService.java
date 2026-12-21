package com.workgo.catalog.service;

import com.workgo.catalog.dto.PageResponse;
import com.workgo.catalog.dto.request.CategoryCreationRequest;
import com.workgo.catalog.dto.request.CategoryUpdateRequest;
import com.workgo.catalog.dto.response.CategoryCreationResponse;
import com.workgo.catalog.dto.response.CategoryResponse;
import com.workgo.catalog.entity.Category;
import com.workgo.catalog.enumeration.AdminActionType;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.mapper.CategoryMapper;
import com.workgo.catalog.repository.CategoryRepository;
import com.workgo.catalog.repository.ServiceRepository;
import com.workgo.catalog.exception.ErrorCode;
import com.workgo.catalog.service.admin.AdminAction;
import com.workgo.catalog.service.admin.AdminAuditService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.aspectj.apache.bcel.classfile.AttributeUtils;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.workgo.catalog.utils.TokenUtils;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class CategoryService {

    CategoryRepository categoryRepository;
    ServiceRepository serviceRepository;
    CategoryMapper categoryMapper;
    TokenUtils tokenUtils;
    AdminAuditService adminAuditService;
    JdbcTemplate jdbc;

    @Transactional
    public CategoryCreationResponse createCategory(CategoryCreationRequest request){

        lockCategoryHierarchy();
        if(categoryRepository.existsBySlug(request.getSlug())){
            throw new AppException(ErrorCode.CATEGORY_EXISTED);
        }

        Jwt jwt = (Jwt) SecurityContextHolder.getContext()
                .getAuthentication()
                .getPrincipal();

        UUID currentUserId = UUID.fromString(jwt.getClaimAsString("userId"));

        Category parentCategory = null;
        if(request.getParent() != null){
            parentCategory = categoryRepository.findById(request.getParent())
                    .orElseThrow(() -> new AppException(ErrorCode.PARENT_CATEGORY_NOT_EXISTED));
            assertActiveParent(parentCategory);
        }

        Category category = Category.builder()
                .name(request.getName())
                .slug(request.getSlug())
                .description(request.getDescription())
                .isActive(request.getIsActive() == null ? Boolean.TRUE : request.getIsActive())
                .sortOrder(request.getSortOrder() == null ? 0 : request.getSortOrder())
                .createdAt(Instant.now())
                .createdBy(currentUserId)
                .updatedAt(Instant.now())
                .updatedBy(currentUserId)
                .parent(parentCategory)
                .build();

        // The child owns the parent_id column, so saving it once is enough;
        // saving the parent too would cascade a second insert of this child.
        Category savedCategory = categoryRepository.save(category);
        if(parentCategory != null){
            parentCategory.getChildren().add(savedCategory);
        }

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.CATEGORY_CREATED)
                .targetType("CATEGORY")
                .targetId(savedCategory.getCategoryId())
                .afterState(categoryState(savedCategory))
                .build());

        return categoryMapper.toCategoryCreationResponse(savedCategory);

    }

    public CategoryResponse getCategory(UUID id){

        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_EXISTED));

        return categoryMapper.toPublicCategoryResponse(category);

    }

    public PageResponse<CategoryResponse> getAllCategory(int page, int size){
        return getAllCategory(page, size, false);
    }

    public PageResponse<CategoryResponse> getAllCategory(int page, int size, boolean includeInactive){

        Sort sort = Sort.by(Sort.Order.asc("sortOrder"), Sort.Order.desc("createdAt"));
        Pageable pageable = PageRequest.of(page, size, sort);

        var pageData = includeInactive
                ? categoryRepository.findAll(pageable)
                : categoryRepository.findAllByIsActiveTrue(pageable);

        return PageResponse.<CategoryResponse>builder()
                .currentPage(page)
                .pageSize(pageData.getSize())
                .totalElements(pageData.getTotalElements())
                .totalPages(pageData.getTotalPages())
                .data(pageData.stream()
                        .map(category -> includeInactive ? categoryMapper.toCategoryResponse(category)
                                : categoryMapper.toPublicCategoryResponse(category))
                        .toList())
                .build();

    }

    public PageResponse<CategoryResponse> getAllRootCategory(int page, int size){
        Sort sort = Sort.by(Sort.Order.asc("sortOrder"), Sort.Order.desc("createdAt"));
        Pageable pageable = PageRequest.of(page, size, sort);

        var pageData = categoryRepository.findAllByParentIsNullAndIsActiveTrue(pageable);

        return PageResponse.<CategoryResponse>builder()
                .totalPages(pageData.getTotalPages())
                .totalElements(pageData.getTotalElements())
                .pageSize(pageData.getSize())
                .currentPage(page)
                .data(pageData.stream()
                        .map(categoryMapper::toPublicCategoryResponse)
                        .toList())
                .build();

    }

    public PageResponse<CategoryResponse> getAllByParent(UUID parentId, int page, int size){
        if(!categoryRepository.existsById(parentId)){
            throw new AppException(ErrorCode.CATEGORY_NOT_EXISTED);
        }

        Sort sort = Sort.by(Sort.Order.asc("sortOrder"), Sort.Order.desc("createdAt"));
        Pageable pageable = PageRequest.of(page, size, sort);

        var pageData = categoryRepository.findAllByParent_CategoryIdAndIsActiveTrue(parentId, pageable);

        return PageResponse.<CategoryResponse>builder()
                .totalPages(pageData.getTotalPages())
                .totalElements(pageData.getTotalElements())
                .pageSize(pageData.getSize())
                .currentPage(page)
                .data(pageData.stream()
                        .map(categoryMapper::toPublicCategoryResponse)
                        .toList())
                .build();

    }

    @Transactional
    public CategoryResponse updateCategory(UUID id, CategoryUpdateRequest request){
        lockCategoryHierarchy();
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_EXISTED));

        Map<String, Object> beforeState = categoryState(category);


        if(request.getParent() != null){
            Category parent = categoryRepository.findById(request.getParent())
                    .orElseThrow(() -> new AppException(ErrorCode.PARENT_CATEGORY_NOT_EXISTED));
            if (categoryRepository.descendantIds(id).contains(parent.getCategoryId().toString())) {
                throw new AppException(ErrorCode.CATEGORY_PARENT_CYCLE);
            }
            if (category.getParent() == null || !parent.getCategoryId().equals(category.getParent().getCategoryId())) {
                assertActiveParent(parent);
                category.setParent(parent);
            }
        }
        else category.setParent(null);

        categoryMapper.updateCategory(category, request);
        if(request.getIsActive() != null){
            category.setIsActive(request.getIsActive());
        }
        if(request.getSortOrder() != null){
            category.setSortOrder(request.getSortOrder());
        }

        Category savedCategory = categoryRepository.save(category);

        adminAuditService.record(AdminAction.builder()
                .action(AdminActionType.CATEGORY_UPDATED)
                .targetType("CATEGORY")
                .targetId(id)
                .beforeState(beforeState)
                .afterState(categoryState(savedCategory))
                .build());

        return categoryMapper.toCategoryResponse(savedCategory);
    }

    @Transactional
    public void deleteCategory(UUID id){
        lockCategoryHierarchy();
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new AppException(ErrorCode.CATEGORY_NOT_EXISTED));

        if(categoryRepository.existsByParent_CategoryId(id)
                || serviceRepository.existsByCategory_CategoryId(id)
                || serviceRepository.existsAnyServiceByCategoryId(id)){
            throw new AppException(ErrorCode.CATEGORY_IN_USE);
        }

       Map<String, Object> beforeState = categoryState(category);

       category.setIsDeleted(tokenUtils.createDeletedMark());
       categoryRepository.save(category);

       adminAuditService.record(AdminAction.builder()
               .action(AdminActionType.CATEGORY_DELETED)
               .targetType("CATEGORY")
               .targetId(id)
               .beforeState(beforeState)
               .afterState(Map.of("deleted", true))
               .build());

    }

    public record BulkStatusResult(UUID id, boolean ok, Boolean isActive, String error) {}

    @Transactional
    public java.util.List<BulkStatusResult> bulkSetActive(java.util.List<UUID> ids, boolean active) {
        if (ids == null || ids.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_KEY);
        }
        lockCategoryHierarchy();
        java.util.List<BulkStatusResult> results = new java.util.ArrayList<>();
        for (UUID id : new java.util.LinkedHashSet<>(ids)) {
            var opt = categoryRepository.findById(id);
            if (opt.isEmpty()) {
                results.add(new BulkStatusResult(id, false, null, "CATEGORY_NOT_EXISTED"));
                continue;
            }
            Category category = opt.get();
            Map<String, Object> before = categoryState(category);
            category.setIsActive(active);
            category.setUpdatedAt(Instant.now());
            Category saved = categoryRepository.save(category);
            adminAuditService.record(AdminAction.builder()
                    .action(AdminActionType.CATEGORY_UPDATED)
                    .targetType("CATEGORY")
                    .targetId(id)
                    .beforeState(before)
                    .afterState(categoryState(saved))
                    .build());
            results.add(new BulkStatusResult(id, true, saved.getIsActive(), null));
        }
        return results;
    }

    private void lockCategoryHierarchy() {
        jdbc.execute("LOCK TABLE categories IN SHARE ROW EXCLUSIVE MODE");
    }

    private void assertActiveParent(Category parent) {
        if (!Boolean.TRUE.equals(parent.getIsActive())) throw new AppException(ErrorCode.CATEGORY_INACTIVE);
    }

    private Map<String, Object> categoryState(Category category){
        Map<String, Object> state = new LinkedHashMap<>();

        state.put("name", category.getName());
        state.put("slug", category.getSlug());
        state.put("parentId", category.getParent() == null ? null : category.getParent().getCategoryId());
        state.put("isActive", category.getIsActive());
        state.put("sortOrder", category.getSortOrder());

        return state;
    }
}

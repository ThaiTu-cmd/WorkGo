package com.workgo.catalog.mapper;

import com.workgo.catalog.dto.request.CategoryUpdateRequest;
import com.workgo.catalog.dto.response.CategoryCreationResponse;
import com.workgo.catalog.dto.response.CategoryResponse;
import com.workgo.catalog.dto.response.CategorySecondResponse;
import com.workgo.catalog.entity.Category;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

@Mapper(componentModel = "spring")
public interface CategoryMapper {

    @Mapping(target = "parent", source = "parent.categoryId")
    CategoryCreationResponse toCategoryCreationResponse(Category category);

    @Mapping(target = "parent", source = "parent.categoryId")
    CategoryResponse toCategoryResponse(Category category);

    @Mapping(target = "parent", source = "parent.categoryId")
    @Mapping(target = "children", expression = "java(activeChildren(category))")
    CategoryResponse toPublicCategoryResponse(Category category);

    default Set<CategorySecondResponse> activeChildren(Category category) {
        if (category.getChildren() == null) return Set.of();
        return category.getChildren().stream().filter(child -> Boolean.TRUE.equals(child.getIsActive()))
                .map(this::toCategorySecondResponse).collect(Collectors.toCollection(LinkedHashSet::new));
    }

    CategorySecondResponse toCategorySecondResponse(Category category);

    @Mapping(target = "parent",ignore = true)
    @Mapping(target = "isActive",ignore = true)
    @Mapping(target = "sortOrder",ignore = true)
    void updateCategory(@MappingTarget Category category, CategoryUpdateRequest request);

}

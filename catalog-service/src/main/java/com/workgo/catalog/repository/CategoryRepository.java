package com.workgo.catalog.repository;

import com.workgo.catalog.entity.Category;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface CategoryRepository extends JpaRepository<Category, UUID> {
    @org.springframework.data.jpa.repository.Query(value="""
        with recursive tree(category_id) as (
          select category_id from categories where category_id=:id and is_deleted=0
          union select c.category_id from categories c join tree t on c.parent_id=t.category_id where c.is_deleted=0
        ) select cast(category_id as varchar(36)) from tree
        """, nativeQuery=true)
    java.util.List<String> descendantIds(@org.springframework.data.repository.query.Param("id") UUID id);

    @org.springframework.data.jpa.repository.Query(value="""
        with recursive tree(category_id) as (
          select category_id from categories where is_deleted=0
            and translate(lower(name),:marks,:letters) like :pattern escape '!'
          union select c.category_id from categories c join tree t on c.parent_id=t.category_id where c.is_deleted=0
        ) select cast(category_id as varchar(36)) from tree
        """, nativeQuery=true)
    java.util.List<String> searchDescendantIds(@org.springframework.data.repository.query.Param("pattern") String pattern,
            @org.springframework.data.repository.query.Param("marks") String marks,
            @org.springframework.data.repository.query.Param("letters") String letters);

    boolean existsBySlug(String slug);

    boolean existsByParent_CategoryId(UUID parentId);

    Page<Category> findAll(Pageable pageable);

    Page<Category> findAllByIsActiveTrue(Pageable pageable);

    Page<Category> findAllByParentIsNull(Pageable pageable);

    Page<Category> findAllByParentIsNullAndIsActiveTrue(Pageable pageable);

    Page<Category> findAllByParent_CategoryId(UUID parentId, Pageable pageable);

    Page<Category> findAllByParent_CategoryIdAndIsActiveTrue(UUID parentId, Pageable pageable);

}

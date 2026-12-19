package com.workgo.identity.repository;

import com.workgo.identity.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByGoogleSubject(String subject);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.userId=:id")
    Optional<User> lockActiveById(@Param("id") UUID id);

    // Native query bypasses @SQLRestriction("status = 'ACTIVE'") so disabled users can be unlocked.
    @Query(value = "SELECT * FROM users WHERE user_id = :id FOR UPDATE", nativeQuery = true)
    Optional<User> lockById(@Param("id") UUID id);

    @Query(value = "SELECT * FROM users WHERE user_id IN (:ids)", nativeQuery = true)
    List<User> findAllByIdAnyStatus(@Param("ids") Collection<UUID> ids);

    User findByUserName(String userName);

    @Query("SELECT u FROM User u WHERE (LOWER(TRIM(u.userName)) = LOWER(TRIM(:identifier)) OR LOWER(TRIM(u.email)) = LOWER(TRIM(:identifier))) AND u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE")
    Optional<User> findByIdentifierIgnoreCase(@Param("identifier") String identifier);

    boolean existsByUserName(@Param("userName") String userName);

    boolean existsByUserNameIgnoreCase(String userName);

    boolean existsByUserNameIgnoreCaseAndUserIdNot(String userName, UUID userId);

    boolean existsByEmail(@Param("email") String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndUserIdNot(String email, UUID userId);

    boolean existsByPhone(String phone);

    boolean existsByPhoneAndUserIdNot(String phone, UUID userId);

    @Query(value = "SELECT EXISTS(SELECT 1 FROM users WHERE user_name = :userName)", nativeQuery = true)
    boolean existsAnyStatusByUserName(@Param("userName") String userName);

    // Native counts bypass @SQLRestriction("status = 'ACTIVE'") so stats include DISABLE users.
    @Query(value = "SELECT COUNT(*) FROM users", nativeQuery = true)
    long countAllAnyStatus();

    @Query(value = "SELECT COUNT(*) FROM users WHERE status = :status", nativeQuery = true)
    long countByStatusNative(@Param("status") String status);

    Page<User> findAll(Pageable pageable);

    @Query("select u from User u where lower(u.userName) like concat('%', :query, '%') " +
            "or lower(u.email) like concat('%', :query, '%') or lower(u.firstName) like concat('%', :query, '%') " +
            "or lower(u.lastName) like concat('%', :query, '%') or u.phone like concat('%', :query, '%')")
    Page<User> searchForAdmin(@Param("query") String query, Pageable pageable);

    @Query(
            value = "SELECT u.* FROM users u " +
                    "WHERE (:status = '' OR u.status = :status) " +
                    "AND (:role = '' OR EXISTS (SELECT 1 FROM user_role ur WHERE ur.user_id = u.user_id AND ur.role_name = :role)) " +
                    "AND (:query = '' OR LOWER(COALESCE(u.user_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.email, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.first_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.last_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR COALESCE(u.phone, '') LIKE CONCAT('%', :query, '%') ESCAPE '!')",
            countQuery = "SELECT COUNT(*) FROM users u " +
                    "WHERE (:status = '' OR u.status = :status) " +
                    "AND (:role = '' OR EXISTS (SELECT 1 FROM user_role ur WHERE ur.user_id = u.user_id AND ur.role_name = :role)) " +
                    "AND (:query = '' OR LOWER(COALESCE(u.user_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.email, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.first_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR LOWER(COALESCE(u.last_name, '')) LIKE CONCAT('%', :query, '%') ESCAPE '!' " +
                    "OR COALESCE(u.phone, '') LIKE CONCAT('%', :query, '%') ESCAPE '!')",
            nativeQuery = true
    )
    Page<User> filterForAdmin(@Param("query") String query,
                              @Param("status") String status,
                              @Param("role") String role,
                              Pageable pageable);

}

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

    interface ActorUserProjection {
        String getUserId();
        String getFirstName();
        String getLastName();
        String getUserName();
        String getStatus();
    }

    interface UserRoleProjection {
        String getUserId();
        String getRoleName();
    }

    @Query(value = """
            SELECT cast(u.user_id AS varchar(36)) AS "userId", u.first_name AS "firstName",
                   u.last_name AS "lastName", u.user_name AS "userName", u.status AS status
              FROM users u
             WHERE u.user_id IN (:ids) OR EXISTS (
                 SELECT 1 FROM provider_profiles p WHERE p.user_id = u.user_id
                   AND p.is_deleted = 0 AND p.provider_profile_id IN (:ids)
             )
            """, nativeQuery = true)
    List<ActorUserProjection> findActorUsers(@Param("ids") Collection<UUID> ids);

    @Query(value = """
            SELECT cast(user_id AS varchar(36)) AS "userId", role_name AS "roleName"
              FROM user_role WHERE user_id IN (:ids) ORDER BY role_name
            """, nativeQuery = true)
    List<UserRoleProjection> findRoleNames(@Param("ids") Collection<UUID> ids);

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

    @Query("select u.userId from User u order by u.userId asc")
    List<UUID> findActiveUserIds(Pageable pageable);

    Page<User> findAll(Pageable pageable);

    @Query("select u from User u where lower(u.userName) like concat('%', :query, '%') " +
            "or lower(u.email) like concat('%', :query, '%') or lower(u.firstName) like concat('%', :query, '%') " +
            "or lower(u.lastName) like concat('%', :query, '%') or u.phone like concat('%', :query, '%')")
    Page<User> searchForAdmin(@Param("query") String query, Pageable pageable);

}

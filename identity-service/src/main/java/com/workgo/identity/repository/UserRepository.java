package com.workgo.identity.repository;

import com.workgo.identity.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByGoogleSubject(String subject);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.userId=:id")
    Optional<User> lockActiveById(@Param("id") UUID id);

    User findByUserName(String userName);

    @Query("SELECT u FROM User u WHERE (LOWER(TRIM(u.userName)) = LOWER(TRIM(:identifier)) OR LOWER(TRIM(u.email)) = LOWER(TRIM(:identifier))) AND u.status = com.workgo.identity.enumeration.UserStatus.ACTIVE")
    Optional<User> findByIdentifierIgnoreCase(@Param("identifier") String identifier);

    boolean existsByUserName(@Param("userName") String userName);

    boolean existsByUserNameIgnoreCase(String userName);

    boolean existsByEmail(@Param("email") String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByPhone(String phone);

    @Query(value = "SELECT EXISTS(SELECT 1 FROM users WHERE user_name = :userName)", nativeQuery = true)
    boolean existsAnyStatusByUserName(@Param("userName") String userName);

    Page<User> findAll(Pageable pageable);

    @Query("select u from User u where lower(u.userName) like concat('%', :query, '%') " +
            "or lower(u.email) like concat('%', :query, '%') or lower(u.firstName) like concat('%', :query, '%') " +
            "or lower(u.lastName) like concat('%', :query, '%') or u.phone like concat('%', :query, '%')")
    Page<User> searchForAdmin(@Param("query") String query, Pageable pageable);

}

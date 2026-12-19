package com.workgo.identity.repository;

import com.workgo.identity.dto.response.UserResponse;
import com.workgo.identity.enumeration.UserStatus;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class AdminUserRepository {
    private static final String COLUMNS = """
            SELECT u.user_id, u.first_name, u.last_name, u.user_name, u.email, u.email_verified_at,
                   u.phone, u.status, u.avatar_url, u.bio, u.date_of_birth, u.gender,
                   u.city, u.languages, u.created_at, u.version
              FROM users u
            """;
    private static final String FILTER = """
             WHERE (:status = '' OR u.status = :status)
               AND (:role = '' OR EXISTS (
                   SELECT 1 FROM user_role ur WHERE ur.user_id = u.user_id AND ur.role_name = :role
               ))
               AND (:query = '' OR LOWER(COALESCE(u.user_name, '')) LIKE :pattern ESCAPE '!'
                   OR LOWER(COALESCE(u.email, '')) LIKE :pattern ESCAPE '!'
                   OR LOWER(COALESCE(u.first_name, '')) LIKE :pattern ESCAPE '!'
                   OR LOWER(COALESCE(u.last_name, '')) LIKE :pattern ESCAPE '!'
                   OR COALESCE(u.phone, '') LIKE :pattern ESCAPE '!')
            """;

    private static final RowMapper<UserResponse> USER = (rs, row) -> {
        String status = rs.getString("status");
        Timestamp createdAt = rs.getTimestamp("created_at");
        Timestamp emailVerifiedAt = rs.getTimestamp("email_verified_at");
        return UserResponse.builder()
                .userId(rs.getObject("user_id", UUID.class)).firstName(rs.getString("first_name"))
                .lastName(rs.getString("last_name")).userName(rs.getString("user_name"))
                .email(rs.getString("email")).emailVerifiedAt(emailVerifiedAt == null ? null : emailVerifiedAt.toInstant())
                .phone(rs.getString("phone")).status(status == null ? null : UserStatus.valueOf(status))
                .avatarUrl(rs.getString("avatar_url")).bio(rs.getString("bio"))
                .dateOfBirth(rs.getObject("date_of_birth", LocalDate.class)).gender(rs.getString("gender"))
                .city(rs.getString("city")).languages(rs.getString("languages"))
                .createdAt(createdAt == null ? null : createdAt.toInstant()).version(rs.getObject("version", Long.class))
                .build();
    };

    private final NamedParameterJdbcTemplate jdbc;

    public Page<UserResponse> search(String query, String status, String role, Pageable page) {
        var params = new MapSqlParameterSource().addValue("query", query).addValue("pattern", "%" + query + "%")
                .addValue("status", status).addValue("role", role).addValue("offset", page.getOffset())
                .addValue("size", page.getPageSize());
        var users = jdbc.query(COLUMNS + FILTER + " ORDER BY u.created_at DESC, u.user_id DESC LIMIT :size OFFSET :offset", params, USER);
        long total = jdbc.queryForObject("SELECT count(*) FROM users u " + FILTER, params, Long.class);
        return new PageImpl<>(users, page, total);
    }

    public Optional<UserResponse> findById(UUID userId) {
        return jdbc.query(COLUMNS + " WHERE u.user_id = :id", Map.of("id", userId), USER).stream().findFirst();
    }
}

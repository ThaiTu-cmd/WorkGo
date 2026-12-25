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
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
@RequiredArgsConstructor
public class AdminUserRepository {
    public enum SearchField { ACCOUNT, ROLE, STATUS, DATE }
    private static final ZoneId ADMIN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String COLUMNS = """
            SELECT u.user_id, u.first_name, u.last_name, u.user_name, u.email, u.email_verified_at,
                   u.phone, u.status, u.avatar_url, u.bio, u.date_of_birth, u.gender,
                   u.city, u.languages, u.created_at, u.version,
                   EXISTS (
                       SELECT 1 FROM provider_profiles p
                        WHERE p.user_id = u.user_id AND p.is_deleted = 0
                   ) AS has_provider_profile
              FROM users u
            """;
    private static final String FILTER = """
             WHERE (:status = '' OR u.status = :status)
               AND (NOT :ordinaryOnly OR NOT EXISTS (
                   SELECT 1 FROM user_role privileged
                   WHERE privileged.user_id = u.user_id AND privileged.role_name IN ('ADMIN', 'SUPER_ADMIN')
               ))
               AND (:role = '' OR EXISTS (
                   SELECT 1 FROM user_role ur WHERE ur.user_id = u.user_id AND ur.role_name = :role
               ))
               AND (CAST(:fromTime AS timestamp) IS NULL OR u.created_at >= :fromTime)
               AND (CAST(:untilTime AS timestamp) IS NULL OR u.created_at < :untilTime)
               AND (:query = ''
                   OR (:account AND (LOWER(COALESCE(u.user_name, '')) LIKE :pattern ESCAPE '!'
                       OR LOWER(CONCAT_WS(' ', u.last_name, u.first_name)) LIKE :pattern ESCAPE '!'
                       OR LOWER(CONCAT_WS(' ', u.first_name, u.last_name)) LIKE :pattern ESCAPE '!'
                       OR CAST(u.user_id AS text) LIKE :pattern ESCAPE '!'))
                   OR (:contact AND (LOWER(COALESCE(u.email, '')) LIKE :pattern ESCAPE '!'
                       OR COALESCE(u.phone, '') LIKE :pattern ESCAPE '!'))
                   OR (:searchRole AND EXISTS (
                       SELECT 1 FROM user_role r WHERE r.user_id = u.user_id AND
                       LOWER(CONCAT_WS(' ', r.role_name, CASE r.role_name
                           WHEN 'CLIENT' THEN 'khách hàng'
                           WHEN 'PROVIDER' THEN 'nhà cung cấp'
                       END)) LIKE :pattern ESCAPE '!'
                   ))
                   OR (:searchStatus AND LOWER(CONCAT_WS(' ', u.status, CASE u.status
                       WHEN 'ACTIVE' THEN 'hoạt động'
                       WHEN 'DISABLE' THEN 'đã khóa locked'
                   END)) LIKE :pattern ESCAPE '!')
                   OR (:searchDate AND (TO_CHAR(u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'DD/MM/YYYY') LIKE :pattern ESCAPE '!'
                       OR TO_CHAR(u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') LIKE :pattern ESCAPE '!')))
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
                .hasProviderProfile(rs.getBoolean("has_provider_profile"))
                .build();
    };

    private final NamedParameterJdbcTemplate jdbc;

    public Page<UserResponse> search(String query, String status, String role, Pageable page) {
        return search(query, status, role, Set.of(), null, null, false, page);
    }

    public Page<UserResponse> search(String query, String status, String role, Set<SearchField> fields,
                                     LocalDate from, LocalDate to, boolean ordinaryOnly, Pageable page) {
        boolean allFields = fields.isEmpty();
        var params = new MapSqlParameterSource().addValue("query", query).addValue("pattern", "%" + query + "%")
                .addValue("status", status).addValue("role", role).addValue("offset", page.getOffset())
                .addValue("ordinaryOnly", ordinaryOnly)
                .addValue("fromTime", from == null ? null : Timestamp.from(from.atStartOfDay(ADMIN_ZONE).toInstant()))
                .addValue("untilTime", to == null ? null : Timestamp.from(to.plusDays(1).atStartOfDay(ADMIN_ZONE).toInstant()))
                .addValue("account", allFields || fields.contains(SearchField.ACCOUNT)).addValue("contact", allFields)
                .addValue("searchRole", allFields || fields.contains(SearchField.ROLE))
                .addValue("searchStatus", allFields || fields.contains(SearchField.STATUS))
                .addValue("searchDate", allFields || fields.contains(SearchField.DATE))
                .addValue("size", page.getPageSize());
        var users = jdbc.query(COLUMNS + FILTER + " ORDER BY u.created_at DESC, u.user_id DESC LIMIT :size OFFSET :offset", params, USER);
        long total = jdbc.queryForObject("SELECT count(*) FROM users u " + FILTER, params, Long.class);
        return new PageImpl<>(users, page, total);
    }

    public Optional<UserResponse> findById(UUID userId) {
        return findById(userId, false);
    }

    public Optional<UserResponse> findById(UUID userId, boolean ordinaryOnly) {
        return jdbc.query(COLUMNS + """
                 WHERE u.user_id = :id AND (NOT :ordinaryOnly OR NOT EXISTS (
                    SELECT 1 FROM user_role privileged
                    WHERE privileged.user_id = u.user_id AND privileged.role_name IN ('ADMIN', 'SUPER_ADMIN')
                 ))
                """, Map.of("id", userId, "ordinaryOnly", ordinaryOnly), USER).stream().findFirst();
    }
}

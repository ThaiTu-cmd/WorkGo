package com.workgo.communication.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.communication.exception.AppException;
import com.workgo.communication.exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class IdentityActiveUserClient {

    public static final int BROADCAST_LIMIT = 100;

    private final ObjectMapper objectMapper;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    @Value("${app.services.identity:http://localhost:8081/identity}")
    private String identityBaseUrl;

    @Value("${app.internal-api-key:}")
    private String internalApiKey;

    public Set<UUID> fetchAllActiveUserIds() {
        // Identity permits up to 500 IDs in one page. Never send a truncated ALL broadcast.
        var ids = fetchPage(0, BROADCAST_LIMIT + 1);
        if (ids.size() > BROADCAST_LIMIT) throw new AppException(ErrorCode.BROADCAST_LIMIT_EXCEEDED);
        return new LinkedHashSet<>(ids);
    }

    private List<UUID> fetchPage(int page, int size) {
        try {
            URI uri = URI.create(identityBaseUrl + "/internal/users/active-ids?page=" + page + "&size=" + size);
            HttpRequest req = HttpRequest.newBuilder(uri)
                    .timeout(Duration.ofSeconds(5))
                    .header("X-Internal-Key", internalApiKey == null ? "" : internalApiKey)
                    .GET()
                    .build();
            HttpResponse<String> response = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            List<UUID> ids = objectMapper.readValue(response.body(), new TypeReference<List<UUID>>() {});
            return ids == null ? List.of() : ids.stream().filter(java.util.Objects::nonNull).toList();
        } catch (AppException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        } catch (Exception ex) {
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        }
    }
}

package com.workgo.identity.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.Exception.ErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class TrustScoreRecoveryClient {

    public record RecoveryReceipt(UUID providerId, int score, long sourceVersion, String policyVersion) {}

    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .followRedirects(HttpClient.Redirect.NEVER)
            .build();

    @Value("${app.services.trust:http://localhost:8087/trust}")
    private String trust;

    @Value("${app.internal-api-key:}")
    private String key;

    public RecoveryReceipt recoverLowScore(UUID providerId, long expectedSourceVersion, UUID actorId, String reason) {
        try {
            var body = Map.of(
                    "actorId", actorId,
                    "expectedSourceVersion", expectedSourceVersion,
                    "reason", reason
            );
            var req = HttpRequest.newBuilder(URI.create(trust + "/internal/providers/" + providerId + "/score-recovery"))
                    .timeout(Duration.ofSeconds(5))
                    .header("X-Internal-Key", key)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();
            var response = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 409) {
                throw new AppException(ErrorCode.STALE_VERSION);
            }
            if (response.statusCode() == 400 || response.statusCode() == 422) {
                throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
            }
            if (response.statusCode() != 200) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            JsonNode root = json.readTree(response.body());
            JsonNode result = root.path("result");
            if (root.path("code").asInt(-1) != 1000
                    || !providerId.toString().equals(result.path("providerId").asText())
                    || !result.path("score").isIntegralNumber()
                    || !result.path("sourceVersion").isIntegralNumber()) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            int score = result.path("score").asInt(-1);
            long sourceVersion = result.path("sourceVersion").asLong(-1);
            String policyVersion = result.path("policyVersion").asText("");
            if (score < 0 || score > 100 || sourceVersion <= expectedSourceVersion || !"WG-POLICY-1.0".equals(policyVersion)) {
                throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
            }
            return new RecoveryReceipt(providerId, score, sourceVersion, policyVersion);
        } catch (AppException e) {
            throw e;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        } catch (Exception e) {
            throw new AppException(ErrorCode.DEPENDENCY_UNAVAILABLE);
        }
    }
}

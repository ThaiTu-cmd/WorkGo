package com.workgo.communication.service.storage;

import com.workgo.communication.exception.AppException;
import com.workgo.communication.exception.ErrorCode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Locale;

/** Private Cloudflare R2 storage adapter for Communication attachments with AWS SigV4 signing. */
@Component
@ConditionalOnProperty(name = "app.storage.type", havingValue = "r2")
public class R2FileStorage implements FileStorage {

    private static final DateTimeFormatter AMZ_DATE = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'", Locale.ROOT);
    private static final DateTimeFormatter DATE_STAMP = DateTimeFormatter.ofPattern("yyyyMMdd", Locale.ROOT);
    private static final String EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

    private final HttpClient httpClient;
    private final URI endpoint;
    private final String bucket;
    private final String region;
    private final String accessKey;
    private final String secretKey;
    private final String keyPrefix;
    private final Clock clock;

    @Autowired
    public R2FileStorage(
            @Value("${app.storage.r2.endpoint:}") String endpoint,
            @Value("${app.storage.r2.bucket:}") String bucket,
            @Value("${app.storage.r2.region:auto}") String region,
            @Value("${app.storage.r2.access-key:}") String accessKey,
            @Value("${app.storage.r2.secret-key:}") String secretKey,
            @Value("${app.storage.r2.prefix:communication}") String keyPrefix) {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build(),
                endpoint, bucket, region, accessKey, secretKey, keyPrefix, Clock.systemUTC());
    }

    public R2FileStorage(HttpClient httpClient, String endpoint, String bucket, String region,
                         String accessKey, String secretKey, String keyPrefix, Clock clock) {
        this.httpClient = httpClient;
        this.endpoint = parseAndValidateEndpoint(endpoint);
        this.bucket = bucket == null ? "" : bucket.trim();
        this.region = region == null || region.isBlank() ? "auto" : region.trim();
        this.accessKey = accessKey == null ? "" : accessKey.trim();
        this.secretKey = secretKey == null ? "" : secretKey.trim();
        this.keyPrefix = keyPrefix == null ? "" : keyPrefix.trim().replaceAll("^/+|/+$", "");
        this.clock = clock == null ? Clock.systemUTC() : clock;
    }

    @Override
    public void put(String key, byte[] content) {
        put(key, content, "application/octet-stream");
    }

    @Override
    public void put(String key, byte[] content, String mime) {
        requireConfigured();
        if (content == null || content.length == 0) {
            throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);
        }
        String objectPath = objectPath(key);
        String payloadSha = sha256Hex(content);
        HttpRequest request = signedRequest("PUT", objectPath, payloadSha, HttpRequest.BodyPublishers.ofByteArray(content), mime);
        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new DataAccessResourceFailureException("R2 PUT failed with status " + response.statusCode());
            }
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new DataAccessResourceFailureException("R2 PUT unavailable", e);
        }
    }

    @Override
    public byte[] get(String key) {
        requireConfigured();
        String objectPath = objectPath(key);
        HttpRequest request = signedRequest("GET", objectPath, EMPTY_SHA256, HttpRequest.BodyPublishers.noBody());
        try {
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300 || response.body() == null) {
                throw new DataAccessResourceFailureException("R2 GET failed with status " + response.statusCode());
            }
            return response.body();
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new DataAccessResourceFailureException("R2 GET unavailable", e);
        }
    }

    @Override
    public boolean exists(String key) {
        requireConfigured();
        HttpRequest request = signedRequest("HEAD", objectPath(key), EMPTY_SHA256, HttpRequest.BodyPublishers.noBody());
        try {
            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            if (response.statusCode() == 404) return false;
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new DataAccessResourceFailureException("R2 storage unavailable");
            }
            return true;
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new DataAccessResourceFailureException("R2 storage unavailable");
        }
    }

    @Override
    public void delete(String key) {
        requireConfigured();
        HttpRequest request = signedRequest("DELETE", objectPath(key), EMPTY_SHA256, HttpRequest.BodyPublishers.noBody());
        try {
            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            if (response.statusCode() != 404 && (response.statusCode() < 200 || response.statusCode() >= 300)) {
                throw new DataAccessResourceFailureException("R2 storage unavailable");
            }
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new DataAccessResourceFailureException("R2 storage unavailable");
        }
    }

    private void requireConfigured() {
        if (endpoint == null || bucket.isBlank() || accessKey.isBlank() || secretKey.isBlank()) {
            throw new DataAccessResourceFailureException("R2 storage is not configured");
        }
    }

    private static URI parseAndValidateEndpoint(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim().replaceAll("/+$", "");
        URI uri = URI.create(trimmed);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        boolean validHttps = "https".equals(scheme) && !host.isBlank();
        boolean validLocalHttp = "http".equals(scheme) && ("127.0.0.1".equals(host) || "localhost".equals(host));
        if (!validHttps && !validLocalHttp) {
            throw new IllegalArgumentException("R2 endpoint must use https (or http on localhost/127.0.0.1 for tests)");
        }
        return uri;
    }

    private String objectPath(String key) {
        if (key == null || key.isBlank() || key.indexOf('\0') >= 0 || key.contains("..")) {
            throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);
        }
        String clean = key.replace('\\', '/').replaceAll("^/+|/+$", "");
        if (clean.isBlank() || clean.contains("..")) {
            throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);
        }
        String fullKey = keyPrefix.isEmpty() ? clean : keyPrefix + "/" + clean;
        StringBuilder path = new StringBuilder("/" + encodeSegment(bucket));
        for (String segment : fullKey.split("/")) {
            if (segment.isBlank() || ".".equals(segment) || "..".equals(segment)) {
                throw new AppException(ErrorCode.INVALID_ATTACHMENT_METADATA);
            }
            path.append("/").append(encodeSegment(segment));
        }
        return path.toString();
    }

    private HttpRequest signedRequest(String method, String canonicalUri, String payloadHash, HttpRequest.BodyPublisher body) {
        return signedRequest(method, canonicalUri, payloadHash, body, null);
    }

    private HttpRequest signedRequest(String method, String canonicalUri, String payloadHash, HttpRequest.BodyPublisher body, String mime) {
        ZonedDateTime now = ZonedDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        String amzDate = AMZ_DATE.format(now);
        String dateStamp = DATE_STAMP.format(now);
        String hostHeader = endpoint.getPort() > 0 ? endpoint.getHost() + ":" + endpoint.getPort() : endpoint.getHost();

        String canonicalHeaders = "host:" + hostHeader + "\n"
                + "x-amz-content-sha256:" + payloadHash + "\n"
                + "x-amz-date:" + amzDate + "\n";
        String signedHeaders = "host;x-amz-content-sha256;x-amz-date";
        String canonicalRequest = method + "\n" + canonicalUri + "\n\n" + canonicalHeaders + "\n" + signedHeaders + "\n" + payloadHash;

        String credentialScope = dateStamp + "/" + region + "/s3/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n" + amzDate + "\n" + credentialScope + "\n"
                + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));
        byte[] signingKey = deriveSigningKey(secretKey, dateStamp, region, "s3");
        String signature = HexFormat.of().formatHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + accessKey + "/" + credentialScope
                + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;

        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(endpoint.toString() + canonicalUri))
                .timeout(Duration.ofSeconds(30))
                .method(method, body)
                .header("x-amz-content-sha256", payloadHash)
                .header("x-amz-date", amzDate)
                .header("Authorization", authorization);
        if (mime != null && mime.matches("[a-zA-Z0-9!#$&^_.+\\-]+/[a-zA-Z0-9!#$&^_.+\\-]+")) {
            request.header("Content-Type", mime);
        }
        return request.build();
    }

    private static String encodeSegment(String segment) {
        return URLEncoder.encode(segment, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] deriveSigningKey(String secret, String dateStamp, String regionName, String serviceName) {
        byte[] kSecret = ("AWS4" + secret).getBytes(StandardCharsets.UTF_8);
        byte[] kDate = hmacSha256(kSecret, dateStamp);
        byte[] kRegion = hmacSha256(kDate, regionName);
        byte[] kService = hmacSha256(kRegion, serviceName);
        return hmacSha256(kService, "aws4_request");
    }
}

package com.workgo.order.service;

import com.sun.net.httpserver.HttpServer;
import com.workgo.order.dto.ApiResponse;
import com.workgo.order.dto.response.StoredFileResponse;
import com.workgo.order.entity.DeliveryFile;
import com.workgo.order.entity.DeliveryPackage;
import com.workgo.order.entity.Execution;
import com.workgo.order.entity.Order;
import com.workgo.order.entity.StoredFile;
import com.workgo.order.enumeration.DeliveryPackageStatus;
import com.workgo.order.enumeration.ExecutionType;
import com.workgo.order.enumeration.FileContext;
import com.workgo.order.enumeration.OrderStatus;
import com.workgo.order.exception.AppException;
import com.workgo.order.exception.ErrorCode;
import com.workgo.order.exception.GlobalExceptionHandler;
import com.workgo.order.mapper.StoredFileMapperImpl;
import com.workgo.order.reppository.DeliveryPackageRepository;
import com.workgo.order.reppository.DigitalExecutionRepository;
import com.workgo.order.reppository.ExecutionRepository;
import com.workgo.order.reppository.OnsiteExecutionRepository;
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.StoredFileRepository;
import com.workgo.order.reppository.WorkEvidenceRepository;
import com.workgo.order.service.storage.FileStorage;
import com.workgo.order.service.storage.FileTypeDetector;
import com.workgo.order.service.storage.R2FileStorage;
import com.workgo.order.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;

import java.lang.reflect.Field;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OrderFileTransferEfficiencyTest {

    static final class CountingInMemoryStorage implements FileStorage {
        private final Map<String, byte[]> objects = new HashMap<>();
        private final Map<String, StoredObjectMetadata> metaOverrides = new HashMap<>();
        private final AtomicInteger putCount = new AtomicInteger();
        private final AtomicInteger getCount = new AtomicInteger();
        private final AtomicInteger headCount = new AtomicInteger();
        private final AtomicBoolean failHead = new AtomicBoolean();

        @Override
        public void put(String key, byte[] content) {
            putCount.incrementAndGet();
            objects.put(key, content.clone());
        }

        @Override
        public byte[] get(String key) {
            getCount.incrementAndGet();
            byte[] data = objects.get(key);
            if (data == null) {
                throw new AppException(ErrorCode.ORDER_FILE_NOT_FOUND);
            }
            return data.clone();
        }

        @Override
        public Optional<StoredObjectMetadata> head(String key) {
            headCount.incrementAndGet();
            if (failHead.get()) {
                throw new AppException(ErrorCode.ORDER_FILE_STORAGE_ERROR);
            }
            if (metaOverrides.containsKey(key)) {
                return Optional.ofNullable(metaOverrides.get(key));
            }
            byte[] data = objects.get(key);
            if (data == null) {
                return Optional.empty();
            }
            return Optional.of(new StoredObjectMetadata(data.length, sha256Hex(data)));
        }

        @Override
        public boolean exists(String key) {
            return head(key).map(m -> m.contentLength() > 0).orElse(false);
        }

        @Override
        public void delete(String key) {
            objects.remove(key);
            metaOverrides.remove(key);
        }

        void corrupt(String key, byte[] corrupted) {
            objects.put(key, corrupted);
        }

        void overrideMeta(String key, StoredObjectMetadata meta) {
            metaOverrides.put(key, meta);
        }

        private static String sha256Hex(byte[] bytes) {
            try {
                return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
    }

    @Test
    void uploadDeliveryLoadAndReadinessAvoidRedundantFullPayloadDownloads() throws Exception {
        Field idField = StoredFile.class.getDeclaredField("storedFileId");
        assertFalse(idField.isAnnotationPresent(jakarta.persistence.GeneratedValue.class),
                "StoredFile.storedFileId is assigned before save to match storageKey and must not declare @GeneratedValue");

        UUID orderId = UUID.randomUUID();
        UUID clientId = UUID.randomUUID();
        UUID providerId = UUID.randomUUID();
        UUID providerUserId = UUID.randomUUID();

        Order order = Order.builder()
                .orderId(orderId)
                .clientId(clientId)
                .providerId(providerId)
                .executionType(ExecutionType.DIGITAL)
                .orderStatus(OrderStatus.IN_PROGRESS)
                .build();

        Map<UUID, StoredFile> db = new HashMap<>();
        StoredFileRepository storedFileRepo = mock(StoredFileRepository.class);
        when(storedFileRepo.findFirstByOrderIdAndContextAndUploadedByAndSha256OrderByCreatedAtAsc(any(), any(), any(), any()))
                .thenReturn(Optional.empty());
        when(storedFileRepo.countByOrderIdAndContextAndUploadedBy(any(), any(), any())).thenReturn(0L);
        when(storedFileRepo.save(any(StoredFile.class))).thenAnswer(inv -> {
            StoredFile entity = inv.getArgument(0);
            db.put(entity.getStoredFileId(), entity);
            return entity;
        });
        when(storedFileRepo.findById(any(UUID.class))).thenAnswer(inv -> Optional.ofNullable(db.get(inv.getArgument(0))));

        OrderRepository orderRepo = mock(OrderRepository.class);
        when(orderRepo.findByIdForUpdate(orderId)).thenReturn(Optional.of(order));
        when(orderRepo.findById(orderId)).thenReturn(Optional.of(order));

        TokenUtils tokenUtils = mock(TokenUtils.class);
        when(tokenUtils.getCurrentUserId()).thenReturn(providerUserId);
        when(tokenUtils.getCurrentProviderIdOrNull()).thenReturn(providerId);

        CountingInMemoryStorage storage = new CountingInMemoryStorage();
        OrderFileService service = new OrderFileService(
                storedFileRepo,
                orderRepo,
                new StoredFileMapperImpl(),
                storage,
                new FileTypeDetector(),
                tokenUtils,
                "0123456789abcdef0123456789abcdef"
        );

        byte[] pdfBytes = "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n".getBytes(StandardCharsets.US_ASCII);
        MockMultipartFile multipart = new MockMultipartFile("file", "22_BC_HTTM.pdf", "application/pdf", pdfBytes);

        StoredFileResponse uploaded = service.upload(orderId, FileContext.DELIVERY, multipart, null);
        assertNotNull(uploaded.getStoredFileId());
        StoredFile persisted = db.get(uploaded.getStoredFileId());
        assertNotNull(persisted);
        assertEquals(orderId + "/" + uploaded.getStoredFileId(), persisted.getStorageKey());

        StoredFile loadedForDelivery = service.loadOwnFile(orderId, uploaded.getStoredFileId(), FileContext.DELIVERY);
        assertEquals(uploaded.getStoredFileId(), loadedForDelivery.getStoredFileId());

        Execution execution = Execution.builder().executionId(UUID.randomUUID()).order(order).executionType(ExecutionType.DIGITAL).build();
        DeliveryPackage pkg = DeliveryPackage.builder()
                .deliveryPackageId(UUID.randomUUID())
                .execution(execution)
                .versionNo(1)
                .status(DeliveryPackageStatus.SUBMITTED)
                .files(List.of(DeliveryFile.builder()
                        .deliveryFileId(UUID.randomUUID())
                        .storedFileId(uploaded.getStoredFileId())
                        .sizeBytes((long) pdfBytes.length)
                        .build()))
                .build();

        DeliveryPackageRepository deliveryRepo = mock(DeliveryPackageRepository.class);
        when(deliveryRepo.findFirstByExecution_ExecutionIdOrderByVersionNoDesc(execution.getExecutionId()))
                .thenReturn(Optional.of(pkg));
        DeliveryReadinessService readiness = new DeliveryReadinessService(
                storedFileRepo, deliveryRepo, mock(WorkEvidenceRepository.class), service);
        assertTrue(readiness.ready(order, execution));

        assertEquals(1, storage.putCount.get());
        assertEquals(0, storage.getCount.get(), "Upload, delivery submission, and readiness check must use HEAD instead of full GET");
        assertTrue(storage.headCount.get() >= 3);

        byte[] downloaded = service.readStoredContent(persisted);
        assertArrayEquals(pdfBytes, downloaded);
        assertEquals(1, storage.getCount.get());

        // Size mismatch on HEAD fails readiness with zero extra GET.
        storage.overrideMeta(persisted.getStorageKey(), new FileStorage.StoredObjectMetadata(pdfBytes.length - 1L, persisted.getSha256()));
        assertFalse(readiness.ready(order, execution));
        assertEquals(1, storage.getCount.get());

        // Checksum mismatch on HEAD fails readiness with zero extra GET.
        storage.overrideMeta(persisted.getStorageKey(), new FileStorage.StoredObjectMetadata(pdfBytes.length, "0".repeat(64)));
        assertFalse(readiness.ready(order, execution));
        assertEquals(1, storage.getCount.get());

        // Zero-byte object fails readiness.
        storage.overrideMeta(persisted.getStorageKey(), new FileStorage.StoredObjectMetadata(0L, persisted.getSha256()));
        assertFalse(readiness.ready(order, execution));

        // Legacy object without checksum header falls back to GET and blocks corrupted bytes.
        storage.overrideMeta(persisted.getStorageKey(), new FileStorage.StoredObjectMetadata(pdfBytes.length, null));
        storage.corrupt(persisted.getStorageKey(), "%PDF-1.4-corrupted-same-length-pad!!".getBytes(StandardCharsets.US_ASCII));
        assertFalse(readiness.ready(order, execution));
        assertEquals(2, storage.getCount.get());

        // Storage outage / 5xx blocks auto-complete and pauses timer with EVIDENCE.
        storage.failHead.set(true);
        order.setOrderStatus(OrderStatus.DELIVERED);
        Instant now = Instant.parse("2027-01-02T00:00:00Z");
        order.setAutoCompleteAt(now.minusSeconds(1));
        ExecutionRepository execRepo = mock(ExecutionRepository.class);
        when(execRepo.findByOrder_OrderId(orderId)).thenReturn(Optional.of(execution));
        OrderStatusService statusService = mock(OrderStatusService.class);
        DeadlinePolicyService deadlinePolicy = mock(DeadlinePolicyService.class);
        TrustDisputeGuard guard = mock(TrustDisputeGuard.class);
        when(guard.permitsPaymentSync(orderId)).thenReturn(true);
        AutoCompleteService autoComplete = new AutoCompleteService(
                orderRepo, execRepo, mock(OnsiteExecutionRepository.class),
                mock(DigitalExecutionRepository.class), deliveryRepo, statusService,
                mock(OnsiteFlowService.class), deadlinePolicy, guard, readiness,
                Clock.fixed(now, ZoneOffset.UTC));
        autoComplete.complete(orderId);
        verify(deadlinePolicy).pauseForError(order, "EVIDENCE");
        verify(statusService, never()).transition(any(), any(), any(), any());

        storage.failHead.set(false);
        storage.corrupt(persisted.getStorageKey(), "%PDF-1.4-corrupted".getBytes(StandardCharsets.US_ASCII));
        AppException err = assertThrows(AppException.class, () -> service.readStoredContent(persisted));
        assertEquals(ErrorCode.ORDER_FILE_STORAGE_ERROR, err.getErrorCode());
    }

    @Test
    void r2FileStorageSendsChecksumOnPutAndIgnoresEtagOnHead() throws Exception {
        byte[] payload = "%PDF-1.4\nhello\n".getBytes(StandardCharsets.US_ASCII);
        byte[] shaBytes = MessageDigest.getInstance("SHA-256").digest(payload);
        String shaHex = HexFormat.of().formatHex(shaBytes);
        String shaB64 = Base64.getEncoder().encodeToString(shaBytes);
        AtomicReference<String> putChecksum = new AtomicReference<>();
        AtomicReference<String> putMetaSha = new AtomicReference<>();
        AtomicReference<String> headMode = new AtomicReference<>("VALID");

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String method = exchange.getRequestMethod();
            if ("PUT".equals(method)) {
                putChecksum.set(exchange.getRequestHeaders().getFirst("x-amz-checksum-sha256"));
                putMetaSha.set(exchange.getRequestHeaders().getFirst("x-amz-meta-sha256"));
                exchange.sendResponseHeaders(200, -1);
            } else if ("HEAD".equals(method)) {
                switch (headMode.get()) {
                    case "VALID" -> {
                        exchange.getResponseHeaders().set("Content-Length", String.valueOf(payload.length));
                        exchange.getResponseHeaders().set("ETag", "\"not-a-sha256\"");
                        exchange.getResponseHeaders().set("x-amz-checksum-sha256", shaB64);
                        exchange.sendResponseHeaders(200, -1);
                    }
                    case "ETAG_ONLY" -> {
                        exchange.getResponseHeaders().set("Content-Length", String.valueOf(payload.length));
                        exchange.getResponseHeaders().set("ETag", "\"" + shaHex + "\"");
                        exchange.sendResponseHeaders(200, -1);
                    }
                    case "CONFLICT" -> {
                        exchange.getResponseHeaders().set("Content-Length", String.valueOf(payload.length));
                        exchange.getResponseHeaders().set("x-amz-checksum-sha256", shaB64);
                        exchange.getResponseHeaders().set("x-amz-meta-sha256", "a".repeat(64));
                        exchange.sendResponseHeaders(200, -1);
                    }
                    case "ZERO" -> {
                        exchange.getResponseHeaders().set("Content-Length", "0");
                        exchange.sendResponseHeaders(200, -1);
                    }
                    default -> exchange.sendResponseHeaders(500, -1);
                }
            } else {
                exchange.sendResponseHeaders(404, -1);
            }
            exchange.close();
        });
        server.start();
        try {
            String endpoint = "http://127.0.0.1:" + server.getAddress().getPort();
            R2FileStorage r2 = new R2FileStorage(
                    HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build(),
                    endpoint, "test-bucket", "auto", "ak", "sk", "order",
                    Clock.fixed(Instant.parse("2027-01-01T00:00:00Z"), ZoneOffset.UTC));

            r2.put("o1/f1", payload, "application/pdf");
            assertEquals(shaB64, putChecksum.get());
            assertEquals(shaHex, putMetaSha.get());

            var validMeta = r2.head("o1/f1").orElseThrow();
            assertEquals(payload.length, validMeta.contentLength());
            assertEquals(shaHex, validMeta.sha256Hex());

            headMode.set("ETAG_ONLY");
            var etagOnly = r2.head("o1/f1").orElseThrow();
            assertEquals(payload.length, etagOnly.contentLength());
            assertNull(etagOnly.sha256Hex(), "ETag must never be treated as SHA-256");

            headMode.set("CONFLICT");
            assertEquals("", r2.head("o1/f1").orElseThrow().sha256Hex());

            headMode.set("ZERO");
            assertFalse(r2.exists("o1/f1"));

            headMode.set("ERROR");
            assertEquals(ErrorCode.ORDER_FILE_STORAGE_ERROR,
                    assertThrows(AppException.class, () -> r2.head("o1/f1")).getErrorCode());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void runtimeExceptionWithNullMessageStillReturnsNonBlankErrorMessage() {
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        var method = assertDoesNotThrow(() -> GlobalExceptionHandler.class.getDeclaredMethod("handlingRunTimeException", RuntimeException.class));
        method.setAccessible(true);
        @SuppressWarnings("unchecked")
        ResponseEntity<ApiResponse<?>> response = assertDoesNotThrow(
                () -> (ResponseEntity<ApiResponse<?>>) method.invoke(handler, new NullPointerException()));
        assertEquals(500, response.getStatusCode().value());
        assertNotNull(response.getBody());
        assertNotNull(response.getBody().getMessage());
        assertFalse(response.getBody().getMessage().isBlank());
    }
}

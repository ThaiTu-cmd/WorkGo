package com.workgo.order.service;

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
import com.workgo.order.reppository.OrderRepository;
import com.workgo.order.reppository.StoredFileRepository;
import com.workgo.order.reppository.WorkEvidenceRepository;
import com.workgo.order.service.storage.FileStorage;
import com.workgo.order.service.storage.FileTypeDetector;
import com.workgo.order.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class OrderFileTransferEfficiencyTest {

    static final class CountingInMemoryStorage implements FileStorage {
        private final Map<String, byte[]> objects = new HashMap<>();
        private final AtomicInteger putCount = new AtomicInteger();
        private final AtomicInteger getCount = new AtomicInteger();
        private final AtomicInteger existsCount = new AtomicInteger();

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
        public boolean exists(String key) {
            existsCount.incrementAndGet();
            byte[] data = objects.get(key);
            return data != null && data.length > 0;
        }

        @Override
        public void delete(String key) {
            objects.remove(key);
        }

        void corrupt(String key, byte[] corrupted) {
            objects.put(key, corrupted);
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
        assertEquals(0, storage.getCount.get(), "Upload, delivery submission, and readiness check must use HEAD/exists instead of full GET");
        assertTrue(storage.existsCount.get() >= 3);

        byte[] downloaded = service.readStoredContent(persisted);
        assertArrayEquals(pdfBytes, downloaded);
        assertEquals(1, storage.getCount.get());

        storage.corrupt(persisted.getStorageKey(), "%PDF-1.4-corrupted".getBytes(StandardCharsets.US_ASCII));
        AppException err = assertThrows(AppException.class, () -> service.readStoredContent(persisted));
        assertEquals(ErrorCode.ORDER_FILE_STORAGE_ERROR, err.getErrorCode());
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

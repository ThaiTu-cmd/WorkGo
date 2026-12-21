package com.workgo.payment.service;

import com.workgo.payment.dto.request.FeePolicyCreationRequest;
import com.workgo.payment.mapper.FeePolicyMapperImpl;
import com.workgo.payment.service.admin.AdminAuditService;
import com.workgo.payment.utils.TokenUtils;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.*;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(properties={"spring.datasource.url=${WORKGO_REGRESSION_DB}", "spring.datasource.username=postgres",
        "spring.datasource.password=only-test-e0dd","spring.jpa.hibernate.ddl-auto=create-drop"})
@EnabledIfEnvironmentVariable(named="WORKGO_REGRESSION_DB",matches="jdbc:postgresql://127[.]0[.]0[.]1:55886/review")
@AutoConfigureTestDatabase(replace=AutoConfigureTestDatabase.Replace.NONE)
@Import({FeePolicyService.class, FeePolicyMapperImpl.class})
@Transactional(propagation=Propagation.NOT_SUPPORTED)
class ConcurrentFeePolicyTest {
    @Autowired FeePolicyService service;
    @Autowired com.workgo.payment.reppository.FeePolicyVersionRepository policies;

    @org.junit.jupiter.api.BeforeEach void clearPolicies() {
        policies.deleteAllInBatch();
    }

    @Test void activationDisablesScheduledVersionsAndStaleUpdatesConflict() {
        var request = FeePolicyCreationRequest.builder().successFeeRate(new BigDecimal("0.03"))
                .cancellationFeeRate(BigDecimal.ZERO).cancellationFeeCap(BigDecimal.TEN)
                .reason("Review activation");
        var current = service.createVersion(request.build());
        var future = service.createVersion(request.effectiveFrom(java.time.Instant.now().plusSeconds(3600)).build());
        service.setStatus(current.getFeePolicyVersionId(), true, current.getVersion(), "Activate now");
        var scheduled = policies.findById(future.getFeePolicyVersionId()).orElseThrow();
        assertFalse(scheduled.isActive());
        var stale = assertThrows(com.workgo.payment.exception.AppException.class, () ->
                service.setStatus(future.getFeePolicyVersionId(), true, future.getVersion(), "Stale update"));
        assertEquals("FEE_POLICY_CONFLICT", stale.getErrorCode().name());
    }

    @MockBean TokenUtils token;
    @MockBean AdminAuditService audit;
    @Test void parallelCreatesGetDistinctNumbersEvenOnEmptyDatabase() throws Exception {
        var gate = new CyclicBarrier(6);
        try (var pool = Executors.newFixedThreadPool(6)) {
            var tasks = new ArrayList<Future<Integer>>();
            for (int i=0; i<6; i++) tasks.add(pool.submit(() -> {
                gate.await(10,TimeUnit.SECONDS);
                return service.createVersion(FeePolicyCreationRequest.builder().successFeeRate(new BigDecimal("0.0314"))
                        .cancellationFeeRate(BigDecimal.ZERO).cancellationFeeCap(BigDecimal.TEN)
                        .reason("Concurrent policy").build()).getVersionNo();
            }));
            var numbers = new HashSet<Integer>();
            for (var task : tasks) numbers.add(task.get(20,TimeUnit.SECONDS));
            assertEquals(Set.of(1,2,3,4,5,6), numbers);
        }
    }
}

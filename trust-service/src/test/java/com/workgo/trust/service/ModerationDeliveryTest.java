package com.workgo.trust.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.trust.entity.*;
import com.workgo.trust.enumeration.*;
import com.workgo.trust.repository.*;
import com.workgo.trust.repository.client.*;
import com.workgo.trust.utils.TokenUtils;
import com.workgo.trust.exception.AppException;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DataJpaTest(properties={"spring.jpa.hibernate.ddl-auto=create-drop", "app.workers.enabled=false",
        "spring.datasource.url=${WORKGO_REGRESSION_DB}", "spring.datasource.username=postgres", "spring.datasource.password=only-test-e0dd"})
@org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(named="WORKGO_REGRESSION_DB",matches="jdbc:postgresql://127[.]0[.]0[.]1:55886/review")
@org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase(
        replace=org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase.Replace.NONE)
@Import({TrustAdminService.class,TrustTransactions.class,TrustOutbox.class,TrustOutboxStore.class,ObjectMapper.class})
@Transactional(propagation=Propagation.NOT_SUPPORTED)
class ModerationDeliveryTest {
    @Autowired ReportRepository reports;
    @Autowired TrustOutboxEventRepository events;
    @Autowired TrustAdminService admin;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired TrustOutboxStore store;
    @Autowired TrustOutbox outbox;
    @Autowired ObjectMapper json;
    @MockBean JobClient jobs;
    @MockBean CatalogClient catalog;
    @MockBean IdentityClient identity;
    @MockBean TokenUtils token;
    final UUID author=UUID.randomUUID(),actor=UUID.randomUUID(),target=UUID.randomUUID();
    TrustOutboxWorker worker;
    @BeforeEach void setup() {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("admin",null,"ROLE_ADMIN"));
        when(token.hasRole("ROLE_ADMIN")).thenReturn(true);
        when(token.getCurrentUserId()).thenReturn(actor);
        worker=new TrustOutboxWorker(null,events,null,store,outbox,json,null,identity,catalog,jobs,null,null);
    }
    @AfterEach void clear(){ SecurityContextHolder.clearContext(); }
    @Test void repeatedTimeoutReleasesReportAndAuditsFailure() {
        var id=create(ReportTargetType.POST).getReportId();
        when(jobs.moderationState(target)).thenReturn(new JobClient.InternalModerationResult(target,author,false,1));
        when(jobs.moderateJob(eq(target),any())).thenThrow(new TrustClientException(503,null));
        admin.resolveReport(id,"HIDE",0,1L,"check",List.of());
        var task=events.findByAggregateIdAndEventType(id,ReportModeration.EVENT).orElseThrow();
        task.setAttempts(4);
        events.saveAndFlush(task);
        worker.deliver(task.getId());
        assertEquals(OutboxStatus.FAILED, events.findById(task.getId()).orElseThrow().getStatus());
        assertEquals(OutboxStatus.FAILED, events.latestModeration(List.of(id)).getFirst().getStatus());
        assertEquals(1, jdbc.queryForObject("select count(*) from trust_admin_audit where target_id=? and action='REPORT_MODERATION_FAILED'",Integer.class,id));
        var report=reports.findById(id).orElseThrow();
        admin.resolveReport(id,"DISMISS",report.getVersion(),"reviewed",List.of());
        assertEquals(ReportStatus.REJECTED,reports.findById(id).orElseThrow().getStatus());
    }
    @Test void invalidPayloadReleasesClaimAndFailsPermanently() {
        var id=create(ReportTargetType.POST).getReportId();
        var task=events.saveAndFlush(TrustOutboxEvent.builder().aggregateType("REPORT").aggregateId(id)
                .eventType(ReportModeration.EVENT).payload("{").build());
        worker.deliver(task.getId());
        var failed=events.findById(task.getId()).orElseThrow();
        assertEquals(OutboxStatus.FAILED,failed.getStatus());
        assertNull(failed.getClaimToken());
        assertEquals("INVALID_MODERATION_PAYLOAD",failed.getLastError());
    }
    Report create(ReportTargetType type){
        return reports.saveAndFlush(Report.builder().targetId(target).targetType(type).reason("report")
                .reporterId(UUID.randomUUID()).build());
    }
    @Test void lostReplyIsRetriedAndFinalizedOnce() {
        var report=create(ReportTargetType.POST);
        var id=report.getReportId();
        var visible=new JobClient.InternalModerationResult(target,author,false,2);
        when(jobs.moderationState(target)).thenReturn(visible,visible,new JobClient.InternalModerationResult(target,author,true,3));
        when(jobs.moderateJob(eq(target),any())).thenThrow(new TrustClientException(503,null));
        admin.resolveReport(id,"HIDE",0,2L,"x".repeat(1000),List.of());
        var task=events.findByAggregateIdAndEventType(id,ReportModeration.EVENT).orElseThrow();
        var pending=reports.findById(id).orElseThrow();
        assertEquals(ReportStatus.REVIEWING,pending.getStatus());
        assertThrows(AppException.class,()->admin.resolveReport(id,"DISMISS",pending.getVersion(),"cancel",List.of()));
        SecurityContextHolder.clearContext();
        worker.deliver(task.getId());
        var retry=events.findById(task.getId()).orElseThrow();
        assertEquals(OutboxStatus.PENDING,retry.getStatus());
        assertEquals(ReportStatus.REVIEWING,reports.findById(id).orElseThrow().getStatus());
        retry.setNextAttemptAt(Instant.EPOCH);
        events.saveAndFlush(retry);
        worker.deliver(task.getId());
        worker.deliver(task.getId());
        verify(jobs,times(1)).moderateJob(eq(target),any());
        assertEquals(OutboxStatus.COMPLETED,events.findById(task.getId()).orElseThrow().getStatus());
        var done=reports.findById(id).orElseThrow();
        assertEquals(ReportStatus.RESOLVED,done.getStatus());
        assertEquals(actor,done.getResolvedBy());
        assertEquals(2,events.findAll().stream().filter(e->id.equals(e.getAggregateId())&&"notification.send".equals(e.getEventType())).count());
    }
    @Test void staleServiceCannotBeHiddenOrReportedAsResolved() {
        var report=create(ReportTargetType.SERVICE);
        var id=report.getReportId();
        when(catalog.moderationState(target)).thenReturn(
            new CatalogClient.InternalModerationResult(target,author,false,1),
            new CatalogClient.InternalModerationResult(target,author,false,2));
        admin.resolveReport(id,"REMOVE",0,1L,"hide",List.of());
        var task=events.findByAggregateIdAndEventType(id,ReportModeration.EVENT).orElseThrow();
        worker.deliver(task.getId());
        assertEquals(OutboxStatus.FAILED,events.findById(task.getId()).orElseThrow().getStatus());
        verify(catalog,never()).moderateService(any(),any());
        assertEquals(ReportStatus.REVIEWING,reports.findById(id).orElseThrow().getStatus());
        assertFalse(events.existsByAggregateIdAndEventTypeAndStatus(id,"notification.send",OutboxStatus.PENDING));
    }
    @Test void auditFailureAfterCatalogAckRollsBackNotificationsAndRetriesFromHiddenState() {
        var id=create(ReportTargetType.SERVICE).getReportId();
        var visible=new CatalogClient.InternalModerationResult(target,author,false,1);
        var hidden=new CatalogClient.InternalModerationResult(target,author,true,2);
        when(catalog.moderationState(target)).thenReturn(visible,visible,hidden);
        when(catalog.moderateService(eq(target),any())).thenReturn(hidden);
        admin.resolveReport(id,"REMOVE",0,1L,"remove",List.of());
        var task=events.findByAggregateIdAndEventType(id,ReportModeration.EVENT).orElseThrow();
        jdbc.execute("alter table trust_admin_audit add constraint force_audit_failure check (action <> 'REPORT_RESOLUTION_REMOVE') not valid");
        try {
            worker.deliver(task.getId());
            assertEquals(ReportStatus.REVIEWING,reports.findById(id).orElseThrow().getStatus());
            assertFalse(events.existsByAggregateIdAndEventTypeAndStatus(id,"notification.send",OutboxStatus.PENDING));
        } finally {
            jdbc.execute("alter table trust_admin_audit drop constraint force_audit_failure");
        }
        var retry=events.findById(task.getId()).orElseThrow();
        assertEquals(OutboxStatus.PENDING,retry.getStatus());
        retry.setNextAttemptAt(Instant.EPOCH);
        events.saveAndFlush(retry);
        worker.deliver(task.getId());
        verify(catalog,times(1)).moderateService(eq(target),any());
        assertEquals(ReportStatus.RESOLVED,reports.findById(id).orElseThrow().getStatus());
        assertEquals(2,events.findAll().stream().filter(e->id.equals(e.getAggregateId())&&"notification.send".equals(e.getEventType())).count());
    }
}

package com.workgo.trust.service;
import com.workgo.trust.entity.*;
import com.workgo.trust.enumeration.ReportStatus;
import com.workgo.trust.exception.AppException;
import com.workgo.trust.repository.*;
import com.workgo.trust.service.storage.FileStorage;
import com.workgo.trust.utils.TokenUtils;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.*;
import java.util.function.Supplier;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class ReportEvidenceTest {
 PrivateEvidenceRepository files=mock(PrivateEvidenceRepository.class);ReportRepository reports=mock(ReportRepository.class);TokenUtils token=mock(TokenUtils.class);TrustTransactions tx=mock(TrustTransactions.class);FileStorage storage=mock(FileStorage.class);PrivateEvidenceService service;
 UUID user=UUID.randomUUID(),id=UUID.randomUUID();Report report;Map<String,byte[]> objects=new HashMap<>();
 byte[] png=Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV/0AAAAASUVORK5CYII=");
 @BeforeEach void setup(){report=Report.builder().reportId(id).reporterId(user).status(ReportStatus.PENDING).build();when(reports.findById(id)).thenReturn(Optional.of(report));when(token.getCurrentUserId()).thenReturn(user);when(files.saveAndFlush(any())).thenAnswer(i->i.getArgument(0));when(tx.locked(any(),any())).thenAnswer(i->((Supplier<?>)i.getArgument(1)).get());doAnswer(i->{objects.put(i.getArgument(0),i.getArgument(1));return null;}).when(storage).put(anyString(),any(byte[].class),anyString());when(storage.get(anyString())).thenAnswer(i->objects.get(i.getArgument(0)));service=new PrivateEvidenceService(files,mock(DisputeRepository.class),token,tx,storage,"01234567890123456789012345678901","/api/v1/trust");ReflectionTestUtils.setField(service,"reports",reports);}
 MockMultipartFile image(){return new MockMultipartFile("file","evidence.png","image/png",png);}
 @Test void reporterUploadIsBoundToReportAndIndependentOfDisputes(){var file=service.uploadReport(id,image(),null);assertEquals(id,file.getReportId());assertNull(file.getDisputeId());assertEquals(user,file.getUploaderId());assertTrue(file.isEvidenceHold());}
 @Test void foreignUploadAndReadAreRejectedButReportAdminCanRead(){when(token.getCurrentUserId()).thenReturn(UUID.randomUUID());assertThrows(AccessDeniedException.class,()->service.uploadReport(id,image(),null));assertThrows(AccessDeniedException.class,()->service.listReport(id));when(token.hasRole("ROLE_ADMIN")).thenReturn(true);assertEquals(List.of(),service.listReport(id));assertThrows(AccessDeniedException.class,()->service.uploadReport(id,image(),null));}
 @Test void reviewingAllowsFilesButResolvedCaseCannotChangeEvidence(){report.setStatus(ReportStatus.REVIEWING);assertNotNull(service.uploadReport(id,image(),null));report.setStatus(ReportStatus.RESOLVED);assertThrows(AppException.class,()->service.uploadReport(id,image(),null));}
}

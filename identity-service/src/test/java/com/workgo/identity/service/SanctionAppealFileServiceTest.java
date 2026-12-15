package com.workgo.identity.service;
import com.workgo.identity.Exception.AppException;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.storage.*;
import com.workgo.identity.util.AttributeUtil;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.MockMultipartFile;
import java.time.*;
import java.net.URI;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class SanctionAppealFileServiceTest {
 ProviderSanctionRepository sanctions=mock(ProviderSanctionRepository.class);SanctionAppealRepository appeals=mock(SanctionAppealRepository.class);SanctionAppealFileRepository files=mock(SanctionAppealFileRepository.class);AttributeUtil actor=mock(AttributeUtil.class);FileStorage storage=mock(FileStorage.class);SanctionAppealFileService service;
 UUID id=UUID.randomUUID(),user=UUID.randomUUID();Instant now=Instant.parse("2026-12-14T00:00:00Z");ProviderSanction sanction;Map<String,byte[]> objects=new HashMap<>();SanctionAppealFile saved;
 byte[] png=Base64.getDecoder().decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jV/0AAAAASUVORK5CYII=");
 @BeforeEach void setup(){sanction=new ProviderSanction();sanction.setId(id);sanction.setUserId(user);sanction.setEffectiveAt(now.minusSeconds(86400));when(sanctions.lock(id)).thenReturn(Optional.of(sanction));when(sanctions.findById(id)).thenReturn(Optional.of(sanction));when(actor.getCurrentUser()).thenReturn(User.builder().userId(user).build());when(files.saveAndFlush(any())).thenAnswer(i->{saved=i.getArgument(0);when(files.findById(saved.getId())).thenReturn(Optional.of(saved));return saved;});doAnswer(i->{objects.put(i.getArgument(0),i.getArgument(1));return null;}).when(storage).put(anyString(),any(byte[].class),anyString());when(storage.get(anyString())).thenAnswer(i->objects.get(i.getArgument(0)));service=new SanctionAppealFileService(sanctions,appeals,files,actor,storage,new FileTypeDetector(),Clock.fixed(now,ZoneOffset.UTC),"01234567890123456789012345678901");}
 MockMultipartFile image(){return new MockMultipartFile("file","evidence.png","image/png",png);}
 @Test void ownerFileHasPrivateSignedDownloadAndChecksumProtection(){var receipt=service.upload(id,image());var link=service.download(id,receipt.id());String query=URI.create(link.url()).getQuery();long expires=Long.parseLong(query.split("&")[0].substring(8));String signature=query.split("&")[1].substring(10);assertArrayEquals(png,service.content(id,receipt.id(),expires,signature).bytes());assertThrows(AppException.class,()->service.content(id,receipt.id(),expires,"bad"));objects.put(saved.getStorageKey(),new byte[]{0});assertThrows(AppException.class,()->service.content(id,receipt.id(),expires,signature));}
 @Test void foreignOrLateAppealCannotUpload(){when(actor.getCurrentUser()).thenReturn(User.builder().userId(UUID.randomUUID()).build());assertThrows(AppException.class,()->service.upload(id,image()));verifyNoInteractions(storage);when(actor.getCurrentUser()).thenReturn(User.builder().userId(user).build());sanction.setEffectiveAt(now.minus(Duration.ofDays(8)));assertThrows(AppException.class,()->service.upload(id,image()));verifyNoInteractions(storage);}
 @Test void completedReviewAndDisguisedFileCannotUpload(){var appeal=new SanctionAppeal();appeal.setStatus("ACCEPTED");when(appeals.findBySanctionIdAndUserId(id,user)).thenReturn(Optional.of(appeal));assertThrows(AppException.class,()->service.upload(id,image()));when(appeals.findBySanctionIdAndUserId(id,user)).thenReturn(Optional.empty());assertThrows(AppException.class,()->service.upload(id,new MockMultipartFile("file","fake.png","image/png","<html>bad</html>".getBytes())));verifyNoInteractions(storage);}
}

package com.workgo.catalog.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.catalog.entity.*;
import com.workgo.catalog.enumeration.*;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.mapper.*;
import com.workgo.catalog.repository.*;
import com.workgo.catalog.service.admin.AdminAuditService;
import com.workgo.catalog.utils.TokenUtils;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringJUnitConfig(CatalogExtrasServiceTest.Config.class)
class CatalogExtrasServiceTest {
 @Configuration @EnableMethodSecurity @Import(CatalogExtrasService.class)
 static class Config {
  @Bean ServiceRepository services(){return mock(ServiceRepository.class);}
  @Bean BookingSlotRepository slots(){return mock(BookingSlotRepository.class);}
  @Bean TokenUtils tokens(){return mock(TokenUtils.class);}
  @Bean ServiceMapper mapper(){return new ServiceMapperImpl();}
  @Bean BookingSlotMapper slotMapper(){return new BookingSlotMapperImpl();}
  @Bean JdbcTemplate jdbc(){return mock(JdbcTemplate.class);}
  @Bean ObjectMapper json(){return new ObjectMapper();}
  @Bean AdminAuditService audit(){return mock(AdminAuditService.class);}
  @Bean EntityManager em(){return mock(EntityManager.class);}
 }
 @Autowired CatalogExtrasService extras;
 @Autowired ServiceRepository services;
 @Autowired BookingSlotRepository slots;
 @Autowired TokenUtils tokens;
 @Autowired JdbcTemplate jdbc;
 @Autowired AdminAuditService audit;
 UUID id=UUID.randomUUID();
 @BeforeEach void resetMocks(){reset(services,slots,tokens,jdbc,audit);}
 @Test @WithMockUser(roles="CLIENT") void clientCannotEditFaqOrSlotOrModerate(){
  assertThrows(AccessDeniedException.class,()->extras.saveFaqs(id,List.of()));
  assertThrows(AccessDeniedException.class,()->extras.blockSlot(id,true,null));
  assertThrows(AccessDeniedException.class,()->extras.moderate(id,true,0,"reason"));
  verifyNoInteractions(services,slots,jdbc);
 }
 @Test @WithMockUser(roles="SUPER_ADMIN") void superAdminCannotMutateModeration(){assertThrows(AccessDeniedException.class,()->extras.moderate(id,true,0,"reason"));}
 @Test @WithMockUser(roles="PROVIDER") void faqRequiresOwnerAndValidContent(){
  var service=Service.builder().serviceId(id).providerId(UUID.randomUUID()).build();
  when(services.findByIdForRatingUpdate(id)).thenReturn(Optional.of(service));
  doThrow(new AccessDeniedException("owner")).when(tokens).assertServiceOwner(service);
  assertThrows(AccessDeniedException.class,()->extras.saveFaqs(id,List.of(new CatalogExtrasService.Faq("Q","A"))));
  verify(services,never()).save(any()); reset(tokens);
  assertThrows(AppException.class,()->extras.saveFaqs(id,List.of(new CatalogExtrasService.Faq(" ","A"))));
  extras.saveFaqs(id,List.of(new CatalogExtrasService.Faq("Q","A")));
  assertEquals("[{\"question\":\"Q\",\"answer\":\"A\"}]",service.getFaqJson());
 }
 @Test @WithMockUser(roles="PROVIDER") void slotRejectsStaleVersionHeldOrdersAndPastSlots(){
  var slot=BookingSlot.builder().service(Service.builder().providerId(id).build()).status(BookingStatus.AVAILABLE).startedAt(Instant.now().plusSeconds(3600)).version("v1").build();
  when(slots.findByIdForUpdate(id)).thenReturn(Optional.of(slot)); when(slots.saveAndFlush(slot)).thenReturn(slot);
  assertThrows(AppException.class,()->extras.blockSlot(id,true,"old"));
  slot.setStatus(BookingStatus.HELD); assertThrows(AppException.class,()->extras.blockSlot(id,true,"v1"));
  slot.setStatus(BookingStatus.AVAILABLE);slot.setOrder(UUID.randomUUID()); assertThrows(AppException.class,()->extras.blockSlot(id,true,"v1"));
  slot.setOrder(null); slot.setStartedAt(Instant.now().minusSeconds(1));assertThrows(AppException.class,()->extras.blockSlot(id,true,"v1"));
  verify(slots,never()).saveAndFlush(any()); slot.setStartedAt(Instant.now().plusSeconds(3600));
  extras.blockSlot(id,true,"v1");assertEquals(BookingStatus.BLOCKED,slot.getStatus());assertNotEquals("v1",slot.getVersion());
  extras.blockSlot(id,false,slot.getVersion()); assertEquals(BookingStatus.AVAILABLE,slot.getStatus());
 }
 @Test @WithMockUser(roles="ADMIN") void moderationConflictDoesNotAuditSuccess(){
  when(services.findByIdForRatingUpdate(id)).thenReturn(Optional.of(Service.builder().serviceId(id).build()));
  assertThrows(AppException.class,()->extras.moderate(id,true,4,"policy"));verifyNoInteractions(audit);
 }
 @Test @WithMockUser(roles="CLIENT") void savedLookupUsesAuthenticatedUser(){
  var user=UUID.randomUUID(); when(tokens.getCurrentUserId()).thenReturn(user);
  when(jdbc.queryForObject(anyString(),eq(Long.class),eq(user),eq(id))).thenReturn(1L);
  assertTrue(extras.saved(id));verify(jdbc).queryForObject(anyString(),eq(Long.class),eq(user),eq(id));
 }
 @Test void hiddenServiceIsNotPublic(){
  when(services.findById(id)).thenReturn(Optional.of(Service.builder().serviceId(id).moderationHidden(true).providerId(UUID.randomUUID()).build()));
  assertThrows(AppException.class,()->extras.visible(id));
 }
}

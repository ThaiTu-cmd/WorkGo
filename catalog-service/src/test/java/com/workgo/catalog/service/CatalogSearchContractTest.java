package com.workgo.catalog.service;

import com.workgo.catalog.entity.Category;
import com.workgo.catalog.entity.Service;
import com.workgo.catalog.enumeration.ExecutionType;
import com.workgo.catalog.enumeration.ServiceStatus;
import com.workgo.catalog.mapper.ServiceMapperImpl;
import com.workgo.catalog.repository.httpclient.ContextIdentityClient;
import com.workgo.catalog.utils.TokenUtils;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@DataJpaTest(showSql=false, properties={"spring.sql.init.mode=never", "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect"})
@Import({ServiceService.class, ServiceMapperImpl.class})
class CatalogSearchContractTest {
    @Autowired EntityManager em;
    @Autowired ServiceService search;
    @MockBean ContextIdentityClient identity;
    @MockBean TokenUtils tokens;
    @MockBean BookingSlotService slots;
    @MockBean ProviderRestrictionService restrictions;
    UUID rootId, firstProvider=UUID.randomUUID(), secondProvider=UUID.randomUUID();

    @BeforeEach void seed() {
        Category root=Category.builder().name("Gia đình").slug("gia-dinh").build(); em.persist(root); rootId=root.getCategoryId();
        Category child=Category.builder().name("Điện lạnh").slug("dien-lanh").parent(root).build(); em.persist(child);
        em.persist(Service.builder().title("Sửa máy lạnh").slug("sua-lanh").description("Bảo trì").category(child)
            .providerId(firstProvider).executionType(ExecutionType.ONSITE).basePrice(BigDecimal.valueOf(100000)).status(ServiceStatus.PUBLISHED).avgRating(4.5).build());
        em.persist(Service.builder().title("Vệ sinh").slug("ve-sinh").description("Tại nhà").category(child)
            .providerId(secondProvider).executionType(ExecutionType.ONSITE).basePrice(BigDecimal.valueOf(200000)).status(ServiceStatus.PUBLISHED).avgRating(3).build());
        em.flush();
        when(identity.searchProviders(anyString(),anyBoolean())).thenReturn(List.of());
    }
    @Test void rootCategoryIncludesChildrenAndCountCoversAllPages() {
        var page=search.getServices(null,rootId,null,null,null,null,"PRICE_ASC",null,null,false,0,1);
        assertEquals(2,page.getTotalElements()); assertEquals(2,page.getTotalPages()); assertEquals(1,page.getData().size());
        assertEquals(100000,page.getData().getFirst().getBasePrice());
    }
    @Test void accentInsensitiveSearchIncludesProviderNamesAndKeepsCount() {
        when(identity.searchProviders("sua may lanh",false)).thenReturn(List.of(secondProvider));
        var page=search.getServices("SỬA MÁY LẠNH",null,null,null,null,null,"NEWEST",null,null,false,0,12);
        assertEquals(2,page.getTotalElements());
    }
    @Test void ratingAndVerificationAreAppliedBeforeCounting() {
        when(identity.searchProviders("",true)).thenReturn(List.of(firstProvider,secondProvider));
        var page=search.getServices(null,null,null,null,null,null,"NEWEST",4.0,null,true,0,12);
        assertEquals(1,page.getTotalElements()); assertEquals(firstProvider,page.getData().getFirst().getProviderId());
    }
    @Test void parentCategoryKeywordIncludesDescendantServices() {
        assertEquals(2,search.getServices("GIA ĐÌNH",null,null,null,null,null,"NEWEST",null,null,false,0,1).getTotalElements());
    }
    @Test void wildcardCharactersAreLiteral() {
        assertEquals(0,search.getServices("%",null,null,null,null,null,"NEWEST",null,null,false,0,12).getTotalElements());
    }
    @Test void unavailableProviderDirectoryDoesNotReturnIncompleteSearchResults() {
        when(identity.searchProviders("studio",false)).thenThrow(new IllegalStateException("unavailable"));
        assertThrows(IllegalStateException.class,()->search.getServices("studio",null,null,null,null,null,"NEWEST",null,null,false,0,12));
    }
    @Test void moderationHiddenServicesAreExcludedBeforeCounting() {
        em.createNativeQuery("update services set moderation_hidden=true where provider_id=?").setParameter(1,firstProvider).executeUpdate();
        var page=search.getServices(null,null,null,null,null,null,"POPULAR",null,null,false,0,12);
        assertEquals(1,page.getTotalElements());assertEquals(secondProvider,page.getData().getFirst().getProviderId());
    }
}

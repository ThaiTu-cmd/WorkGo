package com.workgo.gateway.configuration;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.gateway.service.IdentityService;
import java.lang.reflect.Method;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.test.util.ReflectionTestUtils;

class ProfileMediaPublicAccessTest {
    @Test
    void onlyContentGetIsPublic() throws Exception {
        var filter = new AuthenticationFilter(mock(IdentityService.class), new ObjectMapper());
        ReflectionTestUtils.setField(filter, "apiPrefix", "/api/v1");
        Method method = AuthenticationFilter.class.getDeclaredMethod("isPublicEndpoint",
                org.springframework.http.server.reactive.ServerHttpRequest.class);
        method.setAccessible(true);
        String path = "/api/v1/identity/profile-media/4c619a42-34ca-42c4-b6b1-21fa1d47d108/content";
        assertTrue((Boolean) method.invoke(filter, MockServerHttpRequest.get(path).build()));
        assertFalse((Boolean) method.invoke(filter, MockServerHttpRequest.method(HttpMethod.POST,
                "/api/v1/identity/profile-media/upload").build()));
    }

    @Test
    void publicProfilesAreReadableButMyProfileRequiresToken() throws Exception {
        var filter = new AuthenticationFilter(mock(IdentityService.class), new ObjectMapper());
        ReflectionTestUtils.setField(filter, "apiPrefix", "/api/v1");
        Method method = AuthenticationFilter.class.getDeclaredMethod("isPublicEndpoint",
                org.springframework.http.server.reactive.ServerHttpRequest.class);
        method.setAccessible(true);
        String id = "4c619a42-34ca-42c4-b6b1-21fa1d47d108";
        assertTrue((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/identity/skills").build()));
        assertTrue((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/identity/users/" + id + "/public-profile").build()));
        assertTrue((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/identity/providers/" + id + "/skills").build()));
        assertTrue((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/trust/providers/" + id + "/reputation").build()));
        assertFalse((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/identity/providers/myProfile/skills").build()));
        assertFalse((Boolean) method.invoke(filter, MockServerHttpRequest.get("/api/v1/identity/providers/myProfile/portfolio").build()));
    }
}

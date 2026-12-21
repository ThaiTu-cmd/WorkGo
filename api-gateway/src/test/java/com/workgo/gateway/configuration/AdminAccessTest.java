package com.workgo.gateway.configuration;

import org.junit.jupiter.api.Test;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;

class AdminAccessTest {
    private final AuthenticationFilter filter = new AuthenticationFilter(null, null);

    private boolean allowed(MockServerHttpRequest request, String role) {
        ReflectionTestUtils.setField(filter, "apiPrefix", "/api/v1");
        return Boolean.TRUE.equals(ReflectionTestUtils.invokeMethod(filter, "allowed", request, role));
    }

    @Test void onlySuperAdminsCanReadAuditLogs() {
        for (String service : "identity catalog payment order job trust communication".split(" ")) {
            String path = "/api/v1/" + service + "/admin/audit-logs";
            assertFalse(allowed(MockServerHttpRequest.get(path).build(), "ROLE_ADMIN"));
            assertTrue(allowed(MockServerHttpRequest.get(path).build(), "ROLE_SUPER_ADMIN"));
            assertFalse(allowed(MockServerHttpRequest.post(path).build(), "ROLE_SUPER_ADMIN"));
        }
    }

    @Test void broadcastIsRestrictedToSuperAdmins() {
        var request = MockServerHttpRequest.post("/api/v1/communication/admin/notifications/broadcast-jobs").build();
        assertFalse(allowed(request, "ROLE_ADMIN"));
        assertTrue(allowed(request, "ROLE_SUPER_ADMIN"));
    }
}

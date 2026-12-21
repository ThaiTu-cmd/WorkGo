package com.workgo.communication;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.communication.dto.request.InternalNotificationCreateReq;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class SupportNotificationTest {
    @Test void acceptsIdentitySupportReferenceAndReturnsSameCode() throws Exception {
        var mapper = new ObjectMapper();
        var request = mapper.readValue("""
                {"type":"SECURITY_SUPPORT_RESOLVE","referenceType":"SECURITY_SUPPORT",
                 "referenceId":"12c71615-51b7-4025-b512-3c0ee4efd312"}
                """, InternalNotificationCreateReq.class);
        assertEquals("SECURITY_SUPPORT", mapper.valueToTree(request).get("referenceType").asText());
    }
}

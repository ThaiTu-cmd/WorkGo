package com.workgo.communication.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;

import java.lang.reflect.Method;
import java.net.URI;
import java.time.Clock;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AttachmentVerificationServiceTest {
    private static final UUID ID = UUID.fromString("bd9ad98c-7180-4f6a-9b9e-c931ead65780");

    @Test
    void canonicalUrlUsesGatewayRelativePathAndAcceptsBothTrustedPaths() throws Exception {
        var service = new AttachmentVerificationService(mock(ConversationService.class), null,
                Clock.systemUTC(), "test-signing-key-at-least-32-characters", "/api/v1/communication");
        Method canonical = AttachmentVerificationService.class.getDeclaredMethod("canonicalFileUrl", UUID.class);
        canonical.setAccessible(true);
        Method trusted = AttachmentVerificationService.class.getDeclaredMethod("extractTrustedFileId", String.class);
        trusted.setAccessible(true);

        String url = (String) canonical.invoke(service, ID);
        assertEquals("/api/v1/communication/attachments/" + ID + "/content", url);
        assertEquals(ID, trusted.invoke(service, url));
        assertEquals(ID, trusted.invoke(service, "/communication/attachments/" + ID + "/content"));
        assertNull(trusted.invoke(service, URI.create("https://evil.example/attachments/" + ID + "/content").toString()));
    }
}

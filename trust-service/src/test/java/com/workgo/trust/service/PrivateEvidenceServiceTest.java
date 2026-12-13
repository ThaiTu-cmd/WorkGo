package com.workgo.trust.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class PrivateEvidenceServiceTest {
    @Test
    void detectsWebpByMagicBytes() throws Exception {
        Method detect = PrivateEvidenceService.class.getDeclaredMethod("detect", byte[].class);
        detect.setAccessible(true);
        byte[] webp = "RIFF\u0000\u0000\u0000\u0000WEBPVP8 ".getBytes(StandardCharsets.US_ASCII);
        assertEquals("image/webp", detect.invoke(null, (Object) webp));
    }
}

package com.workgo.communication;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.workgo.communication.exception.*;
import com.workgo.communication.service.IdentityActiveUserClient;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import java.net.InetSocketAddress;
import java.util.UUID;
import java.util.stream.Stream;
import static org.junit.jupiter.api.Assertions.*;

class BroadcastLimitTest {
    @Test void allNeverSendsToTruncatedAudience() throws Exception {
        var mapper = new ObjectMapper();
        var ids = Stream.generate(UUID::randomUUID).limit(101).toList();
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            var bytes = mapper.writeValueAsBytes(ids);
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        try {
            var client = new IdentityActiveUserClient(mapper);
            ReflectionTestUtils.setField(client, "identityBaseUrl", "http://127.0.0.1:" + server.getAddress().getPort());
            var error = assertThrows(AppException.class, client::fetchAllActiveUserIds);
            assertEquals(ErrorCode.BROADCAST_LIMIT_EXCEEDED, error.getErrorCode());
        } finally {
            server.stop(0);
        }
    }
}

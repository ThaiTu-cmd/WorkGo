package com.workgo.identity.service;
import java.util.UUID;
import java.net.InetSocketAddress;
import com.sun.net.httpserver.HttpServer;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.identity.Exception.AppException;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;

class TrustScoreRecoveryClientTest {
    @Test void upstreamErrorsAreRetryable() throws Exception {
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/", e->{e.sendResponseHeaders(503,-1); e.close();});
        server.start();
        try {
            var client=new TrustScoreRecoveryClient(new ObjectMapper());
            ReflectionTestUtils.setField(client,"trust","http://127.0.0.1:"+server.getAddress().getPort());
            ReflectionTestUtils.setField(client,"key","test");
            var error=assertThrows(AppException.class,()->client.recoverLowScore(UUID.randomUUID(),1,UUID.randomUUID(),"review"));
            assertEquals("DEPENDENCY_UNAVAILABLE",error.getErrorCode().name());
        } finally {server.stop(0);}
    }
}

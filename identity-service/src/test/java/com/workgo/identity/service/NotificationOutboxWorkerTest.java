package com.workgo.identity.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.test.util.ReflectionTestUtils;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.mockito.Mockito.*;
class NotificationOutboxWorkerTest {
 HttpServer server; NotificationOutbox queue; NotificationOutboxWorker worker;
 NotificationOutbox.Delivery delivery; ObjectMapper json=new ObjectMapper(); AtomicReference<String> response=new AtomicReference<>(); java.util.concurrent.atomic.AtomicInteger status=new java.util.concurrent.atomic.AtomicInteger(200);
 @BeforeEach void setup() throws Exception {
  queue=mock(NotificationOutbox.class); delivery=new NotificationOutbox.Delivery(UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),"STATUS_CHANGED","REFERENCE",UUID.randomUUID(),"Title",null);
  when(queue.pending()).thenReturn(List.of(delivery.id()));when(queue.claim(delivery.id())).thenReturn(delivery);
  server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/internal/notifications",exchange->{var bytes=response.get().getBytes(StandardCharsets.UTF_8);exchange.sendResponseHeaders(status.get(),bytes.length);exchange.getResponseBody().write(bytes);exchange.close();});server.start();
  worker=new NotificationOutboxWorker(queue,json);ReflectionTestUtils.setField(worker,"key","test-key");ReflectionTestUtils.setField(worker,"communication","http://127.0.0.1:"+server.getAddress().getPort());
 }
 @AfterEach void cleanup(){server.stop(0);}
 String ack(UUID recipient) throws Exception{return json.writeValueAsString(Map.of("code",1000,"result",Map.of("id",UUID.randomUUID(),"recipientId",recipient,"type",delivery.type(),"referenceType",delivery.referenceType(),"referenceId",delivery.referenceId())));}
 @Test void acknowledgementMustMatchRecipientAndReferenceBeforeDeliveryIsCommitted() throws Exception {
  response.set(ack(UUID.randomUUID()));worker.deliver();verify(queue,never()).acknowledge(any());
  status.set(201);response.set(ack(delivery.recipientId()));worker.deliver();verify(queue).acknowledge(delivery);
 }
 @Test void malformedAcknowledgementLeavesLeaseForRetry(){response.set("{invalid");worker.deliver();verify(queue,never()).acknowledge(any());}
}

package com.workgo.identity.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.net.*;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
@Component @RequiredArgsConstructor
public class NotificationOutboxWorker {
 private final NotificationOutbox queue;
 private final ObjectMapper json;
 private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();
 @Value("${app.services.communication:http://communication-service:8086/communication}") private String communication;
 @Value("${app.internal-api-key:}") private String key;
 @Scheduled(fixedDelay=10000,initialDelay=10000) public void deliver(){
  if(key.isBlank())return;
  for(UUID id:queue.pending()){
   var d=queue.claim(id);if(d==null)continue;
   try{
    var payload=new LinkedHashMap<String,Object>();payload.put("eventId",d.id());payload.put("recipientId",d.recipientId());payload.put("type",d.type());payload.put("referenceType",d.referenceType());payload.put("referenceId",d.referenceId());payload.put("title",d.title());payload.put("content",d.content());
    var request=HttpRequest.newBuilder(URI.create(communication+"/internal/notifications")).timeout(Duration.ofSeconds(5)).header("X-Internal-Key",key).header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
    var response=http.send(request,HttpResponse.BodyHandlers.ofInputStream());byte[] bytes;try(var body=response.body()){bytes=body.readNBytes(65537);}if((response.statusCode()!=200&&response.statusCode()!=201)||bytes.length>65536)continue;
    var envelope=json.readTree(bytes);var ack=envelope.path("result");if(envelope.path("code").asInt()!=1000||!d.recipientId().toString().equals(ack.path("recipientId").asText())||!d.type().equals(ack.path("type").asText())||!d.referenceType().equals(ack.path("referenceType").asText())||!d.referenceId().toString().equals(ack.path("referenceId").asText()))continue;
    UUID.fromString(ack.path("id").asText());queue.acknowledge(d);
   }catch(InterruptedException e){Thread.currentThread().interrupt();return;}catch(Exception retry){ /* Lease expiry retries the immutable event; Communication deduplicates eventId. */ }
  }
 }
}

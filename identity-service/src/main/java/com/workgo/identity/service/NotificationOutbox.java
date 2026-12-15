package com.workgo.identity.service;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import java.time.*;
import java.util.*;
@Service @RequiredArgsConstructor
public class NotificationOutbox {
 private final JdbcTemplate jdbc;
 public record Delivery(UUID id,UUID lease,UUID recipientId,String type,String referenceType,UUID referenceId,String title,String content){}
 @Transactional(propagation=Propagation.MANDATORY)
 public void enqueue(UUID recipient,String type,String referenceType,UUID reference,String title,String content){
  jdbc.update("insert into notification_outbox(id,recipient_id,type,reference_type,reference_id,title,content) values (?,?,?,?,?,?,?)",UUID.randomUUID(),recipient,type,referenceType,reference,title,content);
 }
 public List<UUID> pending(){return jdbc.query("select id from notification_outbox where delivered_at is null and next_attempt_at<=CURRENT_TIMESTAMP order by created_at,id limit 20",(rs,n)->rs.getObject("id",UUID.class));}
 @Transactional public Delivery claim(UUID id){
  UUID lease=UUID.randomUUID();var rows=jdbc.query("update notification_outbox set claim_token=?,attempts=least(attempts+1,1000000),next_attempt_at=? where id=? and delivered_at is null and next_attempt_at<=CURRENT_TIMESTAMP returning *",(rs,n)->new Delivery(id,lease,rs.getObject("recipient_id",UUID.class),rs.getString("type"),rs.getString("reference_type"),rs.getObject("reference_id",UUID.class),rs.getString("title"),rs.getString("content")),lease,Instant.now().plusSeconds(120).atOffset(ZoneOffset.UTC),id);
  return rows.isEmpty()?null:rows.getFirst();
 }
 @Transactional public void acknowledge(Delivery d){jdbc.update("update notification_outbox set delivered_at=CURRENT_TIMESTAMP,claim_token=null where id=? and claim_token=? and delivered_at is null",d.id(),d.lease());}
}

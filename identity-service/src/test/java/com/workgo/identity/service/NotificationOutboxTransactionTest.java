package com.workgo.identity.service;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.embedded.*;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.*;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;
import javax.sql.DataSource;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
@SpringJUnitConfig(NotificationOutboxTransactionTest.Config.class)
class NotificationOutboxTransactionTest {
 @Configuration @EnableTransactionManagement @Import(NotificationOutbox.class)
 static class Config {
  @Bean DataSource dataSource(){return new EmbeddedDatabaseBuilder().setType(EmbeddedDatabaseType.H2).generateUniqueName(true).build();}
  @Bean JdbcTemplate jdbc(DataSource source){return new JdbcTemplate(source);}
  @Bean PlatformTransactionManager transactionManager(DataSource source){return new DataSourceTransactionManager(source);}
 }
 @Autowired NotificationOutbox queue;@Autowired JdbcTemplate jdbc;@Autowired PlatformTransactionManager manager;
 @BeforeEach void schema(){jdbc.execute("create table if not exists notification_outbox(id uuid primary key,recipient_id uuid,type varchar(80),reference_type varchar(30),reference_id uuid,title varchar(255),content text)");jdbc.update("delete from notification_outbox");}
 @Test void eventRollsBackWithBusinessFailureAndRequiresOwningTransaction(){
  UUID user=UUID.randomUUID(),reference=UUID.randomUUID();
  assertThrows(IllegalTransactionStateException.class,()->queue.enqueue(user,"STATUS","REFERENCE",reference,"Title",null));
  var tx=new TransactionTemplate(manager);assertThrows(IllegalStateException.class,()->tx.execute(status->{queue.enqueue(user,"STATUS","REFERENCE",reference,"Title",null);throw new IllegalStateException("business failure");}));
  assertEquals(0,jdbc.queryForObject("select count(*) from notification_outbox",Integer.class));
  tx.executeWithoutResult(status->queue.enqueue(user,"STATUS","REFERENCE",reference,"Title",null));
  assertEquals(user,jdbc.queryForObject("select recipient_id from notification_outbox",UUID.class));assertEquals(reference,jdbc.queryForObject("select reference_id from notification_outbox",UUID.class));
 }
}

package com.workgo.payment.service;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.payment.dto.request.PayoutCreationRequest;
import com.workgo.payment.entity.VerifiedBeneficiary;
import com.workgo.payment.exception.*;
import com.workgo.payment.reppository.VerifiedBeneficiaryRepository;
import com.workgo.payment.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;

@Service @RequiredArgsConstructor
public class BeneficiaryVerificationService {
 private final VerifiedBeneficiaryRepository beneficiaries;
 private final PayoutSourceVerifier verifier;
 private final TokenUtils tokens;
 private final JdbcTemplate jdbc;
 private final ObjectMapper json;
 @Value("${payment.payout.beneficiary-verify-url:}") private String url;
 @Value("${payment.payout.beneficiary-verify-api-key:}") private String apiKey;
 @Value("${payment.payout.merchant:}") private String merchant;
 private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
 @Transactional(noRollbackFor=AppException.class)
 public VerifiedBeneficiary verify(PayoutCreationRequest request){
  validate(request);UUID user=tokens.getCurrentUserId();
  if(!verifier.configured()||url==null||!url.startsWith("https://")||apiKey==null||apiKey.isBlank())throw unavailable();
  jdbc.queryForObject("select pg_advisory_xact_lock(hashtext(?))",Object.class,"beneficiary-verify:"+user);
  var existing=beneficiaries.findById(request.getVerifiedBeneficiaryId());
  if(existing.isPresent()){request.setBeneficiaryEvidence(null);return register(request);}
  long attempts=jdbc.queryForObject("select count(*) from beneficiary_verification_attempts where user_id=? and created_at>?",Long.class,user,Instant.now().minusSeconds(3600).atOffset(ZoneOffset.UTC));
  if(attempts>=6)throw new AppException(ErrorCode.BENEFICIARY_RATE_LIMITED);
  jdbc.update("insert into beneficiary_verification_attempts(id,user_id,created_at) values (?,?,?)",UUID.randomUUID(),user,Instant.now().atOffset(ZoneOffset.UTC));
  try{
   var payload=Map.of("userId",user.toString(),"beneficiaryId",request.getVerifiedBeneficiaryId().toString(),"merchant",merchant,"bankCode",request.getBankCode().trim(),"accountNumber",request.getAccountNumber().trim(),"accountName",request.getAccountName().trim());
   var call=HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10)).header("Authorization","Bearer "+apiKey).header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
   var response=http.send(call,HttpResponse.BodyHandlers.ofInputStream());byte[] bytes;try(var body=response.body()){bytes=body.readNBytes(65537);}
   if(response.statusCode()!=200||bytes.length>65536)throw unavailable();
   request.setBeneficiaryEvidence(json.readValue(bytes,new TypeReference<Map<String,String>>(){}));
   return register(request);
  }catch(InterruptedException e){Thread.currentThread().interrupt();throw unavailable();}catch(AppException e){throw e;}catch(Exception e){throw unavailable();}
 }
 @Transactional public VerifiedBeneficiary register(PayoutCreationRequest r){
  validate(r);var user=tokens.getCurrentUserId();
  jdbc.queryForObject("select pg_advisory_xact_lock(hashtext(?))",Object.class,"beneficiary:"+r.getVerifiedBeneficiaryId());
  verifier.verifyBeneficiary(user,r);var old=beneficiaries.findById(r.getVerifiedBeneficiaryId()).orElse(null);
  if(old!=null){
   if(!user.equals(old.getUserId())||!old.getBankCode().equals(r.getBankCode().trim())||!old.getAccountName().equals(r.getAccountName().trim())||!old.getAccountNumber().equals(r.getAccountNumber().trim())
    ||r.getBeneficiaryEvidence()!=null&&!old.getExpiresAt().equals(Instant.parse(r.getBeneficiaryEvidence().get("expiresAt")).truncatedTo(java.time.temporal.ChronoUnit.MICROS)))throw new AppException(ErrorCode.PAYOUT_IDEMPOTENCY_KEY_REUSED);
   return old;
  }
  var b=new VerifiedBeneficiary();b.setId(r.getVerifiedBeneficiaryId());b.setUserId(user);b.setBankCode(r.getBankCode().trim());b.setAccountName(r.getAccountName().trim());b.setAccountNumber(r.getAccountNumber().trim());b.setVerifiedAt(Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));b.setExpiresAt(Instant.parse(r.getBeneficiaryEvidence().get("expiresAt")).truncatedTo(java.time.temporal.ChronoUnit.MICROS));
  return beneficiaries.saveAndFlush(b);
 }
 private static void validate(PayoutCreationRequest r){if(r==null||r.getVerifiedBeneficiaryId()==null||r.getBankCode()==null||!r.getBankCode().trim().matches("[A-Za-z0-9_-]{2,30}")||r.getAccountNumber()==null||!r.getAccountNumber().trim().matches("[0-9]{8,19}")||r.getAccountName()==null||r.getAccountName().trim().length()<2||r.getAccountName().length()>255||r.getAccountName().matches(".*\\p{C}.*"))throw new AppException(ErrorCode.PAYOUT_REFERENCE_REQUIRED);}
 private static AppException unavailable(){return new AppException(ErrorCode.BENEFICIARY_VERIFICATION_UNAVAILABLE);}
}

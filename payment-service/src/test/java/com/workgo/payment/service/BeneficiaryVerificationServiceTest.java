package com.workgo.payment.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.payment.dto.request.PayoutCreationRequest;
import com.workgo.payment.entity.VerifiedBeneficiary;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.reppository.VerifiedBeneficiaryRepository;
import com.workgo.payment.utils.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import java.io.ByteArrayInputStream;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class BeneficiaryVerificationServiceTest {
 VerifiedBeneficiaryRepository rows=mock(VerifiedBeneficiaryRepository.class);TokenUtils tokens=mock(TokenUtils.class);JdbcTemplate jdbc=mock(JdbcTemplate.class);
 String secret="01234567890123456789012345678901";ObjectMapper json=new ObjectMapper();PayoutSourceVerifier verifier=new PayoutSourceVerifier(secret,"workgo");HttpClient http=mock(HttpClient.class);BeneficiaryVerificationService service;
 UUID user=UUID.randomUUID();PayoutCreationRequest request;
 @BeforeEach void setup(){service=new BeneficiaryVerificationService(rows,verifier,tokens,jdbc,json);ReflectionTestUtils.setField(service,"url","https://bank.example.test/verify");ReflectionTestUtils.setField(service,"apiKey","secret");ReflectionTestUtils.setField(service,"merchant","workgo");ReflectionTestUtils.setField(service,"http",http);ReflectionTestUtils.setField(verifier,"beneficiaries",rows);
  when(tokens.getCurrentUserId()).thenReturn(user);when(rows.saveAndFlush(any())).thenAnswer(i->i.getArgument(0));
  request=PayoutCreationRequest.builder().verifiedBeneficiaryId(UUID.randomUUID()).bankCode("VCB").accountNumber("1234567890").accountName("NGUYEN VAN A").build();
  when(jdbc.queryForObject(startsWith("select count"),eq(Long.class),any(),any())).thenReturn(0L);
 }
 Map<String,String> proof()throws Exception{var p=new TreeMap<String,String>();p.put("kind","BENEFICIARY");p.put("status","VERIFIED");p.put("merchant","workgo");p.put("userId",user.toString());p.put("beneficiaryId",request.getVerifiedBeneficiaryId().toString());p.put("bankCode","VCB");p.put("accountNumber","1234567890");p.put("accountName","NGUYEN VAN A");p.put("expiresAt",Instant.now().plusSeconds(3600).toString());p.put("signature",HmacUtils.hmacSha512(secret,json.writeValueAsString(p)));return p;}
 @SuppressWarnings("unchecked") void reply(Map<String,String> p)throws Exception{HttpResponse<java.io.InputStream> response=mock(HttpResponse.class);when(response.statusCode()).thenReturn(200);when(response.body()).thenReturn(new ByteArrayInputStream(json.writeValueAsBytes(p)));when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);}
 @Test void onlySignedBankReceiptCreatesBeneficiary()throws Exception{reply(proof());var result=service.verify(request);assertEquals(user,result.getUserId());assertEquals(request.getVerifiedBeneficiaryId(),result.getId());verify(rows).saveAndFlush(any());}
 @Test void forgedOrMismatchedProofNeverCreatesBeneficiary()throws Exception{var p=proof();p.put("accountNumber","9999999999");reply(p);assertThrows(AppException.class,()->service.verify(request));verify(rows,never()).saveAndFlush(any());}
 @Test void retryReturnsBoundExistingReceiptWithoutCallingBank(){var b=new VerifiedBeneficiary();b.setId(request.getVerifiedBeneficiaryId());b.setUserId(user);b.setBankCode("VCB");b.setAccountNumber("1234567890");b.setAccountName("NGUYEN VAN A");b.setExpiresAt(Instant.now().plusSeconds(3600));when(rows.findById(b.getId())).thenReturn(Optional.of(b));assertSame(b,service.verify(request));verifyNoInteractions(http);}
 @Test void missingConfigAndRateLimitFailClosed(){ReflectionTestUtils.setField(service,"url","");assertThrows(AppException.class,()->service.verify(request));verifyNoInteractions(http);ReflectionTestUtils.setField(service,"url","https://bank.example.test/verify");when(jdbc.queryForObject(startsWith("select count"),eq(Long.class),any(),any())).thenReturn(6L);assertThrows(AppException.class,()->service.verify(request));verifyNoInteractions(http);}
 @Test void otherUsersCannotReuseVerifiedAccount(){var b=new VerifiedBeneficiary();b.setId(request.getVerifiedBeneficiaryId());b.setUserId(UUID.randomUUID());b.setExpiresAt(Instant.now().plusSeconds(3600));when(rows.findById(b.getId())).thenReturn(Optional.of(b));assertThrows(AppException.class,()->service.verify(request));verifyNoInteractions(http);}
}

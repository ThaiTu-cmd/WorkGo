package com.workgo.identity.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.*;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.*;
import com.workgo.identity.Exception.AppException;
import org.junit.jupiter.api.*;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.test.util.ReflectionTestUtils;
import java.net.http.*;
import java.security.*;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class GoogleIdentityClientTest {
 static KeyPair keys;GoogleIdentityClient client;HttpClient http;
 @BeforeAll static void keypair()throws Exception{var generator=KeyPairGenerator.getInstance("RSA");generator.initialize(2048);keys=generator.generateKeyPair();}
 @BeforeEach void setup(){
  client=new GoogleIdentityClient("client-id","secret","https://workgo.example.test/api/v1/identity/auth/google/callback",new ObjectMapper());http=mock(HttpClient.class);ReflectionTestUtils.setField(client,"http",http);
  var decoder=NimbusJwtDecoder.withPublicKey((RSAPublicKey)keys.getPublic()).build();decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("https://accounts.google.com"));ReflectionTestUtils.setField(client,"decoder",decoder);
 }
 @SuppressWarnings("unchecked") void response(String audience,String nonce,boolean verified,Instant expiry)throws Exception{
  var claims=new JWTClaimsSet.Builder().issuer("https://accounts.google.com").subject("google-subject").audience(audience).expirationTime(Date.from(expiry)).issueTime(Date.from(Instant.now()))
   .claim("email","alice@example.test").claim("email_verified",verified).claim("nonce",nonce).build();var jwt=new SignedJWT(new JWSHeader(JWSAlgorithm.RS256),claims);jwt.sign(new RSASSASigner(keys.getPrivate()));
  HttpResponse<String> response=mock(HttpResponse.class);when(response.statusCode()).thenReturn(200);when(response.body()).thenReturn(new ObjectMapper().writeValueAsString(Map.of("id_token",jwt.serialize())));
  when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
 }
 @Test void verifiesRealSignatureAudienceNonceExpiryAndVerifiedEmail()throws Exception{
  response("client-id","nonce",true,Instant.now().plusSeconds(300));assertEquals("google-subject",client.exchange("code","verifier","nonce").subject());
  response("other-client","nonce",true,Instant.now().plusSeconds(300));assertThrows(AppException.class,()->client.exchange("code","verifier","nonce"));
  response("client-id","wrong",true,Instant.now().plusSeconds(300));assertThrows(AppException.class,()->client.exchange("code","verifier","nonce"));
  response("client-id","nonce",false,Instant.now().plusSeconds(300));assertThrows(AppException.class,()->client.exchange("code","verifier","nonce"));
  response("client-id","nonce",true,Instant.now().minusSeconds(120));assertThrows(AppException.class,()->client.exchange("code","verifier","nonce"));
 }
}

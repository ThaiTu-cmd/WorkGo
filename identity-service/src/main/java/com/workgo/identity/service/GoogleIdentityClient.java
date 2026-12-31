package com.workgo.identity.service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.workgo.identity.Exception.*;
import com.workgo.identity.util.AllowedUrls;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Component;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

@Component
public class GoogleIdentityClient {
 private final String id,secret,redirect;
 private final ObjectMapper json;
 private final JwtDecoder decoder;
 private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
 public GoogleIdentityClient(@Value("${auth.google.client-id:}") String id,@Value("${auth.google.client-secret:}") String secret,@Value("${auth.google.redirect-uri:}") String redirect,ObjectMapper json){
  this.id=id;this.secret=secret;this.redirect=redirect;this.json=json;
  var decoder=NimbusJwtDecoder.withJwkSetUri("https://www.googleapis.com/oauth2/v3/certs").build();
  decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("https://accounts.google.com"));this.decoder=decoder;
 }
 public boolean available(){return !id.isBlank()&&!secret.isBlank()&&AllowedUrls.redirectUri(redirect);}
 public String authorizationUrl(String state,String nonce,String verifier){return "https://accounts.google.com/o/oauth2/v2/auth?"+form(Map.of("client_id",id,"redirect_uri",redirect,"response_type","code","scope","openid email profile","state",state,"nonce",nonce,"code_challenge",GoogleLoginService.challenge(verifier),"code_challenge_method","S256","prompt","select_account"));}
 public record Identity(String subject,String email,String firstName,String lastName){}
 public Identity exchange(String code,String verifier,String nonce){
  if(!available()||code==null||code.length()>4096)throw new AppException(ErrorCode.AUTH_INTEGRATION_UNAVAILABLE);
  try{
   var request=HttpRequest.newBuilder(URI.create("https://oauth2.googleapis.com/token")).timeout(Duration.ofSeconds(10)).header("Content-Type","application/x-www-form-urlencoded")
    .POST(HttpRequest.BodyPublishers.ofString(form(Map.of("grant_type","authorization_code","code",code,"client_id",id,"client_secret",secret,"redirect_uri",redirect,"code_verifier",verifier)))).build();
   var response=http.send(request,HttpResponse.BodyHandlers.ofString());if(response.statusCode()!=200)throw new IllegalArgumentException();
   Jwt jwt=decoder.decode(json.readTree(response.body()).path("id_token").asText());
   if(!jwt.getAudience().contains(id)||jwt.getClaims().containsKey("azp")&&!id.equals(jwt.getClaimAsString("azp"))||!nonce.equals(jwt.getClaimAsString("nonce"))
    ||!Boolean.TRUE.equals(jwt.getClaim("email_verified"))||jwt.getSubject()==null||jwt.getSubject().isBlank()||jwt.getSubject().length()>255)throw new IllegalArgumentException();
   String email=jwt.getClaimAsString("email");if(email==null||email.length()>254||!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw new IllegalArgumentException();
   return new Identity(jwt.getSubject(),email.toLowerCase(Locale.ROOT),name(jwt.getClaimAsString("given_name")),name(jwt.getClaimAsString("family_name")));
  }catch(InterruptedException e){Thread.currentThread().interrupt();throw new AppException(ErrorCode.AUTH_INTEGRATION_UNAVAILABLE);}
  catch(Exception e){throw new AppException(ErrorCode.UNAUTHENTICATED);}
 }
 private static String name(String value){return value==null?"":value.substring(0,Math.min(255,value.length()));}
 private static String form(Map<String,String> fields){return fields.entrySet().stream().map(e->URLEncoder.encode(e.getKey(),StandardCharsets.UTF_8)+"="+URLEncoder.encode(e.getValue(),StandardCharsets.UTF_8)).collect(java.util.stream.Collectors.joining("&"));}
}

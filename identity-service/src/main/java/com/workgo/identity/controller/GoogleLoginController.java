package com.workgo.identity.controller;
import com.nimbusds.jose.JOSEException;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.response.AuthenticationResponse;
import com.workgo.identity.service.GoogleLoginService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.UUID;
@RestController @RequestMapping("/auth/google") @RequiredArgsConstructor
public class GoogleLoginController {
 private final GoogleLoginService service;
 public record Begin(String challenge,String channel,String locale){}
 public record Exchange(UUID flowId,String ticket,String verifier){}
 @PostMapping("/start") public ApiResponse<GoogleLoginService.Start> start(@RequestBody Begin body){return ApiResponse.<GoogleLoginService.Start>builder().code(1000).result(service.start(body.challenge(),body.channel(),body.locale())).build();}
 @GetMapping("/callback") public ResponseEntity<Void> callback(@RequestParam String state,@RequestParam(required=false) String code,@RequestParam(required=false) String error){return ResponseEntity.status(303).location(URI.create(service.callback(state,code,error))).header("Referrer-Policy","no-referrer").cacheControl(CacheControl.noStore()).build();}
 @PostMapping("/exchange") public ApiResponse<AuthenticationResponse> exchange(@RequestBody Exchange body)throws JOSEException{return ApiResponse.<AuthenticationResponse>builder().code(1000).result(service.exchange(body.flowId(),body.ticket(),body.verifier())).build();}
}

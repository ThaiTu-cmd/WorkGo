package com.workgo.communication.controller;
import com.workgo.communication.dto.response.ApiResponse;
import com.workgo.communication.service.PushTokenService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/push-tokens") @RequiredArgsConstructor
public class PushTokenController {
 private final PushTokenService service;
 public record Register(String installationKey,String token){}
 public record Revoke(String installationKey){}
 @PutMapping public ApiResponse<PushTokenService.Receipt> register(@RequestBody Register body){return ApiResponse.<PushTokenService.Receipt>builder().code(1000).result(service.register(body.installationKey(),body.token())).build();}
 @PostMapping("/revoke") public ApiResponse<Void> revoke(@RequestBody Revoke body){service.revoke(body.installationKey());return ApiResponse.<Void>builder().code(1000).build();}
}

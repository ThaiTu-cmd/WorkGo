package com.workgo.identity.controller;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.service.EmailChallengeService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;
@RestController @RequestMapping("/auth") @RequiredArgsConstructor
public class EmailChallengeController {
 private final EmailChallengeService service;
 public record Request(String email){}
 public record Confirm(UUID challengeId,String code,String newPassword){}
 @PostMapping("/password-reset/request") public ApiResponse<EmailChallengeService.Receipt> reset(@RequestBody Request body){return receipt(service.request(body.email(),false));}
 @PostMapping("/password-reset/confirm") public ApiResponse<Void> reset(@RequestBody Confirm body){service.confirm(body.challengeId(),body.code(),body.newPassword(),false);return receipt(null);}
 @PostMapping("/email-verification/request") public ApiResponse<EmailChallengeService.Receipt> verify(){return receipt(service.request(null,true));}
 @PostMapping("/email-verification/confirm") public ApiResponse<Void> verify(@RequestBody Confirm body){service.confirm(body.challengeId(),body.code(),null,true);return receipt(null);}
 private <T> ApiResponse<T> receipt(T result){return ApiResponse.<T>builder().code(1000).result(result).build();}
}

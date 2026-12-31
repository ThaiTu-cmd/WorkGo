package com.workgo.identity.controller;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.service.EmailChallengeService;
import com.workgo.identity.service.EmailChallengeService.Purpose;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;
@RestController @RequestMapping("/auth") @RequiredArgsConstructor
public class EmailChallengeController {
 private final EmailChallengeService service;
 public record Request(String email){}
 public record Confirm(UUID challengeId,String code,String newPassword){}
 @PostMapping("/password-reset/request") public ApiResponse<EmailChallengeService.Receipt> reset(@RequestBody Request body){return receipt(service.request(body.email(),Purpose.RESET_PASSWORD));}
 @PostMapping("/password-reset/confirm") public ApiResponse<Void> reset(@RequestBody Confirm body){service.confirm(body.challengeId(),body.code(),body.newPassword(),Purpose.RESET_PASSWORD);return receipt(null);}
 @PostMapping("/email-verification/request") public ApiResponse<EmailChallengeService.Receipt> verify(){return receipt(service.request(null,Purpose.VERIFY_EMAIL));}
 @PostMapping("/email-verification/confirm") public ApiResponse<Void> verify(@RequestBody Confirm body){service.confirm(body.challengeId(),body.code(),null,Purpose.VERIFY_EMAIL);return receipt(null);}
 @PostMapping("/registration-verification/request") public ApiResponse<EmailChallengeService.Receipt> register(@RequestBody Request body){return receipt(service.request(body.email(),Purpose.REGISTER_EMAIL));}
 @PostMapping("/registration-verification/confirm") public ApiResponse<Void> register(@RequestBody Confirm body){service.confirm(body.challengeId(),body.code(),null,Purpose.REGISTER_EMAIL);return receipt(null);}
 private <T> ApiResponse<T> receipt(T result){return ApiResponse.<T>builder().code(1000).result(result).build();}
}

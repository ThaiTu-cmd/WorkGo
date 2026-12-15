package com.workgo.payment.controller;
import com.workgo.payment.dto.ApiResponse;
import com.workgo.payment.dto.request.PayoutCreationRequest;
import com.workgo.payment.entity.VerifiedBeneficiary;
import com.workgo.payment.reppository.VerifiedBeneficiaryRepository;
import com.workgo.payment.service.PayoutSourceVerifier;
import com.workgo.payment.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.util.*;
@RestController @RequiredArgsConstructor @RequestMapping("/wallet/beneficiaries")
public class BeneficiaryController {
    private final VerifiedBeneficiaryRepository beneficiaries;private final com.workgo.payment.service.BeneficiaryVerificationService service;private final TokenUtils tokens;
    @GetMapping public ApiResponse<List<VerifiedBeneficiary>> list(){return ApiResponse.<List<VerifiedBeneficiary>>builder().code(1000).result(beneficiaries.findByUserIdAndExpiresAtAfter(tokens.getCurrentUserId(),Instant.now())).build();}
    @PostMapping
    public ApiResponse<VerifiedBeneficiary> verified(@RequestBody PayoutCreationRequest r){
        return ApiResponse.<VerifiedBeneficiary>builder().code(1000).result(service.register(r)).build();
    }
    @PostMapping("/verify")
    public ApiResponse<VerifiedBeneficiary> verify(@RequestBody PayoutCreationRequest request){return ApiResponse.<VerifiedBeneficiary>builder().code(1000).result(service.verify(request)).build();}
}

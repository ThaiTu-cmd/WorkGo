package com.workgo.payment.controller.admin;

import com.workgo.payment.dto.ApiResponse;
import com.workgo.payment.dto.response.EscrowAccountResponse;
import com.workgo.payment.dto.response.EscrowTransactionResponse;
import com.workgo.payment.entity.EscrowAccount;
import com.workgo.payment.enumeration.EscrowStatus;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.mapper.EscrowMapper;
import com.workgo.payment.mapper.EscrowTransactionMapper;
import com.workgo.payment.reppository.EscrowAccountRepository;
import com.workgo.payment.reppository.EscrowTransactionRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
@RequestMapping("/admin/escrows")
public class AdminEscrowController {

    private static final int MAX_PAGE_SIZE = 100;

    private final EscrowAccountRepository escrows;
    private final EscrowTransactionRepository transactions;
    private final EscrowMapper mapper;
    private final EscrowTransactionMapper transactionMapper;

    public record AdminEscrowDetailResponse(
            EscrowAccountResponse escrow,
            List<EscrowTransactionResponse> transactions
    ) {}

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<Page<EscrowAccountResponse>> list(
            @RequestParam(required = false) EscrowStatus status,
            @RequestParam(required = false) UUID orderId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Specification<EscrowAccount> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (orderId != null) {
                predicates.add(cb.equal(root.get("orderId"), orderId));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Page<EscrowAccountResponse> result = escrows
                .findAll(spec, PageRequest.of(safePage, safeSize, Sort.by("createdAt").descending()))
                .map(mapper::toResponse);
        return ApiResponse.<Page<EscrowAccountResponse>>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(result)
                .build();
    }

    @GetMapping("/{escrowAccountId}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<AdminEscrowDetailResponse> getEscrow(@PathVariable UUID escrowAccountId) {
        EscrowAccount escrow = escrows.findById(escrowAccountId)
                .orElseThrow(() -> new AppException(ErrorCode.ESCROW_NOT_FOUND));
        List<EscrowTransactionResponse> txList = transactions
                .findByEscrowAccount_EscrowAccountIdOrderByCreatedAtAsc(escrowAccountId)
                .stream()
                .map(transactionMapper::toResponse)
                .toList();
        return ApiResponse.<AdminEscrowDetailResponse>builder()
                .code(ErrorCode.SUCCESS.getCode())
                .result(new AdminEscrowDetailResponse(mapper.toResponse(escrow), txList))
                .build();
    }
}

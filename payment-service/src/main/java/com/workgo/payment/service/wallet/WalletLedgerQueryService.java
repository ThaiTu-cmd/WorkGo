package com.workgo.payment.service.wallet;

import com.workgo.payment.dto.PageResponse;
import com.workgo.payment.dto.response.WalletLedgerEntryResponse;
import com.workgo.payment.enumeration.WalletAccountType;
import com.workgo.payment.exception.AppException;
import com.workgo.payment.exception.ErrorCode;
import com.workgo.payment.reppository.WalletLedgerEntryRepository;
import com.workgo.payment.utils.TokenUtils;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class WalletLedgerQueryService {
    private final WalletLedgerEntryRepository entries;
    private final TokenUtils tokens;

    @Transactional(readOnly = true)
    public PageResponse<WalletLedgerEntryResponse> myLedger(int page, int size) {
        if (page < 0 || size < 1 || size > 100) throw new AppException(ErrorCode.INVALID_KEY);
        var rows = entries.findByAccount_AccountTypeAndAccount_OwnerKey(
                WalletAccountType.USER_AVAILABLE.name(), tokens.getCurrentUserId().toString(),
                PageRequest.of(page, size, Sort.by("createdAt", "walletLedgerEntryId").descending()));
        return PageResponse.<WalletLedgerEntryResponse>builder()
                .currentPage(page).pageSize(size).totalPages(rows.getTotalPages())
                .totalElements(rows.getTotalElements())
                .data(rows.stream().map(entry -> new WalletLedgerEntryResponse(
                        entry.getWalletLedgerEntryId(), entry.getTransaction().getWalletTransactionId(),
                        entry.getTransaction().getPostingType(), entry.getTransaction().getObligationId(),
                        entry.getTransaction().getDescription(), entry.getAmount(), entry.getBalanceAfter(),
                        entry.getCreatedAt())).toList())
                .build();
    }
}

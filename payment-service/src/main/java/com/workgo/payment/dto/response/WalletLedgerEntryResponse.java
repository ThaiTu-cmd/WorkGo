package com.workgo.payment.dto.response;

import java.time.Instant;
import java.util.UUID;

public record WalletLedgerEntryResponse(UUID entryId, UUID transactionId, String postingType,
                                        UUID obligationId, String description, long amount,
                                        long balanceAfter, Instant createdAt) { }

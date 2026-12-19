package com.workgo.payment.enumeration.client;

public enum OrderStatus {
    PENDING_PROVIDER,
    PENDING_PAYMENT,
    CONFIRMED,
    IN_PROGRESS,
    DELIVERED,
    COMPLETED,
    CANCELLED
}

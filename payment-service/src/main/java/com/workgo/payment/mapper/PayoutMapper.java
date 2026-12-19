package com.workgo.payment.mapper;

import com.workgo.payment.dto.response.PayoutResponse;
import com.workgo.payment.entity.WalletPayout;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface PayoutMapper {

    @Mapping(target = "manualConfirmation", ignore = true)
    PayoutResponse toResponse(WalletPayout payout);

}

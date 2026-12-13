package com.workgo.identity.Mapper;

import com.workgo.identity.dto.request.ProviderProfileUpdateRequest;
import com.workgo.identity.dto.response.ProviderProfileResponse;
import com.workgo.identity.entity.ProviderProfile;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;

@Mapper(componentModel = "spring")
public interface ProviderProfileMapper {

    @Mapping(target = "userId", source = "user.userId")
    @Mapping(target = "avatarUrl", source = "user.avatarUrl")
    @Mapping(target = "isAcceptingOrders", source = "acceptingOrders")
    @Mapping(target = "isFinanciallyRestricted", source = "financiallyRestricted")
    ProviderProfileResponse toProviderProfileResponse(ProviderProfile providerProfile);

    @org.mapstruct.BeanMapping(nullValuePropertyMappingStrategy = org.mapstruct.NullValuePropertyMappingStrategy.IGNORE)
    @Mapping(target = "acceptingOrders", source = "isAcceptingOrders")
    void updateProviderProfile(@MappingTarget ProviderProfile providerProfile,
                               ProviderProfileUpdateRequest request);
}

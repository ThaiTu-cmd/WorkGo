package com.workgo.catalog.utils;

import com.workgo.catalog.entity.Service;
import com.workgo.catalog.exception.AppException;
import com.workgo.catalog.exception.ErrorCode;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.concurrent.ThreadLocalRandom;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@FieldDefaults(makeFinal = true, level = AccessLevel.PRIVATE)
public class TokenUtils {
    public UUID getCurrentUserId(){
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth==null || !(auth.getPrincipal() instanceof Jwt jwt) || jwt.getClaimAsString("userId")==null) throw new AppException(ErrorCode.UNAUTHENTICATED);
        return UUID.fromString(jwt.getClaimAsString("userId"));
    }

    //lay providerId tu token
    public UUID getCurrentProviderId() {
        Jwt jwt = (Jwt) SecurityContextHolder.getContext()
                .getAuthentication()
                .getPrincipal();
        String providerId = jwt.getClaimAsString("providerId");

        if(providerId == null) throw new AppException(ErrorCode.UNAUTHORIZED);

        return UUID.fromString(providerId);
    }

    // Any non-zero value marks a row deleted; random so two deleted rows with the
    // same slug do not collide on the (slug, is_deleted) unique key.
    public int createDeletedMark(){

        return ThreadLocalRandom.current().nextInt(1, Integer.MAX_VALUE);

    }

    public void assertServiceOwner(Service service){

        if(!service.getProviderId().equals(getCurrentProviderId())){
            throw new AppException(ErrorCode.NOT_SERVICE_OWNER);
        }
    }

}

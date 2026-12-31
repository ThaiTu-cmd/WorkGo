package com.workgo.payment.reppository.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.Map;

//goi ra ngoai -> khong dung FeignInternalConfig; tra String de tu parse va kiem chu ky
@FeignClient(name = "vnpay", url = "${payment.vnpay.api-url}")
public interface VnPayClient {

    @PostMapping(consumes = "application/json")
    String transaction(@RequestBody Map<String, String> request);

}

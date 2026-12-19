package com.workgo.order.controller.admin;
import com.workgo.order.dto.ApiResponse;
import com.workgo.order.service.OrderInputSupportService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;
@RestController @RequestMapping("/admin/input-support") @RequiredArgsConstructor
public class InputSupportController {
    private final OrderInputSupportService support;
    @GetMapping public ApiResponse<Page<OrderInputSupportService.SupportItem>> queue(@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return ApiResponse.<Page<OrderInputSupportService.SupportItem>>builder().code(1000).result(support.queue(page,size)).build();
    }
    @PostMapping("/{orderId}/actions") @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<OrderInputSupportService.SupportItem> action(@PathVariable UUID orderId,
            @Valid @RequestBody OrderInputSupportService.InputSupportActionRequest request) {
        return ApiResponse.<OrderInputSupportService.SupportItem>builder().code(1000).result(support.action(orderId,request)).build();
    }
}

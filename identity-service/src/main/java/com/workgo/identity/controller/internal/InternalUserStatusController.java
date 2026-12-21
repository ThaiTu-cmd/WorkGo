package com.workgo.identity.controller.internal;
import com.workgo.identity.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;
@RestController @RequiredArgsConstructor @RequestMapping("/internal/users")
public class InternalUserStatusController {
    private final UserRepository users;
    @GetMapping("/{id}/active") public boolean active(@PathVariable UUID id){return users.findById(id).isPresent();}
    @GetMapping("/active-ids")
    public List<UUID> activeIds(@RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "200") int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 500));
        return users.findActiveUserIds(PageRequest.of(safePage, safeSize));
    }
}

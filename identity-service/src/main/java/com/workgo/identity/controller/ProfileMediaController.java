package com.workgo.identity.controller;

import com.workgo.identity.Exception.ErrorCode;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.dto.response.ProfileMediaResponse;
import com.workgo.identity.enumeration.ProfileMediaContext;
import com.workgo.identity.service.ProfileMediaService;
import java.time.Duration;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/profile-media")
@RequiredArgsConstructor
public class ProfileMediaController {
    private final ProfileMediaService media;

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ProfileMediaResponse> upload(@RequestPart("file") MultipartFile file,
                                                     @RequestParam ProfileMediaContext context) {
        return ApiResponse.<ProfileMediaResponse>builder().code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage()).result(media.upload(file, context)).build();
    }

    @GetMapping("/{mediaId}/content")
    public ResponseEntity<byte[]> content(@PathVariable UUID mediaId) {
        var content = media.content(mediaId);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(content.mimeType()))
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePublic())
                .body(content.bytes());
    }

    @DeleteMapping("/{mediaId}")
    public ApiResponse<Void> delete(@PathVariable UUID mediaId) {
        media.delete(mediaId);
        return ApiResponse.<Void>builder().code(ErrorCode.SUCCESS.getCode())
                .message(ErrorCode.SUCCESS.getMessage()).build();
    }
}

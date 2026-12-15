package com.workgo.identity.controller;
import com.workgo.identity.dto.ApiResponse;
import com.workgo.identity.service.SanctionAppealFileService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.nio.charset.StandardCharsets;
import java.util.*;
@RestController @RequestMapping("/sanctions/{sanctionId}/appeal-files") @RequiredArgsConstructor
public class SanctionAppealFileController {
 private final SanctionAppealFileService service;
 @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE) public ApiResponse<SanctionAppealFileService.Receipt> upload(@PathVariable UUID sanctionId,@RequestPart("file") MultipartFile file){return ok(service.upload(sanctionId,file));}
 @GetMapping public ApiResponse<List<SanctionAppealFileService.Receipt>> list(@PathVariable UUID sanctionId){return ok(service.list(sanctionId));}
 @GetMapping("/{id}/download-url") public ApiResponse<SanctionAppealFileService.Download> download(@PathVariable UUID sanctionId,@PathVariable UUID id){return ok(service.download(sanctionId,id));}
 @GetMapping("/{id}/content") public ResponseEntity<byte[]> content(@PathVariable UUID sanctionId,@PathVariable UUID id,@RequestParam long expires,@RequestParam String signature){var file=service.content(sanctionId,id,expires,signature);return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.mime())).header("X-Content-Type-Options","nosniff").header(HttpHeaders.CONTENT_DISPOSITION,ContentDisposition.attachment().filename(file.name(),StandardCharsets.UTF_8).build().toString()).cacheControl(CacheControl.noStore()).body(file.bytes());}
 private <T> ApiResponse<T> ok(T value){return ApiResponse.<T>builder().code(1000).result(value).build();}
}

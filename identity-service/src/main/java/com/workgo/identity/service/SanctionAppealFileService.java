package com.workgo.identity.service;
import com.workgo.identity.Exception.*;
import com.workgo.identity.entity.*;
import com.workgo.identity.repository.*;
import com.workgo.identity.service.storage.*;
import com.workgo.identity.util.AttributeUtil;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service
public class SanctionAppealFileService {
 private final ProviderSanctionRepository sanctions;
 private final SanctionAppealRepository appeals;
 private final SanctionAppealFileRepository files;
 private final AttributeUtil actor;
 private final FileStorage storage;
 private final FileTypeDetector detector;
 private final Clock clock;
 private final byte[] signingKey;
 private static final int MAX=10*1024*1024;
 public SanctionAppealFileService(ProviderSanctionRepository sanctions,SanctionAppealRepository appeals,SanctionAppealFileRepository files,AttributeUtil actor,FileStorage storage,FileTypeDetector detector,Clock clock,@Value("${app.storage.signing-key:}") String key){this.sanctions=sanctions;this.appeals=appeals;this.files=files;this.actor=actor;this.storage=storage;this.detector=detector;this.clock=clock;this.signingKey=key.getBytes(StandardCharsets.UTF_8);}
 public record Receipt(UUID id,UUID sanctionId,String originalName,String mimeType,long sizeBytes,String sha256,Instant createdAt){}
 public record Download(String url,Instant expiresAt){}
 public record Content(byte[] bytes,String mime,String name){}
 @Transactional public Receipt upload(UUID sanctionId,MultipartFile file){
  var s=sanctions.lock(sanctionId).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));UUID user=actor.getCurrentUser().getUserId();
  if(!s.getUserId().equals(user))throw new AppException(ErrorCode.UNAUTHORIZED);
  if(s.getRevokedAt()!=null||clock.instant().isAfter(s.getEffectiveAt().plus(Duration.ofDays(7)))
    ||appeals.findBySanctionIdAndUserId(sanctionId,user).filter(a->!"PENDING".equals(a.getStatus())).isPresent())throw new AppException(ErrorCode.INVALID_STATE_TRANSITION);
  if(file==null||!detector.isSafeFilename(file.getOriginalFilename()))throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED);
  if(file.getSize()>MAX)throw new AppException(ErrorCode.FILE_TOO_LARGE);byte[] bytes;
  try(var in=file.getInputStream()){bytes=in.readNBytes(MAX+1);}catch(java.io.IOException e){throw new AppException(ErrorCode.FILE_STORAGE_ERROR);}
  if(bytes.length==0)throw new AppException(ErrorCode.FILE_EMPTY);if(bytes.length>MAX)throw new AppException(ErrorCode.FILE_TOO_LARGE);
  String mime=detector.detect(bytes);if(mime==null||!Set.of("image/jpeg","image/png","image/webp","application/pdf").contains(mime)||!detector.isDeclaredMimeCompatible(file.getContentType(),mime))throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED);
  String sha=sha(bytes);var old=files.findBySanctionIdAndOwnerIdAndSha256(sanctionId,user,sha);if(old.isPresent()&&storage.exists(old.get().getStorageKey()))return receipt(old.get());
  if(files.countBySanctionIdAndOwnerId(sanctionId,user)>=10)throw new AppException(ErrorCode.FILE_TOO_LARGE);
  UUID id=UUID.randomUUID();String key="sanction-appeals/"+sanctionId+"/"+id;boolean written=false;
  try{storage.put(key,bytes,mime);written=true;byte[] stored=storage.get(key);if(stored==null||!sha.equals(sha(stored)))throw new AppException(ErrorCode.FILE_STORAGE_ERROR);
   var row=new SanctionAppealFile();row.setId(id);row.setSanctionId(sanctionId);row.setOwnerId(user);row.setStorageKey(key);row.setMimeType(mime);row.setSizeBytes(bytes.length);row.setSha256(sha);row.setCreatedAt(clock.instant());String name=file.getOriginalFilename().replace('\\','/');name=name.substring(name.lastIndexOf('/')+1).replaceAll("[\\r\\n\"]","_");row.setOriginalName(name.substring(0,Math.min(200,name.length())));return receipt(files.saveAndFlush(row));
  }catch(RuntimeException e){if(written)try{storage.delete(key);}catch(RuntimeException cleanup){e.addSuppressed(cleanup);}throw e;}
 }
 @Transactional(readOnly=true) public List<Receipt> list(UUID sanction){readAccess(sanction);return files.findBySanctionIdOrderByCreatedAtAsc(sanction).stream().map(this::receipt).toList();}
 public Download download(UUID sanction,UUID id){var row=load(sanction,id);readAccess(sanction);Instant expires=clock.instant().plusSeconds(300);return new Download("/api/v1/identity/sanctions/"+sanction+"/appeal-files/"+row.getId()+"/content?expires="+expires.getEpochSecond()+"&signature="+sign(id,expires.getEpochSecond()),expires);}
 public Content content(UUID sanction,UUID id,long expires,String signature){
  long now=clock.instant().getEpochSecond();if(expires<=now||expires>now+300||signature==null||!MessageDigest.isEqual(sign(id,expires).getBytes(StandardCharsets.US_ASCII),signature.getBytes(StandardCharsets.US_ASCII)))throw new AppException(ErrorCode.UNAUTHORIZED);
  readAccess(sanction);var row=load(sanction,id);byte[] bytes=storage.get(row.getStorageKey());if(bytes==null||!row.getSha256().equals(sha(bytes)))throw new AppException(ErrorCode.FILE_STORAGE_ERROR);return new Content(bytes,row.getMimeType(),row.getOriginalName());
 }
 private void readAccess(UUID sanction){var s=sanctions.findById(sanction).orElseThrow(()->new AppException(ErrorCode.INVALID_STATE_TRANSITION));if(s.getUserId().equals(actor.getCurrentUser().getUserId()))return;if(SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream().noneMatch(a->a.getAuthority().equals("ROLE_SUPER_ADMIN")))throw new AppException(ErrorCode.UNAUTHORIZED);}
 private SanctionAppealFile load(UUID sanction,UUID id){return files.findById(id).filter(r->r.getSanctionId().equals(sanction)).orElseThrow(()->new AppException(ErrorCode.FILE_NOT_FOUND));}
 private Receipt receipt(SanctionAppealFile r){return new Receipt(r.getId(),r.getSanctionId(),r.getOriginalName(),r.getMimeType(),r.getSizeBytes(),r.getSha256(),r.getCreatedAt());}
 private String sign(UUID id,long expiry){if(signingKey.length<32)throw new AppException(ErrorCode.FILE_STORAGE_ERROR);try{var mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(signingKey,"HmacSHA256"));return HexFormat.of().formatHex(mac.doFinal((id+"|"+expiry).getBytes(StandardCharsets.UTF_8)));}catch(GeneralSecurityException e){throw new IllegalStateException(e);}}
 private static String sha(byte[] bytes){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
}

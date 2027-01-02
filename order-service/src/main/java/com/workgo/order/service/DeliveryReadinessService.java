package com.workgo.order.service;
import com.workgo.order.entity.*;
import com.workgo.order.enumeration.*;
import com.workgo.order.reppository.*;
import com.workgo.order.utils.DeliveryUrlValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
@Service @RequiredArgsConstructor
public class DeliveryReadinessService {
    private final StoredFileRepository files;
    private final DeliveryPackageRepository deliveries;
    private final WorkEvidenceRepository evidence;
    private final OrderFileService fileService;
    public boolean ready(Order o,Execution execution){
        if(o.getExecutionType()==ExecutionType.DIGITAL){
            var d=deliveries.findFirstByExecution_ExecutionIdOrderByVersionNoDesc(execution.getExecutionId()).orElse(null);
            return d!=null&&d.getStatus()==DeliveryPackageStatus.SUBMITTED&&d.getFiles()!=null&&!d.getFiles().isEmpty()
                    &&d.getFiles().stream().allMatch(f->readyDeliveryFile(o,f));
        }
        var after=evidence.findByExecution_ExecutionIdAndPhase(execution.getExecutionId(),EvidencePhase.AFTER,org.springframework.data.domain.Pageable.unpaged()).getContent();
        return !after.isEmpty()&&after.stream().allMatch(e->readyFile(o,e.getStoredFileId()));
    }
    private boolean readyDeliveryFile(Order o,DeliveryFile df){
        if(df==null)return false;
        if(df.getStoredFileId()==null){
            String url=df.getFileUrl();
            return url!=null&&DeliveryUrlValidator.isValid(url.trim());
        }
        var f=files.findById(df.getStoredFileId()).orElse(null);
        if(!matchesStoredFile(o,f))return false;
        if(df.getSizeBytes()!=null&&!df.getSizeBytes().equals(f.getSizeBytes()))return false;
        if(df.getFileHash()!=null&&!df.getFileHash().isBlank()&&!df.getFileHash().equalsIgnoreCase(f.getSha256()))return false;
        return fileService.isStoredObjectPresent(f);
    }
    private boolean readyFile(Order o,java.util.UUID id){
        if(id==null)return false;
        var f=files.findById(id).orElse(null);
        return matchesStoredFile(o,f)&&fileService.isStoredObjectPresent(f);
    }
    private boolean matchesStoredFile(Order o,StoredFile f){
        return f!=null&&o.getOrderId().equals(f.getOrderId())&&"READY".equals(f.getStatus())
                &&f.getSizeBytes()!=null&&f.getSizeBytes()>0
                &&f.getSha256()!=null&&!f.getSha256().isBlank();
    }
}

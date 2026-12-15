package com.workgo.identity.repository;
import com.workgo.identity.entity.SanctionAppealFile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
public interface SanctionAppealFileRepository extends JpaRepository<SanctionAppealFile,UUID>{
 List<SanctionAppealFile> findBySanctionIdOrderByCreatedAtAsc(UUID sanction);
 Optional<SanctionAppealFile> findBySanctionIdAndOwnerIdAndSha256(UUID sanction,UUID owner,String sha);
 long countBySanctionIdAndOwnerId(UUID sanction,UUID owner);
}

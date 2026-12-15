package com.workgo.identity.repository;

import com.workgo.identity.entity.ProfileMedia;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProfileMediaRepository extends JpaRepository<ProfileMedia, UUID> {
}

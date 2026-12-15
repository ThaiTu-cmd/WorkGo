package com.workgo.identity.entity;

import lombok.*;
import java.io.Serializable;
import java.util.UUID;

@Getter @Setter @NoArgsConstructor @AllArgsConstructor @EqualsAndHashCode
public class ProviderSkillKey implements Serializable {
    private UUID providerProfileId;
    private UUID skillId;
}

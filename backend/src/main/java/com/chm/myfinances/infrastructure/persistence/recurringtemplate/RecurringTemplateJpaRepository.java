package com.chm.myfinances.infrastructure.persistence.recurringtemplate;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

/**
 * Spring Data repository for {@link RecurringTemplateJpaEntity}. Not exposed outside this package.
 */
interface RecurringTemplateJpaRepository
    extends JpaRepository<RecurringTemplateJpaEntity, UUID>,
        JpaSpecificationExecutor<RecurringTemplateJpaEntity> {

  List<RecurringTemplateJpaEntity> findByActiveTrue();

  List<RecurringTemplateJpaEntity> findByAccountId(UUID accountId);

  boolean existsByCategoryId(UUID categoryId);

  boolean existsByAccountId(UUID accountId);
}

package com.chm.myfinances.infrastructure.persistence.paymentmethod;

import com.chm.myfinances.domain.paymentmethod.PaymentMethod;
import com.chm.myfinances.domain.paymentmethod.PaymentMethodRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

/**
 * Adapter implementing the domain's {@link PaymentMethodRepository} port on top of Spring
 * Data/Hibernate (ADR 0004).
 */
@Component
public class PaymentMethodRepositoryAdapter implements PaymentMethodRepository {

  private final PaymentMethodJpaRepository jpaRepository;

  public PaymentMethodRepositoryAdapter(PaymentMethodJpaRepository jpaRepository) {
    this.jpaRepository = jpaRepository;
  }

  @Override
  public Optional<PaymentMethod> findById(UUID id) {
    return jpaRepository.findById(id).map(PaymentMethodRepositoryAdapter::toDomain);
  }

  @Override
  public List<PaymentMethod> findAll() {
    return jpaRepository.findAll(Sort.by("id")).stream()
        .map(PaymentMethodRepositoryAdapter::toDomain)
        .toList();
  }

  @Override
  public boolean existsById(UUID id) {
    return jpaRepository.existsById(id);
  }

  private static PaymentMethod toDomain(PaymentMethodJpaEntity entity) {
    return PaymentMethod.reconstitute(entity.getId(), entity.getName());
  }
}

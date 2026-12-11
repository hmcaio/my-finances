package com.chm.myfinances.domain.paymentmethod;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository port for {@link PaymentMethod} (ADR 0004). Implemented by an adapter in {@code
 * infrastructure/persistence/paymentmethod}.
 */
public interface PaymentMethodRepository {

  Optional<PaymentMethod> findById(UUID id);

  /** In id order. */
  List<PaymentMethod> findAll();

  boolean existsById(UUID id);
}

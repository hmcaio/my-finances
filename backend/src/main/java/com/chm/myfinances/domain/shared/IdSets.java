package com.chm.myfinances.domain.shared;

import java.util.Collection;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * The id set of a multi-value filter dimension: empty means "no constraint", never "match nothing",
 * so a query must skip its {@code IN} clause for an empty set.
 */
public final class IdSets {

  private IdSets() {}

  /** Drops nulls: a blank query-string value ({@code ?accountId=}) binds as a null element. */
  public static Set<UUID> copyOf(Collection<UUID> ids) {
    if (ids == null) {
      return Set.of();
    }
    return ids.stream().filter(Objects::nonNull).collect(Collectors.toUnmodifiableSet());
  }

  /** The single-id callers' form: {@code null} is no constraint. */
  public static Set<UUID> ofNullable(UUID id) {
    return id == null ? Set.of() : Set.of(id);
  }
}

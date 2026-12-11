package com.chm.myfinances.application.shared;

import java.text.Collator;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.Locale;
import java.util.UUID;
import java.util.function.Function;

/** The orders the application layer sorts by itself ({@code docs/conventions/list-order.md}). */
public final class ListOrder {

  private ListOrder() {}

  /** Accent-aware name order. Not a total order: follow it with an id. */
  public static Comparator<String> byName() {
    return Collator.getInstance(Locale.ROOT)::compare;
  }

  /** Date, then creation time, then id as Postgres orders it; reverse for newest first. */
  public static <T> Comparator<T> oldestFirst(
      Function<T, LocalDate> date, Function<T, Instant> createdAt, Function<T, UUID> id) {
    return Comparator.comparing(date)
        .thenComparing(createdAt, Comparator.nullsLast(Comparator.<Instant>naturalOrder()))
        .thenComparing(row -> id.apply(row).toString());
  }
}

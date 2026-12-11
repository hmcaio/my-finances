package com.chm.myfinances.infrastructure.web;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/** Paging for the lists of dated rows (transactions, transfers). */
public final class DatedPageables {

  private DatedPageables() {}

  /**
   * Appends newest-created, then id, after whatever sort the caller asked for (default date
   * descending), so same-day rows neither repeat nor go missing between pages.
   */
  public static Pageable withTieBreak(Pageable pageable) {
    Sort sort = pageable.getSort().and(Sort.by(Sort.Direction.DESC, "createdAt", "id"));
    return PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort);
  }
}

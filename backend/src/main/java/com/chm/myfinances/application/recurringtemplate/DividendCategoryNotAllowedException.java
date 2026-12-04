package com.chm.myfinances.application.recurringtemplate;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * Thrown when a {@code RecurringTemplate} would target the dividend category (issue #321): a
 * dividend must name the holding that paid it, which a template has nowhere to carry, so no pending
 * occurrence could ever be confirmed. 409, like {@code FuelCategoryNotAllowedException}.
 */
@ResponseStatus(HttpStatus.CONFLICT)
public class DividendCategoryNotAllowedException extends RuntimeException {

  public DividendCategoryNotAllowedException(UUID categoryId) {
    super("The dividend category cannot be used by a recurring template: " + categoryId);
  }
}

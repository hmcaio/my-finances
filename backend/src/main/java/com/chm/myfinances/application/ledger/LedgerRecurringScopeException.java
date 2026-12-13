package com.chm.myfinances.application.ledger;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

/**
 * Thrown when the Ledger's Recurring section is asked for a range that is not one whole month
 * (F043): a pending or upcoming occurrence belongs to a month. Maps to 400.
 */
@ResponseStatus(HttpStatus.BAD_REQUEST)
public class LedgerRecurringScopeException extends RuntimeException {

  public LedgerRecurringScopeException() {
    super("The recurring section needs dateFrom and dateTo to be one whole month");
  }
}

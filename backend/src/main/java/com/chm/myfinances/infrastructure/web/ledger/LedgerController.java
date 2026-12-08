package com.chm.myfinances.infrastructure.web.ledger;

import com.chm.myfinances.application.ledger.LedgerEntryType;
import com.chm.myfinances.application.ledger.LedgerFilter;
import com.chm.myfinances.application.ledger.LedgerQuery;
import com.chm.myfinances.domain.shared.IdSets;
import com.chm.myfinances.domain.shared.TextFieldConstraints;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST API for the Ledger (F037): the read that interleaves transactions and transfers, newest
 * first, with a summary of the whole filtered scope, and that summary on its own (F045). Writes
 * still go through the transaction and transfer endpoints.
 */
@RestController
@RequestMapping("/api/ledger")
public class LedgerController {

  private static final String BAD_REQUEST =
      "type: one of urn:my-finances:error:method-argument-type-mismatch (an unparsable date, enum"
          + " or UUID), urn:my-finances:error:handler-method-validation (q longer than 100"
          + " characters)";

  private final LedgerQuery ledgerQuery;

  public LedgerController(LedgerQuery ledgerQuery) {
    this.ledgerQuery = ledgerQuery;
  }

  /**
   * {@code GET /api/ledger?dateFrom=&dateTo=&type=&accountId=&categoryId=&paymentMethodId=} - every
   * parameter optional. {@code type} is {@code INCOME|EXPENSE|TRANSFER}. {@code accountId}, {@code
   * categoryId} and {@code paymentMethodId} are repeatable and match any of their values; a blank
   * value is ignored. Any {@code categoryId} or {@code paymentMethodId} excludes transfers (they
   * have neither); {@code accountId} matches a transaction's account or either side of a transfer.
   * At most 1,000 entries are returned, with {@code truncated} set when more matched. {@code q} is
   * text search over description and notes (case- and accent-insensitive, ADR 0030), trimmed, blank
   * ignored, at most {@value TextFieldConstraints#MAX_SEARCH_TEXT_LENGTH} characters: the
   * {@code @Size} sits directly on the parameter with no {@code @Validated} on the class, so
   * Spring's built-in method validation raises {@code HandlerMethodValidationException} (a 400
   * through {@code GlobalExceptionHandler}); a class-level {@code @Validated} would surface a
   * {@code ConstraintViolationException} instead, which that handler would turn into a 500.
   */
  @GetMapping
  @ApiResponse(
      responseCode = "200",
      description =
          "The newest-first entries, the scope's summary, the truncated flag and the day totals")
  @ApiResponse(
      responseCode = "400",
      description = BAD_REQUEST,
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public LedgerResponse list(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate dateFrom,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate dateTo,
      @RequestParam(required = false) LedgerEntryType type,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) List<UUID> categoryId,
      @RequestParam(required = false) List<UUID> paymentMethodId,
      @RequestParam(required = false) @Size(max = TextFieldConstraints.MAX_SEARCH_TEXT_LENGTH)
          String q) {
    return LedgerResponse.from(
        ledgerQuery.find(
            filterOf(dateFrom, dateTo, type, accountId, categoryId, paymentMethodId, q)));
  }

  /**
   * {@code GET /api/ledger/summary}: {@link #list}'s parameters and its summary, without the rows
   * (F045, the Dashboard's month tiles).
   */
  @GetMapping("/summary")
  @ApiResponse(responseCode = "200", description = "Income, expense and net of the filtered scope")
  @ApiResponse(
      responseCode = "400",
      description = BAD_REQUEST,
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public LedgerSummaryResponse summary(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate dateFrom,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate dateTo,
      @RequestParam(required = false) LedgerEntryType type,
      @RequestParam(required = false) List<UUID> accountId,
      @RequestParam(required = false) List<UUID> categoryId,
      @RequestParam(required = false) List<UUID> paymentMethodId,
      @RequestParam(required = false) @Size(max = TextFieldConstraints.MAX_SEARCH_TEXT_LENGTH)
          String q) {
    return LedgerSummaryResponse.from(
        ledgerQuery.summary(
            filterOf(dateFrom, dateTo, type, accountId, categoryId, paymentMethodId, q)));
  }

  private static LedgerFilter filterOf(
      LocalDate dateFrom,
      LocalDate dateTo,
      LedgerEntryType type,
      List<UUID> accountIds,
      List<UUID> categoryIds,
      List<UUID> paymentMethodIds,
      String q) {
    return new LedgerFilter(
        dateFrom,
        dateTo,
        type,
        IdSets.copyOf(accountIds),
        IdSets.copyOf(categoryIds),
        IdSets.copyOf(paymentMethodIds),
        q);
  }
}

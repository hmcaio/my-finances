package com.chm.myfinances.infrastructure.persistence.shared;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.assertj.core.api.SoftAssertions.assertSoftly;

import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import com.chm.myfinances.domain.category.CategoryRepository;
import com.chm.myfinances.domain.category.CategoryType;
import com.chm.myfinances.infrastructure.web.GlobalExceptionHandler;
import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.LogCapture;
import com.chm.myfinances.testsupport.mothers.TestFixtures;
import jakarta.persistence.EntityManager;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;

/**
 * Issue #407, ADR 0011: Postgres quotes the failing row in the {@code Detail:} line of a constraint
 * violation ({@code Key (name)=(...) already exists.}), and the driver copies it into the exception
 * message unless {@code logServerErrorDetail=false} (pinned for every profile in {@code
 * application.yml}). Hibernate's own SQL error logger and {@link GlobalExceptionHandler} both print
 * that message, so the test reads the whole log of the process, not one logger.
 */
@DatabaseIntegrationTest
class DatabaseErrorValueLeakTest {

  private static final String MARKER = "Row Value Marker 407 Test";
  private static final String CONSTRAINT = "uq_categories_name";

  @Autowired private CategoryRepository categoryRepository;
  @Autowired private EntityManager entityManager;
  @Autowired private GlobalExceptionHandler handler;

  @Test
  void aUniqueViolationKeepsTheRejectedValueOutOfTheExceptionAndEveryLogLine() {
    TestFixtures.category(categoryRepository, MARKER, CategoryType.EXPENSE);
    entityManager.flush();
    TestFixtures.category(categoryRepository, MARKER, CategoryType.EXPENSE);

    try (LogCapture logs = LogCapture.ofEveryLoggerAtConfiguredLevel()) {
      Throwable failure = catchThrowable(entityManager::flush);
      assertThat(failure).hasStackTraceContaining(CONSTRAINT);

      // The path an unexpected persistence failure takes to the log: the handler's ERROR line
      // carries the exception and so its whole message chain.
      handler.handleUnexpected(
          (Exception) failure, new MockHttpServletRequest("POST", "/api/categories"));

      String everythingLogged =
          logs.events().stream()
              .map(DatabaseErrorValueLeakTest::render)
              .collect(Collectors.joining("\n"));
      assertSoftly(
          softly -> {
            softly
                .assertThat(messageChain(failure))
                .as("exception message chain")
                .doesNotContain(MARKER);
            softly
                .assertThat(everythingLogged)
                .as("Hibernate's SQL error log and the handler's ERROR line did run")
                .contains(CONSTRAINT)
                .contains("Unhandled exception for POST /api/categories");
            softly.assertThat(everythingLogged).as("captured log output").doesNotContain(MARKER);
          });
    }
  }

  private static String messageChain(Throwable thrown) {
    StringBuilder chain = new StringBuilder();
    for (Throwable t = thrown; t != null; t = t.getCause()) {
      chain.append(t.getMessage()).append('\n');
    }
    return chain.toString();
  }

  private static String render(ILoggingEvent event) {
    return event.getFormattedMessage()
        + (event.getThrowableProxy() == null
            ? ""
            : "\n" + ThrowableProxyUtil.asString(event.getThrowableProxy()));
  }
}

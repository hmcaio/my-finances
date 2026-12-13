package com.chm.myfinances.infrastructure.web.auth;

import com.chm.myfinances.TestcontainersConfiguration;
import org.junit.jupiter.api.Tag;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** Issue #405: with the property unset (plain HTTP, TLS not assumed), neither cookie is Secure. */
@Tag("integration")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class SessionCookieSecureDefaultTest extends AbstractSessionCookieSecureTest {

  @Override
  boolean secureConfigured() {
    return false;
  }
}

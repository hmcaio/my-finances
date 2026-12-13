package com.chm.myfinances.infrastructure.web.auth;

import com.chm.myfinances.TestcontainersConfiguration;
import org.junit.jupiter.api.Tag;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** Issue #405: with the property on, both cookies carry {@code Secure}. */
@Tag("integration")
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "server.servlet.session.cookie.secure=true")
@Import(TestcontainersConfiguration.class)
class SessionCookieSecureEnabledTest extends AbstractSessionCookieSecureTest {

  @Override
  boolean secureConfigured() {
    return true;
  }
}

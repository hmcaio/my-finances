package com.chm.myfinances.infrastructure.web.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.testsupport.web.JsonSupport;
import com.chm.myfinances.testsupport.web.TestCredentials;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.assertj.core.api.SoftAssertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;

/**
 * A real login over a real Tomcat, reading the {@code Set-Cookie} headers: the container writes
 * {@code JSESSIONID} (MockMvc never emits it) and {@code SecurityConfig} writes {@code XSRF-TOKEN},
 * and both must follow {@code server.servlet.session.cookie.secure}. The two subclasses key one
 * Spring context each (the property is part of the context key).
 */
abstract class AbstractSessionCookieSecureTest {

  private static final Pattern SECURE_ATTRIBUTE = Pattern.compile(";\\s*Secure\\s*(;|$)");

  @Autowired private Environment environment;

  /** Whether the subclass runs with {@code server.servlet.session.cookie.secure=true}. */
  abstract boolean secureConfigured();

  @Test
  void sessionAndCsrfCookiesFollowTheSecureProperty() throws Exception {
    HttpClient client = HttpClient.newHttpClient();
    String base = "http://127.0.0.1:" + environment.getProperty("local.server.port");

    // The SPA's boot-time check: a 401, but it still hands out the XSRF-TOKEN cookie.
    HttpResponse<String> boot =
        client.send(
            HttpRequest.newBuilder(URI.create(base + "/api/auth/session")).GET().build(),
            BodyHandlers.ofString());
    String csrf = cookieValue(boot, "XSRF-TOKEN");

    HttpResponse<String> login =
        client.send(
            HttpRequest.newBuilder(URI.create(base + "/api/auth/login"))
                .header("Content-Type", "application/json")
                .header("Cookie", "XSRF-TOKEN=" + csrf)
                .header("X-XSRF-TOKEN", csrf)
                .POST(
                    BodyPublishers.ofString(
                        JsonSupport.toJson(
                            Map.of(
                                "username",
                                TestCredentials.USERNAME,
                                "password",
                                TestCredentials.PASSWORD))))
                .build(),
            BodyHandlers.ofString());
    assertThat(login.statusCode()).isEqualTo(200);

    SoftAssertions.assertSoftly(
        softly -> {
          softly
              .assertThat(isSecure(setCookie(boot, "XSRF-TOKEN")))
              .as("XSRF-TOKEN on the boot-time check")
              .isEqualTo(secureConfigured());
          softly
              .assertThat(isSecure(setCookie(login, "XSRF-TOKEN")))
              .as("XSRF-TOKEN on login")
              .isEqualTo(secureConfigured());
          softly
              .assertThat(isSecure(setCookie(login, "JSESSIONID")))
              .as("JSESSIONID on login")
              .isEqualTo(secureConfigured());
        });
  }

  private static boolean isSecure(String setCookieHeader) {
    return SECURE_ATTRIBUTE.matcher(setCookieHeader).find();
  }

  private static String cookieValue(HttpResponse<?> response, String name) {
    String header = setCookie(response, name);
    return header.substring(name.length() + 1, header.indexOf(';'));
  }

  private static String setCookie(HttpResponse<?> response, String name) {
    List<String> headers = response.headers().allValues("Set-Cookie");
    return headers.stream()
        .filter(header -> header.startsWith(name + "="))
        .findFirst()
        .orElseThrow(() -> new AssertionError("no " + name + " in Set-Cookie: " + headers));
  }
}

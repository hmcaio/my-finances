package com.chm.myfinances.testsupport.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import org.springframework.test.web.servlet.ResultMatcher;

/**
 * Matchers for RFC 9457 error bodies (F031, ADR 0026). A rejection test asserts the problem {@code
 * type} beside the status: several exceptions share each status, and the frontend maps errors by
 * {@code type} ({@code docs/conventions/backend-testing.md}).
 */
public final class ProblemMatchers {

  private static final String TYPE_PREFIX = "urn:my-finances:error:";

  private ProblemMatchers() {}

  /** The body's {@code type} is {@code urn:my-finances:error:<slug>}. */
  public static ResultMatcher problemType(String slug) {
    return jsonPath("$.type").value(TYPE_PREFIX + slug);
  }
}

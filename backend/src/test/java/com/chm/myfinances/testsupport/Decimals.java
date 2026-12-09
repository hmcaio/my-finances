package com.chm.myfinances.testsupport;

import java.math.BigDecimal;

/** Short {@link BigDecimal} literals for test fixtures and expectations. */
public final class Decimals {

  private Decimals() {}

  public static BigDecimal bd(String value) {
    return new BigDecimal(value);
  }
}

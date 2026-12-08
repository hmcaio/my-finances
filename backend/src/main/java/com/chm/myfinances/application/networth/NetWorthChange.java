package com.chm.myfinances.application.networth;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * How net worth moved since {@code comparedTo} (F045): {@code percent} has one decimal and is
 * {@code null} when the value then was zero.
 */
public record NetWorthChange(LocalDate comparedTo, BigDecimal amount, BigDecimal percent) {}

package com.chm.myfinances.application.transaction;

import java.math.BigDecimal;
import java.util.List;

/** A month's spend per category and in all (F045, ADR 0038). */
public record MonthlySpend(List<CategorySpend> lines, BigDecimal total) {}

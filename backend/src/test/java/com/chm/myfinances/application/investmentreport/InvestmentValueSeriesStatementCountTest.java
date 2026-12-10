package com.chm.myfinances.application.investmentreport;

import static com.chm.myfinances.testsupport.Decimals.bd;
import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.InvestmentSeeder;
import jakarta.persistence.EntityManager;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.BeanFactory;
import org.springframework.beans.factory.annotation.Autowired;

/** Issue #362: the value series cost the same whatever the number of products and holdings. */
@DatabaseIntegrationTest
class InvestmentValueSeriesStatementCountTest {

  private static final YearMonth JANUARY = YearMonth.of(2026, 1);
  private static final YearMonth MARCH = YearMonth.of(2026, 3);

  @Autowired private InvestmentValueSeriesQuery query;
  @Autowired private BeanFactory beans;
  @Autowired private EntityManager entityManager;

  private InvestmentSeeder seeder;

  @BeforeEach
  void setUp() {
    seeder = new InvestmentSeeder(beans, "Series Count Test");
  }

  private long statements(Runnable read) {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, read);
  }

  private void moreProducts() {
    for (int i = 0; i < 6; i++) {
      UUID productId = seeder.fii("SERI11");
      seeder.holdingWithHistory(productId);
      seeder.holdingWithHistory(productId);
    }
  }

  @Test
  void everyProductsSeriesRunsTheSameStatementsForOneProductAndForMany() {
    seeder.holdingWithHistory(seeder.fii("SERI11"));
    long small = statements(() -> query.series(JANUARY, MARCH, null));

    moreProducts();
    long large = statements(() -> query.series(JANUARY, MARCH, null));

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(6);
  }

  @Test
  void theTotalRunsTheSameStatementsForOneProductAndForMany() {
    seeder.holdingWithHistory(seeder.fii("SERI11"));
    long small = statements(() -> query.total(JANUARY, MARCH));

    moreProducts();
    long large = statements(() -> query.total(JANUARY, MARCH));

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(6);
  }

  @Test
  void oneProductsSeriesRunsTheSameStatementsForOneHoldingAndForMany() {
    UUID productId = seeder.fii("SERI11");
    seeder.holdingWithHistory(productId);
    long small = statements(() -> query.series(JANUARY, MARCH, productId));

    for (int i = 0; i < 8; i++) {
      seeder.holdingWithHistory(productId);
    }
    long large = statements(() -> query.series(JANUARY, MARCH, productId));

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(6);
  }

  @Test
  void theSeriesReadFromTheDatabaseAreEachProductsOwn() {
    UUID unheld = seeder.fii("SERI11");
    UUID held = seeder.fii("SERI11");
    seeder.holdingWithHistory(held);
    seeder.holdingWithHistory(held);
    entityManager.flush();
    entityManager.clear();

    List<ProductSeries> all = query.series(JANUARY, MARCH, null);
    ProductSeries ofHeld =
        all.stream().filter(s -> s.productId().equals(held)).findFirst().orElseThrow();
    ProductSeries ofUnheld =
        all.stream().filter(s -> s.productId().equals(unheld)).findFirst().orElseThrow();

    assertThat(ofHeld.points())
        .extracting(SeriesPoint::value)
        .containsExactly(bd("200.00"), bd("300.00"), bd("300.00"));
    assertThat(ofHeld.points())
        .extracting(point -> point.contributed().stripTrailingZeros().toPlainString())
        .containsExactly("200", "100", "0");
    assertThat(ofHeld.points())
        .extracting(point -> point.units().stripTrailingZeros().toPlainString())
        .containsExactly("20", "24", "24");
    assertThat(ofUnheld.points()).extracting(SeriesPoint::value).containsOnlyNulls();
    assertThat(ofUnheld.points()).extracting(SeriesPoint::units).containsOnlyNulls();
    assertThat(query.series(JANUARY, MARCH, held)).containsExactly(ofHeld);
    assertThat(query.series(JANUARY, MARCH, unheld)).containsExactly(ofUnheld);
  }
}

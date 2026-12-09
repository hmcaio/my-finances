package com.chm.myfinances.application.investmentreport;

import static com.chm.myfinances.testsupport.Decimals.bd;
import static org.assertj.core.api.Assertions.assertThat;

import com.chm.myfinances.testsupport.DatabaseIntegrationTest;
import com.chm.myfinances.testsupport.StatementCount;
import com.chm.myfinances.testsupport.mothers.InvestmentSeeder;
import jakarta.persistence.EntityManager;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.BeanFactory;
import org.springframework.beans.factory.annotation.Autowired;

/** Issue #362: the allocation costs the same whatever the number of products and holdings. */
@DatabaseIntegrationTest
class InvestmentAllocationStatementCountTest {

  private static final LocalDate MARCH_END = LocalDate.of(2026, 3, 31);

  @Autowired private InvestmentAllocationQuery query;
  @Autowired private BeanFactory beans;
  @Autowired private EntityManager entityManager;

  private InvestmentSeeder seeder;

  @BeforeEach
  void setUp() {
    seeder = new InvestmentSeeder(beans, "Allocation Count Test");
  }

  private long statements(AllocationGrouping grouping) {
    entityManager.flush();
    entityManager.clear();
    return StatementCount.of(entityManager, () -> query.allocation(MARCH_END, grouping));
  }

  private void assertConstant(AllocationGrouping grouping) {
    seeder.holdingWithHistory(seeder.fii("ALLO11"));
    long small = statements(grouping);

    for (int i = 0; i < 8; i++) {
      UUID productId = seeder.fii("ALLO11");
      seeder.holdingWithHistory(productId);
      seeder.holdingWithHistory(productId);
    }
    long large = statements(grouping);

    assertThat(large).isEqualTo(small);
    assertThat(small).isLessThanOrEqualTo(10);
  }

  @Test
  void byCategoryRunsTheSameStatements() {
    assertConstant(AllocationGrouping.CATEGORY);
  }

  @Test
  void bySubcategoryRunsTheSameStatements() {
    assertConstant(AllocationGrouping.SUBCATEGORY);
  }

  @Test
  void theSubcategoryRowReadFromTheDatabaseSumsEveryHolding() {
    UUID subcategoryId = seeder.fiiSubcategory().getId();
    UUID productId = seeder.fii("ALLO11");
    seeder.holdingWithHistory(productId);
    seeder.holdingWithHistory(productId);
    seeder.fii("ALLO11");
    entityManager.flush();
    entityManager.clear();

    assertThat(query.allocation(MARCH_END, AllocationGrouping.SUBCATEGORY))
        .filteredOn(row -> subcategoryId.equals(row.subcategoryId()))
        .singleElement()
        .satisfies(
            row -> {
              assertThat(row.totalValue()).isEqualTo(bd("300.00"));
              assertThat(row.needsSnapshot()).isFalse();
            });
  }
}

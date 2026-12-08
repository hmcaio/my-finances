package com.chm.myfinances;

import com.chm.myfinances.testsupport.MutableClock;
import com.chm.myfinances.testsupport.TestBackupStatusFiles;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistrar;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Every backend test (local {@code ./gradlew test} or CI) gets its own real, ephemeral Postgres
 * container via Testcontainers instead of depending on a manually-provisioned database — see ADR
 * 0010. {@code @ServiceConnection} auto-configures Spring's datasource to point at the container,
 * so no {@code application-test.yml} datasource block is needed.
 *
 * <p>Uses {@code org.testcontainers.postgresql.PostgreSQLContainer} (Testcontainers 2.x), not the
 * older {@code org.testcontainers.containers.PostgreSQLContainer} — the latter is retained only for
 * backward compatibility and is marked {@code @Deprecated} in 2.x.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

  // Same postgres:18.6-alpine tag used by docker-compose.yml/docker-compose.prod.yml/CI, so the
  // version under test always matches dev and prod.
  @Bean
  @ServiceConnection
  public PostgreSQLContainer postgresContainer() {
    return new PostgreSQLContainer(DockerImageName.parse("postgres:18.6-alpine"));
  }

  /**
   * Replaces the app's {@code Clock} in every test context, so a test that must pin "today"
   * autowires this one instead of declaring a {@code Clock} bean of its own: a per-class bean keys
   * a Spring context of its own (~3 s each). It runs on the system clock until a test calls {@link
   * MutableClock#set}; that test resets it in {@code @AfterEach}. {@code TestConventionsTest} keeps
   * this the only test {@code Clock} bean.
   */
  @Bean
  @Primary
  public MutableClock testClock() {
    return new MutableClock();
  }

  /** Backup status marker paths every context shares ({@link TestBackupStatusFiles}). */
  @Bean
  public DynamicPropertyRegistrar backupStatusPaths() {
    return registry -> {
      registry.add(
          "myfinances.backup.status-path", () -> TestBackupStatusFiles.marker().toString());
      registry.add(
          "myfinances.backup.mountinfo-path", () -> TestBackupStatusFiles.noMountInfo().toString());
    };
  }
}

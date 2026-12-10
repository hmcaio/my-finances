package com.chm.myfinances.infrastructure.web.backupstatus;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.testsupport.TestBackupStatusFiles;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import java.io.IOException;
import java.nio.file.Files;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

/**
 * Under the {@code prod} profile a marker that cannot be read is a failure, not {@code UNKNOWN}:
 * the stack always runs the sidecar, whose first check ends before the backend starts, so no marker
 * means it could not write one (issue #387). The dev counterpart is {@link
 * BackupStatusControllerTest}.
 */
@WebIntegrationTest
@ActiveProfiles("prod")
@TestPropertySource(
    properties = {"DB_HOST=unused", "DB_PORT=5432", "DB_NAME=unused", "DB_USER=u", "DB_PASSWORD=p"})
class ProdBackupStatusControllerTest {

  @Autowired private WebApplicationContext webApplicationContext;

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() throws IOException {
    mockMvc = MockMvcSupport.build(webApplicationContext);
    Files.deleteIfExists(TestBackupStatusFiles.marker());
  }

  @AfterEach
  void removeTheMarker() throws IOException {
    Files.deleteIfExists(TestBackupStatusFiles.marker());
  }

  @Test
  void aMissingMarkerIsFailing() throws Exception {
    mockMvc
        .perform(get("/api/backup-status"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.state").value("FAILING"))
        .andExpect(jsonPath("$.lastError").value("status_missing"))
        .andExpect(jsonPath("$.localOnly").value(false));
  }

  @Test
  void anUnparseableMarkerIsFailingToo() throws Exception {
    Files.writeString(TestBackupStatusFiles.marker(), "{not json");

    mockMvc
        .perform(get("/api/backup-status"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.state").value("FAILING"))
        .andExpect(jsonPath("$.lastError").value("status_missing"));
  }
}

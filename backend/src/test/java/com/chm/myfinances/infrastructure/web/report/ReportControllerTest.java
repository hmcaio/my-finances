package com.chm.myfinances.infrastructure.web.report;

import static com.chm.myfinances.testsupport.web.ProblemMatchers.problemType;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.chm.myfinances.application.report.ReportType;
import com.chm.myfinances.testsupport.MutableClock;
import com.chm.myfinances.testsupport.web.JsonSupport;
import com.chm.myfinances.testsupport.web.MockMvcSupport;
import com.chm.myfinances.testsupport.web.WebIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

/**
 * REST-layer tests for {@link ReportController} (F030 spec): a single selected type returns a bare
 * file with the right content type/filename, several selected types return a zip, and an
 * empty/missing {@code types} list is {@code 400}.
 */
@WebIntegrationTest
class ReportControllerTest {

  /** Also read by the frontend's {@code reports.test.ts}, for the name it announces. */
  private static final Path SHARED_FILE_NAMES =
      Path.of("../frontend/src/test/contracts/reportFileNames.json");

  @Autowired private WebApplicationContext webApplicationContext;
  @Autowired private MutableClock testClock;

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() {
    mockMvc = MockMvcSupport.build(webApplicationContext);
  }

  @AfterEach
  void tearDown() {
    testClock.reset();
  }

  private String body(List<String> types) throws Exception {
    Map<String, Object> request = new LinkedHashMap<>();
    request.put("types", types);
    return JsonSupport.toJson(request);
  }

  @Test
  void aSingleTypeReturnsABareCsvFile() throws Exception {
    mockMvc
        .perform(
            post("/api/reports")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(List.of("ANNUAL_SUMMARY"))))
        .andExpect(status().isOk())
        .andExpect(header().string("Content-Type", "text/csv"))
        .andExpect(
            header()
                .string(
                    "Content-Disposition",
                    Matchers.startsWith("attachment; filename=\"my-finances-annual-summary-")));
  }

  @Test
  void twoTypesReturnAZip() throws Exception {
    mockMvc
        .perform(
            post("/api/reports")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(List.of("ANNUAL_SUMMARY", "DIVIDEND_INCOME"))))
        .andExpect(status().isOk())
        .andExpect(header().string("Content-Type", "application/zip"))
        .andExpect(
            header()
                .string(
                    "Content-Disposition",
                    Matchers.startsWith("attachment; filename=\"my-finances-reports-")));
  }

  @Test
  void aTypeWhoseGeneratorYieldsCsvAndPdfIsAZipEvenAlone() throws Exception {
    mockMvc
        .perform(
            post("/api/reports")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(List.of("FII_PORTFOLIO"))))
        .andExpect(status().isOk())
        .andExpect(header().string("Content-Type", "application/zip"));
  }

  @ParameterizedTest(name = "{0} -> {2}")
  @MethodSource("sharedFileNames")
  void theFileIsNamedAsTheSharedCasesSay(List<String> types, LocalDate today, String fileName)
      throws Exception {
    // Late evening west of UTC: a UTC date would already read as the next day.
    ZoneId zone = ZoneId.systemDefault();
    testClock.set(today.atTime(23, 30).atZone(zone).toInstant(), zone);

    mockMvc
        .perform(post("/api/reports").contentType(MediaType.APPLICATION_JSON).content(body(types)))
        .andExpect(status().isOk())
        .andExpect(
            header().string("Content-Disposition", "attachment; filename=\"" + fileName + "\""));
  }

  @Test
  void everyReportTypeHasASharedFileNameCaseOnItsOwn() throws IOException {
    List<String> alone = new ArrayList<>();
    for (JsonNode shared : sharedCases().get("cases")) {
      if (shared.get("types").size() == 1) {
        alone.add(shared.get("types").get(0).asText());
      }
    }

    assertThat(alone)
        .containsExactlyInAnyOrderElementsOf(
            Arrays.stream(ReportType.values()).map(ReportType::name).toList());
  }

  static Stream<Arguments> sharedFileNames() throws IOException {
    JsonNode shared = sharedCases();
    LocalDate today = LocalDate.parse(shared.get("date").asText());
    return shared
        .get("cases")
        .valueStream()
        .map(
            c ->
                Arguments.of(
                    c.get("types").valueStream().map(JsonNode::asText).toList(),
                    today,
                    c.get("fileName").asText()));
  }

  private static JsonNode sharedCases() throws IOException {
    return JsonSupport.MAPPER.readTree(SHARED_FILE_NAMES.toFile());
  }

  @Test
  void theDevOriginMayReadContentDispositionAndNoOtherExtraHeader() throws Exception {
    mockMvc
        .perform(
            post("/api/reports")
                .header("Origin", "http://localhost:5173")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(List.of("ANNUAL_SUMMARY"))))
        .andExpect(status().isOk())
        .andExpect(header().string("Access-Control-Expose-Headers", "Content-Disposition"));
  }

  @Test
  void anEmptyOrMissingTypesListIs400() throws Exception {
    mockMvc
        .perform(
            post("/api/reports").contentType(MediaType.APPLICATION_JSON).content(body(List.of())))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("empty-report-types"));
    mockMvc
        .perform(post("/api/reports").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("empty-report-types"));
  }

  @Test
  void anUnknownTypeIs400() throws Exception {
    mockMvc
        .perform(
            post("/api/reports")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(List.of("NOT_A_TYPE"))))
        .andExpect(status().isBadRequest())
        .andExpect(problemType("http-message-not-readable"));
  }

  @Test
  void getApiExportNoLongerExists() throws Exception {
    mockMvc
        .perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/export"))
        .andExpect(status().isNotFound())
        .andExpect(problemType("no-resource-found"));
  }
}

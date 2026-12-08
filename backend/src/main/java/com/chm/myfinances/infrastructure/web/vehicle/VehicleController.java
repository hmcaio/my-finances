package com.chm.myfinances.infrastructure.web.vehicle;

import com.chm.myfinances.application.transaction.FuelStatsQuery;
import com.chm.myfinances.application.transaction.TransactionService;
import com.chm.myfinances.application.vehicle.VehicleService;
import com.chm.myfinances.domain.transaction.Transaction;
import com.chm.myfinances.domain.vehicle.Vehicle;
import com.chm.myfinances.infrastructure.web.transaction.TransactionResponse;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** REST API for {@code Vehicle} (F024 spec). */
@RestController
@RequestMapping("/api/vehicles")
public class VehicleController {

  private final VehicleService vehicleService;
  private final TransactionService transactionService;

  private final FuelStatsQuery fuelStatsQuery;

  public VehicleController(
      VehicleService vehicleService,
      TransactionService transactionService,
      FuelStatsQuery fuelStatsQuery) {
    this.vehicleService = vehicleService;
    this.transactionService = transactionService;
    this.fuelStatsQuery = fuelStatsQuery;
  }

  @GetMapping
  public List<VehicleResponse> list() {
    return vehicleService.findAll().stream().map(VehicleResponse::from).toList();
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @ApiResponse(
      responseCode = "400",
      description =
          "type: urn:my-finances:error:method-argument-not-valid, carrying an errors[] "
              + "array of {field, code} with code one of: not-blank, size",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  @ApiResponse(
      responseCode = "409",
      description = "type: urn:my-finances:error:vehicle-name-already-exists",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public VehicleResponse create(@Valid @RequestBody CreateVehicleRequest request) {
    Vehicle vehicle = vehicleService.create(request.name());
    return VehicleResponse.from(vehicle);
  }

  @PatchMapping("/{id}")
  @ApiResponse(
      responseCode = "400",
      description =
          "type: urn:my-finances:error:method-argument-not-valid, carrying an errors[] "
              + "array of {field, code} with code one of: not-blank, size",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  @ApiResponse(
      responseCode = "404",
      description = "type: urn:my-finances:error:vehicle-not-found",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  @ApiResponse(
      responseCode = "409",
      description = "type: urn:my-finances:error:vehicle-name-already-exists",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public VehicleResponse rename(
      @PathVariable UUID id, @Valid @RequestBody UpdateVehicleRequest request) {
    Vehicle vehicle = vehicleService.rename(id, request.name());
    return VehicleResponse.from(vehicle);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @ApiResponse(
      responseCode = "404",
      description = "type: urn:my-finances:error:vehicle-not-found",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  @ApiResponse(
      responseCode = "409",
      description = "type: urn:my-finances:error:vehicle-in-use",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public void delete(@PathVariable UUID id) {
    vehicleService.delete(id);
  }

  /**
   * Fuel-purchase history for one vehicle, with fuel details and computed ratios, ordered by date -
   * backs the Fuel page's list and charts (F024 spec). {@code from}/{@code to} are optional date
   * bounds; unbounded by default. 404 if {@code id} doesn't resolve to a vehicle.
   */
  @GetMapping("/{id}/fuel-history")
  @ApiResponse(
      responseCode = "404",
      description = "type: urn:my-finances:error:vehicle-not-found",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public List<TransactionResponse> fuelHistory(
      @PathVariable UUID id,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    vehicleService.findById(id);
    List<Transaction> history = transactionService.findFuelHistory(id, from, to);
    return history.stream().map(TransactionResponse::from).toList();
  }

  /** The Fuel page's statistics tiles for one vehicle (F046). 404 for an unknown vehicle. */
  @GetMapping("/{id}/fuel-stats")
  @ApiResponse(responseCode = "200", description = "OK", useReturnTypeSchema = true)
  @ApiResponse(
      responseCode = "404",
      description = "type: urn:my-finances:error:vehicle-not-found",
      content = @Content(schema = @Schema(implementation = ProblemDetail.class)))
  public FuelStatsResponse fuelStats(@PathVariable UUID id) {
    return FuelStatsResponse.from(fuelStatsQuery.statsFor(id));
  }
}

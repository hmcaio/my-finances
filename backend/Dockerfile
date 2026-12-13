# Production image for the backend (F014). Built by CI on `vX.Y.Z` tags (and `vX.Y.Z-rc.N`,
# ADR 0032) and, once per pull request, by the `build-backend-image` job (#411); can also be built
# locally for the docker-compose.prod.yml smoke test:
#   docker build -t my-finances-backend:local backend
# The Gradle step in `build` retries (a 429 from Maven Central is not a broken build), see there.
# Native dev (F001) runs `./gradlew bootRun`; the dev compose `backend` service (ADR 0018,
# `--profile full`) builds only the `jdk` stage below, so the JDK tag is pinned once, here.
#
# `jdk`: the JDK alone, the base of `build` and of the dev compose service.
FROM eclipse-temurin:25.0.5.1_2-jdk-alpine AS jdk

# Build stage: JDK + the project's own Gradle wrapper (not a `gradle:*` base image) so the
# exact Gradle version pinned in gradle/wrapper/gradle-wrapper.properties (9.7.1) is what
# actually runs, matching local dev bit-for-bit.
FROM jdk AS build
WORKDIR /workspace
RUN echo 'deliberate failure: #411 gating test, do not merge' && exit 1

# --chmod: the wrapper's git mode bit is not trusted (a Windows-authored checkout can lose it),
# so the image sets the executable bit itself.
COPY --chmod=755 gradlew ./
COPY gradle ./gradle
COPY gradle.properties settings.gradle build.gradle ./
# Warm the Gradle wrapper/dependency cache as its own layer.
RUN ./gradlew --version

COPY src ./src
# Tests already ran in CI's test job before the image build runs; skip them here to keep the
# image build fast and avoid running them twice.
# Four attempts, waiting 30, 60 and 90 s between them: Maven Central answers 429 to the runners that
# share GitHub's IPs, and Gradle's own retry (3 attempts within ~3 s) is shorter than the rate-limit
# window (#411). Gradle keeps what it already downloaded, so a retry fetches only what is missing.
# Exits non-zero when every attempt fails.
RUN for attempt in 1 2 3 4; do \
      ./gradlew bootJar -x test --no-daemon && exit 0; \
      if [ "$attempt" -lt 4 ]; then \
        delay=$((attempt * 30)); \
        echo "gradle attempt $attempt of 4 failed, retrying in $delay s"; \
        sleep "$delay"; \
      fi; \
    done; \
    exit 1

# Runtime stage: slim JRE only, no JDK/Gradle in the final image.
FROM eclipse-temurin:25.0.5.1_2-jre-alpine AS runtime
WORKDIR /app

# Fixed ids, those of every published release: an existing logs volume stays owned by them, so a
# change stops the log file after an upgrade (#368). Before `apk upgrade`, which can claim them.
RUN addgroup -S -g 101 spring && adduser -S -u 100 -G spring spring

# Pull in Alpine security fixes published after the pinned base image was built, so the image scan
# (ADR 0031) does not fail on packages the base tag has not caught up with yet. Done as root,
# before USER spring.
RUN apk upgrade --no-cache

COPY --from=build /workspace/build/libs/*.jar app.jar
RUN chown spring:spring app.jar
# Log directory for the prod profile's logging.file.name (F016, ADR 0011). Created and chowned
# *before* USER spring so the non-root app can write to it, and so the named volume that
# docker-compose.prod.yml mounts here inherits this ownership on first use.
RUN mkdir -p /var/log/my-finances && chown spring:spring /var/log/my-finances
USER spring

ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080

# Exit on OutOfMemoryError: the JVM can otherwise stay up but broken, and Docker restarts an exited
# container, never an unhealthy one.
ENTRYPOINT ["java", "-XX:+ExitOnOutOfMemoryError", "-jar", "app.jar"]

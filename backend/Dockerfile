# Backend image for Render (free plan: 512 MB RAM, 0.1 CPU).
# Build stage: compile with the Maven wrapper.
FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -q -B dependency:go-offline
COPY src src
RUN ./mvnw -q -B package -DskipTests

# Run stage: just the JRE and the jar.
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
# Keep memory small: heap at 60% of the container, simple GC, small thread stacks,
# few web threads and DB connections (enough for a personal app).
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC -Xss512k -XX:TieredStopAtLevel=1 -XX:+ExitOnOutOfMemoryError" \
    SERVER_TOMCAT_THREADS_MAX=20 \
    SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=4 \
    SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=0 \
    SPRING_DATASOURCE_HIKARI_IDLE_TIMEOUT=120000 \
    SPRING_DATASOURCE_HIKARI_MAX_LIFETIME=240000
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
